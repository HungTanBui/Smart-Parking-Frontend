import { create } from 'zustand';

interface UserState {
  userId: string | null;
  role: string | null;
  setUserId: (userId: string | null) => void;
  setRole: (role: string | null) => void;
}

export const useUserStore = create<UserState>((set) => ({
  userId: null,
  role: null,
  setUserId: (userId) => set({ userId }),
  setRole: (role) => set({ role }),
}));
