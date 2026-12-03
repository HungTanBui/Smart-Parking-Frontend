import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
// @ts-ignore
import { generateUndergroundSlots } from '@/three-engine/underground/data/undergroundConfig.js';
// @ts-ignore
import { bus } from '@/three-engine/building/core/EventBus.js';
import { ParkingSpotService, normalizeSlotStatus } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { isSlotEventForLot } from '@/services/realtime/slotEventLot';
import { buildUndergroundRoute } from './naviRoute';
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

interface UndergroundParkingSVGMapProps {
  lotId: string;
  floorId: number | null;
  selectedSlotId?: string | null;
  onSlotSelect?: (slot: any) => void;
  className?: string;
  spots?: LayoutGridSpot[];
  batchSelectedSpotIds?: string[];
  isEditable?: boolean;
  isStaff?: boolean;
  slotStatusOverrides?: Record<string, string> | null;
  ownParkedSlotCodes?: string[];
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. TẦNG TĨNH: MẶT SÀN, PHÒNG PCCC, THANG MÁY, THANG BỘ, RAMP, MŨI TÊN, LỐI VÀO, EXIT
// Chuẩn xác 100% theo bản vẽ tay của người dùng cho cả 2 tầng B1 và B2
// ─────────────────────────────────────────────────────────────────────────────
interface UndergroundFloorStaticOverlayProps {
  activeFloorIndex: number;
  buildingWidth: number;
  buildingDepth: number;
  onClearSelection: () => void;
}

const UndergroundFloorStaticOverlay = React.memo<UndergroundFloorStaticOverlayProps>(({
  activeFloorIndex,
  buildingWidth,
  buildingDepth,
  onClearSelection,
}) => {
  const isB1 = activeFloorIndex === 0;

  return (
    <>
      {/* ── Mặt sàn tòa nhà (click khoảng trống để hủy chọn) ── */}
      <rect
        x={-buildingWidth / 2}
        y={-30.5}
        width={buildingWidth}
        height={buildingDepth}
        fill="var(--bg-surface)"
        stroke="var(--border-main)"
        strokeWidth="0.4"
        rx="1.2"
        className="cursor-default"
        onClick={onClearSelection}
      />

      {/* ── Dải Ramp dốc phía Nam (chỉ có ở tầng B1 kết nối lên mặt đất) ── */}
      {isB1 && (
        <>
          <rect
            x={-buildingWidth / 2}
            y={19.5}
            width={buildingWidth}
            height={6.5}
            fill="var(--bg-page)"
            stroke="var(--border-main)"
            strokeWidth="0.25"
          />
          <text
            x="0"
            y="24.8"
            textAnchor="middle"
            fill="var(--text-muted)"
            fontSize="1.4"
            fontWeight="600"
          >
            ĐƯỜNG RAMP LÊN MẶT ĐẤT
          </text>
        </>
      )}

      {/* ── Hộp Ramp nội bộ kết nối B1 ↔ B2 (phía Đông các dãy D-E / L-M) ── */}
      <g className="inner-ramp-strip">
        <rect
          x={8.8}
          y={-2.4}
          width={24}
          height={10.4}
          rx="0.6"
          fill="var(--bg-page)"
          stroke="var(--border-main)"
          strokeWidth={0.3}
        />
        <text
          x={20.8}
          y={3.3}
          textAnchor="middle"
          fill="var(--text-main)"
          fontSize="1.3"
          fontWeight="bold"
        >
          {isB1 ? 'RAMP XUỐNG TẦNG B2 ↓' : 'RAMP LÊN TẦNG B1 ↑'}
        </text>
      </g>

      {/* ── Các phân khu sạc xe điện EV (Khu G phía Tây & Khu H phía Đông) căn chỉnh chuẩn xác, bao trọn 100% các ô đỗ ── */}
      <rect
        x="-44.4"
        y="-23.4"
        width="6.0"
        height="36.0"
        rx="0.8"
        fill="#0284c7"
        fillOpacity="0.12"
        stroke="#0284c7"
        strokeWidth="0.35"
      />
      <rect
        x="38.4"
        y="-23.4"
        width="6.0"
        height="36.0"
        rx="0.8"
        fill="#0284c7"
        fillOpacity="0.12"
        stroke="#0284c7"
        strokeWidth="0.35"
      />

      {/* ── Các hộp tiện ích đỉnh (Top Edge - cùng hàng với Dãy A) ── */}
      {/* 1. Phòng PCCC (Góc Tây Bắc - mở rộng to hơn để vừa khít mép bản đồ 2D) */}
      <g transform="translate(-37.8, -27.4)">
        <rect x="-6.1" y="-2.5" width="12.2" height="5.0" rx="0.6" fill="var(--bg-surface-2)" stroke="var(--border-main)" strokeWidth="0.3" />
        <text x="0" y="0.5" textAnchor="middle" fill="var(--text-main)" fontSize="1.3" fontWeight="bold">Phòng PCCC</text>
      </g>

      {/* 2. Thang máy (Ở giữa - có khoảng gap nhỏ xíu để không bị dính với các ô đỗ A10 và A11) */}
      <g transform="translate(0, -27.4)">
        <rect x="-3.5" y="-2.5" width="7.0" height="5.0" rx="0.6" fill="var(--bg-surface-2)" stroke="var(--border-main)" strokeWidth="0.3" />
        <text x="0" y="0.5" textAnchor="middle" fill="var(--text-main)" fontSize="1.2" fontWeight="bold">Thang máy</text>
      </g>

      {/* 3. Thang bộ (Góc Đông Bắc - mở rộng to hơn để vừa khít mép bản đồ 2D) */}
      <g transform="translate(37.8, -27.4)">
        <rect x="-6.1" y="-2.5" width="12.2" height="5.0" rx="0.6" fill="var(--bg-surface-2)" stroke="var(--border-main)" strokeWidth="0.3" />
        <text x="0" y="0.5" textAnchor="middle" fill="var(--text-main)" fontSize="1.3" fontWeight="bold">Thang bộ</text>
      </g>

      {/* ── Lối vào và EXIT ở hàng F (Chỉ có ở tầng B1 kết nối ra ngoài trời) ── */}
      {isB1 && (
        <>
          {/* LỐI VÀO (Mũi tên xanh lá chỉ lên ⬆ giữa F01 và F02) */}
          <g className="entrance-marker">
            <line x1="-24" y1="23.2" x2="-24" y2="16.5" stroke="#10b981" strokeWidth="0.45" markerEnd="url(#arrow-green-slim)" />
            <text x="-24" y="25.5" textAnchor="middle" fill="#10b981" fontSize="1.5" fontWeight="bold">LỐI VÀO</text>
          </g>

          {/* EXIT (Mũi tên đỏ chỉ xuống ⬇ giữa F16 và F17) */}
          <g className="exit-marker">
            <line x1="24" y1="15.5" x2="24" y2="22.2" stroke="#ef4444" strokeWidth="0.45" markerEnd="url(#arrow-red-slim)" />
            <text x="24" y="25.5" textAnchor="middle" fill="#ef4444" fontSize="1.5" fontWeight="bold">EXIT</text>
          </g>
        </>
      )}
    </>
  );
});

UndergroundFloorStaticOverlay.displayName = 'UndergroundFloorStaticOverlay';

// ─────────────────────────────────────────────────────────────────────────────
// 2. Ô ĐỖ XE: PHONG CÁCH XANH MINT TINH GỌN, CHỮ TO RÕ NHƯ ẢNH MẪU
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

  const w = (slot.width || 2.7) - 0.15;
  const h = (slot.length || 5.2) - 0.15;
  const x = slot.position.x;
  const y = slot.position.z;
  const rotationDeg = (slot.rotationY * 180) / Math.PI;

  // Hiển thị chữ cái dãy theo tầng: B1 là A..H, B2 là I..P (đồng bộ hoàn hảo với 3D)
  const rawZone = slot.zoneCode || slot.rowCode || 'A';
  const displayRow = rawZone.replace(/^(\d+|G|F\d+|B1|B2)-/i, '').trim() || 'A';
  const displayCol = String(slot.col || '').padStart(2, '0');
  const displayLabel = `${displayRow}${displayCol}`;
  const rawId = slot.id || displayLabel;
  const cleanId = rawId.replace(/^(\d+|G|F\d+|B1|B2)-/i, '').trim();
  const isVerticalSlot = Math.abs(Math.cos(slot.rotationY)) > 0.5;
  const isDeactivatedForUser = isGhostUnavailable || (isUnavailable && !isEditable);
  const isPenaltyBlockedForDriver = isDriverMode && isPenalty;
  const isBlockedForUser = (!isEditable && (isMaintenance || isUnavailable)) || isPenaltyBlockedForDriver;
  const isOwnPenaltyCar = isPenalty && isOwnParkedCar;
  const statusStr = String(adminSpot?.status ?? liveData?.status ?? slot.status ?? 'available');
  const baseTitle = formatSlotHoverTitle({
    slotCode: displayLabel,
    zoneName: slot.zoneName || `Khu ${displayRow}`,
    statusLabel: slotStatusLabel(statusStr),
    isEV: Boolean(slot.isEV || adminSpot?.type === 'ev' || displayLabel.toUpperCase().includes('EV')),
    isPenalty,
    plateNumber: adminSpot?.plateNumber ?? liveData?.plate,
    isStaffOrAdmin: !isDriverMode,
  });
  const slotTitle = isOwnPenaltyCar
    ? OWN_PENALTY_SLOT_TOOLTIP
    : isPenaltyBlockedForDriver
      ? PENALTY_SLOT_BOOKING_TOOLTIP
      : baseTitle;
  const slotAriaLabel = `Ô ${displayLabel}${isPenalty ? ', Khu phạt' : ''}, ${slotStatusLabel(statusStr)}${isPenaltyBlockedForDriver ? ', không đặt được' : ''}${isOwnPenaltyCar ? ', xe của bạn đang đỗ tại đây' : ''}`;

  const selectSlot = () => {
    if (isBlockedForUser) return;
    if (isEditable && adminSpot) {
      onSelect(adminSpot);
      return;
    }
    const effStatus = liveData?.status || slot.status || 'available';
    const effVehicle = liveData?.plate
      ? { ...(slot.vehicle || {}), plate: liveData.plate }
      : effStatus === 'available'
        ? null
        : slot.vehicle;
    onSelect({
      ...slot,
      id: cleanId,
      displayLabel,
      zoneCode: displayRow,
      zoneName: slot.zoneName,
      status: effStatus,
      isPenaltySlot: isPenalty,
      vehicle: effVehicle,
    });
  };

  return (
    <g
      id={slot.id}
      data-parking-slot="true"
      data-slot-id={cleanId}
      data-code={displayLabel}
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
              selectSlot();
            }
      }
      onKeyDown={
        isDeactivatedForUser
          ? undefined
          : (e) => {
              if (isBlockedForUser || (e.key !== 'Enter' && e.key !== ' ')) return;
              e.preventDefault();
              e.stopPropagation();
              selectSlot();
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
        fill={isUnavailable ? 'url(#UndergroundParkingSVGMap-unavailable)' : fillColor}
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
          fontSize={isVerticalSlot ? '0.85' : '0.95'}
          fontWeight="700"
          style={{ userSelect: 'none' }}
          transform={`rotate(${rotationDeg})`}
        >
          {isVerticalSlot ? (
            <>
              <tspan x="0" dy="-0.45em" fontSize="0.75">{displayRow}</tspan>
              <tspan x="0" dy="1.15em" fontSize="0.8">{displayCol}</tspan>
            </>
          ) : (
            displayLabel
          )}
        </text>
      )}
    </g>
  );
});

ParkingSlotItem.displayName = 'ParkingSlotItem';

// ─────────────────────────────────────────────────────────────────────────────
// 3. MAIN COMPONENT: UNDERGROUND PARKING SVG MAP
// ─────────────────────────────────────────────────────────────────────────────
export const UndergroundParkingSVGMap: React.FC<UndergroundParkingSVGMapProps> = ({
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
  const activeFloorIndex = useMemo(() => {
    if (floorId === null || floorId === undefined) return 0;
    return floorId === 1 ? 1 : 0;
  }, [floorId]);

  const adminSpotsMap = useMemo(() => buildAdminSpotsLookup(spots), [spots]);
  const buildingWidth = 90;
  const buildingDepth = 56.5;

  const [hoveredSlotId, setHoveredSlotId] = useState<string | null>(null);
  const [internalSelectedSlotId, setInternalSelectedSlotId] = useState<string | null>(null);
  const [liveSlotData, setLiveSlotData] = useState<
    Record<string, { status: string; plate?: string | null; isPenaltySlot?: boolean; isPenaltyZone?: boolean }>
  >({});

  const {
    containerRef,
    transformRef,
    zoomLevel: zoom,
    panOffset: pan,
    transformStyle,
    cursorStyle,
    handleZoomIn,
    handleZoomOut,
    handleResetZoom: handleResetView,
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    shouldIgnoreDragClick,
  } = useMapPanZoom({ resetKey: `${lotId}:${floorId ?? 0}` });

  const svgRef = useRef<SVGSVGElement>(null);
  const guidePathRef = useRef<SVGPathElement>(null);

  const userRole = useUserStore((s) => s.role);
  const isStaffUser = isStaff || userRole === 'staff' || userRole === 'admin';
  const isDriverMode = !isEditable && !isStaffUser;

  // Sinh danh sách ô đỗ ngầm chuẩn cho tầng B1 / B2
  const floorSlots = useMemo(() => {
    return generateUndergroundSlots().filter((s: any) => s.floorIndex === activeFloorIndex);
  }, [activeFloorIndex]);

  // Lấy dữ liệu trạng thái ô đỗ từ API (bỏ qua nếu Manager truyền spots trực tiếp)
  useEffect(() => {
    if (spots && spots.length > 0) return;
    let isMounted = true;
    const fetchStatus = async () => {
      try {
        const slots = await ParkingSpotService.getSlots(activeFloorIndex, lotId);
        if (!isMounted || !Array.isArray(slots)) return;

        const mapping: Record<string, { status: string; plate?: string | null; isPenaltySlot?: boolean }> = {};
        slots.forEach((s: any) => {
          const raw = s.slotCode || s.code || s.name || s.id || '';
          const clean = raw.replace(/^(\d+|G|F\d+|B1|B2)-/i, '').trim();
          if (clean) {
            mapping[clean] = {
              status: normalizeSlotStatus(s.status),
              plate: s.currentPlateNumber,
              isPenaltySlot: Boolean(s.isPenaltySlot || s.isPenaltyZone),
            };
          }
        });
        setLiveSlotData(mapping);
      } catch (err) {
        console.warn('Không thể tải trạng thái thời gian thực bãi ngầm:', err);
      }
    };

    fetchStatus();
    return () => {
      isMounted = false;
    };
  }, [lotId, activeFloorIndex, spots]);

  // Lắng nghe SignalR để cập nhật real-time trạng thái ô đỗ
  useEffect(() => {
    const unsub = SignalRService.onSlotStatusChanged((updatedSlot: any) => {
      if (!updatedSlot || !isSlotEventForLot(updatedSlot, lotId)) return;
      const raw = updatedSlot.slotCode || updatedSlot.code || updatedSlot.id || '';
      const clean = raw.replace(/^(\d+|G|F\d+|B1|B2)-/i, '').trim();
      if (!clean) return;

      setLiveSlotData((prev) => {
        const prevEntry = prev[clean];
        const nextPenaltySlot =
          updatedSlot.isPenaltySlot !== undefined || updatedSlot.isPenaltyZone !== undefined
            ? Boolean(updatedSlot.isPenaltySlot || updatedSlot.isPenaltyZone)
            : prevEntry?.isPenaltySlot;
        const nextPenaltyZone =
          updatedSlot.isPenaltyZone !== undefined ? Boolean(updatedSlot.isPenaltyZone) : prevEntry?.isPenaltyZone;
        return {
          ...prev,
          [clean]: {
            status: normalizeSlotStatus(updatedSlot.status),
            plate: updatedSlot.currentPlateNumber ?? prevEntry?.plate,
            ...(nextPenaltySlot !== undefined ? { isPenaltySlot: nextPenaltySlot } : {}),
            ...(nextPenaltyZone !== undefined ? { isPenaltyZone: nextPenaltyZone } : {}),
          },
        };
      });
    });

    return () => {
      unsub();
    };
  }, [lotId]);

  const handleSlotSelect = useCallback(
    (slot: any) => {
      if (isEditable && spots && spots.length > 0) {
        if (onSlotSelect) onSlotSelect(slot);
        return;
      }
      const cleanId = (slot.id || '').replace(/^(\d+|G|F\d+|B1|B2)-/i, '').trim();
      const base = liveSlotData[cleanId] || liveSlotData[slot.id];
      const live = resolveEffectiveSlotData(base, slotStatusOverrides, cleanId, activeFloorIndex);
      const effStatus = live?.status || slot.status || 'available';
      const isPenalty = Boolean(live?.isPenaltySlot || live?.isPenaltyZone || slot?.isPenaltySlot || slot?.isPenaltyZone);
      if (!isEditable && effStatus === 'unavailable') return;
      if (isDriverMode && isPenalty) return;
      setInternalSelectedSlotId(slot.id);
      const effVehicle = live?.plate
        ? { ...(slot.vehicle || {}), plate: live.plate }
        : effStatus === 'available'
          ? null
          : slot.vehicle;
      const effectiveSlot = {
        ...slot,
        id: cleanId,
        status: effStatus,
        isPenaltySlot: isPenalty,
        vehicle: effVehicle,
      };
      if (onSlotSelect) {
        onSlotSelect(effectiveSlot);
      }
      try {
        bus.emit('slot:selected', {
          slotId: slot.id,
          floorIndex: activeFloorIndex,
          lotId,
        });
      } catch (_) {}
    },
    [onSlotSelect, activeFloorIndex, isDriverMode, isEditable, lotId, liveSlotData, slotStatusOverrides, spots]
  );

  const penaltyZoneBoxes = useMemo(() => {
    const items: Array<{ x: number; y: number; w: number; h: number; groupKey: string }> = [];
    for (const slot of floorSlots) {
      const rawZone = slot.zoneCode || slot.rowCode || 'A';
      const cleanRowCode = rawZone.replace(/^(\d+|G|F\d+|B1|B2)-/i, '').trim();
      const displayLabel = `${cleanRowCode}${String(slot.col || '').padStart(2, '0')}`;
      const rawId = slot.id || displayLabel;
      const cleanId = rawId.replace(/^(\d+|G|F\d+|B1|B2)-/i, '').trim();
      const adminSpot = resolveAdminSpot(adminSpotsMap, slot.id, cleanId, displayLabel);
      const live = liveSlotData[cleanId] || liveSlotData[slot.id];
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
      const rawW = (slot.width || 2.7) - 0.15;
      const rawH = (slot.length || 5.2) - 0.15;
      const effW = isRotated90 ? rawH : rawW;
      const effH = isRotated90 ? rawW : rawH;
      items.push({
        x: slot.position.x - effW / 2,
        y: slot.position.z - effH / 2,
        w: effW,
        h: effH,
        groupKey: String(adminSpot?.zoneCode || cleanRowCode || 'penalty'),
      });
    }
    return computePenaltyZoneLabels(items);
  }, [floorSlots, adminSpotsMap, liveSlotData]);

  const handleClearSelection = useCallback(() => {
    setInternalSelectedSlotId(null);
    setHoveredSlotId(null);
    if (onSlotSelect) {
      onSlotSelect(null);
    }
  }, [onSlotSelect]);

  const handleSlotLeave = useCallback(() => {
    setHoveredSlotId(null);
  }, []);

  const handleSlotSelectChecked = useCallback(
    (slot: any) => {
      if (shouldIgnoreDragClick()) return;
      handleSlotSelect(slot);
    },
    [handleSlotSelect, shouldIgnoreDragClick]
  );

  const handleClearSelectionChecked = useCallback(() => {
    if (shouldIgnoreDragClick()) return;
    handleClearSelection();
  }, [handleClearSelection, shouldIgnoreDragClick]);

  const activeSelectedSlotId = selectedSlotId !== undefined ? selectedSlotId : internalSelectedSlotId;

  // Xây dựng lộ trình dẫn đường của Navi
  const activeSelectedSlotObj = useMemo(() => {
    if (!activeSelectedSlotId) return null;
    return floorSlots.find((s: any) => {
      const clean = (s.id || '').replace(/^(\d+|G|F\d+|B1|B2)-/i, '').trim();
      const rawZone = s.zoneCode || s.rowCode || 'A';
      const cleanRowCode = rawZone.replace(/^(\d+|G|F\d+|B1|B2)-/i, '').trim();
      const displayLabel = `${cleanRowCode}${String(s.col || '').padStart(2, '0')}`;
      return clean === activeSelectedSlotId || s.id === activeSelectedSlotId || displayLabel === activeSelectedSlotId;
    });
  }, [activeSelectedSlotId, floorSlots]);

  const naviRoute = useMemo(() => {
    if (!activeSelectedSlotObj) return null;
    return buildUndergroundRoute(activeFloorIndex, activeSelectedSlotObj);
  }, [activeFloorIndex, activeSelectedSlotObj]);

  const shouldShowNavi = !isStaffUser && !isEditable && Boolean(activeSelectedSlotObj && naviRoute);

  return (
    <div
      id={isEditable ? 'arch-map-wrapper' : undefined}
      ref={containerRef}
      className={`parking-svg-container relative flex h-full w-full items-center justify-center overflow-hidden overscroll-contain bg-[var(--scene-bg)] p-2 select-none touch-none ${className}`}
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
          handleClearSelectionChecked();
        }
      }}
    >
      {/* ── Bảng điều khiển Zoom đồng bộ với Bãi A, B, D ── */}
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
          disabled={zoom <= 1.0}
          className="size-8 rounded-xl flex items-center justify-center text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-all cursor-pointer"
        >
          <ZoomOut size={16} />
        </button>
        <button
          type="button"
          onClick={handleResetView}
          title="Khôi phục góc nhìn chuẩn"
          aria-label="Khôi phục góc nhìn chuẩn"
          disabled={zoom === 1.0 && pan.x === 0 && pan.y === 0}
          className="size-8 rounded-xl flex items-center justify-center text-[var(--primary)] hover:bg-[var(--bg-surface-2)] disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-all cursor-pointer text-xs font-bold"
        >
          <RotateCcw size={14} />
        </button>
        <div className="text-[9px] font-bold text-center text-[var(--text-muted)] py-0.5 select-none">
          {Math.round(zoom * 100)}%
        </div>
      </div>

      <div
        ref={transformRef}
        className="w-full h-full flex items-center justify-center [&[data-panning='true']>svg]:pointer-events-none"
        style={transformStyle}
      >
        <svg
          ref={svgRef}
          viewBox="-47.5 -32.5 95 61"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full max-h-[88vh]"
          preserveAspectRatio="xMidYMid meet"
          role="group"
          aria-label="Sơ đồ 2D bãi đỗ xe ngầm C"
        >
        <defs>
            <pattern id="UndergroundParkingSVGMap-unavailable" width="0.72" height="0.72" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="0.72" height="0.72" fill="var(--slot-unavail-fill)" />
              <rect width="0.20" height="0.72" fill="var(--slot-unavail-stripe)" />
            </pattern>
          <filter id="select-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="0" stdDeviation="0.4" floodColor="#facc15" floodOpacity="0.8" />
          </filter>
          <marker
            id="arrow-slim"
            viewBox="0 0 10 10"
            refX="6"
            refY="5"
            markerWidth="3.5"
            markerHeight="3.5"
            orient="auto-start-reverse"
          >
            <path d="M 1 2 L 8 5 L 1 8 z" fill="var(--text-muted)" opacity="0.6" />
          </marker>

          <marker
            id="arrow-green-slim"
            viewBox="0 0 10 10"
            refX="6"
            refY="5"
            markerWidth="3.8"
            markerHeight="3.8"
            orient="auto-start-reverse"
          >
            <path d="M 1 2 L 8 5 L 1 8 z" fill="#10b981" />
          </marker>

          <marker
            id="arrow-red-slim"
            viewBox="0 0 10 10"
            refX="6"
            refY="5"
            markerWidth="3.8"
            markerHeight="3.8"
            orient="auto-start-reverse"
          >
            <path d="M 1 2 L 8 5 L 1 8 z" fill="#ef4444" />
          </marker>

          <marker
            id="arrow-blue-slim"
            viewBox="0 0 10 10"
            refX="6"
            refY="5"
            markerWidth="3.8"
            markerHeight="3.8"
            orient="auto-start-reverse"
          >
            <path d="M 1 2 L 8 5 L 1 8 z" fill="#0284c7" />
          </marker>
        </defs>

        {/* 1. Mặt sàn và các chú thích tĩnh */}
        <UndergroundFloorStaticOverlay
          activeFloorIndex={activeFloorIndex}
          buildingWidth={buildingWidth}
          buildingDepth={buildingDepth}
          onClearSelection={handleClearSelectionChecked}
        />

        {/* 2. Danh sách các ô đỗ xe */}
        <g className="parking-slots-group">
          {floorSlots.map((slot: any) => {
            const rawZone = slot.zoneCode || slot.rowCode || 'A';
            const cleanRowCode = rawZone.replace(/^(\d+|G|F\d+|B1|B2)-/i, '').trim();
            const displayLabel = `${cleanRowCode}${String(slot.col || '').padStart(2, '0')}`;
            const rawId = slot.id || displayLabel;
            const cleanId = rawId.replace(/^(\d+|G|F\d+|B1|B2)-/i, '').trim();
            const adminSpot = resolveAdminSpot(adminSpotsMap, slot.id, cleanId, displayLabel);
            const isSelected = matchesAdminSelection(activeSelectedSlotId, slot.id, cleanId, adminSpot);
            const isBatchSelected = matchesAdminSelection(batchSelectedSpotIds, slot.id, cleanId, adminSpot);
            const isHovered = cleanId === hoveredSlotId || slot.id === hoveredSlotId || displayLabel === hoveredSlotId;
            const live = resolveEffectiveSlotData(liveSlotData[cleanId], slotStatusOverrides, cleanId, activeFloorIndex);
            const isOwnParkedCar = isSlotInList(cleanId, ownParkedSlotCodes, activeFloorIndex);

            return (
              <ParkingSlotItem
                key={slot.id}
                slot={slot}
                liveData={live}
                adminSpot={adminSpot}
                isSelected={isSelected}
                isBatchSelected={isBatchSelected}
                isHovered={isHovered}
                isEditable={isEditable}
                isDriverMode={isDriverMode}
                isOwnParkedCar={isOwnParkedCar}
                onSelect={handleSlotSelectChecked}
                onHover={setHoveredSlotId}
                onLeave={handleSlotLeave}
              />
            );
          })}
        </g>

        <PenaltyZoneLabelsOverlay boxes={penaltyZoneBoxes} />

        {/* 3. Lộ trình dẫn đường AI Navi */}
        {shouldShowNavi && activeSelectedSlotObj && naviRoute && (
          <NaviGuide
            route={naviRoute}
            slotLength={activeSelectedSlotObj.length || 5.2}
            pathRef={guidePathRef}
            slotLabel={String(activeSelectedSlotObj.id ?? '')}
          />
        )}
        </svg>
      </div>

      {shouldShowNavi && activeSelectedSlotObj && (
        <NaviWalker
          routeKey={`${activeFloorIndex}:${activeSelectedSlotObj.id}`}
          svgRef={svgRef}
          pathRef={guidePathRef}
        />
      )}
    </div>
  );
};

export default UndergroundParkingSVGMap;
