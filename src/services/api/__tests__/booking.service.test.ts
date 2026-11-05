import { describe, it, expect, beforeEach, vi } from 'vitest';
import { bookingService, getEffectiveBookingStatus, addOneMonth, checkIsOvernightWindow } from '../booking.service';
import { bookingApiClient } from '../apiClient';
import { BookingReservation } from '@/domain/entities/booking.entity';

  describe('bookingService (Backend API Client & Domain Utilities)', () => {
    beforeEach(() => {
      vi.restoreAllMocks();
    });

    describe('Pure Domain & Fee Calculations', () => {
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

        it('calculates fees for standard and EV slots', () => {
          const standardFees = bookingService.calculateFees(3, 'standard');
          expect(standardFees.reservationFee).toBe(15000);
          expect(standardFees.estimatedParkingFee).toBe(60000); // 3 * 20000
          expect(standardFees.totalFee).toBe(75000);

        const evFees = bookingService.calculateFees(2, 'ev');
        expect(evFees.reservationFee).toBe(15000);
        expect(evFees.estimatedParkingFee).toBe(60000); // 2 * 30000
        expect(evFees.totalFee).toBe(75000);

          const monthlyFees = bookingService.calculateFees(720, 'standard', null, undefined, 'monthly');
          expect(monthlyFees.totalFee).toBe(1600000);
          expect(monthlyFees.estimatedParkingFee).toBe(1600000);
          expect(monthlyFees.reservationFee).toBe(0);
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

          // 2 hours standard parking with custom policy (2 * 25.000 = 50.000 + 15.000 = 65.000)
          const customStandard = bookingService.calculateFees(2, 'standard', customPolicy);
          expect(customStandard.hourlyRate).toBe(25000);
          expect(customStandard.estimatedParkingFee).toBe(50000);
          expect(customStandard.totalFee).toBe(65000);

            // 15 minutes parking benefits from grace period: parking fee is 0, only reservation fee
            const graceParking = bookingService.calculateFees(0.25, 'standard', customPolicy);
            expect(graceParking.isGraceApplied).toBe(true);
          expect(graceParking.estimatedParkingFee).toBe(0);
          expect(graceParking.totalFee).toBe(15000);

          // Overnight parking (22:00 to 06:00 next day) includes overnight surcharge
          const overnightParking = bookingService.calculateFees(8, 'standard', customPolicy, {
            startDate: '2026-11-03',
            startTime: '22:00',
            endDate: '2026-11-04',
            endTime: '06:00',
          });
          expect(overnightParking.isOvernightApplied).toBe(true);
          expect(overnightParking.overnightFee).toBe(60000);
          expect(overnightParking.totalFee).toBe(15000 + 8 * 25000 + 60000);
        });

          it('calculates 1 month date addition accurately', () => {
          expect(addOneMonth('2026-11-05')).toBe('2026-12-05');
          expect(addOneMonth('2026-12-31')).toBe('2027-01-31');
        });

      it('detects overnight window correctly', () => {
        expect(checkIsOvernightWindow('2026-11-05', '23:00', '2026-11-06', '05:00')).toBe(true);
        expect(checkIsOvernightWindow('2026-11-05', '09:00', '2026-11-05', '12:00')).toBe(false);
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

        // 3. Active: paid, opened to use (10m before start until end, e.g. at 08:52 for 09:00 start)
        const timeAt0852 = new Date(2026, 10, 5, 8, 52).getTime();
        expect(getEffectiveBookingStatus(bPaid, timeAt0852)).toBe('active');

        const timeAt1130 = new Date(2026, 10, 5, 11, 30).getTime();
        expect(getEffectiveBookingStatus(bPaid, timeAt1130)).toBe('active');

        // 4. Expired: paid, over end time (e.g. at 12:05 for 12:00 end)
        const timeAt1205 = new Date(2026, 10, 5, 12, 5).getTime();
        expect(getEffectiveBookingStatus(bPaid, timeAt1205)).toBe('expired');
      });

        it('generates VietQR image URL with correct parameters', () => {
        const qrUrl = bookingService.getVietQrUrl('BK-123456', 75000);
        expect(qrUrl).toContain('MBBANK-090912345678');
        expect(qrUrl).toContain('amount=75000');
        expect(qrUrl).toContain('SPACEIN%20BK-123456');
      });
  });

    describe('Backend API Endpoints Integration (APIDESIGN.md)', () => {
      it('creates booking via POST /bookings with APIDESIGN payload', async () => {
        const mockBooking: BookingReservation = {
          id: 'c1f7b8a2-39d1-419b-bc82-95a3df1092ef',
          bookingCode: 'BK-306608',
          lotId: '7ff6456d-4d25-4e80-84a0-5b4a4bf11659',
          lotName: 'Bãi xe nhiều tầng A',
          slotCode: 'A-01',
          licensePlate: '23B-234.56',
          bookingType: 'hourly',
          startDate: '2026-11-05',
          endDate: '2026-11-05',
          startTime: '09:00',
          endTime: '12:00',
          totalFee: 75000,
          status: 'pending_payment',
          paymentExpiresAt: '2026-11-05T09:30:00Z',
          remainingSeconds: 900,
          payment: {
            bankName: 'Ngân hàng TMCP Quân đội (MB)',
            accountName: 'SPACEIN PARKING SYSTEM',
            accountNumber: '090912345678',
            amount: 75000,
            transferContent: 'SPACEIN BK-306608',
            qrUrl: 'https://img.vietqr.io/image/MBBANK-090912345678-compact2.png',
          },
        };

        const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValueOnce({
          success: true,
          message: 'Created',
          data: mockBooking,
        });

      const res = await bookingService.createBooking({
        lotId: '7ff6456d-4d25-4e80-84a0-5b4a4bf11659',
        slotCode: 'A-01',
        vehicleId: '5d420a35-ba00-4c42-bd93-4317dcd4571c',
        licensePlate: '23B-234.56',
        bookingType: 'hourly',
        date: '2026-11-05',
        startDate: '2026-11-05',
        endDate: '2026-11-05',
        startTime: '09:00',
        endTime: '12:00',
      });

          expect(postSpy).toHaveBeenCalledWith('/bookings', {
            lotId: '7ff6456d-4d25-4e80-84a0-5b4a4bf11659',
            slotCode: 'A-01',
            vehicleId: '5d420a35-ba00-4c42-bd93-4317dcd4571c',
            licensePlate: '23B-234.56',
            bookingType: 'hourly',
            startDate: '2026-11-05',
            endDate: '2026-11-05',
            startTime: '09:00',
            endTime: '12:00',
          });
          expect(res.bookingCode).toBe('BK-306608');
        expect(res.remainingSeconds).toBe(900);
        expect(res.payment?.qrUrl).toBeDefined();
      });

      it('retrieves my bookings via GET /bookings/my-bookings with query parameters', async () => {
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: {
            items: [],
            totalCount: 0,
            page: 1,
            pageSize: 7,
            totalPages: 1,
          },
        });

      const res = await bookingService.getMyBookings({
        page: 1,
        pageSize: 7,
        status: 'confirmed',
        search: 'BK-123',
      });

        expect(getSpy).toHaveBeenCalledWith(
          '/bookings/my-bookings?page=1&pageSize=7&status=confirmed&search=BK-123'
        );
        expect(res.page).toBe(1);
        expect(res.pageSize).toBe(7);
      });

      it('retrieves single booking detail via GET /bookings/{id}', async () => {
        const getSpy = vi.spyOn(bookingApiClient, 'get').mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: {
            id: 'bk-123',
            bookingCode: 'BK-123456',
            lotId: 'lot-1',
            slotCode: 'A-01',
            licensePlate: '51H-123.45',
            startDate: '2026-11-05',
            startTime: '09:00',
            endTime: '12:00',
            totalFee: 75000,
            status: 'confirmed',
          } as any,
        });

        const res = await bookingService.getBookingById('bk-123');
        expect(getSpy).toHaveBeenCalledWith('/bookings/bk-123');
        expect(res?.bookingCode).toBe('BK-123456');
      });

      it('confirms payment via POST /bookings/{id}/confirm', async () => {
        const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValueOnce({
          success: true,
          message: 'Confirmed',
          data: {
            id: 'bk-123',
            bookingCode: 'BK-123456',
            status: 'confirmed',
            confirmedAt: '2026-11-05T09:03:00Z',
          } as any,
        });

        const res = await bookingService.confirmPayment('bk-123', 'VietQR', 'MB-123456');
        expect(postSpy).toHaveBeenCalledWith('/bookings/bk-123/confirm', {
          paymentMethod: 'VietQR',
          transactionRef: 'MB-123456',
        });
        expect(res.status).toBe('confirmed');
      });

      it('cancels booking via POST /bookings/{id}/cancel', async () => {
        const postSpy = vi.spyOn(bookingApiClient, 'post').mockResolvedValueOnce({
          success: true,
          message: 'Cancelled',
          data: {
            id: 'bk-123',
            bookingCode: 'BK-123456',
            status: 'canceled',
            cancelledAt: '2026-11-05T09:08:00Z',
          } as any,
        });

        const res = await bookingService.cancelBooking('bk-123');
        expect(postSpy).toHaveBeenCalledWith('/bookings/bk-123/cancel');
        expect(res.status).toBe('canceled');
      });
    });
  });
