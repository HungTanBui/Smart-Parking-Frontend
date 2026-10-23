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

export const userService = {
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
};
