/**
 * Centralized Slot Visuals & Color Synchronization Utility
 *
 * Đồng bộ toàn bộ mã màu, độ trong suốt (fillOpacity), màu chữ (textColor),
 * và hiệu ứng viền/glow cho tất cả bãi đỗ xe (trong nhà, ngoài trời, và các bãi thêm sau).
 *
 * Source of truth: Design tokens từ `src/index.css`.
 */

export interface SlotVisualOptions {
  isSelected?: boolean;
  isHovered?: boolean;
  isBatchSelected?: boolean;
  isAdmin?: boolean;
  isOwnParkedCar?: boolean;
  liveData?: {
    status?: string | number;
    plate?: string | null;
    isPenaltySlot?: boolean;
    isPenaltyZone?: boolean;
  } | null;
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
  isPenalty: boolean;
  /** True on customer/staff views where deactivated slots appear as empty dashed outlines. */
  isGhostUnavailable: boolean;
  isPending: boolean;
  lotState: 'available' | 'maintenance' | 'unavailable';
  lotStatus: 'free' | 'occupied' | 'registered';
}

function normalizeNumericSlotStatus(code: number): string {
  switch (code) {
    case 1:
      return 'occupied';
    case 2:
      return 'reserved';
    case 3:
      return 'maintenance';
    case 4:
      return 'unavailable';
    default:
      return 'available';
  }
}

/**
 * Tính toán style hiển thị (màu nền, màu chữ, viền, hiệu ứng chọn) của ô đỗ xe
 * áp dụng đồng bộ cho tất cả các loại bản đồ 2D (ParkingSVGMap, OutdoorParkingSVGMap, UndergroundParkingSVGMap, DiagonalParkingSVGMap)
 */
export function getSlotVisuals(
  spotOrStatus: any,
  options: SlotVisualOptions = {}
): SlotVisuals {
  let rawStatus = '';

  if (typeof spotOrStatus === 'string') {
    rawStatus = spotOrStatus;
  } else if (typeof spotOrStatus === 'number') {
    rawStatus = normalizeNumericSlotStatus(spotOrStatus);
  } else if (spotOrStatus && typeof spotOrStatus === 'object') {
    if (options.liveData?.status !== undefined) {
      const live = options.liveData.status;
      rawStatus = typeof live === 'number' ? normalizeNumericSlotStatus(live) : String(live);
    } else if (spotOrStatus.status !== undefined) {
      const s = spotOrStatus.status;
      rawStatus = typeof s === 'number' ? normalizeNumericSlotStatus(s) : String(s);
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
    adminLotState === 'maintenance' || adminLotState === 'unavailable'
      ? 'unavailable'
      : adminLotState ||
        (rawStatus === 'maintenance' || rawStatus === 'unavailable' ? 'unavailable' : 'available');

  const isOccupied = lotStatus === 'occupied';
  const isReserved = lotStatus === 'registered';
  const isMaintenance = lotState === 'maintenance' && !isOccupied;
  const isUnavailable = (lotState === 'unavailable' || lotState === 'maintenance') && !isOccupied;
  const isPenalty = Boolean(
    options.liveData?.isPenaltySlot ||
      options.liveData?.isPenaltyZone ||
      (spotOrStatus &&
        typeof spotOrStatus === 'object' &&
        (spotOrStatus.isPenaltySlot || spotOrStatus.isPenaltyZone))
  );
  const isAvailable = !isOccupied && !isReserved && !isMaintenance && !isUnavailable;

  const isSelected = Boolean(options.isSelected);
  const isBatchSelected = Boolean(options.isBatchSelected);
  const isHovered = Boolean(options.isHovered);
  const isOwnParkedCar = Boolean(options.isOwnParkedCar);
  const isAdmin = Boolean(options.isAdmin || adminLotStatus || adminLotState);
  const isGhostUnavailable = isUnavailable && !isAdmin;

  let fillColor = 'var(--status-avail)';
  let fillOpacity = 0.45;
  let textColor = 'var(--slot-avail-text, var(--text-main))';

  if (isUnavailable) {
    fillColor = 'var(--slot-unavail-fill, #475569)';
    fillOpacity = 0.55;
    textColor = 'var(--slot-unavail-text, #f8fafc)';
  } else if (isPenalty) {
    // Keep distinct penalty colour on both free and occupied penalty slots for every role.
    fillColor = 'var(--status-penalty)';
    fillOpacity = isOccupied ? 0.65 : 0.35;
    textColor = 'var(--slot-penalty-text, #F5F3FF)';
  } else if (isOccupied) {
    fillColor = 'var(--status-occ)';
    fillOpacity = 0.45;
    textColor = 'var(--slot-occ-text, #881337)';
  } else if (isReserved) {
    fillColor = 'var(--status-res)';
    fillOpacity = 0.45;
    textColor = 'var(--slot-res-text, #78350f)';
  }

  if (!isGhostUnavailable && (isSelected || isBatchSelected)) {
    fillOpacity = isUnavailable ? 0.75 : 0.85;
  } else if (!isGhostUnavailable && isHovered) {
    fillOpacity = 0.65;
  }

  let strokeColor = 'none';
  let strokeWidth = 0;
  let strokeDasharray: string | undefined = undefined;
  let filter: string | undefined = undefined;

  if (isOwnParkedCar) {
    strokeColor = 'var(--slot-selected-stroke)';
    strokeWidth = 0.48;
    filter = 'url(#select-glow)';
  } else if (!isGhostUnavailable && (isSelected || isBatchSelected)) {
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
    strokeColor = 'var(--slot-hover-stroke)';
    strokeWidth = 0.25;
  } else if (isPenalty) {
    strokeColor = 'var(--status-penalty)';
    strokeWidth = isOccupied ? 0.32 : 0.28;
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
    isPenalty,
    isGhostUnavailable,
    isPending,
    lotState,
    lotStatus,
  };
}

export interface SlotHoverTitleOptions {
  slotCode: string;
  zoneName?: string | null;
  statusLabel: string;
  isEV?: boolean;
  isPenalty?: boolean;
  plateNumber?: string | null;
  isStaffOrAdmin?: boolean;
}

/**
 * Formats a consistent hover tooltip for all 2D SVG maps across User, Staff, and Manager roles.
 * Plate numbers are included only for Staff and Manager views.
 */
export function formatSlotHoverTitle({
  slotCode,
  zoneName,
  statusLabel,
  isEV = false,
  isPenalty = false,
  plateNumber,
  isStaffOrAdmin = false,
}: SlotHoverTitleOptions): string {
  const parts = [
    slotCode,
    statusLabel,
    isEV ? 'Xe điện (EV)' : 'Ô tô tiêu chuẩn',
  ];
  if (zoneName) {
    parts.push(zoneName);
  }
  if (isPenalty) {
    parts.push('Khu phạt');
  }
  if (isStaffOrAdmin && plateNumber) {
    parts.push(plateNumber);
  }
  return parts.join(' · ');
}
