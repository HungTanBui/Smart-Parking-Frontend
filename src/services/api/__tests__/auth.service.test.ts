import { describe, it, expect, vi, beforeEach } from 'vitest';
import { authService } from '../auth.service';
import { apiClient } from '../apiClient';

describe('authService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('register should post to /auth/register with user credentials', async () => {
    // Arrange
    const requestData = {
      email: 'user@example.com',
      fullName: 'Nguyen Van A',
      password: 'Pass123!@#',
      confirmPassword: 'Pass123!@#',
    };
    const mockResponse = {
      success: true,
      message: 'Created',
      data: {
        userId: 'u1',
        email: requestData.email,
        fullName: requestData.fullName,
        role: 'customer',
        isEmailVerified: false,
      },
    };
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockResponse as any);

    // Act
    const result = await authService.register(requestData);

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/auth/register', requestData);
    expect(result).toEqual(mockResponse);
  });

  it('verifyEmail should post to /auth/verify-email with code', async () => {
    // Arrange
    const payload = { email: 'user@example.com', code: '123456' };
    const mockResponse = { success: true, message: 'Verified' };
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockResponse as any);

    // Act
    const result = await authService.verifyEmail(payload);

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/auth/verify-email', payload);
    expect(result).toEqual(mockResponse);
  });

  it('resendCode should post to /auth/resend-code', async () => {
    // Arrange
    const payload = { email: 'user@example.com' };
    const mockResponse = { success: true, message: 'Sent' };
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockResponse as any);

    // Act
    const result = await authService.resendCode(payload);

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/auth/resend-code', payload);
    expect(result.success).toBe(true);
  });

  it('login should post to /auth/login with credentials and return tokens', async () => {
    // Arrange
    const payload = { email: 'user@example.com', password: 'Password123!' };
    const mockResponse = {
      success: true,
      message: 'Success',
      data: {
        accessToken: 'access_123',
        refreshToken: 'refresh_123',
        tokenType: 'Bearer',
        expiresIn: 3600,
        user: { userId: 'u1', email: 'user@example.com', fullName: 'User A', role: 'customer' },
      },
    };
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockResponse as any);

    // Act
    const result = await authService.login(payload);

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/auth/login', payload);
    expect(result.data?.accessToken).toBe('access_123');
  });

  it('googleLogin should post to /auth/google with idToken', async () => {
    // Arrange
    const payload = { idToken: 'google_jwt_sample' };
    const mockResponse = {
      success: true,
      message: 'Google login success',
      data: { accessToken: 'jwt_token', refreshToken: 'ref_token', tokenType: 'Bearer', expiresIn: 3600, user: { userId: 'u2', email: 'g@gmail.com', fullName: 'G User', role: 'customer' } },
    };
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockResponse as any);

    // Act
    const result = await authService.googleLogin(payload);

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/auth/google', payload);
    expect(result.data?.user.email).toBe('g@gmail.com');
  });

  it('vneidLogin should post the PKCE code exchange to /auth/vneid', async () => {
    // Arrange
    const payload = { code: 'c', codeVerifier: 'v', redirectUri: 'http://localhost/auth/vneid/callback', nonce: 'n' };
    const mockResponse = { success: true, message: 'OK', data: { requiresEmail: true, ticket: 't-1', login: null } };
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockResponse as any);

    // Act
    const result = await authService.vneidLogin(payload);

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/auth/vneid', payload);
    expect(result.data?.ticket).toBe('t-1');
  });

  it('forgotPassword should post to /auth/forgot-password', async () => {
    // Arrange
    const payload = { email: 'reset@example.com' };
    const mockResponse = { success: true, message: 'OTP sent' };
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockResponse as any);

    // Act
    const result = await authService.forgotPassword(payload);

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/auth/forgot-password', payload);
    expect(result.success).toBe(true);
  });

  it('verifyResetCode should post to /auth/verify-reset-code', async () => {
    // Arrange
    const payload = { email: 'reset@example.com', code: '654321' };
    const mockResponse = { success: true, message: 'Valid code' };
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockResponse as any);

    // Act
    const result = await authService.verifyResetCode(payload);

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/auth/verify-reset-code', payload);
    expect(result.success).toBe(true);
  });

  it('resetPassword should post to /auth/reset-password', async () => {
    // Arrange
    const payload = {
      email: 'reset@example.com',
      code: '654321',
      newPassword: 'NewPassword123!',
      confirmPassword: 'NewPassword123!',
    };
    const mockResponse = { success: true, message: 'Password reset' };
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(mockResponse as any);

    // Act
    const result = await authService.resetPassword(payload);

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/auth/reset-password', payload);
    expect(result.success).toBe(true);
  });
});
