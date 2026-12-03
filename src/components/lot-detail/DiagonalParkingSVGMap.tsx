import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { DIAGONAL_2D_SLOTS, Diagonal2DSlot, RowCfg, ROWS, SLANT, GROUPS, PER_GROUP, STANDARD_PITCH, X_SLOT_OFFSET } from './diagonal2dSlots';
import { ParkingSpotService, normalizeSlotStatus } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { isSlotEventForLot } from '@/services/realtime/slotEventLot';
import { LayoutGridSpot } from '@/domain/entities';
import { ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { formatSlotHoverTitle, getSlotVisuals } from '@/utils/slotVisuals';
import { resolveEffectiveSlotData } from '@/utils/slotTimeOverride';
import { useUserStore } from '@/stores/useUserStore';
import { buildAdminSpotsLookup, resolveAdminSpot, matchesAdminSelection } from '@/utils/lotLayoutKind';
import { useMapPanZoom } from '@/hooks/useMapPanZoom';
import { buildDiagonalRoute } from './naviRoute';
import { NaviGuide, NaviWalker } from './NaviWalker';
import { slotStatusLabel } from './slotStatusLabel';
import {
  PENALTY_SLOT_BOOKING_TOOLTIP,
  OWN_PENALTY_SLOT_TOOLTIP,
  isSlotInList,
  computePenaltyZoneLabels,
  PenaltyZoneLabelsOverlay,
} from './penaltyMapUtils';

interface DiagonalParkingSVGMapProps {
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
  ownParkedSlotCodes?: string[];
}

type LiveSlot = { status: string; plate?: string | null; isPenaltySlot?: boolean; isPenaltyZone?: boolean };

interface DiagonalFloorStaticOverlayProps {
  onClearSelection: () => void;
}

// ── Bảng màu kiến trúc phẳng (Cỏ màu xám theo yêu cầu) ──
const C = {
  boxFill: 'var(--bg-surface)',
  boxStroke: 'var(--border-main)',
  text: 'var(--text-main)',
  canopyFill: 'var(--bg-surface-2)',
  canopyStroke: 'var(--border-strong)',
  canopyText: 'var(--text-muted)',
  grass: 'var(--bg-surface-2)',
  grassStroke: 'var(--border-strong)',
  plaza: 'var(--bg-page)',
  entry: '#10b981',
  exit: '#ef4444',
  yellow: '#fbbf24',
};

// Tính toàn bộ đảo cỏ của 1 dãy: tam giác trái + 2 hình bình hành + đảo phải
// Dùng STANDARD_PITCH để tất cả các dãy thẳng hàng tuyệt đối theo phương thẳng đứng.
const buildIslands = (r: RowCfg): string[] => {
  const isSingle = r.id === 'D' || r.id === 'EV';
  const isEV = r.id === 'EV';
  const dx = (r.yb - r.yt) * SLANT;
  const polys: string[] = [];
  const bxStart = r.xL + X_SLOT_OFFSET;
  const bxEnd = bxStart + GROUPS * PER_GROUP * STANDARD_PITCH + (GROUPS - 1) * r.gap;

  if (isEV) {
    // 1. Đảo trái cho hàng EV (vát chéo sang trái)
    polys.push(`${r.xL},${r.yt} ${bxStart},${r.yt} ${bxStart + dx},${r.yb} ${r.xL},${r.yb}`);

    // 2. Hình bình hành giữa các cụm (vát chéo sang trái)
    for (let k = 0; k < GROUPS - 1; k++) {
      const bx = bxStart + (k + 1) * PER_GROUP * STANDARD_PITCH + k * r.gap;
      polys.push(`${bx},${r.yt} ${bx + r.gap},${r.yt} ${bx + r.gap + dx},${r.yb} ${bx + dx},${r.yb}`);
    }

    // 3. Đảo phải cho hàng EV (vát chéo sang trái)
    polys.push(`${bxEnd},${r.yt} ${r.xR},${r.yt} ${r.xR},${r.yb} ${bxEnd + dx},${r.yb}`);
  } else if (isSingle) {
    // Dãy đơn Zone D (vát chéo sang phải)
    // 1. Đảo trái
    polys.push(`${r.xL},${r.yt} ${bxStart + dx},${r.yt} ${bxStart},${r.yb} ${r.xL},${r.yb}`);

    // 2. Hình bình hành giữa các cụm
    for (let k = 0; k < GROUPS - 1; k++) {
      const bx = bxStart + (k + 1) * PER_GROUP * STANDARD_PITCH + k * r.gap;
      polys.push(`${bx},${r.yb} ${bx + r.gap},${r.yb} ${bx + r.gap + dx},${r.yt} ${bx + dx},${r.yt}`);
    }

    // 3. Đảo phải: dãy đơn (D) có bề rộng đảo lấp đầy đến r.xR
    polys.push(`${bxEnd + dx},${r.yt} ${r.xR},${r.yt} ${r.xR},${r.yb} ${bxEnd},${r.yb}`);
  } else {
    // Dãy đôi Zone C, B, A (Bố cục xương cá hình chữ V đối xứng gập tại trục giữa ym)
    const ym = (r.yt + r.yb) / 2;
    const dxHalf = (r.yb - ym) * SLANT;

    // 1. Đảo mũi tàu trái (đối xứng ôm trọn mép ngoài ô đầu)
    polys.push(`${r.xL},${r.yt} ${bxStart},${r.yt} ${bxStart + dxHalf},${ym} ${bxStart},${r.yb} ${r.xL},${r.yb}`);

    // 2. Các đảo cây chevron < giữa các cụm 6 ô
    for (let k = 0; k < GROUPS - 1; k++) {
      const bx = bxStart + (k + 1) * PER_GROUP * STANDARD_PITCH + k * r.gap;
      polys.push(
        `${bx},${r.yt} ${bx + r.gap},${r.yt} ${bx + r.gap + dxHalf},${ym} ` +
        `${bx + r.gap},${r.yb} ${bx},${r.yb} ${bx + dxHalf},${ym}`
      );
    }

    // 3. Đảo phải kết thúc dãy
    polys.push(
      `${bxEnd},${r.yt} ${r.xR},${r.yt} ${r.xR},${r.yb} ${bxEnd},${r.yb} ${bxEnd + dxHalf},${ym}`
    );
  }
  return polys;
};

const ISLAND_POLYS = ROWS.flatMap(buildIslands);

// ── Khối chữ nhật có nhãn ──
const Box: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
  fill?: string;
  stroke?: string;
  textFill?: string;
  fontSize?: number;
  vertical?: boolean;
  strokeWidth?: number;
}> = ({
  x,
  y,
  w,
  h,
  label,
  fill = C.boxFill,
  stroke = C.boxStroke,
  textFill = C.text,
  fontSize = 2.4,
  vertical = false,
  strokeWidth = 0.45,
}) => (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={fill} stroke={stroke} strokeWidth={strokeWidth} rx={1.2} />
      {label && (
        <text
          x={x + w / 2}
          y={y + h / 2}
          fill={textFill}
          fontSize={fontSize}
          fontWeight={700}
          textAnchor="middle"
          dominantBaseline="central"
          transform={vertical ? `rotate(-90 ${x + w / 2} ${y + h / 2})` : undefined}
          style={{ userSelect: 'none' }}
        >
          {label}
        </text>
      )}
    </g>
  );

// Mái che kích cỡ chuẩn đồng nhất toàn bãi (chiều ngang w=8.5, giảm chiều cao xuống h=5.0)
const Canopy: React.FC<{ x: number; y: number; w?: number; h?: number; vertical?: boolean }> = ({
  x,
  y,
  w = 8.5,
  h = 5.0,
  vertical = false,
}) => (
  <Box
    x={x}
    y={y}
    w={w}
    h={h}
    label="MÁI CHE"
    fill={C.canopyFill}
    stroke={C.canopyStroke}
    textFill={C.canopyText}
    fontSize={1.3}
    vertical={vertical}
    strokeWidth={0.4}
  />
);

const DiagonalFloorStaticOverlay = React.memo<DiagonalFloorStaticOverlayProps>(({ onClearSelection }) => {
  return (
    <>
      {/* ── Mặt phẳng sân bãi (giảm chiều cao tổng thể để bản đồ gọn gàng, cân đối) ── */}
      <rect
        data-lot-surface="true"
        x="-56"
        y="-62"
        width="112"
        height="99"
        fill="var(--bg-surface)"
        stroke="var(--border-main)"
        strokeWidth="0.45"
        rx="1.2"
        className="cursor-default"
        onClick={onClearSelection}
      />

      {/* Toàn bộ phần trang trí tĩnh: không chặn click */}
      <g pointerEvents="none">
        {/* ── 1. Khung ranh giới bảo vệ (gọn gàng theo chiều cao mới) ── */}
        <rect
          x="-55.2"
          y="-61.2"
          width="110.4"
          height="97.4"
          fill="none"
          stroke="var(--border-main)"
          strokeWidth="0.35"
          rx="1.2"
        />

        {/* ── 2. Góc Tây Bắc: 2 khối WC (dài chiều ngang ra: w=7.5) ── */}
        <Box x={-52.5} y={-59.5} w={7.5} h={4.0} label="WC" fontSize={1.6} />
        <Box x={-52.5} y={-54.5} w={7.5} h={4.0} label="WC" fontSize={1.6} />

        {/* ── 3. Góc Đông Bắc: GARAGE ── */}
        <Box x={7.4} y={-59.5} w={42} h={8.0} label="GARAGE" fontSize={2.6} />

        {/* ── 4. MÁI CHE hai bên sườn (giảm ngang xuống w=5.2, tăng height lên h=9.0) ── */}
        <Canopy x={-53.8} y={-31.0} w={5.2} h={9.0} vertical />
        <Canopy x={-53.8} y={-11.0} w={5.2} h={9.0} vertical />
        <Canopy x={48.6} y={-31.0} w={5.2} h={9.0} vertical />
        <Canopy x={48.6} y={-11.0} w={5.2} h={9.0} vertical />

        {/* ── 5. Đảo cỏ trong bãi: màu xám kiến trúc, không chú thích ── */}
        {ISLAND_POLYS.map((pts, i) => (
          <polygon
            key={i}
            points={pts}
            fill={C.grass}
            stroke={C.grassStroke}
            strokeWidth={0.3}
            strokeLinejoin="round"
          />
        ))}

        {/* ── 6. Khu vực xe điện (đóng khung viền xanh cân đối chuẩn xác 4 phía: trên/dưới/trái/phải đều 0.65m) ── */}
        <rect
          x={-42.65}
          y={13.85}
          width={85.3}
          height={6.8}
          rx={0.8}
          fill="#0284c7"
          fillOpacity={0.12}
          stroke="#0284c7"
          strokeWidth={0.35}
        />

        {/* ── 7. LỐI ĐI BỘ phía Nam (cách EV zone một tí, bỏ chấm, mái che giảm chiều cao) ── */}
        <rect
          x={-41.5}
          y={22.0}
          width={83.0}
          height={9.5}
          fill={C.plaza}
          stroke={C.boxStroke}
          strokeWidth={0.5}
          rx={0.8}
        />

        {/* 3 mảng cỏ màu xám trên lối đi bộ (không chú thích chữ) */}
        <rect x={-39.5} y={23.5} width={10.5} height={6.5} fill={C.grass} stroke={C.grassStroke} strokeWidth={0.3} rx={0.6} />
        <rect x={-11.5} y={23.5} width={23.0} height={6.5} fill={C.grass} stroke={C.grassStroke} strokeWidth={0.3} rx={0.6} />
        <rect x={29.0} y={23.5} width={10.5} height={6.5} fill={C.grass} stroke={C.grassStroke} strokeWidth={0.3} rx={0.6} />

        {/* 2 mái che trên lối đi bộ (chiều ngang 8.5, chiều cao 5.0) */}
        <Canopy x={-25.0} y={24.2} w={8.5} h={5.0} />
        <Canopy x={16.5} y={24.2} w={8.5} h={5.0} />

        {/* ── 8. CỔNG VÀO (Tây) ── */}
        <g id="entrance-gate-complex">
          <rect
            x="-53.3"
            y="22.5"
            width="9.8"
            height="4.2"
            rx="0.8"
            fill="var(--bg-surface)"
            stroke="var(--border-main)"
            strokeWidth="0.35"
          />
          <text
            x="-48.4"
            y="25.1"
            textAnchor="middle"
            fontSize="1.3"
            fontWeight="700"
            fill="var(--text-main)"
            letterSpacing="0.05em"
          >
            CỔNG VÀO
          </text>
          <g className="gate-entry-arrow">
            <line
              x1="-48.4"
              y1="31.5"
              x2="-48.4"
              y2="28.2"
              stroke="#10b981"
              strokeWidth="0.38"
              strokeLinecap="round"
            />
            <polygon
              points="-48.4,27.2 -49.2,28.5 -47.6,28.5"
              fill="#10b981"
            />
          </g>
          <text
            x="-48.4"
            y="34.5"
            textAnchor="middle"
            fontSize="1.65"
            fontWeight="700"
            fill="#10b981"
          >
            LỐI VÀO
          </text>
        </g>

        {/* ── 9. CỔNG RA (Đông) ── */}
        <g id="exit-gate-complex">
          <rect
            x="43.5"
            y="22.5"
            width="9.8"
            height="4.2"
            rx="0.8"
            fill="var(--bg-surface)"
            stroke="var(--border-main)"
            strokeWidth="0.35"
          />
          <text
            x="48.4"
            y="25.1"
            textAnchor="middle"
            fontSize="1.3"
            fontWeight="700"
            fill="var(--text-main)"
            letterSpacing="0.05em"
          >
            CỔNG RA
          </text>
          <g className="gate-exit-arrow">
            <line
              x1="48.4"
              y1="27.2"
              x2="48.4"
              y2="30.5"
              stroke="#ef4444"
              strokeWidth="0.38"
              strokeLinecap="round"
            />
            <polygon
              points="48.4,31.5 47.6,30.2 49.2,30.2"
              fill="#ef4444"
            />
          </g>
          <text
            x="48.4"
            y="34.5"
            textAnchor="middle"
            fontSize="1.65"
            fontWeight="700"
            fill="#ef4444"
          >
            LỐI RA
          </text>
        </g>
      </g>
    </>
  );
});

DiagonalFloorStaticOverlay.displayName = 'DiagonalFloorStaticOverlay';

// ─────────────────────────────────────────────────────────────────────────────
// COMPONENT Ô ĐỖ XE TỪNG PHẦN TỬ (REACT.MEMO)
// Tọa độ trực tiếp trong hệ SVG của bản đồ, ăn khớp 1:1 với ISLANDS
// Mỗi slot cách nhau khoảng trắng nhỏ (slotGap / gapY)
// ─────────────────────────────────────────────────────────────────────────────
interface DiagonalSlotItemProps {
  slot: Diagonal2DSlot;
  liveData?: LiveSlot;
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

const DiagonalSlotItem = React.memo<DiagonalSlotItemProps>(({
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
  const currentStatus = liveData ? liveData.status : 'available';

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
    isOwnParkedCar: isOwnParkedCar && Boolean(liveData?.isPenaltySlot || liveData?.isPenaltyZone || adminSpot?.isPenaltySlot || adminSpot?.isPenaltyZone),
    liveData,
  });

  const isDeactivatedForUser = isGhostUnavailable || (isUnavailable && !isEditable);
  const isPenaltyBlockedForDriver = isDriverMode && isPenalty;
  const isBlockedForUser = (!isEditable && (isMaintenance || isUnavailable)) || isPenaltyBlockedForDriver;
  const isOwnPenaltyCar = isPenalty && isOwnParkedCar;
  const statusStr = String(adminSpot?.status || currentStatus);
  const baseTitle = formatSlotHoverTitle({
    slotCode: slot.id,
    zoneName: slot.zoneName,
    statusLabel: slotStatusLabel(statusStr),
    isEV: Boolean(slot.isEV || adminSpot?.type === 'ev' || slot.id.toUpperCase().includes('EV')),
    isPenalty,
    plateNumber: adminSpot?.plateNumber ?? liveData?.plate,
    isStaffOrAdmin: !isDriverMode,
  });
  const slotTitle = isOwnPenaltyCar
    ? OWN_PENALTY_SLOT_TOOLTIP
    : isPenaltyBlockedForDriver
      ? PENALTY_SLOT_BOOKING_TOOLTIP
      : baseTitle;
  const slotAriaLabel = `Ô ${slot.id}${isPenalty ? ', Khu phạt' : ''}, ${slotStatusLabel(statusStr)}, ${slot.zoneName}${isPenaltyBlockedForDriver ? ', không đặt được' : ''}${isOwnPenaltyCar ? ', xe của bạn đang đỗ tại đây' : ''}`;

  return (
    <g
      id={slot.id}
      data-parking-slot="true"
      data-slot-id={slot.id}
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
          : `${isBlockedForUser ? 'cursor-not-allowed opacity-90' : 'cursor-pointer'} select-none transition-transform outline-none focus-visible:[&>rect]:stroke-sky-500 focus-visible:[&>rect]:[stroke-width:3px] focus-visible:[&>rect]:[vector-effect:non-scaling-stroke]`
      }

      filter={isDeactivatedForUser ? undefined : filter}
      onMouseEnter={isDeactivatedForUser ? undefined : () => !isBlockedForUser && onHover(slot.id)}
      onMouseLeave={isDeactivatedForUser ? undefined : () => !isBlockedForUser && onLeave(slot.id)}
      onClick={
        isDeactivatedForUser
          ? undefined
          : (e) => {
            e.stopPropagation();
            if (isBlockedForUser) return;
            onSelect(adminSpot || { ...slot, isPenaltySlot: isPenalty });
          }
      }
      onKeyDown={
        isDeactivatedForUser
          ? undefined
          : (event) => {
            if (isBlockedForUser) return;
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onSelect(adminSpot || { ...slot, isPenaltySlot: isPenalty });
            }
          }
      }
    >
      <title>{slotTitle}</title>

      {/* Thân chuồng đỗ xe hình bình hành vát chéo chuẩn SVG */}
      <polygon
        points={slot.poly}
        fill={isUnavailable ? 'url(#DiagonalParkingSVGMap-unavailable)' : fillColor}
        fillOpacity={isUnavailable ? 1 : fillOpacity}
        stroke={strokeColor}
        strokeWidth={strokeWidth > 0 ? strokeWidth : 0.22}
        strokeDasharray={strokeDasharray}
      />
      {!isDeactivatedForUser && isOwnPenaltyCar && (
        <polygon
          points={slot.poly}
          fill="none"
          stroke="var(--slot-selected-stroke)"
          className="slot-own-penalty-pulse"
          pointerEvents="none"
        />
      )}

      {/* Xe đỗ dạng Top-down kiến trúc nhìn từ trên xuống khi ô đang có xe */}
      {!isDeactivatedForUser && isOccupied && (
        <g transform={`translate(${slot.cx}, ${slot.cy}) rotate(-29)`} opacity="0.85" data-slot-car-icon="true">
          {/* Thân xe */}
          <rect
            x="-0.85"
            y="-1.7"
            width="1.7"
            height="3.4"
            rx="0.35"
            fill="var(--text-muted)"
            fillOpacity="0.28"
            stroke="var(--text-muted)"
            strokeWidth="0.1"
          />
          {/* Kính trước */}
          <path d="M -0.65 -0.65 Q 0 -0.85 0.65 -0.65 L 0.55 -0.25 Q 0 -0.4 -0.55 -0.25 Z" fill="var(--text-muted)" fillOpacity="0.5" />
          {/* Kính sau */}
          <path d="M -0.65 0.85 Q 0 1.0 0.65 0.85 L 0.55 0.55 Q 0 0.7 -0.55 0.55 Z" fill="var(--text-muted)" fillOpacity="0.5" />
          {/* Nóc xe */}
          <rect x="-0.58" y="-0.25" width="1.16" height="0.8" rx="0.1" fill="none" stroke="var(--text-muted)" strokeWidth="0.08" opacity="0.6" />
          {/* Gương chiếu hậu 2 bên */}
          <rect x="-0.98" y="-0.6" width="0.12" height="0.25" rx="0.05" fill="var(--text-muted)" />
          <rect x="0.86" y="-0.6" width="0.12" height="0.25" rx="0.05" fill="var(--text-muted)" />
        </g>
      )}

      {/* Chỉ báo Khóa an toàn Safety Switch */}
      {!isDeactivatedForUser && isPending && (
        <g transform={`translate(${slot.cx + 0.9}, ${slot.cy - 1.2})`}>
          <circle cx="0" cy="0" r="0.28" fill="#f59e0b" stroke="#ffffff" strokeWidth="0.06" />
        </g>
      )}

      {/* Tên mã ô đỗ xe (A01, B01, EV01...) in thẳng đứng dễ đọc */}
      {(
        <text
          x={slot.cx}
          y={slot.cy}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={1.2}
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

DiagonalSlotItem.displayName = 'DiagonalSlotItem';

// ─────────────────────────────────────────────────────────────────────────────
// MAIN COMPONENT: DIAGONAL PARKING SVG MAP (BÃI NGOÀI TRỜI D) CÓ ZOOM & PAN
// ─────────────────────────────────────────────────────────────────────────────
const DiagonalParkingSVGMap: React.FC<DiagonalParkingSVGMapProps> = ({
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
  ownParkedSlotCodes = [],
}) => {
  const allSlots = useMemo(() => DIAGONAL_2D_SLOTS, []);

  const [liveSlots, setLiveSlots] = useState<Record<string, LiveSlot>>({});
  const [hoveredSlotId, setHoveredSlotId] = useState<string | null>(null);
  const activeSelectedId = selectedSlotId ?? null;

  // Bảng tra cứu spot quản trị (Admin)
  const adminSpotsMap = useMemo(() => buildAdminSpotsLookup(spots), [spots]);

  // Trạng thái Pan & Zoom tối ưu qua DOM compositor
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
  } = useMapPanZoom();

  // Nạp dữ liệu slot ban đầu từ Parking API
  useEffect(() => {
    if (spots && spots.length > 0) return;
    let cancelled = false;
    ParkingSpotService.getSlots(null, lotId || 'lot-diagonal')
      .then((slotsList) => {
        if (cancelled || !slotsList?.length) return;
        const next: Record<string, LiveSlot> = {};
        slotsList.forEach((slot) => {
          next[slot.slotCode] = {
            status: normalizeSlotStatus(slot.status),
            plate: slot.currentPlateNumber,
            isPenaltySlot: Boolean(slot.isPenaltySlot || slot.isPenaltyZone),
          };
        });
        setLiveSlots((current) => ({ ...current, ...next }));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [lotId, spots]);

  const userRole = useUserStore((s) => s.role);
  const isEffectiveStaff = isStaff || userRole === 'staff' || (typeof window !== 'undefined' && window.location.pathname.includes('/staff'));
  const isDriverMode = !isEditable && !isEffectiveStaff;

  // Cập nhật trạng thái ô và biển số xe thời gian thực qua SignalR
  useEffect(() => {
    const unsub = SignalRService.onSlotStatusChanged((slot) => {
      if (!isSlotEventForLot(slot, lotId)) return;
      setLiveSlots((current) => {
        const prevEntry = current[slot.slotCode];
        const nextPenaltySlot =
          slot.isPenaltySlot !== undefined || slot.isPenaltyZone !== undefined
            ? Boolean(slot.isPenaltySlot || slot.isPenaltyZone)
            : prevEntry?.isPenaltySlot;
        const nextPenaltyZone =
          slot.isPenaltyZone !== undefined ? Boolean(slot.isPenaltyZone) : prevEntry?.isPenaltyZone;
        return {
          ...current,
          [slot.slotCode]: {
            status: normalizeSlotStatus(slot.status),
            plate: slot.currentPlateNumber ?? prevEntry?.plate,
            ...(nextPenaltySlot !== undefined ? { isPenaltySlot: nextPenaltySlot } : {}),
            ...(nextPenaltyZone !== undefined ? { isPenaltyZone: nextPenaltyZone } : {}),
          },
        };
      });
    });
    return () => unsub();
  }, [lotId]);

  const handleSlotSelect = useCallback(
    (slot: any) => {
      if (shouldIgnoreDragClick()) return;
      if (spots && spots.length > 0) {
        onSlotSelect?.(slot);
        return;
      }
      const live = resolveEffectiveSlotData(liveSlots[slot.id], slotStatusOverrides, slot.id, 0);
      const effStatus = live?.status || slot.status || 'available';
      const isPenalty = Boolean(live?.isPenaltySlot || live?.isPenaltyZone || slot?.isPenaltySlot || slot?.isPenaltyZone);
      if (!isEditable && effStatus === 'unavailable') return;
      if (isDriverMode && isPenalty) return;
      const effVehicle = live?.plate
        ? { ...(slot.vehicle || {}), plate: live.plate }
        : effStatus === 'available'
          ? null
          : slot.vehicle;
      onSlotSelect?.({
        ...slot,
        status: effStatus,
        isPenaltySlot: isPenalty,
        vehicle: effVehicle,
      });
    },
    [isDriverMode, liveSlots, slotStatusOverrides, onSlotSelect, spots, isEditable, shouldIgnoreDragClick]
  );

  const penaltyZoneBoxes = useMemo(() => {
    const items: Array<{ x: number; y: number; w: number; h: number; groupKey: string }> = [];
    for (const slot of allSlots) {
      const adminSpot = resolveAdminSpot(adminSpotsMap, slot.id, slot.code);
      const live = liveSlots[slot.id];
      const isPenalty = Boolean(
        adminSpot?.isPenaltySlot ||
          adminSpot?.isPenaltyZone ||
          live?.isPenaltySlot ||
          live?.isPenaltyZone
      );
      if (!isPenalty) continue;
      const pts = slot.poly
        .split(/\s+/)
        .map((pair) => pair.split(',').map(Number))
        .filter((xy) => xy.length === 2 && !Number.isNaN(xy[0]) && !Number.isNaN(xy[1]));
      const minX = pts.length ? Math.min(...pts.map((p) => p[0])) : slot.cx - 2;
      const maxX = pts.length ? Math.max(...pts.map((p) => p[0])) : slot.cx + 2;
      const minY = pts.length ? Math.min(...pts.map((p) => p[1])) : slot.cy - 2.5;
      const maxY = pts.length ? Math.max(...pts.map((p) => p[1])) : slot.cy + 2.5;
      items.push({
        x: minX,
        y: minY,
        w: Math.max(1, maxX - minX),
        h: Math.max(1, maxY - minY),
        groupKey: String(adminSpot?.zoneCode || slot.zoneCode || 'penalty'),
      });
    }
    return computePenaltyZoneLabels(items);
  }, [allSlots, adminSpotsMap, liveSlots]);

  const handleHover = useCallback((id: string) => {
    setHoveredSlotId(id);
  }, []);

  const handleLeave = useCallback((id: string) => {
    setHoveredSlotId((current) => (current === id ? null : current));
  }, []);

  const handleClearSelection = useCallback(() => {
    if (shouldIgnoreDragClick()) return;
    onSlotSelect?.(null);
  }, [onSlotSelect, shouldIgnoreDragClick]);

  // Navi walks from the east entry gate to the selected free slot
  const svgRef = useRef<SVGSVGElement>(null);
  const guidePathRef = useRef<SVGPathElement>(null);
  const guideTarget = isEditable
    ? undefined
    : allSlots.find((s: any) => {
      const eff = resolveEffectiveSlotData(liveSlots[s.id], slotStatusOverrides, s.id, 0);
      return s.id === activeSelectedId && (eff?.status ?? 'available') === 'available';
    });
  const shouldShowNavi = !isEffectiveStaff && !isEditable && Boolean(guideTarget);
  const guideRoute = useMemo(() => (shouldShowNavi && guideTarget ? buildDiagonalRoute(guideTarget) : null), [shouldShowNavi, guideTarget]);

  return (
    <div
      id="arch-map-wrapper"
      ref={containerRef}
      className={`relative flex h-full w-full items-center justify-center overflow-hidden overscroll-contain bg-[var(--scene-bg)] p-2 select-none touch-none ${className}`}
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
        if (e.target === e.currentTarget || (e.target as HTMLElement).tagName === 'svg') {
          handleClearSelection();
        }
      }}
    >
      {/* Thanh công cụ Zoom In / Zoom Out / Reset */}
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
          viewBox="-58 -64 116 103"
          xmlns="http://www.w3.org/2000/svg"
          className="h-full w-full max-h-[92vh]"
          preserveAspectRatio="xMidYMid meet"
          role="group"
          aria-label="Sơ đồ 2D bãi đỗ xe ngoài trời D"
        >
          <defs>
            <pattern id="DiagonalParkingSVGMap-unavailable" width="0.72" height="0.72" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="0.72" height="0.72" fill="var(--slot-unavail-fill)" />
              <rect width="0.20" height="0.72" fill="var(--slot-unavail-stripe)" />
            </pattern>
            <filter id="select-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="0" stdDeviation="0.4" floodColor="#facc15" floodOpacity="0.8" />
            </filter>
            <marker id="diagonal-arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse">
              <path d="M 1 2 L 8 5 L 1 8 z" fill="var(--text-muted)" />
            </marker>
          </defs>

          {/* 1. Tầng tĩnh nền bãi xe, công trình kiến trúc, các đảo cỏ xám phẳng nhẹ */}
          <DiagonalFloorStaticOverlay onClearSelection={handleClearSelection} />

          {/* 2. Toàn bộ 144 ô đỗ xe hình bình hành vát chéo ăn khớp 1:1 với cấu hình ROWS, có khe hở trắng nhỏ */}
          <g id="diagonal-slots-layer">
            {allSlots.map((slot) => {
              const adminSpot = resolveAdminSpot(adminSpotsMap, slot.id, slot.code);
              const liveData = resolveEffectiveSlotData(liveSlots[slot.id], slotStatusOverrides, slot.id, 0);
              const isSelected = matchesAdminSelection(activeSelectedId, slot.id, slot.code || slot.id, adminSpot);
              const isBatchSelected = matchesAdminSelection(batchSelectedSpotIds, slot.id, slot.code || slot.id, adminSpot);
              const isHovered = hoveredSlotId === slot.id;
              const isOwnParkedCar = isSlotInList(slot.id, ownParkedSlotCodes, 0);

              return (
                <DiagonalSlotItem
                  key={slot.id}
                  slot={slot}
                  liveData={liveData}
                  adminSpot={adminSpot}
                  isSelected={isSelected}
                  isBatchSelected={isBatchSelected}
                  isHovered={isHovered}
                  isEditable={isEditable}
                  isDriverMode={isDriverMode}
                  isOwnParkedCar={isOwnParkedCar}
                  onSelect={handleSlotSelect}
                  onHover={handleHover}
                  onLeave={handleLeave}
                />
              );
            })}
          </g>

          <PenaltyZoneLabelsOverlay boxes={penaltyZoneBoxes} />

          {/* 3. Dẫn đường Navi sinh động */}
          {shouldShowNavi && guideRoute && guideRoute.length > 1 && (
            <NaviGuide
              route={guideRoute}
              slotLength={4.85}
              pathRef={guidePathRef}
              slotLabel={guideTarget?.id}
            />
          )}
        </svg>
      </div>

      {/* Outside the zoom/pan wrapper so Navi keeps its size; the guide path inside the svg follows the zoom */}
      {shouldShowNavi && guideTarget && (
        <NaviWalker
          routeKey={guideTarget.id}
          svgRef={svgRef}
          pathRef={guidePathRef}
        />
      )}
    </div>
  );
};

export default DiagonalParkingSVGMap;
