import { describe, it, expect } from 'vitest';
import {
  floorLabel,
  formatMinutes,
  formatOpeningHours,
  formatPercent,
  formatVnd,
  formatVnDateTime,
  toVnLocalInputValue,
  vnLocalInputToUtcIso,
} from '../parking-lot-management.entity';

describe('parking lot management formatting', () => {
  it('formats VND with dot grouping and the ₫ sign', () => {
    expect(formatVnd(30000)).toBe('30.000 ₫');
    expect(formatVnd(1600000)).toBe('1.600.000 ₫');
    expect(formatVnd(0)).toBe('0 ₫');
    expect(formatVnd(null)).toBe('—');
  });

  it('formats minutes', () => {
    expect(formatMinutes(90)).toBe('90 phút');
    expect(formatMinutes(720)).toBe('720 phút (12 giờ)');
    expect(formatMinutes(15)).toBe('15 phút');
    expect(formatMinutes(null)).toBe('—');
    expect(formatMinutes(undefined)).toBe('—');
  });

  it('shows UTC times in Vietnam time (UTC+7)', () => {
    expect(formatVnDateTime('2026-10-19T13:05:00Z')).toBe('20:05 19/10/2026');
    expect(formatVnDateTime(null)).toBe('—');
    expect(formatVnDateTime('invalid-date')).toBe('—');
  });

  it('converts a Vietnam datetime-local value to UTC and back', () => {
    expect(vnLocalInputToUtcIso('2026-10-20T08:00')).toBe('2026-10-20T01:00:00.000Z');
    expect(vnLocalInputToUtcIso('2026-10-20T03:30')).toBe('2026-10-19T20:30:00.000Z');
    expect(vnLocalInputToUtcIso('không hợp lệ')).toBeNull();
    expect(toVnLocalInputValue(new Date('2026-10-19T20:30:00Z'))).toBe('2026-10-20T03:30');
  });

  it('other labels', () => {
    expect(formatPercent(76.1)).toBe('76,1%');
    expect(formatPercent(null)).toBe('—');
    expect(formatOpeningHours({ is24Hours: true, openTime: null, closeTime: null })).toBe('Mở cửa 24/7');
    expect(formatOpeningHours({ is24Hours: false, openTime: '22:00', closeTime: '06:00' })).toBe('22:00 – 06:00');
    expect(formatOpeningHours({ is24Hours: false, openTime: null, closeTime: null })).toBe('--:-- – --:--');
    expect(floorLabel(0)).toBe('Tầng trệt');
    expect(floorLabel(-2)).toBe('Tầng hầm 2');
    expect(floorLabel(3)).toBe('Tầng 3');
  });
});
