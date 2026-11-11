/**
 * Centralized Slot Visuals & Color Synchronization Utility
 *
 * Đồng bộ toàn bộ mã màu, độ trong suốt (fillOpacity), màu chữ (textColor),
 * và hiệu ứng viền/glow cho tất cả bãi đỗ xe (trong nhà, ngoài trời, và các bãi thêm sau).
 *
 * Source of truth: Design tokens từ `src/index.css`.
 */

export type SlotVisualStatus =
  | 'available'
  | 'occupied'
  | 'reserved'
  | 'maintenance'
  | 'unavailable';

export interface SlotVisualOptions {
  isSelected?: boolean;
  isHovered?: boolean;
  isBatchSelected?: boolean;
  isAdmin?: boolean;
  liveData?: { status?: string | number; plate?: string | null } | null;
}

export interface SlotVisuals {
  fillColor: string;
  fillOpacity: number;
  strokeColor: string;
  strokeWidth: number;
  strokeDasharray?: string;
  textColor: string;
  filter?: string;
  isAvailable: boolean;
  isOccupied: boolean;
  isReserved: boolean;
  isMaintenance: boolean;
  isUnavailable: boolean;
  isPending: boolean;
  lotState: 'available' | 'maintenance' | 'unavailable';
  lotStatus: 'free' | 'occupied' | 'registered';
}

/**
 * Tính toán style hiển thị (màu nền, màu chữ, viền, hiệu ứng chọn) của ô đỗ xe
 * áp dụng đồng bộ cho tất cả các loại bản đồ 2D (Architectural2DMap, OutdoorParkingSVGMap, ParkingSVGMap, ...)
 */
export function getSlotVisuals(
  spotOrStatus: any,
  options: SlotVisualOptions = {}
): SlotVisuals {
  let rawStatus = '';

  if (typeof spotOrStatus === 'string') {
    rawStatus = spotOrStatus;
  } else if (typeof spotOrStatus === 'number') {
    rawStatus =
      spotOrStatus === 1
        ? 'reserved'
        : spotOrStatus === 2
          ? 'occupied'
          : spotOrStatus === 3
            ? 'maintenance'
            : spotOrStatus === 4
              ? 'unavailable'
              : 'available';
  } else if (spotOrStatus && typeof spotOrStatus === 'object') {
    if (options.liveData?.status !== undefined) {
      const live = options.liveData.status;
      rawStatus =
        typeof live === 'number'
          ? live === 1
            ? 'reserved'
            : live === 2
              ? 'occupied'
              : live === 3
                ? 'maintenance'
                : live === 4
                  ? 'unavailable'
                  : 'available'
          : String(live);
    } else if (spotOrStatus.status !== undefined) {
      const s = spotOrStatus.status;
      rawStatus =
        typeof s === 'number'
          ? s === 1
            ? 'reserved'
            : s === 2
              ? 'occupied'
              : s === 3
                ? 'maintenance'
                : s === 4
                  ? 'unavailable'
                  : 'available'
          : String(s);
    }
  }

  rawStatus = rawStatus.toLowerCase();

  const adminLotStatus =
    spotOrStatus && typeof spotOrStatus === 'object'
      ? spotOrStatus.lotStatus
      : undefined;
  const adminLotState =
    spotOrStatus && typeof spotOrStatus === 'object'
      ? spotOrStatus.lotState
      : undefined;
  const isPending = Boolean(
    spotOrStatus && typeof spotOrStatus === 'object'
      ? spotOrStatus.pendingState
      : false
  );

  const lotStatus: 'free' | 'occupied' | 'registered' =
    adminLotStatus ||
    (rawStatus === 'occupied'
      ? 'occupied'
      : rawStatus === 'reserved' || rawStatus === 'registered'
        ? 'registered'
        : 'free');

  const lotState: 'available' | 'maintenance' | 'unavailable' =
    adminLotState ||
    (rawStatus === 'maintenance'
      ? 'maintenance'
      : rawStatus === 'unavailable'
        ? 'unavailable'
        : 'available');

  const isOccupied = lotStatus === 'occupied';
  const isReserved = lotStatus === 'registered';
  const isMaintenance = lotState === 'maintenance' && !isOccupied;
  const isUnavailable = lotState === 'unavailable' && !isOccupied;
  const isAvailable = !isOccupied && !isReserved && !isMaintenance && !isUnavailable;

  let fillColor = 'var(--status-avail)';
  let fillOpacity = 0.45;
  let textColor = 'var(--slot-avail-text, var(--text-main))';

  if (isOccupied) {
    fillColor = 'var(--status-occ)';
    fillOpacity = 0.45;
    textColor = 'var(--slot-occ-text, #881337)';
  } else if (isReserved) {
    fillColor = 'var(--status-res)';
    fillOpacity = 0.45;
    textColor = 'var(--slot-res-text, #78350f)';
  } else if (isMaintenance) {
    fillColor = 'var(--status-maint)';
    fillOpacity = 0.85;
    textColor = 'var(--slot-maint-text, #ffffff)';
  } else if (isUnavailable) {
    fillColor = 'var(--slot-unavail-fill, #475569)';
    fillOpacity = 0.55;
    textColor = 'var(--slot-unavail-text, #f8fafc)';
  }

  const isSelected = Boolean(options.isSelected);
  const isBatchSelected = Boolean(options.isBatchSelected);
  const isHovered = Boolean(options.isHovered);
  const isAdmin = Boolean(options.isAdmin || adminLotStatus || adminLotState);

  if ((isSelected || isBatchSelected) && !isMaintenance) {
    fillOpacity = isUnavailable ? 0.75 : 0.85;
  } else if (isHovered && !isMaintenance) {
    fillOpacity = 0.65;
  }

  let strokeColor = 'none';
  let strokeWidth = 0;
  let strokeDasharray: string | undefined = undefined;
  let filter: string | undefined = undefined;

  if (isSelected || isBatchSelected) {
    strokeColor = '#facc15';
    strokeWidth = isAdmin ? 0.45 : 0.35;
    filter = 'url(#select-glow)';
  } else if (isPending) {
    strokeColor = '#f59e0b';
    strokeWidth = 0.35;
    strokeDasharray = '0.4 0.4';
  } else if (isUnavailable) {
    strokeColor = '#94a3b8';
    strokeWidth = 0.35;
    strokeDasharray = '0.6 0.6';
  } else if (isHovered) {
    strokeColor = isAdmin ? '#38bdf8' : 'rgba(255, 255, 255, 0.75)';
    strokeWidth = isAdmin ? 0.25 : 0.2;
  }

  return {
    fillColor,
    fillOpacity,
    strokeColor,
    strokeWidth,
    strokeDasharray,
    textColor,
    filter,
    isAvailable,
    isOccupied,
    isReserved,
    isMaintenance,
    isUnavailable,
    isPending,
    lotState,
    lotStatus,
  };
}
