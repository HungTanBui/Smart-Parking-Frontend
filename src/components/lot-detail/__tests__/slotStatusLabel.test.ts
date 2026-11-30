import { describe, expect, it } from 'vitest';
import { slotStatusLabel } from '../slotStatusLabel';

describe('slotStatusLabel', () => {
  it('translates known statuses case-insensitively, defaults nullish to available, and passes unknown values through', () => {
    expect(slotStatusLabel('available')).toBe('còn trống');
    expect(slotStatusLabel('OCCUPIED')).toBe('đã có xe');
    expect(slotStatusLabel('Reserved')).toBe('đã đặt trước');
    expect(slotStatusLabel('maintenance')).toBe('đang bảo trì');
    expect(slotStatusLabel(null)).toBe('còn trống');
    expect(slotStatusLabel(undefined)).toBe('còn trống');
    expect(slotStatusLabel('unavailable')).toBe('unavailable');
  });
});
