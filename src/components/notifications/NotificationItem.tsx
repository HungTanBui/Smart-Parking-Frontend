import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CalendarCheck, Car, ChevronRight, CreditCard, type LucideIcon } from 'lucide-react';
import { isInternalLink, type NotificationCategory, type NotificationDto } from '@/services/api/notification.service';
import { HighlightedText } from './HighlightedText';
import { relativeTime } from './notificationText';

const CATEGORIES: Record<NotificationCategory, { label: string; Icon: LucideIcon; className: string }> = {
  Booking: { label: 'Đặt chỗ', Icon: CalendarCheck, className: 'text-[var(--primary-hover)] dark:text-[var(--primary)]' },
  Payment: { label: 'Thanh toán', Icon: CreditCard, className: 'text-amber-700 dark:text-amber-400' },
  Session: { label: 'Gửi xe', Icon: Car, className: 'text-sky-700 dark:text-sky-400' },
  Violation: { label: 'Vi phạm', Icon: AlertTriangle, className: 'text-[var(--danger-text)]' },
};

const focusRing = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--primary)]';

/**
 * One notification row. With an internal linkUrl it needs the user to act, so it is a link to that page;
 * without one it is informational and only a "mark as read" button, so screen readers hear the difference.
 */
export const NotificationItem: React.FC<{ notification: NotificationDto; onActivate: (n: NotificationDto) => void }> = ({
  notification: n,
  onActivate,
}) => {
  const category = CATEGORIES[n.category] ?? { label: n.category, Icon: CalendarCheck, className: 'text-[var(--text-muted)]' };
  const { Icon } = category;
  const actionable = isInternalLink(n.linkUrl);
  const rowClass = `w-full text-left flex gap-3 px-4 py-3 transition-colors ${n.isRead ? '' : 'bg-[var(--bg-surface-2)]'} ${focusRing}`;

  const content = (
    <>
      <span
        aria-hidden="true"
        className={`mt-0.5 flex items-center justify-center w-8 h-8 shrink-0 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-main)] ${category.className}`}
      >
        <Icon size={16} />
      </span>
      <span className="flex flex-col gap-0.5 min-w-0 flex-1">
        <span className="text-xs font-medium text-[var(--text-main)] break-words">
          {!n.isRead && <span className="sr-only">Chưa đọc: </span>}
          <HighlightedText text={n.title} />
        </span>
        <span className="text-xs font-normal text-[var(--text-muted)] break-words">
          <HighlightedText text={n.body} />
        </span>
        <span className="text-xs text-[var(--text-muted)]">
          {category.label} · <time dateTime={n.createdAt}>{relativeTime(n.createdAt)}</time>
          {actionable && <> · <span className="font-semibold text-[var(--primary-hover)] dark:text-[var(--primary)]">Cần thao tác</span></>}
        </span>
      </span>
      {!n.isRead && <span aria-hidden="true" className="mt-2 w-2.5 h-2.5 shrink-0 rounded-full bg-red-600" />}
      {actionable && <ChevronRight size={18} aria-hidden="true" className="self-center shrink-0 text-[var(--text-muted)]" />}
    </>
  );

  if (actionable) {
    return (
      <Link to={n.linkUrl as string} onClick={() => onActivate(n)} className={`${rowClass} hover:bg-[var(--bg-surface-hover)]`}>
        {content}
      </Link>
    );
  }

  // aria-disabled keeps focus on the row after it is read (a disabled button would drop focus to <body>)
  return (
    <button
      type="button"
      onClick={() => !n.isRead && onActivate(n)}
      aria-disabled={n.isRead || undefined}
      className={`${rowClass} cursor-default`}
    >
      {content}
      {!n.isRead && <span className="sr-only">. Đánh dấu đã đọc</span>}
    </button>
  );
};

export default NotificationItem;
