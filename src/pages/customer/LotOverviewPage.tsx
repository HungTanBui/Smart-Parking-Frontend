import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams, useLocation, useParams, useNavigate } from 'react-router-dom';
import { ChevronRight, ShieldAlert } from 'lucide-react';
import { useThemeStore } from '@/stores/useThemeStore';
import { todayVnDate } from '@/utils/dateTime';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import { useUserStore } from '@/stores/useUserStore';
import { useMyActiveParkingSessions } from '@/hooks/useMyActiveParkingSessions';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import { WrongSlotRelocationPanel } from '@/components/staff/WrongSlotRelocationPanel';
import LotDetailSidebar from '@/components/lot-detail/LotDetailSidebar';
import { monthlySubscriptionRoute } from '@/utils/monthlySubscriptionRoute';
import PendingBookingBanner from '@/components/booking/PendingBookingBanner';
import MapToolbar from '@/components/lot-detail/MapToolbar';
import TimeRangeFilterBar from '@/components/lot-detail/TimeRangeFilterBar';
import { type SpotInfo } from '@/components/lot-detail/SelectedSpotCard';
import MapLegend from '@/components/lot-detail/MapLegend';
import LotMapViewer from '@/components/lot-detail/LotMapViewer';
import IoTSimulatorPanel from '@/components/lot-detail/IoTSimulatorPanel';
import SessionDetailModal from '@/components/checkin/SessionDetailModal';
import DynamicPricingNotice from '@/components/lot-detail/DynamicPricingNotice';
import { askNavi, listenForSlot } from '@/components/lot-detail/naviSlot';
import { SignalRService } from '@/services/realtime/signalr.service';
import { isSlotEventForLot } from '@/services/realtime/slotEventLot';
import { ParkingSpotService, ParkingFacilityInfoDto, ParkingSlotApiDto, normalizeSlotStatus } from '@/services/api/parking-spot.service';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import type { LotPricingPolicy } from '@/domain/entities/pricing-policy.entity';
import {
  bookingService,
  SlotBookedInterval,
  normalizeBookingSlotCode,
  extractSlotFloorNumber,
  slotCodeMatchesTarget,
  doTimeIntervalsOverlap,
} from '@/services/api/booking.service';
import { checkinService, ParkingSessionSummary, SessionHistoryItem } from '@/services/api/checkin.service';
import { isPhysicalSlotBlocked, resolveEffectiveSlotData, setSlotOverrideKeys } from '@/utils/slotTimeOverride';
import { toast } from 'sonner';

function formatLocalDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatLocalTimeStr(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function buildUpcomingScheduleOverrides(
  schedules: SlotBookedInterval[],
  nowMs = Date.now()
): Record<string, string> | null {
  const overrides: Record<string, string> = {};
  let upcomingCount = 0;
  for (const item of schedules) {
    const endMs = Date.parse(item.endTime);
    if (Number.isNaN(endMs) || endMs > nowMs) {
      setSlotOverrideKeys(overrides, item.slotCode, 'reserved_if_available', extractSlotFloorNumber(item.slotCode));
      upcomingCount++;
    }
  }
  return upcomingCount > 0 ? overrides : null;
}

function getDefaultTimeFilterWindow(now = new Date()) {
  const start = new Date(now.getTime() + 30 * 60_000);
  start.setSeconds(0, 0);
  start.setMinutes(Math.ceil(start.getMinutes() / 15) * 15);
  const end = new Date(start.getTime() + 3 * 60 * 60_000);
  return {
    startDate: formatLocalDateStr(start),
    startTime: formatLocalTimeStr(start),
    endDate: formatLocalDateStr(end),
    endTime: formatLocalTimeStr(end),
  };
}
// @ts-ignore
import { bus } from '@/three-engine/building/core/EventBus.js';

// Preserve last loaded facility summary per lot code so switching tabs back does not flash empty/stale UI
const facilityInfoCache: Record<string, ParkingFacilityInfoDto> = {};
const SLOT_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  const { isLoggedIn, role, assignedLots, accessToken } = useUserStore();
  const activeLotId = useParkingLotStore((s) => s.activeLotId);
  const setActiveLot = useParkingLotStore((s) => s.setActiveLot);
  const setRememberedLotPath = useParkingLotStore((s) => s.setRememberedLotPath);
  const isLeavingForFindRef = React.useRef(false);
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
    : (params.lotId || activeLotId);
  const lotId = effectiveLotId || '';

  const initialRouteLotCode = (() => {
    const idLower = lotId.toLowerCase();
    if (
      lotId === 'lot-diagonal' ||
      lotId === 'lot-outdoor-d' ||
      lotId === 'lot-d' ||
      idLower.includes('diagonal') ||
      (staffMatchedLot?.code?.toLowerCase().includes('diagonal') ?? false)
    ) {
      return 'lot-diagonal';
    }
    if (
      lotId === 'lot-underground' ||
      lotId === 'lot-c' ||
      idLower.includes('underground') ||
      (staffMatchedLot?.code?.toLowerCase().includes('underground') ?? false)
    ) {
      return 'lot-underground';
    }
    if (
      lotId === 'lot-outdoor' ||
      lotId === 'lot-b' ||
      idLower.includes('outdoor') ||
      idLower === '173144ff-f269-407c-921c-a38255947946' ||
      (staffMatchedLot?.code?.toLowerCase().includes('outdoor') ?? false)
    ) {
      return 'lot-outdoor';
    }
    if (isStaff && (staffMatchedLot?.code || staffMatchedLot?.id)) {
      return staffMatchedLot.code || staffMatchedLot.id || '';
    }
    return lotId === 'lot-central' || lotId === 'lot-a' ? 'bai-xe-nguyen-hue' : lotId;
  })();

  const [facilityInfo, setFacilityInfo] = useState<ParkingFacilityInfoDto | null>(() =>
    initialRouteLotCode ? facilityInfoCache[initialRouteLotCode] ?? null : null
  );
  const [facilityError, setFacilityError] = useState<string | null>(null);
  const [facilityReloadKey, setFacilityReloadKey] = useState(0);
  const [lotPricing, setLotPricing] = useState<LotPricingPolicy | null | undefined>(undefined);
  const [physicalSlots, setPhysicalSlots] = useState<ParkingSlotApiDto[]>([]);
  const [floorNumberById, setFloorNumberById] = useState<Record<string, number>>({});
  const myActiveSessions = useMyActiveParkingSessions(
    Boolean(isLoggedIn && !isStaff && accessToken),
    accessToken
  );

  const ownParkedSlotCodes = useMemo(() => {
    if (!myActiveSessions || myActiveSessions.length === 0) return [];
    const lotCandidates = [
      facilityInfo?.id,
      facilityInfo?.code,
      lotId,
      initialRouteLotCode,
    ]
      .filter((v): v is string => Boolean(v))
      .map((v) => v.trim().toLowerCase());
    const facilityNameLower = facilityInfo?.name?.trim().toLowerCase();

    return myActiveSessions
      .filter((session) => {
        const sLot = session.lotId?.trim().toLowerCase();
        const sName = session.lotName?.trim().toLowerCase();
        return (
          (sLot && lotCandidates.includes(sLot)) ||
          (facilityNameLower && sName && sName === facilityNameLower)
        );
      })
      .map((session) => session.slotCode)
      .filter((code): code is string => Boolean(code && code.trim()));
  }, [myActiveSessions, facilityInfo?.id, facilityInfo?.code, facilityInfo?.name, lotId, initialRouteLotCode]);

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
  const resolvePhysicalSlotIdFrom = (
    slots: ParkingSlotApiDto[],
    targetCode: string,
    floorIndex?: number | null,
    floorMap: Record<string, number> = floorNumberById
  ): string | undefined => {
    if (!slots.length || !targetCode.trim()) return undefined;
    const cleanTarget = cleanSlotCode(targetCode);
    const targetUpper = cleanTarget.trim().toUpperCase();
    const targetNorm = normalizeBookingSlotCode(cleanTarget);
    const codeMatches = slots.filter((ps) => {
      if (!ps.id || !SLOT_UUID_REGEX.test(ps.id) || !ps.slotCode) return false;
      const psUpper = ps.slotCode.trim().toUpperCase();
      const psCleanUpper = cleanSlotCode(ps.slotCode).trim().toUpperCase();
      const psNorm = normalizeBookingSlotCode(ps.slotCode);
      return psUpper === targetUpper || psCleanUpper === targetUpper || psNorm === targetNorm;
    });
    if (codeMatches.length === 0) return undefined;

    const getPsFloor = (ps: ParkingSlotApiDto): number | null => {
      const runtimeFloor = (ps as ParkingSlotApiDto & { floorNumber?: unknown }).floorNumber;
      if (typeof runtimeFloor === 'number' && Number.isFinite(runtimeFloor)) return runtimeFloor;
      const prefixFloor = extractSlotFloorNumber(ps.slotCode);
      if (prefixFloor !== null) return prefixFloor;
      if (ps.floorId && typeof floorMap[ps.floorId] === 'number') return floorMap[ps.floorId];
      return null;
    };

    if (typeof floorIndex === 'number' && Number.isFinite(floorIndex)) {
      const floorMatches = codeMatches.filter((ps) => getPsFloor(ps) === floorIndex);
      if (floorMatches.length === 1) return floorMatches[0].id;
      if (floorMatches.length > 1) return undefined;
      const unresolvedMatches = codeMatches.filter((ps) => getPsFloor(ps) === null);
      return codeMatches.length === 1 && unresolvedMatches.length === 1 ? unresolvedMatches[0].id : undefined;
    }

    return codeMatches.length === 1 ? codeMatches[0].id : undefined;
  };

  const spotFor = (slotCode: string, floorNumber: number): SpotInfo => {
    const cleanId = cleanSlotCode(slotCode);
    const zoneCode = cleanId.match(/([A-Z]+)\d+$/)?.[1] || cleanId.slice(0, 1);
    return {
      id: cleanId,
      backendSlotId: resolvePhysicalSlotIdFrom(physicalSlots, cleanId, floorNumber),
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
  const [isIoTSimulatorOpen, setIsIoTSimulatorOpen] = useState(false);
  const canSimulateIoT = Boolean(isStaff || (isLoggedIn && (role === 'admin' || role === 'manager')));

  // Navi's lot chips ask about the lot on screen; staff keep their assigned lot in the store, so only customers and guests.
  const isCentral =
    !isDiagonal &&
    !isUnderground &&
    !isOutdoor &&
    (lotId === 'lot-central' ||
      lotId === 'lot-a' ||
      lotId === 'bai-xe-nguyen-hue' ||
      (staffMatchedLot?.code?.toLowerCase().includes('nguyen-hue') ?? false) ||
      facilityInfo?.code === 'bai-xe-nguyen-hue');
  const lotName = facilityInfo?.name
    ?? (isDiagonal ? 'Bãi xe ngoài trời D' : isUnderground ? 'Bãi xe ngầm C' : isOutdoor ? 'Bãi xe ngoài trời B' : isCentral ? 'Bãi xe nhiều tầng A' : '');
  useEffect(() => {
    if (isStaff || !lotCode || !lotName) return;
    setActiveLot({ id: lotCode, name: lotName });
    return () => setActiveLot(null);
  }, [isStaff, lotCode, lotName, setActiveLot]);

  const isKnownLotRouteParam =
    !params.lotId ||
    ['lot-central', 'lot-a', 'lot-outdoor', 'lot-b', 'lot-underground', 'lot-c', 'lot-diagonal', 'lot-outdoor-d', 'lot-d'].includes(
      params.lotId
    );
  const hasResolvedFacilityInfo = Boolean(facilityInfo);
  useEffect(() => {
    if (isStaff || isLeavingForFindRef.current || (!isKnownLotRouteParam && !hasResolvedFacilityInfo)) return;
    if (!location.pathname.startsWith('/lots/')) return;
    setRememberedLotPath(`${location.pathname}${location.search}`);
  }, [isStaff, isKnownLotRouteParam, hasResolvedFacilityInfo, location.pathname, location.search, setRememberedLotPath]);

  // Tải thông tin tổng quan bãi xe từ Database khi mount
  useEffect(() => {
    if (!lotCode) return;
    let cancelled = false;
    const commitInfo = (next: ParkingFacilityInfoDto) => {
      if (cancelled || isLeavingForFindRef.current) return;
      facilityInfoCache[lotCode] = next;
      setFacilityInfo(next);
    };

    ParkingSpotService.getSlots(null, lotCode)
      .then(async (slots) => {
        if (cancelled || isLeavingForFindRef.current || !Array.isArray(slots) || slots.length === 0) return;
        setPhysicalSlots(slots);
        const needsFloorMap = slots.some((ps) => {
          const runtimeFloor = (ps as ParkingSlotApiDto & { floorNumber?: unknown }).floorNumber;
          return (
            Boolean(ps.floorId) &&
            typeof runtimeFloor !== 'number' &&
            extractSlotFloorNumber(ps.slotCode) === null
          );
        });
        if (!needsFloorMap || typeof ParkingLotService?.getPublicFloors !== 'function') return;
        const floors = await ParkingLotService.getPublicFloors(lotCode).catch(() => []);
        if (cancelled || isLeavingForFindRef.current || !Array.isArray(floors) || floors.length === 0) return;
        const nextFloorMap: Record<string, number> = {};
        for (const fl of floors) {
          if (fl?.id && typeof fl.floorNumber === 'number') {
            nextFloorMap[fl.id] = fl.floorNumber;
          }
        }
        setFloorNumberById((prev) => ({ ...prev, ...nextFloorMap }));
      })
      .catch(() => {});

    setLotPricing(undefined);
    if (typeof ParkingLotService?.getCurrentPricing === 'function') {
      ParkingLotService.getCurrentPricing(lotCode)
        .then((pricing) => {
          if (cancelled || isLeavingForFindRef.current) return;
          setLotPricing(pricing ?? null);
        })
        .catch(() => {
          if (cancelled || isLeavingForFindRef.current) return;
          setLotPricing(null);
        });
    }

    setFacilityError(null);
    ParkingSpotService.getFacilityInfo(lotCode)
      .then((info) => {
        if (cancelled) return;
        if (info) {
          setFacilityError(null);
          commitInfo({
            ...info,
            imageUrl:
              info.imageUrl ||
              (isDiagonal ? '/lot-outdoor-d.jpg' : isUnderground ? '/lot-underground.jpg' : isOutdoor ? '/lot-outdoor-b.jpg' : isCentral ? '/parking_cctv.jpg' : ''),
          });
        } else if (!isStaff && params.lotId && !['lot-central', 'lot-a', 'lot-outdoor', 'lot-b', 'lot-underground', 'lot-c', 'lot-diagonal', 'lot-outdoor-d', 'lot-d'].includes(params.lotId)) {
          // An unknown id ("/lots/B/map") used to show lot A silently (team audit 29/10)
          setRememberedLotPath(null);
          toast.error('Không tìm thấy bãi xe này.');
          navigate('/find', { replace: true });
        } else {
          setFacilityError('Không thể tải thông tin sức chứa thực tế từ máy chủ.');
        }
      })
      .catch(() => {
        if (cancelled) return;
        setFacilityError('Không thể tải thông tin sức chứa thực tế từ máy chủ.');
      });
    return () => {
      cancelled = true;
    };
  }, [lotCode, isOutdoor, isUnderground, isDiagonal, isCentral, isStaff, params.lotId, navigate, setRememberedLotPath, facilityReloadKey]);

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

  // Time-range availability filtering & slot schedule inspection
  const [todayStr] = useState(() => formatLocalDateStr(new Date()));
  const [defaultWindow] = useState(() => getDefaultTimeFilterWindow());
  const [filterStartDate, setFilterStartDate] = useState<string>(() => {
    const q = searchParams.get('startDate');
    return q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : defaultWindow.startDate;
  });
  const [filterStartTime, setFilterStartTime] = useState<string>(() => {
    const q = searchParams.get('startTime');
    return q && /^\d{2}:\d{2}$/.test(q) ? q : defaultWindow.startTime;
  });
  const [filterEndDate, setFilterEndDate] = useState<string>(() => {
    const q = searchParams.get('endDate');
    return q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : defaultWindow.endDate;
  });
  const [filterEndTime, setFilterEndTime] = useState<string>(() => {
    const q = searchParams.get('endTime');
    return q && /^\d{2}:\d{2}$/.test(q) ? q : defaultWindow.endTime;
  });
  const [appliedTimeWindow, setAppliedTimeWindow] = useState<{
    startDate: string;
    startTime: string;
    endDate: string;
    endTime: string;
    startMs: number;
    endMs: number;
  } | null>(null);
  const [isLoadingTimeFilter, setIsLoadingTimeFilter] = useState(false);
  const [timeFilterError, setTimeFilterError] = useState<string | null>(null);
  const [slotStatusOverrides, setSlotStatusOverrides] = useState<Record<string, string> | null>(null);
  const [upcomingScheduleOverrides, setUpcomingScheduleOverrides] = useState<Record<string, string> | null>(null);
  const [filteredAvailableCount, setFilteredAvailableCount] = useState<number | null>(null);
  const [lotSchedules, setLotSchedules] = useState<SlotBookedInterval[]>([]);
  const [hasLoadedSchedules, setHasLoadedSchedules] = useState(false);
  const [loadedScheduleKey, setLoadedScheduleKey] = useState<string | null>(null);
  const timeFilterRequest = React.useRef(0);
  const isApplyingTimeFilter = React.useRef(false);

  const isTimeFilterActive = Boolean(appliedTimeWindow);
  const effectiveSlotStatusOverrides = isTimeFilterActive ? slotStatusOverrides : upcomingScheduleOverrides;
  const isUuid = (v?: string | null): v is string =>
    Boolean(v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v));
  const resolvedLotLookupKey = isUuid(facilityInfo?.id)
    ? facilityInfo!.id
    : isStaff && isUuid(staffMatchedLot?.id)
      ? staffMatchedLot!.id
      : lotCode;

  const applyTimeRangeFilter = useCallback(
    async (
      sDate = filterStartDate,
      sTime = filterStartTime,
      eDate = filterEndDate,
      eTime = filterEndTime,
      refresh = false
    ) => {
      const startDt = new Date(`${sDate}T${sTime}:00`);
      const endDt = new Date(`${eDate}T${eTime}:00`);

      if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
        setTimeFilterError('Vui lòng chọn ngày và giờ hợp lệ.');
        return;
      }
      if (!refresh && startDt.getTime() < Date.now() - 60_000) {
        setTimeFilterError('Thời gian bắt đầu đã qua. Vui lòng chọn hiện tại hoặc tương lai.');
        return;
      }
      if (endDt.getTime() <= startDt.getTime()) {
        setTimeFilterError('Thời gian kết thúc phải lớn hơn thời gian bắt đầu.');
        return;
      }
      if (endDt.getTime() - startDt.getTime() < 15 * 60_000) {
        setTimeFilterError('Thời gian đặt chỗ tối thiểu là 15 phút.');
        return;
      }

      if (refresh && (isApplyingTimeFilter.current || endDt.getTime() <= Date.now())) return;
      const requestId = ++timeFilterRequest.current;
      if (!refresh) {
        isApplyingTimeFilter.current = true;
        setTimeFilterError(null);
        setIsLoadingTimeFilter(true);
      }
      try {
        const dayStart = new Date(`${sDate}T00:00:00`);
        const dayEnd = new Date(`${eDate >= sDate ? eDate : sDate}T23:59:59`);

        const [bookableSlots, schedules, physicalSlots] = await Promise.all([
          bookingService.getAvailability(resolvedLotLookupKey, startDt.toISOString(), endDt.toISOString()),
          bookingService.getSlotSchedules(resolvedLotLookupKey, dayStart.toISOString(), dayEnd.toISOString()),
          ParkingSpotService.getSlots(null, lotCode),
        ]);
        if (requestId !== timeFilterRequest.current) return;
        if (physicalSlots && physicalSlots.length > 0) {
          setPhysicalSlots(physicalSlots);
        }

        const physicalStatuses = new Map(physicalSlots.map(slot => [slot.id, normalizeSlotStatus(slot.status)]));
        const availSlots = bookableSlots.filter(slot => !isPhysicalSlotBlocked(physicalStatuses.get(slot.id)));
        const availExact = new Set(availSlots.map((s) => s.slotCode.trim().toUpperCase()));
        const availFloorKeys = new Set(
          availSlots.map((s) => `${s.floorNumber ?? extractSlotFloorNumber(s.slotCode) ?? 0}:${normalizeBookingSlotCode(s.slotCode)}`)
        );
        const availUnprefixed = new Set(
          availSlots
            .filter((s) => extractSlotFloorNumber(s.slotCode) === null)
            .map((s) => normalizeBookingSlotCode(s.slotCode))
        );
        const overrides: Record<string, string> = {};

        if (physicalSlots && physicalSlots.length > 0) {
          for (const ps of physicalSlots) {
            const rawStatus = normalizeSlotStatus(ps.status);
            const exact = ps.slotCode.trim().toUpperCase();
            const clean = normalizeBookingSlotCode(ps.slotCode);
            const psFloor = extractSlotFloorNumber(ps.slotCode);
            const isFreeInWindow =
              availExact.has(exact) ||
              (psFloor !== null ? availFloorKeys.has(`${psFloor}:${clean}`) : availUnprefixed.has(clean));
            const mappedStatus =
              isPhysicalSlotBlocked(rawStatus)
                ? rawStatus
                : isFreeInWindow
                  ? 'available'
                  : 'reserved';

            setSlotOverrideKeys(overrides, ps.slotCode, mappedStatus, psFloor);
          }
        } else {
          // Physical slots list can be empty in mocked unit tests or offline mode
          for (const s of availSlots) {
            setSlotOverrideKeys(overrides, s.slotCode, 'available', s.floorNumber);
          }
        }

        // Also explicitly mark any slot with an overlapping scheduled reservation as 'reserved'
        for (const item of schedules) {
          const itemStart = Date.parse(item.startTime);
          const itemEnd = Date.parse(item.endTime);
          if (doTimeIntervalsOverlap(startDt.getTime(), endDt.getTime(), itemStart, itemEnd)) {
            const exact = item.slotCode.trim().toUpperCase();
            const clean = normalizeBookingSlotCode(item.slotCode);
            const itemFloor = extractSlotFloorNumber(item.slotCode);
            const existingStatus =
              overrides[exact] ??
              (itemFloor !== null ? overrides[`${itemFloor}:${clean}`] : undefined) ??
              overrides[clean];
            if (!isPhysicalSlotBlocked(existingStatus)) {
              setSlotOverrideKeys(overrides, item.slotCode, 'reserved', itemFloor);
            }
          }
        }

        setSlotStatusOverrides(overrides);
        setFilteredAvailableCount(availSlots.length);
        setLotSchedules(schedules);
        setHasLoadedSchedules(true);
        setAppliedTimeWindow({
          startDate: sDate,
          startTime: sTime,
          endDate: eDate,
          endTime: eTime,
          startMs: startDt.getTime(),
          endMs: endDt.getTime(),
        });

        setSelectedSpot((prev) => {
          if (!prev) return prev;
          const physicalSlot = physicalSlots.find(slot => slotCodeMatchesTarget(slot.slotCode, prev.id, currentFloor));
          const next = resolveEffectiveSlotData(
            { status: physicalSlot ? normalizeSlotStatus(physicalSlot.status) : prev.status || 'available' },
            overrides,
            prev.id,
            currentFloor
          );
          const resolvedId = prev.backendSlotId || resolvePhysicalSlotIdFrom(physicalSlots, prev.id, currentFloor ?? 0);
          return next ? { ...prev, status: next.status, backendSlotId: resolvedId ?? prev.backendSlotId } : prev;
        });
      } catch (err: any) {
        if (requestId === timeFilterRequest.current && !refresh) {
          setTimeFilterError(err?.message || 'Không thể lọc chỗ trống theo khung giờ này.');
        }
      } finally {
        if (requestId === timeFilterRequest.current && !refresh) {
          isApplyingTimeFilter.current = false;
          setIsLoadingTimeFilter(false);
        }
      }
    },
    [
      filterStartDate,
      filterStartTime,
      filterEndDate,
      filterEndTime,
      resolvedLotLookupKey,
      lotCode,
      currentFloor,
    ]
  );

  const handleClearTimeFilter = useCallback(() => {
    timeFilterRequest.current++;
    isApplyingTimeFilter.current = false;
    setIsLoadingTimeFilter(false);
    setAppliedTimeWindow(null);
    setSlotStatusOverrides(null);
    setFilteredAvailableCount(null);
    setTimeFilterError(null);
  }, []);

  // Auto-apply time filter when navigating with startDate & endDate query parameters
  const didAutoApplyUrlFilter = React.useRef(false);
  useEffect(() => {
    if (
      !didAutoApplyUrlFilter.current &&
      !isStaff &&
      searchParams.get('startDate') &&
      searchParams.get('startTime') &&
      searchParams.get('endDate') &&
      searchParams.get('endTime')
    ) {
      didAutoApplyUrlFilter.current = true;
      applyTimeRangeFilter();
    }
  }, [isStaff, searchParams, applyTimeRangeFilter]);

  const isTimeFilterActiveRef = React.useRef(isTimeFilterActive);
  useEffect(() => {
    isTimeFilterActiveRef.current = isTimeFilterActive;
  }, [isTimeFilterActive]);

  const activeLotLookupKeyRef = React.useRef(resolvedLotLookupKey);
  useEffect(() => {
    activeLotLookupKeyRef.current = resolvedLotLookupKey;
  }, [resolvedLotLookupKey]);

  const currentFloorRef = React.useRef(currentFloor);
  useEffect(() => {
    currentFloorRef.current = currentFloor;
  }, [currentFloor]);

  const refreshLiveSchedules = useCallback(async () => {
    if (isTimeFilterActiveRef.current || !resolvedLotLookupKey) return;
    const lookupKeyAtCall = resolvedLotLookupKey;
    const nowDate = new Date();
    const dayStart = new Date(`${formatLocalDateStr(nowDate)}T00:00:00`);
    const plus24h = new Date(nowDate.getTime() + 24 * 60 * 60_000);

    try {
      const schedules = await bookingService.getSlotSchedules(
        lookupKeyAtCall,
        dayStart.toISOString(),
        plus24h.toISOString()
      );
      if (isTimeFilterActiveRef.current || activeLotLookupKeyRef.current !== lookupKeyAtCall) {
        return;
      }

      const nextOverrides = buildUpcomingScheduleOverrides(schedules);
      setLotSchedules(schedules);
      setHasLoadedSchedules(true);
      setUpcomingScheduleOverrides(nextOverrides);

      if (nextOverrides) {
        setSelectedSpot((prev) => {
          if (!prev || isTimeFilterActiveRef.current || prev.status !== 'available') return prev;
          const next = resolveEffectiveSlotData(
            { status: prev.status, plate: prev.vehicle?.plate },
            nextOverrides,
            prev.id,
            currentFloorRef.current
          );
          return next && next.status !== prev.status ? { ...prev, status: next.status } : prev;
        });
      }
    } catch {
      // Keep UI quiet when schedule endpoint is unavailable or offline
    }
  }, [resolvedLotLookupKey]);

  const refreshLiveSchedulesRef = React.useRef(refreshLiveSchedules);
  useEffect(() => {
    refreshLiveSchedulesRef.current = refreshLiveSchedules;
  }, [refreshLiveSchedules]);

  useEffect(() => {
    setUpcomingScheduleOverrides(null);
  }, [resolvedLotLookupKey]);

  // Keep live map synced with upcoming reservations (Customer & Staff) every 30s and on window visibility
  const lastScheduleRefreshAtRef = React.useRef(0);
  useEffect(() => {
    if (isTimeFilterActive || !resolvedLotLookupKey) return;

    const throttledRefresh = () => {
      if (document.hidden) return;
      const now = Date.now();
      if (now - lastScheduleRefreshAtRef.current < 2000) return;
      lastScheduleRefreshAtRef.current = now;
      void refreshLiveSchedules();
    };

    throttledRefresh();

    const intervalId = window.setInterval(() => {
      if (!document.hidden) {
        lastScheduleRefreshAtRef.current = Date.now();
        void refreshLiveSchedules();
      }
    }, 30_000);

    const handleVisibilityOrFocus = () => {
      throttledRefresh();
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [isTimeFilterActive, resolvedLotLookupKey, refreshLiveSchedules]);

  // Schedule data is lot-wide; keying by lot + date prevents redundant API calls when clicking different slots
  const currentScheduleKey =
    !isTimeFilterActive && resolvedLotLookupKey
      ? `${resolvedLotLookupKey}|${todayStr}`
      : null;
  const isLoadingSchedules = Boolean(currentScheduleKey && !hasLoadedSchedules && loadedScheduleKey !== currentScheduleKey);

  // Sync loadedScheduleKey once lot schedules finish loading
  useEffect(() => {
    if (!currentScheduleKey) return;
    if (hasLoadedSchedules) {
      setLoadedScheduleKey(currentScheduleKey);
    }
  }, [currentScheduleKey, hasLoadedSchedules]);

  // Filter booked schedules for the currently selected spot
  const selectedSpotSchedules = React.useMemo(() => {
    if (!selectedSpot || !hasLoadedSchedules) return undefined;
    return lotSchedules.filter((s) => slotCodeMatchesTarget(s.slotCode, selectedSpot.id, currentFloor));
  }, [selectedSpot, hasLoadedSchedules, lotSchedules, currentFloor]);

  const isSelectedSpotConflicting = React.useMemo(() => {
    if (!isTimeFilterActive || !appliedTimeWindow || !selectedSpot) return false;
    if (selectedSpot.status === 'reserved') return true;
    if (!selectedSpotSchedules) return false;
    return selectedSpotSchedules.some((interval) =>
      doTimeIntervalsOverlap(
        appliedTimeWindow.startMs,
        appliedTimeWindow.endMs,
        Date.parse(interval.startTime),
        Date.parse(interval.endTime)
      )
    );
  }, [isTimeFilterActive, appliedTimeWindow, selectedSpot, selectedSpotSchedules]);

  const scheduleDateLabel = React.useMemo(() => {
    const refDate = appliedTimeWindow?.startDate || todayStr;
    return `${refDate.slice(8, 10)}/${refDate.slice(5, 7)}`;
  }, [appliedTimeWindow, todayStr]);

  const timeRangeQuerySuffix = React.useMemo(() => {
    if (!appliedTimeWindow) return '';
    return `&startDate=${encodeURIComponent(appliedTimeWindow.startDate)}&startTime=${encodeURIComponent(appliedTimeWindow.startTime)}&endDate=${encodeURIComponent(appliedTimeWindow.endDate)}&endTime=${encodeURIComponent(appliedTimeWindow.endTime)}`;
  }, [appliedTimeWindow]);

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
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const unsub = SignalRService.onSlotStatusChanged((updatedSlot) => {
      if (!isSlotEventForLot(updatedSlot, resolvedLotLookupKey)) return;
      const newStatus = normalizeSlotStatus(updatedSlot.status);
      setSelectedSpot((prev) => {
        if (!prev || prev.id !== updatedSlot.slotCode) return prev;
        if (appliedTimeWindow && !isPhysicalSlotBlocked(newStatus)) return prev;
        return {
          ...prev,
          status: newStatus,
        };
      });
      // Tự động đồng bộ lại số liệu thống kê bãi xe từ Database khi có biến động slot
      ParkingSpotService.getFacilityInfo(lotCode).then((info) => {
        if (info) setFacilityInfo(info);
      });
      if (appliedTimeWindow) {
        clearTimeout(refreshTimer);
        const { startDate, startTime, endDate, endTime } = appliedTimeWindow;
        refreshTimer = setTimeout(() => {
          void applyTimeRangeFilter(startDate, startTime, endDate, endTime, true);
        }, 200);
      } else {
        void refreshLiveSchedulesRef.current();
      }
    });

    return () => {
      clearTimeout(refreshTimer);
      unsub();
    };
  }, [lotCode, resolvedLotLookupKey, appliedTimeWindow, applyTimeRangeFilter]);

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
      `/booking?lotId=${encodeURIComponent(lotCode || lotId)}&lotRouteId=${encodeURIComponent(params.lotId || lotId)}&lotName=${encodeURIComponent(lotName)}&lotAddress=${encodeURIComponent(facilityInfo?.address || '')}&floor=${floorIndex}&floorName=${encodeURIComponent(floorName)}&slotType=standard${timeRangeQuerySuffix}`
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
    const matchedPhysicalSlot = physicalSlots.find((slot) =>
      slotCodeMatchesTarget(slot.slotCode, cleanId, floorIndex),
    );
    if (matchedPhysicalSlot?.isPenaltySlot || matchedPhysicalSlot?.isPenaltyZone) {
      toast.error(`Ô ${cleanId} thuộc khu vực phạt, không thể đặt trước.`);
      return;
    }
    const floorName = floorList.find((f) => f.index === floorIndex)?.label || `Tầng ${floorIndex}`;
    const isEV = selectedSpot?.id === cleanId
      ? selectedSpot.slotType === 'ev'
      : isEvParkingSlot({ id: cleanId });
    const resolvedSlotId =
      (selectedSpot?.id === cleanId ? selectedSpot.backendSlotId : undefined) ??
      resolvePhysicalSlotIdFrom(physicalSlots, cleanId, floorIndex);
    const slotIdSuffix = resolvedSlotId ? `&slotId=${encodeURIComponent(resolvedSlotId)}` : '';

    navigate(
      `/booking?lotId=${encodeURIComponent(lotCode || lotId)}&lotRouteId=${encodeURIComponent(params.lotId || lotId)}&lotName=${encodeURIComponent(lotName)}&lotAddress=${encodeURIComponent(facilityInfo?.address || '')}&slotCode=${encodeURIComponent(cleanId)}${slotIdSuffix}&floor=${floorIndex}&floorName=${encodeURIComponent(floorName)}&slotType=${isEV ? 'ev' : 'standard'}${timeRangeQuerySuffix}`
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
        checkInDate: todayVnDate(),
        checkInTime: selectedSpot.vehicle?.parkedAt || '',
        totalDuration: '',
        totalFee: 0,
        status: 'Active',
        entryConfidence: 98.5,
        entryFullImageUrl: '',
      }
    : null;

  return (
    <div className="w-full h-screen supports-[height:100dvh]:h-[100dvh] flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] overflow-hidden select-none transition-colors">
      {/* 1. Header (Navbar chuẩn theo thiết kế SPACEIN) */}
      <LotDetailHeader activeTab={isStaff ? "map" : "find"} />
      {!isStaff && <PendingBookingBanner variant="strip" />}

      {/* 2. Main Center Split (Sidebar + Canvas luôn hiển thị trên màn hình chính) */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative pb-15 lg:pb-0">
        {/* Left Sidebar: Hiển thị nội dung theo Tab [Tổng quan] [Bảng giá] */}
        <LotDetailSidebar
          facilityInfo={facilityInfo}
          pricing={lotPricing}
          selectedSpotId={selectedSpot?.id || 'Chưa chọn'}
          onBookSpot={handleBookSpot}
          onBookRandomSpot={handleBookRandomSpot}
          monthlyBookingPath={monthlySubscriptionRoute(facilityInfo?.id || lotCode || lotId)}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          isStaff={isStaff}
          filteredAvailability={
            appliedTimeWindow && filteredAvailableCount !== null
              ? {
                  availableCount: filteredAvailableCount,
                  totalCapacity: facilityInfo?.totalCapacity || 0,
                  windowLabel: `${appliedTimeWindow.startTime}–${appliedTimeWindow.endTime}`,
                }
              : null
          }
        />

        {/* Center / Right: 3D Multi-story Parking Viewer (Luôn hiển thị 100% thời gian) */}
        <main className="flex-1 flex flex-col relative overflow-hidden bg-[var(--bg-page)] min-w-0 w-full h-full">
          {/* Toolbar trên bản đồ 3D / 2D */}
          <MapToolbar
            viewMode={viewMode}
            onViewModeChange={handleViewModeChange}
            onBack={
              isStaff
                ? undefined
                : () => {
                    isLeavingForFindRef.current = true;
                    setRememberedLotPath(null);
                    navigate('/find');
                  }
            }
            onSelectOptimalSpot={handleSelectOptimalSpot}
            isStaff={isStaff}
            canSimulateIoT={canSimulateIoT}
            isIoTSimulatorOpen={isIoTSimulatorOpen}
            onToggleIoTSimulator={() => setIsIoTSimulatorOpen((prev) => !prev)}
          />

          {isStaff && isUuid(resolvedLotLookupKey) && (
            <WrongSlotRelocationPanel
              lotId={resolvedLotLookupKey}
              prefilledSlotCode={selectedSpot?.id}
            />
          )}

          {/* Thanh lọc chỗ trống theo ngày & khung giờ cho khách */}
          {!isStaff && (
            <TimeRangeFilterBar
              startDate={filterStartDate}
              startTime={filterStartTime}
              endDate={filterEndDate}
              endTime={filterEndTime}
              minDate={todayStr}
              isFilterActive={isTimeFilterActive}
              isLoading={isLoadingTimeFilter}
              availableCount={filteredAvailableCount}
              totalCapacity={facilityInfo?.totalCapacity}
              errorMessage={timeFilterError}
              onStartDateChange={(val) => {
                const nextEndDate = filterEndDate < val ? val : filterEndDate;
                setFilterStartDate(val);
                if (filterEndDate < val) setFilterEndDate(val);
                setTimeFilterError(null);
                void applyTimeRangeFilter(val, filterStartTime, nextEndDate, filterEndTime);
              }}
              onStartTimeChange={(val) => {
                setFilterStartTime(val);
                setTimeFilterError(null);
                void applyTimeRangeFilter(filterStartDate, val, filterEndDate, filterEndTime);
              }}
              onEndDateChange={(val) => {
                setFilterEndDate(val);
                setTimeFilterError(null);
                void applyTimeRangeFilter(filterStartDate, filterStartTime, val, filterEndTime);
              }}
              onEndTimeChange={(val) => {
                setFilterEndTime(val);
                setTimeFilterError(null);
                void applyTimeRangeFilter(filterStartDate, filterStartTime, filterEndDate, val);
              }}
              onClearFilter={handleClearTimeFilter}
            />
          )}

            {/* 3D / 2D Map Area */}
          <div className="flex-1 relative w-full h-full overflow-hidden bg-[var(--scene-bg)]">
            {isSidebarCollapsed && (
              <button
                type="button"
                onClick={() => setIsSidebarCollapsed(false)}
                aria-label="Mở thông tin bãi"
                title="Thông tin bãi"
                className="lg:hidden absolute left-0 top-1/2 -translate-y-1/2 z-30 h-14 w-8 rounded-r-2xl bg-[var(--bg-surface)]/95 backdrop-blur-sm border border-l-0 border-[var(--border-main)] shadow-lg flex items-center justify-center text-[var(--primary)] hover:bg-[var(--primary-soft)] active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
              >
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
            )}
            {facilityError && !facilityInfo && (
              <div
                role="alert"
                className="mx-4 mt-3 mb-1 px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs flex items-center justify-between gap-3 relative z-30"
              >
                <span>{facilityError}</span>
                <button
                  type="button"
                  onClick={() => setFacilityReloadKey((k) => k + 1)}
                  className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-main)] text-[var(--text-main)] font-semibold hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                >
                  Thử lại
                </button>
              </div>
            )}
            {canSimulateIoT && isIoTSimulatorOpen && (
              <IoTSimulatorPanel
                lotId={facilityInfo?.id || staffMatchedLot?.id}
                lotCode={facilityInfo?.code || lotCode}
                lotName={facilityInfo?.name || lotName}
                currentFloor={currentFloor}
                selectedSlotCode={selectedSpot?.id}
                isStaffOnly={isStaff && role === 'staff'}
                onClose={() => setIsIoTSimulatorOpen(false)}
                onLotDataUpdated={() => {
                  ParkingSpotService.getFacilityInfo(lotCode).then((info) => {
                    if (info) setFacilityInfo(info);
                  });
                }}
              />
            )}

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
            <div className="absolute top-1.5 md:top-2 right-2.5 sm:right-4 md:right-6 z-20 flex items-center gap-1 sm:gap-1.5 p-1 sm:p-1.5 rounded-2xl bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-main)] shadow-xl overflow-x-auto max-w-[calc(100vw-20px)]">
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

            {/* Chuyển đổi giữa Mô hình 3D và Bản vẽ 2D SVG qua LotMapViewer dùng chung */}
            <LotMapViewer
              viewMode={viewMode}
              lotId={lotCode || lotId}
              lotCode={facilityInfo?.code || lotCode}
              lotName={facilityInfo?.name || lotName}
              floorNumber={currentFloor}
              selectedSlotId={selectedSpot?.id}
              focusSlot={focusSlot}
              theme={theme}
              isStaff={isStaff}
              slotStatusOverrides={effectiveSlotStatusOverrides}
              ownParkedSlotCodes={ownParkedSlotCodes}
              on3DError={() => setViewMode('2d')}
              className="w-full h-full"
              onSlotSelect={(slot, kind) => {
                if (!slot) {
                  setSelectedSpot(null);
                  return;
                }
                if (slot.status === 'unavailable') {
                  return;
                }

                const selectedFloor = slot.floorIndex ?? currentFloor ?? 0;
                const cleanSelected = cleanSlotCode(slot.id || '');
                const resolvedBackendId = resolvePhysicalSlotIdFrom(physicalSlots, cleanSelected, selectedFloor);
                const matchedPhysical = resolvedBackendId
                  ? physicalSlots.find((ps) => ps.id === resolvedBackendId)
                  : physicalSlots.find((ps) => slotCodeMatchesTarget(ps.slotCode, cleanSelected, selectedFloor));
                const isSlotPenalty = Boolean(
                  slot.isPenaltySlot ||
                    slot.isPenaltyZone ||
                    matchedPhysical?.isPenaltySlot ||
                    matchedPhysical?.isPenaltyZone
                );
                if (!isStaff && isSlotPenalty) {
                  return;
                }

                if (viewMode === '3d' || viewMode === 'sky') {
                  if (slot.floorIndex !== undefined) {
                    setCurrentFloor(slot.floorIndex);
                  }
                  const cleanId = cleanSlotCode(slot.id);
                  const eff = resolveEffectiveSlotData(
                    { status: slot.status, plate: slot.vehicle?.plate },
                    effectiveSlotStatusOverrides,
                    cleanId,
                    slot.floorIndex ?? currentFloor
                  );
                  const rawFName = (kind === 'diagonal' || kind === 'outdoor')
                    ? 'Ngoài trời'
                    : (floorList.find((f) => f.index === slot.floorIndex)?.label) || slot.floorName || `Tầng ${slot.floorIndex}`;
                  const fName = (kind === 'diagonal' || kind === 'outdoor') ? 'Ngoài trời' : formatFloorName(rawFName, slot.floorIndex ?? 0);
                  const rawRow = (slot.zoneName || slot.rowName || (slot.zoneCode || slot.rowCode ? `Zone ${slot.zoneCode || slot.rowCode}` : 'Zone A'))
                    .replace(/\s*\([^)]*\)/g, '')
                    .replace(/\s*[-–—].*$/, '')
                    .replace(/^(khu|zone)\s+/i, '')
                    .trim();
                  const rowLabel = rawRow ? `Zone ${rawRow}` : 'Zone A';
                  setSelectedSpot({
                    id: cleanId,
                    backendSlotId: resolvePhysicalSlotIdFrom(physicalSlots, cleanId, slot.floorIndex ?? currentFloor ?? 0),
                    slotType: isEvParkingSlot(slot) ? 'ev' : 'standard',
                    floorName: fName,
                    zone: rowLabel,
                    pricePer90Min: slot.isEV ? '25.000 đ' : '20.000 đ',
                    isNearElevator: slot.col <= 4,
                    isPenaltySlot: isSlotPenalty,
                    status: eff?.status ?? slot.status,
                    vehicle: eff?.status === 'available' ? null : slot.vehicle,
                  });
                  return;
                }

                if (kind === 'diagonal') {
                  const cleanId = cleanSlotCode(slot.id);
                  setSelectedSpot({
                    id: cleanId,
                    backendSlotId: resolvePhysicalSlotIdFrom(physicalSlots, cleanId, 0),
                    slotType: isEvParkingSlot(slot) ? 'ev' : 'standard',
                    floorName: 'Ngoài trời',
                    zone: slot.zoneName || `Zone ${slot.zoneCode || ''}`,
                    pricePer90Min: slot.isEV ? '25.000 đ' : '20.000 đ',
                    isNearElevator: false,
                    isPenaltySlot: isSlotPenalty,
                    status: slot.status,
                    vehicle: slot.vehicle,
                  });
                  return;
                }

                if (kind === 'underground') {
                  if (slot.floorIndex !== undefined) {
                    setCurrentFloor(slot.floorIndex);
                  }
                  const cleanId = cleanSlotCode(slot.id);
                  const fName = formatFloorName(slot.floorName || (slot.floorIndex === 0 ? 'Tầng B1' : 'Tầng B2'), slot.floorIndex ?? 0);
                  const zoneLetter = slot.zoneCode || slot.rowCode || 'A';
                  const rowLabel = slot.rowName || slot.zoneName || `Khu ${zoneLetter}`;
                  setSelectedSpot({
                    id: cleanId,
                    backendSlotId: resolvePhysicalSlotIdFrom(physicalSlots, cleanId, slot.floorIndex ?? currentFloor ?? 0),
                    slotType: isEvParkingSlot(slot) ? 'ev' : 'standard',
                    floorName: fName,
                    zone: rowLabel,
                    pricePer90Min: slot.isEV ? '25.000 đ' : '20.000 đ',
                    isNearElevator: slot.col <= 4 || ((slot.rowCode === 'A' || slot.zoneCode === 'I') && Math.abs(slot.position?.x ?? 0) < 8),
                    isPenaltySlot: isSlotPenalty,
                    status: slot.status,
                    vehicle: slot.vehicle,
                  });
                  return;
                }

                if (kind === 'outdoor') {
                  const rawZone = (slot.zoneName || slot.rowName || (slot.zoneCode ? `Zone ${slot.zoneCode}` : 'Zone A'))
                    .replace(/\s*\([^)]*\)/g, '')
                    .replace(/\s*[-–—].*$/, '')
                    .replace(/ngoài trời\s*-\s*zone/gi, '')
                    .replace(/^(khu|zone)\s+/i, '')
                    .trim();
                  const cleanZone = rawZone ? `Zone ${rawZone}` : 'Zone A';
                  setSelectedSpot({
                    id: slot.id,
                    backendSlotId: resolvePhysicalSlotIdFrom(physicalSlots, slot.id, 0),
                    slotType: isEvParkingSlot(slot) ? 'ev' : 'standard',
                    floorName: 'Ngoài trời',
                    zone: cleanZone,
                    pricePer90Min: slot.isEV ? '35.000 đ' : '30.000 đ',
                    isNearElevator: false,
                    isPenaltySlot: isSlotPenalty,
                    status: slot.status,
                    vehicle: slot.vehicle,
                  });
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
                  backendSlotId: resolvePhysicalSlotIdFrom(physicalSlots, cleanId, slot.floorIndex ?? currentFloor ?? 0),
                  slotType: isEvParkingSlot(slot) ? 'ev' : 'standard',
                  floorName: fName,
                  zone: rowLabel,
                  pricePer90Min: '30.000 đ',
                  isNearElevator: slot.col <= 4,
                  isPenaltySlot: isSlotPenalty,
                  status: slot.status,
                  vehicle: slot.vehicle,
                });
              }}
            />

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
            selectedSpotSchedules={selectedSpotSchedules}
            scheduleDateLabel={scheduleDateLabel}
            isLoadingSchedules={isLoadingSchedules}
            isTimeFilterActive={isTimeFilterActive}
            isConflictingWithFilter={isSelectedSpotConflicting}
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
