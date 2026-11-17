import { describe, it, expect } from 'vitest';
import type { LotPricingPolicy } from '@/domain/entities/pricing-policy.entity';
import { activeWindowAt, buildPeakWindows, effectivePeakWindows, findOverlap, formatDays, formatSchedule, sameSchedule, toWindowForms, weekSegments } from '../peakSchedule';

const legacy = (overrides: Partial<LotPricingPolicy> = {}) =>
  ({
    peakStart: '07:00',
    peakEnd: '09:00',
    secondPeakStart: '17:00',
    secondPeakEnd: '19:00',
    peakWeekdaysOnly: true,
    ...overrides,
  }) as LotPricingPolicy;

describe('peakSchedule', () => {
  it.each([
    [[1, 2, 3, 4, 5], 'T2 – T6'],
    [[6, 7], 'T7, CN'],
    [[1, 2, 3, 4, 5, 6, 7], 'Cả tuần'],
    [[5, 1, 3], 'T2, T4, T6'],
    [[1, 2, 3, 6], 'T2 – T4, T7'],
    [[], 'Chưa chọn ngày'],
  ])('formats days %j as "%s"', (days, expected) => {
    expect(formatDays(days)).toBe(expected);
  });

  it('groups windows with the same days and shows their own multiplier', () => {
    expect(
      formatSchedule([
        { start: '07:00', end: '09:00', days: [1, 2, 3, 4, 5] },
        { start: '17:00', end: '19:00', days: [1, 2, 3, 4, 5] },
        { start: '10:00', end: '22:00', days: [6, 7], multiplier: 1.4 },
      ]),
    ).toBe('T2 – T6: 07:00 – 09:00, 17:00 – 19:00; T7, CN: 10:00 – 22:00 (×1,4)');
    expect(formatSchedule([])).toBe('Không có giờ cao điểm');
  });

  it('derives the schedule from the legacy fields of an older backend', () => {
    expect(effectivePeakWindows(legacy())).toEqual([
      { start: '07:00', end: '09:00', days: [1, 2, 3, 4, 5] },
      { start: '17:00', end: '19:00', days: [1, 2, 3, 4, 5] },
    ]);
    expect(effectivePeakWindows(legacy({ secondPeakStart: null, secondPeakEnd: null, peakWeekdaysOnly: false }))).toEqual([
      { start: '07:00', end: '09:00', days: [1, 2, 3, 4, 5, 6, 7] },
    ]);
    const withSchedule = legacy({ peakWindows: [{ start: '10:00', end: '12:00', days: [6] }] });
    expect(effectivePeakWindows(withSchedule)).toBe(withSchedule.peakWindows);
  });

  it('splits a window crossing midnight onto the next day, Sunday wrapping to Monday', () => {
    expect(weekSegments([{ start: '22:00', end: '02:00', days: [7], multiplier: 1.3 }], 1.2)).toEqual([
      { day: 7, from: 1320, to: 1440, multiplier: 1.3, windowIndex: 0 },
      { day: 1, from: 0, to: 120, multiplier: 1.3, windowIndex: 0 },
    ]);
    // Ending exactly at midnight leaves nothing for the next day
    expect(weekSegments([{ start: '20:00', end: '00:00', days: [1] }], 1.2)).toEqual([
      { day: 1, from: 1200, to: 1440, multiplier: 1.2, windowIndex: 0 },
    ]);
  });

  it('skips windows that are being typed so the preview never breaks', () => {
    expect(weekSegments([{ start: '7:0', end: '09:00', days: [1] }, { start: '08:00', end: '08:00', days: [1] }], 1.2)).toEqual([]);
  });

  it('finds the window in force, the highest multiplier when they overlap', () => {
    const windows = [
      { start: '17:00', end: '19:00', days: [5] },
      { start: '18:00', end: '23:00', days: [5], multiplier: 1.3 },
      { start: '22:00', end: '02:00', days: [5], multiplier: 1.4 },
    ];
    expect(activeWindowAt(windows, 5, '17:30', 1.2)?.multiplier).toBe(1.2);
    expect(activeWindowAt(windows, 5, '18:30', 1.2)?.multiplier).toBe(1.3);
    expect(activeWindowAt(windows, 6, '01:00', 1.2)?.multiplier).toBe(1.4);
    expect(activeWindowAt(windows, 6, '03:00', 1.2)).toBeNull();
  });

  it('validates a form like the backend', () => {
    const forms = toWindowForms([{ start: '07:00', end: '09:00', days: [1] }]);
    expect(buildPeakWindows(forms).windows).toEqual([{ start: '07:00', end: '09:00', days: [1], multiplier: null }]);

    const { errors } = buildPeakWindows([
      { ...forms[0], end: '07:00' },
      { ...forms[0], id: 'x', days: [] },
      { ...forms[0], id: 'y', multiplier: '0,9' },
      { ...forms[0], id: 'z', start: '25:00' },
    ]);
    expect(errors).toEqual({
      [`peakWindows.${forms[0].id}.end`]: 'Giờ bắt đầu và giờ kết thúc không được trùng nhau.',
      'peakWindows.x.days': 'Chọn ít nhất một ngày.',
      'peakWindows.y.multiplier': 'Hệ số phải từ 1,0 đến 1,5.',
      'peakWindows.z.start': 'Giờ phải có dạng HH:mm, ví dụ 17:00.',
    });

    // Same precision as the backend decimal(3,2)
    expect(buildPeakWindows([{ ...forms[0], multiplier: '1,234' }]).errors).toEqual({
      [`peakWindows.${forms[0].id}.multiplier`]: 'Hệ số có tối đa 2 chữ số thập phân, ví dụ 1,25.',
    });
    expect(buildPeakWindows([{ ...forms[0], multiplier: '1.25' }]).windows?.[0].multiplier).toBe(1.25);

    const tooMany = Array.from({ length: 11 }, (_, i) => ({ ...forms[0], id: String(i) }));
    expect(buildPeakWindows(tooMany).errors.peakWindows).toBe('Tối đa 10 khung giờ cao điểm.');
  });

  it.each([
    [
      [{ start: '07:00', end: '09:00', days: [1] }, { start: '08:00', end: '10:00', days: [1] }],
      'Khung giờ 1 và khung giờ 2 trùng nhau vào thứ 2 (08:00 – 09:00).',
    ],
    [
      [{ start: '22:00', end: '02:00', days: [5] }, { start: '01:00', end: '03:00', days: [6] }],
      'Khung giờ 1 và khung giờ 2 trùng nhau vào thứ 7 (01:00 – 02:00).',
    ],
    [
      [{ start: '23:00', end: '01:00', days: [7] }, { start: '00:30', end: '02:00', days: [1] }],
      'Khung giờ 1 và khung giờ 2 trùng nhau vào thứ 2 (00:30 – 01:00).',
    ],
  ])('finds overlapping windows (%#)', (windows, expected) => {
    expect(findOverlap(windows)).toContain(expected);
  });

  it('allows windows that touch or fall on other days', () => {
    expect(findOverlap([{ start: '17:00', end: '19:00', days: [1] }, { start: '19:00', end: '23:00', days: [1] }])).toBeNull();
    expect(findOverlap([{ start: '07:00', end: '09:00', days: [1, 2, 3, 4, 5] }, { start: '07:00', end: '09:00', days: [6, 7] }])).toBeNull();
  });

  it('compares schedules whatever the order of windows and days', () => {
    const a = [
      { start: '07:00', end: '09:00', days: [1, 2, 3, 4, 5], multiplier: null },
      { start: '10:00', end: '22:00', days: [6, 7], multiplier: 1.4 },
    ];
    expect(sameSchedule(a, [{ ...a[1], days: [7, 6] }, { start: '07:00', end: '09:00', days: [1, 2, 3, 4, 5] }])).toBe(true);
    expect(sameSchedule(a, [a[0]])).toBe(false);
    expect(sameSchedule(a, [a[0], { ...a[1], multiplier: 1.3 }])).toBe(false);
  });

  it('accepts "1,4" as a window multiplier', () => {
    const forms = toWindowForms([{ start: '10:00', end: '22:00', days: [6, 7], multiplier: 1.4 }]);
    expect(forms[0].multiplier).toBe('1.4');
    expect(buildPeakWindows([{ ...forms[0], multiplier: '1,4' }]).windows?.[0].multiplier).toBe(1.4);
  });
});
