import { apiClient, ApiResponse } from './apiClient';

export interface UserProfileData {
  email: string | "";
  fullName: string | "";
  phoneNumber: string | "";
  roleName: string | "";
  avatarUrl: string | "";
  passwordLastChanged?: string | "";
  isVneidVerified?: boolean;
}

export interface LinkVneidRequest {
  code: string;
  codeVerifier: string;
  redirectUri: string;
  nonce: string;
}

export interface UpdateProfileRequest {
  fullName?: string;
  phoneNumber?: string;
  avatarData?: Blob | null;
  removeAvatar?: boolean;
}

export interface ChangePasswordRequest {
  oldPassword: string;
  newPassword: string;
  oldpassword?: string;
  newpassword?: string;
}

/** Tài khoản quản lý bãi (role Manager) — Admin chọn khi giao bãi. */
export interface ManagerAccount {
  userId: string;
  email: string;
  fullName: string;
  phoneNumber?: string | null;
  isActive: boolean;
}

export const userService = {
  /**
   * Admin: danh sách tài khoản Manager (GET /api/admin/users/managers)
   */
  async getManagers(): Promise<ManagerAccount[]> {
    const res = await apiClient.get<(ManagerAccount & { id?: string })[]>('/admin/users/managers');
    return (res.data ?? []).map((item) => ({
      ...item,
      userId: item.userId || item.id || '',
    }));
  },

  /**
   * Lấy thông tin hồ sơ người dùng hiện tại
   */
  async getProfile(): Promise<ApiResponse<UserProfileData>> {
    return apiClient.get<UserProfileData>('/user/profile');
  },

  /**
   * Cập nhật thông tin hồ sơ người dùng (gửi FormData kèm avatarData dạng Blob và cờ removeAvatar)
   */
  async updateProfile(data: UpdateProfileRequest): Promise<ApiResponse<UserProfileData>> {
    const formData = new FormData();
    if (data.fullName !== undefined) {
      formData.append('fullName', data.fullName);
    }
    if (data.phoneNumber !== undefined) {
      formData.append('phoneNumber', data.phoneNumber);
    }
    if (data.removeAvatar !== undefined) {
      formData.append('removeAvatar', String(data.removeAvatar));
    }
    if (data.avatarData) {
      const fileName = data.avatarData instanceof File ? data.avatarData.name : 'avatar.jpg';
      formData.append('avatarData', data.avatarData, fileName);
    }

    return apiClient.patch<UserProfileData>('/user/profile', formData);
  },

  /**
   * Liên kết VNeID với tài khoản đang đăng nhập (code từ trang callback VNeID)
   */
  async linkVneid(data: LinkVneidRequest): Promise<ApiResponse<void>> {
    return apiClient.post<void>('/user/profile/vneid', data);
  },

  /**
   * Đổi mật khẩu người dùng
   */
  async changePassword(data: ChangePasswordRequest): Promise<ApiResponse<any>> {
    const oldPassword = data.oldPassword ?? data.oldpassword ?? '';
    const newPassword = data.newPassword ?? data.newpassword ?? '';

    return apiClient.post<any>('/user/profile/change-password', {
      oldPassword,
      oldpassword: oldPassword,
      newPassword,
      newpassword: newPassword,
    });
  },

  /**
   * Lấy danh sách nhân viên có vai trò Staff (Dành cho Admin/Manager)
   */
  async getStaffUsers(params?: { page?: number; pageSize?: number; search?: string; parkingLotId?: string; isAssigned?: boolean }): Promise<ApiResponse<StaffUserItem[] | PagedStaffUsersResult>> {
    const query = new URLSearchParams();
    if (params?.page) query.append('page', params.page.toString());
    if (params?.pageSize) query.append('pageSize', params.pageSize.toString());
    if (params?.search) query.append('search', params.search);
    if (params?.parkingLotId) query.append('parkingLotId', params.parkingLotId);
    if (params?.isAssigned !== undefined) query.append('isAssigned', params.isAssigned.toString());
    const qs = query.toString();
    return apiClient.get(`/user/staff${qs ? `?${qs}` : ''}`);
  },

  /**
   * Cập nhật thông tin nhân viên bởi Admin/Manager (Họ và tên, SĐT, Email, Mật khẩu)
   */
  async updateStaffUser(
    userId: string,
    data: { fullName?: string; phoneNumber?: string; email?: string; password?: string }
  ): Promise<ApiResponse<any>> {
    return apiClient.patch<any>(`/user/staff/${userId}`, data);
  },
};

export interface StaffCurrentAssignment {
  assignmentId: string;
  parkingLotId: string;
  lotName: string;
  lotCode: string;
  assignedFrom: string;
}

export interface StaffUserItem {
  userId: string;
  email: string;
  fullName: string;
  phoneNumber?: string;
  avatarUrl?: string;
  status: boolean;
  roleName: string;
  createdAt: string;
  password?: string;
  currentAssignment?: StaffCurrentAssignment | null;
}


export interface PagedStaffUsersResult {
  items: StaffUserItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}
