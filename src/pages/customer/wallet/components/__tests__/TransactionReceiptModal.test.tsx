import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TransactionReceiptModal } from '../TransactionReceiptModal';
import { WalletTransaction } from '@/domain/entities/wallet.entity';
import { paymentService } from '@/services/api/payment.service';

vi.mock('@/services/api/payment.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/api/payment.service')>();
  return {
    ...actual,
    paymentService: {
      ...actual.paymentService,
      getReceiptHtml: vi.fn(),
      getVatInvoice: vi.fn(),
      createVatInvoice: vi.fn(),
    },
  };
});

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('TransactionReceiptModal', () => {
  const onClose = vi.fn();

  const mockTransaction: WalletTransaction = {
    id: 'tx-123',
    code: 'WAL-20261110-001',
    idempotencyKey: 'idemp-123',
    type: 'parking_fee',
    status: 'completed',
    title: 'Phí gửi xe bãi đỗ ngoài trời',
    description: 'Thanh toán đỗ xe 2 giờ',
    amount: -55000,
    balanceAfter: 120000,
    timestamp: '2026-11-10T10:30:00Z',
    referenceCode: 'REC2026111000001',
    paymentId: 'pay-guid-real-001',
    lotName: 'Bãi đỗ xe Landmark 81',
    plateNumber: '51G-123.45',
    paymentMethod: 'Ví SPACEIN',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders nothing when transaction is null', () => {
    const { container } = render(
      <TransactionReceiptModal transaction={null} onClose={onClose} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders 10% VAT breakdown and details when service payment transaction is provided', () => {
    render(
      <TransactionReceiptModal transaction={mockTransaction} onClose={onClose} />
    );

    expect(screen.getByText('Biên lai điện tử (E-Receipt)')).toBeInTheDocument();
    expect(screen.getByText('WAL-20261110-001')).toBeInTheDocument();
    expect(screen.getByText('Bãi đỗ xe Landmark 81')).toBeInTheDocument();
    expect(screen.getByText('51G-123.45')).toBeInTheDocument();
    expect(screen.getByText('Tiền trước thuế:')).toBeInTheDocument();
    expect(screen.getByText('50.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Thuế VAT (10%):')).toBeInTheDocument();
    expect(screen.getByText('5.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Tổng cộng:')).toBeInTheDocument();
    expect(screen.getByText('55.000 ₫')).toBeInTheDocument();
  });

  it('hides VAT breakdown and VAT invoice button for wallet topup transactions', () => {
    const topupTx: WalletTransaction = {
      ...mockTransaction,
      id: 'tx-topup-1',
      type: 'topup',
      title: 'Nạp tiền từ ngân hàng',
      description: 'Nạp tiền vào ví SPACEIN PAY',
      amount: 100000,
    };

    render(<TransactionReceiptModal transaction={topupTx} onClose={onClose} />);

    expect(screen.getByText(/Giao dịch nạp ví không áp dụng thuế VAT và không gửi hóa đơn qua email/i)).toBeInTheDocument();
    expect(screen.queryByText('Tiền trước thuế:')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xuất hóa đơn điện tử VAT/i })).not.toBeInTheDocument();
  });

  it('handles copy transaction code', () => {
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockImplementation(() => Promise.resolve()),
      },
    });

    render(
      <TransactionReceiptModal transaction={mockTransaction} onClose={onClose} />
    );

    fireEvent.click(screen.getByTitle('Sao chép'));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('WAL-20261110-001');
  });

  it('prioritizes transaction.paymentId when calling getReceiptHtml', async () => {
    vi.mocked(paymentService.getReceiptHtml).mockResolvedValue({
      success: true,
      message: 'OK',
      data: '<html>Receipt 80mm</html>',
    });

    render(
      <TransactionReceiptModal transaction={mockTransaction} onClose={onClose} />
    );

    fireEvent.click(screen.getByRole('button', { name: /In biên lai/i }));

    await waitFor(() => {
      expect(paymentService.getReceiptHtml).toHaveBeenCalledWith('pay-guid-real-001');
    });
  });

  it('opens VatInvoiceModal using transaction.paymentId for service payments', async () => {
    vi.mocked(paymentService.getVatInvoice).mockResolvedValue({
      success: false,
      message: 'Not found',
    } as any);

    render(
      <TransactionReceiptModal transaction={mockTransaction} onClose={onClose} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Xuất hóa đơn điện tử VAT/i }));

    await waitFor(() => {
      expect(paymentService.getVatInvoice).toHaveBeenCalledWith('pay-guid-real-001');
      expect(screen.getByText(/Yêu cầu xuất hóa đơn điện tử VAT/i)).toBeInTheDocument();
    });
  });

  it('calls onClose when close button is clicked', () => {
    render(
      <TransactionReceiptModal transaction={mockTransaction} onClose={onClose} />
    );

    fireEvent.click(screen.getByRole('button', { name: /Đóng/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
