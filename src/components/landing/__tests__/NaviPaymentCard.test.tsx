import { typeWalletPin } from '@/test/typeWalletPin';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { NaviPaymentCard } from '../NaviPaymentCard';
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
    vi.useRealTimers();
  });

  it('keeps the PayOS link when the QR cannot be drawn', async () => {
    vi.mocked(bookingService.getMyBookings).mockResolvedValue({ items: [booking('pending_payment')] } as never);
    await payWithPayos('9'.repeat(600));
    expect(await screen.findByRole('link', { name: /Mở trang PayOS/ })).toBeInTheDocument();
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
});
