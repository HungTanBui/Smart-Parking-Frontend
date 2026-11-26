import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  useUserStore,
  normalizeRole,
  ROLE_LABELS,
  extractEmailFromJwt,
  extractSessionIdFromJwt,
  resolveUnmaskedEmail,
  extractRoleFromJwt,
  resolveAuthenticatedRole,
  isUserRole,
  isGuestRole,
  homePathForRole,
  sessionHandlers,
} from '../useUserStore';
import { userService } from '@/services/api/user.service';
import { authService } from '@/services/api/auth.service';
import { staffAssignmentService } from '@/services/api/staff-assignment.service';
import { useWalletStore } from '../useWalletStore';
import { useNotificationStore } from '../useNotificationStore';
import { useParkingLotStore } from '../useParkingLotStore';

describe('useUserStore and role helpers', () => {
  beforeEach(() => {
    localStorage.clear();
    useUserStore.getState().logout();
    vi.restoreAllMocks();
  });

  describe('normalizeRole and ROLE_LABELS', () => {
    it('normalizeRole should normalize role strings correctly', () => {
      // Arrange & Act & Assert
      expect(normalizeRole('ADMIN')).toBe('admin');
      expect(normalizeRole('Manager')).toBe('manager');
      expect(normalizeRole('staff')).toBe('staff');
      expect(normalizeRole('user')).toBe('user');
      expect(normalizeRole('guest')).toBe('guest');
      expect(normalizeRole('customer')).toBe('guest');
      expect(normalizeRole('unknown')).toBe('guest');
      expect(normalizeRole(undefined)).toBe('guest');
    });

    it('ROLE_LABELS should map roles to Vietnamese titles', () => {
      // Arrange & Act & Assert
      expect(ROLE_LABELS.guest).toBe('Khách vãng lai');
      expect(ROLE_LABELS.user).toBe('Khách hàng');
      expect(ROLE_LABELS.manager).toBe('Quản lý');
      expect(ROLE_LABELS.staff).toBe('Nhân viên');
      expect(ROLE_LABELS.admin).toBe('Admin');
    });

    it('normalizeRole should trim and support administrator', () => {
      expect(normalizeRole('  admin  ')).toBe('admin');
      expect(normalizeRole('Administrator')).toBe('admin');
      expect(normalizeRole('  Staff  ')).toBe('staff');
    });
  });

  describe('login & logout actions', () => {
    it('login should save credentials to localStorage and update store', () => {
      // Arrange
      const loginPayload = {
        userId: 'U-99',
        name: 'Nguyen Van A',
        email: 'vana@spacein.vn',
        role: 'manager',
        accessToken: 'access_jwt',
        refreshToken: 'refresh_jwt',
        avatarUrl: 'https://cdn/avatar.jpg',
        phoneNumber: '0988123456',
      };

      // Act
      useUserStore.getState().login(loginPayload);

      // Assert
      const state = useUserStore.getState();
      expect(state.isLoggedIn).toBe(true);
      expect(state.userId).toBe('U-99');
      expect(state.userName).toBe('Nguyen Van A');
      expect(state.role).toBe('manager');
      expect(state.phoneNumber).toBe('0988123456');
      expect(state.accessToken).toBe('access_jwt');
      expect(localStorage.getItem('spacein_is_logged_in')).toBe('true');
      expect(localStorage.getItem('spacein_access_token')).toBe('access_jwt');
      expect(localStorage.getItem('spacein_refresh_token')).toBe('refresh_jwt');
    });

    it('login without any identity should fall back to the customer title', () => {
      // Act
      useUserStore.getState().login({});

      // Assert
      expect(useUserStore.getState()).toMatchObject({
        userName: 'Khách hàng',
        userId: 'USR-001',
        email: null,
        fullName: null,
        role: 'user',
        isLoggedIn: true,
      });
    });

    it('login without name should derive display name from email', () => {
      // Arrange
      const loginPayload = {
        email: 'testuser@spacein.vn',
      };

      // Act
      useUserStore.getState().login(loginPayload);

      // Assert
      expect(useUserStore.getState().userName).toBe('testuser');
      expect(useUserStore.getState().userId).toBe('USR-001');
    });

    it('login should accept roleName as fallback when role is not provided', () => {
      // Arrange
      const loginPayload = {
        userId: 'U-ADMIN',
        email: 'admin@spacein.vn',
        roleName: 'Admin',
      } as any;

      // Act
      useUserStore.getState().login(loginPayload);

      // Assert
      expect(useUserStore.getState().role).toBe('admin');
    });

    it('logout revokes the server session, then wipes wallet data, notifications and tokens', async () => {
      const logoutSpy = vi.spyOn(authService, 'logout').mockResolvedValue({ success: true, message: 'ok' } as any);
      useUserStore.getState().login({ userId: 'U-1', email: 'test@spacein.vn', accessToken: 't1' });
      localStorage.setItem('spacein_wallet_storage_v4', '{"wallet":{}}');
      localStorage.setItem('spacein_wallet_idempotency_v4', '{}');
      useNotificationStore.getState().setUnreadCount(5);

      useUserStore.getState().logout();

      expect(logoutSpy).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem('spacein_wallet_storage_v4')).toBeNull();
      expect(localStorage.getItem('spacein_wallet_idempotency_v4')).toBeNull();
      expect(useWalletStore.getState().wallet).toBeNull();
      expect(useNotificationStore.getState().unreadCount).toBe(0);
      expect(localStorage.getItem('spacein_access_token')).toBeNull();
    });

    it('logout still signs out locally when the server call fails (offline)', async () => {
      vi.spyOn(authService, 'logout').mockRejectedValue(new Error('offline'));
      useUserStore.getState().login({ userId: 'U-1', email: 'test@spacein.vn', accessToken: 't1' });

      useUserStore.getState().logout();
      await Promise.resolve();

      expect(useUserStore.getState().isLoggedIn).toBe(false);
      expect(localStorage.getItem('spacein_access_token')).toBeNull();
    });

    it('logout({ remote: false }) does not call the server (session already ended)', () => {
      const logoutSpy = vi.spyOn(authService, 'logout').mockResolvedValue({ success: true, message: 'ok' } as any);
      useUserStore.getState().login({ userId: 'U-1', email: 'test@spacein.vn', accessToken: 't1' });

      useUserStore.getState().logout({ remote: false });

      expect(logoutSpy).not.toHaveBeenCalled();
    });

    it('logout should clear localStorage and reset state', () => {
      // Arrange
      useUserStore.getState().login({ userId: 'U-1', email: 'test@spacein.vn', accessToken: 't1' });
      expect(useUserStore.getState().isLoggedIn).toBe(true);

      // Act
      useUserStore.getState().logout();

      // Assert
      const state = useUserStore.getState();
      expect(state.isLoggedIn).toBe(false);
      expect(state.userId).toBeNull();
      expect(state.accessToken).toBeNull();
      expect(localStorage.getItem('spacein_is_logged_in')).toBeNull();
      expect(localStorage.getItem('spacein_access_token')).toBeNull();
    });
  });

  describe('store property setters', () => {
    it('setters should update individual properties and sync localStorage user object', () => {
      // Arrange
      localStorage.setItem('spacein_user', JSON.stringify({ name: 'Old' }));

      // Act
      useUserStore.getState().setUserId('USR-CUSTOM');
      useUserStore.getState().setRole('admin');
      useUserStore.getState().setUserName('New Name');
      useUserStore.getState().setAvatarUrl('https://cdn/new.jpg');
      useUserStore.getState().setIsLoggedIn(true);

      // Assert
      const state = useUserStore.getState();
      expect(state.userId).toBe('USR-CUSTOM');
      expect(state.role).toBe('admin');
      expect(state.userName).toBe('New Name');
      expect(state.avatarUrl).toBe('https://cdn/new.jpg');
      expect(state.isLoggedIn).toBe(true);

      const savedUser = JSON.parse(localStorage.getItem('spacein_user') || '{}');
      expect(savedUser.name).toBe('New Name');
      expect(savedUser.avatarUrl).toBe('https://cdn/new.jpg');
    });
  });

  describe('fetchProfile', () => {
    it('should do nothing if no access token exists in localStorage', async () => {
      // Arrange
      const getProfileSpy = vi.spyOn(userService, 'getProfile');

      // Act
      await useUserStore.getState().fetchProfile();

      // Assert
      expect(getProfileSpy).not.toHaveBeenCalled();
    });

    it('should fetch and update profile in state and localStorage when token exists', async () => {
      // Arrange
      localStorage.setItem('spacein_access_token', 'token_valid');
      localStorage.setItem('spacein_user', JSON.stringify({ name: 'Old Name' }));
      vi.spyOn(userService, 'getProfile').mockResolvedValue({
        success: true,
        message: 'OK',
        data: {
          fullName: 'Nguyen Thi Mai',
          avatarUrl: 'https://cdn/mai.png',
          roleName: 'Staff',
          email: 'mai@spacein.vn',
          phoneNumber: '0901234567',
        },
      });

      // Act
      await useUserStore.getState().fetchProfile();

      // Assert
      const state = useUserStore.getState();
      expect(state.userName).toBe('Nguyen Thi Mai');
      expect(state.avatarUrl).toBe('https://cdn/mai.png');
      expect(state.phoneNumber).toBe('0901234567');
      expect(state.role).toBe('staff');

      const savedUser = JSON.parse(localStorage.getItem('spacein_user') || '{}');
      expect(savedUser.name).toBe('Nguyen Thi Mai');
      expect(savedUser.phoneNumber).toBe('0901234567');
      expect(savedUser.role).toBe('staff');
    });

    it('should leave the profile untouched when the API returns no profile data', async () => {
      // Arrange
      localStorage.setItem('spacein_access_token', 'token_valid');
      localStorage.setItem('spacein_user', JSON.stringify({ name: 'Giữ nguyên', role: 'staff' }));
      vi.spyOn(userService, 'getProfile').mockResolvedValue({ success: false, message: 'Lỗi' } as any);
      const before = useUserStore.getState();

      // Act
      await useUserStore.getState().fetchProfile();

      // Assert
      expect(useUserStore.getState()).toEqual(before);
    });

    it('should catch error without throwing if profile fetch fails', async () => {
      // Arrange
      localStorage.setItem('spacein_access_token', 'token_expired');
      vi.spyOn(userService, 'getProfile').mockRejectedValue(new Error('Unauthorized'));

      // Act & Assert
      await expect(useUserStore.getState().fetchProfile()).resolves.not.toThrow();
    });

    it('should handle profile with empty fields gracefully', async () => {
      // Arrange
      localStorage.setItem('spacein_access_token', 'valid_token');
      localStorage.removeItem('spacein_user');
      vi.spyOn(userService, 'getProfile').mockResolvedValue({
        success: true,
        message: 'OK',
        data: {
          fullName: '',
          avatarUrl: '',
          roleName: '',
          email: '',
          phoneNumber: '',
        },
      });

      // Act
      await useUserStore.getState().fetchProfile();

      // Assert
      expect(useUserStore.getState().avatarUrl).toBeNull();
    });
  });

  describe('additional edge cases', () => {
    it('setters should handle null spacein_user in localStorage without throwing', () => {
      // Arrange
      localStorage.removeItem('spacein_user');

      // Act
      useUserStore.getState().setUserName('Standalone User');
      useUserStore.getState().setAvatarUrl('https://cdn/standalone.png');

      // Assert
      expect(useUserStore.getState().userName).toBe('Standalone User');
      expect(useUserStore.getState().avatarUrl).toBe('https://cdn/standalone.png');
    });

    it('login without tokens should not set token keys in localStorage', () => {
      // Arrange & Act
      useUserStore.getState().login({
        userId: 'USR-NO-TOKEN',
        name: 'No Token User',
      });

      // Assert
      expect(localStorage.getItem('spacein_access_token')).toBeNull();
      expect(localStorage.getItem('spacein_refresh_token')).toBeNull();
    });

    it('setAssignedLots should update assignedLots state', () => {
      // Arrange & Act
      useUserStore.getState().setAssignedLots([
        { id: 'lot-1', name: 'Bãi xe A', code: 'LOT-A' },
      ]);

      // Assert
      expect(useUserStore.getState().assignedLots.length).toBe(1);
      expect(useUserStore.getState().assignedLots[0].name).toBe('Bãi xe A');
    });

    it('logout should clear assignedLots to empty array', () => {
      // Arrange
      useUserStore.getState().setAssignedLots([
        { id: 'lot-1', name: 'Bãi xe A', code: 'LOT-A' },
      ]);

      // Act
      useUserStore.getState().logout();

      // Assert
      expect(useUserStore.getState().assignedLots).toEqual([]);
    });
  });

  describe('restoring the saved session on start-up', () => {
    const makeJwtBody = (payload: Record<string, unknown>) => {
      const utf8 = encodeURIComponent(JSON.stringify(payload)).replace(/%([0-9A-F]{2})/g, (_, h) =>
        String.fromCharCode(parseInt(h, 16))
      );
      const b64 = btoa(utf8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      return `hdr.${b64}.sig`;
    };

    const loadFreshStore = async (saved: Record<string, string>) => {
      localStorage.clear();
      Object.entries(saved).forEach(([key, value]) => localStorage.setItem(key, value));
      vi.resetModules();
      return import('../useUserStore');
    };

    it('restores the masked email from the token and rewrites the saved user snapshot', async () => {
      // Arrange
      const token = makeJwtBody({ email: 'real@spacein.vn' });
      const saved = {
        spacein_is_logged_in: 'true',
        spacein_user: JSON.stringify({ email: 'r***@spacein.vn', role: 'user', name: 'Old' }),
        spacein_access_token: token,
      };

      // Act
      const { useUserStore: freshStore } = await loadFreshStore(saved);

      // Assert
      const state = freshStore.getState();
      expect(state.email).toBe('real@spacein.vn');
      expect(JSON.parse(localStorage.getItem('spacein_user') || '{}').email).toBe('real@spacein.vn');
    });

    it('takes the email from the token when the saved user has none', async () => {
      // Arrange
      const saved = {
        spacein_is_logged_in: 'true',
        spacein_user: JSON.stringify({ name: 'No Mail' }),
        spacein_access_token: makeJwtBody({ email: 'token@spacein.vn' }),
      };

      // Act
      const { useUserStore: freshStore } = await loadFreshStore(saved);

      // Assert
      expect(freshStore.getState().email).toBe('token@spacein.vn');
    });

    it('uses the saved full name as the display name when no name field exists', async () => {
      // Arrange
      const saved = {
        spacein_is_logged_in: 'true',
        spacein_user: JSON.stringify({ fullName: 'Trần Văn C', phoneNumber: 42, avatarUrl: 'a.png' }),
      };

      // Act
      const { useUserStore: freshStore } = await loadFreshStore(saved);

      // Assert
      const state = freshStore.getState();
      expect(state.userName).toBe('Trần Văn C');
      expect(state.fullName).toBe('Trần Văn C');
      expect(state.phoneNumber).toBeNull();
      expect(state.avatarUrl).toBe('a.png');
    });

    it('names the user after the email prefix and keeps the demo id when only an email is saved', async () => {
      // Arrange
      const saved = {
        spacein_is_logged_in: 'true',
        spacein_user: JSON.stringify({ email: 'hau@outlook.com', phoneNumber: '0909123456', userId: 'u-77' }),
      };

      // Act
      const { useUserStore: freshStore } = await loadFreshStore(saved);

      // Assert
      const state = freshStore.getState();
      expect(state.userName).toBe('hau');
      expect(state.phoneNumber).toBe('0909123456');
      expect(state.userId).toBe('u-77');
    });

    it('ignores a saved user that has no name, full name, or email', async () => {
      // Arrange
      const saved = {
        spacein_is_logged_in: 'true',
        spacein_user: JSON.stringify({ phoneNumber: '0909' }),
      };

      // Act
      const { useUserStore: freshStore } = await loadFreshStore(saved);

      // Assert
      expect(freshStore.getState().userName).toBe('Khách hàng');
    });

    it('drops a saved role that the JWT overrides', async () => {
      // Arrange
      const saved = {
        spacein_is_logged_in: 'true',
        spacein_user: JSON.stringify({ name: 'Khôi', role: 'staff' }),
        spacein_access_token: makeJwtBody({ role: 'Admin' }),
      };

      // Act
      const { useUserStore: freshStore } = await loadFreshStore(saved);

      // Assert
      expect(freshStore.getState().role).toBe('admin');
      expect(JSON.parse(localStorage.getItem('spacein_user') || '{}').role).toBe('admin');
    });
  });

  describe('working without a browser window', () => {
    it('still updates the setters when there is no window to persist to', () => {
      // Arrange
      vi.stubGlobal('window', undefined);

      try {
        // Act
        useUserStore.getState().setUserName('Không trình duyệt');
        useUserStore.getState().setFullName('Họ Không Trình Duyệt');
        useUserStore.getState().setAvatarUrl('no-window.png');

        // Assert
        expect(useUserStore.getState()).toMatchObject({
          userName: 'Họ Không Trình Duyệt',
          fullName: 'Họ Không Trình Duyệt',
          avatarUrl: 'no-window.png',
        });
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('skips the profile and lot calls when there is no window to read a token from', async () => {
      // Arrange
      const profileSpy = vi.spyOn(userService, 'getProfile');
      const lotSpy = vi.spyOn(staffAssignmentService, 'getMyAssignedLots');
      vi.stubGlobal('window', undefined);

      try {
        // Act
        await useUserStore.getState().fetchProfile();
        await useUserStore.getState().fetchAssignedLots();

        // Assert
        expect(profileSpy).not.toHaveBeenCalled();
        expect(lotSpy).not.toHaveBeenCalled();
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('logs in and out in memory when there is no window to persist to', () => {
      // Arrange
      vi.stubGlobal('window', undefined);

      try {
        // Act
        useUserStore.getState().login({ userId: 'u-nw', name: 'Không Cửa Sổ' });
        const afterLogin = useUserStore.getState();
        useUserStore.getState().logout({ remote: false });

        // Assert
        expect(afterLogin).toMatchObject({ userId: 'u-nw', userName: 'Không Cửa Sổ', isLoggedIn: true });
        expect(useUserStore.getState().isLoggedIn).toBe(false);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('starts as a guest when the store loads without a window', async () => {
      // Arrange
      vi.stubGlobal('window', undefined);
      vi.resetModules();

      try {
        // Act
        const { useUserStore: serverStore } = await import('../useUserStore');

        // Assert
        expect(serverStore.getState()).toMatchObject({ isLoggedIn: false, userId: null, accessToken: null });
      } finally {
        vi.unstubAllGlobals();
      }
    });
  });

  describe('JWT helpers, assigned lots, sessionHandlers, and storage sync', () => {
    const makeJwt = (payload: Record<string, unknown>) => {
      const json = JSON.stringify(payload);
      const utf8 = encodeURIComponent(json).replace(/%([0-9A-F]{2})/g, (_, h) =>
        String.fromCharCode(parseInt(h, 16))
      );
      const b64 = btoa(utf8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      return `hdr.${b64}.sig`;
    };

    it('extracts email, sessionId, role, and resolves unmasked email & home paths', () => {
      const token = makeJwt({
        email: 'jwt@spacein.vn',
        sid: 'sess-99',
        roles: ['User', 'Manager'],
      });

      expect(extractEmailFromJwt(token)).toBe('jwt@spacein.vn');
      expect(extractEmailFromJwt('invalid')).toBeNull();
      expect(extractSessionIdFromJwt(token)).toBe('sess-99');
      expect(extractRoleFromJwt(token)).toBe('manager');
      expect(
        extractRoleFromJwt(
          makeJwt({
            'http://schemas.microsoft.com/ws/2008/06/identity/claims/role': 'Admin',
          })
        )
      ).toBe('admin');
      expect(extractRoleFromJwt(makeJwt({ role: 'Customer' }))).toBe('user');
      expect(extractRoleFromJwt('bad.jwt.part')).toBeNull();

      expect(resolveUnmaskedEmail('a***@x.vn', 'fallback@x.vn', token)).toBe('jwt@spacein.vn');
      expect(resolveUnmaskedEmail('direct@x.vn', 'fallback@x.vn', token)).toBe('direct@x.vn');
      expect(resolveUnmaskedEmail('a***@x.vn', 'fallback@x.vn', null)).toBe('fallback@x.vn');
      expect(resolveUnmaskedEmail('a***@x.vn', null, null)).toBe('a***@x.vn');

      expect(resolveAuthenticatedRole('guest', null)).toBe('user');
      expect(resolveAuthenticatedRole('user', makeJwt({ role: 'Staff' }))).toBe('staff');

      expect(isUserRole('User')).toBe(true);
      expect(isUserRole('admin')).toBe(false);
      expect(isGuestRole(null)).toBe(true);
      expect(isGuestRole('customer')).toBe(true);
      expect(isGuestRole('user')).toBe(false);

      expect(homePathForRole('admin')).toBe('/admin');
      expect(homePathForRole('manager')).toBe('/manager');
      expect(homePathForRole('staff')).toBe('/check-in-out');
      expect(homePathForRole('user')).toBe('/');
      expect(homePathForRole('guest')).toBe('/find');
    });

    it('setRole and setFullName update state and localStorage correctly', () => {
      useUserStore.getState().setRole('guest');
      expect(useUserStore.getState().isLoggedIn).toBe(false);
      expect(useUserStore.getState().userName).toBe('Khách vãng lai');

      useUserStore.getState().setRole('user');
      expect(useUserStore.getState().isLoggedIn).toBe(true);
      expect(useUserStore.getState().userName).toBe('Khách hàng');

      useUserStore.getState().setFullName('Trần Văn B');
      expect(useUserStore.getState().fullName).toBe('Trần Văn B');
      expect(JSON.parse(localStorage.getItem('spacein_user') || '{}').fullName).toBe('Trần Văn B');
    });

    it('fetchAssignedLots skips without token, sets activeLot when unset, preserves valid activeLot, and handles errors', async () => {
      useParkingLotStore.getState().setActiveLot(null);
      const lotSpy = vi.spyOn(staffAssignmentService, 'getMyAssignedLots');

      await useUserStore.getState().fetchAssignedLots();
      expect(lotSpy).not.toHaveBeenCalled();

      localStorage.setItem('spacein_access_token', 'tok-1');
      lotSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          staffUserId: 's1',
          role: 'Staff',
          isFullAccess: false,
          assignedLots: [
            { lotId: 'l1', lotName: 'Bãi 1', lotCode: 'L1', lotAddress: 'ĐC1', totalCapacity: 10, availableSlots: 5, assignedFrom: '2026-01-01', isActive: true },
            { lotId: 'l2', lotName: 'Bãi 2', lotCode: 'L2', lotAddress: 'ĐC2', totalCapacity: 10, availableSlots: 5, assignedFrom: '2026-01-01', isActive: true },
          ],
        },
      });

      await Promise.all([
        useUserStore.getState().fetchAssignedLots(),
        useUserStore.getState().fetchAssignedLots(),
      ]);
      expect(lotSpy).toHaveBeenCalledTimes(1);
      expect(useUserStore.getState().assignedLots).toHaveLength(2);
      expect(useParkingLotStore.getState().activeLotId).toBe('l1');

      useParkingLotStore.getState().setActiveLot({ id: 'l2', name: 'Bãi 2' });
      lotSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          staffUserId: 's1',
          role: 'Staff',
          isFullAccess: false,
          assignedLots: [
            { lotId: 'l1', lotName: 'Bãi 1', lotCode: 'L1', lotAddress: 'ĐC1', totalCapacity: 10, availableSlots: 5, assignedFrom: '2026-01-01', isActive: true },
            { lotId: 'l2', lotName: 'Bãi 2', lotCode: 'L2', lotAddress: 'ĐC2', totalCapacity: 10, availableSlots: 5, assignedFrom: '2026-01-01', isActive: true },
          ],
        },
      });
      await useUserStore.getState().fetchAssignedLots();
      expect(useParkingLotStore.getState().activeLotId).toBe('l2');

      lotSpy.mockRejectedValueOnce(new Error('network'));
      await expect(useUserStore.getState().fetchAssignedLots()).resolves.not.toThrow();
    });

    it('keeps a custom user name when the role changes and falls back to the guest title', () => {
      // Arrange
      useUserStore.getState().setUserName('Tên riêng');

      // Act
      useUserStore.getState().setRole('manager');
      const afterPromotion = useUserStore.getState().userName;
      useUserStore.getState().setRole('guest');

      // Assert
      expect(afterPromotion).toBe('Tên riêng');
      expect(useUserStore.getState().userName).toBe('Khách vãng lai');
      expect(useUserStore.getState().isLoggedIn).toBe(false);
    });

    it('clears the full name and keeps the previous display name when setFullName receives null', () => {
      // Arrange
      localStorage.setItem('spacein_user', JSON.stringify({ name: 'Tên cũ' }));
      useUserStore.getState().setUserName('Tên cũ');

      // Act
      useUserStore.getState().setFullName(null);

      // Assert
      const state = useUserStore.getState();
      expect(state.fullName).toBeNull();
      expect(state.userName).toBe('Tên cũ');
      expect(JSON.parse(localStorage.getItem('spacein_user') || '{}').name).toBe('Tên cũ');
    });

    it('starts a fresh saved user from an empty object when none exists yet', () => {
      // Arrange
      localStorage.removeItem('spacein_user');

      // Act
      useUserStore.getState().setAvatarUrl('first-avatar.png');

      // Assert
      expect(JSON.parse(localStorage.getItem('spacein_user') || '{}')).toEqual({ avatarUrl: 'first-avatar.png' });
    });

    it('reads the role from the generic role field when roleName is absent', async () => {
      // Arrange
      localStorage.setItem('spacein_access_token', 'token_valid');
      vi.spyOn(userService, 'getProfile').mockResolvedValue({
        success: true,
        message: 'OK',
        data: { fullName: 'Quản Lý', role: 'Manager' },
      } as any);

      // Act
      await useUserStore.getState().fetchProfile();

      // Assert
      expect(useUserStore.getState().role).toBe('manager');
    });

    it('keeps the current lots when the assignment service returns no data', async () => {
      // Arrange
      localStorage.setItem('spacein_access_token', 'tok-1');
      useUserStore.getState().setAssignedLots([{ id: 'lot-keep', name: 'Bãi giữ' }]);
      vi.spyOn(staffAssignmentService, 'getMyAssignedLots').mockResolvedValue({ success: true, message: 'OK' } as any);

      // Act
      await useUserStore.getState().fetchAssignedLots();

      // Assert
      expect(useUserStore.getState().assignedLots).toEqual([{ id: 'lot-keep', name: 'Bãi giữ' }]);
    });

    it('still updates the setters when the saved user snapshot is corrupted', () => {
      // Arrange
      localStorage.setItem('spacein_user', '{broken');

      // Act
      useUserStore.getState().setUserName('Tên mới');
      useUserStore.getState().setFullName('Họ mới');
      useUserStore.getState().setAvatarUrl('avatar.png');

      // Assert
      const state = useUserStore.getState();
      expect(state.userName).toBe('Họ mới');
      expect(state.fullName).toBe('Họ mới');
      expect(state.avatarUrl).toBe('avatar.png');
    });

    it('returns null for tokens whose payload is not an object and for whitespace session ids', () => {
      // Act & Assert
      expect(extractEmailFromJwt(makeJwt({ email: 42 }))).toBeNull();
      expect(extractEmailFromJwt('a..b')).toBeNull();
      expect(extractSessionIdFromJwt('a..b')).toBeNull();
      expect(extractSessionIdFromJwt(makeJwt({ sid: '   ' }))).toBeNull();
      expect(extractSessionIdFromJwt(makeJwt({ sessionId: 'sess-2' }))).toBe('sess-2');
      expect(extractRoleFromJwt('hdr..sig')).toBeNull();
      expect(extractRoleFromJwt(makeJwt(null as unknown as Record<string, unknown>))).toBeNull();
    });

    it('ignores unknown and empty role values when collecting JWT claims', () => {
      // Act & Assert
      expect(extractRoleFromJwt(makeJwt({ roles: ['', 'wizard', 'Staff'] }))).toBe('staff');
      expect(extractRoleFromJwt(makeJwt({ roles: [] }))).toBeNull();
    });

    it('reports empty role strings as neither user nor guest', () => {
      // Act & Assert
      expect(isUserRole('')).toBe(false);
      expect(isUserRole(null)).toBe(false);
      expect(isGuestRole('')).toBe(true);
      expect(homePathForRole(undefined)).toBe('/find');
    });

    it('keeps the masked fallback when no cleaner email source exists', () => {
      // Act & Assert
      expect(resolveUnmaskedEmail('a***@x.vn', null, null)).toBe('a***@x.vn');
      expect(resolveUnmaskedEmail(null, null, null)).toBeNull();
      expect(resolveUnmaskedEmail('   ', '  ', 'hdr..sig')).toBeNull();
    });

    it('shares one profile request between concurrent calls', async () => {
      // Arrange
      localStorage.setItem('spacein_access_token', 'token_valid');
      const getProfileSpy = vi.spyOn(userService, 'getProfile').mockResolvedValue({
        success: true,
        message: 'OK',
        data: { fullName: 'Song Song', avatarUrl: '', roleName: 'user', email: 'song@spacein.vn', phoneNumber: '' },
      });

      // Act
      await Promise.all([
        useUserStore.getState().fetchProfile(),
        useUserStore.getState().fetchProfile(),
      ]);

      // Assert
      expect(getProfileSpy).toHaveBeenCalledTimes(1);
      expect(useUserStore.getState().userName).toBe('Song Song');
    });

    it('ignores storage events for unrelated keys', () => {
      // Arrange
      useUserStore.getState().login({ userId: 'u1', email: 'u1@x.vn', accessToken: 't1' });
      localStorage.removeItem('spacein_is_logged_in');

      // Act
      window.dispatchEvent(new StorageEvent('storage', { key: 'some_other_key' }));

      // Assert
      expect(useUserStore.getState().isLoggedIn).toBe(true);
    });

    it('re-reads the session when the login flag is cleared from another tab', () => {
      // Arrange
      useUserStore.getState().login({ userId: 'u1', email: 'u1@x.vn', accessToken: 't1' });
      localStorage.removeItem('spacein_is_logged_in');

      // Act
      window.dispatchEvent(new StorageEvent('storage', { key: 'spacein_is_logged_in' }));

      // Assert
      expect(useUserStore.getState().isLoggedIn).toBe(false);
    });

    it('re-reads every saved field when another tab clears local storage entirely', () => {
      // Arrange
      useUserStore.getState().login({ userId: 'u1', email: 'u1@x.vn', accessToken: 't1' });
      localStorage.setItem('spacein_is_logged_in', 'true');
      localStorage.setItem('spacein_user', JSON.stringify({ name: 'Tab khác' }));

      // Act
      window.dispatchEvent(new StorageEvent('storage', { key: null }));

      // Assert
      expect(useUserStore.getState().userName).toBe('Tab khác');
    });

    it('saves the refreshed JWT role into the existing user snapshot', () => {
      // Arrange
      localStorage.setItem('spacein_user', JSON.stringify({ name: 'Giữ tên' }));

      // Act
      sessionHandlers.onRefreshed({ accessToken: makeJwt({ role: 'Manager' }), refreshToken: 'ref-r' });

      // Assert
      expect(useUserStore.getState().role).toBe('manager');
      expect(JSON.parse(localStorage.getItem('spacein_user') || '{}')).toEqual({ name: 'Giữ tên', role: 'manager' });
    });

    it('saves the refreshed JWT role when no user snapshot exists yet', () => {
      // Arrange
      localStorage.removeItem('spacein_user');

      // Act
      sessionHandlers.onRefreshed({ accessToken: makeJwt({ role: 'Staff' }), refreshToken: 'ref-s' });

      // Assert
      expect(useUserStore.getState().role).toBe('staff');
      expect(JSON.parse(localStorage.getItem('spacein_user') || '{}')).toEqual({ role: 'staff' });
    });

    it('refreshes tokens without changing the role when the new token has no role claim', () => {
      // Arrange
      useUserStore.getState().login({ userId: 'u1', email: 'u1@x.vn', role: 'staff', accessToken: 't1' });

      // Act
      sessionHandlers.onRefreshed({ accessToken: 'opaque-token', refreshToken: 'ref-9' });

      // Assert
      expect(useUserStore.getState().role).toBe('staff');
      expect(useUserStore.getState().accessToken).toBe('opaque-token');
      expect(useUserStore.getState().refreshToken).toBe('ref-9');
    });

    it('sessionHandlers refresh tokens, end logged-in sessions, and sync storage events', () => {
      localStorage.setItem('spacein_refresh_token', 'ref-1');
      expect(sessionHandlers.getRefreshToken()).toBe('ref-1');

      const staffJwt = makeJwt({ role: 'Staff' });
      sessionHandlers.onRefreshed({ accessToken: staffJwt, refreshToken: 'ref-2' });
      expect(localStorage.getItem('spacein_access_token')).toBe(staffJwt);
      expect(useUserStore.getState().role).toBe('staff');

      sessionHandlers.onRefreshed({ accessToken: 'opaque', refreshToken: 'ref-3' });
      expect(useUserStore.getState().accessToken).toBe('opaque');

      const originalLocation = window.location;
      const assignMock = vi.fn();
      Object.defineProperty(window, 'location', {
        value: { ...originalLocation, assign: assignMock },
        configurable: true,
      });
      try {
        useUserStore.getState().logout({ remote: false });
        sessionHandlers.onSessionEnded('expired');
        expect(assignMock).not.toHaveBeenCalled();

        useUserStore.getState().login({ userId: 'u1', email: 'u1@x.vn', accessToken: 't1' });
        sessionHandlers.onSessionEnded('elsewhere');
        expect(useUserStore.getState().isLoggedIn).toBe(false);
        expect(assignMock).toHaveBeenCalledWith('/login?reason=elsewhere');
      } finally {
        Object.defineProperty(window, 'location', {
          value: originalLocation,
          configurable: true,
        });
      }

      localStorage.setItem('spacein_is_logged_in', 'true');
      localStorage.setItem('spacein_user', '{corrupt');
      window.dispatchEvent(new StorageEvent('storage', { key: 'spacein_user' }));
      expect(useUserStore.getState().isLoggedIn).toBe(true);
    });
  });
});
