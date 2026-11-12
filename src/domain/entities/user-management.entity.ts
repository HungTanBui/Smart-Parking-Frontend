export type ManagedUserRole = 'admin' | 'manager' | 'staff' | 'user';

export const DEFAULT_USER_PAGE_SIZE = 6;

export interface ManagedUser {
  id: string;
  email: string;
  fullName: string;
  phoneNumber?: string;
  role: ManagedUserRole;
  isActive: boolean;
  avatarUrl?: string | null;
  createdAt: string;
}

export interface UserListQuery {
  search?: string;
  role?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}

export interface PagedUsersResult {
  items: ManagedUser[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface CreateUserDto {
  email: string;
  fullName: string;
  phoneNumber?: string;
  /** Required by the backend: there is no default password any more. */
  password: string;
  role: ManagedUserRole;
  isActive?: boolean;
}

export interface UpdateUserRoleDto {
  userId: string;
  role: ManagedUserRole;
}

export interface ToggleUserStatusDto {
  userId: string;
  isActive: boolean;
}

export interface UserManagementStats {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  adminCount: number;
  managerCount: number;
  staffCount: number;
  customerCount: number;
}

export const MANAGED_ROLES: {
  value: ManagedUserRole;
  label: string;
  description: string;
  badgeClass: string;
}[] = [
  {
    value: 'admin',
    label: 'Quản trị viên (Admin)',
    description: 'Toàn quyền cấu hình hệ thống, quản lý bãi đỗ, phân quyền và quản lý tài khoản.',
    badgeClass: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
  },
  {
    value: 'manager',
    label: 'Quản lý (Manager)',
    description: 'Quản lý thông tin bãi đỗ, xem sơ đồ và duyệt định danh phương tiện eKYC.',
    badgeClass: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  },
  {
    value: 'staff',
    label: 'Nhân viên (Staff)',
    description: 'Tra cứu xe trong bãi, giám sát ô đỗ thực tế và hỗ trợ khách gửi xe.',
    badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  },
  {
    value: 'user',
    label: 'Khách hàng (User)',
    description: 'Tìm kiếm bãi đỗ, xem bản đồ 2D/3D, đặt chỗ trước và quản lý xe cá nhân.',
    badgeClass: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
  },
];
