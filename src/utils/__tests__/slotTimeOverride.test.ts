import { describe, expect, it } from 'vitest';
import { resolveEffectiveSlotData, setSlotOverrideKeys } from '../slotTimeOverride';

describe('slotTimeOverride', () => {
  describe('setSlotOverrideKeys & floor scoping', () => {
    it('scopes floor-prefixed slot codes to their floor without leaking onto floor 0', () => {
      const overrides: Record<string, string> = {};
      setSlotOverrideKeys(overrides, '1-A01', 'reserved_if_available', 1);

      expect(overrides['1-A01']).toBe('reserved_if_available');
      expect(overrides['1:A01']).toBe('reserved_if_available');
      expect(overrides['A01']).toBeUndefined();

      expect(resolveEffectiveSlotData({ status: 'available' }, overrides, 'A01', 1)).toEqual({
        status: 'reserved',
        plate: null,
      });
      expect(resolveEffectiveSlotData({ status: 'available' }, overrides, 'A01', 0)).toEqual({
        status: 'available',
      });
    });
  });

  describe('resolveEffectiveSlotData with reserved_if_available', () => {
    it('marks physically available or unloaded slots as reserved', () => {
      const overrides: Record<string, string> = {};
      setSlotOverrideKeys(overrides, 'A02', 'reserved_if_available');

      expect(resolveEffectiveSlotData({ status: 'available', plate: null }, overrides, 'A02', 0)).toEqual({
        status: 'reserved',
        plate: null,
      });
      expect(resolveEffectiveSlotData(undefined, overrides, 'A02', 0)).toEqual({
        status: 'reserved',
        plate: null,
      });
    });

    it('preserves physical occupied, maintenance, unavailable, and reserved states', () => {
      const overrides: Record<string, string> = {};
      setSlotOverrideKeys(overrides, 'A02', 'reserved_if_available');

      expect(
        resolveEffectiveSlotData({ status: 'occupied', plate: '30F-883.68' }, overrides, 'A02', 0)
      ).toEqual({
        status: 'occupied',
        plate: '30F-883.68',
      });
      expect(resolveEffectiveSlotData({ status: 'maintenance', plate: null }, overrides, 'A02', 0)).toEqual({
        status: 'maintenance',
        plate: null,
      });
      expect(resolveEffectiveSlotData({ status: 'unavailable', plate: null }, overrides, 'A02', 0)).toEqual({
        status: 'unavailable',
        plate: null,
      });
      expect(resolveEffectiveSlotData({ status: 'reserved', plate: null }, overrides, 'A02', 0)).toEqual({
        status: 'reserved',
        plate: null,
      });
    });

    it('keeps an occupied slot blocked until the live state reports it available', () => {
      const overrides: Record<string, string> = {};
      setSlotOverrideKeys(overrides, 'A02', 'available');

      expect(
        resolveEffectiveSlotData({ status: 'occupied', plate: '30F-883.68' }, overrides, 'A02', 0)
      ).toEqual({
        status: 'occupied',
        plate: '30F-883.68',
      });
      expect(resolveEffectiveSlotData({ status: 'available' }, overrides, 'A02', 0)).toEqual({
        status: 'available',
        plate: null,
      });
    });

    it('handles blank slot codes, null overrides, unprefixed floor lookups, and non-available/reserved overrides', () => {
      const overrides: Record<string, string> = {};
      setSlotOverrideKeys(overrides, '   ', 'available');
      expect(Object.keys(overrides)).toHaveLength(0);

      expect(resolveEffectiveSlotData({ status: 'available' }, null, 'A01')).toEqual({
        status: 'available',
      });

      setSlotOverrideKeys(overrides, 'A03', 'reserved');
      expect(resolveEffectiveSlotData({ status: 'available', plate: '51A' }, overrides, 'A03')).toEqual({
        status: 'reserved',
        plate: null,
      });

      setSlotOverrideKeys(overrides, 'A04', 'maintenance');
      expect(resolveEffectiveSlotData({ status: 'available', plate: '51B' }, overrides, 'A04')).toEqual({
        status: 'maintenance',
        plate: '51B',
      });

      expect(resolveEffectiveSlotData({ status: 'available' }, overrides, 'UNMATCHED')).toEqual({
        status: 'available',
      });
    });

    it('preserves penalty flags when resolving time-range overrides', () => {
      const overrides: Record<string, string> = {};
      setSlotOverrideKeys(overrides, 'A05', 'reserved_if_available');

      expect(
        resolveEffectiveSlotData(
          { status: 'available', isPenaltySlot: true, isPenaltyZone: true },
          overrides,
          'A05'
        )
      ).toEqual({
        status: 'reserved',
        plate: null,
        isPenaltySlot: true,
        isPenaltyZone: true,
      });
    });
  });
});
