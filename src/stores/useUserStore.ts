import { create } from 'zustand';

export type UserRole = 'customer' | 'manager' | 'staff' | 'admin';

export const ROLE_LABELS: Record<UserRole, string> = {
  customer: 'Khách hàng',
  manager: 'Quản lý',
  staff: 'Nhân viên',
  admin: 'Admin',
};

interface UserState {
  userId: string | null;
  userName: string;
  role: UserRole;
  isLoggedIn: boolean;
  setUserId: (userId: string | null) => void;
  setRole: (role: UserRole) => void;
  setUserName: (userName: string) => void;
  setIsLoggedIn: (isLoggedIn: boolean) => void;
  login: (userData: { email?: string; name?: string; role?: UserRole }) => void;
  logout: () => void;
}

const savedLogin = typeof window !== 'undefined' && localStorage.getItem('spacein_is_logged_in') === 'true';
const savedUser = typeof window !== 'undefined' ? localStorage.getItem('spacein_user') : null;
let initialUserName = 'Nguyễn Minh Anh';
if (savedUser) {
  try {
    const parsed = JSON.parse(savedUser);
    if (parsed.name) initialUserName = parsed.name;
    else if (parsed.email) initialUserName = parsed.email.split('@')[0];
  } catch (e) {}
}

export const useUserStore = create<UserState>((set) => ({
  userId: savedLogin ? 'USR-001' : null,
  userName: savedLogin ? initialUserName : '',
  role: 'customer',
  isLoggedIn: savedLogin,
  setUserId: (userId) => set({ userId }),
  setRole: (role) => set({ role }),
  setUserName: (userName) => set({ userName }),
  setIsLoggedIn: (isLoggedIn) => set({ isLoggedIn }),
  login: (userData) => {
    const displayName = userData.name || (userData.email ? userData.email.split('@')[0] : 'Khách hàng');
    if (typeof window !== 'undefined') {
      localStorage.setItem('spacein_is_logged_in', 'true');
      localStorage.setItem('spacein_user', JSON.stringify({ ...userData, name: displayName }));
    }
    set({
      userId: 'USR-001',
      userName: displayName,
      role: userData.role || 'customer',
      isLoggedIn: true,
    });
  },
  logout: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('spacein_is_logged_in');
      localStorage.removeItem('spacein_user');
    }
    set({
      userId: null,
      userName: '',
      isLoggedIn: false,
    });
  },
}));

