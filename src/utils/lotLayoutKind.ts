import { LayoutGridSpot } from '@/domain/entities';
import { normalizeBookingSlotCode } from '@/services/api/booking.service';

export type LotLayoutKind = 'diagonal' | 'underground' | 'outdoor' | 'building';

export const LOT_MEDIA: Record<
  LotLayoutKind,
  { thumb: string; full: string; fullWidth: number; defaultAddress: string }
> = {
  building: {
    thumb: '/parking-thumbnails/parking_cctv.webp',
    full: '/parking_cctv.jpg',
    fullWidth: 1376,
    defaultAddress: '332 Tô Hiến Thành, Diên Hồng, TP. Hồ Chí Minh',
  },
  outdoor: {
    thumb: '/parking-thumbnails/lot-outdoor-b.webp',
    full: '/lot-outdoor-b.jpg',
    fullWidth: 1024,
    defaultAddress: '550 Cách Mạng Tháng Tám, Nhiêu Lộc, TP. Hồ Chí Minh',
  },
  underground: {
    thumb: '/parking-thumbnails/lot-underground.webp',
    full: '/lot-underground.jpg',
    fullWidth: 1024,
    defaultAddress: '12 Lê Duẩn, Bến Nghé, Quận 1, TP. Hồ Chí Minh',
  },
  diagonal: {
    thumb: '/parking-thumbnails/lot-outdoor-d.webp',
    full: '/lot-outdoor-d.jpg',
    fullWidth: 1024,
    defaultAddress: '1 Võ Văn Ngân, Linh Chiểu, TP. Thủ Đức, TP. Hồ Chí Minh',
  },
};

export interface ResolvedLotLayout {
  kind: LotLayoutKind;
  canonicalLotCode: string;
}

/**
 * Classifies a parking facility into its visual map model ('diagonal' | 'underground' | 'outdoor' | 'building')
 * and returns the canonical lot code expected by 2D SVG maps and the 3D ParkingCanvas.
 */
export function resolveLotLayoutInfo(input: {
  lotId?: string | null;
  lotCode?: string | null;
  lotName?: string | null;
  floorName?: string | null;
}): ResolvedLotLayout {
  const id = (input.lotId || '').trim().toLowerCase();
  const code = (input.lotCode || '').trim().toLowerCase();
  const name = (input.lotName || '').trim().toLowerCase();
  const floorName = (input.floorName || '').trim().toLowerCase();

  // Check Diagonal (Lot D) BEFORE generic outdoor so "Bãi xe ngoài trời D" never maps to Lot B.
  const isDiagonal =
    id === 'lot-diagonal' ||
    id === 'lot-outdoor-d' ||
    id === 'lot-d' ||
    id === 'parking-facility-outdoor-diagonal-144' ||
    id.includes('diagonal') ||
    id.includes('outdoor-d') ||
    code === 'lot-diagonal' ||
    code === 'lot-outdoor-d' ||
    code === 'lot-d' ||
    code.includes('diagonal') ||
    name.includes('ngoài trời d') ||
    name.includes('diagonal');

  if (isDiagonal) {
    return { kind: 'diagonal', canonicalLotCode: 'lot-diagonal' };
  }

  const isUnderground =
    id === 'lot-underground' ||
    id === 'lot-c' ||
    id === 'parking-facility-underground-tower' ||
    id.includes('underground') ||
    code === 'lot-underground' ||
    code === 'lot-c' ||
    code.includes('underground') ||
    name.includes('ngầm') ||
    name.includes('underground');

  if (isUnderground) {
    return { kind: 'underground', canonicalLotCode: 'lot-underground' };
  }

  const isOutdoor =
    id === 'lot-outdoor' ||
    id === 'lot-b' ||
    id === '173144ff-f269-407c-921c-a38255947946' ||
    id === 'parking-facility-outdoor-aerial-200' ||
    id.includes('outdoor') ||
    code.includes('outdoor') ||
    name.includes('ngoài trời') ||
    name.includes('outdoor') ||
    floorName.includes('ngoài trời') ||
    floorName.includes('outdoor');

  if (isOutdoor) {
    return { kind: 'outdoor', canonicalLotCode: 'lot-outdoor' };
  }

  const isCentral =
    id === 'lot-central' ||
    id === 'lot-a' ||
    id === 'bai-xe-nguyen-hue' ||
    code === 'bai-xe-nguyen-hue' ||
    code === 'lot-central' ||
    code.startsWith('lot-central') ||
    name.includes('nhiều tầng') ||
    name.includes('lot central');

  if (isCentral) {
    return { kind: 'building', canonicalLotCode: 'bai-xe-nguyen-hue' };
  }

  return {
    kind: 'building',
    canonicalLotCode: (input.lotCode || input.lotId || '').trim(),
  };
}

/**
 * Indexes manager/admin spot records by id, raw code, and compact normalized code
 * for O(1) lookup across any 2D SVG map.
 */
export function buildAdminSpotsLookup(spots?: LayoutGridSpot[]): Map<string, LayoutGridSpot> | null {
  if (!spots || spots.length === 0) return null;
  const map = new Map<string, LayoutGridSpot>();
  for (const s of spots) {
    map.set(s.id, s);
    if (s.code) {
      map.set(s.code, s);
      map.set(s.code.trim().toUpperCase(), s);
      const compact = normalizeBookingSlotCode(s.code);
      if (compact) map.set(compact, s);
    }
  }
  return map;
}

/**
 * Resolves an admin spot record from the lookup map given a canvas slot identifier.
 */
export function resolveAdminSpot(
  map: Map<string, LayoutGridSpot> | null,
  slotId: string,
  cleanId?: string,
  displayLabel?: string
): LayoutGridSpot | undefined {
  if (!map) return undefined;
  return (
    map.get(slotId) ||
    (cleanId ? map.get(cleanId) : undefined) ||
    map.get(normalizeBookingSlotCode(slotId)) ||
    (displayLabel ? map.get(displayLabel) : undefined)
  );
}

/**
 * Checks whether a rendered slot corresponds to an active single or batch selection ID.
 */
export function matchesAdminSelection(
  selection: string | string[] | null | undefined,
  slotId: string,
  cleanId: string,
  adminSpot?: LayoutGridSpot
): boolean {
  if (!selection) return false;
  const compact = normalizeBookingSlotCode(cleanId);
  const candidates = [slotId, cleanId, compact, adminSpot?.id, adminSpot?.code].filter(Boolean) as string[];
  if (Array.isArray(selection)) {
    return candidates.some((c) => selection.includes(c));
  }
  return candidates.includes(selection);
}
