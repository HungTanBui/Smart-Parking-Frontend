import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Bell, Maximize2, Minimize2 } from 'lucide-react';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { notificationService, isInternalLink, type NotificationDto } from '@/services/api/notification.service';
import { NotificationItem } from './NotificationItem';

const PAGE_SIZE = 10;
/** Distance from the bottom of the list at which the next page starts loading. */
const LOAD_MORE_THRESHOLD_PX = 48;

const focusRing =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]';

type LoadStatus = 'loading' | 'ready' | 'error';

export const NotificationBell: React.FC = () => {
  const unreadCount = useNotificationStore((s) => s.unreadCount);

  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isMarkingAll, setIsMarkingAll] = useState(false);

  const panelId = useId();
  const listId = `${panelId}-list`;
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const requestRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const listRef = useRef<HTMLUListElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const endRef = useRef<HTMLSpanElement>(null);
  // id of the first newly loaded item, or 'end'; set only when the "load more" button held focus
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  const [moreAnnouncement, setMoreAnnouncement] = useState('');

  const hasMore = items.length < totalCount;

  const close = (returnFocus: boolean) => {
    setIsOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  };

  const load = async () => {
    const request = ++requestRef.current;
    setStatus('loading');
    try {
      const result = await notificationService.list({ page: 1, pageSize: PAGE_SIZE });
      if (request !== requestRef.current) return;
      setItems(result.items);
      setTotalCount(result.totalCount);
      setPage(1);
      setStatus('ready');
    } catch {
      if (request === requestRef.current) setStatus('error');
    }
  };

  const loadMore = async () => {
    if (loadingMoreRef.current || !hasMore) return;
    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    const request = requestRef.current;
    const hadFocus = document.activeElement === moreButtonRef.current;
    try {
      const next = await notificationService.list({ page: page + 1, pageSize: PAGE_SIZE });
      if (request !== requestRef.current) return;
      // A live prepend shifts the server pages by one, so drop what is already shown
      const fresh = next.items.filter((n) => !items.some((p) => p.id === n.id));
      setItems((prev) => [...prev, ...fresh.filter((n) => !prev.some((p) => p.id === n.id))]);
      setTotalCount(next.totalCount);
      setPage(page + 1);
      const more = items.length + fresh.length < next.totalCount;
      setMoreAnnouncement(more ? `Đã tải thêm ${fresh.length} thông báo` : 'Đã hết thông báo');
      if (hadFocus) setPendingFocus(fresh[0]?.id ?? (more ? null : 'end'));
    } catch {
      toast.error('Không tải thêm được thông báo.');
    } finally {
      loadingMoreRef.current = false;
      setIsLoadingMore(false);
    }
  };

  const onListScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - LOAD_MORE_THRESHOLD_PX) void loadMore();
  };

  // The button stays mounted until focus has moved on (before paint; its onBlur clears pendingFocus),
  // so focus never falls to <body>
  useLayoutEffect(() => {
    if (!pendingFocus || isLoadingMore) return;
    if (pendingFocus === 'end') return endRef.current?.focus();
    const index = items.findIndex((n) => n.id === pendingFocus);
    listRef.current?.children[index]?.querySelector<HTMLElement>('a, button')?.focus();
  }, [items, isLoadingMore, pendingFocus]);

  const toggle = () => {
    if (isOpen) return close(false);
    setIsOpen(true);
    setMoreAnnouncement('');
    void load();
  };

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setIsOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setIsOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  // Prepend what the hub pushes while the list is shown; anything earlier is already in the fetched page
  useEffect(() => {
    if (!isOpen || status !== 'ready') return;
    return useNotificationStore.subscribe((state, prev) => {
      const pushed = state.lastReceived;
      if (!pushed || pushed === prev.lastReceived) return;
      setItems((list) => (list.some((n) => n.id === pushed.id) ? list : [pushed, ...list]));
      setTotalCount((count) => count + 1);
    });
  }, [isOpen, status]);

  const markRead = async (notification: NotificationDto) => {
    try {
      await notificationService.markRead(notification.id);
      setItems((prev) => prev.map((n) => (n.id === notification.id ? { ...n, isRead: true } : n)));
      useNotificationStore.getState().markedRead();
    } catch {
      toast.error('Không đánh dấu đã đọc được.');
    }
  };

  // Actionable items navigate through their own <Link>; informational ones stay in the open list
  const activate = (notification: NotificationDto) => {
    if (isInternalLink(notification.linkUrl)) close(false);
    if (!notification.isRead) void markRead(notification);
  };

  const hasUnread = unreadCount > 0 || items.some((n) => !n.isRead);
  const markAllUnavailable = !hasUnread || isMarkingAll;

  // aria-disabled instead of disabled: a disabled button drops keyboard focus to <body>
  const markAllRead = async () => {
    if (markAllUnavailable) return;
    setIsMarkingAll(true);
    try {
      await notificationService.markAllRead();
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      useNotificationStore.getState().setUnreadCount(0);
    } catch {
      toast.error('Không đánh dấu đã đọc tất cả được.');
    } finally {
      setIsMarkingAll(false);
    }
  };


  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        // dialog, not "true" (= menu): the panel holds a heading, links and buttons, not menuitems
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label={`Thông báo, ${unreadCount} chưa đọc`}
        title="Thông báo"
        className={`relative flex items-center justify-center min-w-8 min-h-8 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer ${focusRing}`}
      >
        <Bell size={18} aria-hidden="true" />
        {unreadCount > 0 && (
          // red-600 keeps white text >= 4.5:1 regardless of theme; --status-occ (#F43F5E) does not
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold leading-[18px] text-center ring-2 ring-[var(--bg-surface)]"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          id={panelId}
          role="dialog"
          aria-labelledby={`${panelId}-title`}
          // capped to the viewport (below md also above the fixed bottom tab bar) so the footer link stays reachable;
          // the panel itself scrolls when the viewport is shorter than header + minimum list + footer
          className={`fixed left-2 right-2 top-16 z-50 flex flex-col overflow-y-auto overscroll-contain max-h-[calc(100dvh_-_9rem_-_env(safe-area-inset-bottom))] md:max-h-[calc(100dvh_-_5rem)] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 ${
            isExpanded ? 'sm:w-[36rem]' : 'sm:w-96'
          } rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl animate-in fade-in slide-in-from-top-2 duration-150 text-left`}
        >
          <div className="flex shrink-0 items-center gap-2 px-4 py-3 border-b border-[var(--border-main)]">
            <h2 id={`${panelId}-title`} className="text-sm font-bold text-[var(--text-main)] mr-auto">
              Thông báo
            </h2>
            <button
              type="button"
              onClick={markAllRead}
              aria-disabled={markAllUnavailable}
              aria-busy={isMarkingAll || undefined}
              className={`min-h-6 px-2 py-1 rounded-lg text-xs font-semibold text-[var(--primary-hover)] dark:text-[var(--primary)] hover:bg-[var(--bg-surface-hover)] aria-disabled:text-[var(--text-muted)] aria-disabled:cursor-not-allowed aria-disabled:hover:bg-transparent ${focusRing}`}
            >
              Đánh dấu đã đọc tất cả
            </button>
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              aria-expanded={isExpanded}
              aria-controls={listId}
              // fixed name, the state is in aria-expanded; a changing name would be announced twice
              aria-label="Phóng to danh sách thông báo"
              title={isExpanded ? 'Thu nhỏ' : 'Phóng to'}
              className={`flex items-center justify-center min-w-7 min-h-7 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] ${focusRing}`}
            >
              {isExpanded ? <Minimize2 size={16} aria-hidden="true" /> : <Maximize2 size={16} aria-hidden="true" />}
            </button>
          </div>

          <div
            id={listId}
            data-lenis-prevent
            onScroll={onListScroll}
            // collapsed shows about three rows (~90px each); expanded uses most of the viewport;
            // min-h-16 keeps a focused row visible on very short viewports (fits 568x320 without panel scroll)
            className={`${isExpanded ? 'max-h-[70vh]' : 'max-h-72'} relative flex-1 min-h-16 overflow-y-auto overscroll-contain`}
          >
            {status === 'loading' && (
              <div role="status" className="flex items-center justify-center gap-3 p-8 text-sm text-[var(--text-muted)]">
                <span aria-hidden="true" className="w-5 h-5 rounded-full border-4 border-[var(--primary)] border-t-transparent animate-spin" />
                Đang tải thông báo…
              </div>
            )}

            {status === 'error' && (
              <div role="alert" className="flex flex-col items-center gap-3 p-6 text-sm text-[var(--text-main)]">
                <p>Không tải được thông báo.</p>
                <button
                  type="button"
                  onClick={load}
                  className={`px-4 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] font-semibold hover:bg-[var(--bg-surface-hover)] ${focusRing}`}
                >
                  Thử lại
                </button>
              </div>
            )}

            {status === 'ready' && items.length === 0 && (
              <div className="p-8 text-center text-sm">
                <p className="text-[var(--text-main)]">Bạn chưa có thông báo nào</p>
                <p className="mt-1 text-[var(--text-muted)]">Thông báo về đặt chỗ và xe ra vào sẽ hiện ở đây.</p>
              </div>
            )}

            {status === 'ready' && items.length > 0 && (
              <>
                <ul ref={listRef} aria-label="Thông báo mới nhất" className="divide-y divide-[var(--border-main)]">
                  {items.map((n) => (
                    <li key={n.id}>
                      <NotificationItem notification={n} onActivate={activate} />
                    </li>
                  ))}
                </ul>
                <div className="px-4 py-2 border-t border-[var(--border-main)] text-center text-xs text-[var(--text-muted)]">
                  {(hasMore || isLoadingMore || pendingFocus) && (
                    // also the keyboard path, and the fallback when the list is too short to scroll;
                    // stays mounted while loading (aria-disabled) so focus is not lost
                    <button
                      ref={moreButtonRef}
                      type="button"
                      onClick={loadMore}
                      onBlur={() => setPendingFocus(null)}
                      aria-disabled={isLoadingMore || undefined}
                      aria-busy={isLoadingMore || undefined}
                      className={`min-h-6 px-2 rounded-lg font-semibold text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] aria-busy:cursor-wait ${focusRing}`}
                    >
                      {isLoadingMore ? 'Đang tải thêm…' : 'Tải thêm'}
                    </button>
                  )}
                  {!hasMore && !isLoadingMore && (
                    <span ref={endRef} tabIndex={-1} className="focus:outline-none">
                      Đã hết thông báo
                    </span>
                  )}
                </div>
              </>
            )}
          </div>

          <p role="status" className="sr-only">
            {moreAnnouncement}
          </p>

          <div className="shrink-0 border-t border-[var(--border-main)] p-2">
            <Link
              to="/profile?tab=notifications"
              onClick={() => close(false)}
              className={`flex items-center justify-center min-h-8 rounded-lg text-sm font-semibold text-[var(--primary-hover)] dark:text-[var(--primary)] hover:bg-[var(--bg-surface-hover)] ${focusRing}`}
            >
              Xem tất cả thông báo
            </Link>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
