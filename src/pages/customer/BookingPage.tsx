import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Clock,
  Car,
  CreditCard,
  Check,
  ChevronRight,
  ShieldAlert,
  ShieldCheck,
  Plus,
  RefreshCw,
  ArrowLeft,
  AlertTriangle,
  Receipt,
  FileText,
  MapPin,
  Zap,
  XCircle,
  Shuffle,
  Building2,
  Layers,
  X,
  Wallet,
  PlusCircle,
  Lock,
} from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import { useUserStore } from '@/stores/useUserStore';
import { useWalletStore } from '@/stores/useWalletStore';
import { TopupModal } from '@/pages/customer/wallet/components/TopupModal';
import { vehicleService } from '@/services/api/vehicle.service';
import { Vehicle } from '@/domain/entities/vehicle.entity';
import { bookingService, addOneMonth } from '@/services/api/booking.service';
import { BookingReservation } from '@/domain/entities/booking.entity';
import BookingPaymentModal from '@/components/booking/BookingPaymentModal';
import BookingHistoryView from '@/components/booking/BookingHistoryView';
import AddVehicleModal from '@/components/vehicle/AddVehicleModal';
import { DateTimeCombinedBlockPicker, formatToDdMmYy } from '@/components/booking/DateTimeCombinedBlockPicker';
import { LotFeeSection } from '@/components/booking/LotFeeSection';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { LotPricingPolicy } from '@/domain/entities/pricing-policy.entity';
import { ParkingSpotService, normalizeSlotStatus } from '@/services/api/parking-spot.service';
import { toast } from 'sonner';

/**
 * 8 Parking Regulations with Vietnamese text and highlights on key parts
 */
const REGULATIONS_DATA = [
  {
    num: 1,
    title: 'Tốc độ di chuyển & Đèn khẩn cấp',
    content: (
      <>
        Di chuyển <strong className="text-[var(--primary)] font-bold">dưới 5 km/h</strong> trong khuôn viên bãi đỗ xe và luôn bật <strong className="text-amber-500 font-bold">đèn cảnh báo nguy hiểm (hazard)</strong> khi di chuyển tìm ô hoặc chuẩn bị lùi đỗ.
      </>
    ),
  },
  {
    num: 2,
    title: 'Khu vực đỗ xe & Phân bổ tự động',
    content: (
      <>
        Đỗ xe đúng tại <strong className="text-[var(--primary)] font-bold">khu vực được chỉ định</strong>. Vị trí ô đỗ cụ thể được hệ thống camera AI <strong className="text-[var(--primary)] font-bold">tự động phân bổ tại barrier</strong> khi xe check-in vào bãi.
      </>
    ),
  },
  {
    num: 3,
    title: 'An toàn phòng cháy chữa cháy & Hàng cấm',
    content: (
      <>
        <strong className="text-rose-500 font-bold">Nghiêm cấm tuyệt đối</strong> mang theo chất dễ cháy nổ, vũ khí, hóa chất nguy hiểm hoặc hàng cấm trong xe khi gửi tại bãi.
      </>
    ),
  },
  {
    num: 4,
    title: 'Thời gian giữ chỗ & Quy tắc hủy tự động',
    content: (
      <>
        Cho phép check-in sớm tối đa <strong className="text-[var(--primary)] font-bold">15 phút</strong>. Đơn đặt chỗ được bảo lưu tối đa <strong className="text-amber-500 font-bold">30 phút</strong> kể từ giờ hẹn; quá thời gian này, hệ thống sẽ <strong className="text-rose-500 font-bold">tự động hủy và KHÔNG hoàn tiền</strong>.
      </>
    ),
  },
  {
    num: 5,
    title: 'Phụ phí phạt quá giờ',
    content: (
      <>
        Phương tiện đỗ quá khung giờ đã đặt trước sẽ bị tính <strong className="text-amber-500 font-bold">phí phạt quá giờ (gấp 2 lần giá giờ gốc)</strong> tính theo block 60 phút và thanh toán tại barrier cổng ra.
      </>
    ),
  },
  {
    num: 6,
    title: 'Chính sách hủy đơn & Hoàn tiền vào ví',
    content: (
      <>
        Hủy đặt chỗ trước giờ hẹn <strong className="text-[var(--primary)] font-bold">tối thiểu 60 phút</strong> sẽ được <strong className="text-[var(--primary)] font-bold">hoàn 100% tiền</strong> vào ví. <strong className="text-rose-500 font-bold">Không thể hủy</strong> sau khi xe đã vào bãi hoặc trong vòng 1 giờ trước giờ bắt đầu.
      </>
    ),
  },
  {
    num: 7,
    title: 'Tính năng Khóa xe thông minh (Lock Vehicle)',
    content: (
      <>
        Để bảo vệ an toàn tối đa, bạn có thể bật tính năng <strong className="text-[var(--primary)] font-bold">'Khóa xe' (Lock Vehicle)</strong> trên app sau khi đỗ. Barrier cổng xuất sẽ <strong className="text-[var(--primary)] font-bold">khóa giữ xe</strong> cho đến khi bạn mở khóa trên ứng dụng.
      </>
    ),
  },
  {
    num: 8,
    title: 'Quy định chống spam đặt giữ chỗ',
    content: (
      <>
        Nếu tài khoản hủy đơn đặt chỗ (chưa thanh toán) <strong className="text-rose-500 font-bold">quá 3 lần trong một ngày</strong>, hệ thống sẽ kích hoạt cảnh báo vi phạm và <strong className="text-rose-500 font-bold">khóa tính năng đặt chỗ trong 24 giờ</strong>.
      </>
    ),
  },
];

/**
 * Danh sách bãi đỗ xe hệ thống phục vụ chọn bãi trực tiếp tại trang Đặt chỗ
 */
export interface ParkingLotOption {
  id: string;
  name: string;
  address: string;
  totalSlots: number;
  availableSlots: number;
  type: string;
}

export interface AvailableSlotItem {
  id: string;
  slotCode: string;
  floorNumber?: number;
  floorName?: string;
  slotType?: number | string;
  type?: string;
  status?: number | string;
}

const DEFAULT_LOTS: ParkingLotOption[] = [
  {
    id: 'bai-xe-nguyen-hue',
    name: 'Bãi xe nhiều tầng A',
    address: '332 Tô Hiến Thành, Diên Hồng, Hồ Chí Minh 700000, Việt Nam',
    totalSlots: 401,
    availableSlots: 86,
    type: 'Nhiều tầng trong nhà',
  },
  {
    id: 'lot-outdoor',
    name: 'Bãi xe ngoài trời B',
    address: '550 Cách Mạng Tháng Tám, Nhiêu Lộc, Hồ Chí Minh, Việt Nam',
    totalSlots: 200,
    availableSlots: 68,
    type: 'Bãi ngoài trời',
  },
  {
    id: 'lot-underground',
    name: 'Bãi xe ngầm C',
    address: '12 Lê Duẩn, Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    totalSlots: 272,
    availableSlots: 185,
    type: 'Bãi xe hầm ngầm',
  },
  {
    id: 'lot-diagonal',
    name: 'Bãi xe ngoài trời D',
    address: '1 Võ Văn Ngân, Phường Linh Chiểu, TP. Thủ Đức, TP. Hồ Chí Minh',
    totalSlots: 144,
    availableSlots: 62,
    type: 'Bãi ngoài trời',
  },
];

const getFallbackAvailableSlots = (targetLotId: string): AvailableSlotItem[] => {
  if (targetLotId.includes('diagonal') || targetLotId === 'lot-diagonal' || targetLotId === 'lot-outdoor-d') {
    return [
      { id: 'A01', slotCode: 'A01', floorNumber: 0, floorName: 'Ngoài trời', type: 'standard' },
      { id: 'B01', slotCode: 'B01', floorNumber: 0, floorName: 'Ngoài trời', type: 'standard' },
      { id: 'C01', slotCode: 'C01', floorNumber: 0, floorName: 'Ngoài trời', type: 'standard' },
      { id: 'D01', slotCode: 'D01', floorNumber: 0, floorName: 'Ngoài trời', type: 'standard' },
      { id: 'EV01', slotCode: 'EV01', floorNumber: 0, floorName: 'Ngoài trời', type: 'ev' },
    ];
  }
  if (targetLotId.includes('outdoor')) {
    return [
      { id: 'O-01', slotCode: 'O-01', floorNumber: 0, floorName: 'Ngoài trời', type: 'standard' },
      { id: 'O-02', slotCode: 'O-02', floorNumber: 0, floorName: 'Ngoài trời', type: 'standard' },
      { id: 'O-03', slotCode: 'O-03', floorNumber: 0, floorName: 'Ngoài trời', type: 'standard' },
      { id: 'O-EV-01', slotCode: 'O-EV-01', floorNumber: 0, floorName: 'Ngoài trời', type: 'ev' },
    ];
  }
  if (targetLotId.includes('underground') || targetLotId.includes('lot-c')) {
    return [
      { id: 'U-01', slotCode: 'U-01', floorNumber: 0, floorName: 'Tầng B1', type: 'standard' },
      { id: 'U-02', slotCode: 'U-02', floorNumber: 0, floorName: 'Tầng B1', type: 'standard' },
      { id: 'U-B2-01', slotCode: 'U-B2-01', floorNumber: 1, floorName: 'Tầng B2', type: 'standard' },
      { id: 'U-EV-01', slotCode: 'U-EV-01', floorNumber: 0, floorName: 'Tầng B1', type: 'ev' },
    ];
  }
  return [
    { id: 'A-01', slotCode: 'A-01', floorNumber: 0, floorName: 'Tầng G', type: 'standard' },
    { id: 'A-02', slotCode: 'A-02', floorNumber: 0, floorName: 'Tầng G', type: 'standard' },
    { id: 'A-03', slotCode: 'A-03', floorNumber: 0, floorName: 'Tầng G', type: 'standard' },
    { id: 'A-05', slotCode: 'A-05', floorNumber: 1, floorName: 'Tầng 1', type: 'standard' },
    { id: 'B-01', slotCode: 'B-01', floorNumber: 1, floorName: 'Tầng 1', type: 'standard' },
    { id: 'EV-01', slotCode: 'EV-01', floorNumber: 0, floorName: 'Tầng G', type: 'ev' },
  ];
};

export const BookingPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isLoggedIn, role, fullName, userName } = useUserStore();
  const isGuest = !isLoggedIn || role === 'guest';

  // Check if lot or slot was explicitly provided in searchParams
  const rawLotId = searchParams.get('lotId');
  const rawSlotCode = searchParams.get('slotCode');
  const hasExplicitLot = Boolean(rawLotId);
  const hasExplicitSlot = Boolean(rawSlotCode);

  // Tab: 'new' (Đặt chỗ mới) or 'history' (Lịch sử đặt chỗ)
  const initialTab = searchParams.get('tab') === 'history' ? 'history' : 'new';
  const [activeTab, setActiveTab] = useState<'new' | 'history'>(initialTab);

  // Wizard Step: 1 = REGULATIONS, 2 = RESERVATION/BOOKING, 3 = PAYMENT
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const [isTermsAgreed, setIsTermsAgreed] = useState<boolean>(false);

  // Lot Info
  const queryLotId = rawLotId || 'bai-xe-nguyen-hue';
  const queryLotName = searchParams.get('lotName');
  const querySlotCode = rawSlotCode || 'A-01';
  const queryFloor = searchParams.get('floor') ? Number(searchParams.get('floor')) : 0;
  const queryFloorName = searchParams.get('floorName');
  const querySlotType = (searchParams.get('slotType') as 'standard' | 'ev') || 'standard';
  const queryLotAddress = searchParams.get('lotAddress');

  const [lotsList, setLotsList] = useState<ParkingLotOption[]>(DEFAULT_LOTS);
  const [lotId, setLotId] = useState<string>(queryLotId);
  const [lotName, setLotName] = useState<string>(
    queryLotName || (queryLotId.includes('outdoor') ? 'Bãi xe ngoài trời B' : queryLotId.includes('underground') ? 'Bãi xe ngầm C' : 'Bãi xe nhiều tầng A')
  );
  const [floorNumber, setFloorNumber] = useState<number>(queryFloor);
  const [floorName, setFloorName] = useState<string>(
    queryFloorName || (queryFloor === 0 ? 'Tầng G' : `Tầng ${queryFloor}`)
  );
  const [slotCode, setSlotCode] = useState<string>(querySlotCode);
  const [slotType, setSlotType] = useState<'standard' | 'ev'>(querySlotType);
  const [lotPricing, setLotPricing] = useState<LotPricingPolicy | null>(null);

  const [availableSlots, setAvailableSlots] = useState<AvailableSlotItem[]>([]);
  const [isLoadingSlots, setIsLoadingSlots] = useState<boolean>(false);
  const [isLotModalOpen, setIsLotModalOpen] = useState<boolean>(false);

  // Tải danh sách bãi đỗ xe thực tế từ Backend nếu có
  useEffect(() => {
    let isMounted = true;
    if (typeof ParkingLotService?.getParkingLots === 'function') {
      ParkingLotService.getParkingLots()
        .then((res) => {
          if (isMounted && res?.items && res.items.length > 0) {
            const mapped: ParkingLotOption[] = res.items.map((item) => ({
              id: item.id || item.code || '',
              name: item.name || 'Bãi xe',
              address: item.address || 'Hồ Chí Minh, Việt Nam',
              totalSlots: item.totalCapacity || 100,
              availableSlots: (item as any).availableSlots || (item.totalCapacity ? Math.round(item.totalCapacity * 0.4) : 50),
              type: item.name.includes('ngoài trời')
                ? 'Bãi ngoài trời'
                : item.name.includes('ngầm')
                ? 'Bãi xe hầm ngầm'
                : 'Nhiều tầng trong nhà',
            }));
            setLotsList(mapped);
          }
        })
        .catch(() => {});
    }
    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch available slots for the current lot and auto-assign random available slot if not explicit
  useEffect(() => {
    let isMounted = true;
    const fetchSlots = async () => {
      setIsLoadingSlots(true);
      try {
        const slots = await ParkingSpotService.getSlots(null, lotId);
        if (isMounted) {
          const avail = (slots || []).filter((s: any) => {
            const status = normalizeSlotStatus(s.status);
            return status === 'available';
          });
          const pool: AvailableSlotItem[] = avail.length > 0
            ? avail.map((s: any) => ({
                id: s.id,
                slotCode: s.slotCode || s.id,
                floorNumber: s.floorNumber,
                floorName: s.floorName,
                slotType: s.slotType,
                type: s.type,
                status: s.status,
              }))
            : getFallbackAvailableSlots(lotId);
          setAvailableSlots(pool);

          // If no slot was explicitly requested in URL:
          // Automatically grant a random available slot (prefer matching slotType)
          if (!rawSlotCode && pool.length > 0) {
            const matchingPool = querySlotType === 'ev'
              ? pool.filter((s) => s.type === 'ev' || s.slotType === 3 || s.slotType === '3' || s.slotCode.toUpperCase().includes('EV'))
              : pool.filter((s) => !(s.type === 'ev' || s.slotType === 3 || s.slotType === '3' || s.slotCode.toUpperCase().includes('EV')));
            const finalPool = matchingPool.length > 0 ? matchingPool : pool;
            const randomIndex = Math.floor(Math.random() * finalPool.length);
            const chosen = finalPool[randomIndex];
            const code = chosen.slotCode || chosen.id;
            setSlotCode(code);
            if (chosen.floorNumber !== undefined) setFloorNumber(chosen.floorNumber);
            if (chosen.floorName) setFloorName(chosen.floorName);
            const isEv = chosen.type === 'ev' || chosen.slotType === 3 || chosen.slotType === '3' || chosen.slotType === 'ev' || code.toUpperCase().includes('EV');
            setSlotType(isEv ? 'ev' : 'standard');
          }
        }
      } catch {
        if (isMounted) {
          const fallbackPool = getFallbackAvailableSlots(lotId);
          setAvailableSlots(fallbackPool);
          if (!rawSlotCode && fallbackPool.length > 0) {
            const chosen = fallbackPool[0];
            setSlotCode(chosen.slotCode || chosen.id);
            if (chosen.floorNumber !== undefined) setFloorNumber(chosen.floorNumber);
            if (chosen.floorName) setFloorName(chosen.floorName);
          }
        }
      } finally {
        if (isMounted) setIsLoadingSlots(false);
      }
    };

    fetchSlots();
    return () => {
      isMounted = false;
    };
  }, [lotId]);

  const handleSelectLot = (newLotId: string) => {
    const matched = lotsList.find((l) => l.id === newLotId) || DEFAULT_LOTS.find((l) => l.id === newLotId);
    setLotId(newLotId);
    if (matched) {
      setLotName(matched.name);
    }
    const pool = getFallbackAvailableSlots(newLotId);
    if (pool.length > 0) {
      const matchingPool = slotType === 'ev'
        ? pool.filter((s) => s.type === 'ev' || s.slotType === 3 || s.slotType === '3' || s.slotCode.toUpperCase().includes('EV'))
        : pool.filter((s) => !(s.type === 'ev' || s.slotType === 3 || s.slotType === '3' || s.slotCode.toUpperCase().includes('EV')));
      const finalPool = matchingPool.length > 0 ? matchingPool : pool;
      const chosen = finalPool[Math.floor(Math.random() * finalPool.length)];
      const code = chosen.slotCode || chosen.id;
      setSlotCode(code);
      if (chosen.floorNumber !== undefined) setFloorNumber(chosen.floorNumber);
      if (chosen.floorName) setFloorName(chosen.floorName);
      const isEv = chosen.type === 'ev' || chosen.slotType === 3 || chosen.slotType === '3' || chosen.slotType === 'ev' || code.toUpperCase().includes('EV');
      setSlotType(isEv ? 'ev' : 'standard');
    }
    setIsLotModalOpen(false);
    toast.success(`Đã chọn bãi xe: ${matched?.name || newLotId}`);
  };

  const handlePickRandomSlot = () => {
    const pool = availableSlots.length > 0 ? availableSlots : getFallbackAvailableSlots(lotId);
    if (!pool || pool.length === 0) {
      toast.info('Hiện tại không tìm thấy ô trống khả dụng trong bãi này.');
      return;
    }
    const matchingPool = slotType === 'ev'
      ? pool.filter((s) => s.type === 'ev' || s.slotType === 3 || s.slotType === '3' || s.slotCode.toUpperCase().includes('EV'))
      : pool.filter((s) => !(s.type === 'ev' || s.slotType === 3 || s.slotType === '3' || s.slotCode.toUpperCase().includes('EV')));
    const finalPool = matchingPool.length > 0 ? matchingPool : pool;
    const candidates = finalPool.length > 1 ? finalPool.filter((s) => (s.slotCode || s.id) !== slotCode) : finalPool;
    const targetPool = candidates.length > 0 ? candidates : finalPool;
    const picked = targetPool[Math.floor(Math.random() * targetPool.length)];
    const code = picked.slotCode || picked.id;
    setSlotCode(code);
    if (picked.floorNumber !== undefined) setFloorNumber(picked.floorNumber);
    if (picked.floorName) setFloorName(picked.floorName);
    const isEv = picked.type === 'ev' || picked.slotType === 3 || picked.slotType === '3' || picked.slotType === 'ev' || code.toUpperCase().includes('EV');
    setSlotType(isEv ? 'ev' : 'standard');
    toast.success(`Đã tự động chọn ngẫu nhiên ô: ${code}`);
  };

  // Check if current slot is located in an EV charging zone
  const isEvZone = useMemo(() => {
    return querySlotType === 'ev' || slotCode.toUpperCase().includes('EV');
  }, [querySlotType, slotCode]);

  // Determine address of current parking lot
  const lotAddress = useMemo(() => {
    if (queryLotAddress) return queryLotAddress;
    if (lotName.includes('ngoài trời') || lotName.endsWith(' B') || lotId.toLowerCase().includes('outdoor')) {
      return '550 Cách Mạng Tháng Tám, Nhiêu Lộc, Hồ Chí Minh, Việt Nam';
    }
    return '332 Tô Hiến Thành, Diên Hồng, Hồ Chí Minh 700000, Việt Nam';
  }, [queryLotAddress, lotName, lotId]);

  // Fetch current lot pricing
  useEffect(() => {
    let isMounted = true;
    const fetchPricing = async () => {
      if (!lotId) return;
      try {
        const pricing = await ParkingLotService.getCurrentPricing(lotId);
        if (isMounted && pricing) {
          setLotPricing(pricing);
        }
      } catch (err) {
        console.warn('[BookingPage] Error fetching lot pricing:', err);
      }
    };
    fetchPricing();
    return () => {
      isMounted = false;
    };
  }, [lotId]);

  // Sync state when query params change
  useEffect(() => {
    if (searchParams.get('slotCode')) {
      setSlotCode(searchParams.get('slotCode')!);
    }
    if (searchParams.get('lotId')) {
      setLotId(searchParams.get('lotId')!);
    }
    if (searchParams.get('lotName')) {
      setLotName(searchParams.get('lotName')!);
    }
    if (searchParams.get('floor')) {
      setFloorNumber(Number(searchParams.get('floor')));
    }
    if (searchParams.get('floorName')) {
      setFloorName(searchParams.get('floorName')!);
    }
    if (searchParams.get('slotType')) {
      setSlotType((searchParams.get('slotType') as 'standard' | 'ev') || 'standard');
    }
  }, [searchParams]);

  // Reservation Schedule State
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const [bookingType, setBookingType] = useState<'hourly' | 'monthly'>('hourly');
  const [bookingDate, setBookingDate] = useState<string>(todayStr);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [startTime, setStartTime] = useState<string>('09:00');
  const [endTime, setEndTime] = useState<string>('12:00');
  const [savedHourlyEndDate, setSavedHourlyEndDate] = useState<string>(todayStr);
  const [savedHourlyEndTime, setSavedHourlyEndTime] = useState<string>('12:00');

  // Time validity check
  const startDateTimeObj = useMemo(() => new Date(`${bookingDate}T${startTime}:00`), [bookingDate, startTime]);
  const endDateTimeObj = useMemo(() => new Date(`${endDate}T${endTime}:00`), [endDate, endTime]);
  const diffMs = useMemo(() => endDateTimeObj.getTime() - startDateTimeObj.getTime(), [endDateTimeObj, startDateTimeObj]);
  const diffMinutes = useMemo(() => Math.round(diffMs / 60000), [diffMs]);

  const timeErrorNotice = useMemo(() => {
    if (bookingType === 'monthly') return null;
    if (diffMs <= 0) {
      return `Giờ kết thúc (${endTime}) không hợp lệ: nhỏ hơn giờ bắt đầu (${startTime}) cùng ngày. Vui lòng tăng ngày kết thúc sang ngày hôm sau.`;
    }
    if (diffMinutes < 15) {
      return `Thời gian đặt chỗ tối thiểu là 15 phút (hiện tại: ${diffMinutes} phút). Vui lòng chọn giờ kết thúc muộn hơn.`;
    }
    return null;
  }, [bookingType, diffMs, diffMinutes, startTime, endTime]);

  const handleAutoAdvanceEndDate = () => {
    const startD = new Date(bookingDate);
    startD.setDate(startD.getDate() + 1);
    const y = startD.getFullYear();
    const m = String(startD.getMonth() + 1).padStart(2, '0');
    const d = String(startD.getDate()).padStart(2, '0');
    const nextDateStr = `${y}-${m}-${d}`;
    setEndDate(nextDateStr);
    setSavedHourlyEndDate(nextDateStr);
    toast.success(`Đã tự động chuyển ngày kết thúc sang ${d}/${m}/${y}`);
  };

  const handleResetTimePlusOneHour = () => {
    const startDt = new Date(`${bookingDate}T${startTime}:00`);
    startDt.setHours(startDt.getHours() + 1);
    const y = startDt.getFullYear();
    const m = String(startDt.getMonth() + 1).padStart(2, '0');
    const d = String(startDt.getDate()).padStart(2, '0');
    const h = String(startDt.getHours()).padStart(2, '0');
    const min = String(startDt.getMinutes()).padStart(2, '0');
    const resetDate = `${y}-${m}-${d}`;
    const resetTime = `${h}:${min}`;
    setEndDate(resetDate);
    setEndTime(resetTime);
    setSavedHourlyEndDate(resetDate);
    setSavedHourlyEndTime(resetTime);
    toast.success(`Đã đặt lại giờ kết thúc: ${h}:${min} (${d}/${m}/${y})`);
  };

  // Vehicles state
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [isLoadingVehicles, setIsLoadingVehicles] = useState<boolean>(true);
  const [isAddVehicleModalOpen, setIsAddVehicleModalOpen] = useState(false);
  const [vehicleCategoryFilter, setVehicleCategoryFilter] = useState<'all' | 'regular' | 'ev'>('all');

  // Modal & submission states
  const [activePaymentBooking, setActivePaymentBooking] = useState<BookingReservation | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<'vnpay' | 'payos'>('vnpay');

  // Vehicle category helpers
  const isEvVehicle = (v: Vehicle) =>
    v.type === 'ev' || Boolean(v.model && v.model.toLowerCase().includes('vf'));

  const hasEvVehicles = useMemo(() => {
    return vehicles.some(isEvVehicle);
  }, [vehicles]);

  const evVehicles = useMemo(() => {
    return vehicles.filter(isEvVehicle);
  }, [vehicles]);

  const regularVehicles = useMemo(() => {
    return vehicles.filter((v) => !isEvVehicle(v));
  }, [vehicles]);

  // Load user vehicles
  const loadVehicles = async () => {
    setIsLoadingVehicles(true);
    try {
      const res = await vehicleService.getMyVehicles();
      const list = res.vehicles || [];
      setVehicles(list);
      if (list.length > 0) {
        const initialVehicle = list.find((v) => v.id === selectedVehicleId) || list[0];
        setSelectedVehicleId(initialVehicle.id);
        const isEv = isEvVehicle(initialVehicle);
        if (isEvZone) {
          setSlotType('ev');
        } else {
          setSlotType(isEv ? 'ev' : 'standard');
        }
      }
    } catch {
      setVehicles([]);
    } finally {
      setIsLoadingVehicles(false);
    }
  };

  useEffect(() => {
    loadVehicles();
  }, []);

  // Selected vehicle object
  const selectedVehicle = useMemo(() => {
    return vehicles.find((v) => v.id === selectedVehicleId) || null;
  }, [vehicles, selectedVehicleId]);

  // Check if user chose a regular vehicle for an EV charging zone
  const isRegularVehicleOnEvZone = useMemo(() => {
    return Boolean(isEvZone && selectedVehicle && !isEvVehicle(selectedVehicle));
  }, [isEvZone, selectedVehicle]);

  // Duration hours
  const durationHours = useMemo(() => {
    if (bookingType === 'monthly') return 720;
    return bookingService.calculateDurationHoursWithDates(
      bookingDate,
      startTime,
      endDate,
      endTime
    );
  }, [bookingType, bookingDate, startTime, endDate, endTime]);

  // Fee calculation
  const fees = useMemo(() => {
    return bookingService.calculateFees(
      durationHours,
      slotType,
      lotPricing,
      {
        startDate: bookingDate,
        startTime,
        endDate,
        endTime,
      },
      bookingType
    );
  }, [durationHours, slotType, lotPricing, bookingDate, startTime, endDate, endTime, bookingType]);

  const durationText = useMemo(() => {
    if (bookingType === 'monthly') {
      return '1 tháng (30 ngày)';
    }
    const totalMinutes = Math.round(durationHours * 60);
    if (totalMinutes < 60) {
      return `${totalMinutes} phút`;
    }
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    if (m === 0) {
      return `${h} giờ`;
    }
    return `${h} giờ ${m} phút`;
  }, [bookingType, durationHours]);

  // Step access rules (strict progression: cannot skip steps, blocks regular vehicle on EV zone)
  const canAccessStep2 = isTermsAgreed;
  const canAccessStep3 = isTermsAgreed && !timeErrorNotice && Boolean(selectedVehicle) && !isRegularVehicleOnEvZone;

  const { wallet, fetchWallet, pay, isActionLoading } = useWalletStore();
  const [paymentMethod, setPaymentMethod] = useState<'vnpay' | 'payos' | 'wallet'>(() => {
    const p = searchParams.get('payment');
    if (p === 'wallet') return 'wallet';
    if (p === 'payos') return 'payos';
    return 'vnpay';
  });
  const [isTopupModalOpen, setIsTopupModalOpen] = useState(false);
  const [walletPin, setWalletPin] = useState('');

  useEffect(() => {
    fetchWallet();
  }, [fetchWallet]);

  const hasSufficientBalance = (wallet?.balance ?? 0) >= fees.totalFee;
  const missingAmount = Math.max(0, fees.totalFee - (wallet?.balance ?? 0));
  const requiresWalletPin = Boolean(
    wallet && wallet.limits.perTransaction > 0 && fees.totalFee > wallet.limits.perTransaction
  );

  // Submit booking & open Payment Modal (or pay directly with SPACEIN Wallet)
  const handleProceedToPayment = async () => {
    if (isRegularVehicleOnEvZone) {
      toast.error('Ô đỗ này dành riêng cho xe điện (EV). Vui lòng chọn xe điện hoặc đổi sang ô đỗ tiêu chuẩn.');
      return;
    }
    if (!canAccessStep3 || !selectedVehicle) {
      toast.error('Vui lòng chọn xe và kiểm tra lại thời gian đặt.');
      return;
    }

    if (paymentMethod === 'wallet') {
      if (!hasSufficientBalance) {
        setIsTopupModalOpen(true);
        return;
      }
      if (requiresWalletPin && walletPin.trim().length !== 6) {
        toast.error('Giao dịch vượt hạn mức thanh toán nhanh. Vui lòng nhập mã PIN 6 chữ số của Ví SPACEIN.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const newBooking = await bookingService.createBooking(
        {
          lotId,
          lotName,
          lotAddress,
          floorNumber,
          floorName,
          slotCode: slotCode || 'A-01',
          slotType,
          bookingType,
          vehicleId: selectedVehicle.id,
          licensePlate: selectedVehicle.licensePlate,
          vehicleModel: `${selectedVehicle.brand || ''} ${selectedVehicle.model || ''}`.trim() || selectedVehicle.nickname,
          date: bookingDate,
          endDate,
          startTime,
          endTime,
        },
        fullName || userName || 'Khách hàng'
      );

      if (paymentMethod === 'wallet') {
        const payRes = await pay({
          amount: newBooking.totalFee,
          orderReferenceId: newBooking.id,
          title: 'Đặt trước chỗ đỗ xe',
          description: `Thanh toán giữ chỗ ${newBooking.slotCode} tại ${lotName}`,
          lotName,
          plateNumber: selectedVehicle.licensePlate,
          pin: walletPin.trim() || undefined,
        });

        if (payRes.success) {
          const isGuid = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(newBooking.id);
          if (!isGuid) {
            await bookingService.confirmPayment(newBooking.id).catch(() => {});
          }
          setWalletPin('');
          toast.success(`Thanh toán thành công ${newBooking.totalFee.toLocaleString('vi-VN')} đ bằng Ví SPACEIN!`);
          loadVehicles();
          setActiveTab('history');
          return;
        }

        toast.error(payRes.error?.message || 'Thanh toán Ví SPACEIN thất bại. Đơn đặt chỗ đang được giữ 15 phút để bạn thử lại.');
        setActivePaymentBooking(newBooking);
        return;
      }

      toast.success(`Tạo đơn đặt chỗ ${newBooking.bookingCode} thành công!`);
      setActivePaymentBooking(newBooking);
    } catch (err: any) {
      toast.error(err?.message || 'Không thể tạo đơn đặt chỗ. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  /**
   * Helper to render individual vehicle selection card
   */
  const renderVehicleCard = (v: Vehicle) => {
    const isSelected = selectedVehicleId === v.id;
    const isEv = isEvVehicle(v);
    return (
      <div
        key={v.id}
        onClick={() => {
          setSelectedVehicleId(v.id);
          if (isEvZone) {
            setSlotType('ev');
          } else {
            setSlotType(isEv ? 'ev' : 'standard');
          }
        }}
        className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
          isSelected
            ? 'bg-[var(--primary)]/10 border-[var(--primary)] ring-1 ring-[var(--primary)]/30 shadow-xs'
            : 'bg-[var(--bg-surface-2)]/30 border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)]'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold ${
              isSelected
                ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)]'
            }`}
          >
            {isEv ? <Zap className="size-5 text-blue-500" /> : <Car className="size-5" />}
          </div>
          <div>
            <div className="font-sans font-bold text-sm text-slate-900 dark:text-white">
              {v.licensePlate}
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              {v.brand} {v.model} • {v.color || 'Tiêu chuẩn'}
            </div>
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-1.5">
          {isEv && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold border border-blue-500/25">
              Điện EV
            </span>
          )}
          <div
            className={`w-5 h-5 rounded-full flex items-center justify-center border ${
              isSelected
                ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                : 'border-[var(--border-main)] bg-[var(--bg-surface)]'
            }`}
          >
            {isSelected && <Check className="size-3" />}
          </div>
        </div>
      </div>
    );
  };

  /**
   * Single-box multi-line [slot & lot] presentation in Right Sidebar
   * Matches the multi-line layout of [reservation summary], including lot address.
   */
  const renderSelectedLotAndSlotSidebarBox = () => (
    <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
        <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-main)] uppercase tracking-wider">
          <MapPin className="size-4 text-[var(--primary)]" />
          <span>Vị trí ô đỗ & Bãi xe đã chọn</span>
        </div>
      </div>

      {/* Single box with multiple lines */}
      <div className="p-4 rounded-xl bg-[var(--bg-surface-2)]/40 border border-[var(--border-main)] text-xs sm:text-sm space-y-2.5 font-sans">
        <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50 items-center">
          <span className="text-[var(--text-muted)]">Bãi đỗ xe:</span>
          <div className="flex items-center gap-1.5 max-w-[65%] justify-end">
            <span className="font-semibold text-slate-900 dark:text-white truncate text-right">{lotName}</span>
            <button
              type="button"
              onClick={() => setIsLotModalOpen(true)}
              className="text-[11px] text-[var(--primary)] hover:underline font-bold shrink-0 cursor-pointer"
              title="Đổi sang bãi xe khác"
            >
              [Đổi]
            </button>
          </div>
        </div>

        <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50 gap-2">
          <span className="text-[var(--text-muted)] shrink-0">Địa chỉ:</span>
          <span className="font-medium text-right text-slate-900 dark:text-white leading-snug max-w-[70%]">
            {lotAddress}
          </span>
        </div>

        <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
          <span className="text-[var(--text-muted)]">Tầng / Khu vực:</span>
          <span className="font-semibold text-slate-900 dark:text-white">{floorName || 'Tầng G'}</span>
        </div>

        <div className="py-2 space-y-2">
          <div className="flex justify-between items-center">
            <span className="text-[var(--text-muted)] font-medium">Ô đỗ được chọn:</span>
            <div className="flex items-center gap-2">
              {slotType === 'ev' && (
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 font-bold">
                  Sạc EV
                </span>
              )}
              <span className="font-sans font-bold text-base text-[var(--primary)]">
                {slotCode || 'A-01'}
              </span>
              {isGuest && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/20 font-bold">
                  Ô ngẫu nhiên
                </span>
              )}
            </div>
          </div>

          {/* Action Buttons for Slot: [Chọn ô ngẫu nhiên] (Random Slot) & [Chọn ô khác] */}
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handlePickRandomSlot}
              disabled={isLoadingSlots}
              className="flex-1 py-1.5 px-2.5 rounded-xl bg-[var(--primary)]/10 hover:bg-[var(--primary)]/20 border border-[var(--primary)]/30 text-[var(--primary)] text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
              title="Tự động chọn ngẫu nhiên một ô trống khả dụng"
            >
              <Shuffle className={`size-3.5 ${isLoadingSlots ? 'animate-spin' : ''}`} />
              <span>Chọn ô ngẫu nhiên</span>
            </button>

            {!isGuest && (
              <button
                type="button"
                onClick={() => navigate(`/lots/${lotId}`)}
                className="py-1.5 px-2.5 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-main)] text-xs font-semibold transition-all flex items-center gap-1 cursor-pointer shadow-xs"
                title="Quay lại sơ đồ để chọn ô đỗ hoặc bãi xe khác"
              >
                <Layers className="size-3.5" />
                <span>Chọn ô khác</span>
              </button>
            )}
          </div>

          {isGuest && (
            <p className="text-[11px] text-[var(--text-muted)] italic leading-tight pt-1">
              * Khách vãng lai được tự động cấp ô ngẫu nhiên còn trống. <button type="button" onClick={() => navigate('/login')} className="text-[var(--primary)] underline font-medium cursor-pointer">Đăng nhập</button> để tự chọn ô chỉ định.
            </p>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] transition-colors selection:bg-[var(--primary)] selection:text-[var(--on-primary)] font-sans">
      <LotDetailHeader activeTab="booking" />

      {/* Main Container - Synchronized width with VehiclesPage.tsx */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-6">
        {/* Top Header & Page Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (currentStep > 1) {
                  setCurrentStep((prev) => (prev - 1) as 1 | 2);
                } else {
                  navigate(`/lots/${lotId}`);
                }
              }}
              className="w-10 h-10 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] flex items-center justify-center text-[var(--text-main)] shadow-xs transition-colors cursor-pointer"
              title="Quay lại"
            >
              <ArrowLeft className="size-4" />
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2.5">
                <span>Đặt chỗ bãi xe - {lotName}</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] font-semibold border border-[var(--primary)]/20">
                  SpaceIn Reservation
                </span>
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                Quy trình đặt trước 3 bước nhanh chóng và tự động xác thực
              </p>
            </div>
          </div>

          {/* Tab Navigation: Đặt chỗ mới / Lịch sử đặt chỗ */}
          <div className="inline-flex rounded-xl p-1 bg-[var(--bg-surface)] border border-[var(--border-main)] text-xs sm:text-sm font-semibold shadow-xs self-start sm:self-auto">
            <button
              type="button"
              onClick={() => {
                setActiveTab('new');
                setSearchParams((prev) => {
                  const next = new URLSearchParams(prev);
                  next.set('tab', 'new');
                  return next;
                });
              }}
              className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${
                activeTab === 'new'
                  ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              Đặt chỗ mới
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('history');
                setSearchParams((prev) => {
                  const next = new URLSearchParams(prev);
                  next.set('tab', 'history');
                  return next;
                });
              }}
              className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
              }`}
            >
              Lịch sử đặt chỗ
            </button>
          </div>
        </div>

        {/* TAB CONTENT */}
        {activeTab === 'history' ? (
          <BookingHistoryView onNewBookingClick={() => setActiveTab('new')} />
        ) : (
          <div>
            {/* 3-STEP PROGRESS BAR ON TOP (EMERALD APP THEME) */}
            <div className="w-full mb-6 p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs">
              <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-2.5">
                <div
                  className={`h-2 rounded-full transition-all duration-300 ${
                    currentStep >= 1 ? 'bg-[var(--primary)]' : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                />
                <div
                  className={`h-2 rounded-full transition-all duration-300 ${
                    currentStep >= 2 ? 'bg-[var(--primary)]' : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                />
                <div
                  className={`h-2 rounded-full transition-all duration-300 ${
                    currentStep >= 3 ? 'bg-[var(--primary)]' : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                />
              </div>

              {/* Step Labels & Progression Barrier */}
              <div className="grid grid-cols-3 text-xs sm:text-sm font-bold select-none">
                <button
                  type="button"
                  onClick={() => setCurrentStep(1)}
                  className={`text-left transition-colors cursor-pointer flex items-center gap-1.5 ${
                    currentStep === 1 ? 'text-[var(--primary)] font-bold' : 'text-[var(--text-muted)]'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center shrink-0 ${
                      currentStep >= 1 ? 'bg-[var(--primary)] text-[var(--on-primary)]' : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  >
                    1
                  </span>
                  <span className="truncate">1. QUY ĐỊNH BÃI ĐỖ</span>
                </button>

                <button
                  type="button"
                  disabled={!canAccessStep2}
                  onClick={() => canAccessStep2 && setCurrentStep(2)}
                  className={`text-center transition-colors flex items-center justify-center gap-1.5 ${
                    currentStep === 2
                      ? 'text-[var(--primary)] font-bold'
                      : canAccessStep2
                      ? 'text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer'
                      : 'text-[var(--text-muted)]/40 cursor-not-allowed'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center shrink-0 ${
                      currentStep >= 2
                        ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                    }`}
                  >
                    2
                  </span>
                  <span className="truncate">2. ĐẶT CHỖ & THỜI GIAN</span>
                </button>

                <button
                  type="button"
                  disabled={!canAccessStep3}
                  onClick={() => canAccessStep3 && setCurrentStep(3)}
                  className={`text-right transition-colors flex items-center justify-end gap-1.5 ${
                    currentStep === 3
                      ? 'text-[var(--primary)] font-bold'
                      : canAccessStep3
                      ? 'text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer'
                      : 'text-[var(--text-muted)]/40 cursor-not-allowed'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center shrink-0 ${
                      currentStep >= 3
                        ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                    }`}
                  >
                    3
                  </span>
                  <span className="truncate">3. THANH TOÁN</span>
                </button>
              </div>
            </div>

            {/* CLASSIC 2-COLUMN LAYOUT (LEFT 8 COLS, RIGHT 4 COLS STICKY SIDEBAR) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* LEFT COLUMN: STEP CONTENT (lg:col-span-8) */}
              <div className="lg:col-span-8 space-y-6">
                {/* ─────────────────────────────────────────────────────────────
                    BƯỚC 1: QUY ĐỊNH BÃI ĐỖ (REGULATIONS)
                    ───────────────────────────────────────────────────────────── */}
                {currentStep === 1 && (
                  <div className="space-y-6 animate-in fade-in duration-200">
                    {/* Lot Selection Section for direct access without lotId in URL */}
                    {!hasExplicitLot && (
                      <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-4">
                        <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center">
                              <Building2 className="size-4" />
                            </div>
                            <div>
                              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                                Chọn bãi đỗ xe
                              </h2>
                              <p className="text-xs text-[var(--text-muted)]">
                                Bạn đang truy cập trực tiếp. Vui lòng chọn bãi đỗ xe bạn muốn đặt chỗ.
                              </p>
                            </div>
                          </div>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/20">
                            Bắt buộc chọn bãi
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {lotsList.map((lot) => {
                            const isSelected = lot.id === lotId;
                            return (
                              <button
                                key={lot.id}
                                type="button"
                                onClick={() => handleSelectLot(lot.id)}
                                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                                  isSelected
                                    ? 'border-[var(--primary)] bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/30 shadow-xs'
                                    : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/40 hover:border-[var(--primary)]/40 hover:bg-[var(--bg-surface-hover)]'
                                }`}
                              >
                                <div>
                                  <div className="text-xs sm:text-sm font-bold text-[var(--text-main)] flex items-center justify-between">
                                    <span>{lot.name}</span>
                                    {isSelected && <Check className="size-4 text-[var(--primary)]" />}
                                  </div>
                                  <div className="text-[11px] text-[var(--text-muted)] mt-1 line-clamp-2 leading-snug">
                                    {lot.address}
                                  </div>
                                </div>
                                <div className="text-[11px] font-semibold text-[var(--primary)] mt-3">
                                  {lot.availableSlots} ô trống khả dụng
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Regulation Card */}
                    <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-6">
                      <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center">
                            <FileText className="size-4" />
                          </div>
                          <div>
                            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                              Quy định bãi đỗ xe
                            </h2>
                            <p className="text-xs text-[var(--text-muted)]">
                              Vui lòng đọc kỹ các quy định chung và điều kiện sử dụng dịch vụ tại {lotName}
                            </p>
                          </div>
                        </div>

                        <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] text-xs font-bold border border-[var(--primary)]/20">
                          <ShieldCheck className="size-3.5" />
                          <span>8 Điều khoản</span>
                        </span>
                      </div>

                      {/* 8 Parking Regulations with Vietnamese text and highlights */}
                      <div className="space-y-3.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-sans">
                        {REGULATIONS_DATA.map((reg) => (
                          <div
                            key={reg.num}
                            className="p-3.5 rounded-xl bg-[var(--bg-surface-2)]/30 border border-[var(--border-main)]/60 flex items-start gap-3 transition-colors hover:bg-[var(--bg-surface-2)]/50"
                          >
                            <span className="w-6 h-6 rounded-lg bg-[var(--primary)]/15 text-[var(--primary)] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                              {reg.num}
                            </span>
                            <div className="space-y-0.5">
                              <div className="font-bold text-xs text-[var(--text-main)]">
                                {reg.title}
                              </div>
                              <div className="text-xs text-[var(--text-muted)] leading-relaxed">
                                {reg.content}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Redesigned Checkbox UI */}
                      <div
                        onClick={() => setIsTermsAgreed(!isTermsAgreed)}
                        data-testid="agree-regulations-container"
                        className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3.5 select-none ${
                          isTermsAgreed
                            ? 'bg-[var(--primary)]/10 border-[var(--primary)] ring-1 ring-[var(--primary)]/30 shadow-xs'
                            : 'bg-[var(--bg-surface-2)]/40 border-[var(--border-main)] hover:border-[var(--primary)]/40 hover:bg-[var(--bg-surface-hover)]'
                        }`}
                      >
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border transition-all ${
                            isTermsAgreed
                              ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--on-primary)] shadow-xs scale-105'
                              : 'border-[var(--border-main)] bg-[var(--bg-surface)] hover:border-[var(--primary)]/60'
                          }`}
                        >
                          {isTermsAgreed && <Check className="size-4 stroke-[3]" />}
                        </div>
                        <div className="space-y-0.5">
                          <div className="text-xs sm:text-sm font-bold text-[var(--text-main)] flex items-center gap-1.5">
                            <ShieldCheck className="size-4 text-[var(--primary)] shrink-0" />
                            <span>Cam kết tuân thủ quy định bãi đỗ xe</span>
                          </div>
                          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                            Tôi đã đọc kỹ, hiểu rõ và đồng ý tuân thủ tất cả các quy định an toàn, chính sách bảo lưu vị trí ô đỗ, biểu phí phạt quá giờ và điều khoản hủy đặt chỗ nêu trên.
                          </p>
                        </div>
                      </div>

                      {/* Step 1 Actions */}
                      <div className="flex items-center justify-between pt-4 border-t border-[var(--border-main)]">
                        <button
                          type="button"
                          onClick={() => navigate(`/lots/${lotId}`)}
                          className="px-5 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs sm:text-sm font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                        >
                          Quay lại bãi xe
                        </button>
                        <button
                          type="button"
                          disabled={!isTermsAgreed}
                          onClick={() => setCurrentStep(2)}
                          className="px-6 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-[var(--on-primary)] text-xs sm:text-sm font-bold transition-all shadow-md shadow-[var(--primary-glow)] flex items-center gap-2 cursor-pointer"
                        >
                          <Check className="size-4" />
                          <span>Đồng ý & Tiếp tục</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* ─────────────────────────────────────────────────────────────
                    BƯỚC 2: THÔNG TIN ĐẶT CHỖ (RESERVATION / BOOKING)
                    ───────────────────────────────────────────────────────────── */}
                {currentStep === 2 && (
                  <div className="space-y-6 animate-in fade-in duration-200">
                    {/* Card 2: Lịch đặt chỗ (Date & Time with Option Selector) */}
                    <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-4">
                      <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center">
                            <Clock className="size-4" />
                          </div>
                          <div>
                            <h2 className="text-sm sm:text-base font-bold">2. Thời gian đặt chỗ</h2>
                            <p className="text-xs text-[var(--text-muted)]">
                              Tùy chọn đặt chỗ linh hoạt theo giờ hoặc gói thuê bao đỗ xe theo tháng
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] border border-[var(--primary)]/20">
                            {bookingType === 'monthly' ? 'Gói 1 tháng' : 'Tối thiểu 15\''}
                          </span>
                        </div>
                      </div>

                      {/* Option Selector: Theo giờ vs Thuê bao tháng */}
                      <div className="grid grid-cols-2 gap-2.5 p-1 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)]">
                        <button
                          type="button"
                          onClick={() => {
                            if (bookingType === 'hourly') return;
                            setBookingType('hourly');

                            let restoredEndDate = savedHourlyEndDate;
                            let restoredEndTime = savedHourlyEndTime;

                            // Ensure restored end date is not prior to bookingDate
                            if (restoredEndDate < bookingDate) {
                              restoredEndDate = bookingDate;
                            }

                            // If on the same date and saved hourly end time is <= startTime, advance it sensibly (+2h)
                            if (restoredEndDate === bookingDate) {
                              const [sH, sM] = startTime.split(':').map(Number);
                              const [eH, eM] = restoredEndTime.split(':').map(Number);
                              const startTotalMin = sH * 60 + sM;
                              const endTotalMin = eH * 60 + eM;
                              if (endTotalMin <= startTotalMin) {
                                const nextTotalMin = startTotalMin + 120;
                                if (nextTotalMin < 24 * 60) {
                                  const nextH = String(Math.floor(nextTotalMin / 60)).padStart(2, '0');
                                  const nextM = String(nextTotalMin % 60).padStart(2, '0');
                                  restoredEndTime = `${nextH}:${nextM}`;
                                } else {
                                  const nextD = new Date(bookingDate);
                                  nextD.setDate(nextD.getDate() + 1);
                                  restoredEndDate = nextD.toISOString().split('T')[0];
                                  const nextH = String(Math.floor((nextTotalMin - 24 * 60) / 60)).padStart(2, '0');
                                  const nextM = String(nextTotalMin % 60).padStart(2, '0');
                                  restoredEndTime = `${nextH}:${nextM}`;
                                }
                              }
                            }

                            setEndDate(restoredEndDate);
                            setEndTime(restoredEndTime);
                          }}
                          className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                            bookingType === 'hourly'
                              ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                          }`}
                        >
                          <Clock className="size-3.5" />
                          <span>Theo giờ / Rời bãi dự kiến</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (bookingType === 'monthly') return;
                            setSavedHourlyEndDate(endDate);
                            setSavedHourlyEndTime(endTime);
                            setBookingType('monthly');
                            setEndDate(addOneMonth(bookingDate));
                            setEndTime(startTime);
                          }}
                          className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                            bookingType === 'monthly'
                              ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                          }`}
                        >
                          <ShieldCheck className="size-3.5" />
                          <span>Thuê bao tháng (1 tháng)</span>
                        </button>
                      </div>

                      {/* Date & Time Picker depending on Option */}
                      {bookingType === 'monthly' ? (
                        <div className="flex flex-col gap-3.5">
                          <DateTimeCombinedBlockPicker
                            label="Thời gian bắt đầu thuê bao"
                            idPrefix="start-dt"
                            dateValue={bookingDate}
                            timeValue={startTime}
                            minDate={todayStr}
                            onDateChange={(d) => {
                              setBookingDate(d);
                              setEndDate(addOneMonth(d));
                            }}
                            onTimeChange={(t) => {
                              setStartTime(t);
                              setEndTime(t);
                            }}
                          />

                          <div className="p-4 rounded-xl bg-[var(--bg-surface-2)]/40 border border-[var(--border-main)] flex items-center justify-between gap-3 text-xs sm:text-sm">
                            <div className="space-y-0.5">
                              <div className="text-[var(--text-muted)] text-xs">Thời gian kết thúc thuê bao (1 tháng):</div>
                              <div className="font-bold text-slate-900 dark:text-white">
                                {formatToDdMmYy(endDate)} lúc {startTime}
                              </div>
                            </div>
                            <span className="text-[11px] px-2.5 py-1 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] font-bold border border-[var(--primary)]/20 shrink-0">
                              Bảo lưu cố định 30 ngày (24/7)
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-3.5">
                          <DateTimeCombinedBlockPicker
                            label="Thời gian bắt đầu"
                            idPrefix="start-dt"
                            dateValue={bookingDate}
                            timeValue={startTime}
                            minDate={todayStr}
                            onDateChange={(d) => setBookingDate(d)}
                            onTimeChange={(t) => setStartTime(t)}
                          />

                          <DateTimeCombinedBlockPicker
                            label="Thời gian kết thúc dự kiến"
                            idPrefix="end-dt"
                            dateValue={endDate}
                            timeValue={endTime}
                            minDate={bookingDate}
                            onDateChange={(d) => {
                              setEndDate(d);
                              setSavedHourlyEndDate(d);
                            }}
                            onTimeChange={(t) => {
                              setEndTime(t);
                              setSavedHourlyEndTime(t);
                            }}
                            error={timeErrorNotice}
                            onAutoAdvanceEndDate={handleAutoAdvanceEndDate}
                            onResetTimePlusOneHour={handleResetTimePlusOneHour}
                          />
                        </div>
                      )}

                      {/* Estimated duration */}
                      <div className="flex items-center justify-between pt-2.5 border-t border-[var(--border-main)]/60 text-xs">
                        <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
                          <Clock className="size-3.5 text-[var(--primary)]" />
                          <span>Thời lượng giữ chỗ dự kiến:</span>
                        </div>
                        <div className="font-sans text-xs sm:text-sm text-[var(--text-muted)]">
                          (Ước tính: <strong className="text-[var(--primary)] font-bold">{durationText}</strong>)
                        </div>
                      </div>
                    </div>

                    {/* Card 3: Chọn phương tiện (Hỗ trợ phân loại regular / EV) */}
                    <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-4">
                      <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center">
                            <Car className="size-4" />
                          </div>
                          <div>
                            <h2 className="text-sm sm:text-base font-bold">3. Phương tiện đặt chỗ</h2>
                            <p className="text-xs text-[var(--text-muted)]">
                              Chọn xe đã đăng ký trong tài khoản của bạn để vào bãi
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setIsAddVehicleModalOpen(true)}
                          className="px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-bold text-[var(--primary)] transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="size-3.5" />
                          <span>Thêm xe mới</span>
                        </button>
                      </div>

                      {/* Registered Vehicle Cards */}
                      {isLoadingVehicles ? (
                        <div className="p-4 text-center text-xs text-[var(--text-muted)] flex items-center justify-center gap-2">
                          <RefreshCw className="size-4 animate-spin text-[var(--primary)]" />
                          <span>Đang tải danh sách phương tiện...</span>
                        </div>
                      ) : vehicles.length === 0 ? (
                        <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-3">
                          <div className="flex items-start gap-3">
                            <ShieldAlert className="size-5 text-amber-500 shrink-0 mt-0.5" />
                            <div>
                              <h4 className="text-sm font-bold text-amber-500">
                                Chưa có xe nào được đăng ký trong tài khoản
                              </h4>
                              <p className="text-xs text-amber-500/80 mt-1 leading-relaxed">
                                Quy trình đặt trước yêu cầu người dùng phải có xe ô tô đã đăng ký để hệ thống nhận diện biển số tại barrier vào bãi. Vui lòng đăng ký phương tiện của bạn trước khi tiến hành đặt chỗ.
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsAddVehicleModalOpen(true)}
                            className="w-full px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-all shadow-sm cursor-pointer flex items-center justify-center gap-2"
                          >
                            <Plus className="size-4" />
                            <span>Đăng ký xe ngay</span>
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {/* Category Filter Tabs when user owns EV vehicles */}
                          {hasEvVehicles && (
                            <div className="flex items-center gap-2 border-b border-[var(--border-main)]/60 pb-3">
                              <button
                                type="button"
                                onClick={() => setVehicleCategoryFilter('all')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                  vehicleCategoryFilter === 'all'
                                    ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                                    : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                                }`}
                              >
                                Tất cả ({vehicles.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => setVehicleCategoryFilter('regular')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                                  vehicleCategoryFilter === 'regular'
                                    ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                                    : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                                }`}
                              >
                                <Car className="size-3.5" />
                                <span>Xe tiêu chuẩn ({regularVehicles.length})</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setVehicleCategoryFilter('ev')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                                  vehicleCategoryFilter === 'ev'
                                    ? 'bg-blue-600 text-white shadow-xs'
                                    : 'bg-[var(--bg-surface-2)] text-blue-600 dark:text-blue-400 hover:bg-blue-500/10'
                                }`}
                              >
                                <Zap className="size-3.5 text-blue-500" />
                                <span>Xe điện EV ({evVehicles.length})</span>
                              </button>
                            </div>
                          )}

                          {/* Vehicle Cards Grid - Rendered by Category */}
                          {hasEvVehicles && vehicleCategoryFilter === 'all' ? (
                            <div className="space-y-4">
                              {evVehicles.length > 0 && (
                                <div className="space-y-2">
                                  <div className="text-xs font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1.5 uppercase tracking-wide">
                                    <Zap className="size-3.5 text-blue-500" />
                                    <span>Xe điện (EV)</span>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {evVehicles.map(renderVehicleCard)}
                                  </div>
                                </div>
                              )}

                              {regularVehicles.length > 0 && (
                                <div className="space-y-2">
                                  <div className="text-xs font-bold text-[var(--text-muted)] flex items-center gap-1.5 uppercase tracking-wide">
                                    <Car className="size-3.5" />
                                    <span>Xe tiêu chuẩn (Xăng / Dầu)</span>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {regularVehicles.map(renderVehicleCard)}
                                  </div>
                                </div>
                              )}
                            </div>
                          ) : hasEvVehicles && vehicleCategoryFilter === 'ev' ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {evVehicles.map(renderVehicleCard)}
                            </div>
                          ) : hasEvVehicles && vehicleCategoryFilter === 'regular' ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {regularVehicles.map(renderVehicleCard)}
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {vehicles.map(renderVehicleCard)}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Red warning if regular vehicle is chosen on EV zone with blocking action */}
                      {isRegularVehicleOnEvZone && (
                        <div
                          data-testid="ev-zone-warning"
                          className="p-4 sm:p-5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-500/60 dark:border-rose-500/60 text-rose-900 dark:text-rose-200 text-xs sm:text-sm flex items-start gap-3.5 mt-4 shadow-xs"
                        >
                          <div className="w-8 h-8 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                            <AlertTriangle className="size-4 stroke-[2.5]" />
                          </div>
                          <div className="space-y-1.5 flex-1">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <h5 className="font-bold text-rose-800 dark:text-rose-300 text-sm">
                                Cảnh báo: Ô đỗ thuộc khu vực sạc xe điện (EV Zone)
                              </h5>
                              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-rose-500 text-white font-bold shrink-0">
                                Chặn đặt chỗ
                              </span>
                            </div>
                            <p className="leading-relaxed text-xs text-rose-800/90 dark:text-rose-300/90">
                              Vị trí ô đỗ <strong className="font-bold text-[var(--primary)]">{slotCode}</strong> là khu vực ưu tiên trạm sạc điện, nhưng xe bạn chọn (<strong className="font-bold">{selectedVehicle?.licensePlate}</strong>) là xe xăng/dầu tiêu chuẩn. Hệ thống không cho phép phương tiện động cơ đốt trong đặt chỗ tại ô sạc EV.
                            </p>
                            <div className="pt-1 flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-400">
                              <XCircle className="size-3.5 shrink-0" />
                              <span>Vui lòng chọn xe điện (EV) hoặc quay lại chọn ô đỗ tiêu chuẩn để tiếp tục.</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Card 4: Biểu phí bãi đỗ xe */}
                    <LotFeeSection
                      lotName={lotName}
                      slotType={slotType}
                      pricing={lotPricing}
                      bookingDate={bookingDate}
                      startTime={startTime}
                      endDate={endDate}
                      endTime={endTime}
                      durationHours={durationHours}
                      bookingType={bookingType}
                    />

                    {/* Step 2 Bottom Navigation */}
                    <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setCurrentStep(1)}
                        className="px-5 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                      >
                        Quay lại Quy định
                      </button>
                      <button
                        type="button"
                        disabled={!canAccessStep3}
                        onClick={() => setCurrentStep(3)}
                        className="px-6 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-[var(--on-primary)] text-xs sm:text-sm font-bold transition-all shadow-md shadow-[var(--primary-glow)] flex items-center gap-2 cursor-pointer"
                      >
                        <span>Tiếp tục thanh toán</span>
                        <ChevronRight className="size-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* ─────────────────────────────────────────────────────────────
                    BƯỚC 3: TÓM TẮT ĐƠN ĐẶT CHỖ & NÚT XÁC NHẬN (PAYMENT STEP)
                    ───────────────────────────────────────────────────────────── */}
                {currentStep === 3 && (
                  <div className="space-y-6 animate-in fade-in duration-200">
                    {/* Billing Summary Box */}
                    <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-5">
                      <div className="flex items-center gap-2.5 pb-3 border-b border-[var(--border-main)]">
                        <div className="w-8 h-8 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center">
                          <Receipt className="size-4" />
                        </div>
                        <div>
                          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                            Tóm tắt đơn đặt chỗ
                          </h2>
                          <p className="text-xs text-[var(--text-muted)]">
                            Vui lòng kiểm tra lại thông tin trước khi chuyển sang cổng thanh toán trực tuyến
                          </p>
                        </div>
                      </div>

                      <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface-2)]/40 border border-[var(--border-main)] text-xs sm:text-sm space-y-3 font-sans">
                        <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                          <span className="text-[var(--text-muted)]">Bãi đỗ xe:</span>
                          <span className="font-semibold text-slate-900 dark:text-white">{lotName}</span>
                        </div>

                        <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50 gap-2">
                          <span className="text-[var(--text-muted)] shrink-0">Địa chỉ bãi xe:</span>
                          <span className="font-medium text-right text-slate-900 dark:text-white leading-snug max-w-[70%]">
                            {lotAddress}
                          </span>
                        </div>

                        <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                          <span className="text-[var(--text-muted)]">Vị trí ô đỗ:</span>
                          <span className="font-bold text-[var(--primary)]">
                            {slotCode} ({floorName})
                          </span>
                        </div>

                        <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                          <span className="text-[var(--text-muted)]">Phương tiện:</span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {selectedVehicle
                              ? `${selectedVehicle.brand || ''} ${selectedVehicle.model || ''}`.trim() || selectedVehicle.nickname
                              : 'Chưa chọn'}
                          </span>
                        </div>

                        <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                          <span className="text-[var(--text-muted)]">Biển số xe:</span>
                          <span className="font-sans font-bold text-slate-900 dark:text-white text-sm sm:text-base">
                            {selectedVehicle?.licensePlate || 'Chưa chọn'}
                          </span>
                        </div>

                        {bookingType === 'monthly' ? (
                          <>
                            <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                              <span className="text-[var(--text-muted)]">Gói dịch vụ:</span>
                              <span className="font-semibold text-[var(--primary)]">Thuê bao tháng (30 ngày)</span>
                            </div>
                            <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                              <span className="text-[var(--text-muted)]">Thời hạn thuê bao:</span>
                              <span className="font-medium text-slate-900 dark:text-white">
                                {formatToDdMmYy(bookingDate)} {startTime} – {formatToDdMmYy(endDate)} {startTime}
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                            <span className="text-[var(--text-muted)]">Khung giờ đặt trước:</span>
                            <span className="font-medium text-slate-900 dark:text-white">
                              {bookingDate === endDate
                                ? `${formatToDdMmYy(bookingDate)} (${startTime} – ${endTime})`
                                : `${formatToDdMmYy(bookingDate)} ${startTime} – ${formatToDdMmYy(endDate)} ${endTime}`}
                            </span>
                          </div>
                        )}

                        <div className="flex justify-between py-1 border-b border-[var(--border-main)]/50">
                          <span className="text-[var(--text-muted)]">Thời lượng dự kiến:</span>
                          <span className="font-semibold text-slate-900 dark:text-white">{durationText}</span>
                        </div>

                        <div className="flex justify-between py-1 items-baseline">
                          <span className="font-bold text-sm">Tổng tiền thanh toán:</span>
                          <span className="font-sans font-bold text-xl sm:text-2xl text-[var(--primary)]">
                            {fees.totalFee.toLocaleString('vi-VN')} đ
                          </span>
                        </div>
                      </div>

                      {/* Payment Method Selection - under summary, on top of create payment */}
                      <div className="space-y-2.5 pt-1">
                        <div className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">
                          Phương thức thanh toán
                        </div>

                        {/* Option 1: SPACEIN PAY (1-Click Wallet) */}
                        <div
                          onClick={() => setPaymentMethod('wallet')}
                          data-testid="payment-option-wallet"
                          className={`p-3.5 sm:p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                            paymentMethod === 'wallet'
                              ? 'border-[var(--primary)] bg-[var(--primary)]/5 shadow-xs'
                              : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/40 hover:border-[var(--border-accent)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--primary)] flex items-center justify-center font-bold shrink-0">
                                <Wallet className="size-5" />
                              </div>
                              <div>
                                <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                                  <span>SPACEIN PAY</span>
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] font-bold shadow-xs">
                                    Khuyên dùng • 1 Chạm
                                  </span>
                                </div>
                                <div className="text-xs text-[var(--text-muted)] mt-0.5 flex items-center gap-2 flex-wrap">
                                  <span>Số dư ví:</span>
                                  <span className="font-bold text-[var(--text-main)] tabular-nums">
                                    {wallet ? `${wallet.balance.toLocaleString('vi-VN')} ₫` : '...'}
                                  </span>
                                  {hasSufficientBalance ? (
                                    <span className="text-[10px] font-semibold text-emerald-500">
                                      (Đủ số dư)
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-semibold text-rose-500">
                                      (Thiếu {missingAmount.toLocaleString('vi-VN')} ₫)
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div
                              className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                paymentMethod === 'wallet'
                                  ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                                  : 'border-[var(--border-main)]'
                              }`}
                            >
                              {paymentMethod === 'wallet' && <Check className="size-3" />}
                            </div>
                          </div>

                          {paymentMethod === 'wallet' && !hasSufficientBalance && (
                            <div className="mt-3 pt-3 border-t border-[var(--border-main)] flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs text-amber-500">
                                <AlertTriangle className="size-3.5 shrink-0" />
                                <span>Số dư ví chưa đủ cho đơn đặt chỗ này</span>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setIsTopupModalOpen(true);
                                }}
                                className="px-3 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-bold flex items-center gap-1 shadow-xs hover:opacity-95 transition-all cursor-pointer"
                              >
                                <PlusCircle className="size-3.5" />
                                <span>Nạp thêm {missingAmount.toLocaleString('vi-VN')} ₫</span>
                              </button>
                            </div>
                          )}

                          {paymentMethod === 'wallet' && hasSufficientBalance && requiresWalletPin && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="mt-3 pt-3 border-t border-[var(--border-main)] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                                <Lock className="size-3.5 text-[var(--primary)] shrink-0" />
                                <span>Giao dịch trên {wallet?.limits.perTransaction.toLocaleString('vi-VN')} ₫ cần nhập mã PIN ví:</span>
                              </div>
                              <input
                                type="password"
                                inputMode="numeric"
                                maxLength={6}
                                value={walletPin}
                                onChange={(e) => setWalletPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                placeholder="Nhập PIN 6 số"
                                aria-label="Mã PIN Ví SPACEIN"
                                className="w-full sm:w-36 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs font-bold tracking-widest text-center focus:outline-none focus:border-[var(--primary)]"
                              />
                            </div>
                          )}
                        </div>

                        {/* Option 2: VNPay Gateway */}
                        <div
                          onClick={() => setPaymentMethod('vnpay')}
                          data-testid="payment-option-vnpay"
                          className={`p-3.5 sm:p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between shadow-xs ${
                            paymentMethod === 'vnpay'
                              ? 'border-[var(--primary)] bg-[var(--primary)]/5 ring-1 ring-[var(--primary)]/20'
                              : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/40 hover:border-[var(--border-accent)]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors overflow-hidden ${
                                paymentMethod === 'vnpay'
                                  ? 'bg-white border-2 border-[var(--primary)] p-1 shadow-xs'
                                  : 'bg-white border border-[var(--border-main)] p-1 opacity-80'
                              }`}
                            >
                              <img
                                src="/payments/vnpay-logo.png"
                                alt="VNPay"
                                className="w-full h-full object-contain"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                VNPay
                              </div>
                              <div className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                                Thẻ ATM nội địa (NCB) & Thẻ quốc tế Visa / MasterCard
                              </div>
                            </div>
                          </div>
                          <div
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ml-2 transition-colors ${
                              paymentMethod === 'vnpay'
                                ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                                : 'border-[var(--border-main)] bg-transparent'
                            }`}
                          >
                            {paymentMethod === 'vnpay' && <Check className="size-3" />}
                          </div>
                        </div>

                        {/* Option 3: PayOS / VietQR Gateway */}
                        <div
                          onClick={() => setPaymentMethod('payos')}
                          data-testid="payment-option-payos"
                          className={`p-3.5 sm:p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-center justify-between shadow-xs ${
                            paymentMethod === 'payos'
                              ? 'border-[var(--primary)] bg-[var(--primary)]/5 ring-1 ring-[var(--primary)]/20'
                              : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/40 hover:border-[var(--border-accent)]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors overflow-hidden ${
                                paymentMethod === 'payos'
                                  ? 'bg-white border-2 border-[var(--primary)] p-0.5 shadow-xs'
                                  : 'bg-white border border-[var(--border-main)] p-0.5 opacity-85'
                              }`}
                            >
                              <img
                                src="/payments/payos-logo.png"
                                alt="PayOS"
                                className="w-full h-full object-contain rounded-lg"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                  PayOS (VietQR)
                                </span>
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                                  Chuyển khoản 24/7
                                </span>
                              </div>
                              <div className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                                Quét mã VietQR ngân hàng tự động xác nhận tức thì
                              </div>
                            </div>
                          </div>
                          <div
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ml-2 transition-colors ${
                              paymentMethod === 'payos'
                                ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                                : 'border-[var(--border-main)] bg-transparent'
                            }`}
                          >
                            {paymentMethod === 'payos' && <Check className="size-3" />}
                          </div>
                        </div>
                      </div>

                      {/* Action Buttons in left card below billing summary & payment method */}
                      <div className="pt-2 space-y-3">
                        {paymentMethod === 'wallet' ? (
                          hasSufficientBalance ? (
                            <button
                              type="button"
                              disabled={isSubmitting || isActionLoading || !selectedVehicle}
                              onClick={handleProceedToPayment}
                              className="w-full py-4 px-6 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed text-[var(--on-primary)] font-bold text-base shadow-md shadow-[var(--primary-glow)] transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                            >
                              <Wallet className="size-5" />
                              <span>
                                {isSubmitting || isActionLoading
                                  ? 'Đang xử lý thanh toán ví...'
                                  : `Thanh toán ${fees.totalFee.toLocaleString('vi-VN')} đ bằng Ví SPACEIN`}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setIsTopupModalOpen(true)}
                              className="w-full py-4 px-6 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-base shadow-md shadow-amber-500/20 transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                            >
                              <PlusCircle className="size-5" />
                              <span>Nạp thêm {missingAmount.toLocaleString('vi-VN')} đ vào ví</span>
                            </button>
                          )
                        ) : (
                          <button
                            type="button"
                            disabled={isSubmitting || !selectedVehicle}
                            onClick={handleProceedToPayment}
                            className="w-full py-4 px-6 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed text-[var(--on-primary)] font-bold text-base shadow-md shadow-[var(--primary-glow)] transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                          >
                            <CreditCard className="size-5" />
                            <span>
                              {isSubmitting
                                ? 'Đang tạo đơn đặt chỗ...'
                                : paymentMethod === 'payos'
                                ? 'Tạo đặt chỗ & Thanh toán qua PayOS (VietQR)'
                                : 'Tạo đặt chỗ & Thanh toán qua VNPay'}
                            </span>
                          </button>
                        )}

                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => setCurrentStep(2)}
                            className="px-4 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                          >
                            Quay lại Bước 2 (Chỉnh sửa thông tin)
                          </button>

                          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                            <ShieldCheck size={14} className="text-emerald-500" />
                            <span>
                              {paymentMethod === 'payos'
                                ? 'Bảo mật giao dịch chuẩn VietQR Napas 247 (PayOS)'
                                : 'Bảo mật giao dịch HMAC-SHA512 VNPay Sandbox'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT COLUMN: STICKY SIDEBAR (lg:col-span-4) */}
              <div className="lg:col-span-4 space-y-6">
                {/* 1. Multi-line Single Box for Selected Slot & Lot across ALL STEPS */}
                {renderSelectedLotAndSlotSidebarBox()}

                {/* STEP 1 SIDEBAR CONTENT: Guidance & Confirmation */}
                {currentStep === 1 && (
                  <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-4">
                    <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-main)] uppercase tracking-wider">
                      <ShieldCheck className="size-4 text-[var(--primary)]" />
                      <span>Xác nhận quy định</span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      Vui lòng đọc kỹ 8 điều khoản quy định an toàn tại bãi xe ở cột bên trái và tích chọn cam kết để tiếp tục tiến trình đặt chỗ.
                    </p>
                    <button
                      type="button"
                      disabled={!isTermsAgreed}
                      onClick={() => setCurrentStep(2)}
                      className="w-full py-3 px-4 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-[var(--on-primary)] text-xs sm:text-sm font-bold transition-all shadow-md shadow-[var(--primary-glow)] flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Check className="size-4" />
                      <span>Xác nhận & Tiếp tục (Bước 2)</span>
                    </button>
                  </div>
                )}

                {/* STEP 2 SIDEBAR CONTENT: Chi phí đặt chỗ (Fee Breakdown) + 15m notice + Navigation */}
                {currentStep === 2 && (
                  <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-5">
                    <h3 className="text-base font-bold pb-3 border-b border-[var(--border-main)] flex items-center gap-2">
                      <CreditCard className="size-4 text-[var(--primary)]" />
                      <span>Chi phí đặt chỗ</span>
                    </h3>

                    {/* Fee Breakdown */}
                    <div className="space-y-3 text-xs sm:text-sm">
                      {bookingType === 'monthly' ? (
                        <>
                          <div className="flex justify-between items-center text-[var(--text-muted)]">
                            <span>Gói dịch vụ:</span>
                            <span className="font-semibold text-[var(--primary)]">Thuê bao tháng (30 ngày)</span>
                          </div>
                          <div className="flex justify-between items-center text-[var(--text-muted)]">
                            <span>Thời hạn:</span>
                            <span className="font-semibold text-[var(--text-main)]">
                              {formatToDdMmYy(bookingDate)} – {formatToDdMmYy(endDate)}
                            </span>
                          </div>
                          <div className="flex justify-between items-center text-[var(--text-muted)]">
                            <span>Phí giữ chỗ & kích hoạt:</span>
                            <span className="text-emerald-500 font-semibold">Đã bao gồm (Miễn phí)</span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex justify-between items-center text-[var(--text-muted)]">
                            <span>Phí giữ chỗ bảo lưu vị trí:</span>
                            <span className="font-semibold text-[var(--text-main)]">
                              {fees.reservationFee.toLocaleString('vi-VN')} đ
                            </span>
                          </div>

                          <div className="flex justify-between items-center text-[var(--text-muted)]">
                            <span>
                              Tạm tính gửi xe ({durationText} × {Math.round(fees.hourlyRate / 1000)}k/h):
                            </span>
                            <span className="font-semibold text-[var(--text-main)]">
                              {fees.estimatedParkingFee.toLocaleString('vi-VN')} đ
                            </span>
                          </div>

                          {fees.isGraceApplied && (
                            <div className="flex justify-between items-center text-emerald-500 text-xs">
                              <span>Miễn phí 15 phút đầu:</span>
                              <span className="font-semibold">0 đ</span>
                            </div>
                          )}

                          {fees.isOvernightApplied && fees.overnightFee > 0 && (
                            <div className="flex justify-between items-center text-purple-400 text-xs">
                              <span>Phụ phí gửi xe qua đêm:</span>
                              <span className="font-semibold">
                                +{fees.overnightFee.toLocaleString('vi-VN')} đ
                              </span>
                            </div>
                          )}
                        </>
                      )}

                      <div className="pt-3 border-t border-[var(--border-main)] flex justify-between items-baseline">
                        <span className="font-bold text-sm">Tổng thanh toán:</span>
                        <span className="font-bold text-xl sm:text-2xl text-[var(--primary)]">
                          {fees.totalFee.toLocaleString('vi-VN')} đ
                        </span>
                      </div>
                    </div>

                    {/* 15-Minute Payment Timeout Notice - Enhanced Highlight */}
                    <div className="p-4 rounded-2xl bg-amber-500/15 dark:bg-amber-500/20 border-2 border-amber-500 dark:border-amber-400 text-amber-950 dark:text-amber-100 text-xs space-y-2 shadow-xs">
                      <div className="font-bold flex items-center gap-2">
                        <div className="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                          <AlertTriangle className="size-3.5 stroke-[2.5]" />
                        </div>
                        <span className="text-xs sm:text-sm font-bold uppercase tracking-wide">Lưu ý quan trọng khi giữ chỗ</span>
                      </div>
                      <p className="text-[11px] sm:text-xs text-amber-950/90 dark:text-amber-100/90 leading-relaxed pl-8">
                        Sau khi nhấn tạo đặt chỗ, hệ thống sẽ bảo lưu vị trí ô đỗ trong <strong className="px-1.5 py-0.5 rounded bg-amber-300 dark:bg-amber-800 text-amber-950 dark:text-amber-50 font-bold border border-amber-500/40">15 phút</strong>. Quý khách vui lòng tiến hành thanh toán qua cổng VNPay để hoàn tất. Quá 15 phút không thanh toán, đặt chỗ sẽ <strong className="font-bold text-rose-600 dark:text-rose-400 underline decoration-rose-500">tự động bị hủy</strong>.
                      </p>
                    </div>

                    {/* Step 2 Right Sidebar Action Button */}
                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        disabled={!canAccessStep3}
                        onClick={() => setCurrentStep(3)}
                        className="w-full py-3.5 px-4 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-sm shadow-md shadow-[var(--primary-glow)] disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>Tiếp tục sang bước Thanh toán</span>
                        <ChevronRight className="size-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(1)}
                        className="w-full py-2 px-3 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer text-center"
                      >
                        Quay lại Quy định
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 3 SIDEBAR CONTENT: Multi-line Slot & Lot + 15m Timeout Notice (Card Info & Payment Option moved/removed) */}
                {currentStep === 3 && (
                  <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-4">
                    {/* 15-Minute Payment Timeout Notice - Enhanced Highlight */}
                    <div className="p-4 rounded-2xl bg-amber-500/15 dark:bg-amber-500/20 border-2 border-amber-500 dark:border-amber-400 text-amber-950 dark:text-amber-100 text-xs space-y-2 shadow-xs">
                      <div className="font-bold flex items-center gap-2">
                        <div className="w-6 h-6 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                          <AlertTriangle className="size-3.5 stroke-[2.5]" />
                        </div>
                        <span className="text-xs sm:text-sm font-bold uppercase tracking-wide">Lưu ý quan trọng khi giữ chỗ</span>
                      </div>
                      <p className="text-[11px] sm:text-xs text-amber-950/90 dark:text-amber-100/90 leading-relaxed pl-8">
                        Sau khi nhấn tạo đặt chỗ, hệ thống sẽ bảo lưu vị trí ô đỗ trong <strong className="px-1.5 py-0.5 rounded bg-amber-300 dark:bg-amber-800 text-amber-950 dark:text-amber-50 font-bold border border-amber-500/40">15 phút</strong>. Quý khách vui lòng tiến hành thanh toán qua cổng VNPay để hoàn tất. Quá 15 phút không thanh toán, đặt chỗ sẽ <strong className="font-bold text-rose-600 dark:text-rose-400 underline decoration-rose-500">tự động bị hủy</strong>.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Payment & QR Modal with 15-minute countdown */}
      {activePaymentBooking && (
        <BookingPaymentModal
          booking={activePaymentBooking}
          isOpen={true}
          paymentMethod={paymentMethod === 'payos' ? 'payos' : selectedPaymentMethod}
          onClose={() => {
            setActivePaymentBooking(null);
            setActiveTab('history');
          }}
          onPaymentSuccess={() => {
            loadVehicles();
          }}
          onBookingCancelled={() => {
            setActivePaymentBooking(null);
            setActiveTab('history');
          }}
        />
      )}

      {/* Quick Add Vehicle Modal */}
      {isAddVehicleModalOpen && (
        <AddVehicleModal
          isOpen={isAddVehicleModalOpen}
          onClose={() => setIsAddVehicleModalOpen(false)}
          onSubmit={async (dto) => {
            const res = await vehicleService.registerVehicle(vehicles, dto);
            if (res.success) {
              toast.success('Đăng ký xe thành công!');
              setIsAddVehicleModalOpen(false);
              loadVehicles();
            } else {
              toast.error(res.error || 'Không thể đăng ký xe.');
            }
          }}
        />
      )}

      {/* Lot Picker Modal */}
      {isLotModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setIsLotModalOpen(false)}
        >
          <div
            className="relative max-w-lg w-full rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
              <div>
                <h3 className="text-base font-bold text-[var(--text-main)] flex items-center gap-2">
                  <Building2 className="size-4 text-[var(--primary)]" />
                  <span>Chọn bãi đỗ xe</span>
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Chọn bãi đỗ xe bạn muốn đặt chỗ
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsLotModalOpen(false)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
                title="Đóng modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2.5 max-h-80 overflow-y-auto p-1">
              {lotsList.map((lot) => {
                const isSelected = lot.id === lotId;
                return (
                  <div
                    key={lot.id}
                    onClick={() => handleSelectLot(lot.id)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                      isSelected
                        ? 'border-[var(--primary)] bg-[var(--primary)]/10 ring-1 ring-[var(--primary)]/25'
                        : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/50 hover:border-[var(--primary)]/40 hover:bg-[var(--bg-surface-hover)]'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
                        <span>{lot.name}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-[var(--bg-surface-2)] text-[var(--text-muted)] border border-[var(--border-main)] font-normal">
                          {lot.type}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--text-muted)] mt-0.5 line-clamp-1">{lot.address}</div>
                      <div className="text-[11px] font-semibold text-[var(--primary)] mt-1">
                        {lot.availableSlots} ô trống khả dụng
                      </div>
                    </div>
                    {isSelected ? (
                      <div className="w-6 h-6 rounded-full bg-[var(--primary)] text-[var(--on-primary)] flex items-center justify-center shrink-0">
                        <Check size={14} />
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="px-3 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs font-bold text-[var(--primary)] cursor-pointer"
                      >
                        Chọn
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-3 border-t border-[var(--border-main)]">
              <button
                type="button"
                onClick={() => setIsLotModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal nạp tiền trực tiếp tại trang Đặt chỗ */}
      <TopupModal
        isOpen={isTopupModalOpen}
        onClose={() => {
          setIsTopupModalOpen(false);
          fetchWallet();
        }}
        defaultAmount={Math.max(50000, missingAmount)}
      />
    </div>
  );
};

export default BookingPage;
