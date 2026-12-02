import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';
import { ExtendBookingModal } from '../ExtendBookingModal';
import BookingHistoryView from '../BookingHistoryView';
import { bookingService } from '@/services/api/booking.service';
import { walletService } from '@/services/api/wallet.service';
import { vehicleService } from '@/services/api/vehicle.service';
import { useUserStore } from '@/stores/useUserStore';
import type { BookingReservation } from '@/domain/entities/booking.entity';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

const makeFutureBooking = (over: Partial<BookingReservation> = {}): BookingReservation => {
  const startMs = Date.now() + 30 * 60_000;
  const endMs = startMs + 2 * 3600_000;
  return {
    id: 'res-ext-1',
    bookingCode: 'RES-EXT-001',
    lotId: 'lot-1',
    lotName: 'Bãi xe Trung tâm A',
    slotCode: 'A-05',
    licensePlate: '51K-882.99',
    startDate: new Date(startMs).toISOString().slice(0, 10),
    endDate: new Date(endMs).toISOString().slice(0, 10),
    startTime: '10:00',
    endTime: '12:00',
    startTimeIso: new Date(startMs).toISOString(),
    endTimeIso: new Date(endMs).toISOString(),
    durationHours: 2,
    totalFee: 50000,
    status: 'confirmed',
    paymentStatus: 'paid',
    bookingType: 'hourly',
    ...over,
  };
};

describe('ExtendBookingModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    useUserStore.getState().logout();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('fetches debounced quote, renders extra duration and VND amount, and closes on Escape', async () => {
    vi.useFakeTimers();
    const booking = makeFutureBooking();
    const onClose = vi.fn();

    const quoteSpy = vi.spyOn(bookingService, 'getExtendQuote').mockResolvedValue({
      reservationId: booking.id,
      currentEndTime: booking.endTimeIso!,
      newEndTime: '2026-12-02T07:30:00.000Z',
      extraMinutes: 90,
      amountVnd: 25000,
      available: true,
      reason: null,
    });

    render(<ExtendBookingModal booking={booking} onClose={onClose} onExtended={vi.fn()} />);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-labelledby');
    expect(screen.getByText('Gia hạn đặt chỗ')).toBeInTheDocument();

    // Debounce 300ms for initial quote
    expect(quoteSpy).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(quoteSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText('1 giờ 30 phút')).toBeInTheDocument();
    expect(screen.getByText('25.000 ₫')).toBeInTheDocument();

    // Quick pick +1 giờ triggers a debounced re-quote
    fireEvent.click(screen.getByRole('button', { name: '+1 giờ' }));
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    expect(quoteSpy).toHaveBeenCalledTimes(2);

    // Escape closes modal
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows unavailable reason in alert and disables submit when available is false', async () => {
    vi.useFakeTimers();
    const booking = makeFutureBooking();

    vi.spyOn(bookingService, 'getExtendQuote').mockResolvedValue({
      reservationId: booking.id,
      currentEndTime: booking.endTimeIso!,
      newEndTime: '2026-12-02T07:30:00.000Z',
      extraMinutes: 30,
      amountVnd: 0,
      available: false,
      reason: 'Ô đã có khách đặt khung giờ kế tiếp.',
    });

    render(<ExtendBookingModal booking={booking} onClose={vi.fn()} onExtended={vi.fn()} />);

    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Ô đã có khách đặt khung giờ kế tiếp.');
    expect(screen.getByRole('button', { name: /Thanh toán & Gia hạn/i })).toBeDisabled();
  });

  it('submits pay-at-exit extension, shows toast, and notifies parent', async () => {
    vi.useFakeTimers();
    const booking = makeFutureBooking();
    const onExtended = vi.fn();

    vi.spyOn(bookingService, 'getExtendQuote').mockResolvedValue({
      reservationId: booking.id,
      currentEndTime: booking.endTimeIso!,
      newEndTime: '2026-12-02T08:00:00.000Z',
      extraMinutes: 60,
      amountVnd: 20000,
      available: true,
    });
    const extendSpy = vi.spyOn(bookingService, 'extendBooking').mockResolvedValue({
      id: 'ext-1',
      reservationId: booking.id,
      oldEndTime: booking.endTimeIso!,
      newEndTime: '2026-12-02T08:00:00.000Z', // 15:00 02/12 in Asia/Ho_Chi_Minh
      amountVnd: 20000,
      payNow: false,
      status: 'PayAtExit',
    });

    render(<ExtendBookingModal booking={booking} onClose={vi.fn()} onExtended={onExtended} />);

    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    fireEvent.click(screen.getByRole('radio', { name: /Trả ở cổng ra/i }));
    expect(
      screen.getByText('Phần thời gian thêm được tính vào phí khi xe ra, không bị tính phạt')
    ).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gia hạn' }));
    });

    expect(extendSpy).toHaveBeenCalledWith(booking.id, {
      newEndTime: expect.any(String),
      payNow: false,
    });
    expect(toast.success).toHaveBeenCalledWith('Đã gia hạn tới 15:00 02/12');
    expect(onExtended).toHaveBeenCalledTimes(1);
  });

  it('submits pay-now flow by extending, paying via wallet PIN, and confirming extension payment', async () => {
    vi.useFakeTimers();
    const booking = makeFutureBooking();
    const onExtended = vi.fn();

    vi.spyOn(bookingService, 'getExtendQuote').mockResolvedValue({
      reservationId: booking.id,
      currentEndTime: booking.endTimeIso!,
      newEndTime: '2026-12-02T08:30:00.000Z',
      extraMinutes: 60,
      amountVnd: 25000,
      available: true,
    });
    const extendSpy = vi.spyOn(bookingService, 'extendBooking').mockResolvedValue({
      id: 'ext-pay-99',
      reservationId: booking.id,
      oldEndTime: booking.endTimeIso!,
      newEndTime: '2026-12-02T08:30:00.000Z', // 15:30 02/12 in Asia/Ho_Chi_Minh
      amountVnd: 25000,
      payNow: true,
      status: 'AwaitingPayment',
    });
    const walletSpy = vi.spyOn(walletService, 'apiPayBooking').mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        paymentId: 'pay-1',
        bookingId: 'ext-pay-99',
        bookingCode: 'EXT-99',
        amountPaid: 25000,
        remainingBalance: 100000,
        status: 'Completed',
        paidAt: '2026-12-02T07:00:00.000Z',
      },
    });
    const confirmSpy = vi.spyOn(bookingService, 'confirmExtensionPayment').mockResolvedValue({
      id: 'ext-pay-99',
      reservationId: booking.id,
      oldEndTime: booking.endTimeIso!,
      newEndTime: '2026-12-02T08:30:00.000Z',
      amountVnd: 25000,
      payNow: true,
      status: 'Paid',
    });

    render(<ExtendBookingModal booking={booking} onClose={vi.fn()} onExtended={onExtended} />);

    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán & Gia hạn' }));

    const pinInput = screen.getByLabelText('Mã PIN Ví SPACEIN');
    await act(async () => {
      fireEvent.paste(pinInput, {
        clipboardData: { getData: () => '123456' },
      });
    });

    expect(extendSpy).toHaveBeenCalledWith(booking.id, {
      newEndTime: expect.any(String),
      payNow: true,
    });
    expect(walletSpy).toHaveBeenCalledWith({
      bookingId: 'ext-pay-99',
      pin: '123456',
    });
    expect(confirmSpy).toHaveBeenCalledWith(booking.id, 'ext-pay-99');
    expect(toast.success).toHaveBeenCalledWith('Đã gia hạn tới 15:30 02/12');
    expect(onExtended).toHaveBeenCalledTimes(1);
  });

  it('tells the driver and refreshes when closing after a failed wallet payment (extension stays, billed at exit)', async () => {
    vi.useFakeTimers();
    const booking = makeFutureBooking();
    const onClose = vi.fn();
    const onExtended = vi.fn();

    vi.spyOn(bookingService, 'getExtendQuote').mockResolvedValue({
      reservationId: booking.id,
      currentEndTime: booking.endTimeIso!,
      newEndTime: '2026-12-02T08:30:00.000Z',
      extraMinutes: 60,
      amountVnd: 25000,
      available: true,
    });
    vi.spyOn(bookingService, 'extendBooking').mockResolvedValue({
      id: 'ext-fail-1',
      reservationId: booking.id,
      oldEndTime: booking.endTimeIso!,
      newEndTime: '2026-12-02T08:30:00.000Z',
      amountVnd: 25000,
      payNow: true,
      status: 'AwaitingPayment',
    });
    vi.spyOn(walletService, 'apiPayBooking').mockResolvedValue({
      success: false,
      message: 'Mã PIN không đúng.',
      data: null,
    } as never);
    const confirmSpy = vi.spyOn(bookingService, 'confirmExtensionPayment');

    render(<ExtendBookingModal booking={booking} onClose={onClose} onExtended={onExtended} />);
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán & Gia hạn' }));
    await act(async () => {
      fireEvent.paste(screen.getByLabelText('Mã PIN Ví SPACEIN'), {
        clipboardData: { getData: () => '000000' },
      });
    });
    expect(confirmSpy).not.toHaveBeenCalled();

    // Close the PIN step, then the extension dialog.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }));
    });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(toast.info).toHaveBeenCalledWith(
      'Đã gia hạn tới 15:30 02/12. Phần chưa thanh toán sẽ được tính khi xe ra cổng.'
    );
    expect(onExtended).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('displays backend error message when pay-at-exit extendBooking fails', async () => {
    vi.useFakeTimers();
    const booking = makeFutureBooking();

    vi.spyOn(bookingService, 'getExtendQuote').mockResolvedValue({
      reservationId: booking.id,
      currentEndTime: booking.endTimeIso!,
      newEndTime: '2026-12-02T08:00:00.000Z',
      extraMinutes: 30,
      amountVnd: 15000,
      available: true,
    });
    vi.spyOn(bookingService, 'extendBooking').mockRejectedValue(
      new Error('Không thể gia hạn vì bãi đã đầy.')
    );

    render(<ExtendBookingModal booking={booking} onClose={vi.fn()} onExtended={vi.fn()} />);

    await act(async () => {
      vi.advanceTimersByTime(300);
    });

    fireEvent.click(screen.getByRole('radio', { name: /Trả ở cổng ra/i }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Xác nhận gia hạn' }));
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Không thể gia hạn vì bãi đã đầy.');
  });

  it('shows Gia hạn button in BookingHistoryView only for confirmed/active bookings with future end time', async () => {
    useUserStore.setState({ isLoggedIn: true, role: 'user' });
    const futureActive = makeFutureBooking({
      id: 'b-active',
      bookingCode: 'RES-ACT-1',
      status: 'active',
    });
    const pastExpired = makeFutureBooking({
      id: 'b-expired',
      bookingCode: 'RES-EXP-1',
      status: 'expired',
      startTimeIso: '2025-01-01T01:00:00.000Z',
      endTimeIso: '2025-01-01T03:00:00.000Z',
    });

    vi.spyOn(bookingService, 'getMyBookings').mockResolvedValue({
      items: [futureActive, pastExpired],
      totalCount: 2,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    });
    vi.spyOn(bookingService, 'getMyBookingSummary').mockResolvedValue({
      total: 2,
      pendingPayment: 0,
      confirmed: 0,
      active: 1,
      expired: 1,
      cancelled: 0,
    });
    vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({
      status: 200,
      success: true,
      vehicles: [],
    });

    render(
      <MemoryRouter>
        <BookingHistoryView onContinuePayment={vi.fn()} />
      </MemoryRouter>
    );

    expect(await screen.findByRole('button', { name: 'Gia hạn RES-ACT-1' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gia hạn RES-EXP-1' })).not.toBeInTheDocument();
  });
});
