import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { BrowserRouter } from 'react-router-dom';
import StaffReservationsPage from '../StaffReservationsPage';
import { ApiError } from '@/services/api/apiClient';
import { bookingService, BackendReservationDto } from '@/services/api/booking.service';
import { useUserStore } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import { STAFF_SHIFT_GATE_DEMO_KEY } from '@/utils/staffDemoBypass';

const sampleStaffRow: BackendReservationDto = {
  id: 'res-staff-1',
  reservationCode: 'RES-20261123-415192',
  parkingLotId: 'lot-1',
  parkingLotName: 'Bãi xe Trung tâm',
  slotId: 'slot-a01',
  slotCode: 'A01',
  plateNumber: '30F-883.68',
  startTime: '2026-11-23T09:15:00.000Z',
  endTime: '2026-11-23T11:15:00.000Z',
  status: 'Confirmed',
  totalAmount: 40000,
  bookingType: 'Hourly',
};

describe('StaffReservationsPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
    useUserStore.setState({
      role: 'staff',
      userId: 'staff-1',
      assignedLots: [{ id: 'lot-1', name: 'Bãi xe Trung tâm', code: 'LOT-01' }],
    });
    useParkingLotStore.setState({
      activeLotId: 'lot-1',
      activeLotName: 'Bãi xe Trung tâm',
      activeLotCode: 'LOT-01',
    });
  });

  it('shows Chờ gửi xe for confirmed bookings and opens BookingDetailModal on row click', async () => {
    vi.spyOn(bookingService, 'getStaffReservations').mockResolvedValue({
      items: [sampleStaffRow],
      totalCount: 1,
      totalPages: 1,
    });
    vi.spyOn(bookingService, 'getBookingById').mockResolvedValue({
      id: 'res-staff-1',
      bookingCode: 'RES-20261123-415192',
      lotId: 'lot-1',
      lotName: 'Bãi xe Trung tâm',
      slotCode: 'A01',
      licensePlate: '30F-883.68',
      startDate: '2026-11-23',
      endDate: '2026-11-23',
      startTime: '16:15',
      endTime: '18:15',
      durationHours: 2,
      totalFee: 40000,
      status: 'confirmed',
      paymentStatus: 'paid',
      bookingType: 'hourly',
      customerName: 'Nguyễn Thị Đặt Chỗ',
      customerPhone: '0911222333',
      customerEmail: 'nguyenthi@spacein.vn',
    });

    render(
      <BrowserRouter>
        <StaffReservationsPage />
      </BrowserRouter>
    );

    expect(await screen.findByText('RES-20261123-415192')).toBeInTheDocument();
    expect(screen.getByText('Chờ gửi xe')).toBeInTheDocument();
    expect(screen.queryByText('Đã xác nhận')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tìm' })).toBeNull();
    const heading = screen.getByRole('heading', { name: 'Danh sách đặt chỗ' });
    expect(within(heading.parentElement as HTMLElement).getByText('Bãi xe Trung tâm')).toBeInTheDocument();

    fireEvent.click(screen.getByText('30F-883.68'));
    const dialog = await screen.findByRole('dialog', { name: 'Chi tiết đặt chỗ RES-20261123-415192' });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText('Ô A01')).toBeInTheDocument();
    expect(within(dialog).getByText('40.000 ₫')).toBeInTheDocument();
    expect(await within(dialog).findByText('Nguyễn Thị Đặt Chỗ')).toBeInTheDocument();
    expect(within(dialog).getByText('0911222333')).toBeInTheDocument();
    expect(within(dialog).getByText('nguyenthi@spacein.vn')).toBeInTheDocument();
  });

  it('filters reservations live as the user types without clicking a search button', async () => {
    const spy = vi.spyOn(bookingService, 'getStaffReservations').mockResolvedValue({
      items: [sampleStaffRow],
      totalCount: 1,
      totalPages: 1,
    });

    render(
      <BrowserRouter>
        <StaffReservationsPage />
      </BrowserRouter>
    );

    await screen.findByText('RES-20261123-415192');
    const searchInput = screen.getByLabelText('Tìm đặt chỗ');
    fireEvent.change(searchInput, { target: { value: '30F-883' } });

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith('lot-1', 1, '30F-883', expect.any(AbortSignal));
    });
  });

  it('offers Bỏ qua (Demo) on 403 off-shift error and reloads reservations in demo mode', async () => {
    const spy = vi
      .spyOn(bookingService, 'getStaffReservations')
      .mockRejectedValueOnce(new ApiError('Bạn không trong ca làm việc tại Bãi xe Trung tâm nên chưa thao tác được.', 403))
      .mockResolvedValue({
        items: [sampleStaffRow],
        totalCount: 1,
        totalPages: 1,
      });

    render(
      <BrowserRouter>
        <StaffReservationsPage />
      </BrowserRouter>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(/không trong ca làm việc/i);
    expect(screen.getByRole('link', { name: 'Check-in' })).toHaveAttribute('href', '/staff/shifts');

    fireEvent.click(screen.getByRole('button', { name: 'Bỏ qua (Demo)' }));

    expect(window.sessionStorage.getItem(STAFF_SHIFT_GATE_DEMO_KEY)).toBe('true');
    expect(await screen.findByText('RES-20261123-415192')).toBeInTheDocument();
    expect(screen.getByText(/Đang xem danh sách đặt chỗ ở chế độ Demo/)).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
