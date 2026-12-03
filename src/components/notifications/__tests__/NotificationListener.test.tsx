import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { toast } from 'sonner';
import { NotificationListener } from '../NotificationListener';
import { useUserStore } from '@/stores/useUserStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { notificationService, type NotificationDto } from '@/services/api/notification.service';
import {
  startNotificationHub,
  stopNotificationHub,
  type NotificationHubHandlers,
} from '@/services/realtime/notification-hub.service';

vi.mock('sonner', () => ({
  toast: {
    info: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/services/api/notification.service', () => ({
  notificationService: {
    getUnreadCount: vi.fn(),
  },
}));

vi.mock('@/services/realtime/notification-hub.service', () => ({
  startNotificationHub: vi.fn(),
  stopNotificationHub: vi.fn(),
}));

const makeNotification = (over: Partial<NotificationDto> = {}): NotificationDto => ({
  id: 'n1',
  category: 'Booking',
  title: '**Đặt chỗ** thành công',
  body: 'Mã **BK-1** đã xác nhận',
  linkUrl: '/booking',
  isRead: false,
  createdAt: '2026-11-29T08:00:00Z',
  ...over,
});

describe('NotificationListener', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useNotificationStore.getState().reset();
    useUserStore.getState().logout();
    vi.mocked(notificationService.getUnreadCount).mockResolvedValue(3);
    vi.mocked(startNotificationHub).mockResolvedValue();
    vi.mocked(stopNotificationHub).mockResolvedValue();
  });

  it('whenLoggedOut_ResetsStoreAndDoesNotStartHub', () => {
    useNotificationStore.getState().setUnreadCount(5);

    const { container } = render(<NotificationListener />);

    expect(container).toBeEmptyDOMElement();
    expect(useNotificationStore.getState().unreadCount).toBe(0);
    expect(startNotificationHub).not.toHaveBeenCalled();
  });

  it('whenLoggedIn_UsesToastInfoForNormalAndToastErrorForHighPriority', async () => {
    useUserStore.getState().login({ name: 'User', role: 'user', accessToken: 'tok' });

    const { unmount } = render(<NotificationListener />);

    await act(async () => {});
    expect(useNotificationStore.getState().unreadCount).toBe(3);

    const handlers = vi.mocked(startNotificationHub).mock.calls[0][0] as NotificationHubHandlers;

    act(() => {
      handlers.onReceived(makeNotification({ id: 'n-normal', priority: 'Normal' }));
    });
    expect(toast.info).toHaveBeenCalledWith('Đặt chỗ thành công', { description: 'Mã BK-1 đã xác nhận' });
    expect(toast.error).not.toHaveBeenCalled();

    act(() => {
      handlers.onReceived(
        makeNotification({
          id: 'n-high',
          category: 'Violation',
          priority: 'High',
          title: 'Cảnh báo **quá giờ**',
          body: 'Vui lòng dời xe sang khu vực phạt',
        })
      );
    });
    expect(toast.error).toHaveBeenCalledWith('Cảnh báo quá giờ', {
      description: 'Vui lòng dời xe sang khu vực phạt',
    });
    expect(toast.warning).not.toHaveBeenCalled();

    vi.mocked(notificationService.getUnreadCount).mockResolvedValueOnce(7);
    act(() => {
      handlers.onResync();
    });
    await act(async () => {});
    expect(useNotificationStore.getState().unreadCount).toBe(7);

    unmount();
    expect(stopNotificationHub).toHaveBeenCalledTimes(1);
  });

  it('ignoresUnreadCountErrorsGracefully', async () => {
    vi.mocked(notificationService.getUnreadCount).mockRejectedValueOnce(new Error('network'));
    useUserStore.getState().login({ name: 'User', role: 'user', accessToken: 'tok' });

    render(<NotificationListener />);
    await act(async () => {});

    expect(useNotificationStore.getState().unreadCount).toBe(0);
  });
});
