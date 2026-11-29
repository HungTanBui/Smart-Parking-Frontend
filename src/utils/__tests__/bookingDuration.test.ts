import { describe, it, expect } from 'vitest';
import {
  addMinutesLocal,
  END_TIME_QUICK_PICKS,
  formatBookedInterval,
  MAX_HOURLY_BOOKING_MINUTES,
} from '../bookingDuration';
import { EARLY_ENTRY_MINUTES, isTooEarlyForCheckIn } from '../bookingEntryWindow';

describe('bookingDuration & bookingEntryWindow', () => {
  it('exposes quick picks up to 1 week and adds minutes across day boundaries', () => {
    expect(MAX_HOURLY_BOOKING_MINUTES).toBe(7 * 24 * 60);
    expect(END_TIME_QUICK_PICKS).toHaveLength(6);

    expect(addMinutesLocal('2026-11-23', '09:30', 120)).toEqual({
      date: '2026-11-23',
      time: '11:30',
    });
    expect(addMinutesLocal('2026-11-23', '23:15', 90)).toEqual({
      date: '2026-11-24',
      time: '00:45',
    });
  });

  it('formats single-day, multi-day, and dateless booked intervals', () => {
    expect(
      formatBookedInterval({
        slotCode: 'A01',
        normalizedSlotCode: 'A01',
        startTime: '2026-11-23T02:00:00Z',
        endTime: '2026-11-23T05:00:00Z',
        startDate: '2026-11-23',
        endDate: '2026-11-23',
        startTimeLocal: '09:00',
        endTimeLocal: '12:00',
      })
    ).toBe('09:00 – 12:00');

    expect(
      formatBookedInterval({
        slotCode: 'A01',
        normalizedSlotCode: 'A01',
        startTime: '2026-11-23T02:00:00Z',
        endTime: '2026-11-30T02:00:00Z',
        startDate: '2026-11-23',
        endDate: '2026-11-30',
        startTimeLocal: '09:00',
        endTimeLocal: '09:00',
      })
    ).toBe('23/11 09:00 – 30/11 09:00');

    expect(
      formatBookedInterval({
        slotCode: 'A01',
        normalizedSlotCode: 'A01',
        startTime: '',
        endTime: '',
        startDate: '',
        endDate: '',
        startTimeLocal: '08:00',
        endTimeLocal: '10:00',
      })
    ).toBe('08:00 – 10:00');
  });

  it('checks early check-in window against 15-minute threshold', () => {
    expect(EARLY_ENTRY_MINUTES).toBe(15);
    const now = Date.parse('2026-11-23T10:00:00Z');
    expect(isTooEarlyForCheckIn(undefined, now)).toBe(false);
    expect(isTooEarlyForCheckIn('2026-11-23T10:15:00Z', now)).toBe(false);
    expect(isTooEarlyForCheckIn('2026-11-23T10:16:00Z', now)).toBe(true);
  });
});
