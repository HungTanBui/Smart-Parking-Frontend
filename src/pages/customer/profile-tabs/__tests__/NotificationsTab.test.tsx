import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';
import { NotificationsTab } from '../NotificationsTab';
import { notificationService, type NotificationDto } from '@/services/api/notification.service';
import { subscribeWebPush, unsubscribeWebPush } from '@/services/realtime/web-push.service';
import { useNotificationStore } from '@/stores/useNotificationStore';

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('@/services/api/notification.service', async () => ({
  ...(await vi.importActual<typeof import('@/services/api/notification.service')>('@/services/api/notification.service')),
  notificationService: {
    list: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
    getPreferences: vi.fn(),
    updatePreferences: vi.fn(),
    getPushConfig: vi.fn(),
    registerPushDevice: vi.fn(),
    unregisterPushDevice: vi.fn(),
  },
}));
vi.mock('@/services/realtime/web-push.service', () => ({
  subscribeWebPush: vi.fn(),
  unsubscribeWebPush: vi.fn(),
}));

const svc = vi.mocked(notificationService);
const pushSvc = {
  subscribeWebPush: vi.mocked(subscribeWebPush),
  unsubscribeWebPush: vi.mocked(unsubscribeWebPush),
};

const make = (id: string, over: Partial<NotificationDto> = {}): NotificationDto => ({
  id,
  category: 'Booking',
  title: `Tiêu đề ${id}`,
  body: `Nội dung ${id}`,
  linkUrl: null,
  isRead: false,
  createdAt: '2026-11-06T08:00:00Z',
  ...over,
});

const page = (items: NotificationDto[], totalCount = items.length) => ({ items, page: 1, pageSize: 20, totalCount });

const renderTab = (isActive = true) =>
  render(
    <MemoryRouter>
      <NotificationsTab isActive={isActive} />
    </MemoryRouter>
  );

describe('NotificationsTab', () => {
  beforeEach(() => {
    useNotificationStore.getState().reset();
    svc.list.mockResolvedValue(page([]));
    svc.getPreferences.mockResolvedValue({ emailEnabled: true, pushEnabled: true });
    svc.getPushConfig.mockResolvedValue({ webPushEnabled: true, vapidPublicKey: 'VAPID-KEY' });
    svc.registerPushDevice.mockResolvedValue(null);
    svc.unregisterPushDevice.mockResolvedValue();
    pushSvc.subscribeWebPush.mockResolvedValue({
      endpoint: 'https://push.example/1',
      p256dh: 'p256dh-val',
      auth: 'auth-val',
    });
    pushSvc.unsubscribeWebPush.mockResolvedValue('https://push.example/1');
    svc.markRead.mockResolvedValue();
    svc.markAllRead.mockResolvedValue();
  });

  it('whenInactive_ShouldRenderNothingAndNotFetch', () => {
    const { container } = renderTab(false);
    expect(container).toBeEmptyDOMElement();
    expect(svc.list).not.toHaveBeenCalled();
  });

  it('shouldShowLoadingStatus_ThenEmptyState', async () => {
    renderTab();

    expect(screen.getByText('Đang tải thông báo…')).toHaveAttribute('role', 'status');
    expect(await screen.findByText('Bạn chưa có thông báo nào.')).toBeInTheDocument();
    expect(screen.getByText('Thông báo về đặt chỗ và xe ra vào sẽ hiện ở đây.')).toBeInTheDocument();
    const markAll = screen.getByRole('button', { name: 'Đánh dấu đã đọc tất cả' });
    expect(markAll).toHaveAttribute('aria-disabled', 'true');
    expect(markAll).toHaveAccessibleDescription('Không có thông báo chưa đọc');
    fireEvent.click(markAll);
    expect(svc.markAllRead).not.toHaveBeenCalled();
    expect(screen.queryByText('UNIMPLEMENTED')).not.toBeInTheDocument();
  });

  it('shouldListNotifications_WithUnreadText_CategoryAndTime', async () => {
    svc.list.mockResolvedValue(page([make('1'), make('2', { isRead: true, category: 'Payment', createdAt: 'bad-date' })]));
    renderTab();

    const list = await screen.findByRole('list', { name: 'Danh sách thông báo' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Chưa đọc: Tiêu đề 1');
    expect(items[1]).not.toHaveTextContent('Chưa đọc');
    expect(items[1]).toHaveTextContent('Thanh toán');
    expect(items[0].querySelector('time')).toHaveAttribute('dateTime', '2026-11-06T08:00:00Z');
    expect(items[1].querySelector('time')).toHaveTextContent('bad-date');
  });

  it('actionableItem_ShouldBeLinkToItsPage_AndMarkReadOnClick', async () => {
    useNotificationStore.getState().setUnreadCount(1);
    svc.list.mockResolvedValue(page([make('1', { linkUrl: '/booking' })]));
    renderTab();

    const link = await screen.findByRole('link', { name: /Tiêu đề 1/ });
    expect(link).toHaveAttribute('href', '/booking');
    expect(link).toHaveTextContent('Cần thao tác');
    fireEvent.click(link);

    await waitFor(() => expect(useNotificationStore.getState().unreadCount).toBe(0));
    expect(svc.markRead).toHaveBeenCalledWith('1');
    expect(screen.getByRole('listitem')).not.toHaveTextContent('Chưa đọc');
  });

  it('informationalItem_ShouldBeMarkReadButton_WithoutLink', async () => {
    svc.list.mockResolvedValue(page([make('1')]));
    renderTab();

    const button = await screen.findByRole('button', { name: /Tiêu đề 1.*Đánh dấu đã đọc/ });
    expect(screen.queryByRole('link', { name: /Tiêu đề 1/ })).not.toBeInTheDocument();
    fireEvent.click(button);

    await waitFor(() => expect(svc.markRead).toHaveBeenCalledWith('1'));
    expect(button).toHaveAttribute('aria-disabled', 'true');
  });

  it('readItem_WithExternalLink_ShouldBeInformational_AndNotMarkAgain', async () => {
    svc.list.mockResolvedValue(page([make('1', { isRead: true, linkUrl: '//evil.example' })]));
    renderTab();

    const button = await screen.findByRole('button', { name: /Tiêu đề 1/ });
    expect(screen.queryByRole('link', { name: /Tiêu đề 1/ })).not.toBeInTheDocument();
    fireEvent.click(button);

    await act(async () => {});
    expect(svc.markRead).not.toHaveBeenCalled();
  });

  it('markReadFailure_ShouldToastError_AndKeepUnread', async () => {
    svc.markRead.mockRejectedValue(new Error('Không tìm thấy'));
    svc.list.mockResolvedValue(page([make('1')]));
    renderTab();

    fireEvent.click(await screen.findByRole('button', { name: /Tiêu đề 1/ }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Không tìm thấy'));
    expect(screen.getByRole('listitem')).toHaveTextContent('Chưa đọc');
  });

  it('markAll_ShouldMarkEveryItem_AndZeroTheCount', async () => {
    useNotificationStore.getState().setUnreadCount(2);
    svc.list.mockResolvedValue(page([make('1'), make('2')]));
    renderTab();
    await screen.findByRole('list');

    const markAll = screen.getByRole('button', { name: 'Đánh dấu đã đọc tất cả' });
    expect(markAll).toHaveAttribute('aria-disabled', 'false');
    expect(screen.queryByText('Không có thông báo chưa đọc')).not.toBeInTheDocument();
    markAll.focus();
    fireEvent.click(markAll);
    fireEvent.click(markAll);

    await waitFor(() => expect(markAll).toHaveAttribute('aria-disabled', 'true'));
    // Focus must survive completion (WCAG 2.4.3); a native disabled button would drop it to <body>
    expect(markAll).toHaveFocus();
    expect(markAll).toBeEnabled();
    expect(markAll).toHaveAccessibleDescription('Không có thông báo chưa đọc');
    expect(svc.markAllRead).toHaveBeenCalledTimes(1);
    expect(useNotificationStore.getState().unreadCount).toBe(0);
    expect(screen.getByRole('list')).not.toHaveTextContent('Chưa đọc');
  });

  it('markAllFailure_ShouldToastFallbackMessage', async () => {
    svc.markAllRead.mockRejectedValue('boom');
    svc.list.mockResolvedValue(page([make('1')]));
    renderTab();
    await screen.findByRole('list');

    fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu đã đọc tất cả' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Không đánh dấu đã đọc tất cả được.'));
    expect(screen.getByRole('listitem')).toHaveTextContent('Chưa đọc');
  });

  it('loadError_ShouldShowAlert_AndRetry', async () => {
    svc.list.mockRejectedValueOnce(new Error('Không thể kết nối')).mockResolvedValueOnce(page([make('1')]));
    renderTab();

    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể kết nối');
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByRole('list')).toBeInTheDocument();
  });

  it('loadError_WithoutMessage_ShouldUseFallback', async () => {
    svc.list.mockRejectedValue({});
    renderTab();
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được thông báo.');
  });

  it('loadMore_ShouldAppendNextPage_AndHideWhenComplete', async () => {
    svc.list
      .mockResolvedValueOnce(page([make('1')], 2))
      .mockResolvedValueOnce({ items: [make('1'), make('2')], page: 2, pageSize: 20, totalCount: 2 });
    renderTab();

    const more = await screen.findByRole('button', { name: 'Tải thêm' });
    more.focus();
    fireEvent.click(more);

    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
    expect(svc.list).toHaveBeenLastCalledWith({ page: 2, pageSize: 20 });
    expect(screen.queryByRole('button', { name: 'Tải thêm' })).not.toBeInTheDocument();
    // focus moves to the first new item instead of dropping to <body>
    expect(screen.getByRole('button', { name: /Tiêu đề 2/ })).toHaveFocus();
    expect(screen.getAllByRole('status').some((s) => s.textContent === 'Đã hết thông báo')).toBe(true);
  });

  it('loadMore_WhileLoading_ShouldStayFocusedAndBusy_ThenAnnounceCount', async () => {
    let resolveNext: (v: ReturnType<typeof page>) => void = () => {};
    svc.list.mockResolvedValueOnce(page([make('1')], 5)).mockReturnValueOnce(new Promise((res) => (resolveNext = res)));
    renderTab();
    const more = await screen.findByRole('button', { name: 'Tải thêm' });
    more.focus();

    fireEvent.click(more);

    expect(more).toHaveTextContent('Đang tải thêm…');
    expect(more).toHaveAttribute('aria-busy', 'true');
    expect(more).toHaveAttribute('aria-disabled', 'true');
    expect(more).toHaveFocus();
    fireEvent.click(more);
    expect(svc.list).toHaveBeenCalledTimes(2);

    await act(async () => resolveNext(page([make('2'), make('3')], 5)));
    expect(screen.getAllByRole('status').some((s) => s.textContent === 'Đã tải thêm 2 thông báo')).toBe(true);
    expect(screen.getByRole('button', { name: /Tiêu đề 2/ })).toHaveFocus();
  });

  it('loadMoreFailure_ShouldToastError', async () => {
    svc.list.mockResolvedValueOnce(page([make('1')], 5)).mockRejectedValueOnce(new Error('x'));
    renderTab();

    fireEvent.click(await screen.findByRole('button', { name: 'Tải thêm' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('x'));
    expect(screen.getByRole('button', { name: 'Tải thêm' })).not.toHaveAttribute('aria-disabled');
  });

  it('hubPush_ShouldPrependNewNotificationOnce', async () => {
    svc.list.mockResolvedValue(page([make('1')]));
    renderTab();
    await screen.findByRole('list');

    act(() => useNotificationStore.getState().received(make('9', { title: 'Mới' })));
    act(() => useNotificationStore.getState().received(make('1')));

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Mới');
  });

  it('hubPush_WhileLoading_ShouldPrependOnceAfterLoad', async () => {
    let resolve!: (v: ReturnType<typeof page>) => void;
    svc.list.mockReturnValue(new Promise((r) => (resolve = r)));
    renderTab();

    act(() => useNotificationStore.getState().received(make('9', { title: 'Mới' })));
    await act(async () => resolve(page([make('1')])));

    const items = await screen.findAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Mới');
  });

  it('reopenTab_WhileLoading_ShouldFetchOnce', async () => {
    svc.list.mockReturnValue(new Promise(() => {}));
    const view = renderTab();
    const rerenderTab = (isActive: boolean) =>
      view.rerender(
        <MemoryRouter>
          <NotificationsTab isActive={isActive} />
        </MemoryRouter>
      );

    rerenderTab(false);
    rerenderTab(true);

    await waitFor(() => expect(svc.list).toHaveBeenCalledTimes(1));
    expect(svc.getPreferences).toHaveBeenCalledTimes(1);
  });

  describe('email preference switch', () => {
    it('shouldExposeSwitchRole_InsideFieldset_AndToggle', async () => {
      svc.updatePreferences.mockResolvedValue({ emailEnabled: false, pushEnabled: true });
      renderTab();

      const group = screen.getByRole('group', { name: 'Kênh nhận thông báo' });
      const toggle = within(group).getByRole('switch', { name: 'Email' });
      const emailRow = toggle.closest('div.flex.items-center.justify-between') as HTMLElement;
      await waitFor(() => expect(toggle).toBeEnabled());
      expect(toggle).toHaveAttribute('aria-checked', 'true');
      expect(within(emailRow).getByText('Đang bật')).toBeVisible();
      expect(toggle).toHaveAccessibleDescription(/email của bạn/);
      // A native <button> gets Enter/Space activation and tab focus from the browser
      expect(toggle.tagName).toBe('BUTTON');
      toggle.focus();
      expect(toggle).toHaveFocus();

      fireEvent.click(toggle);

      await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
      expect(within(emailRow).getByText('Đang tắt')).toBeVisible();
      expect(svc.updatePreferences).toHaveBeenCalledWith({ emailEnabled: false, pushEnabled: true });
      expect(within(group).getByRole('status')).toHaveTextContent('Đã lưu: tắt thông báo qua email.');
      expect(screen.queryByText(/Khuyến mãi/)).not.toBeInTheDocument();
    });

    it('turningOn_ShouldAnnounceSaved', async () => {
      svc.getPreferences.mockResolvedValue({ emailEnabled: false, pushEnabled: false });
      svc.updatePreferences.mockResolvedValue({ emailEnabled: true });
      renderTab();
      const toggle = screen.getByRole('switch', { name: 'Email' });
      await waitFor(() => expect(toggle).toBeEnabled());

      fireEvent.click(toggle);

      await waitFor(() => expect(screen.getByText('Đã lưu: bật thông báo qua email.')).toBeInTheDocument());
      expect(toggle).toHaveAttribute('aria-checked', 'true');
      expect(svc.updatePreferences).toHaveBeenCalledWith({ emailEnabled: true, pushEnabled: false });
    });

    it('saveFailure_ShouldRevert_AndAnnounceSpecificError', async () => {
      svc.updatePreferences.mockRejectedValue(new Error('Lỗi máy chủ (500)'));
      renderTab();
      const toggle = screen.getByRole('switch', { name: 'Email' });
      await waitFor(() => expect(toggle).toBeEnabled());

      fireEvent.click(toggle);

      const status = within(screen.getByRole('group', { name: 'Kênh nhận thông báo' })).getByRole('status');
      await waitFor(() => expect(status).toHaveTextContent('Chưa lưu được cài đặt email. Vui lòng thử lại.'));
      expect(status).toHaveClass('text-rose-700');
      expect(status.querySelector('svg[aria-hidden="true"]')).toBeInTheDocument();
      expect(toggle).toHaveAttribute('aria-checked', 'true');
    });

    it('whileSaving_ShouldKeepFocus_MarkBusy_AndIgnoreRepeatPresses', async () => {
      let resolveSave: (v: { emailEnabled: boolean }) => void = () => {};
      svc.updatePreferences.mockReturnValue(new Promise((res) => (resolveSave = res)));
      renderTab();
      const toggle = screen.getByRole('switch', { name: 'Email' });
      await waitFor(() => expect(toggle).toBeEnabled());
      toggle.focus();

      fireEvent.click(toggle);

      expect(toggle).toHaveAttribute('aria-busy', 'true');
      expect(toggle).toHaveAttribute('aria-disabled', 'true');
      expect(toggle).toBeEnabled();
      expect(toggle).toHaveFocus();
      fireEvent.click(toggle);
      expect(svc.updatePreferences).toHaveBeenCalledTimes(1);

      await act(async () => resolveSave({ emailEnabled: false }));
      expect(toggle).not.toHaveAttribute('aria-busy');
      expect(toggle).toHaveFocus();
    });

    it('loadFailure_ShouldKeepSwitchDisabled_AndExplain', async () => {
      svc.getPreferences.mockRejectedValue(new Error('down'));
      renderTab();

      expect(await screen.findByText('Không tải được cài đặt kênh thông báo.')).toBeInTheDocument();
      const toggle = screen.getByRole('switch', { name: 'Email' });
      expect(toggle).toBeDisabled();
      expect(toggle).toHaveAttribute('aria-checked', 'false');
      const pushToggle = screen.getByRole('switch', { name: /Thông báo đẩy trên thiết bị/ });
      expect(pushToggle).toBeDisabled();
      expect(pushToggle).toHaveAttribute('aria-checked', 'false');
    });
  });

  describe('web push preference switch', () => {
    it('turningOff_ShouldUnsubscribeUnregisterAndSave', async () => {
      svc.updatePreferences.mockResolvedValue({ emailEnabled: true, pushEnabled: false });
      renderTab();

      const group = screen.getByRole('group', { name: 'Kênh nhận thông báo' });
      const toggle = within(group).getByRole('switch', { name: /Thông báo đẩy trên thiết bị/ });
      const pushRow = toggle.closest('div.flex.items-center.justify-between') as HTMLElement;
      await waitFor(() => expect(toggle).toBeEnabled());
      expect(toggle).toHaveAttribute('aria-checked', 'true');
      expect(within(pushRow).getByText('Đang bật')).toBeVisible();

      fireEvent.click(toggle);

      await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
      expect(within(pushRow).getByText('Đang tắt')).toBeVisible();
      expect(pushSvc.unsubscribeWebPush).toHaveBeenCalledTimes(1);
      expect(svc.unregisterPushDevice).toHaveBeenCalledWith('https://push.example/1');
      expect(svc.updatePreferences).toHaveBeenCalledWith({ emailEnabled: true, pushEnabled: false });
      expect(within(group).getByRole('status')).toHaveTextContent('Đã lưu: tắt thông báo đẩy trên thiết bị.');
    });

    it('turningOff_WhenUnsubscribeReturnsNullOrRejects_ShouldStillUpdatePreferences', async () => {
      pushSvc.unsubscribeWebPush.mockRejectedValueOnce(new Error('sw fail'));
      svc.updatePreferences.mockResolvedValue({ emailEnabled: true });
      renderTab();

      const toggle = screen.getByRole('switch', { name: /Thông báo đẩy trên thiết bị/ });
      await waitFor(() => expect(toggle).toBeEnabled());

      fireEvent.click(toggle);

      await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
      expect(svc.unregisterPushDevice).not.toHaveBeenCalled();
      expect(svc.updatePreferences).toHaveBeenCalledWith({ emailEnabled: true, pushEnabled: false });
    });

    it('turningOn_WithVapidConfig_ShouldSubscribeRegisterAndSave', async () => {
      svc.getPreferences.mockResolvedValue({ emailEnabled: true, pushEnabled: false });
      svc.updatePreferences.mockResolvedValue({ emailEnabled: true, pushEnabled: true });
      renderTab();

      const toggle = screen.getByRole('switch', { name: /Thông báo đẩy trên thiết bị/ });
      await waitFor(() => expect(toggle).toBeEnabled());

      fireEvent.click(toggle);

      await waitFor(() =>
        expect(screen.getByText('Đã lưu: bật thông báo đẩy trên thiết bị.')).toBeInTheDocument()
      );
      expect(svc.getPushConfig).toHaveBeenCalledTimes(1);
      expect(pushSvc.subscribeWebPush).toHaveBeenCalledWith('VAPID-KEY');
      expect(svc.registerPushDevice).toHaveBeenCalledWith(
        expect.objectContaining({
          platform: 'WebPush',
          endpointOrToken: 'https://push.example/1',
          p256dh: 'p256dh-val',
          auth: 'auth-val',
        })
      );
      expect(svc.updatePreferences).toHaveBeenCalledWith({ emailEnabled: true, pushEnabled: true });
      expect(toggle).toHaveAttribute('aria-checked', 'true');
    });

    it('turningOn_WhenServerDisabledWebPush_ShouldSavePreferenceGracefully', async () => {
      svc.getPreferences.mockResolvedValue({ emailEnabled: true, pushEnabled: false });
      svc.getPushConfig.mockResolvedValue({ webPushEnabled: false, vapidPublicKey: null });
      svc.updatePreferences.mockResolvedValue({ emailEnabled: true });
      renderTab();

      const toggle = screen.getByRole('switch', { name: /Thông báo đẩy trên thiết bị/ });
      await waitFor(() => expect(toggle).toBeEnabled());

      fireEvent.click(toggle);

      await waitFor(() =>
        expect(
          screen.getByText('Đã lưu: bật tùy chọn thông báo đẩy (máy chủ chưa kích hoạt Web Push).')
        ).toBeInTheDocument()
      );
      expect(pushSvc.subscribeWebPush).not.toHaveBeenCalled();
      expect(svc.registerPushDevice).not.toHaveBeenCalled();
      expect(toggle).toHaveAttribute('aria-checked', 'true');
    });

    it('turningOn_WhenPermissionDenied_ShouldRollbackAndShowFriendlyError', async () => {
      svc.getPreferences.mockResolvedValue({ emailEnabled: true, pushEnabled: false });
      pushSvc.subscribeWebPush.mockRejectedValue(
        new Error('Bạn chưa cấp quyền hiển thị thông báo trên trình duyệt. Vui lòng cho phép trong cài đặt trình duyệt.')
      );
      renderTab();

      const toggle = screen.getByRole('switch', { name: /Thông báo đẩy trên thiết bị/ });
      await waitFor(() => expect(toggle).toBeEnabled());

      fireEvent.click(toggle);

      const status = within(screen.getByRole('group', { name: 'Kênh nhận thông báo' })).getByRole('status');
      await waitFor(() => expect(status).toHaveTextContent(/chưa cấp quyền hiển thị thông báo/));
      expect(toggle).toHaveAttribute('aria-checked', 'false');
      expect(svc.updatePreferences).not.toHaveBeenCalled();
    });

    it('turningOff_WhenSaveFailsWithNonError_ShouldRollbackAndShowFallback', async () => {
      svc.updatePreferences.mockRejectedValue('boom');
      renderTab();

      const toggle = screen.getByRole('switch', { name: /Thông báo đẩy trên thiết bị/ });
      await waitFor(() => expect(toggle).toBeEnabled());

      fireEvent.click(toggle);

      const status = within(screen.getByRole('group', { name: 'Kênh nhận thông báo' })).getByRole('status');
      await waitFor(() =>
        expect(status).toHaveTextContent('Chưa lưu được cài đặt thông báo đẩy. Vui lòng thử lại.')
      );
      expect(toggle).toHaveAttribute('aria-checked', 'true');
    });

    it('whileSavingPush_ShouldMarkBusyAndIgnoreRepeatClicks', async () => {
      let resolveSave: (v: { emailEnabled: boolean; pushEnabled: boolean }) => void = () => {};
      svc.updatePreferences.mockReturnValue(new Promise((res) => (resolveSave = res)));
      renderTab();

      const toggle = screen.getByRole('switch', { name: /Thông báo đẩy trên thiết bị/ });
      await waitFor(() => expect(toggle).toBeEnabled());
      toggle.focus();

      fireEvent.click(toggle);
      await waitFor(() => expect(toggle).toHaveAttribute('aria-busy', 'true'));
      expect(toggle).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(toggle);
      expect(svc.updatePreferences).toHaveBeenCalledTimes(1);

      await act(async () => resolveSave({ emailEnabled: true, pushEnabled: false }));
      expect(toggle).not.toHaveAttribute('aria-busy');
    });
  });
});
