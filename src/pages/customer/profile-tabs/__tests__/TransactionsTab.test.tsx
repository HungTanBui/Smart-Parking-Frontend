import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TransactionsTab } from '../TransactionsTab';
import { profileService } from '@/services/mock/profileService';
import { bookingService } from '@/services/api/booking.service';
import { paymentService } from '@/services/api/payment.service';

vi.mock('@/services/mock/profileService', () => ({
  profileService: {
    getSectionData: vi.fn(),
  },
}));

vi.mock('@/services/api/booking.service', () => ({
  bookingService: {
    getMyBookings: vi.fn(),
  },
}));

vi.mock('@/services/api/payment.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/api/payment.service')>();
  return {
    ...actual,
    paymentService: {
      ...actual.paymentService,
      getPaymentHistory: vi.fn(),
      getVatInvoice: vi.fn(),
    },
  };
});

describe('TransactionsTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(profileService.getSectionData).mockResolvedValue({
      transactions: [],
      debtAmount: 0,
    } as any);
    vi.mocked(bookingService.getMyBookings).mockResolvedValue({
      items: [],
      totalCount: 0,
      page: 1,
      pageSize: 50,
      totalPages: 0,
    } as any);
  });

  it('loads real payment history, hides VAT action for WalletTopup, and opens VatInvoiceModal for service payments', async () => {
    vi.mocked(paymentService.getPaymentHistory).mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        items: [
          {
            id: 'pay-svc-01',
            transactionReference: 'TXN_SVC_01',
            amount: 55000,
            paymentMethod: 'PayOs',
            paymentType: 'SessionFee',
            status: 'Completed',
            orderInfo: 'Phí đỗ xe Trạm Q1',
            completedAt: '2026-11-20T08:00:00Z',
          },
          {
            id: 'pay-topup-01',
            transactionReference: 'TXN_TOPUP_01',
            amount: 100000,
            paymentMethod: 'Vnpay',
            paymentType: 'WalletTopup',
            status: 'Completed',
            orderInfo: 'Nạp ví SPACEIN PAY',
            completedAt: '2026-11-20T07:00:00Z',
          },
        ],
        totalCount: 2,
        pageNumber: 1,
        pageSize: 50,
        totalPages: 1,
      },
    });
    vi.mocked(paymentService.getVatInvoice).mockResolvedValue({
      success: false,
      message: 'Not found',
    } as any);

    render(<TransactionsTab isActive={true} />);

    await waitFor(() => {
      expect(screen.getByText('TXN_SVC_01')).toBeInTheDocument();
      expect(screen.getByText('TXN_TOPUP_01')).toBeInTheDocument();
    });

    expect(screen.getByText('Không áp dụng VAT')).toBeInTheDocument();

    const vatButton = screen.getByRole('button', { name: /Xuất \/ Xem VAT/i });
    fireEvent.click(vatButton);

    await waitFor(() => {
      expect(paymentService.getVatInvoice).toHaveBeenCalledWith('pay-svc-01');
      expect(screen.getByText(/Yêu cầu xuất hóa đơn điện tử VAT/i)).toBeInTheDocument();
    });
  });
});
