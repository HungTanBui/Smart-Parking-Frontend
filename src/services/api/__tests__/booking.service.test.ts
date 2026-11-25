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
} from '../booking.service';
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

        it('generates VietQR image URL with correct parameters', () => {
        const qrUrl = bookingService.getVietQrUrl('BK-123456', 75000);
        expect(qrUrl).toContain('MBBANK-090912345678');
        expect(qrUrl).toContain('amount=75000');
        expect(qrUrl).toContain('SPACEIN%20BK-123456');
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
  });
