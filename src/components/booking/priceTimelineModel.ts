import type { FeeBlock, PeakLine } from '@/services/api/pricing.types';

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

/** A run of consecutive billing blocks with the same kind, price and peak windows. */
export interface TimelineSegment {
  key: string;
  start: number;
  end: number;
  label: string;
  amount: number;
  isPeak: boolean;
  /** Peak lines shown under this segment; each line is listed once, under the first segment it touches. */
  peakLines: PeakLine[];
}

/** Everything the timeline renders; null when the server data cannot be split safely. */
export interface PriceTimelineModel {
  start: number;
  end: number;
  segments: TimelineSegment[];
  /** Peak ranges for the colour bar, clipped to the stay. */
  peakRanges: { start: number; end: number }[];
  occupancyLines: PeakLine[];
  overnightAmount: number;
  multiDay: boolean;
}

interface BuildInput {
  blocks: FeeBlock[];
  peakLines: PeakLine[];
  baseAmount: number;
  peakSurcharge: number;
  overnightAmount: number;
  /** Real end of the stay; the last block may run past it because of rounding. */
  stayEnd?: number;
}

const toMs = (iso: string) => Date.parse(iso);
const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && bStart < aEnd;
const vnDate = (ms: number) => new Date(ms + VIETNAM_OFFSET_MS);
const pad = (n: number) => String(n).padStart(2, '0');
const vnDayKey = (ms: number) => {
  const d = vnDate(ms);
  return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
};

/**
 * Formats an instant as Vietnam time, with the day when the stay spans several days.
 * @param ms Instant in epoch milliseconds.
 * @param withDay Whether to prefix the date.
 * @returns e.g. "17:00" or "24/11 17:00".
 */
export const formatTimelineTime = (ms: number, withDay: boolean): string => {
  const d = vnDate(ms);
  const time = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  return withDay ? `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)} ${time}` : time;
};

const groupLabel = (kind: FeeBlock['kind'], count: number, unitPrice: number, minutes: number): string => {
  if (kind === 'FirstBlock') return `${minutes} phút đầu`;
  const unit = unitPrice.toLocaleString('vi-VN');
  if (kind === 'Extended') return `${count} khối 12 giờ × ${unit}`;
  return `${count} giờ × ${unit}`;
};

/**
 * Splits the server's billing blocks into time segments for display. Only server numbers are used, so the
 * segments always add up to the quoted total; when they would not (old API, missing blocks), null is returned.
 * @param input Server blocks, surcharge lines and amounts of one quote.
 * @returns The timeline model, or null when it cannot be shown.
 */
export const buildPriceTimeline = ({
  blocks, peakLines, baseAmount, peakSurcharge, overnightAmount, stayEnd,
}: BuildInput): PriceTimelineModel | null => {
  const sorted = blocks
    .map((b) => ({ ...b, s: toMs(b.start), e: toMs(b.end) }))
    .filter((b) => Number.isFinite(b.s) && Number.isFinite(b.e) && b.e > b.s)
    .sort((a, b) => a.s - b.s);
  if (sorted.length === 0 || sorted.length !== blocks.length) return null;
  if (sorted.reduce((sum, b) => sum + b.price, 0) !== baseAmount) return null;
  if (peakLines.reduce((sum, l) => sum + l.amount, 0) !== peakSurcharge) return null;

  const start = sorted[0].s;
  const lastEnd = sorted[sorted.length - 1].e;
  const end = stayEnd && Number.isFinite(stayEnd) && stayEnd > start ? Math.min(lastEnd, stayEnd) : lastEnd;

  const peaks = peakLines
    .filter((l) => l.kind === 'Peak')
    .map((l) => ({ line: l, s: toMs(l.start), e: toMs(l.end) }))
    .filter((p) => Number.isFinite(p.s) && Number.isFinite(p.e) && p.e > p.s);
  if (peaks.length !== peakLines.filter((l) => l.kind === 'Peak').length) return null;

  const segments: TimelineSegment[] = [];
  const placed = new Set<PeakLine>();
  let current: { kind: FeeBlock['kind']; price: number; peakKey: string; s: number; e: number; count: number; minutes: number } | null = null;

  const flush = () => {
    if (!current) return;
    const segStart = current.s;
    const segEnd = Math.min(current.e, end);
    const touching = peaks.filter((p) => overlaps(segStart, current!.e, p.s, p.e) && !placed.has(p.line)).map((p) => p.line);
    touching.forEach((l) => placed.add(l));
    segments.push({
      key: `${current.kind}-${segStart}`,
      start: segStart,
      end: segEnd,
      label: groupLabel(current.kind, current.count, current.price, current.minutes),
      amount: current.price * current.count,
      isPeak: current.peakKey !== '',
      peakLines: touching,
    });
    current = null;
  };

  sorted.forEach((b, index) => {
    const peakKey = peaks.map((p, i) => (overlaps(b.s, b.e, p.s, p.e) ? i : -1)).filter((i) => i >= 0).join(',');
    const canMerge = current && b.kind !== 'FirstBlock' && current.kind === b.kind && current.price === b.price
      && current.peakKey === peakKey && current.e === b.s;
    if (canMerge && current) {
      current.e = b.e;
      current.count += 1;
      current.minutes += b.minutes;
    } else {
      flush();
      current = { kind: b.kind, price: b.price, peakKey, s: b.s, e: b.e, count: 1, minutes: b.minutes };
    }
    if (index === sorted.length - 1) flush();
  });

  // A line no segment touched (should not happen) would make the rows miss part of the total.
  if (peaks.some((p) => !placed.has(p.line))) return null;

  return {
    start,
    end,
    segments,
    peakRanges: peaks.map((p) => ({ start: Math.max(p.s, start), end: Math.min(p.e, end) })).filter((r) => r.end > r.start),
    occupancyLines: peakLines.filter((l) => l.kind === 'Occupancy'),
    overnightAmount,
    multiDay: vnDayKey(start) !== vnDayKey(end),
  };
};
