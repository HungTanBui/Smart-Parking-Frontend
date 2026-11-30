import { describe, it, expect, vi, afterEach } from 'vitest';
import { formatVnDate, formatVnDateTime, formatVnd, todayVnDate } from '../dateTime';

describe('dateTime', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('todayVnDate computes YYYY-MM-DD in Asia/Ho_Chi_Minh', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-23T18:30:00Z')); // 01:30 next day in UTC+7
    expect(todayVnDate()).toBe('2026-11-24');
    expect(todayVnDate(new Date('2026-11-23T05:00:00Z'))).toBe('2026-11-23');
  });

  it('formatVnDateTime handles valid ISO, empty, invalid, and locale errors', () => {
    expect(formatVnDateTime(null)).toBe('—');
    expect(formatVnDateTime('')).toBe('—');
    expect(formatVnDateTime('not-a-date')).toBe('not-a-date');

    const formatted = formatVnDateTime('2026-11-23T03:05:09Z');
    expect(formatted).toContain('23/11/2026');
    expect(formatted).toContain('10:05:09');

    vi.spyOn(Date.prototype, 'toLocaleString').mockImplementationOnce(() => {
      throw new Error('Intl error');
    });
    expect(formatVnDateTime('2026-11-23T03:05:09Z')).toBe('2026-11-23T03:05:09Z');
  });

  it('formatVnDate handles Date instances, ISO strings, invalid inputs, and locale errors', () => {
    expect(formatVnDate(null)).toBe('—');
    expect(formatVnDate(undefined)).toBe('—');
    expect(formatVnDate('bad-date')).toBe('bad-date');
    expect(formatVnDate(new Date('bad-date'))).toBe('—');

    expect(formatVnDate('2026-11-23T03:00:00Z')).toBe('23/11/2026');
    expect(formatVnDate(new Date('2026-11-23T03:00:00Z'))).toBe('23/11/2026');

    vi.spyOn(Date.prototype, 'toLocaleDateString').mockImplementation(() => {
      throw new Error('Intl error');
    });
    expect(formatVnDate('2026-11-23T03:00:00Z')).toBe('2026-11-23T03:00:00Z');
    expect(formatVnDate(new Date('2026-11-23T03:00:00Z'))).toBe('—');
  });

  it('formatVnd formats finite numbers and falls back to 0 on invalid values', () => {
    expect(formatVnd(25000)).toBe('25.000 đ');
    expect(formatVnd(25000.6, '₫')).toBe('25.001 ₫');
    expect(formatVnd(null)).toBe('0 đ');
    expect(formatVnd(Number.NaN, '₫')).toBe('0 ₫');
    expect(formatVnd(Number.POSITIVE_INFINITY)).toBe('0 đ');
  });
});
