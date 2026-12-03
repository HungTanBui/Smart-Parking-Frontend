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

  describe('unmasking the profile email', () => {
    const makeJwt = (payload: Record<string, unknown> | null) => {
      const json = payload === null ? 'null' : JSON.stringify(payload);
      const utf8 = encodeURIComponent(json).replace(/%([0-9A-F]{2})/g, (_, h) =>
        String.fromCharCode(parseInt(h, 16))
      );
      const b64 = btoa(utf8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      return `hdr.${b64}.sig`;
    };

    it('keeps the masked email when no cleaner source of the address is available', async () => {
      // Arrange
      vi.spyOn(apiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: { email: 'a***@spacein.vn', fullName: 'A', phoneNumber: '', roleName: 'user', avatarUrl: '' },
      } as any);

      // Act
      const result = await userService.getProfile();

      // Assert
      expect(result.data?.email).toBe('a***@spacein.vn');
    });

    it('recovers the full email from the access token when the API masks it', async () => {
      // Arrange
      localStorage.setItem('spacein_access_token', makeJwt({ email: 'full@spacein.vn' }));
      vi.spyOn(apiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: { email: 'f***@spacein.vn', fullName: 'F', phoneNumber: '', roleName: 'user', avatarUrl: '' },
      } as any);

      // Act
      const result = await userService.getProfile();

      // Assert
      expect(result.data?.email).toBe('full@spacein.vn');
    });

    it('reads the email from the XML SOAP claim inside the access token', async () => {
      // Arrange
      localStorage.setItem(
        'spacein_access_token',
        makeJwt({ 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress': 'soap@spacein.vn' })
      );
      vi.spyOn(apiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: { email: 's***@spacein.vn', fullName: 'S', phoneNumber: '', roleName: 'user', avatarUrl: '' },
      } as any);

      // Act
      const result = await userService.getProfile();

      // Assert
      expect(result.data?.email).toBe('soap@spacein.vn');
    });

    it('ignores a token whose payload has no usable email and falls back to the saved user snapshot', async () => {
      // Arrange
      localStorage.setItem('spacein_access_token', makeJwt({ sub: 'usr-1' }));
      localStorage.setItem('spacein_user', JSON.stringify({ email: 'snapshot@spacein.vn' }));
      vi.spyOn(apiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: { email: 'x***@spacein.vn', fullName: 'X', phoneNumber: '', roleName: 'user', avatarUrl: '' },
      } as any);

      // Act
      const result = await userService.getProfile();

      // Assert
      expect(result.data?.email).toBe('snapshot@spacein.vn');
    });

    it('ignores tokens that are not three-part JWTs or cannot be decoded', async () => {
      // Arrange
      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: { email: 'm***@spacein.vn', fullName: 'M', phoneNumber: '', roleName: 'user', avatarUrl: '' },
      } as any);

      // Act
      localStorage.setItem('spacein_access_token', 'not-a-jwt');
      const noDots = await userService.getProfile();

      localStorage.setItem('spacein_access_token', 'a..b');
      const emptyPayload = await userService.getProfile();

      localStorage.setItem('spacein_access_token', 'hdr.@@@@.sig');
      const corruptBase64 = await userService.getProfile();

      // Assert
      expect(noDots.data?.email).toBe('m***@spacein.vn');
      expect(emptyPayload.data?.email).toBe('m***@spacein.vn');
      expect(corruptBase64.data?.email).toBe('m***@spacein.vn');
      expect(getSpy).toHaveBeenCalledTimes(3);
    });

    it('ignores a corrupted saved user snapshot when the token has no email', async () => {
      // Arrange
      localStorage.setItem('spacein_access_token', makeJwt({ sub: 'usr-1' }));
      localStorage.setItem('spacein_user', '{not json');
      vi.spyOn(apiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: { email: 'c***@spacein.vn', fullName: 'C', phoneNumber: '', roleName: 'user', avatarUrl: '' },
      } as any);

      // Act
      const result = await userService.getProfile();

      // Assert
      expect(result.data?.email).toBe('c***@spacein.vn');
    });

    it('ignores a saved snapshot email that is still masked', async () => {
      // Arrange
      localStorage.setItem('spacein_user', JSON.stringify({ email: 'still***@spacein.vn' }));
      vi.spyOn(apiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: { email: 'y***@spacein.vn', fullName: 'Y', phoneNumber: '', roleName: 'user', avatarUrl: '' },
      } as any);

      // Act
      const result = await userService.getProfile();

      // Assert
      expect(result.data?.email).toBe('y***@spacein.vn');
    });

    it('returns an empty email when the profile has none', async () => {
      // Arrange
      vi.spyOn(apiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: { fullName: 'No Mail', phoneNumber: '', roleName: 'user', avatarUrl: '' },
      } as any);

      // Act
      const result = await userService.getProfile();

      // Assert
      expect(result.data?.email).toBe('');
    });

    it('passes through the response untouched when it carries no profile data', async () => {
      // Arrange
      vi.spyOn(apiClient, 'get').mockResolvedValue({ success: false, message: 'Not found' } as any);

      // Act
      const result = await userService.getProfile();

      // Assert
      expect(result).toEqual({ success: false, message: 'Not found' });
      expect(result.data).toBeUndefined();
    });
  });

  describe('getManagers', () => {
    it('loads the manager list and falls back to the legacy id field', async () => {
      // Arrange
      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: [
          { userId: 'm-1', email: 'm1@spacein.vn', fullName: 'Một', isActive: true },
          { id: 'm-2', email: 'm2@spacein.vn', fullName: 'Hai', isActive: false },
          { email: 'm3@spacein.vn', fullName: 'Ba', isActive: true },
        ],
      } as any);

      // Act
      const managers = await userService.getManagers();

      // Assert
      expect(getSpy).toHaveBeenCalledWith('/admin/users/managers');
      expect(managers.map((m) => m.userId)).toEqual(['m-1', 'm-2', '']);
    });

    it('returns an empty list when the API sends no data', async () => {
      // Arrange
      vi.spyOn(apiClient, 'get').mockResolvedValue({ success: true, message: 'OK' } as any);

      // Act
      const managers = await userService.getManagers();

      // Assert
      expect(managers).toEqual([]);
    });
  });

  describe('getStaffUsers', () => {
    it('calls the staff endpoint without a query string when no filters are given', async () => {
      // Arrange
      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ success: true, message: 'OK', data: [] } as any);

      // Act
      await userService.getStaffUsers();

      // Assert
      expect(getSpy).toHaveBeenCalledWith('/user/staff');
    });

    it('sends every staff filter including an explicit false assignment flag', async () => {
      // Arrange
      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ success: true, message: 'OK', data: [] } as any);

      // Act
      await userService.getStaffUsers({
        page: 2,
        pageSize: 5,
        search: 'admin',
        parkingLotId: 'lot-1',
        isAssigned: false,
      });

      // Assert
      expect(getSpy).toHaveBeenCalledWith(
        '/user/staff?page=2&pageSize=5&search=admin&parkingLotId=lot-1&isAssigned=false'
      );
    });

    it('omits blank filters and zero paging values from the query string', async () => {
      // Arrange
      const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({ success: true, message: 'OK', data: [] } as any);

      // Act
      await userService.getStaffUsers({ page: 0, pageSize: 0, search: '', parkingLotId: '', isAssigned: true });

      // Assert
      expect(getSpy).toHaveBeenCalledWith('/user/staff?isAssigned=true');
    });
  });

  it('updateStaffUser should patch the staff record for the given user id', async () => {
    // Arrange
    const patchSpy = vi.spyOn(apiClient, 'patch').mockResolvedValue({ success: true, message: 'OK' } as any);

    // Act
    await userService.updateStaffUser('u-9', { fullName: 'New Name', phoneNumber: '0909' });

    // Assert
    expect(patchSpy).toHaveBeenCalledWith('/user/staff/u-9', { fullName: 'New Name', phoneNumber: '0909' });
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
