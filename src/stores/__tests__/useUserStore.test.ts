import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useUserStore, normalizeRole, getRoleHome, ROLE_LABELS } from '../useUserStore';
import { userService } from '@/services/api/user.service';
import { authService } from '@/services/api/auth.service';
import { useWalletStore } from '../useWalletStore';
import { useNotificationStore } from '../useNotificationStore';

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

    it('getRoleHome should strictly route each role to its isolated home', () => {
      // Admin / Manager: always /admin unless already an admin subroute
      expect(getRoleHome('admin')).toBe('/admin');
      expect(getRoleHome('admin', '/check-in-out')).toBe('/admin');
      expect(getRoleHome('admin', '/lots/lot-central')).toBe('/admin');
      expect(getRoleHome('admin', '/admin/staff')).toBe('/admin/staff');
      expect(getRoleHome('manager', '/staff/history')).toBe('/admin');

      // Staff: always /check-in-out unless staff subroute
      expect(getRoleHome('staff')).toBe('/check-in-out');
      expect(getRoleHome('staff', '/admin')).toBe('/check-in-out');
      expect(getRoleHome('staff', '/lots/lot-central')).toBe('/check-in-out');
      expect(getRoleHome('staff', '/staff/history')).toBe('/staff/history');

      // User / Customer / Guest: /find unless customer route
      expect(getRoleHome('user')).toBe('/find');
      expect(getRoleHome('user', '/admin')).toBe('/find');
      expect(getRoleHome('user', '/check-in-out')).toBe('/find');
      expect(getRoleHome('user', '/booking')).toBe('/booking');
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
});
