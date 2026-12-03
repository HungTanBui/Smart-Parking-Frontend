import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/admin/AdminUi';
import { PendingCashRefund, paymentService } from '@/services/api/payment.service';

export interface CashRefundPanelProps {
  lotId?: string;
}

const money = (n: number) => `${n.toLocaleString('vi-VN')} đ`;
const time = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

export const CashRefundPanel: React.FC<CashRefundPanelProps> = ({ lotId }) => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<PendingCashRefund[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [target, setTarget] = useState<PendingCashRefund | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!lotId) return;
    setLoadError(null);
    try {
      const res = await paymentService.getPendingCashRefunds(lotId);
      setItems(res.data ?? []);
    } catch (err) {
      setItems(null);
      setLoadError((err as Error)?.message || 'Không thể tải danh sách hoàn tiền mặt.');
    }
  }, [lotId]);

  // Reload when the panel opens or the staff switches lot: another lot's list must never show.
  useEffect(() => {
    setItems(null);
    if (open) void load();
  }, [open, load]);

  const closeDialog = () => {
    if (busy) return;
    setTarget(null);
    setNote('');
    setError(null);
  };

  const confirm = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      const res = await paymentService.markCashRefundPaidOut(target.id, note.trim() || undefined);
      if (!res.success) throw new Error(res.message || 'Không thể xác nhận đã trả tiền.');
      setItems((prev) => (prev ?? []).filter((r) => r.id !== target.id));
      toast.success(`Đã ghi nhận trả ${money(target.amount)} tiền mặt hoàn lại.`);
      setTarget(null);
      setNote('');
    } catch (err) {
      const code = (err as { code?: string | null })?.code;
      if (code === 'CASH_REFUND_ALREADY_PAID' || code === 'CASH_REFUND_NOT_FOUND') {
        // Someone else already handed it out (or it is gone): the row must not stay payable.
        setItems((prev) => (prev ?? []).filter((r) => r.id !== target.id));
      }
      setError((err as Error)?.message || 'Không thể xác nhận đã trả tiền.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Hoàn tiền mặt chờ trả" className="shrink-0 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="cash-refund-body"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
      >
        <span className="inline-flex items-center gap-1.5">
          <Banknote className="size-3.5" aria-hidden="true" />
          Hoàn tiền mặt chờ trả{items && items.length > 0 ? ` (${items.length})` : ''}
        </span>
        <ChevronDown className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div id="cash-refund-body" className="px-3 pb-3 flex flex-col gap-2 max-h-56 overflow-y-auto" data-lenis-prevent>
          {!lotId && <p className="text-xs text-[var(--text-muted)]">Chưa chọn bãi.</p>}
          {loadError && (
            <p role="alert" className="text-xs text-[var(--status-occ)]">
              {loadError}
            </p>
          )}
          {lotId && !loadError && items === null && <p className="text-xs text-[var(--text-muted)]">Đang tải...</p>}
          {items?.length === 0 && <p className="text-xs text-[var(--text-muted)]">Không có khoản hoàn tiền mặt nào đang chờ.</p>}
          {items?.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 rounded-md border border-[var(--border-main)] p-2 text-xs">
              <div className="min-w-0">
                <div className="font-bold tabular-nums">{money(r.amount)}</div>
                <div className="text-[var(--text-muted)] truncate">
                  Vé {r.reservationId} · {time(r.createdAt)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTarget(r)}
                className="shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 border border-emerald-500/30 font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
              >
                Đã trả tiền
              </button>
            </div>
          ))}
        </div>
      )}
      {target && (
        <ConfirmDialog
          title="Xác nhận đã trả tiền mặt"
          confirmLabel="Xác nhận đã trả"
          busy={busy}
          error={error}
          onConfirm={confirm}
          onClose={closeDialog}
          message={
            <div className="flex flex-col gap-2">
              <p>
                Đã trả <strong>{money(target.amount)}</strong> tiền mặt cho khách (vé {target.reservationId})?
              </p>
              <label className="flex flex-col gap-1 text-xs font-semibold">
                Ghi chú (không bắt buộc)
                <input
                  value={note}
                  maxLength={200}
                  onChange={(e) => setNote(e.target.value)}
                  className="h-8 px-2 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs font-normal"
                />
              </label>
            </div>
          }
        />
      )}
    </section>
  );
};
