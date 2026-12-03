// Fee parts shared by the Booking and Session APIs (same JSON names on both services).
// The peak surcharge is decided on the server (largest surcharge over the 15-minute marks), so the
// frontend only displays these lines and never recomputes the surcharge from the blocks.

// Only peak-hour lines exist since the occupancy surcharge was removed (25/11).
export type PeakLineKind = 'Peak';

export interface PeakLine {
  kind: PeakLineKind;
  label: string;                 // server Vietnamese label, FE may rebuild from the fields below
  start: string;                 // ISO UTC with Z
  end: string;
  scheduleStart: string | null;  // "HH:mm"
  scheduleEnd: string | null;
  minutes: number;
  multiplier: number;            // e.g. 1.2
  amount: number;                // VND; sum of lines === peakSurcharge
}

export type FeeBlockKind = 'FirstBlock' | 'Hourly' | 'Extended';

/** Block of the base fee only; the surcharge is shown through peakLines. */
export interface FeeBlock { kind: FeeBlockKind; start: string; end: string; minutes: number; price: number; }

/** One display row of a surcharge line. */
export interface PeakLineRow {
  key: string;
  label: string;
  amount: number;
}

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

const finite = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/**
 * Keeps the well-formed lines with a positive amount; anything an older or broken API sends becomes no line.
 * @param raw Value of the peakLines field, possibly missing.
 * @returns Lines safe to render.
 */
export const normalizePeakLines = (raw: unknown): PeakLine[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((line): line is PeakLine => {
      if (!line || typeof line !== 'object') return false;
      const kind = (line as PeakLine).kind;
      return kind === 'Peak' && finite((line as PeakLine).amount) > 0;
    })
    .map((line) => ({
      kind: line.kind,
      label: typeof line.label === 'string' ? line.label : '',
      start: typeof line.start === 'string' ? line.start : '',
      end: typeof line.end === 'string' ? line.end : '',
      scheduleStart: typeof line.scheduleStart === 'string' ? line.scheduleStart : null,
      scheduleEnd: typeof line.scheduleEnd === 'string' ? line.scheduleEnd : null,
      minutes: Math.max(0, finite(line.minutes)),
      multiplier: finite(line.multiplier, 1),
      amount: finite(line.amount),
    }));
};

/**
 * Keeps the well-formed base fee blocks.
 * @param raw Value of the blocks field, possibly missing.
 * @returns Blocks safe to render.
 */
export const normalizeFeeBlocks = (raw: unknown): FeeBlock[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((block): block is FeeBlock => {
      if (!block || typeof block !== 'object') return false;
      const kind = (block as FeeBlock).kind;
      return kind === 'FirstBlock' || kind === 'Hourly' || kind === 'Extended';
    })
    .map((block) => ({
      kind: block.kind,
      start: typeof block.start === 'string' ? block.start : '',
      end: typeof block.end === 'string' ? block.end : '',
      minutes: Math.max(0, finite(block.minutes)),
      price: Math.max(0, finite(block.price)),
    }));
};

/**
 * Whole percent of a multiplier, e.g. 1.2 -> 20.
 * @param multiplier Multiplier such as 1.2.
 * @returns Percent added on top of the normal price.
 */
export const surchargePercent = (multiplier: number): number => Math.round((multiplier - 1) * 100);

/**
 * "T2 23/11" of an ISO instant in Vietnam time, whatever the device time zone.
 * @param iso ISO UTC instant.
 * @returns Short day and date, or an empty text when unreadable.
 */
const vietnamDayText = (iso: string): string => {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return '';
  const vn = new Date(time + VIETNAM_OFFSET_MS);
  return `${DAY_SHORT[vn.getUTCDay()]} ${String(vn.getUTCDate()).padStart(2, '0')}/${String(vn.getUTCMonth() + 1).padStart(2, '0')}`;
};

/**
 * Customer wording of one surcharge line, e.g. "Phụ thu giờ cao điểm 17:00–19:00 (105 phút, +20%)".
 * @param line Line from the server.
 * @param withDay Adds the day of the occurrence, for stays that cross several days.
 * @returns Label without the amount.
 */
export const formatPeakLineLabel = (line: PeakLine, withDay = false): string => {
  const percent = surchargePercent(line.multiplier);
  const hours = line.scheduleStart && line.scheduleEnd ? ` ${line.scheduleStart}–${line.scheduleEnd}` : '';
  const day = withDay ? vietnamDayText(line.start) : '';
  return `Phụ thu giờ cao điểm${hours}${day ? ` ${day}` : ''} (${line.minutes} phút, +${percent}%)`;
};

/**
 * Display rows of the surcharge lines; the day is added when peak lines fall on more than one Vietnam date.
 * @param lines Normalized lines.
 * @returns Rows in server order.
 */
export const formatPeakLines = (lines: PeakLine[]): PeakLineRow[] => {
  const days = new Set(lines.filter((l) => l.kind === 'Peak').map((l) => vietnamDayText(l.start)));
  const withDay = days.size > 1;
  return lines.map((line, index) => ({
    key: `${line.kind}-${line.start}-${index}`,
    label: formatPeakLineLabel(line, withDay),
    amount: line.amount,
  }));
};

/** Formats a session penalty row label, e.g. "Phí phạt (×2 từ 14:30)". */
export const formatPenaltySurchargeLabel = (penaltyStartUtc?: string | null): string => {
  if (!penaltyStartUtc) return 'Phí phạt (×2)';
  const time = Date.parse(penaltyStartUtc);
  if (Number.isNaN(time)) return 'Phí phạt (×2)';
  const vn = new Date(time + VIETNAM_OFFSET_MS);
  const hh = String(vn.getUTCHours()).padStart(2, '0');
  const mm = String(vn.getUTCMinutes()).padStart(2, '0');
  return `Phí phạt (×2 từ ${hh}:${mm})`;
};
