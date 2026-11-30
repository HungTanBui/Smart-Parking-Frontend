import { describe, it, expect } from 'vitest';
import {
  buildAdminSpotsLookup,
  matchesAdminSelection,
  resolveAdminSpot,
  resolveLotLayoutInfo,
} from '../lotLayoutKind';
import type { LayoutGridSpot } from '@/domain/entities';

describe('lotLayoutKind', () => {
  it('resolves diagonal, underground, outdoor, central building, and custom lot layouts', () => {
    expect(resolveLotLayoutInfo({ lotName: 'Bãi xe ngoài trời D' })).toEqual({
      kind: 'diagonal',
      canonicalLotCode: 'lot-diagonal',
    });
    expect(resolveLotLayoutInfo({ lotCode: 'lot-d' }).kind).toBe('diagonal');

    expect(resolveLotLayoutInfo({ lotId: 'lot-c' })).toEqual({
      kind: 'underground',
      canonicalLotCode: 'lot-underground',
    });
    expect(resolveLotLayoutInfo({ lotName: 'Bãi ngầm trung tâm' }).kind).toBe('underground');

    expect(resolveLotLayoutInfo({ floorName: 'Khu ngoài trời' })).toEqual({
      kind: 'outdoor',
      canonicalLotCode: 'lot-outdoor',
    });
    expect(resolveLotLayoutInfo({ lotCode: 'outdoor-zone' }).kind).toBe('outdoor');

    expect(resolveLotLayoutInfo({ lotId: 'lot-central' })).toEqual({
      kind: 'building',
      canonicalLotCode: 'bai-xe-nguyen-hue',
    });
    expect(resolveLotLayoutInfo({ lotName: 'Bãi nhiều tầng A' }).canonicalLotCode).toBe(
      'bai-xe-nguyen-hue'
    );

    expect(resolveLotLayoutInfo({ lotCode: 'CUSTOM-01' })).toEqual({
      kind: 'building',
      canonicalLotCode: 'CUSTOM-01',
    });
    expect(resolveLotLayoutInfo({})).toEqual({
      kind: 'building',
      canonicalLotCode: '',
    });
  });

  it('builds admin spot lookup map and resolves spots by id, cleanId, normalized code, or displayLabel', () => {
    expect(buildAdminSpotsLookup(undefined)).toBeNull();
    expect(buildAdminSpotsLookup([])).toBeNull();

    const spotA: LayoutGridSpot = {
      id: 'spot-guid-1',
      code: '1-A01',
      row: 0,
      col: 0,
      type: 'car',
      status: 'available',
    };
    const spotNoCode: LayoutGridSpot = {
      id: 'spot-guid-2',
      code: '',
      row: 0,
      col: 1,
      type: 'ev',
      status: 'occupied',
    };

    const map = buildAdminSpotsLookup([spotA, spotNoCode]);
    expect(resolveAdminSpot(null, 'spot-guid-1')).toBeUndefined();
    expect(resolveAdminSpot(map, 'spot-guid-1')).toBe(spotA);
    expect(resolveAdminSpot(map, 'missing', '1-A01')).toBe(spotA);
    expect(resolveAdminSpot(map, '2-A01')).toBe(spotA); // via normalized A01
    expect(resolveAdminSpot(map, 'unknown', undefined, 'spot-guid-2')).toBe(spotNoCode);
    expect(resolveAdminSpot(map, 'unknown')).toBeUndefined();
  });

  it('matches single and batch admin selections across candidate identifiers', () => {
    const spot: LayoutGridSpot = {
      id: 'spot-guid-1',
      code: '1-A01',
      row: 0,
      col: 0,
      type: 'car',
      status: 'available',
    };

    expect(matchesAdminSelection(null, 'A-01', 'A01', spot)).toBe(false);
    expect(matchesAdminSelection('spot-guid-1', 'svg-1', 'B02', spot)).toBe(true);
    expect(matchesAdminSelection(['1-A01', 'other'], 'svg-1', 'B02', spot)).toBe(true);
    expect(matchesAdminSelection(['other'], 'svg-1', 'B02', spot)).toBe(false);
  });
});
