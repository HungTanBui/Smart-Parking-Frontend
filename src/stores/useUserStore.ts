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
  setUserId: (userId: string | null) => void;
  setRole: (role: UserRole) => void;
  setUserName: (userName: string) => void;
}

export const useUserStore = create<UserState>((set) => ({
  userId: 'USR-001',
  userName: 'Nguyễn Minh Anh',
  role: 'customer',
  setUserId: (userId) => set({ userId }),
  setRole: (role) => set({ role }),
  setUserName: (userName) => set({ userName }),
}));

