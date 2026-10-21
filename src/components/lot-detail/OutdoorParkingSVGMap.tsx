import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
// @ts-ignore - outdoor layout is shared with the Three.js digital twin.
import { generateOutdoorSlots, OUTDOOR_LOT_CONFIG } from '@/three-engine/outdoor/data/outdoorLotConfig.js';
import { ParkingSpotService, STATUS_ENUM_TO_STRING } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

interface OutdoorParkingSVGMapProps {
  lotId: string;
  floorId: number | null;
  selectedSlotId?: string | null;
  onSlotSelect?: (slot: any) => void;
  className?: string;
}

type LiveSlot = { status: string; plate?: string | null };

const STATUS_COLOR_MAP: Record<string, string> = {
  available: 'var(--status-avail)',
  occupied: 'var(--status-occ)',
  reserved: 'var(--status-res)',
  maintenance: 'var(--status-maint)',
};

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

      {/* ── Vùng màu xanh biểu thị Khu Sạc Xe Điện ── */}
      <rect
        x="-46.6"
        y="3.2"
        width="5.5"
        height="27.4"
        rx="0.8"
        fill="#0284c7"
        fillOpacity="0.14"
        stroke="#0284c7"
        strokeWidth="0.3"
      />

      {/* ── Nhãn Xe Điện (font giống chữ LỐI VÀO bãi Nguyễn Huệ, màu xanh dương) ── */}
      <text
        x="-43.85"
        y="33.0"
        textAnchor="middle"
        fontSize="1.5"
        fontWeight="700"
        fill="#0284c7"
        letterSpacing="0.04em"
      >
        XE ĐIỆN
      </text>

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
  isSelected: boolean;
  isHovered: boolean;
  onSelect: (slot: any) => void;
  onHover: (id: string) => void;
  onLeave: (id: string) => void;
}

const OutdoorSlotItem = React.memo<OutdoorSlotItemProps>(({
  slot,
  liveData,
  isSelected,
  isHovered,
  onSelect,
  onHover,
  onLeave,
}) => {
  const currentStatus = liveData ? liveData.status : slot.status;
  const isMaintenance = currentStatus === 'maintenance';
  const isNorthRow = slot.zoneCode === 'L';

  const statusColor = STATUS_COLOR_MAP[currentStatus] || STATUS_COLOR_MAP.available;
  const fillColor = isMaintenance ? STATUS_COLOR_MAP.maintenance : statusColor;

  let fillOpacity = isMaintenance ? 1.0 : 0.45;
  if (!isMaintenance && isHovered) fillOpacity = 0.65;
  if (!isMaintenance && isSelected) fillOpacity = 0.85;

  let strokeColor = 'none';
  let strokeWidth = 0;
  if (isSelected) {
    strokeColor = '#facc15';
    strokeWidth = 0.35;
  } else if (isHovered && !isMaintenance) {
    strokeColor = 'rgba(255, 255, 255, 0.75)';
    strokeWidth = 0.2;
  }

  // Tỷ lệ ô: Dãy Bắc L (rộng 2.35m x dài 4.75m), các Dãy ngang khác (rộng 4.75m x dài 2.35m)
  const width = isNorthRow ? 2.35 : 4.75;
  const height = isNorthRow ? 4.75 : 2.35;
  const x = slot.position.x;
  const y = slot.position.z;

  const textColor = isMaintenance ? '#ffffff' : 'var(--text-main)';

  return (
    <g
      id={slot.id}
      data-parking-slot="true"
      data-slot-id={slot.id}
      role="button"
      tabIndex={0}
      aria-label={`${slot.id}, ${currentStatus}, ${slot.zoneName}`}
      className="cursor-pointer outline-none select-none"
      onMouseEnter={() => onHover(slot.id)}
      onMouseLeave={() => onLeave(slot.id)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(slot);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(slot);
        }
      }}
    >
      <title>{`${slot.id} · ${slot.zoneName} · ${currentStatus}${liveData?.plate ? ` · ${liveData.plate}` : ''}`}</title>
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
      />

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
      // - Cạnh phải của Zone K / EV (mép trong) nằm bằng đúng cạnh ngoài (mép trái) của Zone L (-41.475m) -> tâm x = -43.85m
      // - Cạnh trái của Zone F / E (mép trong) nằm bằng đúng cạnh ngoài (mép phải) của Zone L (+41.475m) -> tâm x = +43.85m
      // - Tất cả 5 làn xe / khoảng cách giữa các Zone (Aisle 1, 2, Boulevard, 4, 5) đều nhau tuyệt đối: 8.31m
      if (slot.zoneCode === 'L') {
        // Zone L giữ nguyên tọa độ X từ generateOutdoorSlots() (từ -40.3 đến +40.3, mép ngoài ±41.475m)
      } else if (['K', 'EV'].includes(slot.zoneCode)) {
        // Hàng viền Tây: tâm x = -43.85 (mép phải = -41.475m, khớp đúng mép ngoài bên trái của Zone L)
        x = -43.85;
      } else if (['F', 'E'].includes(slot.zoneCode)) {
        // Hàng viền Đông: tâm x = 43.85 (mép trái = +41.475m, khớp đúng mép ngoài bên phải của Zone L)
        x = 43.85;
      } else if (['J', 'A'].includes(slot.zoneCode)) {
        // Canopy J (Bắc) / Canopy A (Nam)
        x = slot.col <= 10 ? -30.79 : -25.19;
      } else if (['I', 'B'].includes(slot.zoneCode)) {
        // Canopy I (Bắc) / Canopy B (Nam)
        x = slot.col <= 10 ? -12.13 : -6.53;
      } else if (['H', 'C'].includes(slot.zoneCode)) {
        // Canopy H (Bắc) / Canopy C (Nam)
        x = slot.col <= 10 ? 6.53 : 12.13;
      } else if (['G', 'D'].includes(slot.zoneCode)) {
        // Canopy G (Bắc) / Canopy D (Nam)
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

  // Trạng thái Zoom & Pan tương tác người dùng
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Nạp dữ liệu slot ban đầu từ Parking API
  useEffect(() => {
    let cancelled = false;
    ParkingSpotService.getSlots(null, lotId)
      .then((slots) => {
        if (cancelled || !slots?.length) return;
        const next: Record<string, LiveSlot> = {};
        slots.forEach((slot) => {
          next[slot.slotCode] = {
            status: STATUS_ENUM_TO_STRING[slot.status] || 'available',
            plate: slot.currentPlateNumber,
          };
        });
        setLiveSlots((current) => ({ ...current, ...next }));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [lotId]);

  // Cập nhật trạng thái ô và biển số xe thời gian thực qua SignalR
  useEffect(() => {
    const unsub = SignalRService.onSlotStatusChanged((slot) => {
      setLiveSlots((current) => ({
        ...current,
        [slot.slotCode]: {
          status: STATUS_ENUM_TO_STRING[slot.status] || 'available',
          plate: slot.currentPlateNumber,
        },
      }));
    });
    return () => {
      unsub();
    };
  }, []);

  const handleSlotClick = useCallback((slot: any) => {
    if (activeSelectedId === slot.id) {
      onSlotSelect?.(null);
      return;
    }
    const live = liveSlots[slot.id];
    onSlotSelect?.({
      ...slot,
      status: live?.status || slot.status,
      vehicle: live?.plate ? { ...(slot.vehicle || {}), plate: live.plate } : slot.vehicle,
    });
  }, [activeSelectedId, liveSlots, onSlotSelect]);

  const handleClearSelection = useCallback(() => {
    onSlotSelect?.(null);
  }, [onSlotSelect]);

  const handleHover = useCallback((id: string) => {
    setHoveredSlotId(id);
  }, []);

  const handleLeave = useCallback((id: string) => {
    setHoveredSlotId((current) => (current === id ? null : current));
  }, []);

  // Xử lý Zoom & Pan
  const handleZoomIn = () => {
    setZoomLevel((prev) => Math.min(2.5, +(prev + 0.25).toFixed(2)));
  };

  const handleZoomOut = () => {
    setZoomLevel((prev) => {
      const next = Math.max(1.0, +(prev - 0.25).toFixed(2));
      if (next === 1.0) setPanOffset({ x: 0, y: 0 });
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

  const dimensions = OUTDOOR_LOT_CONFIG.dimensions;

  return (
    <div
      className={`relative flex h-full w-full items-center justify-center overflow-hidden bg-[var(--scene-bg)] p-2 select-none ${className}`}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      style={{ cursor: zoomLevel > 1.0 ? (isDraggingRef.current ? 'grabbing' : 'grab') : 'default' }}
    >
      {/* Thanh công cụ Zoom In / Zoom Out / Reset nhỏ gọn trực quan (đặt ở góc dưới phải để không che nút Ngoài Trời) */}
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
        <div className="text-[9px] font-bold text-center text-[var(--text-muted)] py-0.5">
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
          viewBox="-49 -41.5 98 88.5"
          xmlns="http://www.w3.org/2000/svg"
          className="h-full w-full max-h-[92vh]"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Sơ đồ 2D bãi đỗ xe ngoài trời B"
        >
          <defs>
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
          {allSlots.map((slot: any) => (
            <OutdoorSlotItem
              key={slot.id}
              slot={slot}
              liveData={liveSlots[slot.id]}
              isSelected={activeSelectedId === slot.id}
              isHovered={hoveredSlotId === slot.id}
              onSelect={handleSlotClick}
              onHover={handleHover}
              onLeave={handleLeave}
            />
          ))}
        </svg>
      </div>
    </div>
  );
};

export default OutdoorParkingSVGMap;
