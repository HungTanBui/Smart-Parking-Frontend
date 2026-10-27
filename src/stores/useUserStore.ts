import { create } from 'zustand';
import { userService } from '@/services/api/user.service';
import { configureAuth, type SessionEndReason } from '@/services/api/apiClient';

export type UserRole = 'guest' | 'user' | 'manager' | 'staff' | 'admin' | 'customer';

export const ROLE_LABELS: Record<UserRole, string> = {
  guest: 'Khách vãng lai',
  user: 'Khách hàng',
  manager: 'Quản lý',
  staff: 'Nhân viên',
  admin: 'Admin',
  customer: 'Khách vãng lai',
};

export const normalizeRole = (role?: string): UserRole => {
  if (!role) return 'guest';
  const lower = role.trim().toLowerCase();
  if (lower === 'admin') return 'admin';
  if (lower === 'manager') return 'manager';
  if (lower === 'staff') return 'staff';
  if (lower === 'user') return 'user';
  if (lower === 'guest' || lower === 'customer') return 'guest';
  return 'guest';
};

const JWT_ROLE_CLAIM_KEYS = [
  'role',
  'roles',
  'http://schemas.microsoft.com/ws/2008/06/identity/claims/role',
  'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/role',
] as const;

const parseKnownAuthenticatedRole = (raw: unknown): UserRole | null => {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const lower = raw.trim().toLowerCase();
  if (lower === 'admin') return 'admin';
  if (lower === 'manager') return 'manager';
  if (lower === 'staff') return 'staff';
  if (lower === 'user' || lower === 'customer') return 'user';
  return null;
};

/**
 * Trích xuất vai trò từ payload của JWT (3 phần header.payload.signature).
 * Nếu token không phải JWT hợp lệ hoặc không chứa claim role (ví dụ token giả trong unit test), trả về null.
 */
export const extractRoleFromJwt = (token?: string | null): UserRole | null => {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) return null;

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const binary = atob(padded);
    const jsonText = decodeURIComponent(
      Array.from(binary, (ch) => `%${ch.charCodeAt(0).toString(16).padStart(2, '0')}`).join('')
    );
    const payload = JSON.parse(jsonText) as Record<string, unknown>;
    if (!payload || typeof payload !== 'object') return null;

    const candidates: UserRole[] = [];
    for (const key of JWT_ROLE_CLAIM_KEYS) {
      const claim = payload[key];
      if (Array.isArray(claim)) {
        for (const item of claim) {
          const parsed = parseKnownAuthenticatedRole(item);
          if (parsed) candidates.push(parsed);
        }
      } else {
        const parsed = parseKnownAuthenticatedRole(claim);
        if (parsed) candidates.push(parsed);
      }
    }

    if (candidates.length === 0) return null;
    if (candidates.includes('admin')) return 'admin';
    if (candidates.includes('manager')) return 'manager';
    if (candidates.includes('staff')) return 'staff';
    return candidates[0];
  } catch {
    return null;
  }
};

/**
 * Xác định vai trò của người dùng đã đăng nhập:
 * ưu tiên claim role từ JWT accessToken (chống chỉnh sửa/lệch dữ liệu localStorage),
 * sau đó mới dùng giá trị role truyền vào.
 */
export const resolveAuthenticatedRole = (
  roleInput?: string | null,
  accessToken?: string | null
): UserRole => {
  const jwtRole = extractRoleFromJwt(accessToken);
  if (jwtRole) return jwtRole;
  const normalized = normalizeRole(roleInput ?? undefined);
  return normalized === 'guest' ? 'user' : normalized;
};

export const isUserRole = (role?: string | null): boolean => {
  if (!role) return false;
  const lower = role.toLowerCase();
  return lower === 'user';
};

/** Trang chủ theo vai trò: Admin → /admin (quản lý user, bãi), Manager (chủ bãi) → /manager (dashboard), còn lại → trang khách. */
export const homePathForRole = (role?: string | null): string => {
  const lower = role?.toLowerCase();
  if (lower === 'admin') return '/admin';
  if (lower === 'manager') return '/manager';
  return '/lots/lot-central';
};

export const isGuestRole = (role?: string | null): boolean => {
  if (!role) return true;
  const lower = role.toLowerCase();
  return lower === 'guest' || lower === 'customer';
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

const readSessionSnapshot = () => {
  const savedLogin = typeof window !== 'undefined' && localStorage.getItem('spacein_is_logged_in') === 'true';
  const savedUser = typeof window !== 'undefined' ? localStorage.getItem('spacein_user') : null;
  const savedAccessToken = typeof window !== 'undefined' ? localStorage.getItem('spacein_access_token') : null;
  const savedRefreshToken = typeof window !== 'undefined' ? localStorage.getItem('spacein_refresh_token') : null;

  let userName = savedLogin ? 'Khách hàng' : '';
  let email: string | null = null;
  let userId: string | null = savedLogin ? 'USR-001' : null;
  let role: UserRole = savedLogin ? resolveAuthenticatedRole(undefined, savedAccessToken) : 'guest';
  let avatarUrl: string | null = null;

  if (savedUser && savedLogin) {
    try {
      const parsed = JSON.parse(savedUser);
      if (parsed.name) userName = parsed.name;
      else if (parsed.email) userName = parsed.email.split('@')[0];
      if (parsed.email) email = parsed.email;
      if (parsed.userId) userId = parsed.userId;
      role = resolveAuthenticatedRole(parsed.role || parsed.roleName, savedAccessToken);
      if (parsed.avatarUrl) avatarUrl = parsed.avatarUrl;

      if (parsed.role !== role && typeof window !== 'undefined') {
        localStorage.setItem('spacein_user', JSON.stringify({ ...parsed, role }));
      }
    } catch {
      // Ignore corrupted localStorage JSON
    }
  }

  return {
    userId,
    userName: savedLogin ? userName : '',
    email,
    avatarUrl,
    role,
    isLoggedIn: savedLogin,
    accessToken: savedAccessToken,
    refreshToken: savedRefreshToken,
  };
};

const initialSnapshot = readSessionSnapshot();

export const useUserStore = create<UserState>((set) => ({
  ...initialSnapshot,

  setUserId: (userId) => set({ userId }),
  setRole: (role) => {
    const isGuest = role === 'guest';
    set((state) => ({
      role,
      isLoggedIn: !isGuest,
      userName: isGuest
        ? 'Khách vãng lai'
        : state.userName === 'Khách vãng lai' || !state.userName
          ? 'Khách hàng'
          : state.userName,
    }));
  },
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
        const u = res.data as typeof res.data & { role?: string };
        const rawRole = u.roleName || u.role;
        const targetRole = rawRole ? resolveAuthenticatedRole(rawRole, null) : undefined;
        if (typeof window !== 'undefined') {
          try {
            const cur = localStorage.getItem('spacein_user');
            const parsed = cur ? JSON.parse(cur) : {};
            localStorage.setItem(
              'spacein_user',
              JSON.stringify({
                ...parsed,
                email: u.email || parsed.email || null,
                name: u.fullName || parsed.name,
                avatarUrl: u.avatarUrl || null,
                role: targetRole || parsed.role || 'user',
              })
            );
          } catch {}
        }
        set((state) => ({
          email: u.email || state.email,
          userName: u.fullName || state.userName,
          avatarUrl: u.avatarUrl || null,
          role: targetRole || state.role,
        }));
      }
    } catch {
      // Ignore background fetch error
    }
  },

  login: (userData) => {
    const displayName = userData.name || (userData.email ? userData.email.split('@')[0] : 'Khách hàng');
    const targetRole = resolveAuthenticatedRole(userData.role, userData.accessToken);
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
      userName: 'Khách vãng lai',
      email: null,
      avatarUrl: null,
      role: 'guest',
      isLoggedIn: false,
      accessToken: null,
      refreshToken: null,
    });
  },
}));

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (
      event.key === null ||
      event.key === 'spacein_is_logged_in' ||
      event.key === 'spacein_user' ||
      event.key === 'spacein_access_token' ||
      event.key === 'spacein_refresh_token'
    ) {
      useUserStore.setState(readSessionSnapshot());
    }
  });
}

/** apiClient refreshes an expired access token by itself; the store keeps the new pair and ends the session when it can't.
 * Only called from requests, so always in the browser. */
export const sessionHandlers = {
  getRefreshToken: () => localStorage.getItem('spacein_refresh_token'),

  onRefreshed: ({ accessToken, refreshToken }: { accessToken: string; refreshToken: string }) => {
    localStorage.setItem('spacein_access_token', accessToken);
    localStorage.setItem('spacein_refresh_token', refreshToken);
    const refreshedRole = extractRoleFromJwt(accessToken);
    if (refreshedRole) {
      try {
        const cur = localStorage.getItem('spacein_user');
        const parsed = cur ? JSON.parse(cur) : {};
        localStorage.setItem('spacein_user', JSON.stringify({ ...parsed, role: refreshedRole }));
      } catch {}
      useUserStore.setState({ accessToken, refreshToken, role: refreshedRole });
    } else {
      useUserStore.setState({ accessToken, refreshToken });
    }
  },

  onSessionEnded: (reason: SessionEndReason) => {
    // Several requests can fail together: log out and redirect once
    if (!useUserStore.getState().isLoggedIn) return;
    useUserStore.getState().logout();
    window.location.assign(`/login?reason=${reason}`);
  },
};

configureAuth(sessionHandlers);
