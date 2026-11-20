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
  isActive: boolean;
}

const unwrapUnmaskedEmail = (email?: string | null): string => {
  if (typeof email === 'string' && email.trim() && !email.includes('*')) {
    return email.trim();
  }
  if (typeof window !== 'undefined') {
    try {
      const token = localStorage.getItem('spacein_access_token');
      if (token) {
        const parts = token.split('.');
        if (parts.length === 3 && parts[1]) {
          const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
          const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
          const jsonText = decodeURIComponent(
            Array.from(atob(padded), (ch) => `%${ch.charCodeAt(0).toString(16).padStart(2, '0')}`).join('')
          );
          const payload = JSON.parse(jsonText) as Record<string, unknown>;
          const claimEmail =
            payload.email ??
            payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'];
          if (typeof claimEmail === 'string' && claimEmail.trim() && !claimEmail.includes('*')) {
            return claimEmail.trim();
          }
        }
      }
    } catch {
      // Ignore malformed token
    }
    try {
      const rawUser = localStorage.getItem('spacein_user');
      if (rawUser) {
        const parsed = JSON.parse(rawUser) as { email?: unknown };
        if (typeof parsed.email === 'string' && parsed.email.trim() && !parsed.email.includes('*')) {
          return parsed.email.trim();
        }
      }
    } catch {
      // Ignore malformed user snapshot
    }
  }
  return email ?? '';
};

const normalizeProfileResponse = (res: ApiResponse<UserProfileData>): ApiResponse<UserProfileData> => {
  if (!res.data) return res;
  return {
    ...res,
    data: {
      ...res.data,
      email: unwrapUnmaskedEmail(res.data.email),
    },
  };
};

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
    const res = await apiClient.get<UserProfileData>('/user/profile');
    return normalizeProfileResponse(res);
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

    const res = await apiClient.patch<UserProfileData>('/user/profile', formData);
    return normalizeProfileResponse(res);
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
   * Cập nhật thông tin nhân viên bởi Admin/Manager (Họ và tên, SĐT). Email và mật khẩu do nhân viên tự đổi.
   */
  async updateStaffUser(
    userId: string,
    data: { fullName?: string; phoneNumber?: string }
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
  currentAssignment?: StaffCurrentAssignment | null;
}


export interface PagedStaffUsersResult {
  items: StaffUserItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}
