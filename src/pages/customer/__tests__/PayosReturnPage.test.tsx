import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { PayosReturnPage } from '../PayosReturnPage';
import { paymentService } from '@/services/api/payment.service';
import { bookingService } from '@/services/api/booking.service';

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
});

