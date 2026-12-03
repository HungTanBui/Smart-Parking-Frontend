import { extractSlotFloorNumber, normalizeBookingSlotCode } from '@/services/api/booking.service';

export type LiveSlotSnapshot = {
  status: string;
  plate?: string | null;
  isPenaltySlot?: boolean;
  isPenaltyZone?: boolean;
};

export function isPhysicalSlotBlocked(status?: string): boolean {
  return status === 'occupied' || status === 'maintenance' || status === 'unavailable';
}

/**
 * Writes exact and floor-scoped override keys for a slot without causing
 * bare-code collisions between different floors in multi-story lots.
 */
export function setSlotOverrideKeys(
  overrides: Record<string, string>,
  slotCode: string,
  status: string,
  floorNumber?: number | null
): void {
  const exact = slotCode.trim().toUpperCase();
  const clean = normalizeBookingSlotCode(slotCode);
  if (!exact || !clean) return;

  const codedFloor = extractSlotFloorNumber(slotCode);
  const effectiveFloor = floorNumber !== undefined && floorNumber !== null ? floorNumber : codedFloor;

  overrides[exact] = status;
  if (effectiveFloor !== null) {
    overrides[`${effectiveFloor}:${clean}`] = status;
  }
  // Keep bare clean key when no floor prefix was present on the slotCode (single-floor / unprefixed code)
  if (codedFloor === null) {
    overrides[clean] = status;
  }
}

/**
 * Resolves the effective display status of a slot when a time-range availability
 * filter override is active.
 * Occupied and out-of-service states take precedence over any schedule override.
 */
export function resolveEffectiveSlotData(
  baseLive: LiveSlotSnapshot | undefined,
  slotStatusOverrides: Record<string, string> | null | undefined,
  slotCode: string,
  floorNumber?: number | null
): LiveSlotSnapshot | undefined {
  if (!slotStatusOverrides) return baseLive;

  if (isPhysicalSlotBlocked(baseLive?.status)) {
    return baseLive;
  }

  const cleanUpper = normalizeBookingSlotCode(slotCode);
  const exactTrimmed = slotCode.trim().toUpperCase();
  const floorPrefixKey =
    floorNumber !== undefined && floorNumber !== null
      ? `${floorNumber}:${cleanUpper}`
      : undefined;

  const overrideStatus =
    (floorPrefixKey ? slotStatusOverrides[floorPrefixKey] : undefined) ??
    slotStatusOverrides[exactTrimmed] ??
    slotStatusOverrides[slotCode] ??
    slotStatusOverrides[cleanUpper];

  if (!overrideStatus) return baseLive;

  const penaltyFields = baseLive
    ? {
        ...(baseLive.isPenaltySlot !== undefined ? { isPenaltySlot: baseLive.isPenaltySlot } : {}),
        ...(baseLive.isPenaltyZone !== undefined ? { isPenaltyZone: baseLive.isPenaltyZone } : {}),
      }
    : {};

  if (overrideStatus === 'reserved_if_available') {
    if (baseLive?.status && baseLive.status !== 'available') {
      return baseLive;
    }
    return { status: 'reserved', plate: null, ...penaltyFields };
  }

  return {
    status: overrideStatus,
    // Hide occupied plate when previewing future time-range availability
    plate: overrideStatus === 'available' || overrideStatus === 'reserved' ? null : baseLive?.plate,
    ...penaltyFields,
  };
}
