import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  usePendingBookingStore,
  getRemainingHoldSeconds,
  ACTIVE_PENDING_BOOKING_KEY,
} from '../usePendingBookingStore';
import { bookingService } from '@/services/api/booking.service';
import type { BookingReservation } from '@/domain/entities/booking.entity';

const NOW = Date.now();

const makeBooking = (overrides: Partial<BookingReservation> = {}): BookingReservation => ({
  id: 'bk-1',
  bookingCode: 'BK001',
  lotId: 'lot-1',
  slotCode: 'A-01',
  licensePlate: '59A-12345',
  startDate: '2026-11-27',
  startTime: '09:00',
  endTime: '10:00',
  totalFee: 20000,
  status: 'pending_payment',
  paymentStatus: 'unpaid',
  ...overrides,
});

describe('usePendingBookingStore', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    usePendingBookingStore.setState({ pendingBooking: null, lastFetchedAt: 0 });
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('getRemainingHoldSeconds', () => {
    it('returns zero when there is no booking', () => {
      expect(getRemainingHoldSeconds(null)).toBe(0);
      expect(getRemainingHoldSeconds(undefined)).toBe(0);
    });

    it('counts down the seconds left until the payment hold expires', () => {
      vi.useFakeTimers();
      vi.setSystemTime(NOW);

      const booking = makeBooking({ paymentExpiresAt: new Date(NOW + 90_000).toISOString() });

      expect(getRemainingHoldSeconds(booking)).toBe(90);
    });

    it('returns zero once the hold has already expired', () => {
      vi.useFakeTimers();
      vi.setSystemTime(NOW);

      const booking = makeBooking({ paymentExpiresAt: new Date(NOW - 1_000).toISOString() });

      expect(getRemainingHoldSeconds(booking)).toBe(0);
    });

    it('uses the backend countdown when the expiry timestamp cannot be read', () => {
      const booking = makeBooking({ paymentExpiresAt: 'not-a-date', remainingSeconds: 300 });

      expect(getRemainingHoldSeconds(booking)).toBe(300);
    });

    it('never reports negative seconds from the backend countdown', () => {
      const booking = makeBooking({ remainingSeconds: -12 });

      expect(getRemainingHoldSeconds(booking)).toBe(0);
    });

    it('returns zero when neither an expiry nor a countdown is present', () => {
      expect(getRemainingHoldSeconds(makeBooking())).toBe(0);
    });
  });

  describe('setPendingBooking', () => {
    it('keeps a pending booking with time left on the hold and remembers its id', () => {
      const booking = makeBooking({ paymentExpiresAt: new Date(NOW + 600_000).toISOString() });

      usePendingBookingStore.getState().setPendingBooking(booking);

      expect(usePendingBookingStore.getState().pendingBooking?.id).toBe('bk-1');
      expect(sessionStorage.getItem(ACTIVE_PENDING_BOOKING_KEY)).toBe('bk-1');
    });

    it('drops a booking whose payment status is no longer pending', () => {
      usePendingBookingStore.getState().setPendingBooking(makeBooking({ status: 'confirmed' }));

      expect(usePendingBookingStore.getState().pendingBooking).toBeNull();
      expect(sessionStorage.getItem(ACTIVE_PENDING_BOOKING_KEY)).toBeNull();
    });

    it('drops a pending booking whose hold has already run out', () => {
      usePendingBookingStore.setState({ pendingBooking: makeBooking() });
      sessionStorage.setItem(ACTIVE_PENDING_BOOKING_KEY, 'bk-1');

      usePendingBookingStore.getState().setPendingBooking(
        makeBooking({ paymentExpiresAt: new Date(NOW - 5_000).toISOString() })
      );

      expect(usePendingBookingStore.getState().pendingBooking).toBeNull();
      expect(sessionStorage.getItem(ACTIVE_PENDING_BOOKING_KEY)).toBeNull();
    });

    it('updates the state without touching session storage outside a browser', () => {
      // Arrange
      vi.stubGlobal('window', undefined);

      try {
        // Act
        usePendingBookingStore.getState().setPendingBooking(
          makeBooking({ paymentExpiresAt: new Date(NOW + 600_000).toISOString() })
        );

        // Assert
        expect(usePendingBookingStore.getState().pendingBooking?.id).toBe('bk-1');
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('clears the remembered id when passed null', () => {
      sessionStorage.setItem(ACTIVE_PENDING_BOOKING_KEY, 'bk-1');

      usePendingBookingStore.getState().setPendingBooking(null);

      expect(usePendingBookingStore.getState().pendingBooking).toBeNull();
      expect(sessionStorage.getItem(ACTIVE_PENDING_BOOKING_KEY)).toBeNull();
    });
  });

  describe('clearPendingBooking', () => {
    it('clears the state without touching session storage outside a browser', () => {
      // Arrange
      usePendingBookingStore.setState({ pendingBooking: makeBooking() });
      vi.stubGlobal('window', undefined);

      try {
        // Act
        usePendingBookingStore.getState().clearPendingBooking();

        // Assert
        expect(usePendingBookingStore.getState().pendingBooking).toBeNull();
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('forgets the booking and its remembered id', () => {
      usePendingBookingStore.getState().setPendingBooking(
        makeBooking({ paymentExpiresAt: new Date(NOW + 600_000).toISOString() })
      );

      usePendingBookingStore.getState().clearPendingBooking();

      expect(usePendingBookingStore.getState().pendingBooking).toBeNull();
      expect(usePendingBookingStore.getState().lastFetchedAt).toBeGreaterThan(0);
      expect(sessionStorage.getItem(ACTIVE_PENDING_BOOKING_KEY)).toBeNull();
    });
  });

  describe('fetchPendingBooking', () => {
    it('returns null straight away when there is no token and no booking to drop', async () => {
      // Arrange
      const getSpy = vi.spyOn(bookingService, 'getMyBookings');

      // Act
      const result = await usePendingBookingStore.getState().fetchPendingBooking();

      // Assert
      expect(result).toBeNull();
      expect(getSpy).not.toHaveBeenCalled();
    });

    it('returns null when the store runs without a browser window', async () => {
      // Arrange
      const getSpy = vi.spyOn(bookingService, 'getMyBookings');
      vi.stubGlobal('window', undefined);

      try {
        // Act
        const result = await usePendingBookingStore.getState().fetchPendingBooking();

        // Assert
        expect(result).toBeNull();
        expect(getSpy).not.toHaveBeenCalled();
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('returns null and drops a stale booking when the user has no token', async () => {
      usePendingBookingStore.setState({ pendingBooking: makeBooking(), lastFetchedAt: NOW });
      const getSpy = vi.spyOn(bookingService, 'getMyBookings');

      const result = await usePendingBookingStore.getState().fetchPendingBooking();

      expect(result).toBeNull();
      expect(usePendingBookingStore.getState().pendingBooking).toBeNull();
      expect(getSpy).not.toHaveBeenCalled();
    });

    it('does not call the API again when the cached booking is fresh and still on hold', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(NOW);
      localStorage.setItem('spacein_access_token', 'tok');
      const cached = makeBooking({ paymentExpiresAt: new Date(NOW + 600_000).toISOString() });
      usePendingBookingStore.setState({ pendingBooking: cached, lastFetchedAt: NOW - 1_000 });
      const getSpy = vi.spyOn(bookingService, 'getMyBookings');

      const result = await usePendingBookingStore.getState().fetchPendingBooking();

      expect(result).toBe(cached);
      expect(getSpy).not.toHaveBeenCalled();
    });

    it('returns the cached empty result while the cache is still fresh', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(NOW);
      localStorage.setItem('spacein_access_token', 'tok');
      usePendingBookingStore.setState({ pendingBooking: null, lastFetchedAt: NOW - 1_000 });
      const getSpy = vi.spyOn(bookingService, 'getMyBookings');

      const result = await usePendingBookingStore.getState().fetchPendingBooking();

      expect(result).toBeNull();
      expect(getSpy).not.toHaveBeenCalled();
    });

    it('refetches when the cached booking has expired even though the cache is fresh', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(NOW);
      localStorage.setItem('spacein_access_token', 'tok');
      usePendingBookingStore.setState({
        pendingBooking: makeBooking({ paymentExpiresAt: new Date(NOW - 1_000).toISOString() }),
        lastFetchedAt: NOW - 1_000,
      });
      const getSpy = vi
        .spyOn(bookingService, 'getMyBookings')
        .mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 5, totalPages: 0 } as any);

      const result = await usePendingBookingStore.getState().fetchPendingBooking();

      expect(getSpy).toHaveBeenCalledWith({ status: 'pending_payment', pageSize: 5 });
      expect(result).toBeNull();
    });

    it('refetches when forced, even if the cache is fresh', async () => {
      localStorage.setItem('spacein_access_token', 'tok');
      usePendingBookingStore.setState({ pendingBooking: null, lastFetchedAt: NOW });
      const getSpy = vi
        .spyOn(bookingService, 'getMyBookings')
        .mockResolvedValue({ items: [], totalCount: 0, page: 1, pageSize: 5, totalPages: 0 } as any);

      await usePendingBookingStore.getState().fetchPendingBooking(true);

      expect(getSpy).toHaveBeenCalledTimes(1);
    });

    it('picks the first booking still on hold and remembers it', async () => {
      localStorage.setItem('spacein_access_token', 'tok');
      const active = makeBooking({ id: 'bk-active', paymentExpiresAt: new Date(NOW + 600_000).toISOString() });
      vi.spyOn(bookingService, 'getMyBookings').mockResolvedValue({
        items: [
          makeBooking({ id: 'bk-expired', paymentExpiresAt: new Date(NOW - 1_000).toISOString() }),
          active,
        ],
        totalCount: 2,
        page: 1,
        pageSize: 5,
        totalPages: 1,
      } as any);

      const result = await usePendingBookingStore.getState().fetchPendingBooking();

      expect(result?.id).toBe('bk-active');
      expect(usePendingBookingStore.getState().pendingBooking?.id).toBe('bk-active');
      expect(sessionStorage.getItem(ACTIVE_PENDING_BOOKING_KEY)).toBe('bk-active');
    });

    it('returns null and forgets the id when the API has no booking list', async () => {
      localStorage.setItem('spacein_access_token', 'tok');
      sessionStorage.setItem(ACTIVE_PENDING_BOOKING_KEY, 'stale');
      vi.spyOn(bookingService, 'getMyBookings').mockResolvedValue({} as any);

      const result = await usePendingBookingStore.getState().fetchPendingBooking();

      expect(result).toBeNull();
      expect(usePendingBookingStore.getState().pendingBooking).toBeNull();
      expect(sessionStorage.getItem(ACTIVE_PENDING_BOOKING_KEY)).toBeNull();
    });

    it('keeps the current booking and does not throw when the API call fails', async () => {
      localStorage.setItem('spacein_access_token', 'tok');
      usePendingBookingStore.setState({ pendingBooking: makeBooking({ id: 'bk-kept' }), lastFetchedAt: 0 });
      vi.spyOn(bookingService, 'getMyBookings').mockRejectedValue(new Error('network down'));

      const result = await usePendingBookingStore.getState().fetchPendingBooking();

      expect(result?.id).toBe('bk-kept');
      expect(usePendingBookingStore.getState().pendingBooking?.id).toBe('bk-kept');
      expect(usePendingBookingStore.getState().lastFetchedAt).toBeGreaterThan(0);
    });

    it('shares one request between concurrent calls', async () => {
      localStorage.setItem('spacein_access_token', 'tok');
      const getSpy = vi.spyOn(bookingService, 'getMyBookings').mockResolvedValue({
        items: [],
        totalCount: 0,
        page: 1,
        pageSize: 5,
        totalPages: 0,
      } as any);

      await Promise.all([
        usePendingBookingStore.getState().fetchPendingBooking(true),
        usePendingBookingStore.getState().fetchPendingBooking(true),
      ]);

      expect(getSpy).toHaveBeenCalledTimes(1);
    });
  });
});
