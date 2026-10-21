// "Chỗ tối ưu (AI)": the best free standard slot of the building, from the live slot data of the Parking API.
import { buildGuideRoute, dist } from './naviRoute';
import type { ParkingSlotApiDto } from '@/services/api/parking-spot.service';

export interface LayoutSlot {
  id: string;
  floorIndex: number;
  position: { x: number; z: number };
  rotationY: number;
  rowName?: string;
}

const AVAILABLE = 0;
// VIP, accessible, EV and monthly-pass slots are kept for the people they are meant for.
const STANDARD = 0;

const walkLength = (slot: LayoutSlot) => {
  const route = buildGuideRoute(slot.floorIndex, slot);
  return route.slice(1).reduce((sum, p, i) => sum + dist(route[i], p), 0);
};

/** Free standard slot, preferring one near the elevator, then a lower floor, then the shortest drive from the floor entrance. */
export const pickOptimalSpot = <T extends LayoutSlot>(
  layout: T[],
  live: Pick<ParkingSlotApiDto, 'slotCode' | 'status' | 'slotType' | 'isNearElevator'>[]
): { slot: T; isNearElevator: boolean } | null => {
  const byCode = new Map(layout.map((s) => [s.id, s]));
  const candidates = live
    .filter((l) => l.status === AVAILABLE && l.slotType === STANDARD && byCode.has(l.slotCode))
    .map((l) => ({ slot: byCode.get(l.slotCode)!, isNearElevator: l.isNearElevator }))
    .map((c) => ({ ...c, walk: walkLength(c.slot) }));

  candidates.sort(
    (a, b) =>
      Number(b.isNearElevator) - Number(a.isNearElevator) ||
      a.slot.floorIndex - b.slot.floorIndex ||
      a.walk - b.walk
  );
  const best = candidates[0];
  return best ? { slot: best.slot, isNearElevator: best.isNearElevator } : null;
};
