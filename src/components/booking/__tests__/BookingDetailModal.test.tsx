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
    useUserStore.getState().logout();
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

  it('handles closed state, missing booking error, network error, and empty targetId', async () => {
    const { container, rerender } = render(
      <BookingDetailModal isOpen={false} bookingId="res-1" onClose={vi.fn()} />
    );
    expect(container).toBeEmptyDOMElement();

    // Open with no booking and no bookingId
    rerender(<BookingDetailModal isOpen={true} onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Chi tiết đặt chỗ' })).toBeInTheDocument();

    // Not found response when booking is absent
    vi.spyOn(bookingService, 'getBookingById').mockResolvedValueOnce(null as any);
    rerender(<BookingDetailModal isOpen={true} bookingId="missing-id" onClose={vi.fn()} />);
    expect(
      await screen.findByText('Không tìm thấy thông tin chi tiết cho đơn đặt chỗ này.')
    ).toBeInTheDocument();

    // Rejected API response when booking is absent
    vi.spyOn(bookingService, 'getBookingById').mockRejectedValueOnce(new Error('Network down'));
    rerender(<BookingDetailModal isOpen={true} bookingId="err-id" onClose={vi.fn()} />);
    expect(
      await screen.findByText('Không thể tải chi tiết đơn đặt chỗ. Vui lòng thử lại.')
    ).toBeInTheDocument();
  });

  it('renders EV/Hybrid badges, grace-window banner, copy code, staff vs customer fallbacks, and all footer action/status states', async () => {
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
    useUserStore.setState({
      fullName: 'Người Dùng Store',
      phoneNumber: '0911222333',
      email: 'store@spacein.vn',
    });

    // Future start time (> 15 mins ahead) triggers isBeforeGraceWindow
    const futureStartIso = new Date(Date.now() + 2 * 3600_000).toISOString();
    const futureEndIso = new Date(Date.now() + 4 * 3600_000).toISOString();

    const onClose = vi.fn();
    const onShowQr = vi.fn();
    const onShowInvoice = vi.fn();
    const onContinuePayment = vi.fn();
    const onRebook = vi.fn();

    vi.spyOn(bookingService, 'getBookingById').mockResolvedValue(null as any);

    const { rerender } = render(
      <BookingDetailModal
        isOpen={true}
        booking={{
          ...sampleBooking,
          startDate: '25/12/2026',
          endDate: '',
          startTimeIso: futureStartIso,
          endTimeIso: futureEndIso,
          bookingType: 'monthly',
          slotType: 'ev',
          vehicleEngineType: 'hybrid',
          customerName: '',
          customerPhone: '',
          customerEmail: '',
          createdAt: 'invalid-iso',
        }}
        viewerRole="customer"
        onClose={onClose}
        onShowQr={onShowQr}
        onShowInvoice={onShowInvoice}
      />
    );

    expect(screen.getByText(/Xe chưa tới khung giờ nhận chỗ/)).toBeInTheDocument();
    expect(screen.getByText('1 tháng')).toBeInTheDocument();
    expect(screen.getByText('Hybrid')).toBeInTheDocument();
    expect(screen.getByText('Ô sạc điện')).toBeInTheDocument();
    expect(screen.getByText('Người Dùng Store')).toBeInTheDocument();
    expect(screen.getByText('0911222333')).toBeInTheDocument();
    expect(screen.getByText('store@spacein.vn')).toBeInTheDocument();

    // Copy booking code button
    fireEvent.click(screen.getByRole('button', { name: /Sao chép mã RES-20261123-999111/i }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('RES-20261123-999111');

    // Footer actions: Xem mã QR & Hoá đơn
    fireEvent.click(screen.getByRole('button', { name: /Xem mã QR/i }));
    expect(onShowQr).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /Hoá đơn/i }));
    expect(onShowInvoice).toHaveBeenCalledTimes(1);

    // Pending payment + pure EV vehicle + staff viewerRole fallback
    rerender(
      <BookingDetailModal
        isOpen={true}
        booking={{
          ...sampleBooking,
          startDate: '',
          endDate: 'Dec 2026',
          status: 'pending_payment',
          paymentStatus: 'unpaid',
          paymentExpiresAt: new Date(Date.now() + 600_000).toISOString(),
          isEvVehicle: true,
          vehicleEngineType: 'ev',
          customerName: '',
          customerPhone: '',
          customerEmail: '',
        }}
        viewerRole="staff"
        onClose={onClose}
        onContinuePayment={onContinuePayment}
      />
    );

    expect(screen.getByText('Xe điện EV')).toBeInTheDocument();
    expect(screen.getByText('Khách hàng')).toBeInTheDocument();
    expect(screen.getAllByText('Chưa cập nhật')).toHaveLength(2);
    expect(screen.getAllByText('Chờ thanh toán').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục thanh toán/i }));
    expect(onContinuePayment).toHaveBeenCalledTimes(1);

    // Canceled with full refund + cancelledAt + Rebook button
    rerender(
      <BookingDetailModal
        isOpen={true}
        booking={{
          ...sampleBooking,
          status: 'canceled',
          paymentStatus: 'refunded',
          refundAmount: 50_000,
          cancelledAt: '2026-11-23T07:30:00.000Z',
        }}
        onClose={onClose}
        onRebook={onRebook}
      />
    );

    expect(screen.getByText('Đã hoàn tiền')).toBeInTheDocument();
    expect(screen.getByText(/Hoàn 50\.000 ₫/)).toBeInTheDocument();
    expect(screen.getByText('Thời điểm hủy')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Đặt lại/i }));
    expect(onRebook).toHaveBeenCalledTimes(1);

    // Canceled paid booking within no-refund window (< 15m before start)
    rerender(
      <BookingDetailModal
        isOpen={true}
        booking={{
          ...sampleBooking,
          status: 'canceled',
          paymentStatus: 'paid',
          refundAmount: 0,
          startTimeIso: '2026-11-23T09:15:00.000Z',
          cancelledAt: '2026-11-23T09:10:00.000Z',
        }}
        onClose={onClose}
      />
    );
    expect(screen.getByText('Đã hủy (không hoàn tiền)')).toBeInTheDocument();

    // Canceled unpaid booking
    rerender(
      <BookingDetailModal
        isOpen={true}
        booking={{
          ...sampleBooking,
          status: 'canceled',
          paymentStatus: 'unpaid',
          confirmedAt: undefined,
        }}
        onClose={onClose}
      />
    );
    expect(screen.getByText('Chưa thanh toán')).toBeInTheDocument();
  });
});
