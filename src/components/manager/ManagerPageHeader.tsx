import React from 'react';
import { Building2 } from 'lucide-react';

export interface ManagerPageHeaderProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}

/**
 * Shared page header bar for all Manager tabs: 40x40 emerald icon badge, title, subtitle,
 * and right-aligned lot badge / page actions over a crisp bottom border.
 */
export const ManagerPageHeader: React.FC<ManagerPageHeaderProps> = ({
  icon,
  title,
  subtitle,
  actions,
}) => (
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border-main)]">
    <div className="flex items-start sm:items-center gap-3 min-w-0">
      <div
        className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center shrink-0"
        aria-hidden="true"
      >
        {icon}
      </div>
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-main)] truncate">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">{subtitle}</p>
        )}
      </div>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
  </div>
);

export interface ManagerLotBadgeProps {
  name: string;
  isActive?: boolean;
}

/**
 * Compact pill displaying the manager's assigned parking lot in the page header.
 */
export const ManagerLotBadge: React.FC<ManagerLotBadgeProps> = ({ name, isActive }) => (
  <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs sm:text-sm font-semibold text-[var(--text-main)] shadow-2xs">
    <Building2 size={15} className="text-[var(--primary)] shrink-0" aria-hidden="true" />
    <span className="truncate max-w-[240px]">{name}</span>
    {isActive === false && (
      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[var(--status-error-bg)] text-[var(--danger-text)] border border-[var(--status-error-border)]">
        Ngừng hoạt động
      </span>
    )}
  </div>
);

export interface ManagerEmptyLotStateProps {
  message?: string;
}

/**
 * Consistent empty-state card shown across Manager tabs when no parking lot is assigned.
 */
export const ManagerEmptyLotState: React.FC<ManagerEmptyLotStateProps> = ({
  message = 'Bạn chưa được giao bãi đỗ nào. Liên hệ Admin để được giao bãi.',
}) => (
  <div className="rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)] p-12 sm:p-16 text-center flex flex-col items-center justify-center gap-2.5 shadow-xs text-sm text-[var(--text-muted)]">
    <div
      className="w-11 h-11 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-muted)] flex items-center justify-center"
      aria-hidden="true"
    >
      <Building2 size={20} />
    </div>
    <p>{message}</p>
  </div>
);
