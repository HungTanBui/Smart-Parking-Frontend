import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userService, type UserProfileData } from '@/services/api/user.service';
import { walletService } from '@/services/api/wallet.service';
import { useWalletStore } from '@/stores/useWalletStore';
import { SetWalletPinModal } from '../SetWalletPinModal';

const profile: UserProfileData = {
  email: 'user@example.com',
  fullName: 'Khách hàng SPACEIN',
  phoneNumber: '',
  roleName: 'Customer',
  avatarUrl: '',
};

function fillPin() {
  for (const input of screen.getAllByPlaceholderText('••••••')) {
    fireEvent.change(input, { target: { value: '012345' } });
  }
}

describe('SetWalletPinModal', () => {
  afterEach(() => vi.restoreAllMocks());

  it('requires a valid phone and saves it to the profile before activating PIN', async () => {
    vi.spyOn(userService, 'getProfile').mockResolvedValue({ success: true, message: '', data: profile });
    const savePhone = vi.spyOn(userService, 'updateProfile')
      .mockRejectedValueOnce(new Error('Không lưu được số điện thoại.'))
      .mockResolvedValueOnce({ success: true, message: '', data: { ...profile, phoneNumber: '0912345678' } });
    const activate = vi.spyOn(walletService, 'apiSetPin').mockResolvedValue({ success: true, message: '', data: null });
    vi.spyOn(useWalletStore.getState(), 'fetchWallet').mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(<SetWalletPinModal isOpen onClose={onClose} />);

    const phone = await screen.findByLabelText('Số điện thoại nhận tiền');
    fillPin();
    const button = screen.getByRole('button', { name: 'Kích hoạt mã PIN ví' });
    expect(button).toBeDisabled();
    fireEvent.change(phone, { target: { value: '+84 912 345 678' } });
    fireEvent.click(button);
    await waitFor(() => expect(button).toBeEnabled());
    expect(activate).not.toHaveBeenCalled();

    fireEvent.click(button);
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(savePhone).toHaveBeenLastCalledWith({ phoneNumber: '0912345678' });
    expect(activate).toHaveBeenCalledExactlyOnceWith({ pin: '012345', confirmPin: '012345' });
    expect(activate.mock.invocationCallOrder[0]).toBeGreaterThan(savePhone.mock.invocationCallOrder[1]);
  });

  it('does not request a new number when the account already has one', async () => {
    vi.spyOn(userService, 'getProfile').mockResolvedValue({
      success: true, message: '', data: { ...profile, phoneNumber: '0912345678' },
    });
    const savePhone = vi.spyOn(userService, 'updateProfile');
    const activate = vi.spyOn(walletService, 'apiSetPin').mockResolvedValue({ success: true, message: '', data: null });
    vi.spyOn(useWalletStore.getState(), 'fetchWallet').mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(<SetWalletPinModal isOpen onClose={onClose} />);

    fillPin();
    const button = screen.getByRole('button', { name: 'Kích hoạt mã PIN ví' });
    await waitFor(() => expect(button).toBeEnabled());
    expect(screen.queryByLabelText('Số điện thoại nhận tiền')).not.toBeInTheDocument();
    fireEvent.click(button);
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(activate).toHaveBeenCalledOnce();
    expect(savePhone).not.toHaveBeenCalled();
  });
});
