import type { SlotBookedInterval } from '@/services/api/booking.service';

/** Longest hourly booking; mirrors the Backend validator (7 days). */
export const MAX_HOURLY_BOOKING_MINUTES = 7 * 24 * 60;

export const END_TIME_QUICK_PICKS = [
  { minutes: 60, label: '+1 giờ' },
  { minutes: 120, label: '+2 giờ' },
  { minutes: 240, label: '+4 giờ' },
  { minutes: 480, label: '+8 giờ' },
  { minutes: 24 * 60, label: '+1 ngày' },
  { minutes: MAX_HOURLY_BOOKING_MINUTES, label: '+1 tuần' },
] as const;

const pad = (n: number) => String(n).padStart(2, '0');

/** Adds minutes to a local "YYYY-MM-DD" + "HH:mm" and returns the same two formats. */
export const addMinutesLocal = (date: string, time: string, minutes: number) => {
  const dt = new Date(`${date}T${time}:00`);
  dt.setMinutes(dt.getMinutes() + minutes);
  return {
    date: `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`,
    time: `${pad(dt.getHours())}:${pad(dt.getMinutes())}`,
  };
};

/** "09:00 – 12:00" within one day, "23/11 09:00 – 30/11 09:00" across days. */
export function formatBookedInterval(interval: SlotBookedInterval): string {
  const sameDay = interval.startDate && interval.startDate === interval.endDate;
  if (sameDay) {
    return `${interval.startTimeLocal} – ${interval.endTimeLocal}`;
  }
  const shortStart = interval.startDate ? `${interval.startDate.slice(8, 10)}/${interval.startDate.slice(5, 7)} ` : '';
  const shortEnd = interval.endDate ? `${interval.endDate.slice(8, 10)}/${interval.endDate.slice(5, 7)} ` : '';
  return `${shortStart}${interval.startTimeLocal} – ${shortEnd}${interval.endTimeLocal}`;
}
