import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { TransferModal } from '../TransferModal';
import { useWalletStore } from '@/stores/useWalletStore';
import { walletService } from '@/services/api/wallet.service';
import type { WalletInfo } from '@/domain/entities/wallet.entity';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const sampleWallet: WalletInfo = {
  id: 'w-1',
  userId: 'u-1',
  balance: 200000,
  withdrawableBalance: 200000,
  points: 500,
  tier: 'Silver',
  cardNumber: '8899 0000 0000 2026',
  status: 'active',
  hasPin: true,
  hideBalance: false,
  lowBalanceThreshold: 50000,
  limits: { perTransaction: 1000000, perDay: 5000000 },
  createdAt: '2026-11-01T00:00:00Z',
};

describe('TransferModal', () => {
  const transferMock = vi.fn();

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    useWalletStore.setState({
      wallet: sampleWallet,
      transfer: transferMock,
      isActionLoading: false,
    });
  });

  it('renders nothing when closed or wallet is null', () => {
    const { container, rerender } = render(<TransferModal isOpen={false} onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();

    useWalletStore.setState({ wallet: null });
    rerender(<TransferModal isOpen onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('looks up recipient by 10-digit phone and validates phone, min amount, and balance', async () => {
    const lookupSpy = vi
      .spyOn(walletService, 'lookupRecipient')
      .mockResolvedValueOnce({
        ok: true,
        data: { userId: 'u-2', fullName: 'Trần Thị B', maskedPhone: '091****678', isWalletActive: true },
      })
      .mockResolvedValueOnce({ ok: false, error: { code: 'UNKNOWN', message: 'Not found' } });

    const { container } = render(<TransferModal isOpen onClose={vi.fn()} />);
    const form = container.querySelector('form')!;
    const phoneInput = screen.getByPlaceholderText('VD: 0912 345 678');
    const amountInput = screen.getByPlaceholderText('VD: 50.000');

    // Short phone validation
    fireEvent.change(phoneInput, { target: { value: '0912' } });
    fireEvent.submit(form);
    expect(toast.error).toHaveBeenCalledWith('Vui lòng nhập số điện thoại người nhận hợp lệ');

    // Valid 10-digit lookup
    fireEvent.change(phoneInput, { target: { value: '0912345678' } });
    expect(await screen.findByText('Trần Thị B')).toBeInTheDocument();
    expect(lookupSpy).toHaveBeenCalledWith('0912345678');

    // Amount < 10.000
    fireEvent.change(amountInput, { target: { value: '5000' } });
    fireEvent.submit(form);
    expect(toast.error).toHaveBeenCalledWith('Số tiền chuyển tối thiểu là 10.000 ₫');

    // Exceeds balance
    fireEvent.change(amountInput, { target: { value: '500000' } });
    expect(screen.getByText('Số tiền chuyển vượt quá số dư ví')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xác nhận chuyển tiền' })).toBeDisabled();
    fireEvent.submit(form);
    expect(toast.error).toHaveBeenCalledWith('Số dư ví không đủ để thực hiện chuyển tiền');

    // Failed lookup clears recipient name
    fireEvent.change(phoneInput, { target: { value: '0999888777' } });
    await waitFor(() => expect(screen.queryByText('Trần Thị B')).not.toBeInTheDocument());
  });

  it('submits transfer, shows error on failure, and displays success receipt after transfer finishes', async () => {
    vi.spyOn(walletService, 'lookupRecipient').mockResolvedValue({
      ok: true,
      data: { userId: 'u-2', fullName: 'Trần Thị B', maskedPhone: '091****678', isWalletActive: true },
    });
    const onClose = vi.fn();

    const { container } = render(<TransferModal isOpen onClose={onClose} />);
    const phoneInput = screen.getByPlaceholderText('VD: 0912 345 678');
    const amountInput = screen.getByPlaceholderText('VD: 50.000');
    const noteInput = screen.getByPlaceholderText('VD: Gửi tiền đỗ xe hôm nay');
    const pinInput = container.querySelector('input[type="password"]') as HTMLInputElement;

    fireEvent.change(phoneInput, { target: { value: '0912345678' } });
    await screen.findByText('Trần Thị B');
    fireEvent.change(amountInput, { target: { value: '50000' } });
    fireEvent.change(noteInput, { target: { value: 'Tiền gửi xe' } });
    fireEvent.change(pinInput, { target: { value: '123456' } });

    // Failure path
    transferMock.mockResolvedValueOnce({
      success: false,
      error: { code: 'PIN_INVALID', message: 'Mã PIN không đúng' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận chuyển tiền' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Mã PIN không đúng'));

    // Success path
    transferMock.mockResolvedValueOnce({
      success: true,
      transaction: {
        id: 'tx-tf-1',
        code: 'WAL-TF-001',
        amount: -50000,
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận chuyển tiền' }));
    expect(await screen.findByText('Chuyển tiền thành công!')).toBeInTheDocument();
    expect(screen.getByText('WAL-TF-001')).toBeInTheDocument();
    expect(transferMock).toHaveBeenCalledWith({
      amount: 50000,
      recipientPhone: '0912345678',
      recipientName: 'Trần Thị B',
      note: 'Tiền gửi xe',
      pin: '123456',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows loading state when isActionLoading is true', () => {
    useWalletStore.setState({ isActionLoading: true });
    render(<TransferModal isOpen onClose={vi.fn()} />);
    const btn = screen.getByRole('button', { name: 'Đang chuyển...' });
    expect(btn).toBeDisabled();
  });

  it('clears the entered PIN when the modal is closed so it is empty on reopen', () => {
    const onClose = vi.fn();
    const { container, rerender } = render(<TransferModal isOpen onClose={onClose} />);
    const pinInput = () => container.querySelector('input[type="password"]') as HTMLInputElement;
    fireEvent.change(pinInput(), { target: { value: '123456' } });
    expect(pinInput().value).toBe('123456');

    // The header close button is the first button of the dialog
    fireEvent.click(screen.getAllByRole('button')[0]);
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(<TransferModal isOpen={false} onClose={onClose} />);
    rerender(<TransferModal isOpen onClose={onClose} />);
    expect(pinInput().value).toBe('');
  });
});
