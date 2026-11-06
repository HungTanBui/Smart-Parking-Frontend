import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';
import { NotificationBell } from '../NotificationBell';
import { NotificationListener } from '../NotificationListener';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useUserStore } from '@/stores/useUserStore';
import { notificationService } from '@/services/api/notification.service';
import {
  startNotificationHub,
  stopNotificationHub,
  type NotificationHubHandlers,
} from '@/services/realtime/notification-hub.service';

vi.mock('sonner', () => ({ toast: { info: vi.fn() } }));
vi.mock('@/services/api/notification.service', () => ({
  notificationService: { getUnreadCount: vi.fn() },
}));
vi.mock('@/services/realtime/notification-hub.service', () => ({
  startNotificationHub: vi.fn(),
  stopNotificationHub: vi.fn(),
}));

const pushed = {
  id: 'n9',
  category: 'Session' as const,
  title: 'Xe đã vào bãi',
  body: 'Bãi A, cổng 1',
  isRead: false,
  createdAt: '2026-11-06T08:00:00Z',
};

const renderApp = () =>
  render(
    <MemoryRouter>
      <NotificationListener />
      <NotificationBell />
    </MemoryRouter>
  );

describe('NotificationBell + NotificationListener', () => {
  beforeEach(() => {
    useNotificationStore.getState().reset();
    useUserStore.getState().logout();
    vi.mocked(notificationService.getUnreadCount).mockResolvedValue(2);
    vi.mocked(startNotificationHub).mockResolvedValue();
    vi.mocked(stopNotificationHub).mockResolvedValue();
  });

  it('bell_ShouldLinkToNotificationsTab_AndHideBadgeWhenZero', () => {
    render(
      <MemoryRouter>
        <NotificationBell />
      </MemoryRouter>
    );

    const link = screen.getByRole('link', { name: 'Thông báo, 0 chưa đọc' });
    expect(link).toHaveAttribute('href', '/profile?tab=notifications');
    expect(link.textContent).toBe('');
  });

  it('bell_ShouldCapBadgeAt99', () => {
    useNotificationStore.getState().setUnreadCount(150);
    render(
      <MemoryRouter>
        <NotificationBell />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Thông báo, 150 chưa đọc' })).toHaveTextContent('99+');
  });

  it('whenLoggedIn_ShouldLoadCount_AndUpdateOnHubEvent_WithToast', async () => {
    // Arrange
    useUserStore.getState().login({ name: 'A', role: 'user', accessToken: 'tok' });
    renderApp();
    expect(await screen.findByRole('link', { name: 'Thông báo, 2 chưa đọc' })).toBeInTheDocument();
    const hubHandlers = vi.mocked(startNotificationHub).mock.calls[0][0] as NotificationHubHandlers;

    // Act
    act(() => hubHandlers.onReceived(pushed));

    // Assert
    expect(screen.getByRole('link', { name: 'Thông báo, 3 chưa đọc' })).toHaveTextContent('3');
    expect(toast.info).toHaveBeenCalledWith('Xe đã vào bãi', { description: 'Bãi A, cổng 1' });

    vi.mocked(notificationService.getUnreadCount).mockResolvedValue(5);
    act(() => hubHandlers.onResync());
    expect(await screen.findByRole('link', { name: 'Thông báo, 5 chưa đọc' })).toBeInTheDocument();
  });

  it('onLogout_ShouldStopHubAndResetCount', async () => {
    useUserStore.getState().login({ name: 'A', role: 'user', accessToken: 'tok' });
    renderApp();
    await screen.findByRole('link', { name: 'Thông báo, 2 chưa đọc' });

    act(() => useUserStore.getState().logout());

    expect(stopNotificationHub).toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Thông báo, 0 chưa đọc' })).toBeInTheDocument();
  });

  it('whenCountFails_ShouldKeepZero', async () => {
    vi.mocked(notificationService.getUnreadCount).mockRejectedValue(new Error('down'));
    useUserStore.getState().login({ name: 'A', role: 'user', accessToken: 'tok' });
    renderApp();

    await act(async () => {});
    expect(screen.getByRole('link', { name: 'Thông báo, 0 chưa đọc' })).toBeInTheDocument();
  });
});
