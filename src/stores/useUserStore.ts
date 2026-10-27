import { create } from 'zustand';
import { userService } from '@/services/api/user.service';
import { staffAssignmentService } from '@/services/api/staff-assignment.service';
import { useParkingLotStore } from './useParkingLotStore';
import { configureAuth, type SessionEndReason } from '@/services/api/apiClient';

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
  const lower = role.toLowerCase().trim();
  if (lower === 'admin' || lower === 'administrator') return 'admin';
  if (lower === 'manager') return 'manager';
  if (lower === 'staff') return 'staff';
  if (lower === 'user') return 'user';
  if (lower === 'guest' || lower === 'customer') return 'guest';
  return 'guest';
};

/**
 * Trả về đường dẫn trang chủ chuẩn cho từng vai trò:
 * - admin / manager: luôn về /admin (hoặc giữ nguyên nếu from bắt đầu bằng /admin)
 * - staff: luôn về /check-in-out (hoặc giữ nguyên nếu from thuộc /staff)
 * - user / customer / guest: về /lots/lot-central (hoặc giữ nguyên route khách hợp lệ)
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
    from !== '/check-in-out' &&
    from !== '/' &&
    from !== '/landing' &&
    from !== '/login' &&
    from !== '/register' &&
    from !== '/forgot-password'
  ) {
    return from;
  }
  return '/lots/lot-central';
};

export const isUserRole = (role?: string | null): boolean => {
  if (!role) return false;
  const lower = role.toLowerCase();
  return lower === 'user';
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
    name?: string;
    fullName?: string;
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

let initialUserName = savedLogin ? 'Khách hàng' : '';
let initialFullName: string | null = null;
let initialEmail: string | null = null;
let initialUserId: string | null = savedLogin ? 'USR-001' : null;
let initialRole: UserRole = savedLogin ? 'user' : 'guest';
let initialAvatarUrl: string | null = null;

if (savedUser && savedLogin) {
  try {
    const parsed = JSON.parse(savedUser);
    if (parsed.fullName) {
      initialFullName = parsed.fullName;
      initialUserName = parsed.fullName;
    } else if (parsed.name) {
      initialFullName = parsed.name;
      initialUserName = parsed.name;
    } else if (parsed.email) {
      initialUserName = parsed.email.split('@')[0];
    }
    if (parsed.email) initialEmail = parsed.email;
    if (parsed.userId) initialUserId = parsed.userId;
    if (parsed.role) {
      const normalized = normalizeRole(parsed.role);
      initialRole = normalized === 'guest' ? 'user' : normalized;
    }
    if (parsed.avatarUrl) initialAvatarUrl = parsed.avatarUrl;
  } catch (e) {}
}

export const useUserStore = create<UserState>((set, get) => ({
  userId: initialUserId,
  userName: savedLogin ? initialUserName : '',
  fullName: savedLogin ? (initialFullName || initialUserName) : null,
  email: initialEmail,
  avatarUrl: initialAvatarUrl,
  role: initialRole,
  isLoggedIn: savedLogin,
  accessToken: savedAccessToken,
  refreshToken: savedRefreshToken,
  assignedLots: [],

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
      let targetRole: UserRole | undefined;
      if (res.data) {
        const u = res.data;
        const rawRole = u.roleName || (u as any).role;
        targetRole = rawRole ? normalizeRole(rawRole) : undefined;
        if (typeof window !== 'undefined') {
          try {
            const cur = localStorage.getItem('spacein_user');
            const parsed = cur ? JSON.parse(cur) : {};
            localStorage.setItem(
              'spacein_user',
              JSON.stringify({
                ...parsed,
                name: u.fullName || parsed.name,
                fullName: u.fullName || parsed.fullName || null,
                avatarUrl: u.avatarUrl || null,
                role: targetRole || parsed.role || 'user',
              })
            );
          } catch {}
        }
        set((state) => ({
          userName: u.fullName || state.userName,
          fullName: u.fullName || state.fullName || null,
          avatarUrl: u.avatarUrl || null,
          role: targetRole || state.role,
        }));
      }
    } catch (e) {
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
    let targetRole = normalizeRole(userData.role || (userData as any).roleName);
    if (targetRole === 'guest') {
      targetRole = 'user';
    }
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
      avatarUrl,
      role: targetRole,
      isLoggedIn: true,
      accessToken: userData.accessToken || null,
      refreshToken: userData.refreshToken || null,
      assignedLots: [],
    });
  },

  logout: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('spacein_is_logged_in');
      localStorage.removeItem('spacein_user');
      localStorage.removeItem('spacein_access_token');
      localStorage.removeItem('spacein_refresh_token');
    }
    useParkingLotStore.getState().setActiveLot(null);
    set({
      userId: null,
      userName: 'Khách vãng lai',
      fullName: null,
      email: null,
      avatarUrl: null,
      role: 'guest',
      isLoggedIn: false,
      accessToken: null,
      refreshToken: null,
      assignedLots: [],
    });
  },
}));

/** apiClient refreshes an expired access token by itself; the store keeps the new pair and ends the session when it can't.
 * Only called from requests, so always in the browser. */
export const sessionHandlers = {
  getRefreshToken: () => localStorage.getItem('spacein_refresh_token'),

  onRefreshed: ({ accessToken, refreshToken }: { accessToken: string; refreshToken: string }) => {
    localStorage.setItem('spacein_access_token', accessToken);
    localStorage.setItem('spacein_refresh_token', refreshToken);
    useUserStore.setState({ accessToken, refreshToken });
  },

  onSessionEnded: (reason: SessionEndReason) => {
    // Several requests can fail together: log out and redirect once
    if (!useUserStore.getState().isLoggedIn) return;
    useUserStore.getState().logout();
    window.location.assign(`/login?reason=${reason}`);
  },
};

configureAuth(sessionHandlers);
