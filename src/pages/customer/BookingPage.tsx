import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import {
  Calendar,
  Clock,
  Car,
  MapPin,
  Building2,
  AlertTriangle,
  CreditCard,
  QrCode,
  Check,
  ChevronRight,
  ShieldAlert,
  ShieldCheck,
  Plus,
  RefreshCw,
  Sparkles,
  Info,
  ArrowLeft,
} from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import { useUserStore } from '@/stores/useUserStore';
import { vehicleService } from '@/services/api/vehicle.service';
import { Vehicle } from '@/domain/entities/vehicle.entity';
import { bookingService } from '@/services/api/booking.service';
import { BookingReservation } from '@/domain/entities/booking.entity';
import BookingSlotPickerInline from '@/components/booking/BookingSlotPickerInline';
import BookingPaymentModal from '@/components/booking/BookingPaymentModal';
import BookingHistoryView from '@/components/booking/BookingHistoryView';
import AddVehicleModal from '@/components/vehicle/AddVehicleModal';
import { DateTimeCombinedBlockPicker, formatToDdMmYy } from '@/components/booking/DateTimeCombinedBlockPicker';
import { LotFeeSection } from '@/components/booking/LotFeeSection';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { LotPricingPolicy } from '@/domain/entities/pricing-policy.entity';
import { toast } from 'sonner';

export const BookingPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isLoggedIn, role, fullName, userName } = useUserStore();

  // Tab: 'new' (Đặt chỗ mới) or 'history' (Lịch sử đặt chỗ)
  const initialTab = searchParams.get('tab') === 'history' ? 'history' : 'new';
  const [activeTab, setActiveTab] = useState<'new' | 'history'>(initialTab);

  // Slot & Lot from URL search params or defaults
  const queryLotId = searchParams.get('lotId') || 'bai-xe-nguyen-hue';
  const queryLotName = searchParams.get('lotName');
  const querySlotCode = searchParams.get('slotCode') || 'A-01';
  const queryFloor = searchParams.get('floor') ? Number(searchParams.get('floor')) : 0;
  const queryFloorName = searchParams.get('floorName');
  const querySlotType = (searchParams.get('slotType') as 'standard' | 'ev') || 'standard';

  const [lotId, setLotId] = useState<string>(queryLotId);
  const [lotName, setLotName] = useState<string>(
    queryLotName || (queryLotId.includes('outdoor') ? 'Bãi xe ngoài trời B' : 'Bãi xe nhiều tầng A')
  );
  const [floorNumber, setFloorNumber] = useState<number>(queryFloor);
  const [floorName, setFloorName] = useState<string>(
    queryFloorName || (queryFloor === 0 ? 'Tầng G' : `Tầng ${queryFloor}`)
  );
  const [slotCode, setSlotCode] = useState<string>(querySlotCode);
  const [slotFloorNumber, setSlotFloorNumber] = useState<number>(queryFloor);
  const [slotFloorName, setSlotFloorName] = useState<string>(
    queryFloorName || (queryFloor === 0 ? 'Tầng G' : `Tầng ${queryFloor}`)
  );
  const [slotType, setSlotType] = useState<'standard' | 'ev'>(querySlotType);
  const [lotPricing, setLotPricing] = useState<LotPricingPolicy | null>(null);

  // Fetch current lot pricing from backend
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
  const [bookingDate, setBookingDate] = useState<string>(todayStr);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [startTime, setStartTime] = useState<string>('09:00');
  const [endTime, setEndTime] = useState<string>('12:00');

  // Earliest start time for today (block picking past time)
  const minStartTimeForToday = useMemo(() => {
    if (bookingDate !== todayStr) return undefined;
    const now = new Date();
    const h = now.getHours();
    const m = now.getMinutes();
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }, [bookingDate, todayStr]);

  // Minimum End DateTime: Start DateTime + 15 minutes (reservation time must be at least 15m)
  const minEndDateTime = useMemo(() => {
    const startObj = new Date(`${bookingDate}T${startTime}:00`);
    return new Date(startObj.getTime() + 15 * 60 * 1000); // At least 15m
  }, [bookingDate, startTime]);

  const minEndDateStr = useMemo(() => {
    const y = minEndDateTime.getFullYear();
    const m = String(minEndDateTime.getMonth() + 1).padStart(2, '0');
    const d = String(minEndDateTime.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, [minEndDateTime]);

  const minEndTimeStr = useMemo(() => {
    const h = String(minEndDateTime.getHours()).padStart(2, '0');
    const m = String(minEndDateTime.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }, [minEndDateTime]);

  const handleBookingDateChange = (newDate: string) => {
    setBookingDate(newDate);
  };

  const handleStartTimeChange = (newStartTime: string) => {
    setStartTime(newStartTime);
  };

  const handleEndDateChange = (newEndDate: string) => {
    setEndDate(newEndDate);
  };

  const handleEndTimeChange = (newEndTime: string) => {
    setEndTime(newEndTime);
  };

  // Time validity check: End DateTime must be at least 15 minutes after Start DateTime
  const startDateTimeObj = useMemo(() => new Date(`${bookingDate}T${startTime}:00`), [bookingDate, startTime]);
  const endDateTimeObj = useMemo(() => new Date(`${endDate}T${endTime}:00`), [endDate, endTime]);
  const diffMs = useMemo(() => endDateTimeObj.getTime() - startDateTimeObj.getTime(), [endDateTimeObj, startDateTimeObj]);
  const diffMinutes = useMemo(() => Math.round(diffMs / 60000), [diffMs]);

  const timeErrorNotice = useMemo(() => {
    if (diffMs <= 0) {
      return `Giờ kết thúc (${endTime}) không hợp lệ: nhỏ hơn giờ bắt đầu (${startTime}) cùng ngày. Vui lòng tăng ngày kết thúc sang ngày hôm sau.`;
    }
    if (diffMinutes < 15) {
      return `Thời gian đặt chỗ tối thiểu là 15 phút (hiện tại: ${diffMinutes} phút). Vui lòng chọn giờ kết thúc muộn hơn.`;
    }
    return null;
  }, [diffMs, diffMinutes, startTime, endTime]);

  const handleAutoAdvanceEndDate = () => {
    const startD = new Date(bookingDate);
    startD.setDate(startD.getDate() + 1);
    const y = startD.getFullYear();
    const m = String(startD.getMonth() + 1).padStart(2, '0');
    const d = String(startD.getDate()).padStart(2, '0');
    const nextDateStr = `${y}-${m}-${d}`;
    setEndDate(nextDateStr);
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
    setEndDate(`${y}-${m}-${d}`);
    setEndTime(`${h}:${min}`);
    toast.success(`Đã đặt lại giờ kết thúc: ${h}:${min} (${d}/${m}/${y})`);
  };

  // Vehicles state
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [isLoadingVehicles, setIsLoadingVehicles] = useState<boolean>(true);
  const [isAddVehicleModalOpen, setIsAddVehicleModalOpen] = useState(false);

  // Modal states
  const [activePaymentBooking, setActivePaymentBooking] = useState<BookingReservation | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Load user vehicles & auto-sync slotType to vehicle type
  const loadVehicles = async () => {
    setIsLoadingVehicles(true);
    try {
      const res = await vehicleService.getMyVehicles();
      const list = res.vehicles || [];
      setVehicles(list);
      if (list.length > 0) {
        const initialVehicle = list.find((v) => v.id === selectedVehicleId) || list[0];
        setSelectedVehicleId(initialVehicle.id);
        const isEv = initialVehicle.type === 'ev' || initialVehicle.model?.toLowerCase().includes('vf');
        setSlotType(isEv ? 'ev' : 'standard');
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

  // Fee calculation using start date/time and end date/time
  const durationHours = useMemo(() => {
    return bookingService.calculateDurationHoursWithDates(
      bookingDate,
      startTime,
      endDate,
      endTime
    );
  }, [bookingDate, startTime, endDate, endTime]);

  // Fee calculation responsive to lot pricing, EV multiplier, grace period, and overnight surcharge
  const fees = useMemo(() => {
    return bookingService.calculateFees(durationHours, slotType, lotPricing, {
      startDate: bookingDate,
      startTime,
      endDate,
      endTime,
    });
  }, [durationHours, slotType, lotPricing, bookingDate, startTime, endDate, endTime]);

  const durationText = useMemo(() => {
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
  }, [durationHours]);

  // Overnight window handler
  const handleApplyOvernightWindow = () => {
    setStartTime('22:00');
    const d = new Date(bookingDate);
    d.setDate(d.getDate() + 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    setEndDate(`${y}-${m}-${day}`);
    setEndTime('06:00');
    toast.info('Đã áp dụng khung giờ gửi xe qua đêm (22:00 – 06:00 sáng hôm sau)');
  };

  // Submit booking
  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!slotCode) {
      toast.error('Vui lòng chọn một ô đỗ xe trên sơ đồ.');
      return;
    }

    if (!selectedVehicle) {
      toast.error('Vui lòng chọn xe đã đăng ký để đặt chỗ.');
      return;
    }

    if (timeErrorNotice) {
      toast.error(timeErrorNotice);
      return;
    }

    setIsSubmitting(true);
    try {
      const newBooking = await bookingService.createBooking(
        {
          lotId,
          lotName,
          floorNumber,
          floorName,
          slotCode,
          slotType,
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

      toast.success(`Tạo đơn đặt chỗ ${newBooking.bookingCode} thành công!`);
      setActivePaymentBooking(newBooking);
    } catch (err: any) {
      toast.error(err?.message || 'Không thể tạo đơn đặt chỗ. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] transition-colors">
      <LotDetailHeader activeTab='booking' />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24">
        {/* Top Header & Page Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2.5">
              <span>Đặt chỗ trước bãi đỗ xe</span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] font-semibold border border-[var(--primary)]/20">
                SpaceIn Reservation
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
              Bảo lưu ô đỗ an toàn, nhận diện biển số tự động khi vào cổng
            </p>
          </div>

          {/* Tab Navigation: Đặt chỗ mới / Lịch sử */}
          <div className="inline-flex rounded-xl p-1 bg-[var(--bg-surface)] border border-[var(--border-main)] text-xs sm:text-sm font-semibold shadow-xs">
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
          /* FORM ĐẶT CHỖ MỚI */
          <form onSubmit={handleCreateBooking} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column: Form Details (8 cols) */}
            <div className="lg:col-span-8 space-y-6">
              {/* Card 1: Chọn ô đỗ & Mô hình bãi xe */}
              <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center">
                      <MapPin className="size-4" />
                    </div>
                    <div>
                      <h2 className="text-sm sm:text-base font-bold">1. Vị trí ô đỗ & Bãi xe</h2>
                      <p className="text-xs text-[var(--text-muted)]">
                        Xem và chọn ô đỗ mong muốn từ mô hình 2D/3D của bãi
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('/find')}
                    className="px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
                    title="Quay lại danh sách bãi xe"
                  >
                    <ArrowLeft className="size-3.5" />
                    <span>Đổi bãi xe khác</span>
                  </button>
                </div>

                {/* Inline Choosing Slot View (on top of [selected slot]) */}
                <BookingSlotPickerInline
                  lotId={lotId}
                  lotName={lotName}
                  floorNumber={floorNumber}
                  floorName={floorName}
                  selectedSlotCode={slotCode}
                  selectedSlotFloorNumber={slotFloorNumber}
                  selectedSlotFloorName={slotFloorName}
                  onFloorChange={(newFloor, newFloorName) => {
                    setFloorNumber(newFloor);
                    setFloorName(newFloorName);
                  }}
                  onSelectSlot={(selected) => {
                    setSlotCode(selected.slotCode);
                    setSlotType(selected.slotType);
                    setSlotFloorNumber(selected.floorNumber);
                    setSlotFloorName(selected.floorName);
                    setFloorNumber(selected.floorNumber);
                    setFloorName(selected.floorName);
                    toast.success(`Đã chọn ô đỗ ${selected.slotCode} (${selected.floorName})`);
                  }}
                />

                {/* Selected Slot Presentation (positioned directly beneath the slot picker) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)]/40 border border-[var(--border-main)]">
                    <div className="text-[11px] text-[var(--text-muted)] font-medium">Bãi đỗ xe</div>
                    <div className="text-sm font-bold mt-0.5 truncate">{lotName}</div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)]/40 border border-[var(--border-main)]">
                    <div className="text-[11px] text-[var(--text-muted)] font-medium">Tầng / Khu vực ô đỗ</div>
                    <div className="text-sm font-bold mt-0.5 flex items-center justify-between">
                      <span>{slotFloorName || floorName}</span>
                      {floorNumber !== slotFloorNumber && slotCode && (
                        <button
                          type="button"
                          onClick={() => {
                            setFloorNumber(slotFloorNumber);
                            setFloorName(slotFloorName);
                          }}
                          className="text-[11px] text-[var(--primary)] hover:underline font-semibold cursor-pointer"
                        >
                          (Về tầng của ô)
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[var(--primary)]/10 border border-[var(--primary)]/20">
                    <div className="text-[11px] text-[var(--primary)] font-semibold flex items-center justify-between">
                      <span>Ô đỗ được chọn</span>
                      {slotType === 'ev' && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-500 border border-blue-500/20 font-bold">
                          Sạc EV
                        </span>
                      )}
                    </div>
                    <div className="text-lg font-bold font-mono text-[var(--primary)] mt-0.5">
                      {slotCode || 'Chưa chọn'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 2: Lịch đặt chỗ (Date & Time in same line, same box) */}
              <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center">
                      <Clock className="size-4" />
                    </div>
                    <div>
                      <h2 className="text-sm sm:text-base font-bold">2. Thời gian đặt chỗ</h2>
                      <p className="text-xs text-[var(--text-muted)]">
                        Ngày và giờ đặt chỗ trên cùng một dòng, thời gian giữ chỗ tối thiểu 15 phút
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] border border-[var(--primary)]/20">
                      Tối thiểu 15'
                    </span>
                  </div>
                </div>

                {/* Unified Date & Time blocks on 2 lines */}
                <div className="flex flex-col gap-3.5">
                  {/* Line 1: Start Date & Time */}
                  <DateTimeCombinedBlockPicker
                    label="Thời gian bắt đầu"
                    idPrefix="start-dt"
                    dateValue={bookingDate}
                    timeValue={startTime}
                    minDate={todayStr}
                    onDateChange={handleBookingDateChange}
                    onTimeChange={handleStartTimeChange}
                  />

                  {/* Line 2: End Date & Time (Allows free cycling 23 -> 00 -> 01 with error notice if invalid) */}
                  <DateTimeCombinedBlockPicker
                    label="Thời gian kết thúc dự kiến"
                    idPrefix="end-dt"
                    dateValue={endDate}
                    timeValue={endTime}
                    minDate={bookingDate}
                    onDateChange={handleEndDateChange}
                    onTimeChange={handleEndTimeChange}
                    error={timeErrorNotice}
                    onAutoAdvanceEndDate={handleAutoAdvanceEndDate}
                    onResetTimePlusOneHour={handleResetTimePlusOneHour}
                  />
                </div>

                {/* Estimated duration moved below */}
                <div className="flex items-center justify-between pt-2.5 border-t border-[var(--border-main)]/60 text-xs">
                  <span className="text-[var(--text-muted)]">Thời gian giữ chỗ dự kiến:</span>
                  <div className="font-mono text-xs sm:text-sm text-[var(--text-muted)]">
                    (Ước tính: <strong className="text-[var(--primary)] font-bold">{durationText}</strong>)
                  </div>
                </div>
              </div>

              {/* Card 3: Chọn xe đã đăng ký */}
              <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center">
                      <Car className="size-4" />
                    </div>
                    <div>
                      <h2 className="text-sm sm:text-base font-bold">3. Phương tiện đặt chỗ</h2>
                      <p className="text-xs text-[var(--text-muted)]">
                        Hệ thống chỉ chấp nhận xe ô tô đã đăng ký trong tài khoản của bạn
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

                {isLoadingVehicles ? (
                  <div className="p-6 text-center text-xs text-[var(--text-muted)] flex items-center justify-center gap-2">
                    <RefreshCw className="size-4 animate-spin text-[var(--primary)]" />
                    <span>Đang tải danh sách phương tiện...</span>
                  </div>
                ) : vehicles.length === 0 ? (
                  /* NO VEHICLE WARNING NOTICE */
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
                  /* VEHICLE SELECTOR CARDS */
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {vehicles.map((v) => {
                      const isSelected = selectedVehicleId === v.id;
                      return (
                        <div
                          key={v.id}
                          onClick={() => {
                            setSelectedVehicleId(v.id);
                            const isEv = v.type === 'ev' || v.model?.toLowerCase().includes('vf');
                            setSlotType(isEv ? 'ev' : 'standard');
                          }}
                          className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                            isSelected
                              ? 'bg-[var(--primary)]/10 border-[var(--primary)] shadow-sm'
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
                              <Car className="size-5" />
                            </div>
                            <div>
                              <div className="font-mono font-bold text-sm">{v.licensePlate}</div>
                              <div className="text-xs text-[var(--text-muted)]">
                                {v.brand} {v.model} • {v.color || 'Tiêu chuẩn'}
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0 flex items-center gap-1.5">
                            {v.type === 'ev' && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-blue-500/10 text-blue-500 font-semibold border border-blue-500/20">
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
                    })}
                  </div>
                )}
              </div>

              {/* Card 4: Biểu phí bãi đỗ xe (Niêm yết minh bạch, phản hồi theo phương tiện) */}
              <LotFeeSection
                lotName={lotName}
                slotType={slotType}
                pricing={lotPricing}
                bookingDate={bookingDate}
                startTime={startTime}
                endDate={endDate}
                endTime={endTime}
                durationHours={durationHours}
              />
            </div>

            {/* Right Column: Fee Summary, Notice, Submit (4 cols) */}
            <div className="lg:col-span-4 space-y-6">
              <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-5 sticky top-24">
                <h3 className="text-base font-bold pb-3 border-b border-[var(--border-main)] flex items-center gap-2">
                  <CreditCard className="size-4 text-[var(--primary)]" />
                  <span>Chi phí đặt chỗ</span>
                </h3>

                {/* Breakdown */}
                <div className="space-y-3 text-xs sm:text-sm">
                  <div className="flex justify-between items-center text-[var(--text-muted)]">
                    <span>Phí giữ chỗ bảo lưu vị trí:</span>
                    <span className="font-mono font-semibold text-[var(--text-main)]">
                      {fees.reservationFee.toLocaleString('vi-VN')} đ
                    </span>
                  </div>

                  <div className="flex justify-between items-center text-[var(--text-muted)]">
                    <span>
                      Tạm tính gửi xe ({durationText} × {Math.round(fees.hourlyRate / 1000)}k/h):
                    </span>
                    <span className="font-mono font-semibold text-[var(--text-main)]">
                      {fees.estimatedParkingFee.toLocaleString('vi-VN')} đ
                    </span>
                  </div>

                  {fees.isGraceApplied && (
                    <div className="flex justify-between items-center text-emerald-500 text-xs">
                      <span>Miễn phí 15 phút đầu:</span>
                      <span className="font-mono font-semibold">0 đ</span>
                    </div>
                  )}

                  {fees.isOvernightApplied && fees.overnightFee > 0 && (
                    <div className="flex justify-between items-center text-purple-400 text-xs">
                      <span>Phụ phí gửi xe qua đêm:</span>
                      <span className="font-mono font-semibold">
                        +{fees.overnightFee.toLocaleString('vi-VN')} đ
                      </span>
                    </div>
                  )}

                  <div className="pt-3 border-t border-[var(--border-main)] flex justify-between items-baseline">
                    <span className="font-bold text-sm">Tổng thanh toán:</span>
                    <span className="font-mono font-bold text-xl sm:text-2xl text-[var(--primary)]">
                      {fees.totalFee.toLocaleString('vi-VN')} đ
                    </span>
                  </div>
                </div>

                {/* 15-MINUTE PAYMENT TIMEOUT NOTICE */}
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-500 text-xs space-y-1.5">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="size-4 shrink-0" />
                    <span>Lưu ý quan trọng khi giữ chỗ</span>
                  </div>
                  <p className="text-[11px] text-amber-500/90 leading-relaxed">
                    Sau khi nhấn tạo đặt chỗ, hệ thống sẽ bảo lưu vị trí ô đỗ trong <strong>15 phút</strong>. Quý khách vui lòng tiến hành thanh toán qua cổng VNPay để hoàn tất. Quá 15 phút không thanh toán, đặt chỗ sẽ tự động bị hủy.
                  </p>
                </div>

                {/* Summary Pill */}
                <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/40 border border-[var(--border-main)] text-xs text-[var(--text-muted)] space-y-1">
                  <div>
                    Ô đỗ: <strong className="font-mono text-[var(--text-main)]">{slotCode}</strong> ({lotName})
                  </div>
                  <div>
                    Biển số: <strong className="font-mono text-[var(--text-main)]">{selectedVehicle?.licensePlate || 'Chưa chọn'}</strong>
                  </div>
                  <div>
                    Thời gian:{' '}
                    <strong className="text-[var(--text-main)] font-mono">
                      {bookingDate === endDate
                        ? `${formatToDdMmYy(bookingDate)} (${startTime} – ${endTime})`
                        : `${formatToDdMmYy(bookingDate)} ${startTime} – ${formatToDdMmYy(endDate)} ${endTime}`}
                    </strong>
                  </div>
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={isSubmitting || !selectedVehicle || !slotCode || Boolean(timeErrorNotice)}
                  className="w-full py-3.5 px-4 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-sm shadow-md shadow-[var(--primary-glow)] disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CreditCard className="size-4" />
                  <span>{isSubmitting ? 'Đang tạo đơn...' : 'Tạo đặt chỗ & Thanh toán qua VNPay'}</span>
                </button>

                <div className="flex items-center justify-center gap-2 text-xs text-[var(--text-muted)] pt-1">
                  <ShieldCheck size={14} className="text-emerald-500" />
                  <span>Bảo mật giao dịch bằng chuẩn HMAC-SHA512 qua VNPay Sandbox</span>
                </div>
              </div>
            </div>
          </form>
        )}
      </main>


      {/* Payment & QR Modal with 15-minute countdown */}
      {activePaymentBooking && (
        <BookingPaymentModal
          booking={activePaymentBooking}
          isOpen={true}
          onClose={() => {
            setActivePaymentBooking(null);
            // Switch to history tab to view newly placed booking
            setActiveTab('history');
          }}
          onPaymentSuccess={() => {
            loadVehicles();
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
    </div>
  );
};

export default BookingPage;
