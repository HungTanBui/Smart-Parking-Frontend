import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface ShiftDialogProps {
  title: string;
  onClose: () => void;
  /** While true, Esc / backdrop / X do nothing (a request is running). */
  busy?: boolean;
  footer?: React.ReactNode;
  /** Element to focus on open; defaults to the close button. */
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
  /** Độ rộng hộp: md (mặc định) hoặc lg cho bảng nhiều cột. */
  size?: 'md' | 'lg';
}

/**
 * Hộp thoại của trang Ca & chấm công (cùng cách hoạt động với ManagerDialog, có thêm cỡ rộng cho bảng).
 * the dialog on open and goes back to the element that opened it.
 */
export const ShiftDialog: React.FC<ShiftDialogProps> = ({ title, onClose, busy, footer, initialFocusRef, children, size = 'md' }) => {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  // Latest props for the once-per-opening effect below, without re-running it on every render
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => {
    onCloseRef.current = onClose;
    busyRef.current = busy;
  });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    (initialFocusRef?.current ?? closeRef.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyRef.current) onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      // The opener may be gone (e.g. the row of a staff member just taken off duty)
      if (opener?.isConnected) opener.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per opening
  }, []);

  const close = () => {
    if (!busy) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={close} role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`w-full ${size === 'lg' ? 'max-w-3xl' : 'max-w-md'} max-h-[92vh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl text-[var(--text-main)]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-main)]">
          <h2 id={titleId} className="text-base font-bold">
            {title}
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={close}
            disabled={busy}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] cursor-pointer disabled:opacity-50"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="px-5 py-4 overflow-y-auto flex flex-col gap-4">{children}</div>
        {footer && <div className="px-5 py-3 border-t border-[var(--border-main)] flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
};

export default ShiftDialog;
