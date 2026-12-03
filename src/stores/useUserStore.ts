import { create } from 'zustand';
import { userService } from '@/services/api/user.service';
import { staffAssignmentService } from '@/services/api/staff-assignment.service';
import { useParkingLotStore } from './useParkingLotStore';
import { configureAuth, type SessionEndReason } from '@/services/api/apiClient';
import { authService } from '@/services/api/auth.service';
import { useWalletStore } from './useWalletStore';
import { useNotificationStore } from './useNotificationStore';
import { usePendingBookingStore } from './usePendingBookingStore';
import { vehicleService } from '@/services/api/vehicle.service';
import { setStaffDemoBypassEnabled } from '@/utils/staffDemoBypass';
import { clearAllBookingDrafts, purgeLegacyBookingDrafts } from '@/utils/bookingDraft';

const USER_FETCH_TTL_MS = 60_000;
let inFlightFetchProfile: Promise<void> | null = null;
let inFlightFetchAssignedLots: Promise<void> | null = null;
let profileLastFetchedAt = 0;
let assignedLotsLastFetchedAt = 0;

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

const JWT_EMAIL_CLAIM_KEYS = [
  'email',
  'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress',
] as const;

const decodeJwtPayload = (token?: string | null): Record<string, unknown> | null => {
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
    return payload && typeof payload === 'object' ? payload : null;
  } catch {
    return null;
  }
};

/**
 * Trích xuất email từ payload của JWT accessToken.
 */
export const extractEmailFromJwt = (token?: string | null): string | null => {
  const payload = decodeJwtPayload(token);
  if (!payload) return null;
  for (const key of JWT_EMAIL_CLAIM_KEYS) {
    const val = payload[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return null;
};

/**
 * Trích xuất userId từ payload của JWT accessToken.
 */
export const extractUserIdFromJwt = (token?: string | null): string | null => {
  const payload = decodeJwtPayload(token);
  if (!payload) return null;
  for (const key of [
    'sub',
    'nameid',
    'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier',
    'userId',
    'uid',
  ]) {
    const val = payload[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return null;
};

/**
 * Trích xuất session ID (sid / sessionId) từ payload của JWT accessToken.
 */
export const extractSessionIdFromJwt = (token?: string | null): string | null => {
  const payload = decodeJwtPayload(token);
  if (!payload) return null;
  const sid = payload.sid ?? payload.sessionId;
  return typeof sid === 'string' && sid.trim() ? sid.trim() : null;
};

/**
 * Trả về email đầy đủ chưa bị che (không chứa '*'), ưu tiên ứng viên hợp lệ, sau đó JWT claim và email dự phòng.
 */
export const resolveUnmaskedEmail = (
  candidate?: string | null,
  fallbackEmail?: string | null,
  token?: string | null
): string | null => {
  if (typeof candidate === 'string' && candidate.trim() && !candidate.includes('*')) {
    return candidate.trim();
  }
  const jwtEmail = extractEmailFromJwt(token);
  if (jwtEmail && !jwtEmail.includes('*')) {
    return jwtEmail;
  }
  if (typeof fallbackEmail === 'string' && fallbackEmail.trim() && !fallbackEmail.includes('*')) {
    return fallbackEmail.trim();
  }
  return (typeof candidate === 'string' && candidate.trim())
    || (typeof fallbackEmail === 'string' && fallbackEmail.trim())
    || jwtEmail
    || null;
};

/**
 * Trích xuất vai trò từ payload của JWT (3 phần header.payload.signature).
 * Nếu token không phải JWT hợp lệ hoặc không chứa claim role (ví dụ token giả trong unit test), trả về null.
 */
export const extractRoleFromJwt = (token?: string | null): UserRole | null => {
  const payload = decodeJwtPayload(token);
  if (!payload) return null;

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

/** Trang mặc định sau đăng nhập theo vai trò. */
export const homePathForRole = (role?: string | null): string => {
  const lower = role?.toLowerCase();
  if (lower === 'admin') return '/admin';
  if (lower === 'manager') return '/manager';
  if (lower === 'staff') return '/check-in-out';
  if (lower === 'user') return '/';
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
  fetchProfile: (options?: { force?: boolean }) => Promise<void>;
  fetchAssignedLots: (options?: { force?: boolean }) => Promise<void>;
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
  let userId: string | null = savedLogin ? (extractUserIdFromJwt(savedAccessToken) || 'USR-001') : null;
  let role: UserRole = savedLogin ? resolveAuthenticatedRole(undefined, savedAccessToken) : 'guest';
  let avatarUrl: string | null = null;

  if (savedUser && savedLogin) {
    try {
      const parsed = JSON.parse(savedUser);
      if (parsed.email) email = resolveUnmaskedEmail(parsed.email, null, savedAccessToken);
      else email = resolveUnmaskedEmail(null, null, savedAccessToken);
      if (parsed.fullName) fullName = parsed.fullName;
      if (parsed.name) userName = parsed.name;
      else if (parsed.fullName) userName = parsed.fullName;
      else if (email) userName = email.split('@')[0];
      if (typeof parsed.phoneNumber === 'string') phoneNumber = parsed.phoneNumber;
      if (parsed.userId) userId = parsed.userId;
      role = resolveAuthenticatedRole(parsed.role || parsed.roleName, savedAccessToken);
      if (parsed.avatarUrl) avatarUrl = parsed.avatarUrl;

      if ((parsed.role !== role || (email && parsed.email !== email)) && typeof window !== 'undefined') {
        localStorage.setItem('spacein_user', JSON.stringify({ ...parsed, role, ...(email ? { email } : {}) }));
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

  fetchProfile: async (options) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('spacein_access_token') : null;
    if (!token) return;
    if (!options?.force && profileLastFetchedAt > 0 && Date.now() - profileLastFetchedAt < USER_FETCH_TTL_MS) {
      return;
    }
    if (inFlightFetchProfile) return inFlightFetchProfile;
    inFlightFetchProfile = (async () => {
      try {
        const res = await userService.getProfile();
        if (res.data) {
          profileLastFetchedAt = Date.now();
          const u = res.data as typeof res.data & { id?: string; userId?: string; role?: string; roleName?: string };
          const apiUserId = (u.userId || u.id || '').trim() || extractUserIdFromJwt(token);
          const rawRole = u.roleName || u.role;
          const targetRole = rawRole ? resolveAuthenticatedRole(rawRole, null) : undefined;
          let resolvedEmail = resolveUnmaskedEmail(u.email, null, token);
          if (typeof window !== 'undefined') {
            try {
              const cur = localStorage.getItem('spacein_user');
              const parsed = cur ? JSON.parse(cur) : {};
              resolvedEmail = resolveUnmaskedEmail(u.email, parsed.email, token);
              localStorage.setItem(
                'spacein_user',
                JSON.stringify({
                  ...parsed,
                  ...(apiUserId && (!parsed.userId || parsed.userId === 'USR-001') ? { userId: apiUserId } : {}),
                  email: resolvedEmail,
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
            userId:
              apiUserId && (!state.userId || state.userId === 'USR-001')
                ? apiUserId
                : state.userId,
            email: resolveUnmaskedEmail(resolvedEmail, state.email, token),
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
    })().finally(() => {
      inFlightFetchProfile = null;
    });
    return inFlightFetchProfile;
  },

  fetchAssignedLots: async (options) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('spacein_access_token') : null;
    if (!token) return;
    if (!options?.force && assignedLotsLastFetchedAt > 0 && Date.now() - assignedLotsLastFetchedAt < USER_FETCH_TTL_MS) {
      return;
    }
    if (inFlightFetchAssignedLots) return inFlightFetchAssignedLots;
    inFlightFetchAssignedLots = (async () => {
      try {
        const assignedRes = await staffAssignmentService.getMyAssignedLots();
        if (assignedRes.data?.assignedLots) {
          assignedLotsLastFetchedAt = Date.now();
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
    })().finally(() => {
      inFlightFetchAssignedLots = null;
    });
    return inFlightFetchAssignedLots;
  },

  login: (userData) => {
    purgeLegacyBookingDrafts();
    profileLastFetchedAt = 0;
    assignedLotsLastFetchedAt = 0;
    useParkingLotStore.getState().setActiveLot(null);
    useParkingLotStore.getState().setRememberedLotPath(null);
    useWalletStore.getState().reset();
    useNotificationStore.getState().reset();
    usePendingBookingStore?.getState?.()?.clearPendingBooking?.();
    vehicleService?.resetInMemoryVehicles?.();
    const resolvedEmail = resolveUnmaskedEmail(userData.email, null, userData.accessToken);
    const displayName = userData.fullName || userData.name || (resolvedEmail ? resolvedEmail.split('@')[0] : 'Khách hàng');
    const resolvedFullName = userData.fullName || userData.name || null;
    const targetRole = resolveAuthenticatedRole(userData.role || (userData as any).roleName, userData.accessToken);
    const resolvedUserId = userData.userId || extractUserIdFromJwt(userData.accessToken) || 'USR-001';
    const avatarUrl = userData.avatarUrl || null;

    if (typeof window !== 'undefined') {
      localStorage.setItem('spacein_is_logged_in', 'true');
      localStorage.setItem(
        'spacein_user',
        JSON.stringify({
          ...userData,
          email: resolvedEmail || userData.email || null,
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
      email: resolvedEmail,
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
    clearAllBookingDrafts();
    setStaffDemoBypassEnabled(false);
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
    profileLastFetchedAt = 0;
    assignedLotsLastFetchedAt = 0;
    useParkingLotStore.getState().setActiveLot(null);
    useParkingLotStore.getState().setRememberedLotPath(null);
    useWalletStore.getState().reset();
    useNotificationStore.getState().reset();
    usePendingBookingStore?.getState?.()?.clearPendingBooking?.();
    vehicleService?.resetInMemoryVehicles?.();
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
