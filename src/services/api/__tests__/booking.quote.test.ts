import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  bookingService,
  toBooking,
  toReservationQuote,
  type BackendReservationDto,
} from '../booking.service';
import { bookingApiClient } from '../apiClient';

const LOT_ID = '11111111-1111-1111-1111-111111111111';

const reservationDto = (overrides: Partial<BackendReservationDto> = {}): BackendReservationDto => ({
  id: 'reservation-1',
  reservationCode: 'RES-123456',
  parkingLotId: LOT_ID,
  slotId: 'slot-1',
  slotCode: 'A-01',
  plateNumber: '51H-123.45',
  startTime: '2026-11-20T10:00:00.000Z',
  endTime: '2026-11-20T12:00:00.000Z',
  status: 'Pending',
  totalAmount: 48000,
  ...overrides,
});

// Contract row #1: Monday 23/11 16:45–18:45 Vietnam time, window 17:00–19:00 ×1,2.
const peakLine = {
  kind: 'Peak' as const,
  label: 'Giờ cao điểm 17:00–19:00 (T2 23/11)',
  start: '2026-11-23T10:00:00Z',
  end: '2026-11-23T11:45:00Z',
  scheduleStart: '17:00',
  scheduleEnd: '19:00',
  minutes: 105,
  multiplier: 1.2,
  amount: 7000,
};

const quoteDto = {
  parkingLotId: LOT_ID,
  startTime: '2026-11-23T09:45:00Z',
  endTime: '2026-11-23T11:45:00Z',
  bookingType: 'Hourly',
  totalAmount: 47000,
  totalHours: 2,
  hourlyRate: 10000,
  baseAmount: 40000,
  peakSurcharge: 7000,
  overnightAmount: 0,
  peakMinutes: 105,
  overnightPeriods: 0,
  peakLines: [peakLine],
  blocks: [
    { kind: 'FirstBlock' as const, start: '2026-11-23T09:45:00Z', end: '2026-11-23T11:15:00Z', minutes: 90, price: 30000 },
    { kind: 'Hourly' as const, start: '2026-11-23T11:15:00Z', end: '2026-11-23T11:45:00Z', minutes: 30, price: 10000 },
  ],
};

describe('booking quote and time-segmented peak surcharge mapping', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('maps a quote with the surcharge, its lines and the base fee blocks', () => {
    const quote = toReservationQuote(quoteDto);

    expect(quote).toMatchObject({
      bookingType: 'hourly',
      totalAmount: 47000,
      baseAmount: 40000,
      peakSurcharge: 7000,
      overnightAmount: 0,
      peakMinutes: 105,
    });
    expect(quote.peakLines).toEqual([peakLine]);
    expect(quote.blocks).toHaveLength(2);
    expect(quote.blocks[0]).toMatchObject({ kind: 'FirstBlock', minutes: 90, price: 30000 });
    expect(quote).not.toHaveProperty('dynamicMultiplier');
  });

  it('defaults missing peak fields to no surcharge (older Booking API)', () => {
    const quote = toReservationQuote({
      parkingLotId: LOT_ID,
      startTime: '2026-11-20T10:00:00Z',
      endTime: '2026-11-20T12:00:00Z',
      bookingType: 'Hourly',
      totalAmount: 40000,
      totalHours: 2,
      hourlyRate: 10000,
    });

    expect(quote.peakSurcharge).toBe(0);
    expect(quote.peakMinutes).toBe(0);
    expect(quote.overnightAmount).toBe(0);
    expect(quote.baseAmount).toBe(40000);
    expect(quote.peakLines).toEqual([]);
    expect(quote.blocks).toEqual([]);
  });

  it('shows no line when the surcharge is zero, and drops malformed lines', () => {
    const zero = toReservationQuote({ ...quoteDto, totalAmount: 40000, peakSurcharge: 0 });
    expect(zero.peakLines).toEqual([]);

    const malformed = toReservationQuote({
      ...quoteDto,
      peakLines: [
        peakLine,
        { ...peakLine, kind: 'Unknown' as never },
        { ...peakLine, amount: 0 },
        null as never,
      ],
      blocks: [{ kind: 'Weird' as never, start: '', end: '', minutes: 1, price: 1 }],
    });
    expect(malformed.peakLines).toEqual([peakLine]);
    expect(malformed.blocks).toEqual([]);
  });

  it('never shows a negative surcharge', () => {
    const quote = toReservationQuote({ ...quoteDto, peakSurcharge: -5000, peakLines: null });
    expect(quote.peakSurcharge).toBe(0);
    expect(quote.peakLines).toEqual([]);
  });

  it('calls GET /reservations/quote with the resolved lot id and maps the response', async () => {
    const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValue({
      success: true,
      data: quoteDto,
    } as any);
    const controller = new AbortController();

    const quote = await bookingService.getReservationQuote(
      LOT_ID,
      '2026-11-23T09:45:00.000Z',
      '2026-11-23T11:45:00.000Z',
      'hourly',
      controller.signal
    );

    const [url, options] = getSpy.mock.calls[0];
    expect(url).toMatch(/^\/reservations\/quote\?/);
    const params = new URLSearchParams(String(url).split('?')[1]);
    expect(params.get('lotId')).toBe(LOT_ID);
    expect(params.get('startTime')).toBe('2026-11-23T09:45:00.000Z');
    expect(params.get('endTime')).toBe('2026-11-23T11:45:00.000Z');
    expect(params.get('bookingType')).toBe('Hourly');
    expect(options).toEqual({ signal: controller.signal });
    expect(quote?.totalAmount).toBe(47000);
    expect(quote?.peakSurcharge).toBe(7000);
    expect(quote?.peakLines).toHaveLength(1);
  });

  it('returns null without calling the API when the lot id cannot be resolved', async () => {
    const getSpy = vi.spyOn(bookingApiClient, 'get');

    const quote = await bookingService.getReservationQuote('', 'a', 'b', 'hourly');

    expect(quote).toBeNull();
    expect(getSpy).not.toHaveBeenCalled();
  });

  it('throws when the quote response has no data', async () => {
    vi.spyOn(bookingApiClient, 'get').mockResolvedValue({ success: false, message: 'Bãi không tồn tại' } as any);

    await expect(
      bookingService.getReservationQuote(LOT_ID, '2026-11-20T10:00:00Z', '2026-11-20T12:00:00Z')
    ).rejects.toThrow('Bãi không tồn tại');
  });

  it('maps peakSurcharge and peakMinutes on reservations', () => {
    const peak = toBooking(reservationDto({ peakSurcharge: 8000, peakMinutes: 120 }));
    expect(peak.peakSurcharge).toBe(8000);
    expect(peak.peakMinutes).toBe(120);
    expect(toBooking(reservationDto({ peakSurcharge: 0, peakMinutes: 0 })).peakSurcharge).toBe(0);
    expect(toBooking(reservationDto({ peakSurcharge: -1 })).peakSurcharge).toBe(0);
  });

  it('keeps no surcharge info for an old booking (null) or an older API (missing)', () => {
    const old = toBooking(reservationDto({ peakSurcharge: null, peakMinutes: null }));
    expect(old.peakSurcharge).toBeUndefined();
    expect(old.peakMinutes).toBeUndefined();
    expect(toBooking(reservationDto()).peakSurcharge).toBeUndefined();
  });
});
