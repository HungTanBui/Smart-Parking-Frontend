import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { toast } from 'sonner';
import { TopupModal } from '../TopupModal';
import { useWalletStore } from '@/stores/useWalletStore';
import { walletService } from '@/services/api/wallet.service';
import { PaymentType } from '@/services/api/payment.service';
import type { TopupSession } from '@/domain/entities/wallet.entity';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const samplePackages = [
  { id: 'pkg-50k', amount: 50000, bonusAmount: 0 },
  { id: 'pkg-200k', amount: 200000, bonusAmount: 0, popular: true },
];

const sampleSession: TopupSession = {
  id: 'sess-1',
  amount: 300000,
  bonusAmount: 0,
  method: 'vietqr',
  qrUrl: 'https://img.example/qr.png',
  accountNumber: '9920268888',
  accountName: 'CONG TY SPACEIN',
  bankName: 'MBBank',
  transferContent: 'SPACEIN NAP 2026',
  expiresAt: '2026-11-05T12:15:00Z',
  status: 'pending',
};

describe('TopupModal', () => {
  const initiateTopup = vi.fn();
  const confirmTopup = vi.fn();
  const cancelTopup = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(walletService, 'getTopupPackages').mockResolvedValue(samplePackages);
    useWalletStore.setState({
      initiateTopup,
      confirmTopup,
      cancelTopup,
      isActionLoading: false,
      error: null,
    });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    sessionStorage.removeItem('payment_context');
  });

  it('renders nothing when isOpen is false', () => {
    const { container } = render(<TopupModal isOpen={false} onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('validates custom amount < 10.000đ and supports package/method selection', async () => {
    render(<TopupModal isOpen onClose={vi.fn()} />);

    expect(await screen.findByRole('button', { name: '50.000 ₫' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '50.000 ₫' }));
    expect(initiateTopup).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Hoặc nhập số tiền khác' }));
    const customInput = screen.getByPlaceholderText('Nhập số tiền (VD: 300.000)');
    fireEvent.change(customInput, { target: { value: '5000' } });
    expect((customInput as HTMLInputElement).value).toBe('5.000');

    fireEvent.click(screen.getByRole('button', { name: /Chuyển khoản VietQR nhanh/ }));
    expect(toast.error).toHaveBeenCalledWith('Số tiền nạp tối thiểu là 10.000 đ');
    expect(initiateTopup).not.toHaveBeenCalled();

    fireEvent.change(customInput, { target: { value: '300000' } });
    initiateTopup.mockResolvedValueOnce(null);
    useWalletStore.setState({ error: 'Cổng thanh toán bận' });
    fireEvent.click(screen.getByRole('button', { name: /Cổng thanh toán VNPay/ }));

    await waitFor(() =>
      expect(initiateTopup).toHaveBeenCalledWith(300000, 'vnpay', 0)
    );
    expect(toast.error).toHaveBeenCalledWith('Cổng thanh toán bận');
  });

  it.each([
    ['vietqr', /Chuyển khoản VietQR nhanh/],
    ['vnpay', /Cổng thanh toán VNPay/],
  ] as const)('opens the %s gateway in the current tab immediately', async (method, buttonName) => {
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, assign });
    const paymentUrl = 'https://pay.example/checkout';
    initiateTopup.mockResolvedValueOnce({ ...sampleSession, method, paymentUrl });
    const onClose = vi.fn();

    render(<TopupModal isOpen onClose={onClose} />);
    const button = screen.getByRole('button', { name: buttonName });
    fireEvent.click(button);
    expect(button).toBeDisabled();
    await waitFor(() => expect(assign).toHaveBeenCalledExactlyOnceWith(paymentUrl));
    expect(initiateTopup).toHaveBeenCalledExactlyOnceWith(200000, method, 0);
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByText(/Tôi đã thanh toán/)).not.toBeInTheDocument();
    expect(JSON.parse(sessionStorage.getItem('payment_context')!)).toMatchObject({
      paymentType: PaymentType.WalletTopup,
      redirectAfterSuccess: '/wallet',
    });
  });

  it('completes step 2 QR/bank flow, copy actions, and confirmTopup success & failure', async () => {
    initiateTopup.mockResolvedValueOnce(sampleSession);
    confirmTopup.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const onClose = vi.fn();

    render(<TopupModal isOpen onClose={onClose} />);
    await screen.findByRole('button', { name: '50.000 ₫' });

    fireEvent.click(screen.getByRole('button', { name: /Chuyển khoản VietQR nhanh/ }));
    expect(await screen.findByText('15:00')).toBeInTheDocument();
    expect(screen.getByText('MBBank')).toBeInTheDocument();
    expect(screen.getByText('9920268888')).toBeInTheDocument();
    expect(screen.getByText('SPACEIN NAP 2026')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Sao chép số tài khoản'));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('9920268888');
    expect(toast.success).toHaveBeenCalledWith('Đã sao chép Số tài khoản');

    // First confirm fails
    useWalletStore.setState({ error: 'Giao dịch đang chờ' });
    fireEvent.click(screen.getByRole('button', { name: /Tôi đã thanh toán, kiểm tra lại/ }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Giao dịch đang chờ'));
    expect(onClose).not.toHaveBeenCalled();

    // Second confirm succeeds
    fireEvent.click(screen.getByRole('button', { name: /Tôi đã thanh toán, kiểm tra lại/ }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Nạp thành công'));
  });

  it('expires topup session when 15-minute countdown reaches 0 and supports Escape close', async () => {
    initiateTopup.mockResolvedValueOnce(sampleSession);
    const onClose = vi.fn();

    render(<TopupModal isOpen onClose={onClose} />);
    await screen.findByRole('button', { name: '50.000 ₫' });

    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole('button', { name: /Chuyển khoản VietQR nhanh/ }));
      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByText('15:00')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(900 * 1000);
      });

      expect(toast.error).toHaveBeenCalledWith('Mã nạp tiền đã hết hạn, vui lòng tạo lại giao dịch mới.');
      expect(cancelTopup).toHaveBeenCalled();
      expect(screen.getByText('1. Chọn số tiền nạp')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape, but ignores Escape while a top-up request is in progress', () => {
    const onClose = vi.fn();
    useWalletStore.setState({ isActionLoading: true });
    const { rerender } = render(<TopupModal isOpen onClose={onClose} />);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();

    act(() => useWalletStore.setState({ isActionLoading: false }));
    rerender(<TopupModal isOpen onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
