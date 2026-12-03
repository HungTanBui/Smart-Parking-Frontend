import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  bookingService,
  getEffectiveBookingStatus,
  getPaidCancellationRefundOutcome,
  isEvSlotCode,
  addOneMonth,
  BackendReservationDto,
  toBooking,
  normalizeBookingSlotCode,
  extractSlotFloorNumber,
  slotCodeMatchesTarget,
  doTimeIntervalsOverlap,
  formatLocalDateTime,
  getBookingTimeRangeMs,
  getCancelRefundRule,
  isPaidBookingCancellable,
} from '../booking.service';
import { ParkingLotService } from '../parking-lot.service';
import { resolveEffectiveSlotData, setSlotOverrideKeys } from '@/utils/slotTimeOverride';
import { bookingApiClient, parkingApiClient } from '../apiClient';

  describe('bookingService (Backend API Client & Domain Utilities)', () => {
    beforeEach(() => {
      vi.restoreAllMocks();
    });

    describe('Pure Domain & Fee Calculations', () => {
      it('maps reservation dates to the booked duration in hours', () => {
        const booking = toBooking({
          id: 'reservation-1',
          reservationCode: 'RES-123456',
          parkingLotId: 'lot-1',
          slotId: 'slot-1',
          slotCode: 'A-01',
          plateNumber: '51H-123.45',
          startTime: '2026-11-09T02:00:00.000Z',
          endTime: '2026-11-09T05:00:00.000Z',
          status: 'Confirmed',
          totalAmount: 75000,
        });

        expect(booking.durationHours).toBe(3);
      });

      it('calculates duration in hours correctly', () => {
        expect(bookingService.calculateDurationHours('08:00', '10:00')).toBe(2);
        expect(bookingService.calculateDurationHours('08:00', '09:30')).toBe(1.5);
        expect(bookingService.calculateDurationHours('08:00', '08:30')).toBe(0.5);
        expect(bookingService.calculateDurationHours('08:00', '08:15')).toBe(0.25);
        expect(bookingService.calculateDurationHours('10:00', '08:00')).toBe(0.25); // fallback min 15m (0.25h)
      });

        it('calculates duration across date boundaries correctly', () => {
          const dur = bookingService.calculateDurationHoursWithDates(
            '2026-11-05',
            '22:00',
            '2026-11-06',
            '06:00'
          );
          expect(dur).toBe(8);
        });

        it('calculates a 3-hour booking using the first-block tariff and extra hourly price', () => {
          const pricing = {
            id: 'lot-pricing',
            parkingLotId: 'lot-1',
            version: 1,
            effectiveFrom: '2026-01-01T00:00:00Z',
            graceMinutes: 15,
            roundingMinutes: 15,
            firstBlockMinutes: 90,
            firstBlockPrice: 30000,
            hourlyPrice: 10000,
            extendedBlockMinutes: 720,
            extendedBlockPrice: 75000,
            overnightFee: 50000,
            overnightStart: '22:00',
            overnightEnd: '06:00',
            monthlyFee: 1600000,
            maxDynamicMultiplier: 1.5,
          };

          const fees = bookingService.calculateFees(3, 'standard', pricing, {
            startDate: '2026-11-13',
            startTime: '10:00',
            endDate: '2026-11-13',
            endTime: '13:00',
          });

          expect(fees.estimatedParkingFee).toBe(50000);
          expect(fees.totalFee).toBe(50000);
          expect(bookingService.calculateFees(1.5, 'standard', pricing).totalFee).toBe(30000);
        });

        it('calculates fees for standard and EV slots using the booking API tariff', () => {
          const standardFees = bookingService.calculateFees(3, 'standard');
          expect(standardFees.estimatedParkingFee).toBe(50000); // 90m first block + 2 extra hours
          expect(standardFees.totalFee).toBe(50000);
          expect(standardFees).not.toHaveProperty('reservationFee');

        const evFees = bookingService.calculateFees(2, 'ev');
        expect(evFees.estimatedParkingFee).toBe(40000);
        expect(evFees.totalFee).toBe(40000);
        expect(evFees).not.toHaveProperty('reservationFee');

          const monthlyCustomPricing = {
            id: 'p-monthly',
            parkingLotId: 'lot-1',
            version: 1,
            effectiveFrom: '2026-01-01T00:00:00Z',
            graceMinutes: 15,
            roundingMinutes: 15,
            firstBlockMinutes: 90,
            firstBlockPrice: 30000,
            hourlyPrice: 10000,
            extendedBlockMinutes: 720,
            extendedBlockPrice: 75000,
            overnightFee: 50000,
            overnightStart: '22:00',
            overnightEnd: '06:00',
            monthlyFee: 1850000,
            maxDynamicMultiplier: 1.5,
          };
          const monthlyFees = bookingService.calculateFees(720, 'standard', monthlyCustomPricing, undefined, 'monthly');
          expect(monthlyFees.totalFee).toBe(1850000);
          expect(monthlyFees.estimatedParkingFee).toBe(1850000);
          expect(monthlyFees).not.toHaveProperty('reservationFee');

          // Without a valid configured monthly fee, calculateFees does not fabricate 1,600,000 VND.
          const missingMonthlyFees = bookingService.calculateFees(720, 'standard', null, undefined, 'monthly');
          expect(missingMonthlyFees.totalFee).toBe(0);
          expect(missingMonthlyFees.estimatedParkingFee).toBe(0);
        });

        it('calculates fees responsively based on custom LotPricingPolicy and overnight surcharge', () => {
          const customPolicy = {
            id: 'custom-p1',
            parkingLotId: 'lot-1',
            version: 1,
            effectiveFrom: '2026-01-01T00:00:00Z',
            graceMinutes: 15,
            roundingMinutes: 15,
            firstBlockMinutes: 60,
            firstBlockPrice: 25000,
            hourlyPrice: 25000,
            extendedBlockMinutes: 720,
            extendedBlockPrice: 80000,
            overnightFee: 60000,
            overnightStart: '22:00',
            overnightEnd: '06:00',
            monthlyFee: 1800000,
            maxDynamicMultiplier: 1.5,
          };

          // 2 hours: 25.000 VND first hour + 25.000 VND for the extra hour.
          const customStandard = bookingService.calculateFees(2, 'standard', customPolicy);
          expect(customStandard.hourlyRate).toBe(25000);
          expect(customStandard.estimatedParkingFee).toBe(50000);
          expect(customStandard.totalFee).toBe(50000);

          // The booking API applies the first block even when a booking is shorter than the grace period.
          const shortBooking = bookingService.calculateFees(0.25, 'standard', customPolicy);
          expect(shortBooking.isGraceApplied).toBe(false);
          expect(shortBooking.estimatedParkingFee).toBe(25000);
          expect(shortBooking.totalFee).toBe(25000);

          // Overnight parking (22:00 to 06:00 next day) includes overnight surcharge
          const overnightParking = bookingService.calculateFees(8, 'standard', customPolicy, {
            startDate: '2026-11-03',
            startTime: '22:00',
            endDate: '2026-11-04',
            endTime: '06:00',
          });
          expect(overnightParking.isOvernightApplied).toBe(true);
          expect(overnightParking.overnightFee).toBe(60000);
          expect(overnightParking.totalFee).toBe(8 * 25000 + 60000);
        });

          it('calculates 1 month date addition accurately', () => {
          expect(addOneMonth('2026-11-05')).toBe('2026-12-05');
          expect(addOneMonth('2026-12-31')).toBe('2027-01-31');
        });

    it('evaluates effective booking status correctly across the 4 lifecycle types', () => {
      // 1. Canceled (explicit cancellation or overdue payment)
      const bCancelled = {
        status: 'canceled',
        paymentStatus: 'unpaid',
        paymentExpiresAt: '2026-11-05T08:00:00Z',
        startDate: '2026-11-05',
        startTime: '09:00',
        endTime: '12:00',
      } as any;
      expect(getEffectiveBookingStatus(bCancelled)).toBe('canceled');

      // Also handles legacy 'cancelled' (2 'l')
      expect(getEffectiveBookingStatus({ ...bCancelled, status: 'cancelled' })).toBe('canceled');

      const bOverdueUnpaid = {
        status: 'pending_payment',
        paymentStatus: 'unpaid',
        paymentExpiresAt: '2026-11-05T08:00:00.000Z',
        startDate: '2026-11-05',
        startTime: '09:00',
        endTime: '12:00',
      } as any;
      expect(getEffectiveBookingStatus(bOverdueUnpaid, new Date('2026-11-05T08:15:00.000Z').getTime())).toBe('canceled');

        // 2. Confirmed: paid, but before 10m window (e.g. at 08:30 for 09:00 start)
        const bPaid = {
          status: 'confirmed',
          paymentStatus: 'paid',
          startDate: '2026-11-05',
          endDate: '2026-11-05',
          startTime: '09:00',
          endTime: '12:00',
        } as any;
        const timeAt0830 = new Date(2026, 10, 5, 8, 30).getTime();
        expect(getEffectiveBookingStatus(bPaid, timeAt0830)).toBe('confirmed');

        // Paid bookings stay confirmed ("Chờ gửi xe") until vehicle checks into the lot (status === 'active').
        const timeAt0852 = new Date(2026, 10, 5, 8, 52).getTime();
        expect(getEffectiveBookingStatus(bPaid, timeAt0852)).toBe('confirmed');

        const timeAt1130 = new Date(2026, 10, 5, 11, 30).getTime();
        expect(getEffectiveBookingStatus(bPaid, timeAt1130)).toBe('confirmed');
        expect(getEffectiveBookingStatus({ ...bPaid, status: 'active' }, timeAt1130)).toBe('active');

        // Unchecked-in paid booking switches to expired once past its planned end time.
        expect(getEffectiveBookingStatus(
          bPaid,
          new Date(2026, 10, 5, 12, 5).getTime()
        )).toBe('expired');

        // Checked-in active booking stays active even after planned end time until vehicle checks out.
        expect(getEffectiveBookingStatus(
          { ...bPaid, status: 'active' },
          new Date(2026, 10, 5, 12, 5).getTime()
        )).toBe('active');

        // Unpaid BE 'expired' resolves to 'canceled' ([Đã hủy]).
        expect(getEffectiveBookingStatus(
          { ...bPaid, status: 'expired', paymentStatus: 'unpaid' },
          new Date(2026, 10, 5, 12, 5).getTime()
        )).toBe('canceled');

        // Paid 'expired' resolves to 'expired' ([Hết hạn]).
        expect(getEffectiveBookingStatus(
          { ...bPaid, status: 'expired', paymentStatus: 'paid' },
          new Date(2026, 10, 5, 12, 5).getTime()
        )).toBe('expired');

        // An unchecked-in paid booking expires after its planned end time.
        const timeAt1205 = new Date(2026, 10, 5, 12, 5).getTime();
        expect(getEffectiveBookingStatus(bPaid, timeAt1205)).toBe('expired');
      });

      it('maps canonical BE lifecycle statuses (Active, paid Expired, unpaid Expired) and ISO timestamps in toBooking', () => {
        const base = {
          id: 'res-base',
          reservationCode: 'RES-999',
          parkingLotId: 'lot-1',
          slotId: 'slot-1',
          slotCode: 'A-01',
          plateNumber: '51H-123.45',
          startTime: '2026-11-20T02:00:00Z',
          endTime: '2026-11-20T05:00:00Z',
          totalAmount: 50000,
        };

        const activeBooking = toBooking({ ...base, status: 'Active', confirmedAt: '2026-11-20T01:00:00Z' });
        expect(activeBooking.status).toBe('active');
        expect(activeBooking.paymentStatus).toBe('paid');
        expect(activeBooking.startTimeIso).toBe('2026-11-20T02:00:00Z');
        expect(activeBooking.endTimeIso).toBe('2026-11-20T05:00:00Z');

        const paidExpired = toBooking({ ...base, status: 'Expired', confirmedAt: '2026-11-20T01:00:00Z' });
        expect(paidExpired.status).toBe('expired');
        expect(paidExpired.paymentStatus).toBe('paid');

        const unpaidExpired = toBooking({ ...base, status: 'Expired', confirmedAt: null });
        expect(unpaidExpired.status).toBe('canceled');
        expect(unpaidExpired.paymentStatus).toBe('unpaid');
      });

      it('detects EV slot codes and derives paid cancellation refund outcomes', () => {
        expect(isEvSlotCode('EV-01')).toBe(true);
        expect(isEvSlotCode('G-EV02')).toBe(true);
        expect(isEvSlotCode('A-01')).toBe(false);

        const refundedBooking = toBooking({
          id: 'c-refund',
          reservationCode: 'RES-REFUND',
          parkingLotId: 'lot-1',
          slotId: 'slot-ev',
          slotCode: 'EV-02',
          plateNumber: '51K-999.99',
          vehicleType: 'ev',
          startTime: '2026-11-20T12:00:00Z',
          endTime: '2026-11-20T15:00:00Z',
          status: 'Cancelled',
          totalAmount: 90000,
          confirmedAt: '2026-11-20T09:00:00Z',
          cancelledAt: '2026-11-20T10:00:00Z',
        });
        expect(refundedBooking.slotType).toBe('ev');
        expect(refundedBooking.isEvVehicle).toBe(true);
        expect(refundedBooking.paymentStatus).toBe('refunded');
        expect(getPaidCancellationRefundOutcome(refundedBooking)).toBe('refunded');

        const noRefundBooking = toBooking({
          id: 'c-norefund',
          reservationCode: 'RES-NOREFUND',
          parkingLotId: 'lot-1',
          slotId: 'slot-1',
          slotCode: 'A-01',
          plateNumber: '51H-111.11',
          startTime: '2026-11-20T12:00:00Z',
          endTime: '2026-11-20T15:00:00Z',
          status: 'Cancelled',
          totalAmount: 50000,
          confirmedAt: '2026-11-20T09:00:00Z',
          cancelledAt: '2026-11-20T11:30:00Z',
        });
        expect(noRefundBooking.paymentStatus).toBe('paid');
        expect(getPaidCancellationRefundOutcome(noRefundBooking)).toBe('no_refund');

        const unpaidCancelled = toBooking({
          id: 'c-unpaid',
          reservationCode: 'RES-UNPAID',
          parkingLotId: 'lot-1',
          slotId: 'slot-1',
          slotCode: 'A-01',
          plateNumber: '51H-111.11',
          startTime: '2026-11-20T12:00:00Z',
          endTime: '2026-11-20T15:00:00Z',
          status: 'Cancelled',
          totalAmount: 50000,
        });
        expect(getPaidCancellationRefundOutcome(unpaidCancelled)).toBeNull();

        const syncedCancelBooking = toBooking({
          id: 'c-sync',
          reservationCode: 'RES-SYNC',
          parkingLotId: 'lot-1',
          slotId: 'slot-1',
          slotCode: 'A-01',
          plateNumber: '51H-222.22',
          startTime: '2026-11-20T12:00:00Z',
          endTime: '2026-11-20T15:00:00Z',
          status: 'Cancelled',
          totalAmount: 60000,
          createdAt: '2026-11-20T08:00:00Z',
          cancelledAt: '2026-11-20T08:05:00Z',
          cancellationRefundPercent: 100,
          refundAmount: 60000,
          refundChannel: 'Wallet',
        });
        expect(syncedCancelBooking.createdAt).toBe('2026-11-20T08:00:00Z');
        expect(syncedCancelBooking.cancellationRefundPercent).toBe(100);
        expect(syncedCancelBooking.refundAmount).toBe(60000);
        expect(syncedCancelBooking.refundChannel).toBe('Wallet');
        expect(syncedCancelBooking.paymentStatus).toBe('refunded');
      });
  });

    describe('Reservation API Operations', () => {
      it('creates a pending reservation via POST /reservations/pending with availability resolution', async () => {
        const mockSlotId = '9e504c54-ee0d-4ea3-8cbe-ec3583ca893b';
        const mockBackendDto: BackendReservationDto = {
          id: 'c1f7b882-9cb4-486a-bdf3-8d05fc13b412',
          reservationCode: 'RES-20261109-123456',
          parkingLotId: '7ff6456d-4d25-4e80-84a0-5b4a4bf11659',
          parkingLotName: 'Bãi xe trung tâm',
          slotId: mockSlotId,
          slotCode: 'A-01',
          plateNumber: '23B-234.56',
          startTime: '2026-11-09T02:00:00.000Z',
          endTime: '2026-11-09T05:00:00.000Z',
          holdExpiresAt: '2026-11-09T02:15:00.000Z',
          remainingHoldSeconds: 900,
          status: 'Pending',
          totalAmount: 75000,
          bookingType: 'Hourly',
        };

        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: [{ id: mockSlotId, slotCode: 'A-01' }],
        });

        const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValueOnce({
          success: true,
          message: 'Created',
          data: mockBackendDto,
        });

        const res = await bookingService.createBooking({
          lotId: '7ff6456d-4d25-4e80-84a0-5b4a4bf11659',
          slotCode: 'A-01',
          vehicleId: '5d420a35-ba00-4c42-bd93-4317dcd4571c',
          licensePlate: '23B-234.56',
          bookingType: 'hourly',
          contactPhone: '0988 123 456',
          date: '2026-11-09',
          startDate: '2026-11-09',
          endDate: '2026-11-09',
          startTime: '09:00',
          endTime: '12:00',
        });

        expect(getSpy).toHaveBeenCalledWith(
          expect.stringContaining('/reservations/availability?lotId=7ff6456d-4d25-4e80-84a0-5b4a4bf11659')
        );
        expect(postSpy).toHaveBeenCalledWith('/reservations/pending', expect.objectContaining({
          parkingLotId: '7ff6456d-4d25-4e80-84a0-5b4a4bf11659',
          slotId: mockSlotId,
          plateNumber: '23B-234.56',
          bookingType: 'Hourly',
        }));
        expect(postSpy.mock.calls[0][1]).not.toHaveProperty('contactPhone');
        expect(res.bookingCode).toBe('RES-20261109-123456');
        expect(res.remainingSeconds).toBe(900);
        expect(res.status).toBe('pending_payment');
        expect(res.totalFee).toBe(75000);
      });

      it('resolves lot code (e.g. lot-outdoor) to GUID before calling availability and pending endpoints', async () => {
        const outdoorGuid = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
        const mockSlotId = '9e504c54-ee0d-4ea3-8cbe-ec3583ca893b';

        const lotGetSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: [
            {
              id: outdoorGuid,
              code: 'lot-outdoor',
              name: 'Bãi xe ngoài trời B',
              address: '159 Đào Duy Anh',
              status: 'Active',
              totalSlots: 60,
              availableSlots: 40,
            },
          ],
        });
        const availabilityGetSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: [{ id: mockSlotId, slotCode: 'I07' }],
        });

        const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValueOnce({
          success: true,
          message: 'Created',
          data: {
            id: 'c1f7b882-9cb4-486a-bdf3-8d05fc13b412',
            reservationCode: 'RES-20261110-888888',
            parkingLotId: outdoorGuid,
            parkingLotName: 'Bãi xe ngoài trời B',
            slotId: mockSlotId,
            slotCode: 'I07',
            plateNumber: '51H-888.88',
            startTime: '2026-11-11T00:00:00.000Z',
            endTime: '2026-11-12T05:00:00.000Z',
            holdExpiresAt: '2026-11-10T08:00:00.000Z',
            remainingHoldSeconds: 900,
            status: 'Pending',
            totalAmount: 645000,
            bookingType: 'Hourly',
          } satisfies BackendReservationDto,
        });

        const res = await bookingService.createBooking({
          lotId: 'lot-outdoor',
          slotCode: 'I07',
          vehicleId: '5d420a35-ba00-4c42-bd93-4317dcd4571c',
          licensePlate: '51H-888.88',
          contactPhone: '0988 123 456',
          bookingType: 'hourly',
          date: '2026-11-11',
          startDate: '2026-11-11',
          endDate: '2026-11-12',
          startTime: '07:00',
          endTime: '12:00',
        });

        expect(lotGetSpy).toHaveBeenCalledWith(
          expect.stringContaining('/parking-lots')
        );
        expect(availabilityGetSpy).toHaveBeenCalledWith(
          expect.stringContaining(`/reservations/availability?lotId=${outdoorGuid}`)
        );
        expect(postSpy).toHaveBeenCalledWith(
          '/reservations/pending',
          expect.objectContaining({
            parkingLotId: outdoorGuid,
            slotId: mockSlotId,
            plateNumber: '51H-888.88',
          })
        );
        expect(res.bookingCode).toBe('RES-20261110-888888');
      });

      it('throws error when slot is not available in requested timeframe', async () => {
        vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: [{ id: 'other-id', slotCode: 'B-02' }],
        });

        await expect(
          bookingService.createBooking({
            lotId: '7ff6456d-4d25-4e80-84a0-5b4a4bf11659',
            slotCode: 'A-01',
            vehicleId: '5d420a35-ba00-4c42-bd93-4317dcd4571c',
            licensePlate: '23B-234.56',
            contactPhone: '0988 123 456',
            date: '2026-11-09',
            startTime: '09:00',
            endTime: '12:00',
          })
        ).rejects.toThrow('Ô này đã có người đặt trong khung giờ bạn chọn. Vui lòng chọn ô khác.');
      });

      it('passes null slotId when slotCode is omitted for random slot allocation', async () => {
        const lotGuid = '7ff6456d-4d25-4e80-84a0-5b4a4bf11659';
        const availSpy = vi.spyOn(bookingApiClient, 'get');
        const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValueOnce({
          success: true,
          message: 'Created',
          data: {
            id: 'c1f7b882-9cb4-486a-bdf3-8d05fc13b412',
            reservationCode: 'RES-20261110-RAND01',
            parkingLotId: lotGuid,
            parkingLotName: 'Bãi xe nhiều tầng A',
            slotId: '9e504c54-ee0d-4ea3-8cbe-ec3583ca893b',
            slotCode: 'A-03',
            plateNumber: '51H-888.88',
            startTime: '2026-11-09T02:00:00.000Z',
            endTime: '2026-11-09T05:00:00.000Z',
            status: 'Pending',
            totalAmount: 50000,
          },
        });

        const res = await bookingService.createBooking({
          lotId: lotGuid,
          slotCode: '',
          vehicleId: 'veh-1',
          licensePlate: '51H-888.88',
          contactPhone: '0988123456',
          date: '2026-11-09',
          startTime: '09:00',
          endTime: '12:00',
        });

        expect(availSpy).not.toHaveBeenCalled();
        expect(postSpy).toHaveBeenCalledWith('/reservations/pending', expect.objectContaining({
          parkingLotId: lotGuid,
          slotId: null,
        }));
        expect(res.slotCode).toBe('A-03');
      });

      it('sends vehicleType=hybrid in createBooking and maps hybrid with dual privileges in toBooking', async () => {
        const lotGuid = '7ff6456d-4d25-4e80-84a0-5b4a4bf11659';
        const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValueOnce({
          success: true,
          message: 'Created',
          data: {
            id: 'res-hybrid-1',
            reservationCode: 'RES-20261121-HYB01',
            parkingLotId: lotGuid,
            parkingLotName: 'Bãi A',
            slotId: 'slot-ev-1',
            slotCode: 'EV-01',
            plateNumber: '51G-777.77',
            vehicleType: 'hybrid',
            startTime: '2026-11-21T02:00:00.000Z',
            endTime: '2026-11-21T05:00:00.000Z',
            status: 'Pending',
            totalAmount: 50000,
          },
        });

        const res = await bookingService.createBooking({
          lotId: lotGuid,
          slotCode: '',
          vehicleId: 'veh-hyb',
          licensePlate: '51G-777.77',
          vehicleEngineType: 'hybrid',
          isEvVehicle: true,
          date: '2026-11-21',
          startTime: '09:00',
          endTime: '12:00',
        });

        expect(postSpy).toHaveBeenCalledWith('/reservations/pending', expect.objectContaining({
          vehicleType: 'hybrid',
        }));
        expect(res.vehicleEngineType).toBe('hybrid');
        expect(res.isEvVehicle).toBe(true);
        expect(res.slotType).toBe('ev');
      });

      it('passes explicit UUID slotId directly to POST /reservations/pending without querying availability', async () => {
        const lotGuid = '7ff6456d-4d25-4e80-84a0-5b4a4bf11659';
        const explicitSlotGuid = '33333333-3333-4333-8333-333333333333';
        const availSpy = vi.spyOn(bookingApiClient, 'get');
        const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValueOnce({
          success: true,
          message: 'Created',
          data: {
            id: 'c1f7b882-9cb4-486a-bdf3-8d05fc13b412',
            reservationCode: 'RES-20261110-EXPLICIT',
            parkingLotId: lotGuid,
            slotId: explicitSlotGuid,
            slotCode: 'A01',
            plateNumber: '51H-888.88',
            startTime: '2026-11-09T02:00:00.000Z',
            endTime: '2026-11-09T05:00:00.000Z',
            status: 'Pending',
            totalAmount: 50000,
          },
        });

        await bookingService.createBooking({
          lotId: lotGuid,
          slotId: explicitSlotGuid,
          slotCode: 'A01',
          floorNumber: 1,
          vehicleId: 'veh-1',
          licensePlate: '51H-888.88',
          date: '2026-11-09',
          startTime: '09:00',
          endTime: '12:00',
        });

        expect(availSpy).not.toHaveBeenCalled();
        expect(postSpy).toHaveBeenCalledWith('/reservations/pending', expect.objectContaining({
          parkingLotId: lotGuid,
          slotId: explicitSlotGuid,
        }));
      });

      it('disambiguates legacy bookings without slotId by floorNumber', async () => {
        const lotGuid = '7ff6456d-4d25-4e80-84a0-5b4a4bf11659';
        const floor1SlotId = '44444444-4444-4444-8444-444444444444';
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: [
            { id: '00000000-0000-4000-8000-000000000000', slotCode: 'A01', floorNumber: 0 },
            { id: floor1SlotId, slotCode: 'A01', floorNumber: 1 },
          ],
        });
        const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValueOnce({
          success: true,
          message: 'Created',
          data: {
            id: 'c1f7b882-9cb4-486a-bdf3-8d05fc13b412',
            reservationCode: 'RES-20261110-FLOOR1',
            parkingLotId: lotGuid,
            slotId: floor1SlotId,
            slotCode: 'A01',
            plateNumber: '51H-888.88',
            startTime: '2026-11-09T02:00:00.000Z',
            endTime: '2026-11-09T05:00:00.000Z',
            status: 'Pending',
            totalAmount: 50000,
          },
        });

        await bookingService.createBooking({
          lotId: lotGuid,
          slotCode: 'A01',
          floorNumber: 1,
          vehicleId: 'veh-1',
          licensePlate: '51H-888.88',
          date: '2026-11-09',
          startTime: '09:00',
          endTime: '12:00',
        });

        expect(getSpy).toHaveBeenCalledWith(expect.stringContaining('&floor=1'));
        expect(postSpy).toHaveBeenCalledWith('/reservations/pending', expect.objectContaining({
          slotId: floor1SlotId,
        }));
      });

      it('rejects ambiguous legacy booking when multiple floors share slotCode and no floorNumber is provided', async () => {
        const lotGuid = '7ff6456d-4d25-4e80-84a0-5b4a4bf11659';
        vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: [
            { id: '00000000-0000-4000-8000-000000000000', slotCode: 'A01', floorNumber: 0 },
            { id: '11111111-1111-4111-8111-111111111111', slotCode: 'A01', floorNumber: 1 },
          ],
        });

        await expect(
          bookingService.createBooking({
            lotId: lotGuid,
            slotCode: 'A01',
            vehicleId: 'veh-1',
            licensePlate: '51H-888.88',
            date: '2026-11-09',
            startTime: '09:00',
            endTime: '12:00',
          })
        ).rejects.toThrow('Có nhiều ô trùng mã ở các tầng khác nhau. Vui lòng quay lại sơ đồ bãi để chọn đúng tầng và ô.');
      });

      it('retrieves my bookings via GET /reservations/mine with mapped status enum', async () => {
        vi.spyOn(parkingApiClient, 'get').mockResolvedValue({
          success: true,
          message: 'OK',
          data: [],
        } as any);
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: {
            items: [
              {
                id: 'c1f7b882-9cb4-486a-bdf3-8d05fc13b412',
                reservationCode: 'RES-20261109-123456',
                parkingLotId: 'lot-1',
                slotId: 'slot-1',
                slotCode: 'A-01',
                plateNumber: '51H-123.45',
                startTime: '2026-11-09T02:00:00Z',
                endTime: '2026-11-09T05:00:00Z',
                status: 'Confirmed',
                totalAmount: 75000,
              } as any,
            ],
            totalCount: 1,
            page: 1,
            pageSize: 7,
          },
        });

        const res = await bookingService.getMyBookings({
          page: 1,
          pageSize: 7,
          status: 'confirmed',
          search: 'RES-123',
        });

        expect(getSpy).toHaveBeenCalledWith(
          '/reservations/mine?page=1&pageSize=7&status=Confirmed&search=RES-123'
        );
        expect(res.page).toBe(1);
        expect(res.pageSize).toBe(7);
        expect(res.totalPages).toBe(1);
        expect(res.items[0].status).toBe('confirmed');
      });

      it.each([
        ['Occupied', '2026-11-09T02:00:00Z', 'active'],
        ['Occupied', '2026-11-09T01:00:00Z', 'confirmed'],
        ['Occupied', '2026-11-09T05:05:00Z', 'confirmed'],
        ['Reserved', '2026-11-09T02:00:00Z', 'confirmed'],
      ])('uses the slot state %s at %s to determine check-in status %s', async (slotStatus, now, expectedStatus) => {
        vi.spyOn(Date, 'now').mockReturnValue(new Date(now).getTime());
        vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: {
            items: [
              {
                id: 'reservation-1',
                reservationCode: 'RES-123456',
                parkingLotId: 'lot-1',
                slotId: 'slot-1',
                slotCode: 'A-01',
                plateNumber: '51H-123.45',
                startTime: '2026-11-09T02:00:00Z',
                endTime: '2026-11-09T05:00:00Z',
                status: 'Confirmed',
                totalAmount: 75000,
              },
            ],
            totalCount: 1,
            page: 1,
            pageSize: 10,
          },
        } as any);
        const parkingGetSpy = vi.spyOn(parkingApiClient, 'get').mockImplementation(async (endpoint) => {
          if (String(endpoint).startsWith('/slots?')) {
            return {
              success: true,
              message: 'OK',
              data: [{ id: 'slot-1', floorId: 'floor-1', status: slotStatus }],
            } as any;
          }
          if (String(endpoint).includes('/parking-lots/lot-1/floors')) {
            return {
              success: true,
              message: 'OK',
              data: [{ id: 'floor-1', floorNumber: 2, name: 'Tầng 2' }],
            } as any;
          }
          return { success: true, message: 'OK', data: [] } as any;
        });

        const res = await bookingService.getMyBookings();

        expect(res.items[0]).toMatchObject({
          floorNumber: 2,
          floorName: 'Tầng 2',
          slotType: 'standard',
          status: expectedStatus,
          durationHours: 3,
        });
        expect(parkingGetSpy).toHaveBeenCalledWith('/slots?lotId=lot-1');
        expect(parkingGetSpy).toHaveBeenCalledWith('/parking-lots/lot-1/floors');
      });

      it('enriches slotType=ev in getMyBookings when Parking slot metadata reports EV', async () => {
        vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: {
            items: [
              {
                id: 'reservation-ev',
                reservationCode: 'RES-EV-99',
                parkingLotId: 'lot-ev',
                slotId: 'slot-ev',
                slotCode: 'B-04',
                plateNumber: '51K-999.99',
                startTime: '2026-11-20T02:00:00Z',
                endTime: '2026-11-20T05:00:00Z',
                status: 'Confirmed',
                totalAmount: 90000,
              },
            ],
            totalCount: 1,
            page: 1,
            pageSize: 10,
          },
        } as any);
        vi.spyOn(parkingApiClient, 'get').mockImplementation(async (endpoint) => {
          if (String(endpoint).startsWith('/slots?')) {
            return {
              success: true,
              message: 'OK',
              data: [{ id: 'slot-ev', floorId: 'floor-1', slotCode: 'B-04', status: 'Reserved', slotType: 'EV' }],
            } as any;
          }
          if (String(endpoint).includes('/parking-lots/lot-ev/floors')) {
            return {
              success: true,
              message: 'OK',
              data: [{ id: 'floor-1', floorNumber: 0, name: 'Ngoài trời' }],
            } as any;
          }
          return { success: true, message: 'OK', data: [] } as any;
        });

        const res = await bookingService.getMyBookings();
        expect(res.items[0].slotType).toBe('ev');
      });

      it('retrieves single reservation detail via GET /reservations/{id}', async () => {
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: {
            id: 'res-123',
            reservationCode: 'RES-123456',
            parkingLotId: 'lot-1',
            slotId: 'slot-1',
            slotCode: 'A-01',
            plateNumber: '51H-123.45',
            startTime: '2026-11-09T02:00:00Z',
            endTime: '2026-11-09T05:00:00Z',
            totalAmount: 75000,
            status: 'Confirmed',
          } as any,
        });

        const res = await bookingService.getBookingById('res-123');
        expect(getSpy).toHaveBeenCalledWith('/reservations/res-123');
        expect(res?.bookingCode).toBe('RES-123456');
        expect(res?.status).toBe('confirmed');
      });

      it('confirms payment via POST /reservations/{id}/confirm-payment with no body', async () => {
        const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValueOnce({
          success: true,
          message: 'Confirmed',
          data: {
            id: 'res-123',
            reservationCode: 'RES-123456',
            parkingLotId: 'lot-1',
            slotId: 'slot-1',
            slotCode: 'A-01',
            plateNumber: '51H-123.45',
            startTime: '2026-11-09T02:00:00Z',
            endTime: '2026-11-09T05:00:00Z',
            status: 'Confirmed',
            totalAmount: 75000,
            confirmedAt: '2026-11-09T02:03:00Z',
          } as any,
        });

        const res = await bookingService.confirmPayment('res-123');
        expect(postSpy).toHaveBeenCalledWith('/reservations/res-123/confirm-payment');
        expect(res.status).toBe('confirmed');
      });

      it('cancels reservation via PATCH /reservations/{id}/cancel', async () => {
        const patchSpy = vi.spyOn(bookingApiClient, 'patch').mockResolvedValueOnce({
          success: true,
          message: 'Cancelled',
          data: {
            id: 'res-123',
            reservationCode: 'RES-123456',
            parkingLotId: 'lot-1',
            slotId: 'slot-1',
            slotCode: 'A-01',
            plateNumber: '51H-123.45',
            startTime: '2026-11-09T02:00:00Z',
            endTime: '2026-11-09T05:00:00Z',
            status: 'Cancelled',
            totalAmount: 75000,
            cancelledAt: '2026-11-09T02:08:00Z',
          } as any,
        });

        const res = await bookingService.cancelBooking('res-123');
        expect(patchSpy).toHaveBeenCalledWith('/reservations/res-123/cancel');
        expect(res.status).toBe('canceled');
      });

      it('forwards status=Active on getMyBookings and fetches /reservations/mine/summary', async () => {
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: {
            items: [],
            totalCount: 0,
            page: 1,
            pageSize: 10,
          },
        });

        await bookingService.getMyBookings({ status: 'active', page: 1, pageSize: 10 });
        expect(getSpy).toHaveBeenCalledWith('/reservations/mine?page=1&pageSize=10&status=Active');

        const summarySpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: {
            total: 9,
            pendingPayment: 1,
            confirmed: 2,
            active: 1,
            expired: 3,
            cancelled: 2,
          },
        });
        const summary = await bookingService.getMyBookingSummary('RES-1');
        expect(summarySpy).toHaveBeenCalledWith('/reservations/mine/summary?search=RES-1');
        expect(summary).toEqual({
          total: 9,
          pendingPayment: 1,
          confirmed: 2,
          active: 1,
          expired: 3,
          cancelled: 2,
        });

        vi.spyOn(bookingApiClient, 'get').mockRejectedValueOnce(new Error('Network error'));
        expect(await bookingService.getMyBookingSummary()).toBeNull();
      });
    });

    describe('Availability & Slot Schedule Queries (Unwrapped Simple JSON)', () => {
      const sampleLotId = '11111111-1111-1111-1111-111111111111';

      it('fetches available slots from /reservations/availability returning an unwrapped array', async () => {
        const expectedSlots = [
          {
            id: 'slot-1',
            slotCode: 'A-01',
            floorNumber: 0,
            zoneName: 'Zone A',
            slotType: 'standard',
          },
          {
            id: 'slot-2',
            slotCode: 'EV-01',
            floorNumber: 0,
            zoneName: 'Zone EV',
            slotType: 'ev',
          },
        ];
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce(expectedSlots as any);

        const result = await bookingService.getAvailability(
          sampleLotId,
          '2026-11-20T03:00:00.000Z',
          '2026-11-20T05:00:00.000Z',
          0
        );

        expect(getSpy).toHaveBeenCalledWith(
          `/reservations/availability?lotId=${sampleLotId}&startTime=2026-11-20T03%3A00%3A00.000Z&endTime=2026-11-20T05%3A00%3A00.000Z&floor=0`
        );
        expect(result).toEqual(expectedSlots);
      });

      it('resolves lot-diagonal slug before calling /reservations/schedules and maps local time', async () => {
        const diagonalId = '44444444-4444-4444-4444-444444444444';
        vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          data: [
            {
              id: diagonalId,
              name: 'Bãi xe ngoài trời D',
              code: 'LOT-D',
            },
          ],
        } as any);

        const startIso = '2026-11-20T02:00:00.000Z';
        const endIso = '2026-11-20T04:30:00.000Z';
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce([
          {
            slotCode: 'D-01',
            startTime: startIso,
            endTime: endIso,
          },
        ] as any);

        const schedules = await bookingService.getSlotSchedules(
          'lot-diagonal',
          '2026-11-20T00:00:00.000Z',
          '2026-11-20T23:59:59.000Z',
          'd-01'
        );

        expect(getSpy).toHaveBeenCalledWith(
          `/reservations/schedules?lotId=${diagonalId}&from=2026-11-20T00%3A00%3A00.000Z&to=2026-11-20T23%3A59%3A59.000Z&slotCode=D-01`
        );
        expect(schedules).toHaveLength(1);
        expect(schedules[0]).toMatchObject({
          slotCode: 'D-01',
          normalizedSlotCode: 'D01',
          startTime: startIso,
          endTime: endIso,
        });
        expect(schedules[0].startTimeLocal).toMatch(/^\d{2}:\d{2}$/);
        expect(schedules[0].endTimeLocal).toMatch(/^\d{2}:\d{2}$/);
      });

      it('normalizes booking slot codes, isolates multi-floor overrides, and treats half-open [start, end) boundaries accurately', () => {
        expect(normalizeBookingSlotCode(' a-01 ')).toBe('A01');
        expect(normalizeBookingSlotCode('EV-02')).toBe('EV02');
        expect(extractSlotFloorNumber('G-A01')).toBe(0);
        expect(extractSlotFloorNumber('B1-A01')).toBe(0);
        expect(extractSlotFloorNumber('B2-A01')).toBe(1);
        expect(extractSlotFloorNumber('1-A01')).toBe(1);
        expect(extractSlotFloorNumber('A-01')).toBeNull();

        expect(slotCodeMatchesTarget('G-A01', 'A01', 0)).toBe(true);
        expect(slotCodeMatchesTarget('G-A01', 'A01', 1)).toBe(false);
        expect(slotCodeMatchesTarget('A-01', 'A01', 1)).toBe(true);

        const multiFloorOverrides: Record<string, string> = {};
        setSlotOverrideKeys(multiFloorOverrides, 'G-A01', 'reserved', 0);
        setSlotOverrideKeys(multiFloorOverrides, '1-A01', 'available', 1);
        expect(resolveEffectiveSlotData({ status: 'available' }, multiFloorOverrides, 'A01', 0)?.status).toBe('reserved');
        expect(resolveEffectiveSlotData({ status: 'occupied' }, multiFloorOverrides, 'A01', 1)?.status).toBe('occupied');

        const s1 = Date.parse('2026-11-20T09:00:00.000Z');
        const e1 = Date.parse('2026-11-20T10:00:00.000Z');
        const s2 = Date.parse('2026-11-20T10:00:00.000Z');
        const e2 = Date.parse('2026-11-20T11:00:00.000Z');
        const sOverlap = Date.parse('2026-11-20T09:30:00.000Z');

        expect(doTimeIntervalsOverlap(s1, e1, s2, e2)).toBe(false);
        expect(doTimeIntervalsOverlap(s1, e1, sOverlap, e2)).toBe(true);
      });
    });

    describe('Slot code parsing and booking mapping details', () => {
      it('returns null for a missing slot code and reads floor prefixes (F, G, B, plain number)', () => {
        expect(extractSlotFloorNumber(null)).toBeNull();
        expect(extractSlotFloorNumber('F2-A01')).toBe(2);
        expect(extractSlotFloorNumber('B0-A01')).toBeNull();
        expect(extractSlotFloorNumber('B1-A01')).toBe(0);
        expect(extractSlotFloorNumber('2-A01')).toBe(2);
      });

      it('returns an empty string for a missing slot code and rejects empty targets', () => {
        expect(normalizeBookingSlotCode(null)).toBe('');
        expect(slotCodeMatchesTarget('G-A01', null, 0)).toBe(false);
        expect(slotCodeMatchesTarget('G-A01', 'A02', 0)).toBe(false);
      });

      it('formats local date and time, falling back to empty text for missing or invalid ISO strings', () => {
        expect(formatLocalDateTime(null)).toEqual({ date: '', time: '' });
        expect(formatLocalDateTime('not-a-date')).toEqual({ date: '', time: '' });
        const formatted = formatLocalDateTime('2026-11-20T02:05:00Z');
        expect(formatted.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(formatted.time).toMatch(/^\d{2}:\d{2}$/);
      });

      it('maps gas/oil vehicles, monthly bookings and peak fields only when the API sends them', () => {
        const base = {
          id: 'res-detail',
          reservationCode: 'RES-DETAIL',
          parkingLotId: 'lot-1',
          slotId: 'slot-1',
          slotCode: 'A-01',
          plateNumber: '51H-123.45',
          startTime: '2026-11-20T02:00:00Z',
          endTime: '2026-11-20T05:00:00Z',
          totalAmount: 75000,
        };

        const booking = toBooking({
          ...base,
          status: 'Completed',
          vehicleType: 'Gas/Oil',
          bookingType: 'Monthly',
          peakSurcharge: 5000,
          peakMinutes: 30,
        });

        expect(booking.vehicleEngineType).toBe('gas/oil');
        expect(booking.isEvVehicle).toBeUndefined();
        expect(booking.bookingType).toBe('monthly');
        expect(booking.peakSurcharge).toBe(5000);
        expect(booking.peakMinutes).toBe(30);
        expect(booking.status).toBe('expired');
        expect(booking.paymentStatus).toBe('paid');
      });

      it('leaves peak fields undefined and ISO times empty when the API does not send them', () => {
        const booking = toBooking({
          id: 'res-min',
          reservationCode: 'RES-MIN',
          parkingLotId: 'lot-1',
          slotId: 'slot-1',
          slotCode: 'A-01',
          plateNumber: '51H-123.45',
          startTime: '',
          endTime: '',
          status: 'Pending',
          totalAmount: 50000,
        } as BackendReservationDto);

        expect(booking.peakSurcharge).toBeUndefined();
        expect(booking.peakMinutes).toBeUndefined();
        expect(booking.startTimeIso).toBeUndefined();
        expect(booking.endTimeIso).toBeUndefined();
        expect(booking.bookingType).toBe('hourly');
      });

      it('never refunds a cancelled booking without confirmation and refunds one that has a refund amount', () => {
        const notConfirmed = toBooking({
          id: 'res-cancel-1',
          reservationCode: 'RES-C1',
          parkingLotId: 'lot-1',
          slotId: 'slot-1',
          slotCode: 'A-01',
          plateNumber: '51H-123.45',
          startTime: '2026-11-20T02:00:00Z',
          endTime: '2026-11-20T05:00:00Z',
          status: 'Cancelled',
          totalAmount: 50000,
        });
        expect(notConfirmed.paymentStatus).toBe('unpaid');
        expect(notConfirmed.cancellationRefundPercent).toBeUndefined();

        const refunded = toBooking({
          id: 'res-cancel-2',
          reservationCode: 'RES-C2',
          parkingLotId: 'lot-1',
          slotId: 'slot-1',
          slotCode: 'A-01',
          plateNumber: '51H-123.45',
          startTime: '2026-11-20T02:00:00Z',
          endTime: '2026-11-20T05:00:00Z',
          status: 'Cancelled',
          totalAmount: 50000,
          refundAmount: 50000,
        });
        expect(refunded.paymentStatus).toBe('refunded');
      });

      it('uses the explicit refund percent of a confirmed cancellation even when it is zero', () => {
        const booking = toBooking({
          id: 'res-cancel-3',
          reservationCode: 'RES-C3',
          parkingLotId: 'lot-1',
          slotId: 'slot-1',
          slotCode: 'A-01',
          plateNumber: '51H-123.45',
          startTime: '2026-11-20T02:00:00Z',
          endTime: '2026-11-20T05:00:00Z',
          status: 'Cancelled',
          totalAmount: 50000,
          confirmedAt: '2026-11-20T01:00:00Z',
          cancellationRefundPercent: 0,
        });
        expect(booking.cancellationRefundPercent).toBe(0);
        expect(booking.paymentStatus).toBe('paid');
      });
    });

    describe('Booking time range and cancellation rules', () => {
      it('parses dd/mm/yyyy, dd/mm/yy and ISO dates with a missing time as midnight', () => {
        const fullDate = getBookingTimeRangeMs({ startDate: '20/11/2026', startTime: '09:00' });
        expect(new Date(fullDate.startMs).getHours()).toBe(9);

        const shortDate = getBookingTimeRangeMs({ startDate: '20/11/26', startTime: '09:00' });
        expect(new Date(shortDate.startMs).getFullYear()).toBe(2026);

        const isoDate = getBookingTimeRangeMs({ startDate: '2026-11-20T02:00:00Z' });
        expect(new Date(isoDate.startMs).getHours()).toBe(0);
      });

      it('prefers ISO timestamps and falls back to the legacy date field', () => {
        const range = getBookingTimeRangeMs({
          startTimeIso: '2026-11-20T02:00:00Z',
          endTimeIso: '2026-11-20T05:00:00Z',
        });
        expect(range.startMs).toBe(Date.parse('2026-11-20T02:00:00Z'));
        expect(range.endMs).toBe(Date.parse('2026-11-20T05:00:00Z'));
        expect(range.openMs).toBe(range.startMs - 10 * 60 * 1000);

        const legacy = getBookingTimeRangeMs({ date: '2026-11-20', startTime: '09:00', endTime: '10:00' } as any);
        expect(new Date(legacy.startMs).getHours()).toBe(9);
        expect(new Date(legacy.endMs).getHours()).toBe(10);
      });

      it('returns NaN bounds when no date at all is given', () => {
        const range = getBookingTimeRangeMs({});
        expect(range.startMs).toBeNaN();
        expect(range.endMs).toBeNaN();
        expect(range.openMs).toBeNaN();
      });

      it('offers a full refund only when cancelling more than an hour before the start', () => {
        const item = { startDate: '2026-11-20', startTime: '12:00' } as any;
        const startMs = Date.parse('2026-11-20T12:00:00');

        expect(getCancelRefundRule(item, startMs - 2 * 60 * 60 * 1000)).toEqual({ started: false, refundPercent: 100 });
        expect(getCancelRefundRule(item, startMs - 30 * 60 * 1000)).toEqual({ started: false, refundPercent: 0 });
        expect(getCancelRefundRule(item, startMs + 60 * 1000)).toEqual({ started: true, refundPercent: 0 });
        expect(getCancelRefundRule({} as any, Date.now())).toEqual({ started: false, refundPercent: 0 });
      });

      it('allows a paid booking to be cancelled only while it is confirmed and more than 15 minutes before start', () => {
        const item = {
          status: 'confirmed',
          paymentStatus: 'paid',
          startDate: '2026-11-20',
          endDate: '2026-11-20',
          startTime: '12:00',
          endTime: '14:00',
        } as any;
        const startMs = Date.parse('2026-11-20T12:00:00');

        expect(isPaidBookingCancellable(item, startMs - 30 * 60 * 1000)).toBe(true);
        expect(isPaidBookingCancellable(item, startMs - 5 * 60 * 1000)).toBe(false);
        expect(isPaidBookingCancellable({ ...item, status: 'pending_payment' }, startMs - 30 * 60 * 1000)).toBe(false);
        expect(isPaidBookingCancellable({} as any, Date.now())).toBe(false);
      });

      it('reports the refund outcome for legacy cancellations without a stored percent', () => {
        const base = {
          status: 'canceled',
          paymentStatus: 'paid',
          startDate: '2026-11-20',
          startTime: '12:00',
        } as any;

        expect(getPaidCancellationRefundOutcome({ ...base })).toBe('no_refund');
        expect(getPaidCancellationRefundOutcome({ ...base, cancellationRefundPercent: 0 })).toBe('no_refund');
        expect(getPaidCancellationRefundOutcome({
          ...base,
          cancelledAt: '2026-11-20T08:00:00',
        })).toBe('refunded');
        expect(getPaidCancellationRefundOutcome({
          ...base,
          cancelledAt: '2026-11-20T11:30:00',
        })).toBe('no_refund');
        expect(getPaidCancellationRefundOutcome({
          ...base,
          paymentStatus: 'paid',
          confirmedAt: '2026-11-20T06:00:00',
          cancelledAt: 'not-a-date',
        })).toBe('no_refund');
      });
    });

    describe('Reservation quote', () => {
      const lotGuid = '7ff6456d-4d25-4e80-84a0-5b4a4bf11659';

      it('requests the quote for the lot and maps the server amounts, including a monthly booking', async () => {
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: {
            parkingLotId: lotGuid,
            startTime: '2026-11-20T02:00:00Z',
            endTime: '2026-11-20T05:00:00Z',
            bookingType: 'Monthly',
            totalAmount: 1600000,
            totalHours: 720,
            hourlyRate: 0,
            peakSurcharge: 0,
          },
        });

        const quote = await bookingService.getReservationQuote(
          lotGuid,
          '2026-11-20T02:00:00Z',
          '2026-11-20T05:00:00Z',
          'monthly'
        );

        expect(getSpy.mock.calls[0][0]).toContain('/reservations/quote?lotId=' + lotGuid);
        expect(getSpy.mock.calls[0][0]).toContain('bookingType=Monthly');
        expect(quote?.bookingType).toBe('monthly');
        expect(quote?.totalAmount).toBe(1600000);
        expect(quote?.peakLines).toEqual([]);
      });

      it('passes the abort signal through and defaults the peak fields of an older API', async () => {
        const signals: AbortSignal[] = [];
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockImplementation(async (_endpoint, options: any) => {
          if (options?.signal) signals.push(options.signal);
          return {
            success: true,
            message: 'OK',
            data: {
              parkingLotId: lotGuid,
              startTime: '2026-11-20T02:00:00Z',
              endTime: '2026-11-20T05:00:00Z',
              totalAmount: 50000,
            },
          } as any;
        });

        const controller = new AbortController();
        const quote = await bookingService.getReservationQuote(
          lotGuid,
          '2026-11-20T02:00:00Z',
          '2026-11-20T05:00:00Z',
          'hourly',
          controller.signal
        );

        expect(getSpy.mock.calls[0][0]).toContain('bookingType=Hourly');
        expect(signals[0]).toBe(controller.signal);
        expect(quote).toMatchObject({
          bookingType: 'hourly',
          totalAmount: 50000,
          baseAmount: 50000,
          peakSurcharge: 0,
          overnightAmount: 0,
          peakMinutes: 0,
          peakLines: [],
          blocks: [],
        });
      });

      it('keeps only the positive surcharge and its explanation lines', async () => {
        vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: {
            parkingLotId: lotGuid,
            startTime: '2026-11-20T02:00:00Z',
            endTime: '2026-11-20T05:00:00Z',
            totalAmount: 55000,
            peakSurcharge: 5000,
            overnightAmount: 0,
            peakMinutes: 30,
            peakLines: [
              {
                kind: 'Peak',
                label: 'Cao điểm',
                start: '2026-11-20T02:00:00Z',
                end: '2026-11-20T02:30:00Z',
                scheduleStart: '09:00',
                scheduleEnd: '09:30',
                minutes: 30,
                multiplier: 1.2,
                amount: 5000,
              },
            ],
          },
        });

        const quote = await bookingService.getReservationQuote(
          lotGuid,
          '2026-11-20T02:00:00Z',
          '2026-11-20T05:00:00Z'
        );

        expect(quote?.peakSurcharge).toBe(5000);
        expect(quote?.peakLines).toHaveLength(1);
        expect(quote?.baseAmount).toBe(50000);
      });

      it('returns null when the lot cannot be resolved and throws when the quote has no amount', async () => {
        const getSpy = vi.spyOn(bookingApiClient, 'get');
        expect(
          await bookingService.getReservationQuote('', '2026-11-20T02:00:00Z', '2026-11-20T05:00:00Z')
        ).toBeNull();
        expect(getSpy).not.toHaveBeenCalled();

        vi.spyOn(ParkingLotService, 'resolveLotId').mockRejectedValueOnce(new Error('offline'));
        expect(
          await bookingService.getReservationQuote('lot-unknown', '2026-11-20T02:00:00Z', '2026-11-20T05:00:00Z')
        ).toBeNull();

        vi.spyOn(ParkingLotService, 'resolveLotId').mockResolvedValueOnce('not-a-guid');
        expect(
          await bookingService.getReservationQuote('lot-unknown', '2026-11-20T02:00:00Z', '2026-11-20T05:00:00Z')
        ).toBeNull();

        getSpy.mockResolvedValueOnce({ success: false, message: 'Bãi này đang đóng cửa.' } as any);
        await expect(
          bookingService.getReservationQuote(lotGuid, '2026-11-20T02:00:00Z', '2026-11-20T05:00:00Z')
        ).rejects.toThrow('Bãi này đang đóng cửa.');

        getSpy.mockResolvedValueOnce({ success: false } as any);
        await expect(
          bookingService.getReservationQuote(lotGuid, '2026-11-20T02:00:00Z', '2026-11-20T05:00:00Z')
        ).rejects.toThrow('Không lấy được báo giá đặt chỗ.');
      });
    });

    describe('Reservation request edge cases', () => {
      const lotGuid = '7ff6456d-4d25-4e80-84a0-5b4a4bf11659';

      it('creates a monthly booking and lets the backend allocate the slot when no slot code is given', async () => {
        const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValueOnce({
          success: true,
          message: 'Created',
          data: {
            id: 'res-monthly',
            reservationCode: 'RES-MONTHLY',
            parkingLotId: lotGuid,
            slotId: 'slot-auto',
            slotCode: 'A-09',
            plateNumber: '51H-999.99',
            startTime: '2026-11-20T02:00:00Z',
            endTime: '2026-11-20T05:00:00Z',
            status: 'Confirmed',
            totalAmount: 1600000,
            bookingType: 'Monthly',
          },
        });

        const res = await bookingService.createBooking({
          lotId: lotGuid,
          slotCode: '',
          vehicleId: 'veh-1',
          licensePlate: ' 51h-999.99 ',
          isEvVehicle: true,
          bookingType: 'monthly',
          date: '2026-11-20',
          startTime: '09:00',
          endTime: '12:00',
        });

        expect(postSpy).toHaveBeenCalledWith('/reservations/pending', expect.objectContaining({
          slotId: null,
          plateNumber: '51H-999.99',
          vehicleType: 'ev',
          bookingType: 'Monthly',
        }));
        expect(res.bookingType).toBe('monthly');
        expect(res.status).toBe('confirmed');
      });

      it('rolls the end time to the next day for a booking that crosses midnight', async () => {
        const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValueOnce({
          success: true,
          message: 'Created',
          data: {
            id: 'res-overnight',
            reservationCode: 'RES-OVERNIGHT',
            parkingLotId: lotGuid,
            slotId: 'slot-auto',
            slotCode: 'A-09',
            plateNumber: '51H-999.99',
            startTime: '2026-11-20T15:00:00Z',
            endTime: '2026-11-21T01:00:00Z',
            status: 'Pending',
            totalAmount: 120000,
          },
        });

        await bookingService.createBooking({
          lotId: lotGuid,
          slotCode: '',
          vehicleId: 'veh-1',
          licensePlate: '51H-999.99',
          date: '2026-11-20',
          startTime: '22:00',
          endTime: '06:00',
        });

        const body = postSpy.mock.calls[0][1] as { startTime: string; endTime: string };
        expect(new Date(body.endTime).getTime() - new Date(body.startTime).getTime()).toBe(8 * 60 * 60 * 1000);
      });

      it('rejects an unreadable start time before calling the backend', async () => {
        const postSpy = vi.spyOn(bookingApiClient, 'post');
        await expect(
          bookingService.createBooking({
            lotId: lotGuid,
            slotCode: '',
            vehicleId: 'veh-1',
            licensePlate: '51H-999.99',
            date: '2026-13-45',
            startTime: '09:00',
            endTime: '12:00',
          })
        ).rejects.toThrow('Thời gian bắt đầu đặt chỗ không hợp lệ.');
        expect(postSpy).not.toHaveBeenCalled();
      });

      it('rejects a free-text slot code when the lot id resolves to nothing', async () => {
        vi.spyOn(ParkingLotService, 'resolveLotId').mockResolvedValueOnce('');
        const postSpy = vi.spyOn(bookingApiClient, 'post');

        await expect(
          bookingService.createBooking({
            lotId: 'lot-ghost',
            slotCode: 'A-01',
            vehicleId: 'veh-1',
            licensePlate: '51H-999.99',
            date: '2026-11-20',
            startTime: '09:00',
            endTime: '12:00',
          })
        ).rejects.toThrow('Không tìm thấy thông tin ô đỗ xe hợp lệ.');
        expect(postSpy).not.toHaveBeenCalled();
      });

      it('throws the backend message when the pending reservation returns no data', async () => {
        vi.spyOn(bookingApiClient, 'post').mockResolvedValueOnce({
          success: false,
          message: 'Chủ bãi đã đóng cửa.',
          data: undefined,
        } as any);

        await expect(
          bookingService.createBooking({
            lotId: lotGuid,
            slotCode: '',
            vehicleId: 'veh-1',
            licensePlate: '51H-999.99',
            date: '2026-11-20',
            startTime: '09:00',
            endTime: '12:00',
          })
        ).rejects.toThrow('Chủ bãi đã đóng cửa.');
      });

      it('falls back to a generic message when the pending reservation fails without one', async () => {
        vi.spyOn(bookingApiClient, 'post').mockResolvedValueOnce({
          success: false,
          message: '',
          data: undefined,
        } as any);

        await expect(
          bookingService.createBooking({
            lotId: lotGuid,
            slotCode: '',
            vehicleId: 'veh-1',
            licensePlate: '51H-999.99',
            date: '2026-11-20',
            startTime: '09:00',
            endTime: '12:00',
          })
        ).rejects.toThrow('Không thể tạo đơn đặt chỗ.');
      });
    });

    describe('Booking history filters and fallbacks', () => {
      it('maps every lifecycle status filter to its backend value', async () => {
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValue({
          success: true,
          message: 'OK',
          data: { items: [], totalCount: 0, page: 1, pageSize: 10 },
        });

        await bookingService.getMyBookings({ status: 'pending_payment' });
        await bookingService.getMyBookings({ status: 'canceled' });
        await bookingService.getMyBookings({ status: 'cancelled' });
        await bookingService.getMyBookings({ status: 'expired' });

        expect(getSpy.mock.calls[0][0]).toContain('status=Pending');
        expect(getSpy.mock.calls[1][0]).toContain('status=Cancelled');
        expect(getSpy.mock.calls[2][0]).toContain('status=Cancelled');
        expect(getSpy.mock.calls[3][0]).toContain('status=Expired');
      });

      it('sends only the search term and keeps the default paging of an empty history reply', async () => {
        const filter = { status: 'all' as const, search: '  RES-7  ' };
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: { items: [], totalCount: 0 } as any,
        });

        const res = await bookingService.getMyBookings(filter);

        expect(getSpy.mock.calls[0][0]).toBe('/reservations/mine?search=RES-7');
        expect(res).toEqual({ items: [], totalCount: 0, page: 1, pageSize: 10, totalPages: 0 });
      });

      it('returns an empty page when the history endpoint has no body', async () => {
        vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: false,
          message: 'empty',
          data: undefined,
        } as any);

        const res = await bookingService.getMyBookings({ page: 3, pageSize: 5 });

        expect(res).toEqual({ items: [], totalCount: 0, page: 3, pageSize: 5, totalPages: 0 });
      });

      it('uses the requested paging when the backend reply omits it', async () => {
        vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: { items: [], totalCount: 12 } as any,
        });

        const res = await bookingService.getMyBookings({ page: 2, pageSize: 6 });

        expect(res.page).toBe(2);
        expect(res.pageSize).toBe(6);
        expect(res.totalPages).toBe(2);
      });

      it('leaves a booking untouched when its lot has no matching slot metadata', async () => {
        vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: {
            items: [
              {
                id: 'res-no-slot',
                reservationCode: 'RES-NOSLOT',
                parkingLotId: 'lot-9',
                slotId: 'slot-missing',
                slotCode: 'A-01',
                plateNumber: '51H-123.45',
                startTime: '2026-11-09T02:00:00Z',
                endTime: '2026-11-09T05:00:00Z',
                status: 'Confirmed',
                totalAmount: 75000,
              },
            ],
            totalCount: 1,
            page: 1,
            pageSize: 10,
          },
        });
        vi.spyOn(parkingApiClient, 'get').mockImplementation(async (endpoint) => {
          if (String(endpoint).startsWith('/slots?')) {
            return { success: true, message: 'OK', data: [] } as any;
          }
          return { success: true, message: 'OK', data: [] } as any;
        });

        const res = await bookingService.getMyBookings();

        expect(res.items[0].floorNumber).toBeUndefined();
        expect(res.items[0].floorName).toBeUndefined();
        expect(res.items[0].status).toBe('confirmed');
      });

      it('does not mark a booking active while its start time is unreadable', async () => {
        vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: {
            items: [
              {
                id: 'res-bad-time',
                reservationCode: 'RES-BADTIME',
                parkingLotId: 'lot-1',
                slotId: 'slot-1',
                slotCode: 'A-01',
                plateNumber: '51H-123.45',
                startTime: 'not-a-date',
                endTime: 'not-a-date',
                status: 'Confirmed',
                totalAmount: 75000,
              },
            ],
            totalCount: 1,
            page: 1,
            pageSize: 10,
          },
        });
        vi.spyOn(parkingApiClient, 'get').mockImplementation(async (endpoint) => {
          if (String(endpoint).startsWith('/slots?')) {
            return {
              success: true,
              message: 'OK',
              data: [{ id: 'slot-1', floorId: 'floor-1', status: 'Occupied' }],
            } as any;
          }
          return {
            success: true,
            message: 'OK',
            data: [{ id: 'floor-1', floorNumber: 1, name: 'Tầng 1' }],
          } as any;
        });

        const res = await bookingService.getMyBookings();

        expect(res.items[0].status).toBe('confirmed');
        expect(res.items[0].floorNumber).toBe(1);
      });

      it('returns null for a summary without data and for a reservation detail that is missing', async () => {
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: undefined,
        } as any);
        expect(await bookingService.getMyBookingSummary()).toBeNull();
        expect(getSpy).toHaveBeenCalledWith('/reservations/mine/summary');

        getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: undefined } as any);
        expect(await bookingService.getBookingById('res-missing')).toBeNull();

        getSpy.mockRejectedValueOnce(Object.assign(new Error('not found'), { status: 404 }));
        expect(await bookingService.getBookingById('res-404')).toBeNull();

        getSpy.mockRejectedValueOnce(Object.assign(new Error('server down'), { status: 500 }));
        await expect(bookingService.getBookingById('res-500')).rejects.toThrow('server down');
      });

      it('throws the backend message when confirming or cancelling returns no reservation', async () => {
        const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValueOnce({
          success: false,
          message: 'Thanh toán chưa được xác nhận.',
          data: undefined,
        } as any);
        await expect(bookingService.confirmPayment('res-1')).rejects.toThrow('Thanh toán chưa được xác nhận.');

        postSpy.mockResolvedValueOnce({ success: false, message: '', data: undefined } as any);
        await expect(bookingService.confirmPayment('res-1')).rejects.toThrow('Không thể xác nhận thanh toán.');

        const patchSpy = vi.spyOn(bookingApiClient, 'patch').mockResolvedValueOnce({
          success: false,
          message: 'Đơn đã quá giờ thanh toán.',
          data: undefined,
        } as any);
        await expect(bookingService.cancelBooking('res-1')).rejects.toThrow('Đơn đã quá giờ thanh toán.');

        patchSpy.mockResolvedValueOnce({ success: false, message: '', data: undefined } as any);
        await expect(bookingService.cancelBooking('res-1')).rejects.toThrow('Không thể hủy đơn đặt chỗ.');
      });

      it('looks reservations up by code or by plate and tolerates an empty reply', async () => {
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: [
            {
              id: 'res-lookup',
              reservationCode: 'RES-LOOKUP',
              parkingLotId: 'lot-1',
              slotId: 'slot-1',
              slotCode: 'A-01',
              plateNumber: '51H-123.45',
              startTime: '2026-11-09T02:00:00Z',
              endTime: '2026-11-09T05:00:00Z',
              status: 'Pending',
              totalAmount: 75000,
            },
          ],
        });

        const byCode = await bookingService.lookupReservations('lot-1', { code: 'RES-LOOKUP', plate: '51H-123.45' });
        expect(getSpy.mock.calls[0][0]).toBe('/reservations/lookup?lotId=lot-1&code=RES-LOOKUP');
        expect(byCode[0].bookingCode).toBe('RES-LOOKUP');

        getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: undefined } as any);
        const byPlate = await bookingService.lookupReservations('lot-1', { plate: '51H-123.45' });
        expect(getSpy.mock.calls[1][0]).toBe('/reservations/lookup?lotId=lot-1&plate=51H-123.45');
        expect(byPlate).toEqual([]);
      });

      it('lists a staff lot with a search term and returns null when the reply has no body', async () => {
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: { items: [], totalCount: 0, totalPages: 0 },
        });
        const controller = new AbortController();

        const res = await bookingService.getStaffReservations('lot-1', 2, ' 51H ', controller.signal);

        expect(getSpy.mock.calls[0][0]).toBe('/reservations/staff?lotId=lot-1&page=2&search=51H');
        expect(getSpy.mock.calls[0][1]).toEqual({ signal: controller.signal });
        expect(res).toEqual({ items: [], totalCount: 0, totalPages: 0 });

        getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: undefined } as any);
        expect(await bookingService.getStaffReservations('lot-1', 1, '   ')).toBeNull();
        expect(getSpy.mock.calls[1][0]).toBe('/reservations/staff?lotId=lot-1&page=1');
      });
    });

    describe('Availability and schedule queries', () => {
      const lotGuid = '11111111-1111-1111-1111-111111111111';

      it('returns an empty availability list for a lot that cannot be resolved', async () => {
        vi.spyOn(ParkingLotService, 'resolveLotId').mockRejectedValueOnce(new Error('offline'));
        expect(await bookingService.getAvailability('', 'a', 'b')).toEqual([]);
        expect(await bookingService.getAvailability('nope', 'a', 'b')).toEqual([]);
      });

      it('unwraps a legacy { data } availability payload and omits the floor filter', async () => {
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: [{ id: 'slot-1', slotCode: 'A-01' }],
        } as any);

        const slots = await bookingService.getAvailability(lotGuid, '2026-11-20T03:00:00.000Z', '2026-11-20T05:00:00.000Z');

        expect(getSpy.mock.calls[0][0]).not.toContain('&floor=');
        expect(slots).toHaveLength(1);
      });

      it('returns no slots when the availability reply is not a list', async () => {
        vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce(null as any);
        expect(await bookingService.getAvailability(lotGuid, 'a', 'b')).toEqual([]);
      });

      it('returns no schedules for an unresolved lot and tolerates a non-list reply', async () => {
        expect(await bookingService.getSlotSchedules('', 'a', 'b')).toEqual([]);

        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce(null as any);
        const schedules = await bookingService.getSlotSchedules(lotGuid, 'a', 'b');
        expect(schedules).toEqual([]);
        expect(getSpy.mock.calls[0][0]).not.toContain('slotCode=');
      });
    });

    describe('Fee tariff and duration fallbacks', () => {
      it('charges a full 24 hours plus extension blocks for a stay longer than a day', () => {
        const longStay = bookingService.calculateFees(30);
        // 24h = 30.000 first block + 23 hourly hours; 6h over = one 720-minute extension block.
        expect(longStay.estimatedParkingFee).toBe(30000 + 23 * 10000 + 75000);
        expect(longStay.totalFee).toBe(longStay.estimatedParkingFee);
      });

      it('charges no base fee when the stay has no measurable duration', () => {
        const zero = bookingService.calculateFees(0);
        expect(zero.estimatedParkingFee).toBe(0);
        expect(zero.overnightFee).toBe(0);
        expect(zero.totalFee).toBe(0);
      });

      it('ignores date parameters that do not parse into a real day and falls back to the duration hours', () => {
        const fees = bookingService.calculateFees(2, 'standard', null, {
          startDate: '2026-13-45',
          startTime: '10:00',
          endDate: '2026-13-45',
          endTime: '12:00',
        });
        expect(fees.estimatedParkingFee).toBe(40000);
        expect(fees.isOvernightApplied).toBe(false);
      });

      it('skips the overnight surcharge when the end time is not after the start time', () => {
        const backwards = bookingService.calculateFees(2, 'standard', null, {
          startDate: '2026-11-04',
          startTime: '06:00',
          endDate: '2026-11-03',
          endTime: '22:00',
        });
        expect(backwards.isOvernightApplied).toBe(false);
        expect(backwards.overnightFee).toBe(0);
      });

      it('accepts a custom overnight window and rounds partial hours up', () => {
        const fees = bookingService.calculateFees(2.1, 'standard', {
          id: 'p-overnight',
          parkingLotId: 'lot-1',
          version: 1,
          effectiveFrom: '2026-01-01T00:00:00Z',
          graceMinutes: 0,
          roundingMinutes: 30,
          firstBlockMinutes: 60,
          firstBlockPrice: 20000,
          hourlyPrice: 10000,
          extendedBlockMinutes: 720,
          extendedBlockPrice: 60000,
          overnightFee: 40000,
          overnightStart: '23:00',
          overnightEnd: '05:00',
          monthlyFee: 1500000,
          maxDynamicMultiplier: 1.5,
        }, {
          startDate: '2026-11-03',
          startTime: '23:30',
          endDate: '2026-11-04',
          endTime: '05:30',
        });
        expect(fees.isOvernightApplied).toBe(true);
        expect(fees.overnightFee).toBe(40000);
      });

      it('falls back to parsing hour:minute parts when the full date-time is unreadable', () => {
        expect(bookingService.calculateDurationHoursWithDates('2026-13-45', '08:00', '2026-13-45', '10:00')).toBe(2);
        expect(bookingService.calculateDurationHoursWithDates('2026-11-20', '10:00', '2026-11-20', '09:00')).toBe(0.25);
        expect(bookingService.calculateDurationHoursWithDates('', '', '', '')).toBe(0.25);
      });

      it('returns the quantity-based fee for a monthly booking without a discount', () => {
        const monthly = bookingService.calculateFees(720, 'standard', {
          id: 'p-monthly-2',
          parkingLotId: 'lot-1',
          version: 1,
          effectiveFrom: '2026-01-01T00:00:00Z',
          graceMinutes: 0,
          roundingMinutes: 15,
          firstBlockMinutes: 90,
          firstBlockPrice: 30000,
          hourlyPrice: 10000,
          extendedBlockMinutes: 720,
          extendedBlockPrice: 75000,
          overnightFee: 50000,
          overnightStart: '22:00',
          overnightEnd: '06:00',
          monthlyFee: 2000000,
          maxDynamicMultiplier: 1.5,
        }, undefined, 'monthly');
        expect(monthly.totalFee).toBe(2000000);
        expect(monthly.hourlyRate).toBe(0);
        expect(monthly.isOvernightApplied).toBe(false);
      });
    });

    describe('status, refund and fee helpers with unusual input', () => {
      it('treats non-finite interval bounds as no overlap', () => {
        expect(doTimeIntervalsOverlap(Number.NaN, 10, 0, 10)).toBe(false);
        expect(doTimeIntervalsOverlap(0, Number.POSITIVE_INFINITY, 0, 10)).toBe(false);
      });

      it('falls back to pending_payment for an unrecognised backend status', () => {
        const booking = toBooking({
          id: 'res-unknown',
          reservationCode: 'RES-UNKNOWN',
          parkingLotId: 'lot-1',
          slotId: 'slot-1',
          slotCode: 'A-01',
          plateNumber: '51H-123.45',
          startTime: '2026-11-20T02:00:00Z',
          endTime: '2026-11-20T05:00:00Z',
          status: 'SomethingNew',
          totalAmount: 50000,
        });
        expect(booking.status).toBe('pending_payment');
        expect(booking.paymentStatus).toBe('unpaid');
      });

      it('falls back to pending_payment when the backend sends no status at all', () => {
        const booking = toBooking({
          id: 'res-no-status',
          reservationCode: 'RES-NOSTATUS',
          parkingLotId: 'lot-1',
          slotId: 'slot-1',
          slotCode: 'A-01',
          plateNumber: '51H-123.45',
          startTime: '2026-11-20T02:00:00Z',
          endTime: '2026-11-20T05:00:00Z',
          totalAmount: 50000,
        } as BackendReservationDto);
        expect(booking.status).toBe('pending_payment');
        expect(booking.paymentStatus).toBe('unpaid');
      });

      it('keeps a confirmed cancellation paid when it has no cancelled time to judge the refund by', () => {
        const booking = toBooking({
          id: 'res-cancel-legacy',
          reservationCode: 'RES-CLEGACY',
          parkingLotId: 'lot-1',
          slotId: 'slot-1',
          slotCode: 'A-01',
          plateNumber: '51H-123.45',
          startTime: '2026-11-20T12:00:00Z',
          endTime: '2026-11-20T15:00:00Z',
          status: 'Cancelled',
          totalAmount: 50000,
          confirmedAt: '2026-11-20T06:00:00Z',
        });
        expect(booking.cancellationRefundPercent).toBe(0);
        expect(booking.paymentStatus).toBe('paid');
      });

      it('derives a full refund for a confirmed cancellation made more than an hour before start', () => {
        const booking = toBooking({
          id: 'res-cancel-early',
          reservationCode: 'RES-CEARLY',
          parkingLotId: 'lot-1',
          slotId: 'slot-1',
          slotCode: 'A-01',
          plateNumber: '51H-123.45',
          startTime: '2026-11-20T12:00:00Z',
          endTime: '2026-11-20T15:00:00Z',
          status: 'Cancelled',
          totalAmount: 50000,
          confirmedAt: '2026-11-20T06:00:00Z',
          cancelledAt: '2026-11-20T08:00:00Z',
        });
        expect(booking.cancellationRefundPercent).toBe(100);
        expect(booking.paymentStatus).toBe('refunded');
      });

      it('marks an unpaid expired booking as refunded when it carries a refund amount', () => {
        const booking = toBooking({
          id: 'res-expired-refund',
          reservationCode: 'RES-EXPREF',
          parkingLotId: 'lot-1',
          slotId: 'slot-1',
          slotCode: 'A-01',
          plateNumber: '51H-123.45',
          startTime: '2026-11-20T02:00:00Z',
          endTime: '2026-11-20T05:00:00Z',
          status: 'Expired',
          totalAmount: 50000,
          refundAmount: 50000,
        });
        expect(booking.status).toBe('canceled');
        expect(booking.paymentStatus).toBe('refunded');
      });

      it('returns null refund outcomes for bookings that were never cancelled', () => {
        expect(getPaidCancellationRefundOutcome({
          status: 'confirmed',
          paymentStatus: 'paid',
        } as any)).toBeNull();
      });

      it('skips the overnight surcharge when the tariff night window cannot be read', () => {
        const fees = bookingService.calculateFees(8, 'standard', {
          id: 'p-bad-night',
          parkingLotId: 'lot-1',
          version: 1,
          effectiveFrom: '2026-01-01T00:00:00Z',
          graceMinutes: 0,
          roundingMinutes: 15,
          firstBlockMinutes: 90,
          firstBlockPrice: 30000,
          hourlyPrice: 10000,
          extendedBlockMinutes: 720,
          extendedBlockPrice: 75000,
          overnightFee: 50000,
          overnightStart: 'not-a-time',
          overnightEnd: '06:00',
          monthlyFee: 1600000,
          maxDynamicMultiplier: 1.5,
        }, {
          startDate: '2026-11-03',
          startTime: '22:00',
          endDate: '2026-11-04',
          endTime: '06:00',
        });
        expect(fees.isOvernightApplied).toBe(false);
        expect(fees.overnightFee).toBe(0);
      });

      it('counts an overnight stay whose night window does not cross midnight', () => {
        const fees = bookingService.calculateFees(4, 'standard', {
          id: 'p-early-night',
          parkingLotId: 'lot-1',
          version: 1,
          effectiveFrom: '2026-01-01T00:00:00Z',
          graceMinutes: 0,
          roundingMinutes: 15,
          firstBlockMinutes: 90,
          firstBlockPrice: 30000,
          hourlyPrice: 10000,
          extendedBlockMinutes: 720,
          extendedBlockPrice: 75000,
          overnightFee: 20000,
          overnightStart: '00:00',
          overnightEnd: '05:00',
          monthlyFee: 1600000,
          maxDynamicMultiplier: 1.5,
        }, {
          startDate: '2026-11-03',
          startTime: '01:00',
          endDate: '2026-11-03',
          endTime: '04:00',
        });
        expect(fees.isOvernightApplied).toBe(true);
        expect(fees.overnightFee).toBe(20000);
      });

      it('ignores date parameters whose time part is not HH:mm', () => {
        const fees = bookingService.calculateFees(2, 'standard', null, {
          startDate: '2026/11/03',
          startTime: '10:00',
          endDate: '2026/11/03',
          endTime: '12:00',
        });
        expect(fees.estimatedParkingFee).toBe(40000);
      });

      it('falls back to the minimum duration when only the date-time is unreadable', () => {
        expect(bookingService.calculateDurationHoursWithDates('2026-13-45', 'ab:00', '2026-13-45', '12:00')).toBe(0.25);
      });

      it('defaults the times of a booking that omits them', async () => {
        const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValueOnce({
          success: true,
          message: 'Created',
          data: {
            id: 'res-default-times',
            reservationCode: 'RES-DEFAULTS',
            parkingLotId: '7ff6456d-4d25-4e80-84a0-5b4a4bf11659',
            slotId: 'slot-auto',
            slotCode: 'A-09',
            plateNumber: '51H-999.99',
            startTime: '2026-11-20T02:00:00Z',
            endTime: '2026-11-20T05:00:00Z',
            status: 'Pending',
            totalAmount: 50000,
          },
        });

        await bookingService.createBooking({
          lotId: '7ff6456d-4d25-4e80-84a0-5b4a4bf11659',
          slotCode: '',
          vehicleId: 'veh-1',
          licensePlate: '51H-999.99',
          date: '2026-11-20',
        } as any);

        const body = postSpy.mock.calls[0][1] as { startTime: string; endTime: string };
        expect(new Date(body.startTime).getHours()).toBe(9);
        expect(new Date(body.endTime).getHours()).toBe(12);
      });

      it('drops an unknown status filter instead of guessing a backend value', async () => {
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: { items: [], totalCount: 0 },
        } as any);

        await bookingService.getMyBookings({ status: 'weird' as any });

        expect(getSpy.mock.calls[0][0]).toBe('/reservations/mine');
      });

      it('fills the paging defaults of an empty history reply when no filter paging was sent', async () => {
        vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: false,
          message: 'no body',
          data: undefined,
        } as any);

        const res = await bookingService.getMyBookings({ status: 'confirmed' });

        expect(res).toEqual({ items: [], totalCount: 0, page: 1, pageSize: 10, totalPages: 0 });
      });

      it('handles a history reply that omits items and total count', async () => {
        vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: { page: 1, pageSize: 10 } as any,
        });

        const res = await bookingService.getMyBookings();

        expect(res.items).toEqual([]);
        expect(res.totalCount).toBe(0);
        expect(res.totalPages).toBe(0);
      });

      it('sends a staff lookup with neither a code nor a plate as a plain lot query', async () => {
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: [],
        });

        expect(await bookingService.lookupReservations('lot-1', {})).toEqual([]);
        expect(getSpy.mock.calls[0][0]).toBe('/reservations/lookup?lotId=lot-1');
      });
    });

    describe('Booking extension endpoints', () => {
      it('requests extend quote with AbortSignal and throws server message on failure', async () => {
        const controller = new AbortController();
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: {
            reservationId: 'res-1',
            currentEndTime: '2026-12-02T05:00:00Z',
            newEndTime: '2026-12-02T06:00:00Z',
            extraMinutes: 60,
            amountVnd: 20000,
            available: true,
            reason: null,
          },
        });

        const quote = await bookingService.getExtendQuote('res/1', '2026-12-02T06:00:00Z', controller.signal);
        expect(getSpy).toHaveBeenCalledWith(
          '/reservations/res%2F1/extend-quote?newEndTime=2026-12-02T06%3A00%3A00Z',
          { signal: controller.signal }
        );
        expect(quote.available).toBe(true);
        expect(quote.amountVnd).toBe(20000);

        getSpy.mockResolvedValueOnce({ success: false, message: 'Không thể gia hạn.', data: undefined } as any);
        await expect(bookingService.getExtendQuote('res-1', '2026-12-02T06:00:00Z')).rejects.toThrow(
          'Không thể gia hạn.'
        );
      });

      it('posts booking extension request and confirms extension payment', async () => {
        const postSpy = vi
          .spyOn(bookingApiClient, 'post')
          .mockResolvedValueOnce({
            success: true,
            message: 'OK',
            data: {
              id: 'ext-1',
              reservationId: 'res-1',
              oldEndTime: '2026-12-02T05:00:00Z',
              newEndTime: '2026-12-02T06:00:00Z',
              amountVnd: 20000,
              payNow: true,
              status: 'AwaitingPayment',
            },
          })
          .mockResolvedValueOnce({
            success: true,
            message: 'Paid',
            data: {
              id: 'ext-1',
              reservationId: 'res-1',
              oldEndTime: '2026-12-02T05:00:00Z',
              newEndTime: '2026-12-02T06:00:00Z',
              amountVnd: 20000,
              payNow: true,
              status: 'Paid',
            },
          });

        const ext = await bookingService.extendBooking('res/1', {
          newEndTime: '2026-12-02T06:00:00Z',
          payNow: true,
        });
        expect(postSpy).toHaveBeenNthCalledWith(1, '/reservations/res%2F1/extend', {
          newEndTime: '2026-12-02T06:00:00Z',
          payNow: true,
        });
        expect(ext.status).toBe('AwaitingPayment');

        const confirmed = await bookingService.confirmExtensionPayment('res/1', 'ext/1');
        expect(postSpy).toHaveBeenNthCalledWith(
          2,
          '/reservations/res%2F1/extensions/ext%2F1/confirm-payment'
        );
        expect(confirmed.status).toBe('Paid');
      });

      it('throws server message when extendBooking or confirmExtensionPayment fails', async () => {
        const postSpy = vi
          .spyOn(bookingApiClient, 'post')
          .mockResolvedValueOnce({ success: false, message: 'Trùng lịch đặt kế tiếp.' } as any)
          .mockResolvedValueOnce({ success: false, message: 'Chưa thanh toán ví.' } as any);

        await expect(
          bookingService.extendBooking('res-1', { newEndTime: '2026-12-02T06:00:00Z', payNow: false })
        ).rejects.toThrow('Trùng lịch đặt kế tiếp.');

        await expect(bookingService.confirmExtensionPayment('res-1', 'ext-1')).rejects.toThrow(
          'Chưa thanh toán ví.'
        );
        expect(postSpy).toHaveBeenCalledTimes(2);
      });
    });
  });
