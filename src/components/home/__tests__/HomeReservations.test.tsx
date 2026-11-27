import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HomeReservations } from '../HomeReservations';
import { bookingService } from '@/services/api/booking.service';
import { usePendingBookingStore } from '@/stores/usePendingBookingStore';
import type { BookingReservation } from '@/domain/entities/booking.entity';

vi.mock('@/components/booking/PendingBookingBanner', () => ({
  default: () => <div data-testid="pending-banner" />,
}));

vi.mock('@/services/api/booking.service', async () => {
  const actual = await vi.importActual<typeof import('@/services/api/booking.service')>(
    '@/services/api/booking.service'
  );
  return {
    ...actual,
    bookingService: {
      ...actual.bookingService,
      getMyBookings: vi.fn(),
    },
  };
});

const makeBooking = (overrides: Partial<BookingReservation>): BookingReservation => ({
  id: 'b-1',
  bookingCode: 'BK-001',
  lotId: 'lot-1',
  lotName: 'Bãi Nguyễn Huệ',
  slotId: 'slot-1',
  slotCode: 'A-01',
  vehicleId: 'v-1',
  licensePlate: '51G-123.45',
  startDate: '2026-05-15',
  startTime: '14:00',
  endDate: '2026-05-15',
  endTime: '16:00',
  durationHours: 2,
  totalFee: 40000,
  paymentMethod: 'wallet',
  status: 'confirmed',
  createdAt: '2026-05-15T08:00:00Z',
  ...overrides,
});

describe('HomeReservations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-05-15T10:00:00+07:00'));
    usePendingBookingStore.setState({ pendingBooking: null });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows loading state initially and renders sorted upcoming confirmed reservations (max 2)', async () => {
    let resolvePromise!: (val: { items: BookingReservation[]; totalCount: number; page: number; pageSize: number; totalPages: number }) => void;
    vi.mocked(bookingService.getMyBookings).mockReturnValueOnce(
      new Promise((res) => {
        resolvePromise = res;
      })
    );

    render(
      <MemoryRouter>
        <HomeReservations />
      </MemoryRouter>
    );

    expect(screen.getByText('Đang tải lượt đặt…')).toBeInTheDocument();

    resolvePromise({
      items: [
        // Expired booking -> filtered out
        makeBooking({ id: 'past', startTime: '07:00', endTime: '09:00' }),
        // Later upcoming booking (no lotName -> falls back to bookingCode, no endDate -> falls back to startDate, no slotCode)
        makeBooking({
          id: 'later',
          bookingCode: 'BK-LATER',
          lotName: '',
          slotCode: '',
          startDate: '2026-05-16',
          startTime: '10:00',
          endDate: undefined,
          endTime: '12:00',
          licensePlate: '59A-999.99',
        }),
        // Earlier upcoming booking
        makeBooking({
          id: 'sooner',
          lotName: 'Bãi Lê Lợi',
          slotCode: 'B-08',
          startDate: '2026-05-15',
          startTime: '13:00',
          endDate: '2026-05-15',
          endTime: '15:00',
          licensePlate: '51H-888.88',
        }),
        // Third upcoming -> sliced out
        makeBooking({
          id: 'third',
          lotName: 'Bãi Thứ Ba',
          startDate: '2026-05-17',
          startTime: '09:00',
          endDate: '2026-05-17',
          endTime: '11:00',
        }),
      ],
      totalCount: 4,
      page: 1,
      pageSize: 20,
      totalPages: 1,
    });

    await waitFor(() => {
      expect(screen.getByText('Bãi Lê Lợi')).toBeInTheDocument();
    });

    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual(['Bãi Lê Lợi', 'BK-LATER']);
    expect(screen.getByText(/51H-888\.88 · Ô B-08/)).toBeInTheDocument();
    expect(screen.getByText('59A-999.99')).toBeInTheDocument();
    expect(screen.queryByText('Bãi Thứ Ba')).not.toBeInTheDocument();
  });

  it('shows empty state when no upcoming reservations exist, unless a pending booking is active', async () => {
    vi.mocked(bookingService.getMyBookings).mockResolvedValue({
      items: [],
      totalCount: 0,
      page: 1,
      pageSize: 20,
      totalPages: 0,
    });

    const { unmount } = render(
      <MemoryRouter>
        <HomeReservations />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Bạn chưa có lượt đặt sắp tới')).toBeInTheDocument();
      expect(screen.getByText('Lượt đặt đã xác nhận sẽ xuất hiện tại đây.')).toBeInTheDocument();
    });
    unmount();

    // With pendingBooking present -> empty ticket card is suppressed once ready
    usePendingBookingStore.setState({
      pendingBooking: {
        reservationId: 'r-1',
        bookingCode: 'BK-PEND',
        lotName: 'Bãi A',
        slotCode: 'A-1',
        amount: 20000,
        expiresAtMs: Date.now() + 300_000,
        checkoutUrl: 'https://pay.example.com',
      } as never,
    });

    render(
      <MemoryRouter>
        <HomeReservations />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.queryByText('Đang tải lượt đặt…')).not.toBeInTheDocument();
    });
    expect(screen.queryByText('Bạn chưa có lượt đặt sắp tới')).not.toBeInTheDocument();
  });

  it('shows error state when fetching bookings fails and ignores post-unmount resolutions', async () => {
    vi.mocked(bookingService.getMyBookings).mockRejectedValueOnce(new Error('Network fail'));

    const { unmount } = render(
      <MemoryRouter>
        <HomeReservations />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Chưa tải được lượt đặt')).toBeInTheDocument();
      expect(screen.getByText('Mở danh sách lượt đặt để kiểm tra lại.')).toBeInTheDocument();
    });
    unmount();

    // Unmount before rejection/resolution completes
    let rejectLate!: (err: Error) => void;
    vi.mocked(bookingService.getMyBookings).mockReturnValueOnce(
      new Promise((_, rej) => {
        rejectLate = rej;
      })
    );
    const view = render(
      <MemoryRouter>
        <HomeReservations />
      </MemoryRouter>
    );
    view.unmount();
    await act(async () => {
      rejectLate(new Error('Late error'));
    });
    expect(view.container).toBeEmptyDOMElement();
    expect(screen.queryByText('Chưa tải được lượt đặt')).not.toBeInTheDocument();
  });
});
