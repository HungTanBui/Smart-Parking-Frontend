import { describe, it, expect, beforeEach } from 'vitest';
import { useNotificationStore } from '../useNotificationStore';

const notification = (isRead = false) => ({
  id: 'n1',
  category: 'Payment' as const,
  title: 't',
  body: 'b',
  isRead,
  createdAt: '2026-11-06T08:00:00Z',
});

describe('useNotificationStore', () => {
  beforeEach(() => useNotificationStore.getState().reset());

  it('received_ShouldCountOnlyUnreadAndKeepLatest', () => {
    const s = useNotificationStore.getState();
    s.received(notification());
    s.received(notification(true));

    expect(useNotificationStore.getState().unreadCount).toBe(1);
    expect(useNotificationStore.getState().lastReceived?.isRead).toBe(true);
  });

  it('markedRead_AndSetUnreadCount_ShouldNeverGoBelowZero', () => {
    const s = useNotificationStore.getState();
    s.markedRead();
    expect(useNotificationStore.getState().unreadCount).toBe(0);
    s.setUnreadCount(-3);
    expect(useNotificationStore.getState().unreadCount).toBe(0);
    s.setUnreadCount(2);
    s.markedRead();
    expect(useNotificationStore.getState().unreadCount).toBe(1);
  });

  it('reset_ShouldClearState', () => {
    const s = useNotificationStore.getState();
    s.received(notification());
    s.reset();
    expect(useNotificationStore.getState()).toMatchObject({ unreadCount: 0, lastReceived: null });
  });
});
