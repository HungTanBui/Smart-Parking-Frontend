import React, { useMemo, useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import type { NaviFacing, NaviState } from '@/components/mascot/navi/Navi';
// @ts-ignore
import { generateBuildingSlots, BUILDING_CONFIG } from '@/three-engine/building/data/buildingConfig.js';
// @ts-ignore
import { bus } from '@/three-engine/building/core/EventBus.js';
import { ParkingSpotService, STATUS_ENUM_TO_STRING } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { buildGuideRoute, dist, type Pt } from './naviRoute';
import { getSlotVisuals } from '@/utils/slotVisuals';
import { useUserStore } from '@/stores/useUserStore';

const Navi = lazy(() => import('@/components/mascot/navi/Navi'));

interface ParkingSVGMapProps {
  lotId: string;
  floorId: number | null;
  selectedSlotId?: string | null;
  onSlotSelect?: (slot: any) => void;
  className?: string;
  isStaff?: boolean;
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

      {/* ── Mũi tên dẫn đường nội bộ (nhỏ và mảnh) ── */}
      <g className="traffic-arrows-slim" opacity="0.4">
        {/* Làn Nam (y = 9.4) -> Hướng Đông ➔ */}
        <line x1="-20" y1="9.4" x2="-14" y2="9.4" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />
        <line x1="-4" y1="9.4" x2="2" y2="9.4" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />
        <line x1="12" y1="9.4" x2="18" y2="9.4" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />

        {/* Làn Đông (x = 32.5) -> Hướng Bắc ⬆ */}
        <line x1="32.5" y1="6" x2="32.5" y2="0" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />
        <line x1="32.5" y1="-3" x2="32.5" y2="-8" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />

        {/* Làn Bắc (y = -10.3) -> Hướng Tây ⬅ */}
        <line x1="18" y1="-10.3" x2="12" y2="-10.3" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />
        <line x1="2" y1="-10.3" x2="-4" y2="-10.3" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />
        <line x1="-14" y1="-10.3" x2="-20" y2="-10.3" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />

        {/* Làn Tây (x = -32.5) -> Hướng Nam ⬇ */}
        <line x1="-32.5" y1="-6" x2="-32.5" y2="0" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />
        <line x1="-32.5" y1="3" x2="-32.5" y2="7" stroke="var(--text-muted)" strokeWidth="0.25" markerEnd="url(#arrow-slim)" />
      </g>

      {/* ── Thang máy & Thang bộ ── */}
      <g transform="translate(-15, -22.5)">
        <rect x="-6.5" y="-1.8" width="13" height="3.6" rx="0.6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.3" />
        <text x="0" y="0.6" textAnchor="middle" fill="#000000" fontSize="1.5" fontWeight="bold">Thang máy</text>
      </g>

      <g transform="translate(37, -22.5)">
        <rect x="-6" y="-1.8" width="12" height="3.6" rx="0.6" fill="#ffffff" stroke="#cbd5e1" strokeWidth="0.3" />
        <text x="0" y="0.6" textAnchor="middle" fill="#000000" fontSize="1.5" fontWeight="bold">Thang bộ</text>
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

  // Unavailable: Ẩn hoàn toàn khỏi sơ đồ bãi đỗ của khách hàng (chỉ hiển thị mờ trên sơ đồ admin)
  if (isUnavailable) {
    return null;
  }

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

  return (
    <g
      id={slot.id}
      className={isMaintenance ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'}
      transform={`translate(${x}, ${y}) rotate(${-rotationDeg})`}
      filter={filter}
      onMouseEnter={() => !isMaintenance && onHover(slot.id)}
      onMouseLeave={() => !isMaintenance && onLeave(slot.id)}
      onClick={(e) => {
        e.stopPropagation();
        // Maintenance: Chặn người dùng sử dụng / chọn ô đỗ này
        if (isMaintenance) return;
        onSelect({ ...slot, id: cleanId });
      }}
    >
      <title>{cleanId}</title>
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
    </g>
  );
});

ParkingSlotItem.displayName = 'ParkingSlotItem';

const NaviGuide: React.FC<{ slot: any; floorIndex: number; pathRef: React.RefObject<SVGPathElement | null> }> = ({ slot, floorIndex, pathRef }) => {
  const route = useMemo(() => buildGuideRoute(floorIndex, slot), [floorIndex, slot]);
  const toD = (pts: Pt[]) => `M ${pts.map((p) => p.join(' ')).join(' L ')}`;
  // The drawn line stops at the slot edge so it never covers the slot label
  const [from, to] = route.slice(-2);
  const k = Math.max(0, 1 - (slot.length || 5) / 2 / (dist(from, to) || 1));
  const visible: Pt[] = [...route.slice(0, -1), [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]];

  return (
    <g pointerEvents="none">
      <path ref={pathRef} d={toD(route)} fill="none" stroke="none" />
      <path d={toD(visible)} fill="none" stroke="#0284c7" strokeWidth="0.45" strokeDasharray="1.2 0.8" strokeLinecap="round" strokeLinejoin="round" opacity="0.85">
        <animate attributeName="stroke-dashoffset" from="2" to="0" dur="0.6s" repeatCount="indefinite" />
      </path>
    </g>
  );
};

const NAVI_SIZE = 72;
const WALK_SPEED = 12;
const FINGER_DX = NAVI_SIZE * 0.49;
const FINGER_DY = NAVI_SIZE * 0.44;
// Heading is measured between points this far behind and ahead of Navi (SVG units), so a corner turns once, not back and forth
const HEADING_SPAN = 1.2;

/** Screen-space step → which way Navi faces: up the screen shows its back, down shows its face. null = standing still. */
export const walkFacing = (dx: number, dy: number): NaviFacing | null => {
  if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) return null;
  if (Math.abs(dy) > Math.abs(dx)) return dy < 0 ? 'back' : 'front';
  return dx < 0 ? 'left' : 'right';
};

const NaviWalker: React.FC<{
  routeKey: string;
  svgRef: React.RefObject<SVGSVGElement | null>;
  pathRef: React.RefObject<SVGPathElement | null>;
}> = ({ routeKey, svgRef, pathRef }) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const [pose, setPose] = useState<{ state: NaviState; facing: NaviFacing }>({ state: 'walk', facing: 'right' });

  useEffect(() => {
    const t0 = performance.now();
    let facing: NaviFacing = 'right';
    let arrived = false;
    let raf = 0;
    let started = false;

    const tick = () => {
      if (!started) {
        started = true;
        setPose({ state: 'walk', facing });
      }
      const path = pathRef.current;
      const svg = svgRef.current;
      const box = boxRef.current;
      const ctm = svg?.getScreenCTM();
      if (path && box?.parentElement && ctm) {
        const len = path.getTotalLength();
        const along = Math.min(len, ((performance.now() - t0) / 1000) * WALK_SPEED);
        const p = path.getPointAtLength(along);
        const screen = new DOMPoint(p.x, p.y).matrixTransform(ctm);
        const host = box.parentElement.getBoundingClientRect();
        box.style.transform = `translate(${screen.x - host.left}px, ${screen.y - host.top}px) translate(-50%, -88%)`;
        box.style.visibility = 'visible';

        if (!arrived) {
          const behind = path.getPointAtLength(Math.max(0, along - HEADING_SPAN));
          const ahead = path.getPointAtLength(Math.min(len, along + HEADING_SPAN));
          const from = new DOMPoint(behind.x, behind.y).matrixTransform(ctm);
          const to = new DOMPoint(ahead.x, ahead.y).matrixTransform(ctm);
          const next = walkFacing(to.x - from.x, to.y - from.y);
          if (next && next !== facing) {
            facing = next;
            setPose((s) => ({ ...s, facing }));
          }
        }
        if (!arrived && along >= len) {
          arrived = true;
          setPose({ state: 'point', facing: 'right' });
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [routeKey, svgRef, pathRef]);

  return (
    <div ref={boxRef} className="absolute left-0 top-0 z-10 pointer-events-none" style={{ visibility: 'hidden' }}>
      <div
        style={{
          transform: pose.state === 'point' ? `translate(${-FINGER_DX}px, ${FINGER_DY}px)` : 'none',
          transition: 'transform 0.4s ease-out',
        }}
      >
        <Suspense fallback={<img src="/mascot/pbot_pointing.png" alt="" style={{ width: NAVI_SIZE * 0.8 }} />}>
          <Navi state={pose.state} facing={pose.facing} size={NAVI_SIZE} fidget={false} />
        </Suspense>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// 3. MAIN COMPONENT: PARKING SVG MAP
// ─────────────────────────────────────────────────────────────────────────────
export const ParkingSVGMap: React.FC<ParkingSVGMapProps> = ({
  lotId,
  floorId,
  selectedSlotId,
  onSlotSelect,
  className = '',
  isStaff = false
}) => {
  // 1. Nguồn dữ liệu slot đồng bộ 100% với mô hình 3D
  const allSlots = useMemo(() => generateBuildingSlots(), []);

  // 2. Lọc danh sách ô đỗ theo tầng hiện tại (Nếu không chọn, mặc định là Tầng G)
  const activeFloorIndex = floorId !== null ? floorId : 0;
  const floorSlots = useMemo(() => {
    return allSlots.filter((s: any) => s.floorIndex === activeFloorIndex);
  }, [allSlots, activeFloorIndex]);

  // 3. Trạng thái thực tế tải từ Database API
  const [liveSlotsMap, setLiveSlotsMap] = useState<Record<string, { status: string; plate?: string | null }>>({});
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

  // 4. Lấy dữ liệu toàn bộ bãi đỗ từ Database API ngay khi mount
  useEffect(() => {
    let isCancelled = false;
    ParkingSpotService.getSlots(null, lotId).then((apiSlots) => {
      if (isCancelled || !apiSlots || apiSlots.length === 0) return;
      const statusMap: Record<string, { status: string; plate?: string | null }> = {};
      apiSlots.forEach((s) => {
        const clean = s.slotCode.includes('-') ? s.slotCode.split('-')[1] : s.slotCode;
        const info = {
          status: STATUS_ENUM_TO_STRING[s.status] || 'available',
          plate: s.currentPlateNumber,
        };
        statusMap[s.slotCode] = info;
        statusMap[clean] = info;
      });
      setLiveSlotsMap((prev) => ({ ...prev, ...statusMap }));
    });
    return () => {
      isCancelled = true;
    };
  }, [lotId]);

  // Làm mới tầng hiện tại khi activeFloorIndex thay đổi
  useEffect(() => {
    let isCancelled = false;
    ParkingSpotService.getSlots(activeFloorIndex, lotId).then((apiSlots) => {
      if (isCancelled || !apiSlots || apiSlots.length === 0) return;
      const statusMap: Record<string, { status: string; plate?: string | null }> = {};
      apiSlots.forEach((s) => {
        const clean = s.slotCode.includes('-') ? s.slotCode.split('-')[1] : s.slotCode;
        const info = {
          status: STATUS_ENUM_TO_STRING[s.status] || 'available',
          plate: s.currentPlateNumber,
        };
        statusMap[s.slotCode] = info;
        statusMap[clean] = info;
      });
      setLiveSlotsMap((prev) => ({ ...prev, ...statusMap }));
    });
    return () => {
      isCancelled = true;
    };
  }, [activeFloorIndex, lotId]);

  // 5. Lắng nghe cập nhật Real-time từ SignalR Hub (cập nhật tức thời không cần đổi tầng)
  useEffect(() => {
    const unsub = SignalRService.onSlotStatusChanged((updatedSlot) => {
      const statusStr = STATUS_ENUM_TO_STRING[updatedSlot.status] || 'available';
      const clean = updatedSlot.slotCode.includes('-') ? updatedSlot.slotCode.split('-')[1] : updatedSlot.slotCode;
      const info = {
        status: statusStr,
        plate: updatedSlot.currentPlateNumber,
      };
      setLiveSlotsMap((prev) => ({
        ...prev,
        [updatedSlot.slotCode]: info,
        [clean]: info,
      }));
    });

    return () => {
      unsub();
    };
  }, []);

  // Xử lý click chọn slot (tham chiếu hàm ổn định cho React.memo)
    const handleSlotClick = useCallback((slot: any) => {
    const cleanId = (slot.id && slot.id.includes('-') ? slot.id.split('-')[1] : slot.id) || `${slot.rowCode}${String(slot.col).padStart(2, '0')}`;
    if (activeSelectedId === slot.id || activeSelectedId === cleanId) {
      handleClearSelection();
      onSlotSelect?.(null);
      bus.emit('slot:clear-selection');
    } else {
      setSuppressedHoverId(null);
      setInternalSelectedId(cleanId);
      const live = liveSlotsMap[cleanId] || liveSlotsMap[slot.id];
      const eff = {
        ...slot,
        id: cleanId,
        status: live ? live.status : slot.status,
        vehicle: live?.plate ? { ...(slot.vehicle || {}), plate: live.plate } : slot.vehicle,
      };
      onSlotSelect?.(eff);
    }
  }, [activeSelectedId, handleClearSelection, liveSlotsMap, onSlotSelect]);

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

  // Trạng thái Zoom & Pan tương tác người dùng
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Reset zoom khi đổi tầng hoặc đổi bãi
  useEffect(() => {
    setZoomLevel(1.0);
    setPanOffset({ x: 0, y: 0 });
  }, [floorId, lotId]);

  const handleZoomIn = () => {
    setZoomLevel((prev) => Math.min(Number((prev + 0.25).toFixed(2)), 2.5));
  };

  const handleZoomOut = () => {
    setZoomLevel((prev) => {
      const next = Math.max(Number((prev - 0.25).toFixed(2)), 1.0);
      if (next <= 1.0) {
        setPanOffset({ x: 0, y: 0 });
      }
      return next;
    });
  };

  const handleResetZoom = () => {
    setZoomLevel(1.0);
    setPanOffset({ x: 0, y: 0 });
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey || zoomLevel > 1.0) {
      e.preventDefault();
      if (e.deltaY < 0) {
        handleZoomIn();
      } else {
        handleZoomOut();
      }
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoomLevel > 1.0) {
      isDraggingRef.current = true;
      dragStartRef.current = { x: e.clientX - panOffset.x, y: e.clientY - panOffset.y };
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDraggingRef.current && zoomLevel > 1.0) {
      setPanOffset({
        x: e.clientX - dragStartRef.current.x,
        y: e.clientY - dragStartRef.current.y,
      });
    }
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  // Kích thước toà nhà từ config
  const buildingWidth = BUILDING_CONFIG.dimensions.width;
  const buildingDepth = BUILDING_CONFIG.dimensions.depth;

  const svgRef = useRef<SVGSVGElement>(null);
  const guidePathRef = useRef<SVGPathElement>(null);
  const userRole = useUserStore((s) => s.role);
  const isEffectiveStaff = isStaff || userRole === 'staff' || (typeof window !== 'undefined' && window.location.pathname.includes('/staff'));
  const guideTarget = floorSlots.find(
    (s: any) => s.id === activeSelectedId && (liveSlotsMap[s.id]?.status ?? s.status) === 'available',
  );
  const shouldShowNavi = !isEffectiveStaff && Boolean(guideTarget);

  return (
    <div
      className={`parking-svg-container relative w-full h-full flex items-center justify-center p-2 bg-[var(--scene-bg)] select-none overflow-hidden ${className}`}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      style={{ cursor: zoomLevel > 1.0 ? (isDraggingRef.current ? 'grabbing' : 'grab') : 'default' }}
      onClick={(e) => {
        if ((e.target as HTMLElement).tagName === 'svg' || (e.target as HTMLElement).classList?.contains('parking-svg-container')) {
          handleClearSelection();
          onSlotSelect?.(null);
          bus.emit('slot:clear-selection');
        }
      }}
    >
      {/* Thanh công cụ Zoom In / Zoom Out / Reset nhỏ gọn trực quan giống bãi B */}
      <div className="absolute bottom-4 right-4 z-20 flex flex-col gap-1.5 p-1 rounded-2xl bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-main)] shadow-lg">
        <button
          type="button"
          onClick={handleZoomIn}
          title="Phóng to bản đồ"
          aria-label="Phóng to bản đồ"
          className="size-8 rounded-xl flex items-center justify-center text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] active:scale-95 transition-all cursor-pointer"
        >
          <ZoomIn size={16} />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          title="Thu nhỏ bản đồ"
          aria-label="Thu nhỏ bản đồ"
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
          disabled={zoomLevel <= 1.0 && panOffset.x === 0 && panOffset.y === 0}
          className="size-8 rounded-xl flex items-center justify-center text-[var(--primary)] hover:bg-[var(--bg-surface-2)] disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-all cursor-pointer text-xs font-bold"
        >
          <RotateCcw size={14} />
        </button>
        <div className="text-[9px] font-bold text-center text-[var(--text-muted)] py-0.5 select-none">
          {Math.round(zoomLevel * 100)}%
        </div>
      </div>

      <div
        className="w-full h-full flex items-center justify-center transition-transform duration-75"
        style={{
          transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel})`,
          transformOrigin: 'center center',
        }}
      >
        <svg
        ref={svgRef}
        viewBox="-50 -28 100 58"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full max-h-[88vh]"
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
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
          onClearSelection={handleClearSelection}
        />

        {/* ── 2. CÁC Ô ĐỖ XE (MEMOIZED - CHỈ RE-RENDER ĐÚNG Ô THAY ĐỔI) ───── */}
        {floorSlots.map((slot: any) => (
          <ParkingSlotItem
            key={slot.id}
            slot={slot}
            liveData={liveSlotsMap[slot.id]}
            isSelected={activeSelectedId === slot.id}
            isHovered={hoveredSlotId === slot.id && suppressedHoverId !== slot.id}
            onSelect={handleSlotClick}
            onHover={handleHover}
            onLeave={handleLeave}
          />
        ))}

        {shouldShowNavi && guideTarget && <NaviGuide slot={guideTarget} floorIndex={activeFloorIndex} pathRef={guidePathRef} />}
      </svg>
      </div>

      {shouldShowNavi && guideTarget && <NaviWalker routeKey={`${activeFloorIndex}:${guideTarget.id}`} svgRef={svgRef} pathRef={guidePathRef} />}
    </div>
  );
};

export default ParkingSVGMap;
