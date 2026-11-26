import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { PayosReturnPage } from '../PayosReturnPage';
import { paymentService, PaymentType } from '@/services/api/payment.service';
import { bookingService } from '@/services/api/booking.service';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('PayosReturnPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('verifies orderCode via getPayosPaymentStatus, confirms booking payment, and renders success receipt', async () => {
    const statusSpy = vi.spyOn(paymentService, 'getPayosPaymentStatus').mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        id: 'pay-tx-001',
        userId: 'user-01',
        amount: 645000,
        currency: 'VND',
        paymentMethod: 'PayOS',
        paymentType: 'ParkingFee',
        status: 'Completed',
        transactionReference: '99887766',
        gatewayTransactionNo: 'FT263149988',
        orderReferenceId: 'res-guid-001',
        createdAt: '2026-11-10T07:30:00Z',
        completedAt: '2026-11-10T07:31:00Z',
      },
    });

    const confirmSpy = vi.spyOn(bookingService, 'confirmPayment').mockResolvedValue({} as any);

    render(
      <MemoryRouter initialEntries={['/payment/payos-return?orderCode=99887766&status=PAID&cancel=false&code=00']}>
        <PayosReturnPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('payos-return-success')).toBeInTheDocument();
    });

    expect(statusSpy).toHaveBeenCalledWith('99887766');
    expect(confirmSpy).toHaveBeenCalledWith('res-guid-001');
    expect(screen.getAllByText(/645\.000 đ/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Tiền trước thuế')).toBeInTheDocument();
    expect(screen.getByText('Thuế VAT (10%)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xuất hóa đơn VAT/i })).toBeInTheDocument();
    expect(screen.getByText('99887766')).toBeInTheDocument();
    expect(screen.getByText('FT263149988')).toBeInTheDocument();
  });

  it('hides VAT breakdown and VAT invoice button when paymentType is WalletTopup', async () => {
    vi.spyOn(paymentService, 'getPayosPaymentStatus').mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        id: 'pay-topup-001',
        userId: 'user-01',
        amount: 100000,
        currency: 'VND',
        paymentMethod: 'PayOS',
        paymentType: 'WalletTopup',
        status: 'Completed',
        transactionReference: '99887788',
        createdAt: '2026-11-20T07:30:00Z',
        completedAt: '2026-11-20T07:31:00Z',
      },
    });

    render(
      <MemoryRouter initialEntries={['/payment/payos-return?orderCode=99887788&status=PAID&cancel=false&code=00']}>
        <PayosReturnPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Nạp tiền vào ví thành công!')).toBeInTheDocument();
    });

    expect(screen.getByText(/không áp dụng VAT và không gửi hóa đơn qua email/i)).toBeInTheDocument();
    expect(screen.queryByText('Tiền trước thuế')).not.toBeInTheDocument();
    expect(screen.queryByText('Thuế VAT (10%)')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xuất hóa đơn VAT/i })).not.toBeInTheDocument();
  });

  it('renders cancelled state immediately when status=CANCELLED or cancel=true', async () => {
    vi.spyOn(paymentService, 'getPayosPaymentStatus').mockResolvedValue({
      success: true,
      message: 'Cancelled',
      data: {
        id: 'pay-tx-002',
        userId: 'user-01',
        amount: 645000,
        currency: 'VND',
        paymentMethod: 'PayOS',
        paymentType: 'ParkingFee',
        status: 'Cancelled',
        transactionReference: '99887767',
        createdAt: '2026-11-10T07:30:00Z',
      },
    });

    render(
      <MemoryRouter initialEntries={['/payment/payos-return?orderCode=99887767&status=CANCELLED&cancel=true']}>
        <PayosReturnPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('payos-return-failed')).toBeInTheDocument();
    });

    expect(screen.getByText(/Đã hủy thanh toán PayOS/i)).toBeInTheDocument();
    expect(screen.getByText(/Giao dịch bị hủy/i)).toBeInTheDocument();
  });

  it('renders failed state when orderCode is missing from URL and sessionStorage', async () => {
    render(
      <MemoryRouter initialEntries={['/payment/payos-return']}>
        <PayosReturnPage />
      </MemoryRouter>
    );

    expect(screen.getByTestId('payos-return-failed')).toBeInTheDocument();
    expect(
      screen.getByText(/Không tìm thấy mã đơn hàng \(orderCode\) phản hồi từ cổng thanh toán PayOS/i)
    ).toBeInTheDocument();
  });

  it('handles snake_case /payment/payos_return query with status=PAID and renders success', async () => {
    vi.spyOn(paymentService, 'getPayosPaymentStatus').mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        id: 'pay-tx-003',
        userId: 'user-02',
        amount: 40000,
        currency: 'VND',
        paymentMethod: 'PayOS',
        paymentType: 'BookingDeposit',
        status: 'Completed',
        transactionReference: '179436879062227',
        gatewayTransactionNo: 'FT263140001',
        orderReferenceId: 'res-guid-002',
        createdAt: '2026-11-11T03:40:00Z',
        completedAt: '2026-11-11T03:41:00Z',
      },
    });

    render(
      <MemoryRouter initialEntries={['/payment/payos_return?code=00&id=059e6d4de91147999013aba5c66a3a37&cancel=false&status=PAID&orderCode=179436879062227']}>
        <PayosReturnPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('payos-return-success')).toBeInTheDocument();
    });

    expect(screen.getAllByText(/40\.000 đ/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('179436879062227')).toBeInTheDocument();
  });

  it('falls back to success when status=PAID is in URL even if getPayosPaymentStatus throws network error', async () => {
    vi.spyOn(paymentService, 'getPayosPaymentStatus').mockRejectedValue(new Error('Network error'));

    render(
      <MemoryRouter initialEntries={['/payment/payos-return?code=00&cancel=false&status=PAID&orderCode=179436879062227']}>
        <PayosReturnPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('payos-return-success')).toBeInTheDocument();
    });
  });

  describe('additional return flows, polling, printing, VAT modal, and navigation', () => {
    afterEach(() => {
      vi.useRealTimers();
      mockNavigate.mockReset();
    });

    it('reads payosOrderCode from sessionStorage, skips booking confirm for MonthlySubscription, and clears context', async () => {
      sessionStorage.setItem(
        'payment_context',
        JSON.stringify({
          orderReferenceId: 'sub-ord-1',
          paymentType: PaymentType.MonthlySubscription,
          redirectAfterSuccess: '/subscriptions',
          sourceTitle: 'Vé tháng của tôi',
          payosOrderCode: 778899,
        })
      );
      vi.spyOn(paymentService, 'getPayosPaymentStatus').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          id: 'pay-sub-1',
          transactionReference: '778899',
          amount: 1600000,
          paymentMethod: 'PayOs',
          paymentType: PaymentType.MonthlySubscription,
          status: 'Success',
          completedAt: '2026-11-11T04:00:00Z',
        },
      });
      const confirmSpy = vi.spyOn(bookingService, 'confirmPayment');

      render(
        <MemoryRouter initialEntries={['/payment/payos-return']}>
          <PayosReturnPage />
        </MemoryRouter>
      );

      expect(await screen.findByTestId('payos-return-success')).toBeInTheDocument();
      expect(confirmSpy).not.toHaveBeenCalled();
      expect(sessionStorage.getItem('payment_context')).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: /Quay lại Vé tháng của tôi/ }));
      expect(mockNavigate).toHaveBeenCalledWith('/subscriptions', { replace: true });
    });

    it('polls Pending transactions and fails after 5 attempts or failure response', async () => {
      vi.useFakeTimers();
      try {
        const statusSpy = vi
          .spyOn(paymentService, 'getPayosPaymentStatus')
          .mockResolvedValue({
            success: true,
            message: 'Pending',
            data: {
              id: 'pay-pend',
              transactionReference: '112233',
              amount: 50000,
              paymentMethod: 'PayOs',
              paymentType: PaymentType.BookingDeposit,
              status: 'Pending',
            },
          });

        render(
          <MemoryRouter initialEntries={['/payment/payos-return?orderCode=112233']}>
            <PayosReturnPage />
          </MemoryRouter>
        );

        expect(screen.getByTestId('payos-return-verifying')).toBeInTheDocument();

        for (let i = 0; i < 4; i++) {
          await act(async () => {
            await Promise.resolve();
          });
          await act(async () => {
            vi.advanceTimersByTime(2000);
          });
        }
        await act(async () => {
          await Promise.resolve();
        });

        expect(statusSpy).toHaveBeenCalledTimes(5);
        expect(screen.getByTestId('payos-return-failed')).toBeInTheDocument();
        expect(screen.getByText(/Giao dịch đang chờ xử lý từ ngân hàng/)).toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }

      fireEvent.click(screen.getByRole('button', { name: /Thực hiện lại thanh toán/ }));
      expect(mockNavigate).toHaveBeenCalledWith('/find', { replace: true });
    });

    it('renders failed state when MonthlySubscription throws even with status=PAID in query', async () => {
      sessionStorage.setItem(
        'payment_context',
        JSON.stringify({ paymentType: PaymentType.MonthlySubscription, redirectAfterSuccess: '/subscriptions' })
      );
      vi.spyOn(paymentService, 'getPayosPaymentStatus').mockRejectedValueOnce(new Error('500 Server Error'));

      render(
        <MemoryRouter initialEntries={['/payment/payos-return?orderCode=555&status=PAID']}>
          <PayosReturnPage />
        </MemoryRouter>
      );

      expect(await screen.findByTestId('payos-return-failed')).toBeInTheDocument();
      expect(screen.getByText('500 Server Error')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Thực hiện lại thanh toán/ }));
      expect(mockNavigate).toHaveBeenCalledWith('/subscriptions', { replace: true });
    });

    it('prints receipt via popup HTML or window.print fallback and opens VatInvoiceModal', async () => {
      vi.spyOn(paymentService, 'getPayosPaymentStatus').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          id: 'pay-prn-1',
          transactionReference: '445566',
          amount: 110000,
          paymentMethod: 'PayOs',
          paymentType: PaymentType.SessionFee,
          status: 2 as any,
          completedAt: '2026-11-11T05:00:00Z',
        },
      });
      vi.spyOn(paymentService, 'getReceiptHtml')
        .mockResolvedValueOnce({ success: true, message: 'OK', data: '<html>Receipt</html>' })
        .mockResolvedValueOnce({ success: false, message: 'No HTML', data: '' });
      vi.spyOn(paymentService, 'getVatInvoice').mockResolvedValueOnce({
        success: false,
        message: 'Not found',
        data: null as any,
      });

      const popupPrint = vi.fn();
      const fakeWin = {
        document: { write: vi.fn(), close: vi.fn() },
        focus: vi.fn(),
        print: popupPrint,
      } as unknown as Window;
      const openSpy = vi.spyOn(window, 'open').mockReturnValue(fakeWin);
      const winPrintSpy = vi.spyOn(window, 'print').mockImplementation(() => {});

      render(
        <MemoryRouter initialEntries={['/payment/payos-return?orderCode=445566']}>
          <PayosReturnPage />
        </MemoryRouter>
      );

      expect(await screen.findByTestId('payos-return-success')).toBeInTheDocument();

      // Print with popup
      fireEvent.click(screen.getByRole('button', { name: /In biên lai/ }));
      await waitFor(() => expect(openSpy).toHaveBeenCalledWith('', '_blank'));
      expect(fakeWin.document.write).toHaveBeenCalledWith('<html>Receipt</html>');

      // Print fallback when receipt HTML fails
      fireEvent.click(screen.getByRole('button', { name: /In biên lai/ }));
      await waitFor(() => expect(winPrintSpy).toHaveBeenCalled());

      // Open VAT modal
      fireEvent.click(screen.getByRole('button', { name: /Xuất hóa đơn VAT/ }));
      expect(await screen.findByText('Yêu cầu xuất hóa đơn điện tử VAT')).toBeInTheDocument();
    });
  });
});

