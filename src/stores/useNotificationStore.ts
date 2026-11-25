import { create } from 'zustand';
import type { NotificationDto } from '@/services/api/notification.service';

interface NotificationState {
  unreadCount: number;
  /** Latest notification pushed by the hub, so an open list can prepend it. */
  lastReceived: NotificationDto | null;
  setUnreadCount: (count: number) => void;
  received: (notification: NotificationDto) => void;
  markedRead: () => void;
  reset: () => void;
}

export const useNotificationStore = create<NotificationState>((set) => ({
  unreadCount: 0,
  lastReceived: null,
  setUnreadCount: (count) => set({ unreadCount: Math.max(0, count) }),
  received: (notification) =>
    set((state) => ({
      lastReceived: notification,
      unreadCount: state.unreadCount + (notification.isRead ? 0 : 1),
    })),
  markedRead: () => set((state) => ({ unreadCount: Math.max(0, state.unreadCount - 1) })),
  reset: () => set({ unreadCount: 0, lastReceived: null }),
}));
