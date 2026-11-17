import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
// @ts-ignore
import { generateUndergroundSlots, UNDERGROUND_CONFIG } from '@/three-engine/underground/data/undergroundConfig.js';
// @ts-ignore
import { bus } from '@/three-engine/building/core/EventBus.js';
import { ParkingSpotService, normalizeSlotStatus } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { isSlotEventForLot } from '@/services/realtime/slotEventLot';
import { buildUndergroundRoute, walkFacing } from './naviRoute';
import { NaviGuide, NaviWalker } from './NaviWalker';
import { slotStatusLabel } from './slotStatusLabel';
import { getSlotVisuals } from '@/utils/slotVisuals';
import { resolveEffectiveSlotData } from '@/utils/slotTimeOverride';
import { useUserStore } from '@/stores/useUserStore';

export { walkFacing };

interface UndergroundParkingSVGMapProps {
  lotId: string;
  floorId: number | null;
  selectedSlotId?: string | null;
  onSlotSelect?: (slot: any) => void;
  className?: string;
  isStaff?: boolean;
  slotStatusOverrides?: Record<string, string> | null;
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
        <rect x="-6.1" y="-2.5" width="12.2" height="5.0" rx="0.6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.3" />
        <text x="0" y="0.5" textAnchor="middle" fill="#000000" fontSize="1.3" fontWeight="bold">Phòng PCCC</text>
      </g>

      {/* 2. Thang máy (Ở giữa - có khoảng gap nhỏ xíu để không bị dính với các ô đỗ A10 và A11) */}
      <g transform="translate(0, -27.4)">
        <rect x="-3.5" y="-2.5" width="7.0" height="5.0" rx="0.6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.3" />
        <text x="0" y="0.5" textAnchor="middle" fill="#000000" fontSize="1.2" fontWeight="bold">Thang máy</text>
      </g>

      {/* 3. Thang bộ (Góc Đông Bắc - mở rộng to hơn để vừa khít mép bản đồ 2D) */}
      <g transform="translate(37.8, -27.4)">
        <rect x="-6.1" y="-2.5" width="12.2" height="5.0" rx="0.6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.3" />
        <text x="0" y="0.5" textAnchor="middle" fill="#000000" fontSize="1.3" fontWeight="bold">Thang bộ</text>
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
  liveData?: { status: string; plate?: string | null };
  isSelected: boolean;
  isHovered: boolean;
  onSelect: (slot: any) => void;
  onHover: (id: string) => void;
  onLeave: (id: string) => void;
}

const ParkingSlotItem = React.memo<ParkingSlotItemProps>(({
  slot,
  liveData,
  isSelected,
  isHovered,
  onSelect,
  onHover,
  onLeave,
}) => {
  const {
    fillColor,
    fillOpacity,
    strokeColor,
    strokeWidth,
    textColor,
    filter,
    isMaintenance,
    isUnavailable,
  } = getSlotVisuals(slot, {
    isSelected,
    isHovered,
    liveData,
  });

  if (isUnavailable) {
    return null;
  }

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

  const selectSlot = () => {
    if (isMaintenance) return;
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
      vehicle: effVehicle,
    });
  };

  return (
    <g
      id={slot.id}
      data-slot-id={cleanId}
      data-code={displayLabel}
      role="button"
      aria-pressed={isSelected}
      tabIndex={isMaintenance ? -1 : 0}
      aria-disabled={isMaintenance || undefined}
      aria-label={`Ô ${displayLabel}, ${slotStatusLabel(liveData?.status ?? slot.status)}`}
      className={`${isMaintenance ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'} outline-none focus-visible:[&>rect]:stroke-sky-500 focus-visible:[&>rect]:[stroke-width:3px] focus-visible:[&>rect]:[vector-effect:non-scaling-stroke]`}
      transform={`translate(${x}, ${y}) rotate(${-rotationDeg})`}
      filter={filter}
      onMouseEnter={() => !isMaintenance && onHover(slot.id)}
      onMouseLeave={() => !isMaintenance && onLeave(slot.id)}
      onClick={(e) => {
        e.stopPropagation();
        selectSlot();
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        e.stopPropagation();
        selectSlot();
      }}
    >
      <title>{displayLabel} ({cleanId}) {slot.isEV ? '· Trạm sạc EV' : ''}</title>
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        fill={fillColor}
        fillOpacity={fillOpacity}
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        rx="0.3"
      />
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
  isStaff = false,
  slotStatusOverrides = null,
}) => {
  const activeFloorIndex = useMemo(() => {
    if (floorId === null || floorId === undefined) return 0;
    return floorId === 1 ? 1 : 0;
  }, [floorId]);

  const buildingWidth = 90;
  const buildingDepth = 56.5;

  const [hoveredSlotId, setHoveredSlotId] = useState<string | null>(null);
  const [internalSelectedSlotId, setInternalSelectedSlotId] = useState<string | null>(null);
  const [liveSlotData, setLiveSlotData] = useState<Record<string, { status: string; plate?: string | null }>>({});

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const guidePathRef = useRef<SVGPathElement>(null);

  const userRole = useUserStore((s) => s.role);
  const isStaffUser = isStaff || userRole === 'staff' || userRole === 'admin';

  // Sinh danh sách ô đỗ ngầm chuẩn cho tầng B1 / B2
  const floorSlots = useMemo(() => {
    return generateUndergroundSlots().filter((s: any) => s.floorIndex === activeFloorIndex);
  }, [activeFloorIndex]);

  // Lấy dữ liệu trạng thái ô đỗ từ API
  useEffect(() => {
    let isMounted = true;
    const fetchStatus = async () => {
      try {
        const slots = await ParkingSpotService.getSlots(activeFloorIndex, lotId);
        if (!isMounted || !Array.isArray(slots)) return;

        const mapping: Record<string, { status: string; plate?: string | null }> = {};
        slots.forEach((s: any) => {
          const raw = s.slotCode || s.code || s.name || s.id || '';
          const clean = raw.replace(/^(\d+|G|F\d+|B1|B2)-/i, '').trim();
          if (clean) {
            mapping[clean] = {
              status: normalizeSlotStatus(s.status),
              plate: s.currentPlateNumber,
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
  }, [lotId, activeFloorIndex]);

  // Lắng nghe SignalR để cập nhật real-time trạng thái ô đỗ
  useEffect(() => {
    const unsub = SignalRService.onSlotStatusChanged((updatedSlot: any) => {
      if (!updatedSlot || !isSlotEventForLot(updatedSlot, lotId)) return;
      const raw = updatedSlot.slotCode || updatedSlot.code || updatedSlot.id || '';
      const clean = raw.replace(/^(\d+|G|F\d+|B1|B2)-/i, '').trim();
      if (!clean) return;

      setLiveSlotData((prev) => ({
        ...prev,
        [clean]: {
          status: normalizeSlotStatus(updatedSlot.status),
          plate: updatedSlot.currentPlateNumber ?? prev[clean]?.plate,
        },
      }));
    });

    return () => {
      unsub();
    };
  }, [lotId]);

  const handleSlotSelect = useCallback(
    (slot: any) => {
      setInternalSelectedSlotId(slot.id);
      const cleanId = (slot.id || '').replace(/^(\d+|G|F\d+|B1|B2)-/i, '').trim();
      const base = liveSlotData[cleanId] || liveSlotData[slot.id];
      const live = resolveEffectiveSlotData(base, slotStatusOverrides, cleanId, activeFloorIndex);
      const effStatus = live?.status || slot.status || 'available';
      const effVehicle = live?.plate
        ? { ...(slot.vehicle || {}), plate: live.plate }
        : effStatus === 'available'
          ? null
          : slot.vehicle;
      const effectiveSlot = {
        ...slot,
        id: cleanId,
        status: effStatus,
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
    [onSlotSelect, activeFloorIndex, lotId, liveSlotData, slotStatusOverrides]
  );

  const handleClearSelection = useCallback(() => {
    setInternalSelectedSlotId(null);
    setHoveredSlotId(null);
    if (onSlotSelect) {
      onSlotSelect(null);
    }
  }, [onSlotSelect]);

  // ── Điều khiển Zoom & Pan ──
  const handleZoomIn = () => setZoom((z) => Math.min(z + 0.25, 2.5));
  const handleZoomOut = () => setZoom((z) => Math.max(z - 0.25, 0.6));
  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handleMouseUp = () => setIsDragging(false);

  // Hỗ trợ cảm ứng trên thiết bị di động
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      setIsDragging(true);
      setDragStart({
        x: e.touches[0].clientX - pan.x,
        y: e.touches[0].clientY - pan.y,
      });
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging || e.touches.length !== 1) return;
    setPan({
      x: e.touches[0].clientX - dragStart.x,
      y: e.touches[0].clientY - dragStart.y,
    });
  };

  const handleTouchEnd = () => setIsDragging(false);

  // Zoom bằng lăn chuột
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      setZoom((z) => Math.min(Math.max(z + delta, 0.6), 2.5));
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const activeSelectedSlotId = selectedSlotId || internalSelectedSlotId;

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

  const shouldShowNavi = !isStaffUser && Boolean(activeSelectedSlotObj && naviRoute);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden select-none bg-[var(--bg-page)] ${className}`}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
    >
      <svg
        ref={svgRef}
        viewBox="-48 -35.5 96 65"
        className="w-full h-full"
        style={{
          transform: `scale(${zoom}) translate(${pan.x}px, ${pan.y}px)`,
          transformOrigin: 'center center',
          transition: isDragging ? 'none' : 'transform 0.15s ease-out',
        }}
      >
        <defs>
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
          onClearSelection={handleClearSelection}
        />

        {/* 2. Danh sách các ô đỗ xe */}
        <g className="parking-slots-group">
          {floorSlots.map((slot: any) => {
            const rawZone = slot.zoneCode || slot.rowCode || 'A';
            const cleanRowCode = rawZone.replace(/^(\d+|G|F\d+|B1|B2)-/i, '').trim();
            const displayLabel = `${cleanRowCode}${String(slot.col || '').padStart(2, '0')}`;
            const rawId = slot.id || displayLabel;
            const cleanId = rawId.replace(/^(\d+|G|F\d+|B1|B2)-/i, '').trim();
            const isSelected = cleanId === activeSelectedSlotId || slot.id === activeSelectedSlotId || displayLabel === activeSelectedSlotId;
            const isHovered = cleanId === hoveredSlotId || slot.id === hoveredSlotId || displayLabel === hoveredSlotId;
            const live = resolveEffectiveSlotData(liveSlotData[cleanId], slotStatusOverrides, cleanId, activeFloorIndex);

            return (
              <ParkingSlotItem
                key={slot.id}
                slot={slot}
                liveData={live}
                isSelected={isSelected}
                isHovered={isHovered}
                onSelect={handleSlotSelect}
                onHover={setHoveredSlotId}
                onLeave={() => setHoveredSlotId(null)}
              />
            );
          })}
        </g>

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

      {shouldShowNavi && activeSelectedSlotObj && (
        <NaviWalker
          routeKey={`${activeFloorIndex}:${activeSelectedSlotObj.id}`}
          svgRef={svgRef}
          pathRef={guidePathRef}
        />
      )}

      {/* ── Bảng điều khiển Zoom nổi ở góc dưới bên phải ── */}
      <div className="absolute bottom-5 right-5 z-10 flex flex-col items-center bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-main)] rounded-2xl shadow-xl p-1 gap-1">
        <button
          onClick={handleZoomIn}
          title="Phóng to bản đồ"
          className="p-2 rounded-xl text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] active:scale-95 transition-all"
        >
          <ZoomIn size={18} />
        </button>
        <button
          onClick={handleZoomOut}
          title="Thu nhỏ bản đồ"
          className="p-2 rounded-xl text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] active:scale-95 transition-all"
        >
          <ZoomOut size={18} />
        </button>
        <button
          onClick={handleResetView}
          title="Khôi phục góc nhìn chuẩn"
          className="p-2 rounded-xl text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] active:scale-95 transition-all"
        >
          <RotateCcw size={18} />
        </button>
        <span className="text-[10px] font-bold text-[var(--text-muted)] pb-1 px-1">
          {Math.round(zoom * 100)}%
        </span>
      </div>
    </div>
  );
};

export default UndergroundParkingSVGMap;
