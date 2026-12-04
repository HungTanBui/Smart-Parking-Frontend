import { typeWalletPin } from '@/test/typeWalletPin';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { NaviPaymentCard } from '../NaviPaymentCard';
import { ApiError } from '@/services/api/apiClient';
import { bookingService } from '@/services/api/booking.service';
import { paymentService } from '@/services/api/payment.service';
import { useWalletStore } from '@/stores/useWalletStore';

vi.mock('@/services/api/booking.service', () => ({ bookingService: { getMyBookings: vi.fn() } }));
vi.mock('@/services/api/payment.service', () => ({
  paymentService: { createPayosPaymentUrl: vi.fn(), createVnpayPaymentUrl: vi.fn() },
  PaymentType: { BookingDeposit: 'BookingDeposit' },
}));
vi.mock('@/stores/useWalletStore', () => ({ useWalletStore: vi.fn() }));

const booking = (status: string, paymentStatus: 'unpaid' | 'paid' = 'unpaid') => ({
  id: 'b1', bookingCode: 'RES-1', lotId: 'l1', slotCode: 'A01', licensePlate: '51K-123.45', startDate: '', startTime: '', endTime: '',
  totalFee: 46000, status, paymentStatus,
});

describe('NaviPaymentCard', () => {
  const pay = vi.fn();
  afterEach(() => { vi.useRealTimers(); });
  beforeEach(() => {
    vi.mocked(bookingService.getMyBookings).mockReset();
    pay.mockReset();
    vi.mocked(useWalletStore).mockReturnValue({
      wallet: { balance: 500000, status: 'active', hasPin: true, limits: { perTransaction: 0 } }, fetchWallet: vi.fn(), pay,
    } as never);
  });

  it('shows the amount from the Backend and pays with the wallet, saying paid only once the Backend confirms', async () => {
    // Arrange
    vi.mocked(bookingService.getMyBookings)
      .mockResolvedValueOnce({ items: [booking('pending_payment')] } as never)
      .mockResolvedValueOnce({ items: [booking('pending_payment')] } as never)   // re-checked right before paying
      .mockResolvedValueOnce({ items: [booking('confirmed', 'paid')] } as never);
    pay.mockResolvedValue({ success: true });
    const onPaid = vi.fn();
    render(<NaviPaymentCard bookingRef="RES-1" onPaid={onPaid} />);

    // Act
    fireEvent.click(await screen.findByRole('button', { name: 'Thanh toán 46.000đ' }));
    typeWalletPin(await screen.findByLabelText('Mã PIN Ví SPACEIN'), '012345');

    // Assert
    expect(await screen.findByText('Đã thanh toán 46.000đ cho đơn RES-1.')).toBeInTheDocument();
    expect(pay).toHaveBeenCalledWith(expect.objectContaining({ amount: 46000, orderReferenceId: 'b1', pin: '012345' }));
    expect(onPaid).toHaveBeenCalledTimes(1);
  });

  it('keeps the card open with the Backend reason when the wallet payment fails', async () => {
    // Arrange
    vi.mocked(bookingService.getMyBookings).mockResolvedValue({ items: [booking('pending_payment')] } as never);
    pay.mockResolvedValue({ success: false, error: { code: 'PIN_INVALID', message: 'Mã PIN không đúng.' } });
    render(<NaviPaymentCard bookingRef="RES-1" />);

    // Act
    fireEvent.click(await screen.findByRole('button', { name: 'Thanh toán 46.000đ' }));
    typeWalletPin(await screen.findByLabelText('Mã PIN Ví SPACEIN'), '012345');

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent('Mã PIN không đúng.');
    expect(screen.queryByText(/Đã thanh toán/)).not.toBeInTheDocument();
  });

  const payWithPayos = async (qrCode?: string) => {
    vi.mocked(paymentService.createPayosPaymentUrl).mockResolvedValue({
      success: true, data: { paymentUrl: 'https://pay.payos.vn/x', qrCode },
    } as never);
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    open.mockClear();
    render(<NaviPaymentCard bookingRef="RES-1" />);
    fireEvent.click(await screen.findByLabelText('VietQR (PayOS)'));
    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán 46.000đ' }));
    return open;
  };

  it('shows the PayOS VietQR in the chat and turns paid once the Backend confirms', async () => {
    // Arrange
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(bookingService.getMyBookings)
      .mockResolvedValueOnce({ items: [booking('pending_payment')] } as never)
      .mockResolvedValueOnce({ items: [booking('pending_payment')] } as never)
      .mockResolvedValue({ items: [booking('confirmed', 'paid')] } as never);

    // Act
    const open = await payWithPayos(`000201010212${'9'.repeat(230)}6304A1B2`);

    // Assert
    expect(await screen.findByRole('img', { name: 'Mã VietQR thanh toán 46.000đ cho đơn RES-1' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Mở trang PayOS/ })).toHaveAttribute('href', 'https://pay.payos.vn/x');
    expect(open).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(4000);
    expect(await screen.findByText(/Đã thanh toán 46.000đ cho đơn RES-1/)).toBeInTheDocument();
  });

  it.each([
    ['not EMVCo', 'https://evil.example/pay'],
    ['too long for a QR', `000201${'9'.repeat(600)}`],
  ])('opens the PayOS page instead of drawing a qrCode that is %s', async (_why, qrCode) => {
    vi.mocked(bookingService.getMyBookings).mockResolvedValue({ items: [booking('pending_payment')] } as never);
    const open = await payWithPayos(qrCode);
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://pay.payos.vn/x', '_blank', 'noopener,noreferrer'));
    expect(screen.queryByRole('img', { name: /Mã VietQR/ })).not.toBeInTheDocument();
  });

  it('keeps the QR and the locked method when the parent re-renders with a new onPaid', async () => {
    vi.mocked(bookingService.getMyBookings).mockResolvedValue({ items: [booking('pending_payment')] } as never);
    vi.mocked(paymentService.createPayosPaymentUrl).mockResolvedValue({
      success: true, data: { paymentUrl: 'https://pay.payos.vn/x', qrCode: '000201010212' },
    } as never);
    const { rerender } = render(<NaviPaymentCard bookingRef="RES-1" onPaid={() => undefined} />);
    fireEvent.click(await screen.findByLabelText('VietQR (PayOS)'));
    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán 46.000đ' }));
    await screen.findByRole('img', { name: /Mã VietQR/ });
    const calls = vi.mocked(bookingService.getMyBookings).mock.calls.length;

    rerender(<NaviPaymentCard bookingRef="RES-1" onPaid={() => undefined} />);
    fireEvent.click(screen.getByLabelText('SPACEIN PAY (Ví điện tử)'));

    expect(screen.getByRole('img', { name: /Mã VietQR/ })).toBeInTheDocument();
    expect(screen.getByLabelText('VietQR (PayOS)')).toBeChecked();
    expect(vi.mocked(bookingService.getMyBookings).mock.calls.length).toBe(calls);
  });

  it('stops waiting and hides the QR once the hold is cancelled or expired', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(bookingService.getMyBookings)
      .mockResolvedValueOnce({ items: [booking('pending_payment')] } as never)
      .mockResolvedValueOnce({ items: [booking('pending_payment')] } as never)
      .mockResolvedValue({ items: [booking('expired')] } as never);
    await payWithPayos('000201010212');
    await screen.findByRole('img', { name: /Mã VietQR/ });

    await vi.advanceTimersByTimeAsync(4000);

    expect(await screen.findByRole('alert')).toHaveTextContent('Đơn này không còn chờ thanh toán.');
    expect(screen.queryByRole('img', { name: /Mã VietQR/ })).not.toBeInTheDocument();
  });

  it('opens PayOS in a new tab when no QR is returned and waits for the Backend', async () => {
    // Arrange
    vi.mocked(bookingService.getMyBookings).mockResolvedValue({ items: [booking('pending_payment')] } as never);
    vi.mocked(paymentService.createPayosPaymentUrl).mockResolvedValue({ success: true, data: { paymentUrl: 'https://pay.payos.vn/x' } } as never);
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<NaviPaymentCard bookingRef="RES-1" />);
    fireEvent.click(await screen.findByLabelText('VietQR (PayOS)'));

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán 46.000đ' }));

    // Assert
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://pay.payos.vn/x', '_blank', 'noopener,noreferrer'));
    expect(screen.getByRole('status')).toHaveTextContent('Đang chờ hệ thống xác nhận thanh toán');
  });

  it('never offers to pay a cancelled or expired hold', async () => {
    vi.mocked(bookingService.getMyBookings).mockResolvedValue({ items: [booking('cancelled')] } as never);
    render(<NaviPaymentCard bookingRef="RES-1" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Đơn này không còn chờ thanh toán.');
    expect(screen.queryByRole('button', { name: /Thanh toán/ })).not.toBeInTheDocument();
  });

  it('opens no page that is not PayOS or VNPay over https', async () => {
    vi.mocked(bookingService.getMyBookings).mockResolvedValue({ items: [booking('pending_payment')] } as never);
    vi.mocked(paymentService.createPayosPaymentUrl).mockResolvedValue({ success: true, data: { paymentUrl: 'https://evil.example/pay' } } as never);
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    open.mockClear();
    render(<NaviPaymentCard bookingRef="RES-1" />);
    fireEvent.click(await screen.findByLabelText('VietQR (PayOS)'));
    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán 46.000đ' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(open).not.toHaveBeenCalled();
  });

  it('says so when the booking is not the user\'s', async () => {
    vi.mocked(bookingService.getMyBookings).mockResolvedValue({ items: [] } as never);
    render(<NaviPaymentCard bookingRef="RES-404" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tìm thấy đơn đặt chỗ này');
  });

  it('surfaces localized 4xx Backend validation errors when creating a PayOS payment link fails', async () => {
    vi.mocked(bookingService.getMyBookings).mockResolvedValue({ items: [booking('pending_payment')] } as never);
    vi.mocked(paymentService.createPayosPaymentUrl).mockRejectedValue(
      new ApiError('Địa chỉ quay lại sau thanh toán không hợp lệ.', 400),
    );
    render(<NaviPaymentCard bookingRef="RES-1" />);
    fireEvent.click(await screen.findByLabelText('VietQR (PayOS)'));
    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán 46.000đ' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Địa chỉ quay lại sau thanh toán không hợp lệ.');
  });

  it('falls back to a generic retry message on 5xx or unexpected payment errors', async () => {
    vi.mocked(bookingService.getMyBookings).mockResolvedValue({ items: [booking('pending_payment')] } as never);
    vi.mocked(paymentService.createPayosPaymentUrl).mockRejectedValueOnce(new ApiError('Internal crash', 500));
    render(<NaviPaymentCard bookingRef="RES-1" />);
    fireEvent.click(await screen.findByLabelText('VietQR (PayOS)'));
    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán 46.000đ' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa thanh toán được. Bạn thử lại nhé.');

    vi.mocked(paymentService.createPayosPaymentUrl).mockRejectedValueOnce(new Error('network reset'));
    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán 46.000đ' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa thanh toán được. Bạn thử lại nhé.');
  });

  it('allows interrupting external payment wait to switch back to another payment method', async () => {
    vi.mocked(bookingService.getMyBookings).mockResolvedValue({ items: [booking('pending_payment')] } as never);
    pay.mockResolvedValue({ success: true });
    await payWithPayos('000201010212');
    await screen.findByRole('img', { name: /Mã VietQR/ });

    fireEvent.click(screen.getByRole('button', { name: 'Ngắt & chọn phương thức khác' }));

    await waitFor(() => expect(screen.queryByRole('img', { name: /Mã VietQR/ })).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Thanh toán 46.000đ' })).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('SPACEIN PAY (Ví điện tử)'));
    expect(screen.getByLabelText('SPACEIN PAY (Ví điện tử)')).toBeChecked();
  });

  it('settles as paid instead of switching method if PayOS confirmed right when user clicks stop', async () => {
    vi.mocked(bookingService.getMyBookings)
      .mockResolvedValueOnce({ items: [booking('pending_payment')] } as never)
      .mockResolvedValueOnce({ items: [booking('pending_payment')] } as never)
      .mockResolvedValueOnce({ items: [booking('confirmed', 'paid')] } as never);
    vi.mocked(paymentService.createPayosPaymentUrl).mockResolvedValue({
      success: true, data: { paymentUrl: 'https://pay.payos.vn/x', qrCode: '000201010212' },
    } as never);
    const onPaid = vi.fn();
    render(<NaviPaymentCard bookingRef="RES-1" onPaid={onPaid} />);
    fireEvent.click(await screen.findByLabelText('VietQR (PayOS)'));
    fireEvent.click(screen.getByRole('button', { name: 'Thanh toán 46.000đ' }));
    await screen.findByRole('img', { name: /Mã VietQR/ });

    fireEvent.click(screen.getByRole('button', { name: 'Ngắt & chọn phương thức khác' }));

    expect(await screen.findByText('Đã thanh toán 46.000đ cho đơn RES-1.')).toBeInTheDocument();
    expect(onPaid).toHaveBeenCalledTimes(1);
  });

  it('does not show the stop-and-switch button while wallet debit confirmation is waiting', async () => {
    vi.mocked(bookingService.getMyBookings).mockResolvedValue({ items: [booking('pending_payment')] } as never);
    pay.mockResolvedValue({ success: true });
    render(<NaviPaymentCard bookingRef="RES-1" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Thanh toán 46.000đ' }));
    typeWalletPin(await screen.findByLabelText('Mã PIN Ví SPACEIN'), '012345');

    expect(await screen.findByText(/Đang chờ hệ thống xác nhận thanh toán/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ngắt & chọn phương thức khác' })).not.toBeInTheDocument();
  });
});
