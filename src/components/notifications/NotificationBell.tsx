import React from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useNotificationStore } from '@/stores/useNotificationStore';

export const NotificationBell: React.FC = () => {
  const unreadCount = useNotificationStore((s) => s.unreadCount);

  return (
    <Link
      to="/profile?tab=notifications"
      aria-label={`Thông báo, ${unreadCount} chưa đọc`}
      title="Thông báo"
      className="relative p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
    >
      <Bell size={18} aria-hidden="true" />
      {unreadCount > 0 && (
        // --bg-surface text on --primary keeps >= 4.5:1 in both themes (white on the dark-theme green does not)
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-[var(--primary)] text-[var(--bg-surface)] text-[10px] font-bold leading-4 text-center ring-2 ring-[var(--bg-surface)]"
        >
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </Link>
  );
};

export default NotificationBell;
