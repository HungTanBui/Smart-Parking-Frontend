import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { VnpayReturnPage } from '../VnpayReturnPage';
import { paymentService } from '@/services/api/payment.service';
import { bookingService } from '@/services/api/booking.service';

vi.mock('@/services/api/payment.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/api/payment.service')>();
  return {
    ...actual,
    paymentService: {
      ...actual.paymentService,
      processVnpayReturn: vi.fn(),
      getReceiptHtml: vi.fn(),
      getVatInvoice: vi.fn(),
    },
  };
});

describe('VnpayReturnPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('renders verifying state initially and then shows success receipt when payment is Completed', async () => {
    vi.mocked(paymentService.processVnpayReturn).mockResolvedValue({
      success: true,
      message: 'Success',
      data: {
        id: 'pay-1',
        transactionReference: 'SPP_TEST_123',
        amount: 50000,
        paymentType: 'SessionFee',
        paymentMethod: 'Vnpay',
        status: 'Completed',
        orderReferenceId: 'session-456',
        gatewayTransactionNo: 'VN12345678',
        bankCode: 'NCB',
        cardType: 'ATM',
        completedAt: '2026-11-03T10:00:00Z',
      },
    });

    render(
      <MemoryRouter initialEntries={['/payment/vnpay-return?vnp_Amount=5000000&vnp_ResponseCode=00&vnp_TxnRef=SPP_TEST_123']}>
        <Routes>
          <Route path="/payment/vnpay-return" element={<VnpayReturnPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Thanh toán thành công!')).toBeInTheDocument();
    });

    expect(screen.getByText('SPP_TEST_123')).toBeInTheDocument();
    expect(screen.getByText('VN12345678')).toBeInTheDocument();
    expect(screen.getByText('NCB')).toBeInTheDocument();
    expect(screen.getByText('45.455 đ')).toBeInTheDocument();
    expect(screen.getByText('4.545 đ')).toBeInTheDocument();
    expect(screen.getAllByText('50.000 đ').length).toBeGreaterThanOrEqual(2);

    // Verify quick action buttons exist
    const printBtn = screen.getByRole('button', { name: /In biên lai/i });
    const vatBtn = screen.getByRole('button', { name: /Xuất hóa đơn VAT/i });
    expect(printBtn).toBeInTheDocument();
    expect(vatBtn).toBeInTheDocument();

    // Test print action
    vi.mocked(paymentService.getReceiptHtml).mockResolvedValue({
      success: true,
      message: 'OK',
      data: '<html>Receipt Content</html>',
    });
    fireEvent.click(printBtn);
    expect(paymentService.getReceiptHtml).toHaveBeenCalledWith('pay-1');

    // Test VAT modal action
    vi.mocked(paymentService.getVatInvoice).mockResolvedValue({
      success: false,
      message: 'Not found',
    } as any);
    fireEvent.click(vatBtn);
    await waitFor(() => {
      expect(screen.getByText(/Yêu cầu xuất hóa đơn điện tử VAT/i)).toBeInTheDocument();
    });
  });

  it('shows cancellation/failure screen when response code is 24 (Customer cancelled)', async () => {
    vi.mocked(paymentService.processVnpayReturn).mockResolvedValue({
      success: true,
      message: 'Cancelled',
      data: {
        id: 'pay-2',
        transactionReference: 'SPP_TEST_222',
        amount: 50000,
        paymentType: 'SessionFee',
        paymentMethod: 'Vnpay',
        status: 'Failed',
        orderReferenceId: 'session-456',
        failureReason: 'Giao dịch đã được hủy theo yêu cầu của quý khách.',
      },
    });

    render(
      <MemoryRouter initialEntries={['/payment/vnpay-return?vnp_Amount=5000000&vnp_ResponseCode=24&vnp_TxnRef=SPP_TEST_222']}>
        <Routes>
          <Route path="/payment/vnpay-return" element={<VnpayReturnPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Giao dịch bị hủy')).toBeInTheDocument();
    });

    expect(screen.getByText(/Giao dịch đã được hủy theo yêu cầu của quý khách/)).toBeInTheDocument();
    expect(screen.getByText('Thực hiện lại thanh toán')).toBeInTheDocument();
  });

  it('shows tampered checksum security alert when backend reports invalid checksum', async () => {
    vi.mocked(paymentService.processVnpayReturn).mockRejectedValue(
      new Error('Chữ ký bảo mật (Checksum) không hợp lệ.')
    );

    render(
      <MemoryRouter initialEntries={['/payment/vnpay-return?vnp_Amount=5000000&vnp_ResponseCode=00&vnp_SecureHash=invalid']}>
        <Routes>
          <Route path="/payment/vnpay-return" element={<VnpayReturnPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Cảnh báo an toàn dữ liệu')).toBeInTheDocument();
    });

    expect(screen.getByText(/Chữ ký kiểm tra tính toàn vẹn/)).toBeInTheDocument();
  });

  it('renders success receipt when payment status is integer 2 (Completed)', async () => {
    vi.mocked(paymentService.processVnpayReturn).mockResolvedValue({
      success: true,
      message: 'Success',
      data: {
        id: 'pay-integer-2',
        transactionReference: '261110091712_9079',
        amount: 100000,
        paymentType: 'BookingDeposit' as any,
        paymentMethod: 'Vnpay' as any,
        status: 2 as any, // backend returns integer 2 for PaymentStatus.Completed
        orderReferenceId: 'session-789',
        bankCode: 'NCB',
      },
    });

    render(
      <MemoryRouter initialEntries={['/payment/vnpay-return?vnp_Amount=10000000&vnp_ResponseCode=00&vnp_TxnRef=261110091712_9079']}>
        <Routes>
          <Route path="/payment/vnpay-return" element={<VnpayReturnPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Thanh toán thành công!')).toBeInTheDocument();
    });

    expect(screen.getByText('261110091712_9079')).toBeInTheDocument();
    expect(screen.getAllByText('100.000 đ').length).toBeGreaterThanOrEqual(2);
  });

  it('hides VAT breakdown and VAT invoice button when paymentType is WalletTopup', async () => {
    vi.mocked(paymentService.processVnpayReturn).mockResolvedValue({
      success: true,
      message: 'Success',
      data: {
        id: 'pay-vnpay-topup',
        transactionReference: 'SPP_TOPUP_1',
        amount: 200000,
        paymentType: 'WalletTopup',
        paymentMethod: 'Vnpay',
        status: 'Completed',
      },
    });

    render(
      <MemoryRouter initialEntries={['/payment/vnpay-return?vnp_Amount=20000000&vnp_ResponseCode=00&vnp_TxnRef=SPP_TOPUP_1']}>
        <Routes>
          <Route path="/payment/vnpay-return" element={<VnpayReturnPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Nạp tiền vào ví thành công!')).toBeInTheDocument();
    });

    expect(screen.getByText(/không áp dụng VAT và không gửi hóa đơn qua email/i)).toBeInTheDocument();
    expect(screen.queryByText('Tiền trước thuế')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xuất hóa đơn VAT/i })).not.toBeInTheDocument();
  });

  it('shows failure when no search query parameters are provided', async () => {
    render(
      <MemoryRouter initialEntries={['/payment/vnpay-return']}>
        <Routes>
          <Route path="/payment/vnpay-return" element={<VnpayReturnPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Thanh toán không thành công')).toBeInTheDocument();
    });

    expect(screen.getByText('Không tìm thấy thông tin phản hồi từ cổng thanh toán VNPay.')).toBeInTheDocument();
  });

  const renderReturn = () =>
    render(
      <MemoryRouter initialEntries={['/payment/vnpay-return?vnp_Amount=10000000&vnp_ResponseCode=00&vnp_TxnRef=REF1']}>
        <Routes>
          <Route path="/payment/vnpay-return" element={<VnpayReturnPage />} />
        </Routes>
      </MemoryRouter>
    );

  it('does not trust vnp_ResponseCode=00 in the URL when the backend status is not Completed', async () => {
    vi.mocked(paymentService.processVnpayReturn).mockResolvedValue({
      success: true,
      message: 'ok',
      data: {
        id: 'pay-pending',
        transactionReference: 'REF1',
        amount: 100000,
        paymentType: 'BookingDeposit' as any,
        paymentMethod: 'Vnpay' as any,
        status: 'Pending',
        orderReferenceId: 'booking-1',
      },
    });
    const confirm = vi.spyOn(bookingService, 'confirmPayment').mockResolvedValue({} as any);

    renderReturn();

    await waitFor(() => {
      expect(screen.getByText('Thanh toán không thành công')).toBeInTheDocument();
    });
    expect(screen.queryByText('Thanh toán thành công!')).not.toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('warns when the booking could not be confirmed after a successful payment', async () => {
    vi.mocked(paymentService.processVnpayReturn).mockResolvedValue({
      success: true,
      message: 'ok',
      data: {
        id: 'pay-ok',
        transactionReference: 'REF1',
        amount: 100000,
        paymentType: 'BookingDeposit' as any,
        paymentMethod: 'Vnpay' as any,
        status: 'Completed',
        orderReferenceId: 'booking-1',
      },
    });
    vi.spyOn(bookingService, 'confirmPayment').mockRejectedValue(new Error('boom'));

    renderReturn();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Đã thanh toán nhưng chưa xác nhận được đặt chỗ. Vui lòng mở Lịch sử đặt chỗ hoặc liên hệ hỗ trợ.'
    );
  });
});

