import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import BookingHistoryView from '../BookingHistoryView';
import { BookingDetailModal } from '../BookingDetailModal';
import { bookingService } from '@/services/api/booking.service';
import { vehicleService } from '@/services/api/vehicle.service';
import { useUserStore } from '@/stores/useUserStore';
import { BookingReservation } from '@/domain/entities/booking.entity';

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() },
  Toaster: () => null,
}));

const sampleBooking: BookingReservation = {
  id: 'res-detail-1',
  bookingCode: 'RES-20261123-999111',
  lotId: 'lot-1',
  lotName: 'Bãi xe Trung tâm A',
  lotAddress: '123 Lê Lợi, Q.1, TP.HCM',
  floorNumber: 1,
  floorName: 'Tầng 1',
  slotId: 'slot-a05',
  slotCode: 'A-05',
  slotType: 'standard',
  licensePlate: '51K-882.99',
  vehicleModel: 'VinFast VF8',
  startDate: '2026-11-23',
  endDate: '2026-11-23',
  startTime: '16:15',
  endTime: '18:15',
  startTimeIso: '2026-11-23T09:15:00.000Z',
  endTimeIso: '2026-11-23T11:15:00.000Z',
  durationHours: 2,
  totalFee: 50000,
  status: 'confirmed',
  paymentStatus: 'paid',
  bookingType: 'hourly',
  createdAt: '2026-11-23T07:00:00.000Z',
  confirmedAt: '2026-11-23T07:02:00.000Z',
  customerName: 'Trần Văn Khách',
  customerPhone: '0909123456',
  customerEmail: 'khach@spacein.vn',
};

describe('BookingDetailModal & BookingHistoryView detail trigger', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches and displays booking details when opened by bookingId', async () => {
    vi.spyOn(bookingService, 'getBookingById').mockResolvedValue(sampleBooking);

    render(
      <BookingDetailModal
        isOpen
        bookingId="res-detail-1"
        onClose={vi.fn()}
      />
    );

    expect(await screen.findByRole('dialog', { name: 'Chi tiết đặt chỗ RES-20261123-999111' })).toBeInTheDocument();
    await waitFor(() => expect(bookingService.getBookingById).toHaveBeenCalledWith('res-detail-1'));
    expect(screen.getByText('Bãi xe Trung tâm A')).toBeInTheDocument();
    expect(screen.getByText('Ô A-05')).toBeInTheDocument();
    expect(screen.getByText('51K-882.99')).toBeInTheDocument();
    expect(screen.getByText(/VinFast VF8/)).toBeInTheDocument();
    expect(screen.getByText('50.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Đã thanh toán')).toBeInTheDocument();
    expect(screen.getByText('16:15 · 23/11/2026')).toBeInTheDocument();
    expect(screen.getByText('18:15 · 23/11/2026')).toBeInTheDocument();
    expect(screen.getByText('Trần Văn Khách')).toBeInTheDocument();
    expect(screen.getByText('0909123456')).toBeInTheDocument();
    expect(screen.getByText('khach@spacein.vn')).toBeInTheDocument();
    expect(screen.getByText('Mã đặt chỗ')).toBeInTheDocument();
    expect(screen.getByText('RES-20261123-999111')).toBeInTheDocument();
    expect(screen.queryByText('Đặt trước')).not.toBeInTheDocument();
    expect(screen.queryByText(/\(1x\)/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Bảo lưu ô đỗ 30 phút/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Đóng')).not.toBeInTheDocument();
  });

  it('opens BookingDetailModal when clicking Chi tiết on a booking card in BookingHistoryView', async () => {
    useUserStore.setState({ isLoggedIn: true, role: 'user' });
    vi.spyOn(bookingService, 'getMyBookings').mockResolvedValue({
      items: [sampleBooking],
      totalCount: 1,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    });
    vi.spyOn(bookingService, 'getMyBookingSummary').mockResolvedValue({
      total: 1,
      pendingPayment: 0,
      confirmed: 1,
      active: 0,
      expired: 0,
      cancelled: 0,
    });
    vi.spyOn(bookingService, 'getBookingById').mockResolvedValue(sampleBooking);
    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({ status: 200, success: true, vehicles: [] });

    render(
      <MemoryRouter>
        <BookingHistoryView onContinuePayment={vi.fn()} />
      </MemoryRouter>
    );

    const detailBtn = await screen.findByRole('button', { name: 'Xem chi tiết RES-20261123-999111' });
    fireEvent.click(detailBtn);

    const dialog = await screen.findByRole('dialog', { name: 'Chi tiết đặt chỗ RES-20261123-999111' });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText('Chi tiết đặt chỗ')).toBeInTheDocument();
    expect(within(dialog).getByText('Bãi xe Trung tâm A')).toBeInTheDocument();
    expect(within(dialog).getByText('16:15 · 23/11/2026')).toBeInTheDocument();

    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Đóng' })[0]);
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Chi tiết đặt chỗ RES-20261123-999111' })).not.toBeInTheDocument()
    );

    // Clicking the booking row/card itself also opens the modal
    fireEvent.click(screen.getByText('RES-20261123-999111'));
    expect(await screen.findByRole('dialog', { name: 'Chi tiết đặt chỗ RES-20261123-999111' })).toBeInTheDocument();
  });
});
