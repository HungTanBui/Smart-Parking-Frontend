import { bookingApiClient as apiClient } from './apiClient';
import { ParkingLotService } from './parking-lot.service';
import { ParkingSpotService, normalizeSlotStatus, normalizeSlotType } from './parking-spot.service';
import {
  BookingReservation,
  BookingStatus,
  CreateBookingDto,
  BookingHistoryFilter,
  BookingHistorySummary,
  PagedBookingResult,
} from '@/domain/entities/booking.entity';
import { LotPricingPolicy } from '@/domain/entities/pricing-policy.entity';
import { normalizeFeeBlocks, normalizePeakLines, type FeeBlock, type PeakLine } from './pricing.types';

/**
 * Slimmed bookable slot metadata returned directly as an unwrapped array
 * by GET /api/v1/reservations/availability.
 */
export interface BookableSlotDto {
  id: string;
  slotCode: string;
  floorNumber: number;
  zoneName: string;
  slotType: string;
}

/**
 * Raw booked reservation time interval returned by GET /api/v1/reservations/schedules.
 */
export interface SlotBookedIntervalDto {
  slotCode: string;
  startTime: string; // ISO 8601 UTC
  endTime: string;   // ISO 8601 UTC
}

/**
 * UI-ready booked schedule interval with pre-formatted local dates and times.
 */
export interface SlotBookedInterval {
  slotCode: string;
  normalizedSlotCode: string;
  startTime: string;
  endTime: string;
  startDate: string;
  startTimeLocal: string;
  endDate: string;
  endTimeLocal: string;
}

/**
 * Extracts a numeric floor index from a prefixed slot code when present
 * (e.g. "G-A01" / "0-A01" / "B1-A01" -> 0, "B2-A01" -> 1, "1-F03" / "F1-F03" -> 1).
 * Returns null for single-floor or unprefixed slot codes (e.g. "A-01", "D01", "EV-02").
 */
export function extractSlotFloorNumber(slotCode?: string | null): number | null {
  if (!slotCode) return null;
  const trimmed = slotCode.trim().toUpperCase();
  const match = trimmed.match(/^([A-Z]?\d+|G)-/);
  if (!match) return null;

  const prefix = match[1];
  if (prefix === 'G' || prefix === '0') return 0;
  if (prefix.startsWith('B')) {
    const basementLevel = Number(prefix.slice(1));
    return Number.isFinite(basementLevel) && basementLevel >= 1 ? basementLevel - 1 : null;
  }
  if (prefix.startsWith('F')) {
    const floorNum = Number(prefix.slice(1));
    return Number.isFinite(floorNum) ? floorNum : null;
  }
  const num = Number(prefix);
  return Number.isFinite(num) ? num : null;
}

/**
 * Normalizes a backend/frontend slot code (e.g. "G-A01", "1-F03", "B1-A01", "A-01", "A01")
 * into its compact uppercase visual code ("A01", "F03") for reliable cross-view matching.
 */
export function normalizeBookingSlotCode(slotCode?: string | null): string {
  if (!slotCode) return '';
  return slotCode
    .trim()
    .replace(/^(\d+|G|F\d+|B\d+)-/i, '')
    .replace(/[-\s]+/g, '')
    .toUpperCase();
}

/**
 * Returns whether a slot code follows the EV charging bay naming convention (e.g., "EV-01", "EV02", "G-EV01").
 */
export function isEvSlotCode(slotCode?: string | null): boolean {
  if (!slotCode) return false;
  return /^EV\d*/i.test(normalizeBookingSlotCode(slotCode));
}

/**
 * Checks whether a candidate backend slot code matches a selected map slot code
 * while honoring floor prefixes when the candidate encodes one.
 */
export function slotCodeMatchesTarget(
  candidateSlotCode?: string | null,
  targetSlotCode?: string | null,
  targetFloorNumber?: number | null
): boolean {
  const targetClean = normalizeBookingSlotCode(targetSlotCode);
  if (!targetClean || normalizeBookingSlotCode(candidateSlotCode) !== targetClean) {
    return false;
  }
  const candidateFloor = extractSlotFloorNumber(candidateSlotCode);
  if (
    candidateFloor !== null &&
    targetFloorNumber !== undefined &&
    targetFloorNumber !== null &&
    candidateFloor !== targetFloorNumber
  ) {
    return false;
  }
  return true;
}

/**
 * Unwraps array responses returned directly by simplified endpoints (or `{ data }` wrappers in legacy mocks).
 */
function unwrapArrayResponse<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  const wrapped = (payload as { data?: unknown } | null | undefined)?.data;
  return Array.isArray(wrapped) ? (wrapped as T[]) : [];
}

/**
 * Checks whether two half-open intervals [startA, endA) and [startB, endB) overlap.
 */
export function doTimeIntervalsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number
): boolean {
  if (!Number.isFinite(startA) || !Number.isFinite(endA) || !Number.isFinite(startB) || !Number.isFinite(endB)) {
    return false;
  }
  return startA < endB && endA > startB;
}

const GUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolves a lot code or GUID cleanly; returns null if resolution fails in optional schedule previews.
 */
async function tryResolveLotGuid(lotIdOrCode: string): Promise<string | null> {
  const trimmed = (lotIdOrCode || '').trim();
  if (!trimmed) return null;
  if (GUID_REGEX.test(trimmed)) return trimmed;
  if (typeof ParkingLotService?.resolveLotId === 'function') {
    try {
      const resolved = await ParkingLotService.resolveLotId(trimmed);
      return GUID_REGEX.test(resolved) ? resolved : null;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Backend DTO structure returned by SmartParking.Booking.API /api/v1/reservations
 */
export interface BackendReservationDto {
  id: string;
  reservationCode: string;
  parkingLotId: string;
  parkingLotName?: string | null;
  slotId: string;
  slotCode: string;
  plateNumber: string;
  vehicleType?: string | null;
  startTime: string; // ISO 8601 UTC string
  endTime: string; // ISO 8601 UTC string
  holdExpiresAt?: string | null;
  remainingHoldSeconds?: number;
  status: string; // "Pending" | "Confirmed" | "Cancelled" | "Expired" | "Completed"
  totalAmount: number;
  confirmedAt?: string | null;
  cancelledAt?: string | null;
  cancellationRefundPercent?: number | null;
  createdAt?: string | null;
  refundAmount?: number | null;
  refundChannel?: string | null;
  bookingType?: string; // "Hourly" | "Monthly"
  customerName?: string | null;
  customerPhone?: string | null;
  customerEmail?: string | null;
  peakSurcharge?: number | null; // peak surcharge already in totalAmount; null or missing = booked under the old rule
  peakMinutes?: number | null;
  originalAmount?: number | null;
  baseAmount?: number | null;
  overnightAmount?: number | null;
  voucherCode?: string | null;
  discountAmount?: number | null;
}

/**
 * Raw quote returned by GET /api/v1/reservations/quote.
 * The peak fields are optional so an older Booking API (without peak pricing) still maps.
 */
export interface BackendReservationQuoteDto {
  parkingLotId: string;
  startTime: string;
  endTime: string;
  bookingType?: string;
  totalAmount: number;
  totalHours?: number;
  hourlyRate?: number;
  baseAmount?: number | null;
  peakSurcharge?: number | null;
  overnightAmount?: number | null;
  peakMinutes?: number | null;
  overnightPeriods?: number | null;
  peakLines?: PeakLine[] | null;
  blocks?: FeeBlock[] | null;
}

/** Server-side price quote for a reservation; totalAmount is the amount the booking will charge. */
export interface ReservationQuote {
  parkingLotId: string;
  startTime: string;
  endTime: string;
  bookingType: 'hourly' | 'monthly';
  totalAmount: number;
  totalHours: number;
  hourlyRate: number;
  baseAmount: number;
  peakSurcharge: number;
  overnightAmount: number;
  peakMinutes: number;
  peakLines: PeakLine[];
  blocks: FeeBlock[];
}

export interface ExtendBookingQuote {
  reservationId: string;
  currentEndTime: string;
  newEndTime: string;
  extraMinutes: number;
  amountVnd: number;
  available: boolean;
  reason?: string | null;
}

export type BookingExtensionStatus = 'AwaitingPayment' | 'Paid' | 'PayAtExit';

export interface ExtendBookingRequest {
  newEndTime: string;
  payNow: boolean;
}

export interface BookingExtensionDto {
  id: string;
  reservationId: string;
  oldEndTime: string;
  newEndTime: string;
  amountVnd: number;
  payNow: boolean;
  status: BookingExtensionStatus;
}

const toFiniteNumber = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/**
 * Maps the quote DTO, defaulting the peak fields so a missing field never shows a surcharge.
 * The surcharge is taken as the server sent it: only the server knows the winning 15-minute mark.
 */
export function toReservationQuote(dto: BackendReservationQuoteDto): ReservationQuote {
  const totalAmount = toFiniteNumber(dto.totalAmount, 0);
  const peakSurcharge = Math.max(0, toFiniteNumber(dto.peakSurcharge, 0));
  const overnightAmount = Math.max(0, toFiniteNumber(dto.overnightAmount, 0));
  return {
    parkingLotId: dto.parkingLotId,
    startTime: dto.startTime,
    endTime: dto.endTime,
    bookingType: (dto.bookingType || '').toLowerCase() === 'monthly' ? 'monthly' : 'hourly',
    totalAmount,
    totalHours: toFiniteNumber(dto.totalHours, 0),
    hourlyRate: toFiniteNumber(dto.hourlyRate, 0),
    baseAmount: toFiniteNumber(dto.baseAmount, totalAmount - peakSurcharge - overnightAmount),
    peakSurcharge,
    overnightAmount,
    peakMinutes: Math.max(0, toFiniteNumber(dto.peakMinutes, 0)),
    // Lines only explain a surcharge that exists; a zero surcharge never shows a line.
    peakLines: peakSurcharge > 0 ? normalizePeakLines(dto.peakLines) : [],
    blocks: normalizeFeeBlocks(dto.blocks),
  };
}

/**
 * Splits an ISO 8601 UTC string into local date (YYYY-MM-DD) and local time (HH:mm)
 */
export function formatLocalDateTime(isoStr?: string | null): { date: string; time: string } {
  if (!isoStr) return { date: '', time: '' };
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return { date: '', time: '' };
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const h = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return { date: `${y}-${m}-${day}`, time: `${h}:${min}` };
  } catch {
    return { date: '', time: '' };
  }
}

/**
 * Maps Backend ReservationDto to Frontend BookingReservation model
 */
export function toBooking(dto: BackendReservationDto): BookingReservation {
  const start = formatLocalDateTime(dto.startTime);
  const end = formatLocalDateTime(dto.endTime);

  const rawStatus = (dto.status || '').trim().toLowerCase();
  let status: BookingStatus = 'pending_payment';
  let paymentStatus: 'unpaid' | 'paid' | 'refunded' = 'unpaid';
  let cancellationRefundPercent: number | null | undefined = dto.cancellationRefundPercent;

  if (
    rawStatus === 'pending' ||
    rawStatus === 'pending_payment' ||
    rawStatus === 'payment_pending' ||
    rawStatus === 'pendingpayment' ||
    rawStatus === 'paymentpending'
  ) {
    status = 'pending_payment';
    paymentStatus = 'unpaid';
  } else if (
    rawStatus === 'confirmed' ||
    rawStatus === 'parking_pending' ||
    rawStatus === 'parkingpending'
  ) {
    status = 'confirmed';
    paymentStatus = 'paid';
  } else if (rawStatus === 'cancelled' || rawStatus === 'canceled') {
    status = 'canceled';
    if (dto.confirmedAt) {
      let resolvedRefundPercent: number;
      if (typeof dto.cancellationRefundPercent === 'number') {
        resolvedRefundPercent = dto.cancellationRefundPercent;
      } else {
        const startMs = Date.parse(dto.startTime);
        const cancelledMs = dto.cancelledAt ? Date.parse(dto.cancelledAt) : Number.NaN;
        resolvedRefundPercent =
          Number.isFinite(startMs) && Number.isFinite(cancelledMs) && startMs - cancelledMs > ONE_HOUR_MS
            ? 100
            : 0;
      }
      paymentStatus = resolvedRefundPercent > 0 ? 'refunded' : 'paid';
      cancellationRefundPercent = resolvedRefundPercent;
    } else if ((dto.refundAmount ?? 0) > 0) {
      paymentStatus = 'refunded';
    } else {
      paymentStatus = 'unpaid';
    }
  } else if (rawStatus === 'expired') {
    if (dto.confirmedAt) {
      status = 'expired';
      paymentStatus = 'paid';
    } else {
      status = 'canceled';
      paymentStatus = (dto.refundAmount ?? 0) > 0 ? 'refunded' : 'unpaid';
    }
  } else if (rawStatus === 'completed') {
    status = 'expired';
    paymentStatus = 'paid';
  } else if (rawStatus === 'active') {
    status = 'active';
    paymentStatus = 'paid';
  }

  const isMonthly = (dto.bookingType || '').toLowerCase() === 'monthly';
  const normalizedVehicleType = (dto.vehicleType || '').trim().toLowerCase();
  const vehicleEngineType: 'gas/oil' | 'ev' | 'hybrid' | undefined =
    normalizedVehicleType === 'hybrid'
      ? 'hybrid'
      : normalizedVehicleType === 'ev'
        ? 'ev'
        : normalizedVehicleType === 'gas/oil'
          ? 'gas/oil'
          : undefined;

  return {
    id: dto.id,
    bookingCode: dto.reservationCode,
    lotId: dto.parkingLotId,
    lotName: dto.parkingLotName || undefined,
    slotCode: dto.slotCode,
    slotType: isEvSlotCode(dto.slotCode) ? 'ev' : 'standard',
    licensePlate: dto.plateNumber,
    isEvVehicle: normalizedVehicleType === 'ev' || normalizedVehicleType === 'hybrid' ? true : undefined,
    vehicleEngineType,
    startDate: start.date,
    startTime: start.time,
    endDate: end.date,
    endTime: end.time,
    startTimeIso: dto.startTime || undefined,
    endTimeIso: dto.endTime || undefined,
    durationHours: bookingService.calculateDurationHoursWithDates(
      start.date,
      start.time,
      end.date,
      end.time
    ),
    paymentExpiresAt: dto.holdExpiresAt || undefined,
    remainingSeconds: dto.remainingHoldSeconds ?? 0,
    status,
    paymentStatus,
    totalFee: dto.totalAmount,
    originalFee: typeof dto.originalAmount === 'number' && Number.isFinite(dto.originalAmount)
      ? Math.max(0, dto.originalAmount)
      : undefined,
    baseAmount: typeof dto.baseAmount === 'number' && Number.isFinite(dto.baseAmount)
      ? Math.max(0, dto.baseAmount)
      : undefined,
    overnightAmount: typeof dto.overnightAmount === 'number' && Number.isFinite(dto.overnightAmount)
      ? Math.max(0, dto.overnightAmount)
      : undefined,
    voucherCode: dto.voucherCode || undefined,
    discountAmount: typeof dto.discountAmount === 'number' && Number.isFinite(dto.discountAmount)
      ? Math.max(0, dto.discountAmount)
      : undefined,
    // null = booked before segmented pricing (no surcharge info): left undefined so nothing is shown.
    peakSurcharge: typeof dto.peakSurcharge === 'number' && Number.isFinite(dto.peakSurcharge)
      ? Math.max(0, dto.peakSurcharge)
      : undefined,
    peakMinutes: typeof dto.peakMinutes === 'number' && Number.isFinite(dto.peakMinutes)
      ? Math.max(0, dto.peakMinutes)
      : undefined,
    bookingType: isMonthly ? 'monthly' : 'hourly',
    createdAt: dto.createdAt || undefined,
    confirmedAt: dto.confirmedAt || undefined,
    customerName: dto.customerName || undefined,
    customerPhone: dto.customerPhone || undefined,
    customerEmail: dto.customerEmail || undefined,
    cancelledAt: dto.cancelledAt || undefined,
    cancellationRefundPercent,
    refundAmount: dto.refundAmount ?? null,
    refundChannel: dto.refundChannel ?? null,
  };
}

const parseWallClockDateTime = (date: string, time: string): number | null => {
  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeParts = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dateParts || !timeParts) return null;

  const [, yearText, monthText, dayText] = dateParts;
  const [, hourText, minuteText] = timeParts;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const dayStartMs = Date.UTC(year, month - 1, day);
  const parsedDate = new Date(dayStartMs);

  if (
    parsedDate.getUTCFullYear() !== year ||
    parsedDate.getUTCMonth() !== month - 1 ||
    parsedDate.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59
  ) {
    return null;
  }

  return dayStartMs + (hour * 60 + minute) * 60_000;
};

const countOvernightPeriods = (
  startDate?: string,
  startTime?: string,
  endDate?: string,
  endTime?: string,
  overnightStart = '22:00',
  overnightEnd = '06:00'
): number => {
  if (!startDate || !startTime || !endDate || !endTime) return 0;

  const startMs = parseWallClockDateTime(startDate, startTime);
  const endMs = parseWallClockDateTime(endDate, endTime);
  const overnightStartMs = parseWallClockDateTime('2000-01-01', overnightStart);
  const overnightEndMs = parseWallClockDateTime('2000-01-01', overnightEnd);
  if (startMs === null || endMs === null || endMs <= startMs) return 0;
  if (overnightStartMs === null || overnightEndMs === null) return 0;

  const millisecondsPerDay = 24 * 60 * 60 * 1000;
  const startOfDayMs = Date.UTC(
    Number(startDate.slice(0, 4)),
    Number(startDate.slice(5, 7)) - 1,
    Number(startDate.slice(8, 10))
  );
  const endOfDayMs = Date.UTC(
    Number(endDate.slice(0, 4)),
    Number(endDate.slice(5, 7)) - 1,
    Number(endDate.slice(8, 10))
  );
  const startMinuteOfDay = (overnightStartMs % millisecondsPerDay) / 60_000;
  const endMinuteOfDay = (overnightEndMs % millisecondsPerDay) / 60_000;
  const spansMidnight = startMinuteOfDay > endMinuteOfDay;
  let count = 0;

  for (let dayMs = startOfDayMs - millisecondsPerDay; dayMs <= endOfDayMs; dayMs += millisecondsPerDay) {
    const windowStartMs = dayMs + startMinuteOfDay * 60_000;
    const windowEndMs = dayMs + (spansMidnight ? millisecondsPerDay : 0) + endMinuteOfDay * 60_000;
    if (startMs < windowEndMs && endMs > windowStartMs) {
      count += 1;
    }
  }

  return count;
};

/**
 * Calculates a date string exactly 1 month later (YYYY-MM-DD)
 */
export const addOneMonth = (startDate: string): string => {
  try {
    const [y, m, d] = startDate.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    dateObj.setMonth(dateObj.getMonth() + 1);
    const ny = dateObj.getFullYear();
    const nm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const nd = String(dateObj.getDate()).padStart(2, '0');
    return `${ny}-${nm}-${nd}`;
  } catch {
    return startDate;
  }
};

/**
 * Calculates time range bounds (in ms) for a booking reservation
 */
export const getBookingTimeRangeMs = (item: {
  startDate?: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  startTimeIso?: string;
  endTimeIso?: string;
  date?: string;
}): { startMs: number; endMs: number; openMs: number } => {
  const parseDateTimeToMs = (dateStr?: string, timeStr?: string): number => {
    if (!dateStr) return NaN;
    const time = timeStr && timeStr.includes(':') ? timeStr : '00:00';
    const cleanDate = dateStr.trim();
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(cleanDate)) {
      const [d, m, y] = cleanDate.split('/');
      return new Date(`${y}-${m}-${d}T${time}:00`).getTime();
    }
    if (/^\d{2}\/\d{2}\/\d{2}$/.test(cleanDate)) {
      const [d, m, y] = cleanDate.split('/');
      return new Date(`20${y}-${m}-${d}T${time}:00`).getTime();
    }
    const isoDate = cleanDate.split('T')[0];
    return new Date(`${isoDate}T${time}:00`).getTime();
  };

  const isoStartMs = item.startTimeIso ? Date.parse(item.startTimeIso) : NaN;
  const isoEndMs = item.endTimeIso ? Date.parse(item.endTimeIso) : NaN;
  const startMs = Number.isFinite(isoStartMs)
    ? isoStartMs
    : parseDateTimeToMs(item.startDate || (item as any).date, item.startTime);
  const endMs = Number.isFinite(isoEndMs)
    ? isoEndMs
    : parseDateTimeToMs(item.endDate || item.startDate || (item as any).date, item.endTime);
  const openMs = isNaN(startMs) ? NaN : startMs - 10 * 60 * 1000; // 10 minutes before start time

  return { startMs, endMs, openMs };
};

/**
 * Returns the effective lifecycle status for history display:
 * - 'pending_payment': unpaid and within payment expiry countdown
 * - 'confirmed': payment confirmed, waiting for vehicle check-in ("Chờ gửi xe")
 * - 'active': vehicle has checked into the parking lot ("Đang hoạt động")
 * - 'expired': expired or finished paid booking (past end time)
 * - 'canceled': user canceled OR overdue/expired unpaid payment hold
 */
export const getEffectiveBookingStatus = (
  item: BookingReservation,
  nowMs = Date.now()
): BookingStatus => {
  if (item.status === 'canceled' || item.status === 'cancelled') {
    return 'canceled';
  }
  const expiresAtMs = item.paymentExpiresAt ? new Date(item.paymentExpiresAt).getTime() : 0;
  const isUnpaidExpired =
    item.paymentStatus === 'unpaid' &&
    (item.status === 'expired' || (expiresAtMs > 0 && expiresAtMs <= nowMs));
  if (isUnpaidExpired) {
    return 'canceled';
  }

  if (item.paymentStatus === 'unpaid' || item.status === 'pending_payment') {
    return 'pending_payment';
  }

  if (item.status === 'expired') {
    return 'expired';
  }

  if (item.status === 'active') {
    return 'active';
  }

  const { endMs } = getBookingTimeRangeMs(item);
  if (!isNaN(endMs) && nowMs > endMs) {
    return 'expired';
  }
  return 'confirmed';
};

const ONE_HOUR_MS = 60 * 60 * 1000;

/** Refund rule for cancelling a paid booking: 100% when more than 1 hour before start, else 0%. */
export const getCancelRefundRule = (
  item: BookingReservation,
  nowMs = Date.now()
): { started: boolean; refundPercent: 0 | 100 } => {
  const { startMs } = getBookingTimeRangeMs(item);
  if (isNaN(startMs)) return { started: false, refundPercent: 0 };
  return { started: nowMs >= startMs, refundPercent: startMs - nowMs > ONE_HOUR_MS ? 100 : 0 };
};

/** BE refuses a driver's cancel this close to start: check-in may already have matched the booking. */
const CANCEL_CUTOFF_MS = 15 * 60 * 1000;

/** A paid (confirmed) booking can be cancelled until 15 minutes before its start time. */
export const isPaidBookingCancellable = (item: BookingReservation, nowMs = Date.now()): boolean => {
  if (getEffectiveBookingStatus(item, nowMs) !== 'confirmed') return false;
  const { startMs } = getBookingTimeRangeMs(item);
  return !isNaN(startMs) && startMs - nowMs > CANCEL_CUTOFF_MS;
};

/**
 * Determines whether a cancelled booking was paid beforehand and whether it qualified for a refund
 * ('refunded' vs 'no_refund'). Returns null for unpaid bookings or non-cancelled bookings.
 */
export function getPaidCancellationRefundOutcome(
  item: BookingReservation
): 'refunded' | 'no_refund' | null {
  if (item.status !== 'canceled' && item.status !== 'cancelled') {
    return null;
  }
  const wasPaid =
    item.paymentStatus === 'refunded' ||
    item.paymentStatus === 'paid' ||
    Boolean(item.confirmedAt);
  if (!wasPaid) {
    return null;
  }
  if (
    item.paymentStatus === 'refunded' ||
    (typeof item.cancellationRefundPercent === 'number' && item.cancellationRefundPercent > 0)
  ) {
    return 'refunded';
  }
  if (item.cancellationRefundPercent === 0) {
    return 'no_refund';
  }
  if (item.cancelledAt) {
    const cancelledAtMs = Date.parse(item.cancelledAt);
    if (Number.isFinite(cancelledAtMs)) {
      return getCancelRefundRule(item, cancelledAtMs).refundPercent > 0 ? 'refunded' : 'no_refund';
    }
  }
  return 'no_refund';
}

export const bookingService = {
  /**
   * Tính toán thời lượng (giờ) giữa startTime và endTime trong cùng ngày
   */
  calculateDurationHours(startTime: string, endTime: string): number {
    const [startH, startM] = startTime.split(':').map(Number);
    const [endH, endM] = endTime.split(':').map(Number);
    if (Number.isNaN(startH) || Number.isNaN(endH)) return 0.25;

    let totalMinutes = endH * 60 + endM - (startH * 60 + startM);
    if (totalMinutes <= 0) totalMinutes = 15;
    return Math.max(0.25, Math.round((totalMinutes / 60) * 100) / 100);
  },

  /**
   * Tính toán thời lượng (giờ) đầy đủ giữa startDate + startTime và endDate + endTime
   */
  calculateDurationHoursWithDates(
    startDate: string,
    startTime: string,
    endDate: string,
    endTime: string
  ): number {
    try {
      const startMs = new Date(`${startDate}T${startTime}:00`).getTime();
      const endMs = new Date(`${endDate}T${endTime}:00`).getTime();
      if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
        return this.calculateDurationHours(startTime, endTime);
      }
      const diffMs = endMs - startMs;
      if (diffMs <= 0) return 0.25;
      const totalMinutes = Math.max(15, Math.round(diffMs / 60000));
      return Math.max(0.25, Math.round((totalMinutes / 60) * 100) / 100);
    } catch {
      return this.calculateDurationHours(startTime, endTime);
    }
  },

  /**
   * Tính toán tiền gửi xe tạm tính theo biểu phí bãi đỗ (LotPricingPolicy)
   */
  calculateFees(
    durationHours: number,
    _slotType: 'standard' | 'ev' = 'standard',
    pricing?: LotPricingPolicy | null,
    dateParams?: { startDate?: string; startTime?: string; endDate?: string; endTime?: string },
    bookingType: 'hourly' | 'monthly' = 'hourly'
  ): {
    estimatedParkingFee: number;
    overnightFee: number;
    totalFee: number;
    hourlyRate: number;
    isOvernightApplied: boolean;
    isGraceApplied: boolean;
  } {
    if (bookingType === 'monthly') {
      const monthlyFee = pricing?.monthlyFee && pricing.monthlyFee > 0 ? pricing.monthlyFee : 0;
      return {
        estimatedParkingFee: monthlyFee,
        overnightFee: 0,
        totalFee: monthlyFee,
        hourlyRate: 0,
        isOvernightApplied: false,
        isGraceApplied: false,
      };
    }

    // Reservation pricing is based on the lot tariff; the booking API does not apply EV multipliers or grace discounts.
    const hourlyRate = pricing?.hourlyPrice && pricing.hourlyPrice > 0 ? pricing.hourlyPrice : 10000;
    const { startDate, startTime, endDate, endTime } = dateParams ?? {};
    let durationFromDates: number | null = null;
    if (startDate && startTime && endDate && endTime) {
      const startMs = parseWallClockDateTime(startDate, startTime);
      const endMs = parseWallClockDateTime(endDate, endTime);
      if (startMs !== null && endMs !== null) {
        durationFromDates = (endMs - startMs) / 60_000;
      }
    }
    const rawMinutes = durationFromDates ?? durationHours * 60;
    const durationMinutes = Number.isFinite(rawMinutes) && rawMinutes > 0
      ? Math.max(1, Math.ceil(rawMinutes))
      : 0;
    const roundingMinutes = pricing?.roundingMinutes && pricing.roundingMinutes > 0 ? pricing.roundingMinutes : 15;
    const roundedMinutes = durationMinutes > 0
      ? Math.ceil(durationMinutes / roundingMinutes) * roundingMinutes
      : 0;
    const firstBlockMinutes = pricing?.firstBlockMinutes && pricing.firstBlockMinutes > 0 ? pricing.firstBlockMinutes : 90;
    const firstBlockPrice = pricing?.firstBlockPrice && pricing.firstBlockPrice > 0 ? pricing.firstBlockPrice : 30000;
    const extendedBlockMinutes = pricing?.extendedBlockMinutes && pricing.extendedBlockMinutes > 0
      ? pricing.extendedBlockMinutes
      : 720;
    const extendedBlockPrice = pricing?.extendedBlockPrice && pricing.extendedBlockPrice > 0
      ? pricing.extendedBlockPrice
      : 75000;

    let estimatedParkingFee = 0;
    if (roundedMinutes > 0 && roundedMinutes <= firstBlockMinutes) {
      estimatedParkingFee = firstBlockPrice;
    } else if (roundedMinutes <= 1440 && roundedMinutes > firstBlockMinutes) {
      const extraHours = Math.ceil((roundedMinutes - firstBlockMinutes) / 60);
      estimatedParkingFee = firstBlockPrice + extraHours * hourlyRate;
    } else if (roundedMinutes > 1440) {
      const fee24Hours = firstBlockPrice + Math.ceil((1440 - firstBlockMinutes) / 60) * hourlyRate;
      const extraBlocks = Math.ceil((roundedMinutes - 1440) / extendedBlockMinutes);
      estimatedParkingFee = fee24Hours + extraBlocks * extendedBlockPrice;
    }

    const overnightCount = countOvernightPeriods(
      dateParams?.startDate,
      dateParams?.startTime,
      dateParams?.endDate,
      dateParams?.endTime,
      pricing?.overnightStart || '22:00',
      pricing?.overnightEnd || '06:00'
    );
    const overnightFeePerPeriod = pricing?.overnightFee !== undefined && pricing.overnightFee >= 0
      ? pricing.overnightFee
      : 50000;
    const overnightFee = overnightFeePerPeriod * overnightCount;
    const isOvernightApplied = overnightCount > 0;
    const totalFee = estimatedParkingFee + overnightFee;

    return {
      estimatedParkingFee,
      overnightFee,
      totalFee,
      hourlyRate,
      isOvernightApplied,
      isGraceApplied: false,
    };
  },

  /**
   * 2.1 Tạo đơn đặt chỗ mới (POST /api/v1/reservations/pending)
   * Kiểm tra availability để lấy slotId và báo lỗi nếu ô đã bị người khác giữ
   */
  async createBooking(dto: CreateBookingDto, _userName?: string): Promise<BookingReservation> {
    const startDateStr = dto.startDate || dto.date;
    const startTimeStr = dto.startTime || '09:00';
    const rawEndDateStr = dto.endDate || startDateStr;
    const endTimeStr = dto.endTime || '12:00';

    const startLocal = new Date(`${startDateStr}T${startTimeStr}:00`);
    if (isNaN(startLocal.getTime())) {
      throw new Error('Thời gian bắt đầu đặt chỗ không hợp lệ.');
    }

    let endLocal = new Date(`${rawEndDateStr}T${endTimeStr}:00`);
    if (isNaN(endLocal.getTime()) || endLocal <= startLocal) {
      // Overnight or cross midnight booking: add 1 day
      endLocal = new Date(`${rawEndDateStr}T${endTimeStr}:00`);
      endLocal.setDate(endLocal.getDate() + 1);
    }

    const startTimeUtc = startLocal.toISOString();
    const endTimeUtc = endLocal.toISOString();

    const resolvedLotId = await ParkingLotService.resolveLotId(dto.lotId);

    // Resolve slotId via availability endpoint if not provided as Guid
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const explicitSlotId = dto.slotId?.trim();
    let resolvedSlotId: string | null =
      explicitSlotId && UUID_REGEX.test(explicitSlotId) ? explicitSlotId : null;

    if (!resolvedSlotId && dto.slotCode?.trim() && resolvedLotId) {
      const hasFloorFilter = typeof dto.floorNumber === 'number' && Number.isFinite(dto.floorNumber);
      const floorQuery = hasFloorFilter ? `&floor=${encodeURIComponent(String(dto.floorNumber))}` : '';
      const availRes = await apiClient.get<BookableSlotDto[] | { data?: BookableSlotDto[] }>(
        `/reservations/availability?lotId=${encodeURIComponent(resolvedLotId)}&startTime=${encodeURIComponent(startTimeUtc)}&endTime=${encodeURIComponent(endTimeUtc)}${floorQuery}`
      );
      const freeSlots = unwrapArrayResponse<BookableSlotDto>(availRes);
      const targetUpper = dto.slotCode.trim().toUpperCase();
      const targetCode = normalizeBookingSlotCode(dto.slotCode);
      const codeMatches = freeSlots.filter(
        (s) =>
          s.slotCode.trim().toUpperCase() === targetUpper ||
          normalizeBookingSlotCode(s.slotCode) === targetCode
      );
      const matches = hasFloorFilter
        ? codeMatches.filter((s) => typeof s.floorNumber !== 'number' || s.floorNumber === dto.floorNumber)
        : codeMatches;
      if (matches.length > 1) {
        throw new Error('Có nhiều ô trùng mã ở các tầng khác nhau. Vui lòng quay lại sơ đồ bãi để chọn đúng tầng và ô.');
      }
      if (matches.length === 0) {
        throw new Error('Ô này đã có người đặt trong khung giờ bạn chọn. Vui lòng chọn ô khác.');
      }
      resolvedSlotId = matches[0].id;
    }

    if (!resolvedSlotId && dto.slotCode?.trim()) {
      throw new Error('Không tìm thấy thông tin ô đỗ xe hợp lệ.');
    }

    const isMonthly = dto.bookingType === 'monthly';

    const requestBody = {
      parkingLotId: resolvedLotId,
      slotId: resolvedSlotId,
      plateNumber: dto.licensePlate.trim().toUpperCase(),
      vehicleType: dto.vehicleEngineType === 'hybrid' ? 'hybrid' : dto.isEvVehicle ? 'ev' : null,
      startTime: startTimeUtc,
      endTime: endTimeUtc,
      bookingType: isMonthly ? 'Monthly' : 'Hourly',
      ...(dto.voucherCode ? { voucherCode: dto.voucherCode, paymentMethod: dto.paymentMethod } : {}),
    };

    const res = await apiClient.post<BackendReservationDto>('/reservations/pending', requestBody);
    if (!res.data) {
      throw new Error(res.message || 'Không thể tạo đơn đặt chỗ.');
    }
    return toBooking(res.data);
  },

  /**
   * Server price quote (GET /api/v1/reservations/quote). The server total includes the peak surcharge,
   * so the page must prefer it over the local estimate. Returns null when the lot id cannot be resolved.
   */
  async getReservationQuote(
    lotId: string,
    startTimeUtc: string,
    endTimeUtc: string,
    bookingType: 'hourly' | 'monthly' = 'hourly',
    signal?: AbortSignal
  ): Promise<ReservationQuote | null> {
    const resolvedLotId = await tryResolveLotGuid(lotId);
    if (!resolvedLotId) return null;

    const params = new URLSearchParams({
      lotId: resolvedLotId,
      startTime: startTimeUtc,
      endTime: endTimeUtc,
      bookingType: bookingType === 'monthly' ? 'Monthly' : 'Hourly',
    });
    const res = await apiClient.get<BackendReservationQuoteDto>(
      `/reservations/quote?${params.toString()}`,
      signal ? { signal } : undefined
    );
    if (!res?.data || typeof res.data.totalAmount !== 'number') {
      throw new Error(res?.message || 'Không lấy được báo giá đặt chỗ.');
    }
    return toReservationQuote(res.data);
  },

  /**
   * 2.2 Lấy lịch sử đặt chỗ của tôi (GET /api/v1/reservations/mine)
   */
  async getMyBookings(filter: BookingHistoryFilter = {}): Promise<PagedBookingResult> {
    const query = new URLSearchParams();
    if (filter.page) query.set('page', String(filter.page));
    if (filter.pageSize) query.set('pageSize', String(filter.pageSize));

    // Status filter mapping aligned with BE lifecycle query values: Pending, Confirmed, Active, Cancelled, Expired
    if (filter.status && filter.status !== 'all') {
      const s = filter.status.toLowerCase();
      let beStatus: string | undefined;
      if (s === 'pending_payment' || s === 'pending') beStatus = 'Pending';
      else if (s === 'confirmed') beStatus = 'Confirmed';
      else if (s === 'active') beStatus = 'Active';
      else if (s === 'canceled' || s === 'cancelled') beStatus = 'Cancelled';
      else if (s === 'expired') beStatus = 'Expired';

      if (beStatus) {
        query.set('status', beStatus);
      }
    }
    if (filter.search && filter.search.trim()) {
      query.set('search', filter.search.trim());
    }

    const endpoint = `/reservations/mine${query.toString() ? `?${query.toString()}` : ''}`;
    const res = await apiClient.get<{
      items: BackendReservationDto[];
      page: number;
      pageSize: number;
      totalCount: number;
    }>(endpoint);

    if (!res.data) {
      return {
        items: [],
        totalCount: 0,
        page: filter.page || 1,
        pageSize: filter.pageSize || 10,
        totalPages: 0,
      };
    }

    const rawItems = res.data.items || [];
    const slotMetadataById = new Map<
      string,
      { floorNumber?: number; floorName?: string; status: string; slotType: 'standard' | 'ev' }
    >();
    const isPendingPaymentOnly = String(filter.status || '').toLowerCase() === 'pending_payment';
    const lotIds = isPendingPaymentOnly
      ? []
      : [...new Set(rawItems.map((item) => item.parkingLotId).filter(Boolean))];

    await Promise.all(
      lotIds.map(async (lotId) => {
        const [slots, floors] = await Promise.all([
          ParkingSpotService.getSlots(null, lotId),
          ParkingLotService.getPublicFloors(lotId),
        ]);
        const floorsById = new Map(floors.map((floor) => [floor.id, floor]));

        for (const slot of slots) {
          const floor = floorsById.get(slot.floorId);
          const isEvSlot = normalizeSlotType(slot.slotType) === 'ev' || isEvSlotCode(slot.slotCode);
          slotMetadataById.set(slot.id, {
            floorNumber: floor?.floorNumber,
            floorName: floor?.name,
            status: normalizeSlotStatus(slot.status),
            slotType: isEvSlot ? 'ev' : 'standard',
          });
        }
      })
    );

    const items = rawItems.map((dto) => {
      const booking = toBooking(dto);
      const slot = slotMetadataById.get(dto.slotId);
      if (!slot) return booking;

      const nowMs = Date.now();
      const startMs = Date.parse(dto.startTime);
      const endMs = Date.parse(dto.endTime);
      const inBookedWindow =
        Number.isFinite(startMs) && Number.isFinite(endMs)
          ? nowMs >= startMs && nowMs <= endMs
          : false;

      return {
        ...booking,
        floorNumber: slot.floorNumber,
        floorName: slot.floorName,
        slotType: slot.slotType,
        // An occupied slot only means "parked" while the booking is currently inside [startTime, endTime];
        // before startTime another car is on the slot, and after endTime the booking has expired.
        status: booking.status === 'confirmed' && slot.status === 'occupied' && inBookedWindow
          ? 'active'
          : booking.status,
      };
    });
    const totalCount = res.data.totalCount ?? 0;
    const page = res.data.page ?? filter.page ?? 1;
    const pageSize = res.data.pageSize ?? filter.pageSize ?? 10;
    const totalPages = Math.ceil(totalCount / pageSize);

    return {
      items,
      totalCount,
      page,
      pageSize,
      totalPages,
    };
  },

  /**
   * 2.2b Lấy thống kê tổng quan lịch sử đặt chỗ theo 5 trạng thái vòng đời (GET /api/v1/reservations/mine/summary)
   */
  async getMyBookingSummary(search?: string): Promise<BookingHistorySummary | null> {
    try {
      const query = new URLSearchParams();
      if (search && search.trim()) {
        query.set('search', search.trim());
      }
      const endpoint = `/reservations/mine/summary${query.toString() ? `?${query.toString()}` : ''}`;
      const res = await apiClient.get<BookingHistorySummary>(endpoint);
      return res.data ?? null;
    } catch {
      return null;
    }
  },

  /**
   * 2.3 Xem chi tiết đơn đặt chỗ (GET /api/v1/reservations/{id})
   */
  async getBookingById(id: string): Promise<BookingReservation | null> {
    try {
      const res = await apiClient.get<BackendReservationDto>(
        `/reservations/${encodeURIComponent(id)}`
      );
      return res.data ? toBooking(res.data) : null;
    } catch (err: any) {
      if (err?.status === 404) return null;
      throw err;
    }
  },

  /**
   * 2.4 Xác nhận thanh toán đặt chỗ (POST /api/v1/reservations/{id}/confirm-payment)
   * Không gửi body; Backend sẽ đối soát trực tiếp với Payment Service trước khi Confirm
   */
  async confirmPayment(bookingId: string): Promise<BookingReservation> {
    const res = await apiClient.post<BackendReservationDto>(
      `/reservations/${encodeURIComponent(bookingId)}/confirm-payment`
    );
    if (!res.data) {
      throw new Error(res.message || 'Không thể xác nhận thanh toán.');
    }
    return toBooking(res.data);
  },

  /**
   * 2.5 Hủy đơn đặt chỗ (PATCH /api/v1/reservations/{id}/cancel)
   */
  async cancelBooking(bookingId: string): Promise<BookingReservation> {
    const res = await apiClient.patch<BackendReservationDto>(
      `/reservations/${encodeURIComponent(bookingId)}/cancel`
    );
    if (!res.data) {
      throw new Error(res.message || 'Không thể hủy đơn đặt chỗ.');
    }
    return toBooking(res.data);
  },

  /**
   * Quote for extending a booking (GET /api/v1/reservations/{id}/extend-quote?newEndTime=...).
   */
  async getExtendQuote(
    reservationId: string,
    newEndTimeIso: string,
    signal?: AbortSignal
  ): Promise<ExtendBookingQuote> {
    const params = new URLSearchParams({ newEndTime: newEndTimeIso });
    const res = await apiClient.get<ExtendBookingQuote>(
      `/reservations/${encodeURIComponent(reservationId)}/extend-quote?${params.toString()}`,
      signal ? { signal } : undefined
    );
    if (res?.success === false || !res?.data) {
      throw new Error(res?.message || 'Không lấy được báo giá gia hạn.');
    }
    return {
      ...res.data,
      available: Boolean(res.data.available),
      reason: res.data.reason ?? null,
    };
  },

  /**
   * Extends a booking; the end time moves at once in both payment modes (POST /api/v1/reservations/{id}/extend).
   */
  async extendBooking(
    reservationId: string,
    payload: ExtendBookingRequest
  ): Promise<BookingExtensionDto> {
    const res = await apiClient.post<BookingExtensionDto>(
      `/reservations/${encodeURIComponent(reservationId)}/extend`,
      payload
    );
    if (res?.success === false || !res?.data) {
      throw new Error(res?.message || 'Không thể gia hạn đặt chỗ.');
    }
    return res.data;
  },

  /**
   * Confirms an extension after the wallet charge (POST /api/v1/reservations/{id}/extensions/{extensionId}/confirm-payment).
   */
  async confirmExtensionPayment(
    reservationId: string,
    extensionId: string
  ): Promise<BookingExtensionDto> {
    const res = await apiClient.post<BookingExtensionDto>(
      `/reservations/${encodeURIComponent(reservationId)}/extensions/${encodeURIComponent(extensionId)}/confirm-payment`
    );
    if (res?.success === false || !res?.data) {
      throw new Error(res?.message || 'Không thể xác nhận thanh toán gia hạn.');
    }
    return res.data;
  },

  /**
   * Staff lookup of Pending/Confirmed bookings at a lot (GET /api/v1/reservations/lookup), by code or plate.
   */
  async lookupReservations(
    lotId: string,
    query: { code?: string; plate?: string }
  ): Promise<BookingReservation[]> {
    const params = new URLSearchParams({ lotId });
    if (query.code) params.set('code', query.code);
    else if (query.plate) params.set('plate', query.plate);
    const res = await apiClient.get<BackendReservationDto[]>(`/reservations/lookup?${params.toString()}`);
    return (res.data || []).map(toBooking);
  },

  /** Lists reservations for the staff member's current duty lot. */
  async getStaffReservations(lotId: string, page: number, search: string, signal?: AbortSignal) {
    const params = new URLSearchParams({ lotId, page: String(page) });
    if (search.trim()) params.set('search', search.trim());
    const response = await apiClient.get<{
      items: BackendReservationDto[];
      totalCount: number;
      totalPages: number;
    }>(`/reservations/staff?${params.toString()}`, { signal });
    return response.data ?? null;
  },

  /**
   * 2.6 Kiểm tra danh sách ô trống khả dụng theo khung giờ (GET /api/v1/reservations/availability)
   */
  async getAvailability(
    lotId: string,
    startTimeUtc: string,
    endTimeUtc: string,
    floorNumber?: number
  ): Promise<BookableSlotDto[]> {
    const resolvedLotId = await tryResolveLotGuid(lotId);
    if (!resolvedLotId) return [];

    let url = `/reservations/availability?lotId=${encodeURIComponent(resolvedLotId)}&startTime=${encodeURIComponent(startTimeUtc)}&endTime=${encodeURIComponent(endTimeUtc)}`;
    if (floorNumber !== undefined) {
      url += `&floor=${floorNumber}`;
    }
    const res = await apiClient.get<BookableSlotDto[]>(url);
    return unwrapArrayResponse<BookableSlotDto>(res);
  },

  /**
   * 2.7 Lấy danh sách các khung giờ đã được đặt trước của các ô trong bãi (GET /api/v1/reservations/schedules)
   * Phục vụ hiển thị lịch bận theo khung giờ để khách hàng chủ động tránh trùng lịch.
   */
  async getSlotSchedules(
    lotId: string,
    fromUtc: string,
    toUtc: string,
    slotCode?: string
  ): Promise<SlotBookedInterval[]> {
    const resolvedLotId = await tryResolveLotGuid(lotId);
    if (!resolvedLotId) return [];

    const params = new URLSearchParams({
      lotId: resolvedLotId,
      from: fromUtc,
      to: toUtc,
    });
    if (slotCode && slotCode.trim()) {
      params.set('slotCode', slotCode.trim().toUpperCase());
    }

    const res = await apiClient.get<SlotBookedIntervalDto[]>(
      `/reservations/schedules?${params.toString()}`
    );
    const items = Array.isArray(res) ? res : [];

    return items.map((item) => {
      const startLocal = formatLocalDateTime(item.startTime);
      const endLocal = formatLocalDateTime(item.endTime);
      return {
        slotCode: item.slotCode,
        normalizedSlotCode: normalizeBookingSlotCode(item.slotCode),
        startTime: item.startTime,
        endTime: item.endTime,
        startDate: startLocal.date,
        startTimeLocal: startLocal.time,
        endDate: endLocal.date,
        endTimeLocal: endLocal.time,
      };
    });
  },
};
