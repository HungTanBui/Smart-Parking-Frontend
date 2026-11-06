import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  notificationService,
  isInternalLink,
  type NotificationCategory,
  type NotificationDto,
} from '@/services/api/notification.service';
import { useNotificationStore } from '@/stores/useNotificationStore';

const PAGE_SIZE = 20;

const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  Booking: 'Đặt chỗ',
  Payment: 'Thanh toán',
  Session: 'Gửi xe',
};

const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

const formatDate = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateFormat.format(date);
};

const errorMessage = (err: unknown, fallback: string): string =>
  err instanceof Error && err.message ? err.message : fallback;

const focusRing =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]';

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export const NotificationsTab: React.FC<{ isActive: boolean }> = ({ isActive }) => {
  const navigate = useNavigate();
  const lastReceived = useNotificationStore((s) => s.lastReceived);

  const [status, setStatus] = useState<LoadStatus>('idle');
  const [loadError, setLoadError] = useState('');
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isMarkingAll, setIsMarkingAll] = useState(false);

  const [emailEnabled, setEmailEnabled] = useState<boolean | null>(null);
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);
  const [prefsMessage, setPrefsMessage] = useState({ text: '', isError: false });

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const result = await notificationService.list({ page: 1, pageSize: PAGE_SIZE });
      setItems(result.items);
      setTotalCount(result.totalCount);
      setPage(1);
      setStatus('ready');
    } catch (err) {
      setLoadError(errorMessage(err, 'Không tải được thông báo.'));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    if (!isActive || status !== 'idle') return;
    void load();
    notificationService
      .getPreferences()
      .then((prefs) => setEmailEnabled(prefs.emailEnabled))
      .catch(() => setPrefsMessage({ text: 'Không tải được cài đặt kênh thông báo.', isError: true }));
  }, [isActive, status, load]);

  // Prepend what the hub pushes while the list is open; the one already in the store at mount is not new
  const seenRef = useRef(lastReceived);
  useEffect(() => {
    if (!lastReceived || status !== 'ready' || lastReceived === seenRef.current) return;
    seenRef.current = lastReceived;
    if (items.some((n) => n.id === lastReceived.id)) return;
    setItems([lastReceived, ...items]);
    setTotalCount((count) => count + 1);
  }, [lastReceived, status, items]);

  if (!isActive) return null;

  const hasUnread = items.some((n) => !n.isRead);
  const markAllUnavailable = !hasUnread || isMarkingAll;

  const openNotification = async (notification: NotificationDto) => {
    if (!notification.isRead) {
      try {
        await notificationService.markRead(notification.id);
        setItems((prev) => prev.map((n) => (n.id === notification.id ? { ...n, isRead: true } : n)));
        useNotificationStore.getState().markedRead();
      } catch (err) {
        toast.error(errorMessage(err, 'Không đánh dấu đã đọc được.'));
      }
    }
    if (isInternalLink(notification.linkUrl)) navigate(notification.linkUrl);
  };

  // aria-disabled instead of disabled: a disabled button drops keyboard focus to <body>
  const markAllRead = async () => {
    if (markAllUnavailable) return;
    setIsMarkingAll(true);
    try {
      await notificationService.markAllRead();
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      useNotificationStore.getState().setUnreadCount(0);
    } catch (err) {
      toast.error(errorMessage(err, 'Không đánh dấu đã đọc tất cả được.'));
    } finally {
      setIsMarkingAll(false);
    }
  };

  const loadMore = async () => {
    setIsLoadingMore(true);
    try {
      const next = await notificationService.list({ page: page + 1, pageSize: PAGE_SIZE });
      setItems((prev) => [...prev, ...next.items.filter((n) => !prev.some((p) => p.id === n.id))]);
      setTotalCount(next.totalCount);
      setPage(page + 1);
    } catch (err) {
      toast.error(errorMessage(err, 'Không tải thêm được thông báo.'));
    } finally {
      setIsLoadingMore(false);
    }
  };

  const toggleEmail = async () => {
    if (emailEnabled === null || isSavingPrefs) return;
    const next = !emailEnabled;
    setEmailEnabled(next);
    setIsSavingPrefs(true);
    setPrefsMessage({ text: '', isError: false });
    try {
      const saved = await notificationService.updatePreferences({ emailEnabled: next });
      setEmailEnabled(saved.emailEnabled);
      setPrefsMessage({
        text: saved.emailEnabled ? 'Đã lưu: bật thông báo qua email.' : 'Đã lưu: tắt thông báo qua email.',
        isError: false,
      });
    } catch {
      setEmailEnabled(!next);
      setPrefsMessage({ text: 'Chưa lưu được cài đặt email. Vui lòng thử lại.', isError: true });
    } finally {
      setIsSavingPrefs(false);
    }
  };

  return (
    <section className="content-section flex flex-col gap-6" id="section-notifications" aria-labelledby="notifications-heading">
      <div className="bg-[var(--bg-surface)] p-5 rounded-2xl border border-[var(--border-main)] shadow-xs flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="notifications-heading" className="text-lg font-bold text-[var(--text-main)]">
            Trung tâm thông báo
          </h2>
          <p className="text-sm text-[var(--text-muted)] mt-1">Thông báo về đặt chỗ, thanh toán và lượt gửi xe của bạn.</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <button
            type="button"
            onClick={markAllRead}
            aria-disabled={markAllUnavailable}
            aria-busy={isMarkingAll || undefined}
            aria-describedby={status === 'ready' && !hasUnread ? 'mark-all-hint' : undefined}
            className={`inline-flex items-center min-h-6 px-3 py-1 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-sm font-semibold text-[var(--primary-hover)] dark:text-[var(--primary)] hover:bg-[var(--bg-surface-hover)] aria-disabled:text-[var(--text-muted)] aria-disabled:cursor-not-allowed aria-disabled:hover:bg-[var(--bg-surface-2)] ${focusRing}`}
          >
            Đánh dấu đã đọc tất cả
          </button>
          {status === 'ready' && !hasUnread && (
            <span id="mark-all-hint" className="text-xs text-[var(--text-muted)]">
              Không có thông báo chưa đọc
            </span>
          )}
        </div>
      </div>

      <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-main)] shadow-xs">
        {(status === 'idle' || status === 'loading') && (
          <div role="status" className="flex items-center justify-center gap-3 p-12 text-sm text-[var(--text-muted)]">
            <span aria-hidden="true" className="w-6 h-6 rounded-full border-4 border-[var(--primary)] border-t-transparent animate-spin" />
            Đang tải thông báo…
          </div>
        )}

        {status === 'error' && (
          <div role="alert" className="flex flex-col items-center gap-3 p-8 text-sm text-[var(--text-main)]">
            <p>{loadError}</p>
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
          <p className="p-8 text-center text-sm text-[var(--text-muted)]">Bạn chưa có thông báo nào.</p>
        )}

        {status === 'ready' && items.length > 0 && (
          <>
            <ul aria-label="Danh sách thông báo" className="divide-y divide-[var(--border-main)]">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => openNotification(n)}
                    className={`w-full text-left flex gap-3 p-4 transition-colors hover:bg-[var(--bg-surface-hover)] ${
                      n.isRead ? '' : 'bg-[var(--bg-surface-2)]'
                    } ${focusRing}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 w-2.5 h-2.5 shrink-0 rounded-full ${n.isRead ? '' : 'bg-[var(--primary)]'}`}
                    />
                    <span className="flex flex-col gap-1 min-w-0">
                      <span className={`text-sm text-[var(--text-main)] ${n.isRead ? 'font-medium' : 'font-bold'}`}>
                        {!n.isRead && <span className="sr-only">Chưa đọc: </span>}
                        {n.title}
                      </span>
                      <span className="text-sm text-[var(--text-muted)]">{n.body}</span>
                      <span className="text-xs text-[var(--text-muted)]">
                        {CATEGORY_LABELS[n.category] ?? n.category} · <time dateTime={n.createdAt}>{formatDate(n.createdAt)}</time>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {items.length < totalCount && (
              <div className="p-4 flex justify-center border-t border-[var(--border-main)]">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={isLoadingMore}
                  className={`px-4 py-2 rounded-xl border border-[var(--border-main)] text-sm font-semibold text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] disabled:cursor-wait ${focusRing}`}
                >
                  {isLoadingMore ? 'Đang tải…' : 'Tải thêm'}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <form className="bg-[var(--bg-surface)] p-5 rounded-2xl border border-[var(--border-main)] shadow-xs" onSubmit={(e) => e.preventDefault()}>
        <fieldset className="flex flex-col gap-4">
          <legend className="text-base font-bold text-[var(--text-main)] mb-2">Kênh nhận thông báo</legend>

          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-[var(--text-main)]">Trong ứng dụng</span>
              <span className="text-sm text-[var(--text-muted)]">Luôn bật để bạn không bỏ lỡ thay đổi về chỗ đỗ.</span>
            </div>
            <span className="text-sm font-semibold text-[var(--text-main)]">Luôn bật</span>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col">
              <span id="pref-email-label" className="text-sm font-semibold text-[var(--text-main)]">
                Email
              </span>
              <span id="pref-email-desc" className="text-sm text-[var(--text-muted)]">
                Gửi thêm bản sao thông báo đặt chỗ, thanh toán và gửi xe tới email của bạn.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={emailEnabled === true}
              aria-labelledby="pref-email-label"
              aria-describedby="pref-email-desc"
              disabled={emailEnabled === null}
              aria-disabled={isSavingPrefs || undefined}
              aria-busy={isSavingPrefs || undefined}
              onClick={toggleEmail}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 transition-colors disabled:cursor-not-allowed disabled:opacity-60 aria-busy:cursor-wait aria-busy:opacity-60 ${
                emailEnabled ? 'bg-[var(--primary)] border-[var(--primary)]' : 'bg-[var(--bg-surface-2)] border-[var(--text-muted)]'
              } ${focusRing}`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-4 w-4 rounded-full transition-transform ${
                  emailEnabled ? 'translate-x-5 bg-[var(--bg-surface)]' : 'translate-x-0.5 bg-[var(--text-muted)]'
                }`}
              />
            </button>
          </div>

          <p
            role="status"
            className={`text-sm min-h-5 flex items-center gap-1.5 ${
              prefsMessage.isError ? 'text-rose-700 dark:text-rose-400 font-semibold' : 'text-[var(--text-main)]'
            }`}
          >
            {prefsMessage.isError && (
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                error
              </span>
            )}
            {prefsMessage.text}
          </p>
        </fieldset>
      </form>
    </section>
  );
};
