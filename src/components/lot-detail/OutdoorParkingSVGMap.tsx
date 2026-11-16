import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
// @ts-ignore - outdoor layout is shared with the Three.js digital twin.
import { generateOutdoorSlots, OUTDOOR_LOT_CONFIG } from '@/three-engine/outdoor/data/outdoorLotConfig.js';
import { ParkingSpotService, normalizeSlotStatus } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { isSlotEventForLot } from '@/services/realtime/slotEventLot';
import { LayoutGridSpot } from '@/domain/entities';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { getSlotVisuals } from '@/utils/slotVisuals';
import { resolveEffectiveSlotData } from '@/utils/slotTimeOverride';
import { useUserStore } from '@/stores/useUserStore';
import { buildOutdoorRoute } from './naviRoute';
import { NaviGuide, NaviWalker } from './NaviWalker';
import { slotStatusLabel } from './slotStatusLabel';

interface OutdoorParkingSVGMapProps {
  lotId?: string;
  floorId?: number | null;
  selectedSlotId?: string | null;
  onSlotSelect?: (slot: any) => void;
  className?: string;
  spots?: LayoutGridSpot[];
  batchSelectedSpotIds?: string[];
  isEditable?: boolean;
  isStaff?: boolean;
  slotStatusOverrides?: Record<string, string> | null;
}

type LiveSlot = { status: string; plate?: string | null };


// ─────────────────────────────────────────────────────────────────────────────
// 1. TẦNG TĨNH NGOÀI TRỜI (SÀN, VẠCH SƠN, CỔNG, NVS, ZONE LABELS)
// Tối ưu React.memo để không bao giờ re-render khi hover hoặc chọn ô
// ─────────────────────────────────────────────────────────────────────────────
interface OutdoorFloorStaticOverlayProps {
  onClearSelection: () => void;
}

const OutdoorFloorStaticOverlay = React.memo<OutdoorFloorStaticOverlayProps>(({
  onClearSelection,
}) => {
  return (
    <>
      {/* ── Mặt phẳng sân bãi ngoài trời (click vào khoảng trống để hủy chọn ô) ── */}
      <rect
        data-lot-surface="true"
        x="-48"
        y="-40.5"
        width="96"
        height="78"
        fill="var(--bg-surface)"
        stroke="var(--border-main)"
        strokeWidth="0.4"
        rx="0.8"
        className="cursor-default"
        onClick={onClearSelection}
      />

      {/* Lề đường đón trả khách & khu vực phân luồng cổng Nam */}
      <rect
        x="-48"
        y="37.5"
        width="96"
        height="8.5"
        fill="var(--bg-surface-2)"
        stroke="var(--border-main)"
        strokeWidth="0.3"
      />

      {/* ── Khối tiện ích WC ở hai cánh viền ── */}
      {/* WC Phía Tây (giữa Zone K và Khu Sạc EV) - Căn giữa cột viền Tây (x = -43.85), kích thước gọn gàng */}
      <g transform="translate(-43.85, 0)">
        <rect
          x="-2.375"
          y="-1.8"
          width="4.75"
          height="3.6"
          rx="0.6"
          fill="var(--bg-surface-2)"
          stroke="var(--border-main)"
          strokeWidth="0.35"
        />
        <text
          x="0"
          y="0.45"
          textAnchor="middle"
          fill="var(--text-muted)"
          fontSize="1.3"
          fontWeight="800"
          letterSpacing="0.08em"
        >
          WC
        </text>
      </g>

      {/* WC Phía Đông (giữa Zone F và Zone E) - Căn giữa cột viền Đông (x = 43.85), kích thước gọn gàng */}
      <g transform="translate(43.85, 0)">
        <rect
          x="-2.375"
          y="-1.8"
          width="4.75"
          height="3.6"
          rx="0.6"
          fill="var(--bg-surface-2)"
          stroke="var(--border-main)"
          strokeWidth="0.35"
        />
        <text
          x="0"
          y="0.45"
          textAnchor="middle"
          fill="var(--text-muted)"
          fontSize="1.3"
          fontWeight="800"
          letterSpacing="0.08em"
        >
          WC
        </text>
      </g>

      {/* ── Vùng màu xanh biểu thị Khu Sạc Xe Điện (EV01..EV10) căn chỉnh chuẩn xác theo slot ── */}
      <rect
        x="-46.65"
        y="3.12"
        width="5.6"
        height="27.56"
        rx="0.8"
        fill="#0284c7"
        fillOpacity="0.14"
        stroke="#0284c7"
        strokeWidth="0.3"
      />

      {/* ── Cụm cổng kiểm soát Check-in và Check-out ── */}
      {/* Đảo phân cách giữa 2 làn cổng */}
      <rect
        x="-0.8"
        y="31.8"
        width="1.6"
        height="11.0"
        rx="0.8"
        fill="var(--bg-surface-2)"
        stroke="var(--border-main)"
        strokeWidth="0.35"
      />

      {/* Bốt kiểm soát CHECK-IN (khung mở rộng, chữ to rõ) */}
      <rect
        x="-11.2"
        y="31.8"
        width="9.4"
        height="4.2"
        rx="0.8"
        fill="var(--bg-surface)"
        stroke="var(--border-main)"
        strokeWidth="0.35"
      />
      <text
        x="-6.5"
        y="34.4"
        textAnchor="middle"
        fontSize="1.3"
        fontWeight="700"
        fill="var(--text-main)"
        letterSpacing="0.05em"
      >
        CỔNG VÀO
      </text>

      {/* Mũi tên và chữ Lối vào (Mũi tên gọn gàng thanh thoát, chữ to rõ) */}
      <g className="gate-entry-arrow">
        <line
          x1="-6.5"
          y1="41.8"
          x2="-6.5"
          y2="38.3"
          stroke="#10b981"
          strokeWidth="0.38"
          strokeLinecap="round"
        />
        <polygon
          points="-6.5,37.2 -7.3,38.5 -5.7,38.5"
          fill="#10b981"
        />
      </g>
      <text
        x="-6.5"
        y="44.8"
        textAnchor="middle"
        fontSize="1.65"
        fontWeight="700"
        fill="#10b981"
      >
        LỐI VÀO
      </text>

      {/* Bốt kiểm soát CHECK-OUT (khung mở rộng, chữ to rõ) */}
      <rect
        x="1.8"
        y="31.8"
        width="9.4"
        height="4.2"
        rx="0.8"
        fill="var(--bg-surface)"
        stroke="var(--border-main)"
        strokeWidth="0.35"
      />
      <text
        x="6.5"
        y="34.4"
        textAnchor="middle"
        fontSize="1.3"
        fontWeight="700"
        fill="var(--text-main)"
        letterSpacing="0.05em"
      >
        CỔNG RA
      </text>

      {/* Mũi tên và chữ Lối ra (Mũi tên gọn gàng thanh thoát, chữ to rõ) */}
      <g className="gate-exit-arrow">
        <line
          x1="6.5"
          y1="37.2"
          x2="6.5"
          y2="40.7"
          stroke="#ef4444"
          strokeWidth="0.38"
          strokeLinecap="round"
        />
        <polygon
          points="6.5,41.8 5.7,40.5 7.3,40.5"
          fill="#ef4444"
        />
      </g>
      <text
        x="6.5"
        y="44.8"
        textAnchor="middle"
        fontSize="1.65"
        fontWeight="700"
        fill="#ef4444"
      >
        LỐI RA
      </text>
    </>
  );
});


OutdoorFloorStaticOverlay.displayName = 'OutdoorFloorStaticOverlay';

// ─────────────────────────────────────────────────────────────────────────────
// 2. COMPONENT Ô ĐỖ XE TỪNG PHẦN TỬ (REACT.MEMO)
// Tối ưu hóa cực đại: khi hover/click, chỉ 1-2 ô đỗ re-render, đạt 60 FPS mượt mà
// ─────────────────────────────────────────────────────────────────────────────
interface OutdoorSlotItemProps {
  slot: any;
  liveData?: { status: string; plate?: string | null };
  adminSpot?: LayoutGridSpot;
  isSelected: boolean;
  isBatchSelected?: boolean;
  isHovered: boolean;
  onSelect: (slot: any) => void;
  onHover: (id: string) => void;
  onLeave: (id: string) => void;
}

const OutdoorSlotItem = React.memo<OutdoorSlotItemProps>(({
  slot,
  liveData,
  adminSpot,
  isSelected,
  isBatchSelected = false,
  isHovered,
  onSelect,
  onHover,
  onLeave,
}) => {
  const isNorthRow = slot.zoneCode === 'L';
  const width = isNorthRow ? 2.35 : 4.75;
  const height = isNorthRow ? 4.75 : 2.35;
  const x = slot.position.x;
  const y = slot.position.z;

  const currentStatus = liveData ? liveData.status : slot.status;

  const {
    fillColor,
    fillOpacity,
    strokeColor,
    strokeWidth,
    strokeDasharray,
    textColor,
    filter,
    isPending,
  } = getSlotVisuals(adminSpot || slot, {
    isSelected,
    isHovered,
    isBatchSelected,
    isAdmin: Boolean(adminSpot),
    liveData,
  });

  return (
    <g
      id={slot.id}
      data-parking-slot="true"
      data-slot-id={slot.id}
      role="button"
      aria-pressed={isSelected}
      tabIndex={0}
      aria-label={`Ô ${slot.id}, ${slotStatusLabel(adminSpot?.status || currentStatus)}, ${slot.zoneName}`}
      className="cursor-pointer select-none outline-none focus-visible:[&>rect]:stroke-sky-500 focus-visible:[&>rect]:[stroke-width:3px] focus-visible:[&>rect]:[vector-effect:non-scaling-stroke]"
      filter={filter}
      onMouseEnter={() => onHover(slot.id)}
      onMouseLeave={() => onLeave(slot.id)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(adminSpot || slot);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(adminSpot || slot);
        }
      }}
    >
      <title>{`${slot.id} · ${slot.zoneName} · ${adminSpot?.status || currentStatus}${adminSpot?.plateNumber ? ` · ${adminSpot.plateNumber}` : liveData?.plate ? ` · ${liveData.plate}` : ''}`}</title>
      <rect
        x={x - width / 2}
        y={y - height / 2}
        width={width}
        height={height}
        rx="0.35"
        fill={fillColor}
        fillOpacity={fillOpacity}
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        strokeDasharray={strokeDasharray}
      />

      {/* Chỉ báo Khóa an toàn Safety Switch */}
      {isPending && (
        <g>
          <circle
            cx={x + width / 2 - 0.45}
            cy={y - height / 2 + 0.45}
            r="0.25"
            fill="#f59e0b"
            stroke="#ffffff"
            strokeWidth="0.06"
          />
          <line
            x1={x + width / 2 - 0.45}
            y1={y - height / 2 + 0.35}
            x2={x + width / 2 - 0.45}
            y2={y - height / 2 + 0.46}
            stroke="#ffffff"
            strokeWidth="0.06"
            strokeLinecap="round"
          />
          <circle
            cx={x + width / 2 - 0.45}
            cy={y - height / 2 + 0.54}
            r="0.03"
            fill="#ffffff"
          />
        </g>
      )}

      {isNorthRow ? (
        /* Dãy Bắc Zone L: ô dựng đứng dọc nên nhãn hiển thị 2 dòng (chữ L ở trên, số ở dưới) */
        <text
          x={x}
          y={y - 0.2}
          textAnchor="middle"
          fontSize={1.15}
          fontWeight="800"
          fill={textColor}
          pointerEvents="none"
        >
          <tspan x={x} dy="0">{slot.zoneCode}</tspan>
          <tspan x={x} dy="1.15em">{String(slot.col).padStart(2, '0')}</tspan>
        </text>
      ) : (
        /* Các Zone còn lại: ô nằm ngang rộng rãi nên slot name để ngang nguyên khối (A-01, B-01, EV-01...) */
        <text
          x={x}
          y={y}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={1.1}
          fontWeight="800"
          fill={textColor}
          pointerEvents="none"
        >
          {slot.id}
        </text>
      )}
    </g>
  );
});

OutdoorSlotItem.displayName = 'OutdoorSlotItem';

// ─────────────────────────────────────────────────────────────────────────────
// 3. MAIN COMPONENT: OUTDOOR PARKING SVG MAP (BÃI NGOÀI TRỜI B) CÓ ZOOM & PAN
// ─────────────────────────────────────────────────────────────────────────────
export const OutdoorParkingSVGMap: React.FC<OutdoorParkingSVGMapProps> = ({
  lotId,
  floorId: _floorId,
  selectedSlotId,
  onSlotSelect,
  className = '',
  spots,
  batchSelectedSpotIds = [],
  isEditable = false,
  isStaff = false,
  slotStatusOverrides = null,
}) => {
  const allSlots = useMemo(() => {
    const rawSlots = generateOutdoorSlots();
    return rawSlots.map((slot: any) => {
      let x = slot.position.x;
      let z = slot.position.z;

      // 1. Thu hẹp khoảng cách trục Z (Dọc)
      if (slot.zoneCode === 'L') {
        z = -35.8; // Cách Zone L ra xa dãy canopies Bắc (tạo làn lưu thông 3.2m rộng rãi)
      } else if (z < 0) {
        // Dãy canopies Bắc & hàng viền Bắc: đẩy xuống gần đại lộ giữa (+6.0)
        z = z + 5.6;
      } else {
        // Dãy canopies Nam & hàng viền Nam: kéo lên gần đại lộ giữa (-6.0)
        z = z - 5.6;
      }

      // 2. Phân bố trục X (Ngang) cân đối tuyệt đối:
      if (slot.zoneCode === 'L') {
        // Zone L giữ nguyên tọa độ X từ generateOutdoorSlots()
      } else if (['K', 'EV'].includes(slot.zoneCode)) {
        x = -43.85;
      } else if (['F', 'E'].includes(slot.zoneCode)) {
        x = 43.85;
      } else if (['J', 'A'].includes(slot.zoneCode)) {
        x = slot.col <= 10 ? -30.79 : -25.19;
      } else if (['I', 'B'].includes(slot.zoneCode)) {
        x = slot.col <= 10 ? -12.13 : -6.53;
      } else if (['H', 'C'].includes(slot.zoneCode)) {
        x = slot.col <= 10 ? 6.53 : 12.13;
      } else if (['G', 'D'].includes(slot.zoneCode)) {
        x = slot.col <= 10 ? 25.19 : 30.79;
      }

      return {
        ...slot,
        position: {
          ...slot.position,
          x,
          z,
        },
      };
    });
  }, []);
  const [liveSlots, setLiveSlots] = useState<Record<string, LiveSlot>>({});
  const [hoveredSlotId, setHoveredSlotId] = useState<string | null>(null);
  const activeSelectedId = selectedSlotId ?? null;

  // Bảng tra cứu spot quản trị (Admin)
  const adminSpotsMap = useMemo(() => {
    if (!spots || spots.length === 0) return null;
    const map = new Map<string, LayoutGridSpot>();
    spots.forEach((s) => {
      map.set(s.id, s);
      if (s.code) {
        map.set(s.code, s);
        map.set(s.code.replace(/[^a-zA-Z0-9]/g, '').toUpperCase(), s);
      }
    });
    return map;
  }, [spots]);

  // Trạng thái Zoom & Pan tương tác người dùng
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Tải cấu hình JSON nếu có sẵn
  useEffect(() => {
    let cancelled = false;
    fetch('/layouts/lot_outdoor.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.slots) return;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Nạp dữ liệu slot ban đầu từ Parking API (chỉ khi không dùng spots từ Admin)
  useEffect(() => {
    if (spots && spots.length > 0) return;
    let cancelled = false;
    ParkingSpotService.getSlots(null, lotId)
      .then((slotsList) => {
        if (cancelled || !slotsList?.length) return;
        const next: Record<string, LiveSlot> = {};
        slotsList.forEach((slot) => {
          next[slot.slotCode] = {
            status: normalizeSlotStatus(slot.status),
            plate: slot.currentPlateNumber,
          };
        });
        setLiveSlots((current) => ({ ...current, ...next }));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [lotId, spots]);

  // Cập nhật trạng thái ô và biển số xe thời gian thực qua SignalR
  useEffect(() => {
    const unsub = SignalRService.onSlotStatusChanged((slot) => {
      if (!isSlotEventForLot(slot, lotId)) return;
      setLiveSlots((current) => ({
        ...current,
        [slot.slotCode]: {
          status: normalizeSlotStatus(slot.status),
          plate: slot.currentPlateNumber,
        },
      }));
    });
    return () => {
      unsub();
    };
  }, [lotId]);

  const handleSlotClick = useCallback((slot: any) => {
    if (dragDistanceRef.current > 8) return;
    const slotCode = slot.id || slot.code;
    if (activeSelectedId === slotCode || (activeSelectedId && slot.code && activeSelectedId === slot.code)) {
      onSlotSelect?.(null);
      return;
    }
    if (spots && spots.length > 0) {
      onSlotSelect?.(slot);
      return;
    }
    const live = resolveEffectiveSlotData(liveSlots[slot.id], slotStatusOverrides, slot.id, 0);
    const effStatus = live?.status || slot.status || 'available';
    onSlotSelect?.({
      ...slot,
      status: effStatus,
      vehicle: live?.plate
        ? { ...(slot.vehicle || {}), plate: live.plate }
        : effStatus === 'available'
          ? null
          : slot.vehicle,
    });
  }, [activeSelectedId, liveSlots, slotStatusOverrides, onSlotSelect, spots]);

  const handleClearSelection = useCallback(() => {
    onSlotSelect?.(null);
  }, [onSlotSelect]);

  const handleHover = useCallback((id: string) => {
    setHoveredSlotId(id);
  }, []);

  const handleLeave = useCallback((id: string) => {
    setHoveredSlotId((current) => (current === id ? null : current));
  }, []);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragDistanceRef = useRef(0);

  // Xử lý Zoom & Pan
  const handleZoomIn = () => {
    setZoomLevel((prev) => Math.min(3.0, +(prev + 0.25).toFixed(2)));
  };

  const handleZoomOut = () => {
    setZoomLevel((prev) => {
      const next = Math.max(1.0, +(prev - 0.25).toFixed(2));
      if (next <= 1.0) setPanOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const handleResetZoom = () => {
    setZoomLevel(1.0);
    setPanOffset({ x: 0, y: 0 });
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (e.deltaY < 0) {
      handleZoomIn();
    } else {
      handleZoomOut();
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoomLevel <= 1.0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    isDraggingRef.current = true;
    dragDistanceRef.current = 0;
    dragStartRef.current = { x: e.clientX - panOffset.x, y: e.clientY - panOffset.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDraggingRef.current && zoomLevel > 1.0) {
      dragDistanceRef.current += Math.abs(e.movementX) + Math.abs(e.movementY);
      setPanOffset({
        x: e.clientX - dragStartRef.current.x,
        y: e.clientY - dragStartRef.current.y,
      });
    }
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (zoomLevel <= 1.0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.touches.length === 1) {
      dragDistanceRef.current = 0;
      touchStartRef.current = {
        x: e.touches[0].clientX - panOffset.x,
        y: e.touches[0].clientY - panOffset.y,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartRef.current && e.touches.length === 1 && zoomLevel > 1.0) {
      const newX = e.touches[0].clientX - touchStartRef.current.x;
      const newY = e.touches[0].clientY - touchStartRef.current.y;
      dragDistanceRef.current += Math.abs(newX - panOffset.x) + Math.abs(newY - panOffset.y);
      setPanOffset({ x: newX, y: newY });
    }
  };

  const handleTouchEnd = () => {
    touchStartRef.current = null;
  };


  // Navi walks from the entry gate to the selected free slot, as on the lot A map; not in the admin layout editor or for staff
  const userRole = useUserStore((s) => s.role);
  const isEffectiveStaff = isStaff || userRole === 'staff' || (typeof window !== 'undefined' && window.location.pathname.includes('/staff'));
  const svgRef = useRef<SVGSVGElement>(null);
  const guidePathRef = useRef<SVGPathElement>(null);
  const guideTarget = isEditable
    ? undefined
    : allSlots.find((s: any) => {
        const eff = resolveEffectiveSlotData(liveSlots[s.id], slotStatusOverrides, s.id, 0);
        return s.id === activeSelectedId && (eff?.status ?? s.status) === 'available';
      });
  const shouldShowNavi = !isEffectiveStaff && !isEditable && Boolean(guideTarget);
  const guideRoute = useMemo(() => (shouldShowNavi && guideTarget ? buildOutdoorRoute(guideTarget) : null), [shouldShowNavi, guideTarget]);

  return (
    <div
      id="arch-map-wrapper"
      className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[var(--scene-bg)] p-2 select-none touch-none ${className}`}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      style={{ cursor: zoomLevel > 1.0 ? (isDraggingRef.current ? 'grabbing' : 'grab') : 'default' }}
    >
      {/* Thanh công cụ Zoom In / Zoom Out / Reset nhỏ gọn trực quan (đặt ở góc dưới phải để không che nút Ngoài Trời) */}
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
        className="w-full h-full flex items-center justify-center transition-transform duration-75"
        style={{
          transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel})`,
          transformOrigin: 'center center',
        }}
      >
        <svg
          ref={svgRef}
          viewBox="-49 -41.5 98 88.5"
          xmlns="http://www.w3.org/2000/svg"
          className="h-full w-full max-h-[92vh]"
          preserveAspectRatio="xMidYMid meet"
          role="group"
          aria-label="Sơ đồ 2D bãi đỗ xe ngoài trời B"
        >
          <defs>
            <filter id="select-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="0" stdDeviation="0.4" floodColor="#facc15" floodOpacity="0.8" />
            </filter>
            <marker id="outdoor-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse">
              <path d="M 1 2 L 8 5 L 1 8 z" fill="var(--text-muted)" />
            </marker>
            <marker id="outdoor-entry-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.6" markerHeight="3.6" orient="auto-start-reverse">
              <path d="M 1 2 L 8 5 L 1 8 z" fill="#10b981" />
            </marker>
            <marker id="outdoor-exit-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.6" markerHeight="3.6" orient="auto-start-reverse">
              <path d="M 1 2 L 8 5 L 1 8 z" fill="#ef4444" />
            </marker>
          </defs>

          {/* 1. Tầng tĩnh nền bãi, WC, trạm sạc EV, cổng kiểm soát */}
          <OutdoorFloorStaticOverlay
            onClearSelection={handleClearSelection}
          />

          {/* 2. Danh sách 232 ô đỗ xe tương tác cao (memoized 60 FPS) */}
          {allSlots.map((slot: any) => {
            const normId = slot.id.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
            const adminSpot = adminSpotsMap?.get(slot.id) || adminSpotsMap?.get(normId) || undefined;
            const isSelected = activeSelectedId === slot.id || (adminSpot ? activeSelectedId === adminSpot.id || activeSelectedId === adminSpot.code : false);
            const isBatchSelected = Boolean(
              batchSelectedSpotIds?.includes(slot.id) ||
              batchSelectedSpotIds?.includes(normId) ||
              (adminSpot && batchSelectedSpotIds?.includes(adminSpot.id))
            );

            return (
              <OutdoorSlotItem
                key={slot.id}
                slot={slot}
                liveData={resolveEffectiveSlotData(liveSlots[slot.id], slotStatusOverrides, slot.id, 0)}
                adminSpot={adminSpot}
                isSelected={isSelected}
                isBatchSelected={isBatchSelected}
                isHovered={hoveredSlotId === slot.id}
                onSelect={handleSlotClick}
                onHover={handleHover}
                onLeave={handleLeave}
              />
            );
          })}

          {/* Navi enters every lot B slot along its 4.75 long side; the line stops at the slot edge */}
          {shouldShowNavi && guideRoute && <NaviGuide route={guideRoute} slotLength={4.75} pathRef={guidePathRef} slotLabel={guideTarget?.id} />}
        </svg>
      </div>

      {/* Outside the zoom/pan wrapper so Navi keeps its size; the guide path inside the svg follows the zoom */}
      {shouldShowNavi && guideTarget && <NaviWalker routeKey={guideTarget.id} svgRef={svgRef} pathRef={guidePathRef} />}
    </div>
  );
};

export default OutdoorParkingSVGMap;
