import { describe, it, expect, beforeEach, vi } from 'vitest';
import { UserManagementService } from '../user-management.service';
import { apiClient } from '../apiClient';
import { DEFAULT_USER_PAGE_SIZE } from '@/domain/entities/user-management.entity';
import { useUserStore } from '@/stores/useUserStore';

describe('UserManagementService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('calls GET /admin/users with default page=1 and pageSize=6', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: {
        items: [],
        page: 1,
        pageSize: DEFAULT_USER_PAGE_SIZE,
        totalCount: 0,
        totalPages: 0,
      },
    });

    const result = await UserManagementService.getUsers();

    expect(getSpy).toHaveBeenCalledWith(`/admin/users?page=1&pageSize=${DEFAULT_USER_PAGE_SIZE}&role=all&status=all`);
    expect(result.pageSize).toBe(DEFAULT_USER_PAGE_SIZE);
    expect(result.items).toEqual([]);
  });

  it('passes search, role, status, and page parameters to GET /admin/users', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: {
        items: [],
        page: 2,
        pageSize: 7,
        totalCount: 0,
        totalPages: 0,
      },
    });

    await UserManagementService.getUsers({
      page: 2,
      pageSize: 7,
      search: 'admin',
      role: 'admin',
      status: 'active',
    });

    expect(getSpy).toHaveBeenCalledWith(
      '/admin/users?page=2&pageSize=7&search=admin&role=admin&status=active'
    );
  });

  it('calls GET /admin/users/stats', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: {
        totalUsers: 0,
        activeUsers: 0,
        inactiveUsers: 0,
        adminCount: 0,
        managerCount: 0,
        staffCount: 0,
        customerCount: 0,
      },
    });

    const stats = await UserManagementService.getStats();

    expect(getSpy).toHaveBeenCalledWith('/admin/users/stats');
    expect(stats.totalUsers).toBe(0);
  });

  it('calls GET /admin/users/:userId', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: {
        id: 'u-1',
        email: 'u1@example.com',
        fullName: 'User One',
        role: 'user',
        isActive: true,
        createdAt: '2026-10-27T00:00:00Z',
      },
    });

    const user = await UserManagementService.getUserById('u-1');

    expect(getSpy).toHaveBeenCalledWith('/admin/users/u-1');
    expect(user.id).toBe('u-1');
  });

  it('calls POST /admin/users to create a user', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: {
        id: 'u-2',
        email: 'u2@example.com',
        fullName: 'User Two',
        role: 'staff',
        isActive: true,
        createdAt: '2026-10-27T00:00:00Z',
      },
    });

    await UserManagementService.createUser({
      fullName: 'User Two',
      email: 'u2@example.com',
      password: 'Init@1234',
      role: 'staff',
      isActive: true,
    });

    expect(postSpy).toHaveBeenCalledWith('/admin/users', {
      fullName: 'User Two',
      email: 'u2@example.com',
      phoneNumber: null,
      role: 'staff',
      isActive: true,
      password: 'Init@1234',
    });
  });

  it('calls PATCH /admin/users/:userId/role and /status', async () => {
    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        id: 'u-2',
        email: 'u2@example.com',
        fullName: 'User Two',
        role: 'manager',
        isActive: false,
        createdAt: '2026-10-27T00:00:00Z',
      },
    });

    await UserManagementService.updateUserRole('u-2', 'manager', 'l? do th?');
    expect(patchSpy).toHaveBeenNthCalledWith(1, '/admin/users/u-2/role', { role: 'manager', reason: 'l? do th?' });

    await UserManagementService.toggleUserStatus('u-2', false, 'l? do th?');
    expect(patchSpy).toHaveBeenNthCalledWith(2, '/admin/users/u-2/status', { isActive: false, reason: 'l? do th?' });
  });

  it('prevents deactivating or deleting the currently logged-in admin account', async () => {
    useUserStore.setState({ userId: 'self-id', role: 'admin', isLoggedIn: true });
    const patchSpy = vi.spyOn(apiClient, 'patch');
    const deleteSpy = vi.spyOn(apiClient, 'delete');

    await expect(UserManagementService.toggleUserStatus('self-id', false, 'l? do th?')).rejects.toThrow(
      /Không thể vô hiệu hóa tài khoản/i
    );
    await expect(UserManagementService.deleteUser('self-id', 'l? do th?')).rejects.toThrow(
      /Không thể xóa tài khoản/i
    );

    expect(patchSpy).not.toHaveBeenCalled();
    expect(deleteSpy).not.toHaveBeenCalled();
  });

  it('calls DELETE /admin/users/:userId', async () => {
    const deleteSpy = vi.spyOn(apiClient, 'delete').mockResolvedValueOnce({
      success: true,
      message: 'OK',
    });

    await UserManagementService.deleteUser('u-2', 'l? do th?');

    expect(deleteSpy).toHaveBeenCalledWith('/admin/users/u-2', { body: JSON.stringify({ reason: 'l? do th?' }) });
  });
});
