import { ArrowRight, Building, Car, MapPin } from 'lucide-react';

export const formatCheckoutAmount = (amount: number) => `${amount.toLocaleString('vi-VN')} VND`;

interface MonthlyCheckoutSummaryProps {
  payment?: boolean;
  orderCode?: string;
  lotName?: string;
  lotAddress?: string;
  planLabel?: string;
  plateNumber?: string;
  startDate?: string;
  endDate?: string;
  months?: number;
}

export function MonthlyCheckoutSummary({
  payment, orderCode, lotName, lotAddress, planLabel, plateNumber, startDate, endDate, months,
}: MonthlyCheckoutSummaryProps) {
  return (
    <>
      <div className="border-b border-[var(--border-main)] p-4 pb-3">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <Building className="size-4 text-[var(--primary)]" aria-hidden="true" />
          {payment ? 'Tóm tắt đơn vé tháng' : 'Thông tin vé tháng'}
        </h2>
        {orderCode && <p className="mt-1 text-[11px] text-[var(--text-muted)]">Mã vé <span className="font-semibold tabular-nums">{orderCode}</span></p>}
      </div>
      <div className="space-y-3 p-4 text-xs">
        <div>
          <h3 className="break-words text-sm font-bold">{lotName || 'Chọn bãi đỗ xe'}</h3>
          {planLabel && <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{planLabel}</p>}
        </div>
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/40 p-2.5 sm:p-3">
          <div className="min-w-0">
            <span className="block text-[10px] text-[var(--text-muted)]">Bắt đầu</span>
            <strong className="text-xs tabular-nums sm:text-sm">{startDate || '—'}</strong>
          </div>
          <div className="flex shrink-0 flex-col items-center text-[10px] text-[var(--text-muted)]">
            {months ? `${months} tháng` : null}
            <ArrowRight className="size-3.5 text-[var(--text-main)]" aria-hidden="true" />
          </div>
          <div className="min-w-0 text-right">
            <span className="block text-[10px] text-[var(--text-muted)]">Hiệu lực đến</span>
            <strong className="text-xs tabular-nums sm:text-sm">{endDate || '—'}</strong>
          </div>
        </div>
        {plateNumber && <p className="flex items-center gap-2 text-[var(--text-muted)]"><Car className="size-3.5 shrink-0" aria-hidden="true" /><span>Phương tiện <strong className="text-[var(--text-main)]">{plateNumber}</strong></span></p>}
        {lotAddress && <p className="flex items-start gap-2 text-[var(--text-muted)]"><MapPin className="size-3.5 shrink-0" aria-hidden="true" /><span>{lotAddress}</span></p>}
      </div>
    </>
  );
}

export function MonthlyCheckoutMobileBar({
  total, action, disabled, payment = false,
}: { total: string; action: string; disabled: boolean; payment?: boolean }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t border-[var(--border-main)] bg-[var(--bg-surface)]/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-lg backdrop-blur-xl lg:hidden">
      <div className="min-w-0">
        <span className="block text-[11px] text-[var(--text-muted)]">Tổng thanh toán</span>
        <span className="block truncate text-base font-extrabold tabular-nums text-[var(--checkout-price)]">{total}</span>
      </div>
      <button
        type="submit"
        disabled={disabled}
        aria-label={payment ? 'Xác nhận thanh toán (di động)' : 'Tiếp tục thanh toán (di động)'}
        className={`shrink-0 cursor-pointer rounded-full px-5 py-2.5 text-xs font-bold shadow-sm disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm ${payment
          ? 'bg-[var(--checkout-action)] text-white hover:bg-[var(--checkout-action-hover)]'
          : 'bg-[var(--primary)] text-[var(--on-primary)] hover:bg-[var(--primary-hover)]'}`}
      >
        {action}
      </button>
    </div>
  );
}
