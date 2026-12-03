import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BookingHistoryView from '../BookingHistoryView';
import { bookingService } from '@/services/api/booking.service';
import { BookingReservation } from '@/domain/entities/booking.entity';
import { useUserStore } from '@/stores/useUserStore';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const mk = (over: Partial<BookingReservation> = {}): BookingReservation => ({
  id: 'b1',
  bookingCode: 'RES-1',
  lotId: 'l',
  lotName: 'Bãi A',
  slotCode: 'A-01',
  licensePlate: '51H-1',
  totalFee: 48000,
  status: 'confirmed',
  paymentStatus: 'paid',
  startDate: '2030-01-04',
  startTime: '17:00',
  endDate: '2030-01-04',
  endTime: '19:00',
  ...over,
});

const load = (items: BookingReservation[]) =>
  vi.spyOn(bookingService, 'getMyBookings').mockResolvedValue({
    items,
    totalCount: items.length,
    page: 1,
    pageSize: 10,
    totalPages: 1,
  } as never);

const renderView = () =>
  render(
    <MemoryRouter>
      <BookingHistoryView onContinuePayment={vi.fn()} />
    </MemoryRouter>
  );

describe('BookingHistoryView peak-hour note', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useUserStore.setState({ isLoggedIn: true, role: 'user' });
  });

  it('shows the note with the locked surcharge amount', async () => {
    load([mk({ peakSurcharge: 8000, peakMinutes: 120 })]);
    renderView();

    await screen.findByText('RES-1');
    expect(screen.getByText('Đã gồm phụ thu giờ cao điểm 8.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('48.000 đ')).toBeInTheDocument();
  });

  it.each([0, -1, undefined])('hides the note when the surcharge is %s', async (peakSurcharge) => {
    load([mk({ peakSurcharge: peakSurcharge as number | undefined, totalFee: 40000 })]);
    renderView();

    await screen.findByText('RES-1');
    expect(screen.queryByText(/phụ thu giờ cao điểm/i)).not.toBeInTheDocument();
    expect(screen.getByText('40.000 đ')).toBeInTheDocument();
  });

  it('shows the note only on the rows that carry a surcharge', async () => {
    load([
      mk({ id: 'b1', bookingCode: 'RES-1', peakSurcharge: 7000, totalFee: 47000 }),
      mk({ id: 'b2', bookingCode: 'RES-2', peakSurcharge: 0, totalFee: 40000 }),
    ]);
    renderView();

    await screen.findByText('RES-2');
    expect(screen.getAllByText(/Đã gồm phụ thu giờ cao điểm/)).toHaveLength(1);
    expect(screen.getByText('Đã gồm phụ thu giờ cao điểm 7.000 ₫')).toBeInTheDocument();
    expect(screen.queryByText(/\+20%/)).not.toBeInTheDocument();
  });
});
