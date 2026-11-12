import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { WalletSettingsModal } from '../WalletSettingsModal';
import { useWalletStore } from '@/stores/useWalletStore';
import { walletService } from '@/services/api/wallet.service';
import { ApiError } from '@/services/api/apiClient';
import type { WalletInfo } from '@/domain/entities/wallet.entity';

const lockedWallet = {
  id: 'w1',
  status: 'locked',
  hasPin: true,
  lowBalanceThreshold: 50000,
  limits: { perTransaction: 1000000, perDay: 5000000 },
} as unknown as WalletInfo;

describe('WalletSettingsModal forgot-PIN flow', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useWalletStore.setState({
      wallet: lockedWallet,
      isActionLoading: false,
      lockErrorCode: null,
      fetchWallet: vi.fn(async () => {
        useWalletStore.setState({ wallet: { ...lockedWallet, status: 'active' } });
      }),
    });
  });

  it('opens forgot-PIN when unlocking fails because wrong PINs locked the wallet', async () => {
    useWalletStore.setState({
      toggleLockWallet: vi.fn(async () => {
        useWalletStore.setState({ lockErrorCode: 'WALLET_LOCKED', error: 'Ví bị khóa do nhập sai mã PIN' });
        return false;
      }),
    });
    render(<WalletSettingsModal isOpen onClose={() => {}} />);

    fireEvent.change(screen.getByLabelText('Mã PIN để mở khóa ví'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Mở khóa' }));

    const send = await screen.findByRole('button', { name: 'Gửi mã xác nhận' });
    await waitFor(() => expect(send).toHaveFocus());
  });

  it('requests a code, resets the PIN and refreshes the wallet', async () => {
    const forgot = vi
      .spyOn(walletService, 'apiForgotPin')
      .mockResolvedValue({ success: true, message: '', data: { channel: 'Email', sentTo: 'k***i@x.vn', expiresInSeconds: 600 } } as never);
    const reset = vi.spyOn(walletService, 'apiResetPin').mockResolvedValue({ success: true, message: '', data: null } as never);
    render(<WalletSettingsModal isOpen onClose={() => {}} />);

    fireEvent.click(screen.getByRole('button', { name: /Quên mã PIN\?/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }));

    const otp = await screen.findByLabelText('Mã xác nhận (6 số)');
    expect(forgot).toHaveBeenCalledWith({ channel: 'Email' });
    expect(screen.getByRole('status')).toHaveTextContent('k***i@x.vn');
    await waitFor(() => expect(otp).toHaveFocus());

    fireEvent.change(otp, { target: { value: '111222' } });
    fireEvent.change(screen.getByLabelText('Mã PIN mới (6 số)'), { target: { value: '654321' } });
    fireEvent.change(screen.getByLabelText('Nhập lại mã PIN mới'), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại mã PIN' }));

    await waitFor(() => expect(screen.getByText('Trạng thái: Đang hoạt động')).toBeInTheDocument());
    expect(reset).toHaveBeenCalledWith({ otp: '111222', newPin: '654321', confirmNewPin: '654321' });
    expect(screen.queryByLabelText('Mã xác nhận (6 số)')).not.toBeInTheDocument();
  });

  it('shows mismatched PINs and backend errors as alerts', async () => {
    vi.spyOn(walletService, 'apiForgotPin').mockResolvedValue({ success: true, message: '', data: { channel: 'Email', sentTo: 'a@b', expiresInSeconds: 600 } } as never);
    vi.spyOn(walletService, 'apiResetPin').mockRejectedValue(new ApiError('Mã OTP không chính xác. Bạn còn 4 lần thử.', 400));
    render(<WalletSettingsModal isOpen onClose={() => {}} />);

    fireEvent.click(screen.getByRole('button', { name: /Quên mã PIN\?/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã xác nhận' }));
    fireEvent.change(await screen.findByLabelText('Mã xác nhận (6 số)'), { target: { value: '000000' } });
    fireEvent.change(screen.getByLabelText('Mã PIN mới (6 số)'), { target: { value: '654321' } });
    fireEvent.change(screen.getByLabelText('Nhập lại mã PIN mới'), { target: { value: '654322' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại mã PIN' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Mã PIN xác nhận không khớp.');

    fireEvent.change(screen.getByLabelText('Nhập lại mã PIN mới'), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đặt lại mã PIN' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Bạn còn 4 lần thử');
  });
});
