import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Pencil,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useModalA11y } from '@/hooks/useModalA11y';
import AdminHeader from '@/components/admin/AdminHeader';
import {
  LOT_STATUS_LABELS,
  LOT_STATUS_STYLES,
  type LotStatus,
} from '@/domain/entities/parking-lot-management.entity';

// Thành phần giao diện dùng chung cho các trang quản trị bãi đỗ (hàm tiện ích nằm ở adminHelpers.ts)

// ── Layout ──────────────────────────────────────────────────────────────

export const AdminLayout: React.FC<{ title: string; subtitle?: string; actions?: React.ReactNode; children: React.ReactNode }> = ({
  title,
  subtitle,
  actions,
  children,
}) => (
  <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif]">
    <AdminHeader />

    <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold">{title}</h1>
          {subtitle && <p className="text-sm text-[var(--text-muted)] mt-1">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </main>
  </div>
);

// ── Thành phần nhỏ ──────────────────────────────────────────────────────

export const Card: React.FC<{ className?: string; children: React.ReactNode }> = ({ className = '', children }) => (
  <div className={`bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl shadow-xs ${className}`}>{children}</div>
);

export const PrimaryButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ className = '', children, ...props }) => (
  <button
    type="button"
    {...props}
    className={`px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer ${className}`}
  >
    {children}
  </button>
);

export const SecondaryButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ className = '', children, ...props }) => (
  <button
    type="button"
    {...props}
    className={`px-3 py-2 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-main)] font-semibold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer ${className}`}
  >
    {children}
  </button>
);

export const DangerButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ className = '', children, ...props }) => (
  <button
    type="button"
    {...props}
    className={`px-3 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-500 font-semibold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5 cursor-pointer ${className}`}
  >
    {children}
  </button>
);

const ICON_MAP: Record<string, LucideIcon> = {
  close: X,
  edit: Pencil,
  delete: Trash2,
};

export const IconButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: string; label: string; danger?: boolean }> = ({
  icon,
  label,
  danger,
  className = '',
  ...props
}) => {
  const Icon = ICON_MAP[icon] ?? X;
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      {...props}
      className={`p-1.5 rounded-lg border border-transparent transition-colors cursor-pointer disabled:opacity-40 ${
        danger
          ? 'text-red-500 hover:bg-red-500/10 hover:border-red-500/30'
          : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] hover:border-[var(--border-main)]'
      } ${className}`}
    >
      <Icon className="size-[18px] block" aria-hidden="true" />
    </button>
  );
};

export const LotStatusBadge: React.FC<{ status: LotStatus }> = ({ status }) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold border ${LOT_STATUS_STYLES[status]}`}>
    {LOT_STATUS_LABELS[status]}
  </span>
);

export const ActiveBadge: React.FC<{ isActive: boolean }> = ({ isActive }) =>
  isActive ? (
    <span className="text-xs text-[var(--text-muted)]">Đang hoạt động</span>
  ) : (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border bg-rose-500/10 text-rose-500 border-rose-500/30 shadow-2xs">
      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
      Đã ngừng hoạt động
    </span>
  );

export const Notice: React.FC<{ type: 'success' | 'error'; text: string; onClose?: () => void }> = ({ type, text, onClose }) => (
  <div
    role={type === 'error' ? 'alert' : 'status'}
    className={`w-full mb-4 p-3 rounded-2xl border flex items-start justify-between gap-3 text-sm ${
      type === 'error'
        ? 'bg-red-500/10 border-red-500/30 text-red-500'
        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
    }`}
  >
    <div className="flex items-start gap-2">
      {type === 'error' ? <AlertCircle className="size-5 shrink-0" aria-hidden="true" /> : <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />}
      <span className="font-medium">{text}</span>
    </div>
    {onClose && (
      <button type="button" onClick={onClose} aria-label="Đóng thông báo" className="opacity-70 hover:opacity-100">
        <X className="size-[18px]" aria-hidden="true" />
      </button>
    )}
  </div>
);

export const Spinner: React.FC<{ text?: string }> = ({ text = 'Đang tải...' }) => (
  <div className="flex items-center justify-center gap-2 py-10 text-sm text-[var(--text-muted)]">
    <span className="w-5 h-5 border-2 border-[var(--primary)] border-t-transparent rounded-full animate-spin" />
    <span>{text}</span>
  </div>
);

export const Modal: React.FC<{
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}> = ({ title, onClose, children, footer, wide }) => {
  const dialogRef = useModalA11y<HTMLDivElement>(onClose);
  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" role="presentation">
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={`w-full ${wide ? 'max-w-3xl' : 'max-w-md'} max-h-[92vh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl text-[var(--text-main)]`}
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-main)]">
        <h3 className="text-base font-bold">{title}</h3>
        <IconButton icon="close" label="Đóng" onClick={onClose} />
      </div>
      <div className="px-5 py-4 overflow-y-auto">{children}</div>
      {footer && <div className="px-5 py-3 border-t border-[var(--border-main)] flex justify-end gap-2">{footer}</div>}
    </div>
  </div>
  );
};

export const ConfirmDialog: React.FC<{
  title: string;
  message: React.ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}> = ({ title, message, confirmLabel, danger, busy, error, onConfirm, onClose }) => {
  // Esc must not abort an in-flight confirm, same as the disabled close/cancel buttons.
  const dialogRef = useModalA11y<HTMLDivElement>(() => {
    if (!busy) onClose();
  });
  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200" role="presentation">
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl text-[var(--text-main)] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200 font-['Be_Vietnam_Pro',sans-serif]"
    >
      {/* Header với icon badge trực quan */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-main)]">
        <div className="flex items-center gap-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              danger
                ? 'bg-rose-500/10 text-rose-500 dark:bg-rose-500/20 dark:text-rose-400'
                : 'bg-[var(--primary-soft)] text-[var(--primary)]'
            }`}
          >
            {danger ? <AlertTriangle className="size-5" aria-hidden="true" /> : <CheckCircle2 className="size-5" aria-hidden="true" />}
          </div>
          <h3 className="text-sm sm:text-base font-bold text-[var(--text-main)] leading-snug">{title}</h3>
        </div>
        <IconButton icon="close" label="Đóng" onClick={onClose} disabled={busy} />
      </div>

      {/* Nội dung thông báo */}
      <div className="px-6 py-5 flex flex-col gap-3">
        {error && <Notice type="error" text={error} />}
        <div className="text-xs sm:text-sm text-[var(--text-main)] leading-relaxed">{message}</div>
      </div>

      {/* Footer các nút hành động */}
      <div className="px-6 py-3.5 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)]/30 flex items-center justify-end gap-2.5">
        <SecondaryButton onClick={onClose} disabled={busy}>
          Hủy
        </SecondaryButton>
        {danger ? (
          <DangerButton onClick={onConfirm} disabled={busy}>
            {busy ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                <span>Đang xử lý...</span>
              </>
            ) : (
              confirmLabel
            )}
          </DangerButton>
        ) : (
          <PrimaryButton onClick={onConfirm} disabled={busy}>
            {busy ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                <span>Đang xử lý...</span>
              </>
            ) : (
              confirmLabel
            )}
          </PrimaryButton>
        )}
      </div>
    </div>
  </div>
  );
};

// index.css forces a dark green text color (!important) on every input for the light cards of the
// customer pages; the admin inputs follow the theme text color instead so values stay readable in dark mode
const inputClass =
  'w-full px-3 py-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-sm ' +
  '![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] placeholder:text-[var(--text-muted)] ' +
  'focus:outline-none focus:border-[var(--primary)]';

export const Field: React.FC<{
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}> = ({ label, htmlFor, error, hint, required, children, className = '' }) => (
  <div className={`flex flex-col gap-1 ${className}`}>
    <label htmlFor={htmlFor} className="text-xs font-semibold text-[var(--text-muted)]">
      {label}
      {required && <span className="text-red-500"> *</span>}
    </label>
    {children}
    {error ? (
      <span className="text-xs text-red-500" role="alert">{error}</span>
    ) : (
      hint && <span className="text-[11px] text-[var(--text-muted)]">{hint}</span>
    )}
  </div>
);

export const TextInput: React.FC<React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }> = ({ invalid, className = '', ...props }) => (
  <input {...props} aria-invalid={invalid || undefined} className={`${inputClass} ${invalid ? 'border-red-500' : ''} ${className}`} />
);

export const SelectInput: React.FC<React.SelectHTMLAttributes<HTMLSelectElement> & { containerClassName?: string }> = ({
  className = '',
  containerClassName = '',
  children,
  ...props
}) => (
  <div className={`relative inline-block w-full ${containerClassName}`}>
    <select
      {...props}
      className={`w-full appearance-none pl-3.5 pr-9 py-2 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] hover:border-[var(--primary)]/50 focus:border-[var(--primary)] text-sm font-medium text-[var(--text-main)] transition-all cursor-pointer shadow-2xs outline-none ${className}`}
    >
      {children}
    </select>
    <ChevronDown
      size={15}
      className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[var(--text-muted)] transition-colors"
    />
  </div>
);

export const TextArea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }> = ({ invalid, className = '', ...props }) => (
  <textarea {...props} aria-invalid={invalid || undefined} className={`${inputClass} ${invalid ? 'border-red-500' : ''} ${className}`} />
);

export const Checkbox: React.FC<{ id: string; label: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }> = ({
  id,
  label,
  checked,
  onChange,
  disabled,
}) => (
  <label htmlFor={id} className="inline-flex items-center gap-2 text-sm cursor-pointer select-none">
    <input
      id={id}
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      className="w-4 h-4 accent-[var(--primary)]"
    />
    {label}
  </label>
);

export const Pagination: React.FC<{
  page: number;
  totalPages: number;
  totalCount: number;
  pageSize?: number;
  unitLabel?: string;
  disabled?: boolean;
  onChange: (page: number) => void;
}> = ({
  page,
  totalPages,
  totalCount,
  pageSize = 6,
  unitLabel = 'bãi',
  disabled = false,
  onChange,
}) => {
  const safeTotalPages = Math.max(1, totalPages);
  const startItemIndex = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endItemIndex = Math.min(totalCount, page * pageSize);

  const getPageNumbers = () => {
    const pages: number[] = [];
    const maxVisible = 5;
    let start = Math.max(1, page - Math.floor(maxVisible / 2));
    let end = Math.min(safeTotalPages, start + maxVisible - 1);
    if (end - start + 1 < maxVisible) {
      start = Math.max(1, end - maxVisible + 1);
    }
    for (let i = start; i <= end; i++) {
      pages.push(i);
    }
    return pages;
  };

  const pageNumbers = getPageNumbers();

  return (
    <div className="px-4 py-3.5 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)]/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
      <div className="flex items-center gap-2 flex-wrap">
        <span>
          Hiển thị{' '}
          <strong className="text-[var(--text-main)] tabular-nums">
            {startItemIndex}–{endItemIndex}
          </strong>{' '}
          trên tổng số{' '}
          <strong className="text-[var(--text-main)] tabular-nums">
            {totalCount}
          </strong>{' '}
          {unitLabel}
        </span>
      </div>

      <div className="flex items-center gap-1.5" role="navigation" aria-label={`Phân trang ${unitLabel}`}>
        <button
          type="button"
          onClick={() => onChange(1)}
          disabled={page <= 1 || disabled}
          className="p-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          title="Trang đầu"
          aria-label="Trang đầu"
        >
          <ChevronsLeft size={14} />
        </button>

        <button
          type="button"
          onClick={() => onChange(Math.max(1, page - 1))}
          disabled={page <= 1 || disabled}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] font-semibold hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          title="Trang trước"
          aria-label="Trang trước"
        >
          <ChevronLeft size={14} />
          <span className="hidden sm:inline">Trước</span>
        </button>

        <div className="flex items-center gap-1">
          {pageNumbers.map((pageNum) => {
            const isActive = pageNum === page;
            return (
              <button
                key={pageNum}
                type="button"
                onClick={() => onChange(pageNum)}
                disabled={disabled}
                aria-current={isActive ? 'page' : undefined}
                className={`min-w-7 h-7 px-2 rounded-lg text-xs font-bold tabular-nums transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs shadow-emerald-500/20'
                    : 'border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                {pageNum}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onChange(Math.min(safeTotalPages, page + 1))}
          disabled={page >= safeTotalPages || disabled}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] font-semibold hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          title="Trang tiếp"
          aria-label="Trang sau"
        >
          <span className="hidden sm:inline">Sau</span>
          <ChevronRight size={14} />
        </button>

        <button
          type="button"
          onClick={() => onChange(safeTotalPages)}
          disabled={page >= safeTotalPages || disabled}
          className="p-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          title="Trang cuối"
          aria-label="Trang cuối"
        >
          <ChevronsRight size={14} />
        </button>
      </div>
    </div>
  );
};

