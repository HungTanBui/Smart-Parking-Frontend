import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { PendingBookingBanner } from '../PendingBookingBanner';
import type { BookingReservation } from '@/domain/entities/booking.entity';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const mockFetchPendingBooking = vi.fn();
const mockClearPendingBooking = vi.fn();
let mockUserState = {
  isLoggedIn: true,
  role: 'user',
  accessToken: null as string | null,
};
let mockJwtRole: string | null = null;
let mockPendingBooking: BookingReservation | null = null;

vi.mock('@/stores/useUserStore', () => ({
  useUserStore: () => mockUserState,
  extractRoleFromJwt: () => mockJwtRole,
}));

vi.mock('@/stores/usePendingBookingStore', async () => {
  const actual = await vi.importActual<typeof import('@/stores/usePendingBookingStore')>('@/stores/usePendingBookingStore');
  return {
    ...actual,
    usePendingBookingStore: () => ({
      pendingBooking: mockPendingBooking,
      fetchPendingBooking: mockFetchPendingBooking,
      clearPendingBooking: mockClearPendingBooking,
    }),
  };
});

const makeBooking = (overrides: Partial<BookingReservation> = {}): BookingReservation => ({
  id: 'res-123',
  bookingCode: 'BK-2026-99',
  userId: 'u-1',
  lotId: 'lot-1',
  lotName: 'Bãi Vincom Q1',
  slotCode: 'A05',
  licensePlate: '51H-999.99',
  startTime: '2026-11-27T10:00:00Z',
  endTime: '2026-11-27T12:00:00Z',
  totalAmount: 50_000,
  status: 'pending_payment',
  paymentExpiresAt: '2026-11-27T09:02:05Z',
  createdAt: '2026-11-27T08:50:00Z',
  ...overrides,
} as BookingReservation);

describe('PendingBookingBanner', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-27T09:00:00Z'));
    mockNavigate.mockReset();
    mockFetchPendingBooking.mockReset();
    mockClearPendingBooking.mockReset();
    mockUserState = { isLoggedIn: true, role: 'user', accessToken: 'tok' };
    mockJwtRole = null;
    mockPendingBooking = null;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns null without fetching when user is guest or non-bookable role', () => {
    mockUserState = { isLoggedIn: false, role: 'guest', accessToken: null };
    const { container, rerender } = render(
      <MemoryRouter>
        <PendingBookingBanner />
      </MemoryRouter>
    );
    expect(container).toBeEmptyDOMElement();
    expect(mockFetchPendingBooking).not.toHaveBeenCalled();

    // Logged in as operator via JWT role
    mockUserState = { isLoggedIn: true, role: 'user', accessToken: 'tok' };
    mockJwtRole = 'operator';
    rerender(
      <MemoryRouter>
        <PendingBookingBanner />
      </MemoryRouter>
    );
    expect(container).toBeEmptyDOMElement();
    expect(mockFetchPendingBooking).not.toHaveBeenCalled();
  });

  it('fetches pending booking for admin/user and returns null when none exists', () => {
    mockJwtRole = 'admin';
    mockPendingBooking = null;
    const { container } = render(
      <MemoryRouter>
        <PendingBookingBanner />
      </MemoryRouter>
    );
    expect(mockFetchPendingBooking).toHaveBeenCalledTimes(1);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders card and strip variants, navigates on action buttons, and clears when hold expires', () => {
    mockPendingBooking = makeBooking({
      paymentExpiresAt: '2026-11-27T09:00:02Z', // 2 seconds remaining
    });

    const { rerender } = render(
      <MemoryRouter>
        <PendingBookingBanner variant="card" className="my-banner" />
      </MemoryRouter>
    );

    const banner = screen.getByTestId('pending-booking-banner');
    expect(banner).toHaveClass('rounded-2xl', 'my-banner');
    expect(banner).toHaveTextContent('BK-2026-99');
    expect(banner).toHaveTextContent('Bãi Vincom Q1');
    expect(banner).toHaveTextContent('Ô A05');
    expect(banner).toHaveTextContent('51H-999.99');
    expect(banner).toHaveTextContent('00:02');

    fireEvent.click(screen.getByRole('button', { name: 'Xem đơn' }));
    expect(mockNavigate).toHaveBeenCalledWith('/bookings');

    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục thanh toán/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/booking?resume=res-123');

    // Rerender in strip variant without slotCode or lotName
    mockPendingBooking = makeBooking({
      slotCode: '',
      lotName: '',
      paymentExpiresAt: '2026-11-27T09:00:02Z',
    });
    rerender(
      <MemoryRouter>
        <PendingBookingBanner variant="strip" />
      </MemoryRouter>
    );

    expect(screen.getByTestId('pending-booking-banner')).toHaveTextContent('Ô tự phân bổ');
    expect(screen.getByTestId('pending-booking-banner')).not.toHaveTextContent('Bãi Vincom Q1');

    // Advance 2 seconds so hold expires -> clearPendingBooking is called and banner hides
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(mockClearPendingBooking).toHaveBeenCalled();
    expect(screen.queryByTestId('pending-booking-banner')).not.toBeInTheDocument();
  });
});
