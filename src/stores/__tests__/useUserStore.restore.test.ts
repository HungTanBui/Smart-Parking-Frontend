import { describe, it, expect, vi, beforeEach } from 'vitest';

type Store = typeof import('../useUserStore');

/** Seeds localStorage, then imports a fresh store so its start-up restore code runs again. */
const loadStore = async (saved: Record<string, string>): Promise<Store> => {
  localStorage.clear();
  Object.entries(saved).forEach(([k, v]) => localStorage.setItem(k, v));
  vi.resetModules();
  return import('../useUserStore');
};

describe('useUserStore – restoring the session on start-up (AAA Pattern)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('should restore every saved field when the user was logged in', async () => {
    // Arrange
    const saved = {
      spacein_is_logged_in: 'true',
      spacein_user: JSON.stringify({ name: 'Khôi', email: 'khoi@gmail.com', userId: 'u-1', role: 'MANAGER', avatarUrl: 'a.png' }),
      spacein_access_token: 'at',
      spacein_refresh_token: 'rt',
    };

    // Act
    const { useUserStore } = await loadStore(saved);

    // Assert
    expect(useUserStore.getState()).toMatchObject({
      isLoggedIn: true,
      userName: 'Khôi',
      email: 'khoi@gmail.com',
      userId: 'u-1',
      role: 'manager',
      avatarUrl: 'a.png',
      accessToken: 'at',
      refreshToken: 'rt',
    });
  });

  it('should use the email name and the demo id when the saved user has no name or id', async () => {
    // Arrange
    const saved = { spacein_is_logged_in: 'true', spacein_user: JSON.stringify({ email: 'hau@outlook.com' }) };

    // Act
    const { useUserStore } = await loadStore(saved);

    // Assert
    const state = useUserStore.getState();
    expect(state.userName).toBe('hau');
    expect(state.userId).toBe('USR-001');
    expect(state.role).toBe('customer');
    expect(state.avatarUrl).toBeNull();
  });

  it('should keep the default name when the saved user is empty', async () => {
    // Arrange
    const saved = { spacein_is_logged_in: 'true', spacein_user: JSON.stringify({}) };

    // Act
    const { useUserStore } = await loadStore(saved);

    // Assert
    expect(useUserStore.getState().userName).toBe('Khách hàng');
  });

  it('should ignore a corrupted saved user instead of crashing', async () => {
    // Arrange
    const saved = { spacein_is_logged_in: 'true', spacein_user: '{not json' };

    // Act
    const { useUserStore } = await loadStore(saved);

    // Assert
    expect(useUserStore.getState()).toMatchObject({ isLoggedIn: true, userName: 'Khách hàng', email: null });
  });

  it('should start as a guest when nothing is saved', async () => {
    // Arrange
    const saved = {};

    // Act
    const { useUserStore } = await loadStore(saved);

    // Assert
    expect(useUserStore.getState()).toMatchObject({ isLoggedIn: false, userId: null, userName: '', accessToken: null });
  });
});

describe('useUserStore – edge cases of the actions (AAA Pattern)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('should name the user "Khách hàng" and use the demo id when login has neither name nor email', async () => {
    // Arrange
    const { useUserStore } = await loadStore({});

    // Act
    useUserStore.getState().login({});

    // Assert
    expect(useUserStore.getState()).toMatchObject({ userName: 'Khách hàng', userId: 'USR-001', email: null, role: 'customer' });
  });

  it('should still update the name when the saved user in localStorage is corrupted', async () => {
    // Arrange
    const { useUserStore } = await loadStore({});
    localStorage.setItem('spacein_user', '{broken');

    // Act
    useUserStore.getState().setUserName('Tên mới');
    useUserStore.getState().setAvatarUrl('new.png');

    // Assert
    expect(useUserStore.getState().userName).toBe('Tên mới');
    expect(useUserStore.getState().avatarUrl).toBe('new.png');
  });

  it('should keep the current role and name when the profile has none', async () => {
    // Arrange
    const { useUserStore } = await loadStore({
      spacein_is_logged_in: 'true',
      spacein_access_token: 'at',
      spacein_user: JSON.stringify({ name: 'Cũ', role: 'staff' }),
    });
    const { userService } = await import('@/services/api/user.service');
    vi.spyOn(userService, 'getProfile').mockResolvedValue({ success: true, data: { fullName: '', avatarUrl: null } } as never);

    // Act
    await useUserStore.getState().fetchProfile();

    // Assert
    expect(useUserStore.getState()).toMatchObject({ userName: 'Cũ', role: 'staff', avatarUrl: null });
    expect(JSON.parse(localStorage.getItem('spacein_user')!)).toMatchObject({ name: 'Cũ', role: 'staff' });
  });

  it('should default the saved role to customer when neither the profile nor storage has one', async () => {
    // Arrange
    const { useUserStore } = await loadStore({ spacein_access_token: 'at' });
    const { userService } = await import('@/services/api/user.service');
    vi.spyOn(userService, 'getProfile').mockResolvedValue({ success: true, data: { fullName: 'An' } } as never);

    // Act
    await useUserStore.getState().fetchProfile();

    // Assert
    expect(JSON.parse(localStorage.getItem('spacein_user')!).role).toBe('customer');
  });

  it('should still update the state when the saved user is corrupted during a profile refresh', async () => {
    // Arrange
    const { useUserStore } = await loadStore({ spacein_access_token: 'at' });
    localStorage.setItem('spacein_user', '{broken');
    const { userService } = await import('@/services/api/user.service');
    vi.spyOn(userService, 'getProfile').mockResolvedValue({ success: true, data: { fullName: 'An', roleName: 'Admin' } } as never);

    // Act
    await useUserStore.getState().fetchProfile();

    // Assert
    expect(useUserStore.getState()).toMatchObject({ userName: 'An', role: 'admin' });
  });

  it('should change nothing when the profile response has no data', async () => {
    // Arrange
    const { useUserStore } = await loadStore({ spacein_access_token: 'at' });
    const { userService } = await import('@/services/api/user.service');
    vi.spyOn(userService, 'getProfile').mockResolvedValue({ success: false, data: null } as never);
    const before = useUserStore.getState();

    // Act
    await useUserStore.getState().fetchProfile();

    // Assert
    expect(useUserStore.getState()).toEqual(before);
  });
});
