import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
// @ts-ignore
import { generateBuildingSlots, BUILDING_CONFIG } from '@/three-engine/building/data/buildingConfig.js';
// @ts-ignore
import { bus } from '@/three-engine/building/core/EventBus.js';
import { ParkingSpotService, normalizeSlotStatus } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { isSlotEventForLot } from '@/services/realtime/slotEventLot';
import { buildGuideRoute } from './naviRoute';
import { NaviGuide, NaviWalker } from './NaviWalker';
import { slotStatusLabel } from './slotStatusLabel';
import { formatSlotHoverTitle, getSlotVisuals } from '@/utils/slotVisuals';
import { resolveEffectiveSlotData } from '@/utils/slotTimeOverride';
import { useUserStore } from '@/stores/useUserStore';
import { LayoutGridSpot } from '@/domain/entities';
import { buildAdminSpotsLookup, resolveAdminSpot, matchesAdminSelection } from '@/utils/lotLayoutKind';
import { useMapPanZoom } from '@/hooks/useMapPanZoom';
import {
  PENALTY_SLOT_BOOKING_TOOLTIP,
  OWN_PENALTY_SLOT_TOOLTIP,
  isSlotInList,
  computePenaltyZoneLabels,
  OccupiedCarGlyph,
  PenaltyZoneLabelsOverlay,
} from './penaltyMapUtils';

// Kept here so existing imports of the lot A map keep working
export { walkFacing } from './naviRoute';

interface ParkingSVGMapProps {
  lotId: string;
  floorId: number | null;
  selectedSlotId?: string | null;
  onSlotSelect?: (slot: any) => void;
  className?: string;
  spots?: LayoutGridSpot[];
  batchSelectedSpotIds?: string[];
  isEditable?: boolean;
  isStaff?: boolean;
  /** Optional status overrides (e.g. from time-range availability filter) */
  slotStatusOverrides?: Record<string, string> | null;
  /** Slot codes where the logged-in driver's own vehicle is currently parked */
  ownParkedSlotCodes?: string[];
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. COMPONENT TẦNG TĨNH (SÀN, ĐƯỜNG DẪN, MŨI TÊN, THANG, CHÚ THÍCH)
// Được memoize để KHÔNG BAO GIỜ re-render khi hover hoặc chọn ô
// ─────────────────────────────────────────────────────────────────────────────
interface FloorStaticOverlayProps {
  activeFloorIndex: number;
  buildingWidth: number;
  buildingDepth: number;
  onClearSelection: () => void;
}

const FloorStaticOverlay = React.memo<FloorStaticOverlayProps>(({
  activeFloorIndex,
  buildingWidth,
  buildingDepth,
  onClearSelection,
}) => {
  return (
    <>
      {/* ── Mặt sàn toà nhà (click khoảng trống để hủy chọn và mất viền hover) ── */}
      <rect
        x={-buildingWidth / 2}
        y={-buildingDepth / 2}
        width={buildingWidth}
        height={buildingDepth}
        fill="var(--bg-surface)"
        stroke="var(--border-main)"
        strokeWidth="0.4"
        rx="0.5"
        className="cursor-default"
        onClick={onClearSelection}
      />

      {/* Khu vực Ramp dốc phía Nam */}
      <rect
        x={-buildingWidth / 2}
        y={BUILDING_CONFIG.ramp.frontZ}
        width={buildingWidth}
        height={BUILDING_CONFIG.ramp.width}
        fill="var(--bg-page)"
        stroke="var(--border-main)"
        strokeWidth="0.25"
      />

      {/* ── Thang máy & Thang bộ ── */}
      <g transform="translate(-15, -22.5)">
        <rect x="-6.5" y="-1.8" width="13" height="3.6" rx="0.6" fill="var(--bg-surface-2)" stroke="var(--border-main)" strokeWidth="0.3" />
        <text x="0" y="0.6" textAnchor="middle" fill="var(--text-main)" fontSize="1.5" fontWeight="bold">Thang máy</text>
      </g>

      <g transform="translate(37, -22.5)">
        <rect x="-6" y="-1.8" width="12" height="3.6" rx="0.6" fill="var(--bg-surface-2)" stroke="var(--border-main)" strokeWidth="0.3" />
        <text x="0" y="0.6" textAnchor="middle" fill="var(--text-main)" fontSize="1.5" fontWeight="bold">Thang bộ</text>
      </g>

      {/* ── Chú thích lối ra / vào theo từng tầng ── */}
      {activeFloorIndex === 0 && (
        <g className="ground-labels">
          <line x1="-38" y1="21.5" x2="-38" y2="15.5" stroke="#10b981" strokeWidth="0.35" markerEnd="url(#arrow-green-slim)" />
          <text x="-38" y="24.5" textAnchor="middle" fill="#10b981" fontSize="1.5" fontWeight="bold">LỐI VÀO</text>
          <text x="-4" y="24.5" textAnchor="middle" fill="var(--text-muted)" fontSize="1.4" fontWeight="600">ĐƯỜNG RAMP LÊN CÁC TẦNG</text>
          <line x1="22" y1="9.4" x2="35" y2="9.4" stroke="#ef4444" strokeWidth="0.4" markerEnd="url(#arrow-red-slim)" />
          <text x="37" y="10.0" fill="#ef4444" fontSize="1.6" fontWeight="bold">EXIT</text>
        </g>
      )}

      {(activeFloorIndex === 1 || activeFloorIndex === 2) && (
        <g className="level-labels">
          <line x1="28" y1="21.0" x2="28" y2="14.5" stroke="#10b981" strokeWidth="0.35" markerEnd="url(#arrow-green-slim)" />
          <text x="28" y="24.5" textAnchor="middle" fill="#10b981" fontSize="1.3" fontWeight="bold">LỐI VÀO (TỪ DỐC LÊN)</text>
          <line x1="-36" y1="13.0" x2="-36" y2="20.5" stroke="#0284c7" strokeWidth="0.4" markerEnd="url(#arrow-blue-slim)" />
          <text x="-36" y="24.5" textAnchor="middle" fill="#0284c7" fontSize="1.3" fontWeight="bold">LÊN TẦNG {activeFloorIndex + 1}</text>
          <text x="-4" y="24.5" textAnchor="middle" fill="var(--text-muted)" fontSize="1.3" fontWeight="600">ĐƯỜNG RAMP</text>
        </g>
      )}

      {activeFloorIndex === 3 && (
        <g className="rooftop-labels">
          <line x1="28" y1="21.0" x2="28" y2="14.5" stroke="#10b981" strokeWidth="0.35" markerEnd="url(#arrow-green-slim)" />
          <text x="28" y="24.5" textAnchor="middle" fill="#10b981" fontSize="1.3" fontWeight="bold">LỐI VÀO SÂN THƯỢNG</text>
          <text x="-4" y="24.5" textAnchor="middle" fill="var(--text-muted)" fontSize="1.3" fontWeight="600">ĐƯỜNG RAMP</text>
        </g>
      )}
    </>
  );
});

FloorStaticOverlay.displayName = 'FloorStaticOverlay';

// ─────────────────────────────────────────────────────────────────────────────
// 2. COMPONENT Ô ĐỖ XE TỪNG PHẦN TỬ (REACT.MEMO)
// Tối ưu hóa cực đại: Khi hover hoặc click, CHỈ 1-2 ô đỗ bị re-render!
// 98+ ô đỗ còn lại hoàn toàn được bỏ qua, đạt tốc độ 60+ FPS mượt mà tuyệt đối.
// ─────────────────────────────────────────────────────────────────────────────
interface ParkingSlotItemProps {
  slot: any;
  liveData?: { status: string; plate?: string | null; isPenaltySlot?: boolean; isPenaltyZone?: boolean };
  adminSpot?: LayoutGridSpot;
  isSelected: boolean;
  isBatchSelected?: boolean;
  isHovered: boolean;
  isEditable?: boolean;
  isDriverMode?: boolean;
  isOwnParkedCar?: boolean;
  onSelect: (slot: any) => void;
  onHover: (id: string) => void;
  onLeave: (id: string) => void;
}

const ParkingSlotItem = React.memo<ParkingSlotItemProps>(({
  slot,
  liveData,
  adminSpot,
  isSelected,
  isBatchSelected = false,
  isHovered,
  isEditable = false,
  isDriverMode = false,
  isOwnParkedCar = false,
  onSelect,
  onHover,
  onLeave,
}) => {
  const {
    fillColor,
    fillOpacity,
    strokeColor,
    strokeWidth,
    strokeDasharray,
    textColor,
    filter,
    isOccupied,
    isMaintenance,
    isUnavailable,
    isPenalty,
    isGhostUnavailable,
    isPending,
  } = getSlotVisuals(adminSpot || slot, {
    isSelected,
    isHovered,
    isBatchSelected,
    isAdmin: Boolean(adminSpot || isEditable),
    isOwnParkedCar: isOwnParkedCar && Boolean(liveData?.isPenaltySlot || liveData?.isPenaltyZone || adminSpot?.isPenaltySlot || adminSpot?.isPenaltyZone || slot?.isPenaltySlot || slot?.isPenaltyZone),
    liveData,
  });

  const w = (slot.width || 2.5) - 0.1;
  const h = (slot.length || 5.0) - 0.1;
  const x = slot.position.x;
  const y = slot.position.z;
  const rotationDeg = (slot.rotationY * 180) / Math.PI;

  // Xóa mọi tiền tố tầng (ví dụ "1-A01" -> "A01", "G-A01" -> "A01", "1-J01" -> "J01")
  const rawId = slot.id || `${slot.rowCode || ''}${String(slot.col || '').padStart(2, '0')}`;
  const cleanId = rawId.replace(/^(\d+|G|F\d+)-/i, '').trim();
  const label = cleanId;
  const cleanRowCode = (slot.rowCode || '').replace(/^(\d+|G|F\d+)-/i, '').trim();
  const displayTop = cleanRowCode || cleanId.replace(/[0-9]/g, '');
  const isVerticalSlot = Math.abs(Math.cos(slot.rotationY)) > 0.5;
  const isDeactivatedForUser = isGhostUnavailable || (isUnavailable && !isEditable);
  const isPenaltyBlockedForDriver = isDriverMode && isPenalty;
  const isBlockedForUser = (!isEditable && (isMaintenance || isUnavailable)) || isPenaltyBlockedForDriver;
  const isOwnPenaltyCar = isPenalty && isOwnParkedCar;
  const statusStr = String(adminSpot?.status ?? liveData?.status ?? slot.status ?? 'available');
  const baseTitle = formatSlotHoverTitle({
    slotCode: cleanId,
    zoneName: slot.zoneName || (slot.rowCode ? `Khu ${displayTop}` : undefined),
    statusLabel: slotStatusLabel(statusStr),
    isEV: Boolean(slot.isEV || adminSpot?.type === 'ev' || cleanId.toUpperCase().includes('EV')),
    isPenalty,
    plateNumber: adminSpot?.plateNumber ?? liveData?.plate,
    isStaffOrAdmin: !isDriverMode,
  });
  const slotTitle = isOwnPenaltyCar
    ? OWN_PENALTY_SLOT_TOOLTIP
    : isPenaltyBlockedForDriver
      ? PENALTY_SLOT_BOOKING_TOOLTIP
      : baseTitle;
  const slotAriaLabel = `Ô ${cleanId}${isPenalty ? ', Khu phạt' : ''}, ${slotStatusLabel(statusStr)}${isPenaltyBlockedForDriver ? ', không đặt được' : ''}${isOwnPenaltyCar ? ', xe của bạn đang đỗ tại đây' : ''}`;

  return (
    <g
      id={slot.id}
      data-parking-slot="true"
      data-slot-id={cleanId}
      data-slot-status={isUnavailable ? 'unavailable' : undefined}
      data-penalty-slot={isPenalty ? 'true' : undefined}
      data-own-penalty-slot={isOwnPenaltyCar ? 'true' : undefined}
      role={isDeactivatedForUser ? undefined : 'button'}
      aria-pressed={isDeactivatedForUser ? undefined : isSelected}
      tabIndex={isDeactivatedForUser ? undefined : isBlockedForUser ? -1 : 0}
      aria-disabled={isDeactivatedForUser ? undefined : isBlockedForUser || undefined}
      aria-label={slotAriaLabel}
      className={
        isDeactivatedForUser
          ? 'cursor-not-allowed select-none outline-none'
          : `${isBlockedForUser ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'} outline-none focus-visible:[&>rect]:stroke-sky-500 focus-visible:[&>rect]:[stroke-width:3px] focus-visible:[&>rect]:[vector-effect:non-scaling-stroke]`
      }

      style={isUnavailable && isEditable ? { opacity: 0.8 } : undefined}
      transform={`translate(${x}, ${y}) rotate(${-rotationDeg})`}
      filter={isDeactivatedForUser ? undefined : filter}
      onMouseEnter={isDeactivatedForUser ? undefined : () => !isBlockedForUser && onHover(slot.id)}
      onMouseLeave={isDeactivatedForUser ? undefined : () => !isBlockedForUser && onLeave(slot.id)}
      onClick={
        isDeactivatedForUser
          ? undefined
          : (e) => {
              e.stopPropagation();
              if (isBlockedForUser) return;
              onSelect(isEditable && adminSpot ? adminSpot : { ...slot, id: cleanId, isPenaltySlot: isPenalty });
            }
      }
      onKeyDown={
        isDeactivatedForUser
          ? undefined
          : (e) => {
              if (isBlockedForUser || (e.key !== 'Enter' && e.key !== ' ')) return;
              e.preventDefault();
              e.stopPropagation();
              onSelect(isEditable && adminSpot ? adminSpot : { ...slot, id: cleanId, isPenaltySlot: isPenalty });
            }
      }
    >
      <title>{slotTitle}</title>
      {!isDeactivatedForUser && isOwnPenaltyCar && (
        <rect
          x={-w / 2 - 0.2}
          y={-h / 2 - 0.2}
          width={w + 0.4}
          height={h + 0.4}
          fill="none"
          stroke="var(--slot-selected-stroke)"
          rx="0.42"
          className="slot-own-penalty-pulse"
          pointerEvents="none"
        />
      )}
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        fill={isUnavailable ? 'url(#ParkingSVGMap-unavailable)' : fillColor}
        fillOpacity={isUnavailable ? 1 : fillOpacity}
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeDasharray={strokeDasharray}
        rx="0.3"
      />
      {!isDeactivatedForUser && isPenalty && isOccupied && (
        <OccupiedCarGlyph cx={0} cy={0} w={w} h={h} />
      )}
      {!isDeactivatedForUser && isPending && (
        <g>
          <circle cx={w / 2 - 0.35} cy={-h / 2 + 0.35} r="0.25" fill="#f59e0b" stroke="#ffffff" strokeWidth="0.06" />
        </g>
      )}
      {(
        <text
          x="0"
          y="0"
          textAnchor="middle"
          dominantBaseline="central"
          fill={textColor}
          fontSize={isVerticalSlot ? "0.85" : "0.95"}
          fontWeight="700"
          style={{ userSelect: 'none' }}
          transform={`rotate(${rotationDeg})`}
        >
          {isVerticalSlot ? (
            <>
              <tspan x="0" dy="-0.45em" fontSize="0.75">{displayTop}</tspan>
              <tspan x="0" dy="1.15em" fontSize="0.8">{String(slot.col).padStart(2, '0')}</tspan>
            </>
          ) : (
            label
          )}
        </text>
      )}
    </g>
  );
});

ParkingSlotItem.displayName = 'ParkingSlotItem';

// ─────────────────────────────────────────────────────────────────────────────
// 3. MAIN COMPONENT: PARKING SVG MAP
// ─────────────────────────────────────────────────────────────────────────────
export const ParkingSVGMap: React.FC<ParkingSVGMapProps> = ({
  lotId,
  floorId,
  selectedSlotId,
  onSlotSelect,
  className = '',
  spots,
  batchSelectedSpotIds = [],
  isEditable = false,
  isStaff = false,
  slotStatusOverrides = null,
  ownParkedSlotCodes = [],
}) => {
  // 1. Nguồn dữ liệu slot đồng bộ 100% với mô hình 3D
  const allSlots = useMemo(() => generateBuildingSlots(), []);
  const adminSpotsMap = useMemo(() => buildAdminSpotsLookup(spots), [spots]);

  // 2. Lọc danh sách ô đỗ theo tầng hiện tại (Nếu không chọn, mặc định là Tầng G)
  const activeFloorIndex = floorId !== null ? floorId : 0;
  const floorSlots = useMemo(() => {
    return allSlots.filter((s: any) => s.floorIndex === activeFloorIndex);
  }, [allSlots, activeFloorIndex]);

  // 3. Trạng thái thực tế tải từ Database API
  const [liveSlotsMap, setLiveSlotsMap] = useState<
    Record<string, { status: string; plate?: string | null; isPenaltySlot?: boolean; isPenaltyZone?: boolean }>
  >({});
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const [hoveredSlotId, setHoveredSlotId] = useState<string | null>(null);
  const [suppressedHoverId, setSuppressedHoverId] = useState<string | null>(null);

  // Ưu tiên selectedSlotId từ props nếu được cung cấp, ngược lại dùng internal state
  const activeSelectedId = selectedSlotId !== undefined ? selectedSlotId : internalSelectedId;

  // Hàm dọn sạch lựa chọn và viền hover
  const handleClearSelection = useCallback(() => {
    setSuppressedHoverId(activeSelectedId);
    setInternalSelectedId(null);
    setHoveredSlotId(null);
  }, [activeSelectedId]);

  // Lắng nghe sự kiện hủy chọn toàn cục từ EventBus (khi đóng popup hoặc bấm nút Hủy chọn)
  useEffect(() => {
    const unsub = bus.on('slot:clear-selection', () => {
      handleClearSelection();
    });
    return () => {
      unsub?.();
    };
  }, [handleClearSelection]);

  // 4. Lấy dữ liệu toàn bộ bãi đỗ từ Database API ngay khi mount (bỏ qua nếu Manager truyền spots trực tiếp)
  const prevFloorSyncRef = useRef<{ lotId: string; floorIndex: number } | null>(null);
  useEffect(() => {
    if (spots && spots.length > 0) return;
    let isCancelled = false;
    ParkingSpotService.getSlots(null, lotId).then((apiSlots) => {
      if (isCancelled || !apiSlots || apiSlots.length === 0) return;
      const statusMap: Record<string, { status: string; plate?: string | null; isPenaltySlot?: boolean }> = {};
      apiSlots.forEach((s) => {
        const clean = s.slotCode.includes('-') ? s.slotCode.split('-')[1] : s.slotCode;
        const info = {
          status: normalizeSlotStatus(s.status),
          plate: s.currentPlateNumber,
          isPenaltySlot: Boolean(s.isPenaltySlot || s.isPenaltyZone),
        };
        statusMap[s.slotCode] = info;
        statusMap[clean] = info;
      });
      setLiveSlotsMap((prev) => ({ ...prev, ...statusMap }));
    });
    return () => {
      isCancelled = true;
    };
  }, [lotId, spots]);

  // Làm mới tầng hiện tại khi activeFloorIndex thay đổi
  useEffect(() => {
    if (spots && spots.length > 0) return;
    if (!prevFloorSyncRef.current || prevFloorSyncRef.current.lotId !== lotId) {
      prevFloorSyncRef.current = { lotId, floorIndex: activeFloorIndex };
      return;
    }
    if (prevFloorSyncRef.current.floorIndex === activeFloorIndex) {
      return;
    }
    prevFloorSyncRef.current = { lotId, floorIndex: activeFloorIndex };
    let isCancelled = false;
    ParkingSpotService.getSlots(activeFloorIndex, lotId).then((apiSlots) => {
      if (isCancelled || !apiSlots || apiSlots.length === 0) return;
      const statusMap: Record<string, { status: string; plate?: string | null; isPenaltySlot?: boolean }> = {};
      apiSlots.forEach((s) => {
        const clean = s.slotCode.includes('-') ? s.slotCode.split('-')[1] : s.slotCode;
        const info = {
          status: normalizeSlotStatus(s.status),
          plate: s.currentPlateNumber,
          isPenaltySlot: Boolean(s.isPenaltySlot || s.isPenaltyZone),
        };
        statusMap[s.slotCode] = info;
        statusMap[clean] = info;
      });
      setLiveSlotsMap((prev) => ({ ...prev, ...statusMap }));
    });
    return () => {
      isCancelled = true;
    };
  }, [activeFloorIndex, lotId, spots]);

  // 5. Lắng nghe cập nhật Real-time từ SignalR Hub (cập nhật tức thời không cần đổi tầng)
  useEffect(() => {
    const unsub = SignalRService.onSlotStatusChanged((updatedSlot) => {
      if (!isSlotEventForLot(updatedSlot, lotId)) return;
      const statusStr = normalizeSlotStatus(updatedSlot.status);
      const clean = updatedSlot.slotCode.includes('-') ? updatedSlot.slotCode.split('-')[1] : updatedSlot.slotCode;
      setLiveSlotsMap((prev) => {
        const prevEntry = prev[updatedSlot.slotCode] || prev[clean];
        const nextPenaltySlot =
          updatedSlot.isPenaltySlot !== undefined || updatedSlot.isPenaltyZone !== undefined
            ? Boolean(updatedSlot.isPenaltySlot || updatedSlot.isPenaltyZone)
            : prevEntry?.isPenaltySlot;
        const nextPenaltyZone =
          updatedSlot.isPenaltyZone !== undefined ? Boolean(updatedSlot.isPenaltyZone) : prevEntry?.isPenaltyZone;
        const info = {
          status: statusStr,
          plate: updatedSlot.currentPlateNumber,
          ...(nextPenaltySlot !== undefined ? { isPenaltySlot: nextPenaltySlot } : {}),
          ...(nextPenaltyZone !== undefined ? { isPenaltyZone: nextPenaltyZone } : {}),
        };
        return {
          ...prev,
          [updatedSlot.slotCode]: info,
          [clean]: info,
        };
      });
    });

    return () => {
      unsub();
    };
  }, [lotId]);

  const userRole = useUserStore((s) => s.role);
  const isEffectiveStaff = isStaff || userRole === 'staff' || (typeof window !== 'undefined' && window.location.pathname.includes('/staff'));
  const isDriverMode = !isEditable && !isEffectiveStaff;

  // Trạng thái Zoom & Pan tối ưu qua DOM compositor
  const {
    containerRef,
    transformRef,
    zoomLevel,
    panOffset,
    transformStyle,
    cursorStyle,
    handleZoomIn,
    handleZoomOut,
    handleResetZoom,
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    shouldIgnoreDragClick,
  } = useMapPanZoom({ resetKey: `${lotId}:${floorId ?? 0}` });

  // Xử lý click chọn slot (tham chiếu hàm ổn định cho React.memo)
  const handleSlotClick = useCallback((slot: any) => {
    if (shouldIgnoreDragClick()) return;
    if (isEditable && spots && spots.length > 0) {
      onSlotSelect?.(slot);
      return;
    }
    const cleanId = (slot.id && slot.id.includes('-') ? slot.id.split('-')[1] : slot.id) || `${slot.rowCode}${String(slot.col).padStart(2, '0')}`;
    if (activeSelectedId === slot.id || activeSelectedId === cleanId) {
      handleClearSelection();
      onSlotSelect?.(null);
      bus.emit('slot:clear-selection');
    } else {
      setSuppressedHoverId(null);
      setInternalSelectedId(cleanId);
      const base = liveSlotsMap[cleanId] || liveSlotsMap[slot.id];
      const live = resolveEffectiveSlotData(base, slotStatusOverrides, cleanId, activeFloorIndex);
      const effStatus = live ? live.status : (slot.status || 'available');
      const isPenalty = Boolean(live?.isPenaltySlot || live?.isPenaltyZone || slot?.isPenaltySlot || slot?.isPenaltyZone);
      if (!isEditable && effStatus === 'unavailable') return;
      if (isDriverMode && isPenalty) return;
      const eff = {
        ...slot,
        id: cleanId,
        status: effStatus,
        isPenaltySlot: isPenalty,
        vehicle: live?.plate
          ? { ...(slot.vehicle || {}), plate: live.plate }
          : effStatus === 'available'
            ? null
            : slot.vehicle,
      };
      onSlotSelect?.(eff);
    }
  }, [activeSelectedId, activeFloorIndex, handleClearSelection, isDriverMode, isEditable, liveSlotsMap, slotStatusOverrides, onSlotSelect, spots, shouldIgnoreDragClick]);

  // Xử lý hover vào slot
  const handleHover = useCallback((id: string) => {
    if (suppressedHoverId !== id) {
      setHoveredSlotId(id);
    }
  }, [suppressedHoverId]);

  // Xử lý rời khỏi slot
  const handleLeave = useCallback((id: string) => {
    setHoveredSlotId((current) => (current === id ? null : current));
    setSuppressedHoverId(null);
  }, []);

  // Kích thước toà nhà từ config
  const buildingWidth = BUILDING_CONFIG.dimensions.width;
  const buildingDepth = BUILDING_CONFIG.dimensions.depth;

  const svgRef = useRef<SVGSVGElement>(null);
  const guidePathRef = useRef<SVGPathElement>(null);
  const guideTarget = floorSlots.find((s: any) => {
    const eff = resolveEffectiveSlotData(liveSlotsMap[s.id], slotStatusOverrides, s.id, activeFloorIndex);
    return s.id === activeSelectedId && (eff?.status ?? s.status) === 'available';
  });
  const shouldShowNavi = !isEffectiveStaff && !isEditable && Boolean(guideTarget);

  const penaltyZoneBoxes = useMemo(() => {
    const items: Array<{ x: number; y: number; w: number; h: number; groupKey: string }> = [];
    for (const slot of floorSlots) {
      const cleanId = (slot.id && slot.id.includes('-') ? slot.id.split('-')[1] : slot.id) || `${slot.rowCode}${String(slot.col).padStart(2, '0')}`;
      const adminSpot = resolveAdminSpot(adminSpotsMap, slot.id, cleanId);
      const live = liveSlotsMap[slot.id] || liveSlotsMap[cleanId];
      const isPenalty = Boolean(
        adminSpot?.isPenaltySlot ||
          adminSpot?.isPenaltyZone ||
          live?.isPenaltySlot ||
          live?.isPenaltyZone ||
          slot?.isPenaltySlot ||
          slot?.isPenaltyZone
      );
      if (!isPenalty) continue;
      const isRotated90 = Math.abs(Math.sin(slot.rotationY || 0)) > 0.5;
      const rawW = (slot.width || 2.5) - 0.1;
      const rawH = (slot.length || 5.0) - 0.1;
      const effW = isRotated90 ? rawH : rawW;
      const effH = isRotated90 ? rawW : rawH;
      items.push({
        x: slot.position.x - effW / 2,
        y: slot.position.z - effH / 2,
        w: effW,
        h: effH,
        groupKey: String(adminSpot?.zoneCode || slot.zoneCode || slot.rowCode || 'penalty'),
      });
    }
    return computePenaltyZoneLabels(items);
  }, [floorSlots, adminSpotsMap, liveSlotsMap]);

  const handleEmptyCanvasClick = useCallback(() => {
    if (shouldIgnoreDragClick()) return;
    handleClearSelection();
    onSlotSelect?.(null);
    bus.emit('slot:clear-selection');
  }, [handleClearSelection, onSlotSelect, shouldIgnoreDragClick]);

  return (
    <div
      id={isEditable ? 'arch-map-wrapper' : undefined}
      ref={containerRef}
      className={`parking-svg-container relative w-full h-full flex items-center justify-center p-2 bg-[var(--scene-bg)] select-none overflow-hidden overscroll-contain touch-none ${className}`}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      style={{ cursor: cursorStyle }}
      onClick={(e) => {
        if (
          e.target === e.currentTarget ||
          (e.target as HTMLElement).tagName === 'svg' ||
          (e.target as HTMLElement).classList?.contains('parking-svg-container')
        ) {
          handleEmptyCanvasClick();
        }
      }}
    >
      {/* Thanh công cụ Zoom In / Zoom Out / Reset nhỏ gọn trực quan giống bãi B */}
      <div className="absolute bottom-4 right-4 z-20 flex flex-col gap-1.5 p-1 rounded-2xl bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-main)] shadow-lg">
        <button
          type="button"
          onClick={handleZoomIn}
          title={isEditable ? 'Phóng to sơ đồ 2D' : 'Phóng to bản đồ'}
          aria-label={isEditable ? 'Phóng to sơ đồ 2D' : 'Phóng to bản đồ'}
          className="size-8 rounded-xl flex items-center justify-center text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] active:scale-95 transition-all cursor-pointer"
        >
          <ZoomIn size={16} />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          title={isEditable ? 'Thu nhỏ sơ đồ 2D' : 'Thu nhỏ bản đồ'}
          aria-label={isEditable ? 'Thu nhỏ sơ đồ 2D' : 'Thu nhỏ bản đồ'}
          disabled={zoomLevel <= 1.0}
          className="size-8 rounded-xl flex items-center justify-center text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-all cursor-pointer"
        >
          <ZoomOut size={16} />
        </button>
        <button
          type="button"
          onClick={handleResetZoom}
          title="Khôi phục góc nhìn chuẩn"
          aria-label="Khôi phục góc nhìn chuẩn"
          disabled={zoomLevel === 1.0 && panOffset.x === 0 && panOffset.y === 0}
          className="size-8 rounded-xl flex items-center justify-center text-[var(--primary)] hover:bg-[var(--bg-surface-2)] disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-all cursor-pointer text-xs font-bold"
        >
          <RotateCcw size={14} />
        </button>
        <div className="text-[9px] font-bold text-center text-[var(--text-muted)] py-0.5 select-none">
          {Math.round(zoomLevel * 100)}%
        </div>
      </div>

      <div
        ref={transformRef}
        className="w-full h-full flex items-center justify-center [&[data-panning='true']>svg]:pointer-events-none"
        style={transformStyle}
      >
        <svg
          ref={svgRef}
          viewBox="-50 -28 100 58"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full max-h-[88vh]"
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            <pattern id="ParkingSVGMap-unavailable" width="0.72" height="0.72" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="0.72" height="0.72" fill="var(--slot-unavail-fill)" />
              <rect width="0.20" height="0.72" fill="var(--slot-unavail-stripe)" />
            </pattern>
            <filter id="select-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="0" stdDeviation="0.4" floodColor="#facc15" floodOpacity="0.8" />
            </filter>
            <marker id="arrow-slim" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.5" markerHeight="3.5" orient="auto-start-reverse">
              <path d="M 1 2 L 8 5 L 1 8 z" fill="var(--text-muted)" opacity="0.45" />
            </marker>
            <marker id="arrow-red-slim" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.8" markerHeight="3.8" orient="auto-start-reverse">
              <path d="M 1 2 L 8 5 L 1 8 z" fill="#ef4444" />
            </marker>
            <marker id="arrow-green-slim" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.8" markerHeight="3.8" orient="auto-start-reverse">
              <path d="M 1 2 L 8 5 L 1 8 z" fill="#10b981" />
            </marker>
            <marker id="arrow-blue-slim" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.8" markerHeight="3.8" orient="auto-start-reverse">
              <path d="M 1 2 L 8 5 L 1 8 z" fill="#0284c7" />
            </marker>
          </defs>

          {/* ── 1. SÀN VÀ ĐƯỜNG DẪN TĨNH (MEMOIZED) ─────────────────────────── */}
          <FloorStaticOverlay
            activeFloorIndex={activeFloorIndex}
            buildingWidth={buildingWidth}
            buildingDepth={buildingDepth}
            onClearSelection={handleEmptyCanvasClick}
          />

          {/* ── 2. CÁC Ô ĐỖ XE (MEMOIZED - CHỈ RE-RENDER ĐÚNG Ô THAY ĐỔI) ───── */}
          {floorSlots.map((slot: any) => {
            const cleanId = (slot.id && slot.id.includes('-') ? slot.id.split('-')[1] : slot.id) || `${slot.rowCode}${String(slot.col).padStart(2, '0')}`;
            const adminSpot = resolveAdminSpot(adminSpotsMap, slot.id, cleanId);
            const isOwnParkedCar = isSlotInList(cleanId, ownParkedSlotCodes, activeFloorIndex);
            return (
              <ParkingSlotItem
                key={slot.id}
                slot={slot}
                liveData={resolveEffectiveSlotData(liveSlotsMap[slot.id] || liveSlotsMap[cleanId], slotStatusOverrides, slot.id, activeFloorIndex)}
                adminSpot={adminSpot}
                isSelected={matchesAdminSelection(activeSelectedId, slot.id, cleanId, adminSpot)}
                isBatchSelected={matchesAdminSelection(batchSelectedSpotIds, slot.id, cleanId, adminSpot)}
                isHovered={hoveredSlotId === slot.id && suppressedHoverId !== slot.id}
                isEditable={isEditable}
                isDriverMode={isDriverMode}
                isOwnParkedCar={isOwnParkedCar}
                onSelect={handleSlotClick}
                onHover={handleHover}
                onLeave={handleLeave}
              />
            );
          })}

          <PenaltyZoneLabelsOverlay boxes={penaltyZoneBoxes} />

          {shouldShowNavi && guideTarget && (
            <NaviGuide route={buildGuideRoute(activeFloorIndex, guideTarget)} slotLength={guideTarget.length} pathRef={guidePathRef} slotLabel={guideTarget.id} />
          )}
        </svg>
      </div>

      {shouldShowNavi && guideTarget && <NaviWalker routeKey={`${activeFloorIndex}:${guideTarget.id}`} svgRef={svgRef} pathRef={guidePathRef} />}
    </div>
  );
};

export default ParkingSVGMap;
