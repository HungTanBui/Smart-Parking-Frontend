import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { toast } from 'sonner';
import UserManagementPage from '../UserManagementPage';
import { UserManagementService } from '@/services/api/user-management.service';
import { DEFAULT_USER_PAGE_SIZE, type ManagedUser } from '@/domain/entities/user-management.entity';
import { useUserStore } from '@/stores/useUserStore';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const renderWithRouter = (ui: React.ReactElement) => {
  return render(<BrowserRouter>{ui}</BrowserRouter>);
};

describe('UserManagementPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();

    vi.spyOn(UserManagementService, 'getUsers').mockResolvedValue({
      items: [],
      page: 1,
      pageSize: DEFAULT_USER_PAGE_SIZE,
      totalCount: 0,
      totalPages: 0,
    });

    vi.spyOn(UserManagementService, 'getStats').mockResolvedValue({
      totalUsers: 0,
      activeUsers: 0,
      inactiveUsers: 0,
      adminCount: 0,
      managerCount: 0,
      staffCount: 0,
      customerCount: 0,
    });

    useUserStore.setState({
      userId: 'admin-1',
      email: 'admin@example.com',
      userName: 'Admin',
      role: 'admin',
      isLoggedIn: true,
    });
  });

  it('renders page header, KPI cards, and empty state when backend returns no users', async () => {
    renderWithRouter(<UserManagementPage />);

    expect(screen.getByText('Quản lý Người dùng & Phân quyền')).toBeDefined();
    expect(screen.getByText('Tài khoản')).toBeDefined();
    expect(screen.getByRole('button', { name: /Làm mới/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /Thêm tài khoản/i })).toBeDefined();

    await waitFor(() => {
      expect(UserManagementService.getUsers).toHaveBeenCalledWith({
        search: '',
        role: 'all',
        status: 'all',
        page: 1,
        pageSize: 6,
      });
      expect(UserManagementService.getStats).toHaveBeenCalled();
      expect(screen.getByText('Không tìm thấy tài khoản phù hợp')).toBeDefined();
    });
  });

  it('calls getUsers with updated search and role filters', async () => {
    renderWithRouter(<UserManagementPage />);

    await waitFor(() => {
      expect(UserManagementService.getUsers).toHaveBeenCalledTimes(1);
    });

    const searchInput = screen.getByPlaceholderText(/Tìm theo tên, email/i);
    fireEvent.change(searchInput, { target: { value: 'test@example.com' } });

    await waitFor(() => {
      expect(UserManagementService.getUsers).toHaveBeenLastCalledWith({
        search: 'test@example.com',
        role: 'all',
        status: 'all',
        page: 1,
        pageSize: 6,
      });
    });

    const staffBtn = screen.getByText('Nhân viên', { selector: 'button' });
    fireEvent.click(staffBtn);

    await waitFor(() => {
      expect(UserManagementService.getUsers).toHaveBeenLastCalledWith({
        search: 'test@example.com',
        role: 'staff',
        status: 'all',
        page: 1,
        pageSize: 6,
      });
    });
  });

  it('submits Create User modal via UserManagementService.createUser', async () => {
    const createSpy = vi.spyOn(UserManagementService, 'createUser').mockResolvedValue({
      id: 'new-1',
      email: 'new@example.com',
      fullName: 'New Account',
      role: 'user',
      isActive: true,
      createdAt: '2026-10-27T00:00:00Z',
    });

    renderWithRouter(<UserManagementPage />);

    fireEvent.click(screen.getByRole('button', { name: /Thêm tài khoản/i }));

    await waitFor(() => {
      expect(screen.getByText('Thêm tài khoản người dùng')).toBeDefined();
    });

    fireEvent.change(screen.getByPlaceholderText('Nhập họ và tên'), {
      target: { value: 'New Account' },
    });
    fireEvent.change(screen.getByPlaceholderText('Nhập địa chỉ email'), {
      target: { value: 'new@example.com' },
    });

    // A missing password is rejected on the client: the backend has no default one.
    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));
    expect(createSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByPlaceholderText('Nhập mật khẩu khởi tạo'), {
      target: { value: 'Init@1234' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          fullName: 'New Account',
          email: 'new@example.com',
          password: 'Init@1234',
          role: 'user',
          isActive: true,
        })
      );
    });
  });
  it('requires at least five characters for a status change reason', async () => {
    vi.mocked(UserManagementService.getUsers).mockResolvedValue({ items: [{ id: 'other', email: 'other@example.com', fullName: 'Other User', role: 'user', isActive: true, createdAt: '2026-10-27T00:00:00Z' }], page: 1, pageSize: 6, totalCount: 1, totalPages: 1 });
    renderWithRouter(<UserManagementPage />);
    await screen.findByText('Other User');
    fireEvent.click(screen.getByTitle('Bấm để vô hiệu hóa tài khoản'));
    fireEvent.change(screen.getByLabelText(/Nhập lý do/), { target: { value: 'abc' } });
    expect((screen.getByRole('button', { name: 'Xác nhận' }) as HTMLButtonElement).disabled).toBe(true);
  });

  describe('extended management workflows', () => {
    const adminSelf: ManagedUser = {
      id: 'admin-1',
      email: 'admin@example.com',
      fullName: 'Admin',
      role: 'admin',
      isActive: true,
      createdAt: '2026-10-20T00:00:00Z',
    };
    const otherUser: ManagedUser = {
      id: 'usr-2',
      email: 'khach@example.com',
      fullName: 'Nguyễn Thị Khách',
      phoneNumber: '0901234567',
      role: 'user',
      isActive: true,
      createdAt: '2026-10-21T00:00:00Z',
    };

    it('redirects non-admin logged-in users without loading data', () => {
      useUserStore.setState({ role: 'user', isLoggedIn: true });
      renderWithRouter(<UserManagementPage />);
      expect(UserManagementService.getUsers).not.toHaveBeenCalled();
    });

    it('shows error toast when initial load fails', async () => {
      vi.spyOn(UserManagementService, 'getUsers').mockRejectedValueOnce(new Error('Backend down'));
      renderWithRouter(<UserManagementPage />);
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Backend down'));
    });

    it('renders KPI stats, status filter, pagination, and self-protection badge', async () => {
      vi.spyOn(UserManagementService, 'getStats').mockResolvedValue({
        totalUsers: 12,
        activeUsers: 10,
        inactiveUsers: 2,
        adminCount: 1,
        managerCount: 2,
        staffCount: 3,
        customerCount: 6,
      });
      const getUsersSpy = vi.spyOn(UserManagementService, 'getUsers').mockResolvedValue({
        items: [adminSelf, otherUser],
        page: 1,
        pageSize: 6,
        totalCount: 12,
        totalPages: 2,
      });

      renderWithRouter(<UserManagementPage />);
      expect(await screen.findByText('Nguyễn Thị Khách')).toBeInTheDocument();
      expect(screen.getByText('Đang sử dụng')).toBeInTheDocument();
      expect(screen.getByTitle('Không thể vô hiệu hóa tài khoản của chính bạn')).toBeDisabled();
      // "12" also appears in the footer count and the page numbers: scope to the KPI card.
      const totalCard = screen.getByText('Tổng tài khoản').closest('div.rounded-2xl') as HTMLElement;
      expect(within(totalCard).getByText('12')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Lọc theo trạng thái tài khoản'), {
        target: { value: 'inactive' },
      });
      await waitFor(() =>
        expect(getUsersSpy).toHaveBeenLastCalledWith(
          expect.objectContaining({ status: 'inactive', page: 1 })
        )
      );

      fireEvent.click(screen.getByTitle('Trang tiếp'));
      await waitFor(() =>
        expect(getUsersSpy).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
      );
    });

    it('opens Role modal, protects self from demotion, and updates another user role with reason', async () => {
      vi.spyOn(UserManagementService, 'getUsers').mockResolvedValue({
        items: [adminSelf, otherUser],
        page: 1,
        pageSize: 6,
        totalCount: 2,
        totalPages: 1,
      });
      const updateRoleSpy = vi
        .spyOn(UserManagementService, 'updateUserRole')
        .mockResolvedValueOnce({ ...otherUser, role: 'staff' });

      renderWithRouter(<UserManagementPage />);
      await screen.findByText('Nguyễn Thị Khách');

      const roleButtons = screen.getAllByTitle('Bấm để thay đổi vai trò tài khoản');
      fireEvent.click(roleButtons[0]);
      // Every non-admin role is disabled for the logged-in admin, each showing the same warning.
      const selfDemotionWarnings = within(screen.getByRole('dialog')).getAllByText(
        'Không thể tự hạ vai trò Admin của tài khoản đang đăng nhập'
      );
      expect(selfDemotionWarnings).toHaveLength(3);
      selfDemotionWarnings.forEach((warning) => expect(warning).toBeInTheDocument());
      // Both the header icon and the footer button close the modal: use the footer one.
      const closeButtons = within(screen.getByRole('dialog')).getAllByRole('button', {
        name: 'Đóng',
      });
      fireEvent.click(closeButtons[closeButtons.length - 1]);

      fireEvent.click(roleButtons[1]);
      fireEvent.click(screen.getByText('Nhân viên (Staff)'));
      fireEvent.change(screen.getByLabelText(/Nhập lý do/), {
        target: { value: 'Điều chuyển nhân sự mới' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));

      await waitFor(() =>
        expect(updateRoleSpy).toHaveBeenCalledWith('usr-2', 'staff', 'Điều chuyển nhân sự mới')
      );
      expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Nhân viên'));
    });

    it('opens User Detail modal, toggles status, deletes user, and handles errors', async () => {
      vi.spyOn(UserManagementService, 'getUsers').mockResolvedValue({
        items: [otherUser],
        page: 1,
        pageSize: 6,
        totalCount: 1,
        totalPages: 1,
      });
      vi.spyOn(UserManagementService, 'getUserById').mockResolvedValueOnce(otherUser);
      const toggleSpy = vi
        .spyOn(UserManagementService, 'toggleUserStatus')
        .mockResolvedValueOnce({ ...otherUser, isActive: false });
      const deleteSpy = vi.spyOn(UserManagementService, 'deleteUser').mockResolvedValueOnce(undefined);

      renderWithRouter(<UserManagementPage />);
      await screen.findByText('Nguyễn Thị Khách');

      fireEvent.click(screen.getByTitle('Xem chi tiết hồ sơ người dùng'));
      expect(await screen.findByText('Hồ sơ tài khoản')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Vô hiệu hóa' }));
      fireEvent.change(screen.getByLabelText(/Nhập lý do/), {
        target: { value: 'Vi phạm nội quy bãi' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));

      await waitFor(() =>
        expect(toggleSpy).toHaveBeenCalledWith('usr-2', false, 'Vi phạm nội quy bãi')
      );
      expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Đã vô hiệu hóa'));

      fireEvent.click(screen.getByRole('button', { name: 'Xóa' }));
      fireEvent.change(screen.getByLabelText(/Nhập lý do/), {
        target: { value: 'Xóa theo yêu cầu' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));

      await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('usr-2', 'Xóa theo yêu cầu'));
      expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Đã xóa tài khoản'));
    });
  });
});
