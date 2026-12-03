import { apiClient } from './apiClient';
import {
  ManagedUser,
  ManagedUserRole,
  CreateUserDto,
  UserManagementStats,
  UserListQuery,
  PagedUsersResult,
  DEFAULT_USER_PAGE_SIZE,
} from '@/domain/entities/user-management.entity';
import { useUserStore } from '@/stores/useUserStore';

const normalizeManagedRole = (role?: string): ManagedUserRole => {
  const lower = (role || 'user').toLowerCase();
  if (lower === 'admin' || lower === 'manager' || lower === 'staff' || lower === 'user') {
    return lower;
  }
  return 'user';
};

const normalizeManagedUser = (u: ManagedUser): ManagedUser => ({
  ...u,
  role: normalizeManagedRole(u.role),
});

export class UserManagementService {
  /**
   * Kiểm tra xem một ManagedUser có phải là tài khoản đang được Admin đăng nhập sử dụng hay không
   */
  static isCurrentLoggedInUser(user: ManagedUser): boolean {
    const storeState = useUserStore.getState();
    const currentId = storeState.userId;
    const currentEmail = storeState.email;
    const currentName = storeState.userName;

    if (currentId && user.id.toLowerCase() === String(currentId).toLowerCase()) {
      return true;
    }
    if (currentEmail && user.email.trim().toLowerCase() === String(currentEmail).trim().toLowerCase()) {
      return true;
    }
    if (currentName && user.fullName.trim().toLowerCase() === String(currentName).trim().toLowerCase()) {
      return true;
    }
    return false;
  }

  /**
   * 3.1. GET /api/admin/users
   * Lấy danh sách tài khoản theo phân trang (mặc định pageSize = 7) kèm tìm kiếm và lọc
   */
  static async getUsers(params?: UserListQuery): Promise<PagedUsersResult> {
    const requestedPage = Math.max(1, params?.page ?? 1);
    const pageSize = Math.max(1, params?.pageSize ?? DEFAULT_USER_PAGE_SIZE);

    const query = new URLSearchParams();
    query.set('page', String(requestedPage));
    query.set('pageSize', String(pageSize));
    if (params?.search && params.search.trim()) {
      query.set('search', params.search.trim());
    }
    query.set('role', params?.role || 'all');
    query.set('status', params?.status || 'all');

    const res = await apiClient.get<PagedUsersResult>(`/admin/users?${query.toString()}`);
    if (!res.data) {
      throw new Error(res.message || 'Không thể tải danh sách tài khoản');
    }

    return {
      items: res.data.items.map(normalizeManagedUser),
      page: res.data.page,
      pageSize: res.data.pageSize,
      totalCount: res.data.totalCount,
      totalPages: res.data.totalPages,
    };
  }

  /**
   * 3.2. GET /api/admin/users/stats
   * Lấy số liệu thống kê tổng quan cho các thẻ KPI
   */
  static async getStats(): Promise<UserManagementStats> {
    const res = await apiClient.get<UserManagementStats>('/admin/users/stats');
    if (!res.data) {
      throw new Error(res.message || 'Không thể tải thống kê tài khoản');
    }
    return res.data;
  }

  /**
   * 3.3. GET /api/admin/users/{userId}
   * Xem chi tiết thông tin 1 tài khoản
   */
  static async getUserById(userId: string): Promise<ManagedUser> {
    const res = await apiClient.get<ManagedUser>(`/admin/users/${encodeURIComponent(userId)}`);
    if (!res.data) {
      throw new Error(res.message || 'Không tìm thấy thông tin tài khoản');
    }
    return normalizeManagedUser(res.data);
  }

  /**
   * 3.4. POST /api/admin/users
   * Tạo mới tài khoản với vai trò chỉ định
   */
  static async createUser(dto: CreateUserDto): Promise<ManagedUser> {
    const payload: Record<string, unknown> = {
      fullName: dto.fullName.trim(),
      email: dto.email.trim(),
      phoneNumber: dto.phoneNumber?.trim() || null,
      role: dto.role,
      isActive: dto.isActive !== undefined ? dto.isActive : true,
      password: dto.password.trim(),
    };

    const res = await apiClient.post<ManagedUser>('/admin/users', payload);
    if (!res.data) {
      throw new Error(res.message || 'Không thể tạo tài khoản mới');
    }
    return normalizeManagedUser(res.data);
  }

  /**
   * 3.5. PATCH /api/admin/users/{userId}/role
   * Cập nhật vai trò người dùng [admin, manager, staff, user]
   */
  static async updateUserRole(userId: string, newRole: ManagedUserRole, reason: string): Promise<ManagedUser> {
    const res = await apiClient.patch<ManagedUser>(
      `/admin/users/${encodeURIComponent(userId)}/role`,
      { role: newRole, reason }
    );
    if (!res.data) {
      throw new Error(res.message || 'Không thể cập nhật vai trò người dùng');
    }
    return normalizeManagedUser(res.data);
  }

  /**
   * 3.6. PATCH /api/admin/users/{userId}/status
   * Kích hoạt hoặc Vô hiệu hóa tài khoản người dùng (isActive: boolean)
   */
  static async toggleUserStatus(userId: string, isActive: boolean, reason: string): Promise<ManagedUser> {
    const currentId = useUserStore.getState().userId;
    if (!isActive && currentId && userId.toLowerCase() === String(currentId).toLowerCase()) {
      throw new Error('Không thể vô hiệu hóa tài khoản bạn đang trực tiếp đăng nhập!');
    }

    const res = await apiClient.patch<ManagedUser>(
      `/admin/users/${encodeURIComponent(userId)}/status`,
      { isActive, reason }
    );
    if (!res.data) {
      throw new Error(res.message || 'Không thể cập nhật trạng thái tài khoản');
    }
    return normalizeManagedUser(res.data);
  }

  /**
   * 3.7. DELETE /api/admin/users/{userId}
   * Xóa tài khoản người dùng
   */
  static async deleteUser(userId: string, reason: string): Promise<void> {
    const currentId = useUserStore.getState().userId;
    if (currentId && userId.toLowerCase() === String(currentId).toLowerCase()) {
      throw new Error('Không thể xóa tài khoản bạn đang trực tiếp đăng nhập!');
    }

    await apiClient.delete<void>(`/admin/users/${encodeURIComponent(userId)}`, { body: JSON.stringify({ reason }) });
  }
}

export default UserManagementService;
