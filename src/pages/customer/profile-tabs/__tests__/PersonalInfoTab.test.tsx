import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PersonalInfoTab } from '../PersonalInfoTab';
import { userService } from '@/services/api/user.service';
import { useUserStore } from '@/stores/useUserStore';

vi.mock('@/components/auth/VneidIdentityCard', () => ({
  VneidIdentityCard: ({ verified }: { verified: boolean }) => (
    <div data-testid="vneid-card">{verified ? 'VNeID Verified' : 'VNeID Unverified'}</div>
  ),
}));

const renderTab = (isActive = true, onProfileUpdated = vi.fn()) =>
  render(
    <MemoryRouter>
      <PersonalInfoTab isActive={isActive} onProfileUpdated={onProfileUpdated} />
    </MemoryRouter>
  );

describe('PersonalInfoTab', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    useUserStore.setState({
      userId: 'usr-1',
      email: 'user@spacein.vn',
      userName: 'Nguyễn Văn A',
      fullName: 'Nguyễn Văn A',
      phoneNumber: '0901234567',
      accessToken: null,
      isLoggedIn: true,
      role: 'user',
    });
  });

  it('renders nothing and does not fetch when inactive', () => {
    const getSpy = vi.spyOn(userService, 'getProfile');
    const { container } = renderTab(false);
    expect(container).toBeEmptyDOMElement();
    expect(getSpy).not.toHaveBeenCalled();
  });

  it('loads profile, displays error & retry on failure, and recovers on retry', async () => {
    const getSpy = vi
      .spyOn(userService, 'getProfile')
      .mockRejectedValueOnce({ status: 401, message: 'Unauthorized' })
      .mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          email: 'user@spacein.vn',
          fullName: 'Nguyễn Văn A',
          phoneNumber: '0901234567',
          roleName: 'User',
          avatarUrl: '',
          isVneidVerified: true,
        },
      });

    renderTab();
    expect(await screen.findByText(/Phiên làm việc hết hạn.*401/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(getSpy).toHaveBeenCalledTimes(2));
    expect(await screen.findByPlaceholderText('Nhập họ và tên')).toHaveValue('Nguyễn Văn A');
    expect(screen.getByTestId('vneid-card')).toHaveTextContent('VNeID Verified');
    expect(screen.getByRole('button', { name: 'Lưu cập nhật hồ sơ' })).toBeDisabled();
  });

  it('validates profile fields & avatar size and submits updates', async () => {
    vi.spyOn(userService, 'getProfile').mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        email: 'user@spacein.vn',
        fullName: 'Nguyễn Văn A',
        phoneNumber: '0901234567',
        roleName: 'User',
        avatarUrl: 'https://cdn/av.jpg',
      },
    });
    const updateSpy = vi.spyOn(userService, 'updateProfile').mockResolvedValue({
      success: true,
      message: 'Đã lưu hồ sơ!',
      data: {
        email: 'user@spacein.vn',
        fullName: 'Nguyễn Văn B',
        phoneNumber: '0987654321',
        roleName: 'User',
        avatarUrl: '',
      },
    });
    const onProfileUpdated = vi.fn();

    const { container } = renderTab(true, onProfileUpdated);
    const nameInput = await screen.findByPlaceholderText('Nhập họ và tên');
    const phoneInput = screen.getByPlaceholderText(/Nhập số điện thoại/);

    // Invalid blur validations
    fireEvent.change(nameInput, { target: { value: '  ' } });
    fireEvent.blur(nameInput);
    expect(screen.getByText('Họ và tên không được để trống.')).toBeInTheDocument();

    fireEvent.change(phoneInput, { target: { value: '123' } });
    fireEvent.blur(phoneInput);
    expect(screen.getByText('Số điện thoại không hợp lệ (ví dụ: 0987654321).')).toBeInTheDocument();

    // Avatar > 500KB error
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const bigAvatar = new File(['x'], 'big.png', { type: 'image/png' });
    Object.defineProperty(bigAvatar, 'size', { value: 600 * 1024 });
    fireEvent.change(fileInput, { target: { files: [bigAvatar] } });
    expect(screen.getByText(/Dung lượng ảnh vượt quá 500KB/)).toBeInTheDocument();

    // Remove existing avatar + edit name & phone
    fireEvent.click(screen.getByRole('button', { name: 'Xoá ảnh' }));
    fireEvent.change(nameInput, { target: { value: 'Nguyễn Văn B' } });
    fireEvent.change(phoneInput, { target: { value: '0987654321' } });
    expect(screen.getByText('3 thay đổi chưa lưu')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Lưu cập nhật hồ sơ' }));
    await waitFor(() => expect(updateSpy).toHaveBeenCalled());
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        fullName: 'Nguyễn Văn B',
        phoneNumber: '0987654321',
        removeAvatar: true,
      })
    );
    expect(await screen.findByText('Đã lưu hồ sơ!')).toBeInTheDocument();
    expect(onProfileUpdated).toHaveBeenCalledTimes(1);

    // Save 403 error
    updateSpy.mockRejectedValueOnce({ status: 403, message: '' });
    fireEvent.change(nameInput, { target: { value: 'Nguyễn Văn C' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu cập nhật hồ sơ' }));
    expect(await screen.findByText(/Không có quyền sửa đổi hồ sơ.*403/)).toBeInTheDocument();
  });

  it('validates password complexity, toggles visibility, and handles password change API', async () => {
    vi.spyOn(userService, 'getProfile').mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        email: 'user@spacein.vn',
        fullName: 'Nguyễn Văn A',
        phoneNumber: '0901234567',
        roleName: 'User',
        avatarUrl: '',
      },
    });
    const changePwdSpy = vi.spyOn(userService, 'changePassword').mockResolvedValue({
      success: true,
      message: 'Đổi mật khẩu thành công!',
    });

    renderTab();
    fireEvent.click(await screen.findByRole('button', { name: /Đổi mật khẩu/ }));

    const curInput = screen.getByPlaceholderText('Nhập mật khẩu hiện tại') as HTMLInputElement;
    const newInput = screen.getByPlaceholderText('Nhập ít nhất 8 ký tự') as HTMLInputElement;
    const savePwdBtn = screen.getByRole('button', { name: 'Lưu mật khẩu mới' });

    fireEvent.click(savePwdBtn);
    expect(screen.getByText('Mật khẩu hiện tại không được để trống.')).toBeInTheDocument();
    expect(screen.getByText('Mật khẩu mới không được để trống.')).toBeInTheDocument();

    fireEvent.change(curInput, { target: { value: 'OldPass@1' } });
    fireEvent.change(newInput, { target: { value: 'abc' } });
    fireEvent.click(savePwdBtn);
    expect(screen.getByText('Mật khẩu mới phải có ít nhất 8 ký tự.')).toBeInTheDocument();

    fireEvent.change(newInput, { target: { value: 'abcdefgh' } });
    fireEvent.click(savePwdBtn);
    expect(screen.getByText('Mật khẩu mới phải có cả chữ hoa và chữ thường.')).toBeInTheDocument();

    fireEvent.change(newInput, { target: { value: 'Abcdefgh' } });
    fireEvent.click(savePwdBtn);
    expect(screen.getByText('Mật khẩu mới phải chứa ít nhất 1 chữ số (0-9).')).toBeInTheDocument();

    fireEvent.change(newInput, { target: { value: 'Abcdefg1' } });
    fireEvent.click(savePwdBtn);
    expect(screen.getByText(/ký tự đặc biệt/)).toBeInTheDocument();

    fireEvent.change(newInput, { target: { value: 'OldPass@1' } });
    fireEvent.click(savePwdBtn);
    expect(screen.getByText('Mật khẩu mới không được trùng với mật khẩu hiện tại.')).toBeInTheDocument();

    // Toggle visibility
    const showBtns = screen.getAllByTitle('Hiện mật khẩu');
    fireEvent.click(showBtns[0]);
    expect(curInput.type).toBe('text');

    // Valid password change
    fireEvent.change(newInput, { target: { value: 'NewPass@123' } });
    expect(screen.getByText('RẤT TỐT (100%)')).toBeInTheDocument();
    fireEvent.click(savePwdBtn);

    await waitFor(() =>
      expect(changePwdSpy).toHaveBeenCalledWith({
        oldPassword: 'OldPass@1',
        newPassword: 'NewPass@123',
      })
    );
    expect(await screen.findByText('Đổi mật khẩu thành công!')).toBeInTheDocument();

    // Password change error 400
    changePwdSpy.mockRejectedValueOnce({ status: 400, message: 'Mật khẩu cũ không đúng' });
    fireEvent.click(savePwdBtn);
    expect(await screen.findByText('Mật khẩu cũ không đúng')).toBeInTheDocument();
  });

  it('manages active devices list (logout single, other, and current device)', async () => {
    localStorage.setItem(
      'spacein_device_sessions_usr-1',
      JSON.stringify([
        {
          id: 'other-1',
          name: 'Safari trên iOS',
          deviceType: 'mobile',
          details: 'Phiên trước đó',
          isCurrent: false,
        },
        {
          id: 'other-2',
          name: 'Firefox trên Linux',
          deviceType: 'desktop',
          details: 'Phiên trước đó',
          isCurrent: false,
        },
      ])
    );
    vi.spyOn(userService, 'getProfile').mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        email: 'user@spacein.vn',
        fullName: 'Nguyễn Văn A',
        phoneNumber: '0901234567',
        roleName: 'User',
        avatarUrl: '',
      },
    });
    const logoutSpy = vi.spyOn(useUserStore.getState(), 'logout');

    renderTab();
    expect(await screen.findByText('Safari trên iOS')).toBeInTheDocument();
    expect(screen.getByText('Firefox trên Linux')).toBeInTheDocument();

    const singleLogoutBtns = screen.getAllByRole('button', { name: 'Đăng xuất' });
    fireEvent.click(singleLogoutBtns[0]);
    expect(screen.queryByText('Safari trên iOS')).not.toBeInTheDocument();
    expect(screen.getByText('Đã đăng xuất thiết bị thành công.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất thiết bị khác' }));
    expect(screen.queryByText('Firefox trên Linux')).not.toBeInTheDocument();
    expect(screen.getByText('Đã đăng xuất toàn bộ thiết bị khác thành công.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất thiết bị này' }));
    expect(logoutSpy).toHaveBeenCalledTimes(1);
  });
});
