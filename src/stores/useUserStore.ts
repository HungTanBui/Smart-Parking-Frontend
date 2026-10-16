import { create } from 'zustand';
import { userService } from '@/services/api/user.service';

export type UserRole = 'customer' | 'manager' | 'staff' | 'admin';

export const ROLE_LABELS: Record<UserRole, string> = {
  customer: 'Khách hàng',
  manager: 'Quản lý',
  staff: 'Nhân viên',
  admin: 'Admin',
};

export const normalizeRole = (role?: string): UserRole => {
  if (!role) return 'customer';
  const lower = role.toLowerCase();
  if (lower === 'admin') return 'admin';
  if (lower === 'manager') return 'manager';
  if (lower === 'staff') return 'staff';
  return 'customer';
};

interface UserState {
  userId: string | null;
  userName: string;
  email: string | null;
  avatarUrl: string | null;
  role: UserRole;
  isLoggedIn: boolean;
  accessToken: string | null;
  refreshToken: string | null;
  setUserId: (userId: string | null) => void;
  setRole: (role: UserRole) => void;
  setUserName: (userName: string) => void;
  setAvatarUrl: (avatarUrl: string | null) => void;
  setIsLoggedIn: (isLoggedIn: boolean) => void;
  fetchProfile: () => Promise<void>;
  login: (userData: {
    userId?: string;
    email?: string;
    name?: string;
    avatarUrl?: string;
    role?: UserRole | string;
    accessToken?: string;
    refreshToken?: string;
  }) => void;
  logout: () => void;
}

const savedLogin = typeof window !== 'undefined' && localStorage.getItem('spacein_is_logged_in') === 'true';
const savedUser = typeof window !== 'undefined' ? localStorage.getItem('spacein_user') : null;
const savedAccessToken = typeof window !== 'undefined' ? localStorage.getItem('spacein_access_token') : null;
const savedRefreshToken = typeof window !== 'undefined' ? localStorage.getItem('spacein_refresh_token') : null;

let initialUserName = 'Khách hàng';
let initialEmail: string | null = null;
let initialUserId: string | null = savedLogin ? 'USR-001' : null;
let initialRole: UserRole = 'customer';
let initialAvatarUrl: string | null = null;

if (savedUser) {
  try {
    const parsed = JSON.parse(savedUser);
    if (parsed.name) initialUserName = parsed.name;
    else if (parsed.email) initialUserName = parsed.email.split('@')[0];
    if (parsed.email) initialEmail = parsed.email;
    if (parsed.userId) initialUserId = parsed.userId;
    if (parsed.role) initialRole = normalizeRole(parsed.role);
    if (parsed.avatarUrl) initialAvatarUrl = parsed.avatarUrl;
  } catch (e) {}
}

export const useUserStore = create<UserState>((set) => ({
  userId: initialUserId,
  userName: savedLogin ? initialUserName : '',
  email: initialEmail,
  avatarUrl: initialAvatarUrl,
  role: initialRole,
  isLoggedIn: savedLogin,
  accessToken: savedAccessToken,
  refreshToken: savedRefreshToken,

  setUserId: (userId) => set({ userId }),
  setRole: (role) => set({ role }),
  setUserName: (userName) => {
    if (typeof window !== 'undefined') {
      try {
        const cur = localStorage.getItem('spacein_user');
        const parsed = cur ? JSON.parse(cur) : {};
        localStorage.setItem('spacein_user', JSON.stringify({ ...parsed, name: userName }));
      } catch {}
    }
    set({ userName });
  },
  setAvatarUrl: (avatarUrl) => {
    if (typeof window !== 'undefined') {
      try {
        const cur = localStorage.getItem('spacein_user');
        const parsed = cur ? JSON.parse(cur) : {};
        localStorage.setItem('spacein_user', JSON.stringify({ ...parsed, avatarUrl }));
      } catch {}
    }
    set({ avatarUrl });
  },
  setIsLoggedIn: (isLoggedIn) => set({ isLoggedIn }),

  fetchProfile: async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('spacein_access_token') : null;
    if (!token) return;
    try {
      const res = await userService.getProfile();
      if (res.data) {
        const u = res.data;
        const targetRole = u.roleName ? normalizeRole(u.roleName) : undefined;
        if (typeof window !== 'undefined') {
          try {
            const cur = localStorage.getItem('spacein_user');
            const parsed = cur ? JSON.parse(cur) : {};
            localStorage.setItem(
              'spacein_user',
              JSON.stringify({
                ...parsed,
                name: u.fullName || parsed.name,
                avatarUrl: u.avatarUrl || null,
                role: targetRole || parsed.role || 'customer',
              })
            );
          } catch {}
        }
        set((state) => ({
          userName: u.fullName || state.userName,
          avatarUrl: u.avatarUrl || null,
          role: targetRole || state.role,
        }));
      }
    } catch (e) {
      // Ignore background fetch error
    }
  },

  login: (userData) => {
    const displayName = userData.name || (userData.email ? userData.email.split('@')[0] : 'Khách hàng');
    const targetRole = normalizeRole(userData.role);
    const resolvedUserId = userData.userId || 'USR-001';
    const avatarUrl = userData.avatarUrl || null;

    if (typeof window !== 'undefined') {
      localStorage.setItem('spacein_is_logged_in', 'true');
      localStorage.setItem(
        'spacein_user',
        JSON.stringify({
          ...userData,
          userId: resolvedUserId,
          name: displayName,
          avatarUrl,
          role: targetRole,
        })
      );
      if (userData.accessToken) {
        localStorage.setItem('spacein_access_token', userData.accessToken);
      }
      if (userData.refreshToken) {
        localStorage.setItem('spacein_refresh_token', userData.refreshToken);
      }
    }

    set({
      userId: resolvedUserId,
      userName: displayName,
      email: userData.email || null,
      avatarUrl,
      role: targetRole,
      isLoggedIn: true,
      accessToken: userData.accessToken || null,
      refreshToken: userData.refreshToken || null,
    });
  },

  logout: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('spacein_is_logged_in');
      localStorage.removeItem('spacein_user');
      localStorage.removeItem('spacein_access_token');
      localStorage.removeItem('spacein_refresh_token');
    }
    set({
      userId: null,
      userName: '',
      email: null,
      avatarUrl: null,
      role: 'customer',
      isLoggedIn: false,
      accessToken: null,
      refreshToken: null,
    });
  },
}));
