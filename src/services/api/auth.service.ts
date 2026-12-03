import { apiClient, ApiResponse } from './apiClient';

export interface RegisterRequest {
  email: string;
  fullName: string;
  password: string;
  confirmPassword: string;
}

export interface RegisterResponse {
  userId: string;
  email: string;
  fullName: string;
}

export interface VerifyEmailRequest {
  email: string;
  code: string;
}

export interface ResendCodeRequest {
  email: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface GoogleLoginRequest {
  idToken: string;
}

/**
 * Lần 1: code từ VNeID. Tài khoản mới (VNeID không có email): ticket + email để nhận mã,
 * rồi ticket + email + emailCode để xác minh và đăng nhập.
 */
export interface VneidLoginRequest {
  code?: string;
  codeVerifier?: string;
  redirectUri?: string;
  nonce?: string;
  ticket?: string;
  email?: string;
  emailCode?: string;
}

export interface VneidLoginResponse {
  requiresEmail: boolean;
  ticket: string | null;
  login: LoginResponse | null;
  emailCodeSent?: boolean;
  /** ISO time the pending VNeID sign-up ends; each mailed code restarts it. */
  ticketExpiresAt?: string | null;
}

export interface UserInfo {
  userId: string;
  email: string;
  fullName: string;
  role: string;
  avatarUrl?: string | null;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  user: UserInfo;
}

export const authService = {
  /**
   * Revoke the server-side session [POST /auth/logout]. Needs the access token that is still in storage.
   */
  async logout(): Promise<ApiResponse<void>> {
    return apiClient.post<void>('/auth/logout');
  },

  /**
   * Đăng ký tài khoản người dùng mới
   */
  async register(data: RegisterRequest): Promise<ApiResponse<RegisterResponse>> {
    return apiClient.post<RegisterResponse>('/auth/register', data);
  },

  /**
   * Kích hoạt tài khoản bằng mã OTP 6 số
   */
  async verifyEmail(data: VerifyEmailRequest): Promise<ApiResponse<void>> {
    return apiClient.post<void>('/auth/verify-email', data);
  },

  /**
   * Gửi lại mã OTP xác nhận vào email
   */
  async resendCode(data: ResendCodeRequest): Promise<ApiResponse<void>> {
    return apiClient.post<void>('/auth/resend-code', data);
  },

  /**
   * Đăng nhập lấy JWT Access Token và Refresh Token
   */
  async login(data: LoginRequest): Promise<ApiResponse<LoginResponse>> {
    return apiClient.post<LoginResponse>('/auth/login', data);
  },

  /**
   * Đăng nhập bằng Google: gửi ID token (credential) của Google, nhận JWT của hệ thống
   */
  async googleLogin(data: GoogleLoginRequest): Promise<ApiResponse<LoginResponse>> {
    return apiClient.post<LoginResponse>('/auth/google', data);
  },

  /**
   * Đăng nhập bằng VNeID: gửi code (PKCE) hoặc ticket + email, nhận JWT của hệ thống
   */
  async vneidLogin(data: VneidLoginRequest): Promise<ApiResponse<VneidLoginResponse>> {
    return apiClient.post<VneidLoginResponse>('/auth/vneid', data);
  },

  /**
   * Yêu cầu gửi mã OTP đặt lại mật khẩu về email
   */
  async forgotPassword(data: { email: string }): Promise<ApiResponse<void>> {
    return apiClient.post<void>('/auth/forgot-password', data);
  },

  /**
   * Kiểm tra mã OTP đặt lại mật khẩu có hợp lệ không
   */
  async verifyResetCode(data: { email: string; code: string }): Promise<ApiResponse<void>> {
    return apiClient.post<void>('/auth/verify-reset-code', data);
  },

  /**
   * Đặt lại mật khẩu mới bằng mã OTP
   */
  async resetPassword(data: {
    email: string;
    code: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<ApiResponse<void>> {
    return apiClient.post<void>('/auth/reset-password', data);
  },
};
