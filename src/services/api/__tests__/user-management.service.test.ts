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

  describe('current user detection', () => {
    beforeEach(() => {
      useUserStore.setState({ userId: null, email: null, userName: '', role: 'admin', isLoggedIn: true });
    });

    const managedUser = (overrides: Record<string, unknown> = {}) => ({
      id: 'u-1',
      email: 'u1@example.com',
      fullName: 'User One',
      role: 'user',
      isActive: true,
      createdAt: '2026-10-27T00:00:00Z',
      ...overrides,
    });

    it('matches the signed-in account by user id regardless of casing', () => {
      useUserStore.setState({ userId: 'SELF-1' });

      expect(UserManagementService.isCurrentLoggedInUser(managedUser({ id: 'self-1' }) as any)).toBe(true);
    });

    it('matches the signed-in account by email when the ids differ', () => {
      useUserStore.setState({ userId: 'other', email: ' Me@Example.com ' });

      expect(UserManagementService.isCurrentLoggedInUser(managedUser({ email: 'ME@example.com' }) as any)).toBe(true);
    });

    it('matches the signed-in account by display name as a last resort', () => {
      useUserStore.setState({ userId: 'other', email: 'other@example.com', userName: 'User One' });

      expect(UserManagementService.isCurrentLoggedInUser(managedUser() as any)).toBe(true);
    });

    it('reports someone else as not the signed-in account', () => {
      useUserStore.setState({ userId: 'other', email: 'other@example.com', userName: 'Another' });

      expect(UserManagementService.isCurrentLoggedInUser(managedUser() as any)).toBe(false);
    });

    it('never matches when no account is signed in', () => {
      useUserStore.setState({ userId: null, email: null, userName: '' });

      expect(UserManagementService.isCurrentLoggedInUser(managedUser({ id: '', email: '', fullName: '' }) as any)).toBe(false);
    });
  });

  describe('query defaults', () => {
    it('clamps a page below one and a zero page size to one', async () => {
      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { items: [], page: 1, pageSize: 1, totalCount: 0, totalPages: 0 },
      });

      await UserManagementService.getUsers({ page: 0, pageSize: 0 });

      expect(getSpy).toHaveBeenCalledWith('/admin/users?page=1&pageSize=1&role=all&status=all');
    });

    it('ignores a blank search term', async () => {
      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { items: [], page: 1, pageSize: 7, totalCount: 0, totalPages: 0 },
      });

      await UserManagementService.getUsers({ search: '   ' });

      expect(getSpy).toHaveBeenCalledWith(
        `/admin/users?page=1&pageSize=${DEFAULT_USER_PAGE_SIZE}&role=all&status=all`
      );
    });

    it('normalizes unknown and upper-case roles and keeps supported ones', async () => {
      vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          items: [
            { id: 'a', email: 'a@x.vn', fullName: 'A', role: 'WIZARD', isActive: true, createdAt: '' },
            { id: 'b', email: 'b@x.vn', fullName: 'B', role: 'ADMIN', isActive: true, createdAt: '' },
            { id: 'c', email: 'c@x.vn', fullName: 'C', role: undefined, isActive: true, createdAt: '' },
            { id: 'd', email: 'd@x.vn', fullName: 'D', role: 'Staff', isActive: true, createdAt: '' },
          ],
          page: 1,
          pageSize: 7,
          totalCount: 4,
          totalPages: 1,
        },
      });

      const result = await UserManagementService.getUsers();

      expect(result.items.map((u) => u.role)).toEqual(['user', 'admin', 'user', 'staff']);
    });
  });

  describe('missing data responses', () => {
    it('throws the server message when the user list has no data', async () => {
      vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ success: false, message: 'Server bận' });

      await expect(UserManagementService.getUsers()).rejects.toThrow('Server bận');
    });

    it('throws a default message when the user list has no data and no message', async () => {
      vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ success: false, message: '' } as any);

      await expect(UserManagementService.getUsers()).rejects.toThrow(/Không thể tải danh sách tài khoản/);
    });

    it('throws when the statistics have no data', async () => {
      vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ success: false, message: 'Lỗi thống kê' });

      await expect(UserManagementService.getStats()).rejects.toThrow('Lỗi thống kê');
    });

    it('throws when a single user cannot be found', async () => {
      vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ success: false, message: 'Không có' });

      await expect(UserManagementService.getUserById('u-x')).rejects.toThrow('Không có');
    });

    it('throws when created user data is missing', async () => {
      vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ success: false, message: 'Trùng email' });

      await expect(
        UserManagementService.createUser({
          fullName: 'Dup',
          email: 'dup@example.com',
          password: 'Init@1234',
          role: 'user',
        })
      ).rejects.toThrow('Trùng email');
    });

    it('falls back to the built-in wording when a response carries no message', async () => {
      vi.spyOn(apiClient, 'get')
        .mockResolvedValueOnce({ success: false } as any)
        .mockResolvedValueOnce({ success: false } as any);
      vi.spyOn(apiClient, 'post').mockResolvedValueOnce({ success: false } as any);
      vi.spyOn(apiClient, 'patch')
        .mockResolvedValueOnce({ success: false } as any)
        .mockResolvedValueOnce({ success: false } as any);

      await expect(UserManagementService.getStats()).rejects.toThrow(/Không thể tải thống kê tài khoản/);
      await expect(UserManagementService.getUserById('u-x')).rejects.toThrow(/Không tìm thấy thông tin tài khoản/);
      await expect(
        UserManagementService.createUser({ fullName: 'A', email: 'a@x.vn', password: 'Init@1234', role: 'user' })
      ).rejects.toThrow(/Không thể tạo tài khoản mới/);
      await expect(UserManagementService.updateUserRole('u-3', 'staff', 'lý do')).rejects.toThrow(
        /Không thể cập nhật vai trò người dùng/
      );
      await expect(UserManagementService.toggleUserStatus('u-3', true, 'lý do')).rejects.toThrow(
        /Không thể cập nhật trạng thái tài khoản/
      );
    });

    it('throws when the role update returns no data', async () => {
      vi.spyOn(apiClient, 'patch').mockResolvedValueOnce({ success: false, message: 'Bị từ chối' });

      await expect(UserManagementService.updateUserRole('u-3', 'staff', 'lý do')).rejects.toThrow('Bị từ chối');
    });

    it('throws when the status update returns no data', async () => {
      vi.spyOn(apiClient, 'patch').mockResolvedValueOnce({ success: false, message: 'Bị khóa' });

      await expect(UserManagementService.toggleUserStatus('u-3', true, 'lý do')).rejects.toThrow('Bị khóa');
    });
  });

  it('trims supplied fields and keeps a false isActive when creating a user', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: { id: 'u-3', email: 'u3@example.com', fullName: 'User Three', role: 'user', isActive: false, createdAt: '' },
    });

    const created = await UserManagementService.createUser({
      fullName: '  User Three  ',
      email: '  u3@example.com  ',
      phoneNumber: '  0988  ',
      password: '  Init@1234  ',
      role: 'user',
      isActive: false,
    });

    expect(postSpy).toHaveBeenCalledWith('/admin/users', {
      fullName: 'User Three',
      email: 'u3@example.com',
      phoneNumber: '0988',
      role: 'user',
      isActive: false,
      password: 'Init@1234',
    });
    expect(created.isActive).toBe(false);
  });

  it('normalizes the role returned when looking a user up', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: { id: 'u-1', email: 'u1@example.com', fullName: 'User One', role: 'MANAGER', isActive: true, createdAt: '' },
    });

    const user = await UserManagementService.getUserById('u-1');

    expect(user.role).toBe('manager');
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
