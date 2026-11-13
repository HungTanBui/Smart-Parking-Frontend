import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useLocation, useParams, useNavigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useThemeStore } from '@/stores/useThemeStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import { useUserStore } from '@/stores/useUserStore';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import LotDetailSidebar from '@/components/lot-detail/LotDetailSidebar';
import MapToolbar from '@/components/lot-detail/MapToolbar';
import { type SpotInfo } from '@/components/lot-detail/SelectedSpotCard';
import MapLegend from '@/components/lot-detail/MapLegend';
import ParkingCanvas from '@/three-engine/ParkingCanvas';
import ParkingSVGMap from '@/components/lot-detail/ParkingSVGMap';
import OutdoorParkingSVGMap from '@/components/lot-detail/OutdoorParkingSVGMap';
import UndergroundParkingSVGMap from '@/components/lot-detail/UndergroundParkingSVGMap';
import DiagonalParkingSVGMap from '@/components/lot-detail/DiagonalParkingSVGMap';
import SessionDetailModal from '@/components/checkin/SessionDetailModal';
import DynamicPricingNotice from '@/components/lot-detail/DynamicPricingNotice';
import { askNavi, listenForSlot } from '@/components/lot-detail/naviSlot';
import { SignalRService } from '@/services/realtime/signalr.service';
import { isSlotEventForLot } from '@/services/realtime/slotEventLot';
import { ParkingSpotService, ParkingFacilityInfoDto, normalizeSlotStatus } from '@/services/api/parking-spot.service';
import { checkinService, ParkingSessionSummary, SessionHistoryItem } from '@/services/api/checkin.service';
import { toast } from 'sonner';
// @ts-ignore
import { bus } from '@/three-engine/building/core/EventBus.js';

export interface LotOverviewPageProps {
  initialTab?: 'overview' | 'pricing';
  isStaffView?: boolean;
  staffLotId?: string;
}

export const LotOverviewPage: React.FC<LotOverviewPageProps> = ({
  initialTab = 'overview',
  isStaffView = false,
  staffLotId,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isLoggedIn, role, assignedLots } = useUserStore();
  const { activeLotId, setActiveLot } = useParkingLotStore();
  const { theme } = useThemeStore();
  const params = useParams<{ lotId: string }>();

  const isStaff = isStaffView || role === 'staff' || (typeof window !== 'undefined' && (location.pathname.includes('/staff') || window.location.pathname.includes('/staff')));

  // Đối với nhân viên, nghiêm ngặt ràng buộc bãi hiển thị phải nằm trong danh sách bãi được phân công
  const staffMatchedLot = isStaff && assignedLots?.length > 0
    ? (assignedLots.find((l) => l.id === staffLotId || l.code === staffLotId)
       || (params.lotId ? assignedLots.find((l) => l.id === params.lotId || l.code === params.lotId) : undefined)
       || assignedLots.find((l) => l.id === activeLotId || l.code === activeLotId)
       || assignedLots[0])
    : null;

  const effectiveLotId = isStaff
    ? (staffMatchedLot?.id || staffMatchedLot?.code || staffLotId)
    : (params.lotId || activeLotId || 'lot-central');
  const lotId = effectiveLotId || 'lot-central';

  const [facilityInfo, setFacilityInfo] = useState<ParkingFacilityInfoDto | null>(null);

  const isDiagonal =
    lotId === 'lot-diagonal' ||
    lotId === 'lot-outdoor-d' ||
    lotId === 'lot-d' ||
    lotId?.includes('diagonal') ||
    (staffMatchedLot?.code?.toLowerCase().includes('diagonal') ?? false) ||
    (staffMatchedLot?.name?.toLowerCase().includes('ngoài trời d') ?? false) ||
    (facilityInfo?.name?.toLowerCase().includes('ngoài trời d') ?? false) ||
    (facilityInfo?.name?.toLowerCase().includes('diagonal') ?? false);

  const isOutdoor = !isDiagonal && (
    lotId === 'lot-outdoor' ||
    lotId === 'lot-b' ||
    lotId?.includes('outdoor') ||
    lotId?.toLowerCase() === '173144ff-f269-407c-921c-a38255947946' ||
    staffMatchedLot?.id?.toLowerCase() === '173144ff-f269-407c-921c-a38255947946' ||
    (staffMatchedLot?.code?.toLowerCase().includes('outdoor') ?? false) ||
    (staffMatchedLot?.name?.toLowerCase().includes('ngoài trời') ?? false) ||
    (facilityInfo?.name?.toLowerCase().includes('ngoài trời') ?? false)
  );

  const isUnderground =
    lotId === 'lot-underground' ||
    lotId === 'lot-c' ||
    lotId?.includes('underground') ||
    (staffMatchedLot?.code?.toLowerCase().includes('underground') ?? false) ||
    (staffMatchedLot?.name?.toLowerCase().includes('ngầm') ?? false) ||
    (facilityInfo?.name?.toLowerCase().includes('ngầm') ?? false);

  // Backend code của bãi xe (truyền cho facility-info và danh sách slot)
  const lotCode = isStaff
    ? (staffMatchedLot?.code || staffMatchedLot?.id || (isDiagonal ? 'lot-diagonal' : isUnderground ? 'lot-underground' : isOutdoor ? 'lot-outdoor' : 'bai-xe-nguyen-hue'))
    : (isDiagonal ? 'lot-diagonal' : isUnderground ? 'lot-underground' : isOutdoor ? 'lot-outdoor' : (lotId === 'lot-central' ? 'bai-xe-nguyen-hue' : lotId));

  const formatFloorName = (name: string, index: number) => {
    if (isDiagonal) return 'Ngoài trời';
    if (isUnderground) return index === 0 ? 'Tầng B1' : 'Tầng B2';
    if (index === 0) return 'Tầng G';
    if (index > 0) return `Tầng ${index}`;
    if (!name) return 'Tầng G';
    const clean = name.replace(/\s*\([^)]*\)/g, '').trim();
    if (clean.toLowerCase().includes('trệt') || clean.toLowerCase().includes('ground') || clean.toLowerCase() === 'floor g' || clean === 'G') return 'Tầng G';
    if (clean.toLowerCase().startsWith('floor ')) return `Tầng ${clean.slice(6)}`;
    return clean;
  };

  const cleanSlotCode = (code: string) => {
    if (!code) return '';
    return code.replace(/^(\d+|G|F\d+)-/i, '').trim();
  };

  const isEvParkingSlot = (slot: { id?: string; isEV?: boolean; slotType?: number | string }) =>
    slot.isEV === true ||
    slot.slotType === 3 ||
    String(slot.slotType).toLowerCase() === 'ev' ||
    Boolean(slot.id?.toUpperCase().includes('EV'));

  const floorList = isOutdoor
    ? [{ index: 0, label: 'Ngoài trời' }]
    : isUnderground
    ? [
        { index: 0, label: 'Tầng B1' },
        { index: 1, label: 'Tầng B2' },
      ]
    : (facilityInfo?.floors && facilityInfo.floors.length > 0
      ? facilityInfo.floors.map((f) => ({ index: f.floorNumber, label: formatFloorName(f.name, f.floorNumber) }))
      : [
        { index: 0, label: 'Tầng G' },
        { index: 1, label: 'Tầng 1' },
        { index: 2, label: 'Tầng 2' },
        { index: 3, label: 'Tầng 3' },
      ]);

  // A slot Navi picked, as the legend and sidebar show it
  const spotFor = (slotCode: string, floorNumber: number): SpotInfo => {
    const cleanId = cleanSlotCode(slotCode);
    const zoneCode = cleanId.match(/([A-Z]+)\d+$/)?.[1] || cleanId.slice(0, 1);
    return {
      id: cleanId,
      slotType: isEvParkingSlot({ id: cleanId }) ? 'ev' : 'standard',
      floorName: floorList.find((f) => f.index === floorNumber)?.label ?? `Tầng ${floorNumber}`,
      zone: zoneCode ? `Zone ${zoneCode}` : 'Zone A',
      pricePer90Min: '30.000 đ',
      isNearElevator: false,
      status: 'available',
    };
  };
  // Opened from Navi's "Xem ô …" link: start on that slot
  const linkedSlot = searchParams.get('slot');
  const linkedFloor = Number(searchParams.get('floor') ?? 0);

  const [activeTab, setActiveTab] = useState<'overview' | 'pricing'>(initialTab);

  // Khi vào xem slot của staff hoặc xem chi tiết bãi C (ngầm), mặc định luôn hiển thị map 2D trước tiên theo yêu cầu
  const [viewMode, setViewMode] = useState<'3d' | '2d' | 'sky'>(() => {
    if (isStaff) {
      const urlView = searchParams.get('view');
      if (urlView === '3d' || urlView === '2d' || urlView === 'sky') return urlView;
      return '2d';
    }
    // Đối với Bãi C (Bãi ngầm): Luôn xem phần 2D trước theo yêu cầu của người dùng
    if (isUnderground) {
      const urlView = searchParams.get('view');
      if (urlView === '3d' || urlView === 'sky') return urlView;
      return '2d';
    }
    const urlView = searchParams.get('view');
    if (urlView === '3d' || urlView === '2d' || urlView === 'sky') return urlView;
    if (location.pathname.endsWith('/map')) return '3d';
    return '2d';
  });

  // Mặc định: Nếu ở chế độ 2D -> xem tầng G / Tầng B1 (0); Nếu ở 3D -> mặc định xem toàn cảnh (null)
  const [currentFloor, setCurrentFloor] = useState<number | null>(() => {
    if (linkedSlot && !isOutdoor) return linkedFloor;
    const initialView = isStaff ? '2d' : (searchParams.get('view') || (location.pathname.endsWith('/map') ? '3d' : '2d'));
    if (initialView === '3d' || initialView === 'sky') {
      return isOutdoor ? 0 : null;
    }
    return 0;
  });
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => typeof window !== 'undefined' && window.innerWidth < 1024);

  // Navi's lot chips ask about the lot on screen; staff keep their assigned lot in the store, so only customers and guests.
  // The fallback names cover the moment before the lot info loads.
  const lotName = facilityInfo?.name
    ?? (isDiagonal ? 'Bãi xe ngoài trời D' : isUnderground ? 'Bãi xe ngầm C' : isOutdoor ? 'Bãi xe ngoài trời B' : 'Bãi xe nhiều tầng A');
  useEffect(() => {
    if (isStaff) return;
    setActiveLot({ id: lotCode, name: lotName });
    return () => setActiveLot(null);
  }, [isStaff, lotCode, lotName, setActiveLot]);

  // Tải thông tin tổng quan bãi xe từ Database khi mount
  useEffect(() => {
    ParkingSpotService.getFacilityInfo(lotCode).then((info) => {
      if (info) {
        setFacilityInfo({
          ...info,
          imageUrl:
            info.imageUrl ||
            (isDiagonal ? '/lot-outdoor-d.jpg' : isUnderground ? '/lot-underground.jpg' : isOutdoor ? '/lot-outdoor-b.jpg' : '/parking_cctv.jpg'),
        });
      } else if (isDiagonal) {
        setFacilityInfo({
          id: 'lot-diagonal',
          code: 'lot-diagonal',
          name: 'Bãi xe ngoài trời D',
          address: '1 Võ Văn Ngân, Phường Linh Chiểu, TP. Thủ Đức, TP. Hồ Chí Minh',
          totalFloors: 1,
          totalCapacity: 144,
          availableSlots: 62,
          occupiedSlots: 60,
          reservedSlots: 22,
          maintenanceSlots: 0,
          width: 116,
          depth: 120,
          floorHeight: 0,
          imageUrl: '/lot-outdoor-d.jpg',
          floors: [
            {
              floorNumber: 0,
              name: 'Ngoài trời',
              totalSlots: 144,
              availableSlots: 62,
            },
          ],
        });
      } else if (isOutdoor) {
        setFacilityInfo({
          id: 'lot-outdoor',
          code: 'lot-outdoor',
          name: 'Bãi xe ngoài trời B',
          address: '550 Cách Mạng Tháng Tám, Nhiêu Lộc, Hồ Chí Minh, Việt Nam',
          totalFloors: 1,
          totalCapacity: 232,
          availableSlots: 68,
          occupiedSlots: 108,
          reservedSlots: 56,
          maintenanceSlots: 0,
          width: 100,
          depth: 120,
          floorHeight: 0,
          imageUrl: '/lot-outdoor-b.jpg',
          floors: [
            {
              floorNumber: 0,
              name: 'Ngoài trời',
              totalSlots: 232,
              availableSlots: 68,
            },
          ],
        });
      } else if (isUnderground) {
        setFacilityInfo({
          id: 'lot-underground',
          code: 'lot-underground',
          name: 'Bãi xe ngầm C (SPACEIN Tower)',
          address: '12 Lê Duẩn, Bến Nghé, Quận 1, TP. Hồ Chí Minh',
          totalFloors: 2,
          totalCapacity: 272,
          availableSlots: 185,
          occupiedSlots: 65,
          reservedSlots: 22,
          maintenanceSlots: 0,
          width: 88,
          depth: 49.2,
          floorHeight: 3.6,
          imageUrl: '/lot-underground.jpg',
          floors: [
            {
              floorNumber: 0,
              name: 'Tầng hầm B1',
              totalSlots: 133,
              availableSlots: 85,
            },
            {
              floorNumber: 1,
              name: 'Tầng hầm B2',
              totalSlots: 139,
              availableSlots: 100,
            },
          ],
        });
      } else if (!isStaff && params.lotId && !['lot-central', 'lot-a', 'lot-outdoor', 'lot-b', 'lot-underground', 'lot-c', 'lot-diagonal', 'lot-outdoor-d', 'lot-d'].includes(params.lotId)) {
        // An unknown id ("/lots/B/map") used to show lot A silently (team audit 29/10)
        toast.error('Không tìm thấy bãi xe này.');
        navigate('/find', { replace: true });
      }
    });
  }, [lotCode, isOutdoor, isUnderground, isDiagonal, isStaff, params.lotId, navigate]);

  // Khi hoàn thành chuyển động thu gọn/mở rộng sidebar, cập nhật resize 1 lần để Three.js căn nét tuyệt đối
  useEffect(() => {
    const timer = setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 310);
    return () => clearTimeout(timer);
  }, [isSidebarCollapsed]);

  // Khi chuyển lại chế độ 3D, kích hoạt resize nhẹ để Three.js khớp khung nhìn mượt mà
  useEffect(() => {
    if (viewMode === '3d') {
      const timer = setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [viewMode]);

  const [selectedSpot, setSelectedSpot] = useState<SpotInfo | null>(
    linkedSlot ? spotFor(linkedSlot, linkedFloor) : null
  );
  // Drives camera focus: { id } by spot id, or { code } by slot code (Navi link)
  const [focusSlot, setFocusSlot] = useState<{ code: string } | null>(
    linkedSlot ? { code: linkedSlot } : null
  );

  // Tra cứu phiên gửi xe đang hoạt động và quản lý modal chi tiết cho Staff
  const [activeSession, setActiveSession] = useState<ParkingSessionSummary | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  useEffect(() => {
    if (!isStaff || !selectedSpot || selectedSpot.status !== 'occupied') {
      setActiveSession(null);
      return;
    }

    let isMounted = true;
    checkinService
      .lookupActiveSessionBySlot(selectedSpot.id, staffMatchedLot?.id || lotId)
      .then((res) => {
        if (isMounted) {
          setActiveSession(res);
        }
      })
      .catch(() => {
        if (isMounted) {
          setActiveSession(null);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [selectedSpot?.id, selectedSpot?.status, staffMatchedLot?.id, lotId]);

  // Nghe sự kiện Tour Auto Play từ Toolbar
  React.useEffect(() => {
    const unsubReqStart = bus.on('tour:request-start', () => {
      handleFloorChange(null);
      handleViewModeChange('3d');
    });
    const unsubStart = bus.on('tour:started', () => {
      handleFloorChange(null);
      handleViewModeChange('3d');
    });
    const unsubComp = bus.on('tour:completed', () => {
      handleFloorChange(null);
    });
    const unsubStop = bus.on('tour:stopped', () => {
      handleFloorChange(null);
    });
    return () => {
      unsubReqStart?.();
      unsubStart?.();
      unsubComp?.();
      unsubStop?.();
    };
  }, []);

  // Kết nối SignalR và cập nhật selectedSpot nếu ô đang chọn bị thay đổi trạng thái
  useEffect(() => {
    const unsub = SignalRService.onSlotStatusChanged((updatedSlot) => {
      if (!isSlotEventForLot(updatedSlot, lotCode)) return;
      setSelectedSpot((prev) => {
        if (!prev || prev.id !== updatedSlot.slotCode) return prev;
        const newStatus = normalizeSlotStatus(updatedSlot.status);
        return {
          ...prev,
          status: newStatus,
        };
      });
      // Tự động đồng bộ lại số liệu thống kê bãi xe từ Database khi có biến động slot
      ParkingSpotService.getFacilityInfo(lotCode).then((info) => {
        if (info) setFacilityInfo(info);
      });
    });

    return () => {
      unsub();
    };
  }, [lotCode]);

  const handleFloorChange = (floorIndex: number | null) => {
    const nextFloor = isOutdoor ? 0 : floorIndex;
    setCurrentFloor(nextFloor);
    bus.emit('ui:isolate-floor', nextFloor);
  };

  const handleViewModeChange = useCallback((mode: '3d' | '2d' | 'sky') => {
    setViewMode(mode);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('spacein_lot_view_mode', mode);
      } catch { }
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('view', mode);
        return next;
      },
      { replace: true }
    );
    if (mode === '3d' || mode === 'sky') {
      // Khi bật qua map 3D: luôn mặc định là để toàn cảnh (Tất cả tầng) và có xe
      handleFloorChange(isOutdoor ? 0 : null);
      setSelectedSpot(null);
      setFocusSlot(null);
      bus.emit('slot:clear-selection');
      bus.emit('camera:preset', mode === 'sky' ? 'sky' : 'overview');
      bus.emit('ui:toggle-vehicles', true);
    } else if (mode === '2d' && currentFloor === null) {
      // Chuyển sang 2D: Mặc định chọn Tầng G nếu trước đó đang xem toàn cảnh 3D
      handleFloorChange(0);
    }
  }, [currentFloor, setSearchParams, isOutdoor]);

  // A slot Navi picked in the chat: 2D switches floor and Navi walks there, 3D flies the camera to it
  const selectSlot = (slotCode: string, floorNumber: number, view?: '2d' | '3d') => {
    if (view && view !== viewMode) handleViewModeChange(view);
    handleFloorChange(floorNumber);
    setSelectedSpot(spotFor(slotCode, floorNumber));
    setFocusSlot({ code: slotCode });
  };

  // No dependency list: re-subscribing each render is cheap and always uses the current selectSlot
  useEffect(() => listenForSlot(lotCode, (slot) => selectSlot(slot.slotCode, slot.floorNumber, slot.view)));

  // "Chỗ tối ưu (AI)": Navi picks the slot from live Backend data and the user's vehicles, then answers in the chat
  const handleSelectOptimalSpot = () => {
    askNavi(`Gợi ý chỗ đỗ tối ưu cho mình ở ${lotName}`, { quiet: true });
  };

  const isGuest = !isLoggedIn || role === 'guest';

  const handleBookRandomSpot = () => {
    const floorIndex = currentFloor ?? 0;
    const floorName = floorList.find((f) => f.index === floorIndex)?.label || `Tầng ${floorIndex}`;
    navigate(
      `/booking?lotId=${encodeURIComponent(lotCode || lotId)}&lotRouteId=${encodeURIComponent(params.lotId || lotId)}&lotName=${encodeURIComponent(lotName)}&lotAddress=${encodeURIComponent(facilityInfo?.address || '')}&floor=${floorIndex}&floorName=${encodeURIComponent(floorName)}&slotType=standard`
    );
  };

  const handleBookSpot = (spotId: string) => {
    if (isGuest) {
      toast('Khách vãng lai chỉ có thể đặt ô ngẫu nhiên. Vui lòng đăng nhập để chọn đích danh ô này.', {
        action: {
          label: 'Đăng nhập',
          onClick: () => navigate('/login', { state: { from: location } }),
        },
      });
      return;
    }
    const cleanId = cleanSlotCode(spotId);
    const floorIndex = currentFloor ?? 0;
    const floorName = floorList.find((f) => f.index === floorIndex)?.label || `Tầng ${floorIndex}`;
    const isEV = selectedSpot?.id === cleanId
      ? selectedSpot.slotType === 'ev'
      : isEvParkingSlot({ id: cleanId });

    navigate(
      `/booking?lotId=${encodeURIComponent(lotCode || lotId)}&lotRouteId=${encodeURIComponent(params.lotId || lotId)}&lotName=${encodeURIComponent(lotName)}&lotAddress=${encodeURIComponent(facilityInfo?.address || '')}&slotCode=${encodeURIComponent(cleanId)}&floor=${floorIndex}&floorName=${encodeURIComponent(floorName)}&slotType=${isEV ? 'ev' : 'standard'}`
    );
  };

  const handleTabChange = (tab: 'overview' | 'pricing') => {
    setActiveTab(tab);
  };

  if (isStaff && (!assignedLots || assignedLots.length === 0)) {
    return (
      <div className="min-h-screen w-full flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] transition-colors">
        <LotDetailHeader activeTab="map" />
        <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-6 flex flex-col items-center justify-center">
          <div className="w-full max-w-2xl flex flex-col items-center justify-center p-8 sm:p-12 text-center bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl my-6 shadow-sm animate-in fade-in duration-200">
            <div className="w-16 h-16 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 mb-4 shadow-xs">
              <ShieldAlert className="size-8" />
            </div>
            <h2 className="text-xl font-bold text-[var(--text-main)] mb-2">Chưa Được Phân Công Bãi Trực</h2>
            <p className="text-sm text-[var(--text-muted)] max-w-md mb-6 leading-relaxed">
              Tài khoản nhân viên của bạn hiện tại chưa được gán vào bất kỳ bãi đỗ xe nào trong hệ thống. Vui lòng liên hệ Quản trị viên (Admin) hoặc Trưởng ca để được phân công trước khi theo dõi mô hình 2D/3D của bãi đỗ xe.
            </p>
          </div>
        </main>
      </div>
    );
  }

  // Khởi tạo model phiên gửi xe khi mở modal chi tiết giống bên trang Lịch sử
  const sessionForModal: SessionHistoryItem | null = activeSession
    ? {
        id: activeSession.id,
        sessionCode: activeSession.sessionCode || `SESS-${selectedSpot?.id}`,
        entryLicensePlate: activeSession.entryLicensePlate,
        exitLicensePlate: activeSession.exitLicensePlate,
        slotCode: activeSession.assignedSlotCode || selectedSpot?.id || '',
        vehicleType: 'Ô tô',
        checkInDate: activeSession.checkInDate,
        checkInTime: activeSession.checkInTime,
        checkOutDate: activeSession.checkOutDate,
        checkOutTime: activeSession.checkOutTime,
        totalDuration: activeSession.totalDuration,
        totalFee: activeSession.totalFee,
        status: activeSession.status || 'Active',
        entryConfidence: activeSession.entryConfidence || 98.5,
        exitConfidence: activeSession.exitConfidence,
        entryFullImageUrl: activeSession.entryFullImageUrl || '',
        entryCroppedPlateUrl: activeSession.entryCroppedPlateUrl,
        exitFullImageUrl: activeSession.exitFullImageUrl,
        exitCroppedPlateUrl: activeSession.exitCroppedPlateUrl,
      }
    : selectedSpot && selectedSpot.status === 'occupied'
    ? {
        id: selectedSpot.id,
        sessionCode: `SESS-${selectedSpot.id}`,
        entryLicensePlate: selectedSpot.vehicle?.plate || 'Chưa cập nhật',
        slotCode: selectedSpot.id,
        vehicleType: 'Ô tô',
        checkInDate: new Date().toISOString().split('T')[0],
        checkInTime: selectedSpot.vehicle?.parkedAt || '',
        totalDuration: '',
        totalFee: 0,
        status: 'Active',
        entryConfidence: 98.5,
        entryFullImageUrl: '',
      }
    : null;

  return (
    <div className="w-full h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] overflow-hidden select-none transition-colors">
      {/* 1. Header (Navbar chuẩn theo thiết kế SPACEIN) */}
      <LotDetailHeader activeTab={isStaff ? "map" : "find"} />

      {/* 2. Main Center Split (Sidebar + Canvas luôn hiển thị trên màn hình chính) */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative pb-16 md:pb-0">
        {/* Left Sidebar: Hiển thị nội dung theo Tab [Tổng quan] [Bảng giá] */}
        <LotDetailSidebar
          facilityInfo={facilityInfo}
          onBack={isStaff ? undefined : () => navigate('/find')}
          selectedSpotId={selectedSpot?.id || 'Chưa chọn'}
          onBookSpot={handleBookSpot}
          onBookRandomSpot={handleBookRandomSpot}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          isStaff={isStaff}
        />

        {/* Center / Right: 3D Multi-story Parking Viewer (Luôn hiển thị 100% thời gian) */}
        <main className="flex-1 flex flex-col relative overflow-hidden bg-[var(--bg-page)] min-w-0 w-full h-full">
          {/* Toolbar trên bản đồ 3D / 2D */}
          <MapToolbar
            viewMode={viewMode}
            onViewModeChange={handleViewModeChange}
            onSelectOptimalSpot={handleSelectOptimalSpot}
            isSidebarCollapsed={isSidebarCollapsed}
            onToggleSidebar={() => setIsSidebarCollapsed(false)}
            isStaff={isStaff}
          />

          {/* 3D / 2D Map Area */}
          <div className="flex-1 relative w-full h-full overflow-hidden bg-[var(--scene-bg)]">

            {/* Đổi bãi trực nếu nhân viên được phân công nhiều bãi */}
            {isStaff && assignedLots && assignedLots.length > 1 && (
              <div className="absolute top-1.5 md:top-2 left-4 z-20 flex items-center gap-1.5 p-1.5 rounded-2xl bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-main)] shadow-xl">
                <span className="text-xs font-semibold text-[var(--text-muted)] pl-2">Bãi trực:</span>
                <select
                  value={staffMatchedLot?.id || lotId}
                  onChange={(e) => {
                    const selected = assignedLots.find((l) => l.id === e.target.value);
                    if (selected) {
                      setActiveLot(selected);
                      navigate(`/staff/map?lotId=${selected.id}`);
                    }
                  }}
                  className="px-2.5 py-1 rounded-xl text-xs font-bold bg-[var(--bg-surface-2)] text-[var(--text-main)] border border-[var(--border-main)] cursor-pointer focus:outline-none"
                >
                  {assignedLots.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
            )}



            {/* Floating Floor Selector at Top Right */}
            <div className="absolute top-1.5 md:top-2 right-4 md:right-6 z-20 flex items-center gap-1.5 p-1.5 rounded-2xl bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-main)] shadow-xl overflow-x-auto max-w-[calc(100vw-32px)]">
              {viewMode !== '2d' && floorList.length > 1 && (
                <button
                  onClick={() => handleFloorChange(null)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${currentFloor === null
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                >
                  Tất cả tầng
                </button>
              )}
              {floorList.map((fl) => {
                const activeFloorIndex = viewMode === '2d' ? (currentFloor ?? 0) : currentFloor;
                const isActive = isOutdoor || activeFloorIndex === fl.index;
                return (
                  <button
                    key={fl.index}
                    onClick={() => handleFloorChange(fl.index)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${isActive
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                  >
                    {fl.label}
                  </button>
                );
              })}
              </div>

            {/* Chuyển đổi giữa Mô hình 3D và Bản vẽ 2D SVG: Khi ở chế độ 2D, hoàn toàn giải phóng 3D WebGL để chống lag tuyệt đối */}
            {(viewMode === '3d' || viewMode === 'sky') && (
              <div className="w-full h-full">
                <ParkingCanvas
                  focusSlot={focusSlot}
                  lotId={lotCode || lotId}
                  isOutdoor={isOutdoor}
                  floorId={currentFloor}
                  theme={theme}
                  ui="embedded"
                  isActive={true}
                  className="w-full h-full"
                  onSlotSelect={(slot) => {
                    if (!slot) {
                      setSelectedSpot(null);
                      return;
                    }
                    if (slot.floorIndex !== undefined) {
                      setCurrentFloor(slot.floorIndex);
                    }
                    const cleanId = cleanSlotCode(slot.id);
                    const rawFName = (isDiagonal || isOutdoor)
                      ? 'Ngoài trời'
                      : (floorList.find((f) => f.index === slot.floorIndex)?.label) || slot.floorName || `Tầng ${slot.floorIndex}`;
                    const fName = (isDiagonal || isOutdoor) ? 'Ngoài trời' : formatFloorName(rawFName, slot.floorIndex ?? 0);
                    const rawRow = (slot.zoneName || slot.rowName || (slot.zoneCode || slot.rowCode ? `Zone ${slot.zoneCode || slot.rowCode}` : 'Zone A'))
                      .replace(/\s*\([^)]*\)/g, '')
                      .replace(/\s*[-–—].*$/, '')
                      .replace(/^(khu|zone)\s+/i, '')
                      .trim();
                    const rowLabel = rawRow ? `Zone ${rawRow}` : 'Zone A';
                    setSelectedSpot({
                      id: cleanId,
                      slotType: isEvParkingSlot(slot) ? 'ev' : 'standard',
                      floorName: fName,
                      zone: rowLabel,
                      pricePer90Min: slot.isEV ? '25.000 đ' : '20.000 đ',
                      isNearElevator: slot.col <= 4,
                      status: slot.status,
                      vehicle: slot.vehicle,
                    });
                  }}
                />
              </div>
            )}

            {viewMode === '2d' && (
              <div className="w-full h-full">
                {isDiagonal ? (
                  <DiagonalParkingSVGMap
                    lotId={lotCode || lotId}
                    selectedSlotId={selectedSpot?.id}
                    className="w-full h-full"
                    isStaff={isStaff}
                    onSlotSelect={(slot) => {
                      if (!slot) {
                        setSelectedSpot(null);
                        return;
                      }
                      const cleanId = cleanSlotCode(slot.id);
                      setSelectedSpot({
                        id: cleanId,
                        slotType: isEvParkingSlot(slot) ? 'ev' : 'standard',
                        floorName: 'Ngoài trời',
                        zone: slot.zoneName || `Zone ${slot.zoneCode || ''}`,
                        pricePer90Min: slot.isEV ? '25.000 đ' : '20.000 đ',
                        isNearElevator: false,
                        status: slot.status,
                        vehicle: slot.vehicle,
                      });
                    }}
                  />
                ) : isUnderground ? (
                  <UndergroundParkingSVGMap
                    lotId={lotCode || lotId}
                    floorId={currentFloor}
                    selectedSlotId={selectedSpot?.id}
                    className="w-full h-full"
                    isStaff={isStaff}
                    onSlotSelect={(slot) => {
                      if (!slot) {
                        setSelectedSpot(null);
                        return;
                      }
                      if (slot.floorIndex !== undefined) {
                        setCurrentFloor(slot.floorIndex);
                      }
                      const cleanId = cleanSlotCode(slot.id);
                      const fName = formatFloorName(slot.floorName || (slot.floorIndex === 0 ? 'Tầng B1' : 'Tầng B2'), slot.floorIndex ?? 0);
                      const zoneLetter = slot.zoneCode || slot.rowCode || 'A';
                      const rowLabel = slot.rowName || slot.zoneName || `Khu ${zoneLetter}`;
                      setSelectedSpot({
                        id: cleanId,
                        slotType: isEvParkingSlot(slot) ? 'ev' : 'standard',
                        floorName: fName,
                        zone: rowLabel,
                        pricePer90Min: slot.isEV ? '25.000 đ' : '20.000 đ',
                        isNearElevator: slot.col <= 4 || ((slot.rowCode === 'A' || slot.zoneCode === 'I') && Math.abs(slot.position?.x ?? 0) < 8),
                        status: slot.status,
                        vehicle: slot.vehicle,
                      });
                    }}
                  />) : isOutdoor ? (
                  <OutdoorParkingSVGMap
                    lotId={lotCode || lotId}
                    floorId={currentFloor}
                    selectedSlotId={selectedSpot?.id}
                    className="w-full h-full"
                    isStaff={isStaff}
                    onSlotSelect={(slot) => {
                      if (!slot) {
                        setSelectedSpot(null);
                        return;
                      }
                      const rawZone = (slot.zoneName || slot.rowName || (slot.zoneCode ? `Zone ${slot.zoneCode}` : 'Zone A'))
                        .replace(/\s*\([^)]*\)/g, '')
                        .replace(/\s*[-–—].*$/, '')
                        .replace(/ngoài trời\s*-\s*zone/gi, '')
                        .replace(/^(khu|zone)\s+/i, '')
                        .trim();
                      const cleanZone = rawZone ? `Zone ${rawZone}` : 'Zone A';
                      setSelectedSpot({
                        id: slot.id,
                        slotType: isEvParkingSlot(slot) ? 'ev' : 'standard',
                        floorName: 'Ngoài trời',
                        zone: cleanZone,
                        pricePer90Min: slot.isEV ? '35.000 đ' : '30.000 đ',
                        isNearElevator: false,
                        status: slot.status,
                        vehicle: slot.vehicle,
                      });
                    }}
                  />
                ) : (
                  <ParkingSVGMap
                    lotId={lotCode || lotId}
                    floorId={currentFloor}
                    selectedSlotId={selectedSpot?.id}
                    className="w-full h-full"
                    isStaff={isStaff}
                    onSlotSelect={(slot) => {
                      if (!slot) {
                        setSelectedSpot(null);
                        return;
                      }
                      const cleanId = cleanSlotCode(slot.id);
                      const rawFName = (floorList.find((f) => f.index === slot.floorIndex)?.label) || slot.floorName || `Tầng ${slot.floorIndex}`;
                      const fName = formatFloorName(rawFName, slot.floorIndex ?? 0);
                      const rawZone = (slot.rowName || (slot.rowCode ? `Zone ${slot.rowCode}` : 'Zone A'))
                        .replace(/\s*\([^)]*\)/g, '')
                        .replace(/\s*[-–—].*$/, '')
                        .replace(/^(khu|zone)\s+/i, '')
                        .trim();
                      const rowLabel = rawZone ? `Zone ${rawZone}` : 'Zone A';
                      setSelectedSpot({
                        id: cleanId,
                        slotType: isEvParkingSlot(slot) ? 'ev' : 'standard',
                        floorName: fName,
                        zone: rowLabel,
                        pricePer90Min: '30.000 đ',
                        isNearElevator: slot.col <= 4,
                        status: slot.status,
                        vehicle: slot.vehicle,
                      });
                    }}
                  />
                )}
              </div>
            )}

          </div>

          {/* Dòng chú thích, hướng dẫn bên dưới & thông tin ô đã chọn */}
          <MapLegend
            selectedSpot={selectedSpot}
            isStaff={isStaff}
            occupiedPlate={isStaff ? (activeSession?.entryLicensePlate || selectedSpot?.vehicle?.plate) : undefined}
            onOpenSessionDetail={isStaff ? () => setIsDetailModalOpen(true) : undefined}
            onConfirmSpot={(spotId) => handleBookSpot(spotId)}
            onClearSpot={() => {
              setSelectedSpot(null);
              bus.emit('slot:clear-selection');
            }}
          />
        </main>
      </div>

      {/* Customers are warned before driving in while dynamic pricing applies (US-6.2) */}
      {!isStaff && <DynamicPricingNotice lotId={facilityInfo?.id} />}

      {/* Modal xem chi tiết phiên gửi xe giống bên lịch sử khi nhấn Chi tiết */}
      {isDetailModalOpen && sessionForModal && (
        <SessionDetailModal
          session={sessionForModal}
          onClose={() => setIsDetailModalOpen(false)}
        />
      )}

    </div>
  );
};

export default LotOverviewPage;
