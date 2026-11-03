import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import React from 'react';
import { VnpayReturnPage } from '../VnpayReturnPage';
import { paymentService } from '@/services/api/payment.service';

vi.mock('@/services/api/payment.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/api/payment.service')>();
  return {
    ...actual,
    paymentService: {
      ...actual.paymentService,
      processVnpayReturn: vi.fn(),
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
    expect(screen.getByText('50.000 đ')).toBeInTheDocument();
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
});

