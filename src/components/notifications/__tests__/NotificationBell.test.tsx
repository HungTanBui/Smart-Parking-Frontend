import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, fireEvent, within, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';
import { NotificationBell } from '../NotificationBell';
import { relativeTime } from '../notificationText';
import { NotificationListener } from '../NotificationListener';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useUserStore } from '@/stores/useUserStore';
import { notificationService, type NotificationDto } from '@/services/api/notification.service';
import {
  startNotificationHub,
  stopNotificationHub,
  type NotificationHubHandlers,
} from '@/services/realtime/notification-hub.service';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => ({
  ...(await vi.importActual<typeof import('react-router-dom')>('react-router-dom')),
  useNavigate: () => mockNavigate,
}));
vi.mock('sonner', () => ({ toast: { info: vi.fn(), error: vi.fn() } }));
vi.mock('@/services/api/notification.service', async () => ({
  ...(await vi.importActual<typeof import('@/services/api/notification.service')>('@/services/api/notification.service')),
  notificationService: { getUnreadCount: vi.fn(), list: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn() },
}));
vi.mock('@/services/realtime/notification-hub.service', () => ({
  startNotificationHub: vi.fn(),
  stopNotificationHub: vi.fn(),
}));

const svc = vi.mocked(notificationService);

const make = (id: string, over: Partial<NotificationDto> = {}): NotificationDto => ({
  id,
  category: 'Booking',
  title: `Tiêu đề ${id}`,
  body: `Nội dung ${id}`,
  linkUrl: null,
  isRead: false,
  createdAt: new Date().toISOString(),
  ...over,
});

const pushed = make('n9', { category: 'Session', title: 'Xe **51A-123.45** đã vào bãi', body: 'Bãi A, cổng 1' });

const page = (items: NotificationDto[], totalCount = items.length) => ({ items, page: 1, pageSize: 10, totalCount });

const renderBell = () =>
  render(
    <MemoryRouter>
      <NotificationBell />
    </MemoryRouter>
  );

const renderApp = () =>
  render(
    <MemoryRouter>
      <NotificationListener />
      <NotificationBell />
      <button type="button">outside</button>
    </MemoryRouter>
  );

const bell = (count: number) => screen.getByRole('button', { name: `Thông báo, ${count} chưa đọc` });

const openPanel = async (count = 0) => {
  fireEvent.click(bell(count));
  return screen.findByRole('dialog', { name: 'Thông báo' });
};

describe('NotificationBell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useNotificationStore.getState().reset();
    useUserStore.getState().logout();
    svc.getUnreadCount.mockResolvedValue(2);
    svc.list.mockResolvedValue(page([make('a'), make('b', { isRead: true, category: 'Payment' })]));
    svc.markRead.mockResolvedValue();
    svc.markAllRead.mockResolvedValue();
    vi.mocked(startNotificationHub).mockResolvedValue();
    vi.mocked(stopNotificationHub).mockResolvedValue();
  });

  it('badge_ShouldBeHiddenAtZero_ShowCount_AndCapAt99', () => {
    const { rerender } = renderBell();
    expect(bell(0).textContent).toBe('');
    expect(bell(0)).toHaveAttribute('aria-expanded', 'false');
    expect(bell(0)).toHaveAttribute('aria-haspopup', 'dialog');

    act(() => useNotificationStore.getState().setUnreadCount(7));
    rerender(
      <MemoryRouter>
        <NotificationBell />
      </MemoryRouter>
    );
    expect(bell(7)).toHaveTextContent('7');

    act(() => useNotificationStore.getState().setUnreadCount(150));
    expect(bell(150)).toHaveTextContent('99+');
  });

  it('open_ShouldFetchLatestTen_AndRenderItems', async () => {
    renderBell();
    const panel = await openPanel();

    expect(bell(0)).toHaveAttribute('aria-expanded', 'true');
    expect(bell(0)).toHaveAttribute('aria-controls', panel.id);
    expect(svc.list).toHaveBeenCalledWith({ page: 1, pageSize: 10 });
    const list = await within(panel).findByRole('list', { name: 'Thông báo mới nhất' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Chưa đọc: Tiêu đề a');
    expect(items[1]).not.toHaveTextContent('Chưa đọc');
    expect(items[1]).toHaveTextContent('Thanh toán');
    const textContent = items[0].querySelector('.flex.flex-col')!;
    expect(textContent.children[0]).toHaveClass('text-xs', 'font-medium');
    expect(textContent.children[1]).toHaveClass('text-xs', 'font-normal');
    expect(within(items[0]).getByText('Vừa xong').tagName).toBe('TIME');
    expect(within(panel).getByRole('link', { name: 'Xem tất cả thông báo' })).toHaveAttribute('href', '/profile?tab=notifications');
  });

  it('close_ShouldWorkOnBellClick_Escape_AndOutsideClick', async () => {
    renderApp();
    await openPanel();
    fireEvent.click(bell(0));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await openPanel();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(bell(0)).toHaveFocus();

    await openPanel();
    fireEvent.mouseDown(screen.getByRole('dialog'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole('button', { name: 'outside' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('actionableItem_ShouldBeLink_ThatMarksRead_AndClosesPanel', async () => {
    svc.list.mockResolvedValue(page([make('a', { linkUrl: '/history?booking=1' })]));
    useNotificationStore.getState().setUnreadCount(1);
    renderBell();
    const panel = await openPanel(1);

    const link = await within(panel).findByRole('link', { name: /Tiêu đề a/ });
    expect(link).toHaveAttribute('href', '/history?booking=1');
    fireEvent.click(link);

    await waitFor(() => expect(bell(0)).toBeInTheDocument());
    expect(svc.markRead).toHaveBeenCalledWith('a');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('informationalItem_ShouldOnlyMarkRead_AndKeepPanelOpen', async () => {
    useNotificationStore.getState().setUnreadCount(1);
    renderBell();
    const panel = await openPanel(1);

    const button = await within(panel).findByRole('button', { name: /Tiêu đề a.*Đánh dấu đã đọc/ });
    expect(within(panel).queryByRole('link', { name: /Tiêu đề a/ })).not.toBeInTheDocument();
    fireEvent.click(button);

    await waitFor(() => expect(button).toHaveAttribute('aria-disabled', 'true'));
    expect(svc.markRead).toHaveBeenCalledWith('a');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(bell(0)).toBeInTheDocument();

    fireEvent.click(button);
    expect(svc.markRead).toHaveBeenCalledTimes(1);
  });

  it('externalLink_ShouldBeInformational_AndToastWhenMarkFails', async () => {
    svc.list.mockResolvedValue(page([make('a', { linkUrl: '//evil.example' })]));
    svc.markRead.mockRejectedValue(new Error('down'));
    renderBell();
    const panel = await openPanel();

    expect(within(panel).queryByRole('link', { name: /Tiêu đề a/ })).not.toBeInTheDocument();
    fireEvent.click(await within(panel).findByRole('button', { name: /Tiêu đề a/ }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Không đánh dấu đã đọc được.'));
    expect(within(panel).getByRole('listitem')).toHaveTextContent('Chưa đọc');
  });

  it('expandToggle_ShouldSwitchBetweenCompactAndLargeList', async () => {
    renderBell();
    const panel = await openPanel();
    const toggle = within(panel).getByRole('button', { name: 'Phóng to danh sách thông báo' });
    const list = document.getElementById(toggle.getAttribute('aria-controls') as string)!;
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // the list never collapses to 0px; on very short viewports the whole panel scrolls instead
    // relative: sr-only spans in rows anchor to the list, not the scrolling panel
    expect(list).toHaveClass('relative', 'max-h-72', 'flex-1', 'min-h-16', 'overflow-y-auto');
    // panel fits short/landscape viewports and keeps the footer link outside the scrolling list
    expect(panel).toHaveClass('flex', 'flex-col', 'overflow-y-auto', 'md:max-h-[calc(100dvh_-_5rem)]');
    expect(list).not.toContainElement(within(panel).getByRole('link', { name: 'Xem tất cả thông báo' }));

    fireEvent.click(toggle);

    // the name stays fixed; only the state flips
    expect(toggle).toHaveAccessibleName('Phóng to danh sách thông báo');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(list).toHaveClass('max-h-[70vh]');
    expect(list).toHaveAttribute('data-lenis-prevent');
  });

  it('scrollToBottom_ShouldLoadNextPage_ThenShowEnd', async () => {
    const first = Array.from({ length: 10 }, (_, i) => make(`p1-${i}`, { isRead: true }));
    svc.list
      .mockResolvedValueOnce(page(first, 12))
      // p1-9 repeats because a live prepend shifted the pages; it must not show twice
      .mockResolvedValueOnce({ items: [make('p1-9', { isRead: true }), make('p2-0'), make('p2-1')], page: 2, pageSize: 10, totalCount: 12 });
    renderBell();
    const panel = await openPanel();
    await within(panel).findAllByRole('listitem');
    const list = document.getElementById(
      within(panel).getByRole('button', { name: 'Phóng to danh sách thông báo' }).getAttribute('aria-controls') as string
    )!;

    // not near the bottom yet: nothing loads
    Object.defineProperties(list, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 240 },
      scrollTop: { configurable: true, writable: true, value: 100 },
    });
    fireEvent.scroll(list);
    expect(svc.list).toHaveBeenCalledTimes(1);

    list.scrollTop = 740;
    fireEvent.scroll(list);
    fireEvent.scroll(list);
    expect(within(panel).getByRole('button', { name: 'Đang tải thêm…' })).toHaveAttribute('aria-busy', 'true');

    await waitFor(() => expect(within(panel).getByRole('status')).toHaveTextContent('Đã hết thông báo'));
    expect(within(panel).getByText('Đã hết thông báo', { selector: 'span' })).toBeInTheDocument();
    expect(svc.list).toHaveBeenCalledTimes(2);
    expect(svc.list).toHaveBeenLastCalledWith({ page: 2, pageSize: 10 });
    expect(within(panel).getAllByRole('listitem')).toHaveLength(12);
  });

  it('loadMoreButton_ShouldToastOnFailure_AndStayAvailable', async () => {
    svc.list.mockResolvedValueOnce(page([make('a')], 5)).mockRejectedValueOnce(new Error('down'));
    renderBell();
    const panel = await openPanel();

    fireEvent.click(await within(panel).findByRole('button', { name: 'Tải thêm' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Không tải thêm được thông báo.'));
    expect(within(panel).getByRole('button', { name: 'Tải thêm' })).toBeInTheDocument();
  });

  it('loadMoreButton_ShouldStayFocusable_ThenFocusFirstNewItem_AndAnnounce', async () => {
    let resolveNext: (v: ReturnType<typeof page>) => void = () => {};
    svc.list
      .mockResolvedValueOnce(page([make('a', { isRead: true })], 3))
      .mockReturnValueOnce(new Promise((res) => (resolveNext = res)));
    renderBell();
    const panel = await openPanel();
    const more = await within(panel).findByRole('button', { name: 'Tải thêm' });
    const status = within(panel).getByRole('status');
    expect(status).toBeEmptyDOMElement();
    more.focus();

    fireEvent.click(more);

    expect(more).toHaveTextContent('Đang tải thêm…');
    expect(more).toHaveAttribute('aria-disabled', 'true');
    expect(more).toHaveFocus();
    fireEvent.click(more);
    expect(svc.list).toHaveBeenCalledTimes(2);

    // focus must leave the button straight for the new item while it is still mounted, never via <body>
    const onFocusOut = vi.fn((e: FocusEvent) => e.relatedTarget);
    panel.addEventListener('focusout', onFocusOut);
    await act(async () => resolveNext(page([make('b'), make('c', { isRead: true })], 3)));

    const first = within(panel).getByRole('button', { name: /Tiêu đề b/ });
    expect(first).toHaveFocus();
    expect(onFocusOut).toHaveBeenCalledTimes(1);
    expect(onFocusOut.mock.results[0].value).toBe(first);
    expect(more).not.toBeInTheDocument();
    expect(status).toHaveTextContent('Đã hết thông báo');
  });

  it('loadMore_WhenMoreRemain_ShouldAnnounceCount', async () => {
    svc.list.mockResolvedValueOnce(page([make('a')], 5)).mockResolvedValueOnce(page([make('b'), make('c')], 5));
    renderBell();
    const panel = await openPanel();

    fireEvent.click(await within(panel).findByRole('button', { name: 'Tải thêm' }));

    await waitFor(() => expect(within(panel).getByRole('status')).toHaveTextContent('Đã tải thêm 2 thông báo'));
    expect(within(panel).getByRole('button', { name: 'Tải thêm' })).toBeInTheDocument();
  });

  it('loadMore_WhenOnlyDuplicatesArrive_ShouldFocusEndText', async () => {
    svc.list.mockResolvedValueOnce(page([make('a')], 2)).mockResolvedValueOnce(page([make('a')], 1));
    renderBell();
    const panel = await openPanel();
    const more = await within(panel).findByRole('button', { name: 'Tải thêm' });
    more.focus();

    const onFocusOut = vi.fn((e: FocusEvent) => e.relatedTarget);
    panel.addEventListener('focusout', onFocusOut);

    fireEvent.click(more);

    await waitFor(() => expect(within(panel).getByText('Đã hết thông báo', { selector: 'span' })).toHaveFocus());
    expect(onFocusOut).toHaveBeenCalledTimes(1);
    expect(onFocusOut.mock.results[0].value).toBe(within(panel).getByText('Đã hết thông báo', { selector: 'span' }));
    expect(more).not.toBeInTheDocument();
  });

  it('markAll_ShouldClearUnread_AndBeUnavailableWhenNothingUnread', async () => {
    useNotificationStore.getState().setUnreadCount(1);
    renderBell();
    const panel = await openPanel(1);
    await within(panel).findByRole('list');
    const markAll = within(panel).getByRole('button', { name: 'Đánh dấu đã đọc tất cả' });

    fireEvent.click(markAll);

    await waitFor(() => expect(bell(0)).toBeInTheDocument());
    expect(svc.markAllRead).toHaveBeenCalledTimes(1);
    expect(within(panel).queryByText(/Chưa đọc/)).not.toBeInTheDocument();
    expect(markAll).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(markAll);
    expect(svc.markAllRead).toHaveBeenCalledTimes(1);
  });

  it('markAll_ShouldToastOnFailure', async () => {
    svc.markAllRead.mockRejectedValue(new Error('down'));
    renderBell();
    const panel = await openPanel();
    await within(panel).findByRole('list');

    fireEvent.click(within(panel).getByRole('button', { name: 'Đánh dấu đã đọc tất cả' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Không đánh dấu đã đọc tất cả được.'));
  });

  it('shouldShowEmpty_AndErrorWithRetry', async () => {
    svc.list.mockResolvedValueOnce(page([]));
    renderBell();
    const panel = await openPanel();
    expect(await within(panel).findByText('Bạn chưa có thông báo nào')).toBeInTheDocument();
    expect(within(panel).getByText('Thông báo về đặt chỗ và xe ra vào sẽ hiện ở đây.')).toBeInTheDocument();
    fireEvent.click(bell(0));

    svc.list.mockRejectedValueOnce(new Error('down'));
    const again = await openPanel();
    expect(await within(again).findByRole('alert')).toHaveTextContent('Không tải được thông báo.');
    fireEvent.click(within(again).getByRole('button', { name: 'Thử lại' }));
    expect(await within(again).findAllByRole('listitem')).toHaveLength(2);
  });

  it('footerLink_ShouldClosePanel', async () => {
    renderBell();
    const panel = await openPanel();
    fireEvent.click(within(panel).getByRole('link', { name: 'Xem tất cả thông báo' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('withListener_ShouldLoadCount_PrependHubEvent_AndToastPlainText', async () => {
    useUserStore.getState().login({ name: 'A', role: 'user', accessToken: 'tok' });
    renderApp();
    await screen.findByRole('button', { name: 'Thông báo, 2 chưa đọc' });
    const panel = await openPanel(2);
    await within(panel).findByRole('list');
    const hubHandlers = vi.mocked(startNotificationHub).mock.calls[0][0] as NotificationHubHandlers;

    act(() => hubHandlers.onReceived(pushed));

    expect(bell(3)).toHaveTextContent('3');
    const items = within(panel).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('Xe 51A-123.45 đã vào bãi');
    expect(within(items[0]).getByText('51A-123.45').tagName).toBe('STRONG');
    expect(within(items[0]).getByText(/Gửi xe/)).toBeInTheDocument();
    expect(toast.info).toHaveBeenCalledWith('Xe 51A-123.45 đã vào bãi', { description: 'Bãi A, cổng 1' });

    // the same event again (e.g. re-render) must not duplicate
    act(() => hubHandlers.onReceived(pushed));
    expect(within(panel).getAllByRole('listitem')).toHaveLength(3);

    svc.getUnreadCount.mockResolvedValue(5);
    act(() => hubHandlers.onResync());
    expect(await screen.findByRole('button', { name: 'Thông báo, 5 chưa đọc' })).toBeInTheDocument();
  });

  it('onLogout_ShouldStopHubAndResetCount', async () => {
    useUserStore.getState().login({ name: 'A', role: 'user', accessToken: 'tok' });
    renderApp();
    await screen.findByRole('button', { name: 'Thông báo, 2 chưa đọc' });

    act(() => useUserStore.getState().logout());

    expect(stopNotificationHub).toHaveBeenCalled();
    expect(bell(0)).toBeInTheDocument();
  });

  it('whenCountFails_ShouldKeepZero', async () => {
    svc.getUnreadCount.mockRejectedValue(new Error('down'));
    useUserStore.getState().login({ name: 'A', role: 'user', accessToken: 'tok' });
    renderApp();

    await act(async () => {});
    expect(bell(0)).toBeInTheDocument();
  });
});

describe('relativeTime', () => {
  const now = Date.parse('2026-11-06T12:00:00Z');

  it('shouldFormatByUnit_AndKeepInvalidInput', () => {
    expect(relativeTime('2026-11-06T11:59:30Z', now)).toBe('Vừa xong');
    expect(relativeTime('2026-11-06T11:55:00Z', now)).toMatch(/5 phút/);
    expect(relativeTime('2026-11-06T09:00:00Z', now)).toMatch(/3 giờ/);
    expect(relativeTime('2026-11-04T12:00:00Z', now)).toMatch(/2 ngày|hôm kia/i);
    expect(relativeTime('2026-10-01T12:00:00Z', now)).toMatch(/1\/10/);
    expect(relativeTime('not-a-date', now)).toBe('not-a-date');
  });
});
