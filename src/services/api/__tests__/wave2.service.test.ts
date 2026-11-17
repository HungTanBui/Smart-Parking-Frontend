import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  bookingService,
  getCancelRefundRule,
  isPaidBookingCancellable,
} from '../booking.service';
import { paymentService } from '../payment.service';
import { bookingApiClient, paymentApiClient } from '../apiClient';
import { BookingReservation } from '@/domain/entities/booking.entity';

const dto = {
  id: 'r1',
  reservationCode: 'RES-1',
  parkingLotId: 'lot-1',
  slotId: 's1',
  slotCode: 'A-01',
  plateNumber: '51H-123.45',
  startTime: '2026-11-20T02:00:00.000Z',
  endTime: '2026-11-20T04:00:00.000Z',
  status: 'Pending',
  totalAmount: 30000,
};

const booking = (startOffsetMs: number, now: number, over: Partial<BookingReservation> = {}): BookingReservation => {
  const d = new Date(now + startOffsetMs);
  const p = (n: number) => String(n).padStart(2, '0');
  return {
    id: 'b1',
    bookingCode: 'RES-1',
    lotId: 'l',
    slotCode: 'A',
    licensePlate: 'P',
    startDate: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    startTime: `${p(d.getHours())}:${p(d.getMinutes())}`,
    endDate: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    endTime: '23:59',
    totalFee: 1,
    status: 'confirmed',
    paymentStatus: 'paid',
    ...over,
  };
};

describe('wave 2 services', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('lookupReservations sends lotId and code, maps DTOs', async () => {
    const get = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({ success: true, message: '', data: [dto] });
    const res = await bookingService.lookupReservations('lot-1', { code: 'RES-1' });
    expect(get).toHaveBeenCalledWith('/reservations/lookup?lotId=lot-1&code=RES-1');
    expect(res[0].bookingCode).toBe('RES-1');
    expect(res[0].paymentStatus).toBe('unpaid');
  });

  it('lookupReservations by plate and empty data', async () => {
    const get = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({ success: true, message: '', data: undefined as never });
    expect(await bookingService.lookupReservations('lot-1', { plate: '51H-123.45' })).toEqual([]);
    expect(get.mock.calls[0][0]).toBe('/reservations/lookup?lotId=lot-1&plate=51H-123.45');
  });

  it('lookupReservations propagates API errors', async () => {
    vi.spyOn(bookingApiClient, 'get').mockRejectedValueOnce(new Error('FORBIDDEN'));
    await expect(bookingService.lookupReservations('l', { code: 'x' })).rejects.toThrow('FORBIDDEN');
  });

  it('recordCashPayment posts to /payments/cash', async () => {
    const req = { orderReferenceId: 'r1', paymentType: 'BookingDeposit' as const, amount: 30000, lotId: 'lot-1' };
    const post = vi.spyOn(paymentApiClient, 'post').mockResolvedValueOnce({ success: true, message: '', data: undefined });
    await paymentService.recordCashPayment(req);
    expect(post).toHaveBeenCalledWith('/payments/cash', req);
  });

  it('refund rule: 100% when more than 1h before start, 0% inside the last hour', () => {
    const now = Date.now();
    expect(getCancelRefundRule(booking(2 * 3600_000, now), now)).toEqual({ started: false, refundPercent: 100 });
    expect(getCancelRefundRule(booking(30 * 60_000, now), now).refundPercent).toBe(0);
    expect(getCancelRefundRule(booking(-5 * 60_000, now), now).started).toBe(true);
    expect(getCancelRefundRule({ ...booking(0, now), startDate: '' }, now)).toEqual({ started: false, refundPercent: 0 });
  });

  it('only paid future bookings are cancellable', () => {
    const now = Date.now();
    expect(isPaidBookingCancellable(booking(2 * 3600_000, now), now)).toBe(true);
    expect(isPaidBookingCancellable(booking(-60_000, now), now)).toBe(false);
    expect(isPaidBookingCancellable(booking(2 * 3600_000, now, { paymentStatus: 'unpaid', status: 'pending_payment' }), now)).toBe(false);
  });
});
