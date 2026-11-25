import { describe, it, expect } from 'vitest';
import { formatPeakLineLabel, formatPeakLines, normalizePeakLines, surchargePercent, type PeakLine } from '../pricing.types';

const peak = (overrides: Partial<PeakLine> = {}): PeakLine => ({
  kind: 'Peak',
  label: 'Giờ cao điểm 17:00–19:00 (T2 23/11)',
  start: '2026-11-23T10:00:00Z',
  end: '2026-11-23T11:45:00Z',
  scheduleStart: '17:00',
  scheduleEnd: '19:00',
  minutes: 105,
  multiplier: 1.2,
  amount: 7000,
  ...overrides,
});

describe('pricing.types surcharge lines', () => {
  it('words a peak line with its window, minutes and percent', () => {
    expect(formatPeakLineLabel(peak())).toBe('Phụ thu giờ cao điểm 17:00–19:00 (105 phút, +20%)');
  });

  it('words the nearly-full line as applying to the whole stay', () => {
    const occupancy = peak({ kind: 'Occupancy', scheduleStart: null, scheduleEnd: null, minutes: 120, multiplier: 1.3, amount: 5000 });
    expect(formatPeakLineLabel(occupancy)).toBe('Phụ thu bãi gần đầy (+30% cả lượt)');
  });

  it('adds the Vietnam day only when peak lines fall on several days', () => {
    const oneDay = formatPeakLines([peak()]);
    expect(oneDay[0].label).toBe('Phụ thu giờ cao điểm 17:00–19:00 (105 phút, +20%)');

    // 00:00Z on 24/11 is 07:00 Tuesday in Vietnam.
    const rows = formatPeakLines([
      peak({ scheduleStart: '07:00', scheduleEnd: '09:00', start: '2026-11-23T01:00:00Z', minutes: 60, amount: 4000 }),
      peak({ scheduleStart: '07:00', scheduleEnd: '09:00', start: '2026-11-24T00:00:00Z', minutes: 60, amount: 3000 }),
    ]);
    expect(rows.map((r) => r.label)).toEqual([
      'Phụ thu giờ cao điểm 07:00–09:00 T2 23/11 (60 phút, +20%)',
      'Phụ thu giờ cao điểm 07:00–09:00 T3 24/11 (60 phút, +20%)',
    ]);
    expect(new Set(rows.map((r) => r.key)).size).toBe(2);
  });

  it('drops missing, unknown and zero lines', () => {
    expect(normalizePeakLines(undefined)).toEqual([]);
    expect(normalizePeakLines('x')).toEqual([]);
    expect(normalizePeakLines([peak({ amount: 0 }), { kind: 'X' }, peak()])).toHaveLength(1);
  });

  it('rounds the percent of a multiplier', () => {
    expect(surchargePercent(1.25)).toBe(25);
    expect(surchargePercent(1.5)).toBe(50);
  });
});
