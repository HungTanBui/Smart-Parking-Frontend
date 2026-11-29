import React from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { AccessibleDialog } from '@/components/common/AccessibleDialog';

export interface BookingCancelDialogProps {
  title: string;
  confirmLabel: string;
  busy: boolean;
  error: string | null;
  noticeBody: React.ReactNode;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Shared minimal centered confirmation modal for cancelling bookings and monthly subscriptions.
 */
export const BookingCancelDialog: React.FC<BookingCancelDialogProps> = ({
  title,
  confirmLabel,
  busy,
  error,
  noticeBody,
  onConfirm,
  onClose,
}) => {
  const safeClose = () => {
    if (!busy) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={safeClose}
    >
      <AccessibleDialog
        label={title}
        onClose={safeClose}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl overflow-hidden p-6 text-center font-sans"
      >
        <button
          type="button"
          onClick={safeClose}
          disabled={busy}
          className="absolute top-3.5 right-3.5 min-h-8 min-w-8 flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer disabled:opacity-40"
          aria-label="Đóng"
        >
          <X className="size-4" />
        </button>

        <div className="mx-auto w-14 h-14 rounded-full bg-rose-500/12 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-4">
          <AlertCircle className="size-7" aria-hidden="true" />
        </div>

        <h3 className="text-base font-bold text-[var(--text-main)] mb-2 px-4">
          {title}
        </h3>

        <div className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
          {noticeBody}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-400 flex items-start gap-2 text-left"
          >
            <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={safeClose}
            disabled={busy}
            className="h-10 px-4 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-main)] transition-colors cursor-pointer disabled:opacity-50"
          >
            Giữ lại
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
          >
            {busy ? (
              <>
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                <span>Đang xử lý...</span>
              </>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </AccessibleDialog>
    </div>
  );
};
