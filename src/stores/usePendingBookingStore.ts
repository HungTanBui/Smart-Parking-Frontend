import { create } from 'zustand';
import { BookingReservation } from '@/domain/entities/booking.entity';
import { bookingService, getEffectiveBookingStatus } from '@/services/api/booking.service';

export const ACTIVE_PENDING_BOOKING_KEY = 'spacein_active_pending_booking_id';

export function getRemainingHoldSeconds(booking?: BookingReservation | null): number {
  if (!booking) return 0;
  const expiresAt = booking.paymentExpiresAt ? Date.parse(booking.paymentExpiresAt) : Number.NaN;
  if (Number.isFinite(expiresAt)) {
    return Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
  }
  return Math.max(0, booking.remainingSeconds ?? 0);
}

interface PendingBookingState {
  pendingBooking: BookingReservation | null;
  lastFetchedAt: number;
  setPendingBooking: (booking: BookingReservation | null) => void;
  clearPendingBooking: () => void;
  fetchPendingBooking: (force?: boolean) => Promise<BookingReservation | null>;
}

const CACHE_TTL_MS = 15_000;
let inFlightPendingFetch: Promise<BookingReservation | null> | null = null;

export const usePendingBookingStore = create<PendingBookingState>((set, get) => ({
  pendingBooking: null,
  lastFetchedAt: 0,

  setPendingBooking: (booking) => {
    const active = booking && getEffectiveBookingStatus(booking) === 'pending_payment' && getRemainingHoldSeconds(booking) > 0
      ? booking
      : null;
    if (typeof window !== 'undefined') {
      if (active) {
        sessionStorage.setItem(ACTIVE_PENDING_BOOKING_KEY, active.id);
      } else {
        sessionStorage.removeItem(ACTIVE_PENDING_BOOKING_KEY);
      }
    }
    set({ pendingBooking: active, lastFetchedAt: Date.now() });
  },

  clearPendingBooking: () => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(ACTIVE_PENDING_BOOKING_KEY);
    }
    set({ pendingBooking: null, lastFetchedAt: Date.now() });
  },

  fetchPendingBooking: async (force = false) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('spacein_access_token') : null;
    if (!token) {
      if (get().pendingBooking) set({ pendingBooking: null });
      return null;
    }

    const now = Date.now();
    if (!force && get().lastFetchedAt > 0 && now - get().lastFetchedAt < CACHE_TTL_MS) {
      const current = get().pendingBooking;
      if (!current || getRemainingHoldSeconds(current) > 0) {
        return current;
      }
    }

    if (inFlightPendingFetch) return inFlightPendingFetch;

    inFlightPendingFetch = (async () => {
      try {
        const res = await bookingService.getMyBookings({ status: 'pending_payment', pageSize: 5 });
        const active = (res.items || []).find(
          (item) => getEffectiveBookingStatus(item) === 'pending_payment' && getRemainingHoldSeconds(item) > 0
        ) ?? null;

        if (typeof window !== 'undefined') {
          if (active) {
            sessionStorage.setItem(ACTIVE_PENDING_BOOKING_KEY, active.id);
          } else {
            sessionStorage.removeItem(ACTIVE_PENDING_BOOKING_KEY);
          }
        }
        set({ pendingBooking: active, lastFetchedAt: Date.now() });
        return active;
      } catch {
        set({ lastFetchedAt: Date.now() });
        return get().pendingBooking;
      }
    })().finally(() => {
      inFlightPendingFetch = null;
    });

    return inFlightPendingFetch;
  },
}));
