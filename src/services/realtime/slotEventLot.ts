import type { ParkingSlotApiDto } from '../api/parking-spot.service';

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Slot codes repeat across lots, so a SlotStatusChanged event of another lot must not touch this map.
 * Only filters when both sides are GUIDs: the screens may hold a lot code instead of an id, and older events carry no parkingLotId.
 */
export function isSlotEventForLot(slot: Pick<ParkingSlotApiDto, 'parkingLotId'>, lotId?: string | null): boolean {
  if (!slot.parkingLotId || !lotId) return true;
  if (!GUID_RE.test(slot.parkingLotId) || !GUID_RE.test(lotId)) return true;
  return slot.parkingLotId.toLowerCase() === lotId.toLowerCase();
}
