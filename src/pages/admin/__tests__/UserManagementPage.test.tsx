import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import UserManagementPage from '../UserManagementPage';
import { UserManagementService } from '@/services/api/user-management.service';
import { DEFAULT_USER_PAGE_SIZE } from '@/domain/entities/user-management.entity';
import { useUserStore } from '@/stores/useUserStore';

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
});
