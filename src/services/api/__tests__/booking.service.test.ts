import { describe, it, expect, beforeEach } from 'vitest';
import { bookingService } from '../booking.service';

describe('bookingService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('calculates duration in hours correctly', () => {
    expect(bookingService.calculateDurationHours('08:00', '10:00')).toBe(2);
    expect(bookingService.calculateDurationHours('08:00', '09:30')).toBe(1.5);
    expect(bookingService.calculateDurationHours('08:00', '08:30')).toBe(0.5);
    expect(bookingService.calculateDurationHours('08:00', '08:15')).toBe(0.25);
    expect(bookingService.calculateDurationHours('10:00', '08:00')).toBe(0.25); // fallback min 15m (0.25h)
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

  it('creates booking with 15-minute expiration timestamp', async () => {
    const now = Date.now();
    const created = await bookingService.createBooking({
      lotId: 'bai-xe-nguyen-hue',
      lotName: 'Bãi xe nhiều tầng A',
      floorNumber: 0,
      floorName: 'Tầng G',
      slotCode: 'A-12',
      vehicleId: 'veh-01',
      licensePlate: '51H-123.45',
      date: '2026-11-03',
      startTime: '09:00',
      endTime: '11:00',
    });

    expect(created.bookingCode).toMatch(/^BK-\d{6}$/);
    expect(created.paymentStatus).toBe('unpaid');
    expect(created.slotCode).toBe('A-12');

    const expiresAtMs = new Date(created.paymentExpiresAt).getTime();
    expect(expiresAtMs).toBeGreaterThan(now + 14 * 60 * 1000);
    expect(expiresAtMs).toBeLessThanOrEqual(now + 16 * 60 * 1000);
  });

  it('paginates bookings with safe bounds', async () => {
    await bookingService.createBooking({
      lotId: 'bai-xe-nguyen-hue',
      floorNumber: 0,
      slotCode: 'A-10',
      vehicleId: 'veh-01',
      licensePlate: '51H-123.45',
      date: '2026-11-03',
      startTime: '09:00',
      endTime: '11:00',
    });
    const res = await bookingService.getMyBookings({ page: 1, pageSize: 10 });
    expect(res.items.length).toBeGreaterThan(0);
    expect(res.page).toBe(1);
    expect(res.pageSize).toBe(10);
    expect(res.totalCount).toBeGreaterThanOrEqual(res.items.length);
  });

  it('confirms payment successfully before expiration', async () => {
    const created = await bookingService.createBooking({
      lotId: 'bai-xe-nguyen-hue',
      floorNumber: 0,
      slotCode: 'A-20',
      vehicleId: 'veh-01',
      licensePlate: '51H-123.45',
      date: '2026-11-03',
      startTime: '10:00',
      endTime: '12:00',
    });

    const confirmed = await bookingService.confirmPayment(created.id);
    expect(confirmed.status).toBe('confirmed');
    expect(confirmed.paymentStatus).toBe('paid');
    expect(confirmed.confirmedAt).toBeDefined();
  });

  it('cancels booking and saves with status cancelled in history list', async () => {
    const created = await bookingService.createBooking({
      lotId: 'bai-xe-nguyen-hue',
      floorNumber: 0,
      slotCode: 'A-30',
      vehicleId: 'veh-01',
      licensePlate: '51H-123.45',
      date: '2026-11-03',
      startTime: '10:00',
      endTime: '12:00',
    });

    const cancelled = await bookingService.cancelBooking(created.id);
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.cancelledAt).toBeDefined();

    const history = await bookingService.getMyBookings();
    const found = history.items.find((item) => item.id === created.id);
    expect(found).toBeDefined();
    expect(found?.status).toBe('cancelled');
  });

  it('marks unpaid booking past expiration with status cancelled in history list', async () => {
    const created = await bookingService.createBooking({
      lotId: 'bai-xe-nguyen-hue',
      floorNumber: 0,
      slotCode: 'A-40',
      vehicleId: 'veh-01',
      licensePlate: '51H-123.45',
      date: '2026-11-03',
      startTime: '10:00',
      endTime: '12:00',
    });

    // Artificially expire the booking
    const all = bookingService._getAllBookings();
    const idx = all.findIndex((b) => b.id === created.id);
    all[idx].paymentExpiresAt = new Date(Date.now() - 60 * 1000).toISOString();
    bookingService._saveBookings(all);

    const history = await bookingService.getMyBookings();
    const found = history.items.find((item) => item.id === created.id);
    expect(found).toBeDefined();
    expect(found?.status).toBe('cancelled');
  });
});

