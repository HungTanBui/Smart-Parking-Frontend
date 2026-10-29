import { describe, it, expect, vi, beforeEach } from 'vitest';
import { userService } from '../user.service';
import { apiClient } from '../apiClient';

describe('userService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('getProfile should call apiClient.get for /user/profile', async () => {
    // Arrange
    const mockProfile = {
      success: true,
      message: 'OK',
      data: {
        email: 'test@spacein.vn',
        fullName: 'Tran Van B',
        phoneNumber: '0988776655',
        roleName: 'customer',
        avatarUrl: 'https://cdn.spacein.vn/avatar.png',
        passwordLastChanged: '2026-09-20T14:10:00Z',
      },
    };
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(mockProfile as any);

    // Act
    const result = await userService.getProfile();

    // Assert
    expect(getSpy).toHaveBeenCalledWith('/user/profile');
    expect(result.data?.email).toBe('test@spacein.vn');
    expect(result.data?.passwordLastChanged).toBe('2026-09-20T14:10:00Z');
  });

  it('linkVneid should post the VNeID code to /user/profile/vneid', async () => {
    // Arrange
    const payload = { code: 'c', codeVerifier: 'v', redirectUri: 'http://localhost/auth/vneid/callback', nonce: 'n' };
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({ success: true, message: 'OK' } as any);

    // Act
    await userService.linkVneid(payload);

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/user/profile/vneid', payload);
  });

  it('updateProfile should construct FormData with fields and File avatar', async () => {
    // Arrange
    const file = new File(['content'], 'my-photo.png', { type: 'image/png' });
    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue({ success: true, message: 'Updated' } as any);

    // Act
    await userService.updateProfile({
      fullName: 'New Name',
      phoneNumber: '0901234567',
      removeAvatar: false,
      avatarData: file,
    });

    // Assert
    expect(patchSpy).toHaveBeenCalledTimes(1);
    const [endpoint, formData] = patchSpy.mock.calls[0];
    expect(endpoint).toBe('/user/profile');
    expect(formData).toBeInstanceOf(FormData);
    expect((formData as FormData).get('fullName')).toBe('New Name');
    expect((formData as FormData).get('phoneNumber')).toBe('0901234567');
    expect((formData as FormData).get('removeAvatar')).toBe('false');
    const avatarData = (formData as FormData).get('avatarData') as File;
    expect(avatarData.name).toBe('my-photo.png');
  });

  it('updateProfile should support Blob avatar and default to avatar.jpg filename', async () => {
    // Arrange
    const blob = new Blob(['sample-bytes'], { type: 'image/jpeg' });
    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue({ success: true, message: 'Updated' } as any);

    // Act
    await userService.updateProfile({
      avatarData: blob,
      removeAvatar: true,
    });

    // Assert
    const [, formData] = patchSpy.mock.calls[0];
    expect((formData as FormData).get('removeAvatar')).toBe('true');
    const avatarEntry = (formData as FormData).get('avatarData') as File;
    expect(avatarEntry.name).toBe('avatar.jpg');
  });

  it('changePassword should send passwords in request payload', async () => {
    // Arrange
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({ success: true, message: 'Changed' } as any);

    // Act
    await userService.changePassword({
      oldPassword: 'OldSecret123!',
      newPassword: 'NewSecret456!',
    });

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/user/profile/change-password', {
      oldPassword: 'OldSecret123!',
      oldpassword: 'OldSecret123!',
      newPassword: 'NewSecret456!',
      newpassword: 'NewSecret456!',
    });
  });

  it('updateProfile should handle empty options without adding formData fields', async () => {
    // Arrange
    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue({ success: true, message: 'Updated' } as any);

    // Act
    await userService.updateProfile({});

    // Assert
    const [, formData] = patchSpy.mock.calls[0];
    expect((formData as FormData).get('fullName')).toBeNull();
    expect((formData as FormData).get('phoneNumber')).toBeNull();
    expect((formData as FormData).get('removeAvatar')).toBeNull();
    expect((formData as FormData).get('avatarData')).toBeNull();
  });

  it('changePassword should fallback to oldpassword/newpassword or empty strings', async () => {
    // Arrange
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({ success: true, message: 'Changed' } as any);

    // Act
    await userService.changePassword({ oldpassword: 'alt_old', newpassword: 'alt_new' } as any);
    await userService.changePassword({} as any);

    // Assert
    expect(postSpy).toHaveBeenNthCalledWith(1, '/user/profile/change-password', {
      oldPassword: 'alt_old',
      oldpassword: 'alt_old',
      newPassword: 'alt_new',
      newpassword: 'alt_new',
    });
    expect(postSpy).toHaveBeenNthCalledWith(2, '/user/profile/change-password', {
      oldPassword: '',
      oldpassword: '',
      newPassword: '',
      newpassword: '',
    });
  });
});
