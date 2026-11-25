import type { LotPricingPolicy, PeakWindow } from '@/domain/entities/pricing-policy.entity';

// Weekly peak-hour schedule helpers shared by the pricing form, the version details and the week chart.
// Days are ISO numbers: 1 = Monday … 7 = Sunday (same as the backend).

export const MAX_PEAK_WINDOWS = 10;
export const WEEKDAYS = [1, 2, 3, 4, 5];
export const WEEKEND = [6, 7];
export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

export const DAY_SHORT: Record<number, string> = { 1: 'T2', 2: 'T3', 3: 'T4', 4: 'T5', 5: 'T6', 6: 'T7', 7: 'CN' };
export const DAY_LONG: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ nhật',
};

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const formatMultiplier = (value: number) => `×${value.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}`;

/** The schedule of a tariff; older backends only send the two legacy windows and the weekdays flag. */
export const effectivePeakWindows = (p: LotPricingPolicy): PeakWindow[] => {
  if (p.peakWindows) return p.peakWindows;
  const days = p.peakWeekdaysOnly === false ? ALL_DAYS : WEEKDAYS;
  const windows: PeakWindow[] = [{ start: p.peakStart ?? '07:00', end: p.peakEnd ?? '09:00', days }];
  // Without peakStart the backend predates dynamic pricing: its defaults include the evening window
  const second =
    p.peakStart === undefined ? { start: '17:00', end: '19:00' } : p.secondPeakStart && p.secondPeakEnd ? { start: p.secondPeakStart, end: p.secondPeakEnd } : null;
  if (second) windows.push({ ...second, days });
  return windows;
};

/** "T2 – T6", "T7, CN", "Cả tuần" (consecutive runs of 3 or more days become a range). */
export const formatDays = (days: number[]): string => {
  const sorted = [...new Set(days)].filter((d) => d >= 1 && d <= 7).sort((a, b) => a - b);
  if (sorted.length === 7) return 'Cả tuần';
  if (sorted.length === 0) return 'Chưa chọn ngày';
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    if (j - i >= 2) parts.push(`${DAY_SHORT[sorted[i]]} – ${DAY_SHORT[sorted[j]]}`);
    else for (let k = i; k <= j; k++) parts.push(DAY_SHORT[sorted[k]]);
    i = j + 1;
  }
  return parts.join(', ');
};

const formatWindowTime = (w: PeakWindow) => `${w.start} – ${w.end}${w.multiplier ? ` (${formatMultiplier(w.multiplier)})` : ''}`;

/** "T2 – T6: 07:00 – 09:00, 17:00 – 19:00; T7, CN: 10:00 – 22:00 (×1,4)"; windows with the same days are grouped. */
export const formatSchedule = (windows: PeakWindow[]): string => {
  if (windows.length === 0) return 'Không có giờ cao điểm';
  const groups = new Map<string, string[]>();
  for (const w of windows) {
    const key = formatDays(w.days);
    groups.set(key, [...(groups.get(key) ?? []), formatWindowTime(w)]);
  }
  return [...groups.entries()].map(([days, times]) => `${days}: ${times.join(', ')}`).join('; ');
};

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export interface WeekSegment {
  /** 1 = Monday … 7 = Sunday, the row the segment is drawn on. */
  day: number;
  /** Minutes from 00:00 (inclusive). */
  from: number;
  /** Minutes from 00:00 (exclusive), at most 1440. */
  to: number;
  multiplier: number;
  /** Index of the window in the schedule. */
  windowIndex: number;
}

/**
 * Segments to draw on a Monday-to-Sunday chart. A window crossing midnight draws its tail on the next day
 * (Sunday wraps to Monday). Windows with invalid times are skipped so the preview never breaks while typing.
 */
export const weekSegments = (windows: PeakWindow[], sharedMultiplier: number): WeekSegment[] => {
  const segments: WeekSegment[] = [];
  windows.forEach((w, windowIndex) => {
    if (!TIME_PATTERN.test(w.start) || !TIME_PATTERN.test(w.end) || w.start === w.end) return;
    const from = toMinutes(w.start);
    const to = toMinutes(w.end);
    const multiplier = w.multiplier ?? sharedMultiplier;
    for (const day of new Set(w.days)) {
      if (day < 1 || day > 7) continue;
      if (from < to) {
        segments.push({ day, from, to, multiplier, windowIndex });
      } else {
        segments.push({ day, from, to: 1440, multiplier, windowIndex });
        if (to > 0) segments.push({ day: (day % 7) + 1, from: 0, to, multiplier, windowIndex });
      }
    }
  });
  return segments;
};

/** The window that applies at a Vietnam weekday and time ("HH:mm"), highest multiplier first; null outside peak hours. */
export const activeWindowAt = (windows: PeakWindow[], day: number, time: string, sharedMultiplier: number) => {
  const minute = toMinutes(time);
  const matches = weekSegments(windows, sharedMultiplier).filter((s) => s.day === day && minute >= s.from && minute < s.to);
  if (matches.length === 0) return null;
  return matches.reduce((best, s) => (s.multiplier > best.multiplier ? s : best));
};

const DAY_IN_MESSAGE: Record<number, string> = { 1: 'thứ 2', 2: 'thứ 3', 3: 'thứ 4', 4: 'thứ 5', 5: 'thứ 6', 6: 'thứ 7', 7: 'chủ nhật' };
const pad = (n: number) => String(n).padStart(2, '0');
const clockText = (minute: number) => `${pad(Math.floor(minute / 60) % 24)}:${pad(minute % 60)}`;

/**
 * First two windows that share time on the same day, with the backend's message; null when none overlap.
 * Windows that only touch (17:00 – 19:00 and 19:00 – 23:00) are fine.
 */
export const findOverlap = (windows: PeakWindow[]): string | null => {
  const segments = weekSegments(windows, 1);
  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      const a = segments[i];
      const b = segments[j];
      if (a.windowIndex === b.windowIndex || a.day !== b.day) continue;
      const from = Math.max(a.from, b.from);
      const to = Math.min(a.to, b.to);
      if (from < to) {
        const [first, second] = a.windowIndex < b.windowIndex ? [a, b] : [b, a];
        return (
          `Khung giờ ${first.windowIndex + 1} và khung giờ ${second.windowIndex + 1} trùng nhau vào ${DAY_IN_MESSAGE[a.day]} ` +
          `(${clockText(from)} – ${clockText(to)}). Hãy tách giờ hoặc ngày để không chồng lên nhau.`
        );
      }
    }
  }
  return null;
};

/** Same schedule whatever the order of the windows (a missing multiplier equals null). */
export const sameSchedule = (a: PeakWindow[], b: PeakWindow[]) => {
  const key = (w: PeakWindow) => `${w.start}|${w.end}|${[...w.days].sort((x, y) => x - y).join(',')}|${w.multiplier ?? ''}`;
  const left = a.map(key).sort();
  const right = b.map(key).sort();
  return left.length === right.length && left.every((k, i) => k === right[i]);
};

// ── Form ──

export interface PeakWindowForm {
  /** Stable React key while rows are added and removed. */
  id: string;
  start: string;
  end: string;
  days: number[];
  /** Empty = shared peak multiplier. */
  multiplier: string;
}

let nextId = 0;
/** Stable React key of a form row; windows have no id of their own, and keys by index would mix rows on delete. */
export const newWindowId = () => `pw-${++nextId}`;

/** Saved windows → editable form rows (days sorted, empty multiplier = shared one). */
export const toWindowForms = (windows: PeakWindow[]): PeakWindowForm[] =>
  windows.map((w) => ({
    id: newWindowId(),
    start: w.start,
    end: w.end,
    days: [...w.days].sort((a, b) => a - b),
    multiplier: w.multiplier != null ? String(w.multiplier) : '',
  }));

/** A new row: a weekday evening window, the most common addition. */
export const blankWindow = (): PeakWindowForm => ({ id: newWindowId(), start: '17:00', end: '19:00', days: [...WEEKDAYS], multiplier: '' });

/**
 * Validates like the backend. Errors are keyed "peakWindows.{index}.{field}" (field: start, end, days, multiplier),
 * plus "peakWindows" for the whole list.
 */
/** Same precision as the backend (decimal(3,2)): what the manager types is what is charged. */
const MULTIPLIER_PATTERN = /^\d+([.,]\d{1,2})?$/;

/** Error key prefix of one form row. Keyed by row id, not index, so a message stays on its row when another is deleted. */
export const peakErrorKey = (id: string) => `peakWindows.${id}`;

/**
 * Backend validation keys → form keys: "peakWindows[2].start" points at the third row sent, i.e. forms[2].
 * Keys of other fields, and of rows no longer in the form, are returned as they are.
 */
export const mapServerPeakErrors = (errors: Record<string, string>, forms: PeakWindowForm[]): Record<string, string> =>
  Object.fromEntries(
    Object.entries(errors).map(([key, message]) => {
      const match = /^peakWindows\[(\d+)\]\.(\w+)$/i.exec(key);
      const row = match ? forms[Number(match[1])] : undefined;
      return [match && row ? `${peakErrorKey(row.id)}.${match[2].toLowerCase()}` : key, message];
    }),
  );

export const buildPeakWindows =(forms: PeakWindowForm[]): { windows?: PeakWindow[]; errors: Record<string, string> } => {
  const errors: Record<string, string> = {};
  if (forms.length > MAX_PEAK_WINDOWS) errors.peakWindows = `Tối đa ${MAX_PEAK_WINDOWS} khung giờ cao điểm.`;

  const windows = forms.map((f) => {
    const key = peakErrorKey(f.id);
    if (!TIME_PATTERN.test(f.start)) errors[`${key}.start`] = 'Giờ phải có dạng HH:mm, ví dụ 17:00.';
    if (!TIME_PATTERN.test(f.end)) errors[`${key}.end`] = 'Giờ phải có dạng HH:mm, ví dụ 19:00.';
    if (!errors[`${key}.start`] && !errors[`${key}.end`] && f.start === f.end) {
      errors[`${key}.end`] = 'Giờ bắt đầu và giờ kết thúc không được trùng nhau.';
    }
    if (f.days.length === 0) errors[`${key}.days`] = 'Chọn ít nhất một ngày.';

    let multiplier: number | null = null;
    const raw = f.multiplier.trim();
    if (raw) {
      const value = Number(raw.replace(',', '.'));
      if (!Number.isFinite(value) || value < 1 || value > 1.5) errors[`${key}.multiplier`] = 'Hệ số phải từ 1,0 đến 1,5.';
      else if (!MULTIPLIER_PATTERN.test(raw)) errors[`${key}.multiplier`] = 'Hệ số có tối đa 2 chữ số thập phân, ví dụ 1,25.';
      else multiplier = value;
    }
    return { start: f.start, end: f.end, days: [...f.days].sort((a, b) => a - b), multiplier };
  });

  if (Object.keys(errors).length === 0) {
    const overlap = findOverlap(windows);
    if (overlap) errors.peakWindows = overlap;
  }

  return Object.keys(errors).length > 0 ? { errors } : { windows, errors };
};
