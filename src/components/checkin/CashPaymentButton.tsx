import React, { useEffect, useRef, useState } from 'react';
import { Banknote } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/admin/AdminUi';
import {
  CashPaymentResult,
  CashPaymentType,
  paymentService,
} from '@/services/api/payment.service';

export interface CashPaymentButtonProps {
  orderReferenceId: string;
  paymentType: CashPaymentType;
  amount: number;
  lotId?: string;
  /** What is being paid, shown in the confirm dialog (e.g. "vé RES-1 – 51H-123.45"). */
  description: string;
  onPaid: (result: CashPaymentResult) => void;
}

export const CashPaymentButton: React.FC<CashPaymentButtonProps> = ({
  orderReferenceId,
  paymentType,
  amount,
  lotId,
  description,
  onPaid,
}) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const close = () => {
    if (busy) return;
    setOpen(false);
    setError(null);
    triggerRef.current?.focus();
  };

  // ConfirmDialog has no Escape handling of its own.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        setOpen(false);
        setError(null);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, busy]);

  const confirm = async () => {
    if (!lotId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await paymentService.recordCashPayment({ orderReferenceId, paymentType, amount, lotId });
      if (!res.data) throw new Error(res.message || 'Không thể ghi nhận thanh toán tiền mặt.');
      setOpen(false);
      toast.success(`Đã thu ${amount.toLocaleString('vi-VN')} đ tiền mặt cho ${description}`);
      onPaid(res.data);
    } catch (err) {
      setError((err as Error)?.message || 'Không thể ghi nhận thanh toán tiền mặt.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={!lotId}
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 border border-emerald-500/30 text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
      >
        <Banknote className="size-3.5" aria-hidden="true" />
        <span>Thu tiền mặt</span>
      </button>
      {open && (
        <ConfirmDialog
          title="Xác nhận thu tiền mặt"
          confirmLabel="Xác nhận đã thu"
          busy={busy}
          error={error}
          onConfirm={confirm}
          onClose={close}
          message={
            <div className="flex flex-col gap-2">
              <p>Thu tiền mặt cho {description}.</p>
              <label className="flex flex-col gap-1 text-xs font-medium">
                Số tiền (đ)
                <input
                  readOnly
                  value={amount.toLocaleString('vi-VN')}
                  className="h-9 px-2 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-sm font-bold"
                />
              </label>
            </div>
          }
        />
      )}
    </>
  );
};

export default CashPaymentButton;
