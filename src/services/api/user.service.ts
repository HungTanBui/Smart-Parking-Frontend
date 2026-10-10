import { apiClient, ApiResponse } from './apiClient';

export interface UserProfileData {
  email: string | "";
  fullName: string | "";
  phoneNumber: string | "";
  roleName: string | "";
  avatarUrl: string | "";
}

export interface UpdateProfileRequest {
  fullName?: string;
  phoneNumber?: string;
  avatarUrl?: string;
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
   * Cập nhật thông tin hồ sơ người dùng
   */
  async updateProfile(data: UpdateProfileRequest): Promise<ApiResponse<UserProfileData>> {
    return apiClient.patch<UserProfileData>('/user/profile', data);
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
