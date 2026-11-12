import { describe, it, expect } from 'vitest';
import { isSlotEventForLot } from '../slotEventLot';

const LOT_A = '11111111-1111-1111-1111-111111111111';
const LOT_B = '22222222-2222-2222-2222-222222222222';

describe('isSlotEventForLot', () => {
  it('accepts an event of the same lot (case-insensitive)', () => {
    expect(isSlotEventForLot({ parkingLotId: LOT_A.toUpperCase() }, LOT_A)).toBe(true);
  });

  it('rejects an event of another lot when both ids are GUIDs', () => {
    expect(isSlotEventForLot({ parkingLotId: LOT_B }, LOT_A)).toBe(false);
  });

  it('accepts events without parkingLotId or when the screen only knows a lot code', () => {
    expect(isSlotEventForLot({}, LOT_A)).toBe(true);
    expect(isSlotEventForLot({ parkingLotId: LOT_B }, 'lot-outdoor')).toBe(true);
    expect(isSlotEventForLot({ parkingLotId: LOT_B }, undefined)).toBe(true);
  });
});
