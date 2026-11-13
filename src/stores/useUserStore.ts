import { create } from 'zustand';
import { userService } from '@/services/api/user.service';
import { staffAssignmentService } from '@/services/api/staff-assignment.service';
import { useParkingLotStore } from './useParkingLotStore';
import { configureAuth, type SessionEndReason } from '@/services/api/apiClient';
import { authService } from '@/services/api/auth.service';
import { useWalletStore } from './useWalletStore';
import { useNotificationStore } from './useNotificationStore';

export type UserRole = 'guest' | 'user' | 'manager' | 'staff' | 'admin' | 'customer';

export interface AssignedLot {
  id: string;
  name: string;
  code?: string;
  address?: string;
}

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
  if (lower === 'admin' || lower === 'administrator') return 'admin';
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

/**
 * Trả về đường dẫn trang chủ chuẩn cho từng vai trò:
 * - admin: /admin
 * - manager: /manager
 * - staff: /check-in-out
 * - user / customer / guest: /find
 */
export const getRoleHome = (role: UserRole, from?: string | null): string => {
  if (role === 'admin' || role === 'manager') {
    return (from && from.startsWith('/admin')) ? from : '/admin';
  }
  if (role === 'staff') {
    return (from && (from.startsWith('/staff') || from === '/check-in-out')) ? from : '/check-in-out';
  }
  if (
    from &&
    !from.startsWith('/admin') &&
    !from.startsWith('/staff') &&
    !from.startsWith('/lots') &&
    from !== '/check-in-out' &&
    from !== '/' &&
    from !== '/landing' &&
    from !== '/login' &&
    from !== '/register' &&
    from !== '/forgot-password'
  ) {
    return from;
  }
  return '/find';
};

export const isUserRole = (role?: string | null): boolean => {
  if (!role) return false;
  const lower = role.toLowerCase();
  return lower === 'user';
};

/** Trang chủ theo vai trò: Admin → /admin, Manager (chủ bãi) → /manager (dashboard), Staff → /check-in-out, còn lại → trang tìm bãi (/find). */
export const homePathForRole = (role?: string | null): string => {
  const lower = role?.toLowerCase();
  if (lower === 'admin') return '/admin';
  if (lower === 'manager') return '/manager';
  if (lower === 'staff') return '/check-in-out';
  return '/find';
};

export const isGuestRole = (role?: string | null): boolean => {
  if (!role) return true;
  const lower = role.toLowerCase();
  return lower === 'guest' || lower === 'customer';
};

interface UserState {
  userId: string | null;
  userName: string;
  fullName: string | null;
  email: string | null;
  phoneNumber: string | null;
  avatarUrl: string | null;
  role: UserRole;
  isLoggedIn: boolean;
  accessToken: string | null;
  refreshToken: string | null;
  assignedLots: AssignedLot[];
  setUserId: (userId: string | null) => void;
  setRole: (role: UserRole) => void;
  setUserName: (userName: string) => void;
  setFullName: (fullName: string | null) => void;
  setAvatarUrl: (avatarUrl: string | null) => void;
  setIsLoggedIn: (isLoggedIn: boolean) => void;
  setAssignedLots: (lots: AssignedLot[]) => void;
  fetchProfile: () => Promise<void>;
  fetchAssignedLots: () => Promise<void>;
  login: (userData: {
    userId?: string;
    email?: string;
    phoneNumber?: string;
    name?: string;
    fullName?: string;
    avatarUrl?: string;
    role?: UserRole | string;
    accessToken?: string;
    refreshToken?: string;
  }) => void;
  /** remote=false skips POST /auth/logout (the session is already gone: expired or replaced elsewhere). */
  logout: (options?: { remote?: boolean }) => void;
}

const readSessionSnapshot = () => {
  const savedLogin = typeof window !== 'undefined' && localStorage.getItem('spacein_is_logged_in') === 'true';
  const savedUser = typeof window !== 'undefined' ? localStorage.getItem('spacein_user') : null;
  const savedAccessToken = typeof window !== 'undefined' ? localStorage.getItem('spacein_access_token') : null;
  const savedRefreshToken = typeof window !== 'undefined' ? localStorage.getItem('spacein_refresh_token') : null;

  let userName = savedLogin ? 'Khách hàng' : '';
  let fullName: string | null = null;
  let email: string | null = null;
  let phoneNumber: string | null = null;
  let userId: string | null = savedLogin ? 'USR-001' : null;
  let role: UserRole = savedLogin ? resolveAuthenticatedRole(undefined, savedAccessToken) : 'guest';
  let avatarUrl: string | null = null;

  if (savedUser && savedLogin) {
    try {
      const parsed = JSON.parse(savedUser);
      if (parsed.fullName) fullName = parsed.fullName;
      if (parsed.name) userName = parsed.name;
      else if (parsed.fullName) userName = parsed.fullName;
      else if (parsed.email) userName = parsed.email.split('@')[0];
      if (parsed.email) email = parsed.email;
      if (typeof parsed.phoneNumber === 'string') phoneNumber = parsed.phoneNumber;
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
    fullName: savedLogin ? (fullName || userName) : null,
    email,
    phoneNumber,
    avatarUrl,
    role,
    isLoggedIn: savedLogin,
    accessToken: savedAccessToken,
    refreshToken: savedRefreshToken,
    assignedLots: [] as AssignedLot[],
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
  setFullName: (fullName) => {
    if (typeof window !== 'undefined') {
      try {
        const cur = localStorage.getItem('spacein_user');
        const parsed = cur ? JSON.parse(cur) : {};
        localStorage.setItem('spacein_user', JSON.stringify({ ...parsed, fullName, name: fullName || parsed.name }));
      } catch {}
    }
    set((state) => ({ fullName, userName: fullName || state.userName }));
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
  setAssignedLots: (assignedLots) => set({ assignedLots }),

  fetchProfile: async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('spacein_access_token') : null;
    if (!token) return;
    try {
      const res = await userService.getProfile();
      if (res.data) {
        const u = res.data as typeof res.data & { role?: string; roleName?: string };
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
                phoneNumber: u.phoneNumber?.trim() || null,
                name: u.fullName || parsed.name,
                fullName: u.fullName || parsed.fullName || null,
                avatarUrl: u.avatarUrl || null,
                role: targetRole || parsed.role || 'user',
              })
            );
          } catch {}
        }
        set((state) => ({
          email: u.email || state.email,
          phoneNumber: u.phoneNumber?.trim() || null,
          userName: u.fullName || state.userName,
          fullName: u.fullName || state.fullName || null,
          avatarUrl: u.avatarUrl || null,
          role: targetRole || state.role,
        }));
      }
    } catch {
      // Ignore background fetch error
    }
  },

  fetchAssignedLots: async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('spacein_access_token') : null;
    if (!token) return;
    try {
      const assignedRes = await staffAssignmentService.getMyAssignedLots();
      if (assignedRes.data?.assignedLots) {
        const mappedLots: AssignedLot[] = assignedRes.data.assignedLots.map((l) => ({
          id: l.lotId,
          name: l.lotName,
          code: l.lotCode,
          address: l.lotAddress,
        }));
        set({ assignedLots: mappedLots });

        // Tự động gán activeLotId sang bãi được phân công đầu tiên nếu chưa gán hoặc bãi hiện tại không hợp lệ
        const currentLotId = useParkingLotStore.getState().activeLotId;
        if (mappedLots.length > 0 && (!currentLotId || !mappedLots.some((l) => l.id === currentLotId))) {
          useParkingLotStore.getState().setActiveLot(mappedLots[0]);
        }
      }
    } catch {
      // Bỏ qua lỗi nếu dịch vụ phân công chưa kết nối
    }
  },

  login: (userData) => {
    const displayName = userData.fullName || userData.name || (userData.email ? userData.email.split('@')[0] : 'Khách hàng');
    const resolvedFullName = userData.fullName || userData.name || null;
    const targetRole = resolveAuthenticatedRole(userData.role || (userData as any).roleName, userData.accessToken);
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
          fullName: resolvedFullName,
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
      fullName: resolvedFullName,
      email: userData.email || null,
      phoneNumber: userData.phoneNumber?.trim() || null,
      avatarUrl,
      role: targetRole,
      isLoggedIn: true,
      accessToken: userData.accessToken || null,
      refreshToken: userData.refreshToken || null,
      assignedLots: [],
    });
  },

  logout: (options) => {
    if (typeof window !== 'undefined') {
      // Must run before the token is removed: the request reads it synchronously.
      if (options?.remote !== false && localStorage.getItem('spacein_access_token')) {
        void authService.logout().catch(() => {
          // Offline or already revoked: local sign-out proceeds either way.
        });
      }
      localStorage.removeItem('spacein_is_logged_in');
      localStorage.removeItem('spacein_user');
      localStorage.removeItem('spacein_access_token');
      localStorage.removeItem('spacein_refresh_token');
    }
    useParkingLotStore.getState().setActiveLot(null);
    useWalletStore.getState().reset();
    useNotificationStore.getState().reset();
    set({
      userId: null,
      userName: 'Khách vãng lai',
      fullName: null,
      email: null,
      phoneNumber: null,
      avatarUrl: null,
      role: 'guest',
      isLoggedIn: false,
      accessToken: null,
      refreshToken: null,
      assignedLots: [],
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
    useUserStore.getState().logout({ remote: false });
    window.location.assign(`/login?reason=${reason}`);
  },
};

configureAuth(sessionHandlers);
