import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { notificationService, type NotificationDto } from '@/services/api/notification.service';
import { subscribeWebPush, unsubscribeWebPush } from '@/services/realtime/web-push.service';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { NotificationItem } from '@/components/notifications/NotificationItem';

const PAGE_SIZE = 20;

const errorMessage = (err: unknown, fallback: string): string =>
  err instanceof Error && err.message ? err.message : fallback;

const focusRing =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]';

type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export const NotificationsTab: React.FC<{ isActive: boolean }> = ({ isActive }) => {
  const lastReceived = useNotificationStore((s) => s.lastReceived);

  const [status, setStatus] = useState<LoadStatus>('idle');
  const [loadError, setLoadError] = useState('');
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [moreAnnouncement, setMoreAnnouncement] = useState('');
  const listRef = useRef<HTMLUListElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const endRef = useRef<HTMLParagraphElement>(null);
  // id of the first newly loaded item, or 'end'; set only when the "load more" button held focus
  const pendingFocusRef = useRef<string | null>(null);

  const [emailEnabled, setEmailEnabled] = useState<boolean | null>(null);
  const [pushEnabled, setPushEnabled] = useState<boolean | null>(null);
  const [savingPref, setSavingPref] = useState<'email' | 'push' | null>(null);
  const isSavingPrefs = savingPref !== null;
  const [prefsMessage, setPrefsMessage] = useState({ text: '', isError: false });

  const load = useCallback(
    () =>
      notificationService
        .list({ page: 1, pageSize: PAGE_SIZE })
        .then((result) => {
          setItems(result.items);
          setTotalCount(result.totalCount);
          setPage(1);
          setStatus('ready');
        })
        .catch((err: unknown) => {
          setLoadError(errorMessage(err, 'Không tải được thông báo.'));
          setStatus('error');
        }),
    [],
  );

  // First open flips idle -> loading during render; the effect fetches once per 'loading' and
  // ignores isActive, so leaving and reopening the tab mid-load does not fetch twice
  if (isActive && status === 'idle') setStatus('loading');

  useEffect(() => {
    if (status !== 'loading') return;
    void load();
    notificationService
      .getPreferences()
      .then((prefs) => {
        setEmailEnabled(prefs.emailEnabled);
        setPushEnabled(prefs.pushEnabled ?? true);
      })
      .catch(() => setPrefsMessage({ text: 'Không tải được cài đặt kênh thông báo.', isError: true }));
  }, [status, load]);

  // Prepend what the hub pushes while the list is open; the one already in the store at mount is not new.
  // Adjusted during render (not in an effect) so the new row lands in the same commit.
  const [seen, setSeen] = useState(lastReceived);
  if (lastReceived && status === 'ready' && lastReceived !== seen) {
    setSeen(lastReceived);
    if (!items.some((n) => n.id === lastReceived.id)) {
      setItems([lastReceived, ...items]);
      setTotalCount((count) => count + 1);
    }
  }

  // The button unmounts when the last page arrives; move focus on so it never falls to <body>.
  // Layout effect: a passive effect runs after paint, leaving focus on <body> in between (seen as a flaky test under load)
  useLayoutEffect(() => {
    const target = pendingFocusRef.current;
    if (!target || isLoadingMore) return;
    pendingFocusRef.current = null;
    if (target === 'end') return endRef.current?.focus();
    const index = items.findIndex((n) => n.id === target);
    listRef.current?.children[index]?.querySelector<HTMLElement>('a, button')?.focus();
  }, [items, isLoadingMore]);

  if (!isActive) return null;

  const hasUnread = items.some((n) => !n.isRead);
  const markAllUnavailable = !hasUnread || isMarkingAll;

  // Actionable items navigate through their own <Link>; this only records the read
  const markRead = async (notification: NotificationDto) => {
    if (notification.isRead) return;
    try {
      await notificationService.markRead(notification.id);
      setItems((prev) => prev.map((n) => (n.id === notification.id ? { ...n, isRead: true } : n)));
      useNotificationStore.getState().markedRead();
    } catch (err) {
      toast.error(errorMessage(err, 'Không đánh dấu đã đọc được.'));
    }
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

  const hasMore = items.length < totalCount;

  // aria-disabled while loading, not disabled, so the focused button keeps focus
  const loadMore = async () => {
    if (isLoadingMore) return;
    setIsLoadingMore(true);
    const hadFocus = document.activeElement === moreButtonRef.current;
    try {
      const next = await notificationService.list({ page: page + 1, pageSize: PAGE_SIZE });
      const fresh = next.items.filter((n) => !items.some((p) => p.id === n.id));
      setItems((prev) => [...prev, ...fresh.filter((n) => !prev.some((p) => p.id === n.id))]);
      setTotalCount(next.totalCount);
      setPage(page + 1);
      const more = items.length + fresh.length < next.totalCount;
      setMoreAnnouncement(more ? `Đã tải thêm ${fresh.length} thông báo` : 'Đã hết thông báo');
      if (hadFocus) pendingFocusRef.current = fresh[0]?.id ?? (more ? null : 'end');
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
    setSavingPref('email');
    setPrefsMessage({ text: '', isError: false });
    try {
      const saved = await notificationService.updatePreferences({
        emailEnabled: next,
        pushEnabled: pushEnabled ?? true,
      });
      setEmailEnabled(saved.emailEnabled);
      if (typeof saved.pushEnabled === 'boolean') {
        setPushEnabled(saved.pushEnabled);
      }
      setPrefsMessage({
        text: saved.emailEnabled ? 'Đã lưu: bật thông báo qua email.' : 'Đã lưu: tắt thông báo qua email.',
        isError: false,
      });
    } catch {
      setEmailEnabled(!next);
      setPrefsMessage({ text: 'Chưa lưu được cài đặt email. Vui lòng thử lại.', isError: true });
    } finally {
      setSavingPref(null);
    }
  };

  const togglePush = async () => {
    if (pushEnabled === null || isSavingPrefs) return;
    const next = !pushEnabled;
    setPushEnabled(next);
    setSavingPref('push');
    setPrefsMessage({ text: '', isError: false });
    try {
      if (next) {
        const config = await notificationService.getPushConfig();
        const hasVapid = Boolean(config.webPushEnabled && config.vapidPublicKey);
        if (hasVapid && config.vapidPublicKey) {
          const subscription = await subscribeWebPush(config.vapidPublicKey);
          await notificationService.registerPushDevice({
            platform: 'WebPush',
            endpointOrToken: subscription.endpoint,
            p256dh: subscription.p256dh,
            auth: subscription.auth,
            deviceName: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 100) : undefined,
          });
        }
        const saved = await notificationService.updatePreferences({
          emailEnabled: emailEnabled ?? true,
          pushEnabled: true,
        });
        setEmailEnabled(saved.emailEnabled);
        setPushEnabled(saved.pushEnabled ?? true);
        setPrefsMessage({
          text: hasVapid
            ? 'Đã lưu: bật thông báo đẩy trên thiết bị.'
            : 'Đã lưu: bật tùy chọn thông báo đẩy (máy chủ chưa kích hoạt Web Push).',
          isError: false,
        });
      } else {
        const endpoint = await unsubscribeWebPush().catch(() => null);
        if (endpoint) {
          await notificationService.unregisterPushDevice(endpoint).catch(() => undefined);
        }
        const saved = await notificationService.updatePreferences({
          emailEnabled: emailEnabled ?? true,
          pushEnabled: false,
        });
        setEmailEnabled(saved.emailEnabled);
        setPushEnabled(saved.pushEnabled ?? false);
        setPrefsMessage({
          text: 'Đã lưu: tắt thông báo đẩy trên thiết bị.',
          isError: false,
        });
      }
    } catch (err: unknown) {
      setPushEnabled(!next);
      setPrefsMessage({
        text: errorMessage(err, 'Chưa lưu được cài đặt thông báo đẩy. Vui lòng thử lại.'),
        isError: true,
      });
    } finally {
      setSavingPref(null);
    }
  };

  return (
    <section className="content-section flex flex-col gap-4" id="section-notifications">
      <div className="bg-[var(--bg-surface)] p-5 rounded-2xl border border-[var(--border-main)] shadow-xs flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-[var(--text-muted)]">Thông báo về đặt chỗ, thanh toán và lượt gửi xe của bạn.</p>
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
              onClick={() => setStatus('loading')}
              className={`px-4 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] font-semibold hover:bg-[var(--bg-surface-hover)] ${focusRing}`}
            >
              Thử lại
            </button>
          </div>
        )}

        {status === 'ready' && items.length === 0 && (
          <div className="p-8 text-center text-sm">
            <p className="text-[var(--text-main)]">Bạn chưa có thông báo nào.</p>
            <p className="mt-1 text-[var(--text-muted)]">Thông báo về đặt chỗ và xe ra vào sẽ hiện ở đây.</p>
          </div>
        )}

        {status === 'ready' && items.length > 0 && (
          <>
            <ul ref={listRef} aria-label="Danh sách thông báo" className="divide-y divide-[var(--border-main)]">
              {items.map((n) => (
                <li key={n.id}>
                  <NotificationItem notification={n} onActivate={markRead} />
                </li>
              ))}
            </ul>
            {hasMore || isLoadingMore ? (
              <div className="p-4 flex justify-center border-t border-[var(--border-main)]">
                <button
                  ref={moreButtonRef}
                  type="button"
                  onClick={loadMore}
                  aria-disabled={isLoadingMore || undefined}
                  aria-busy={isLoadingMore || undefined}
                  className={`px-4 py-2 rounded-xl border border-[var(--border-main)] text-sm font-semibold text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] aria-busy:cursor-wait ${focusRing}`}
                >
                  {isLoadingMore ? 'Đang tải thêm…' : 'Tải thêm'}
                </button>
              </div>
            ) : (
              <p ref={endRef} tabIndex={-1} className="p-4 text-center text-sm text-[var(--text-muted)] border-t border-[var(--border-main)] focus:outline-none">
                Đã hết thông báo
              </p>
            )}
          </>
        )}
        <p role="status" className="sr-only">
          {moreAnnouncement}
        </p>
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
            <div className="flex items-center gap-2 shrink-0">
              {/* visible state text so the switch does not rely on colour alone; hidden from AT, aria-checked already says it */}
              <span aria-hidden="true" className="text-sm font-semibold text-[var(--text-main)]">
                {emailEnabled === null ? '' : emailEnabled ? 'Đang bật' : 'Đang tắt'}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={emailEnabled === true}
                aria-labelledby="pref-email-label"
                aria-describedby="pref-email-desc"
                disabled={emailEnabled === null}
                aria-disabled={isSavingPrefs || undefined}
                aria-busy={savingPref === 'email' || undefined}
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
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col">
              <span id="pref-push-label" className="text-sm font-semibold text-[var(--text-main)]">
                Thông báo đẩy trên thiết bị (Web Push)
              </span>
              <span id="pref-push-desc" className="text-sm text-[var(--text-muted)]">
                Nhận thông báo tức thì trên trình duyệt về đặt chỗ, thanh toán và xe ra vào.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span aria-hidden="true" className="text-sm font-semibold text-[var(--text-main)]">
                {pushEnabled === null ? '' : pushEnabled ? 'Đang bật' : 'Đang tắt'}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={pushEnabled === true}
                aria-labelledby="pref-push-label"
                aria-describedby="pref-push-desc"
                disabled={pushEnabled === null}
                aria-disabled={isSavingPrefs || undefined}
                aria-busy={savingPref === 'push' || undefined}
                onClick={togglePush}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 transition-colors disabled:cursor-not-allowed disabled:opacity-60 aria-busy:cursor-wait aria-busy:opacity-60 ${
                  pushEnabled ? 'bg-[var(--primary)] border-[var(--primary)]' : 'bg-[var(--bg-surface-2)] border-[var(--text-muted)]'
                } ${focusRing}`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-4 w-4 rounded-full transition-transform ${
                    pushEnabled ? 'translate-x-5 bg-[var(--bg-surface)]' : 'translate-x-0.5 bg-[var(--text-muted)]'
                  }`}
                />
              </button>
            </div>
          </div>

          <p
            role="status"
            className={`text-sm min-h-5 flex items-center gap-1.5 ${
              prefsMessage.isError ? 'text-rose-700 dark:text-rose-400 font-semibold' : 'text-[var(--text-main)]'
            }`}
          >
            {prefsMessage.isError && (
              <AlertCircle aria-hidden="true" className="size-[18px] shrink-0" />
            )}
            {prefsMessage.text}
          </p>
        </fieldset>
      </form>
    </section>
  );
};
