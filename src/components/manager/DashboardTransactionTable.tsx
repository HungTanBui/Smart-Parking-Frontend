import React from 'react';
import {
  formatVnDateTimeShort,
  formatVnd,
  paymentMethodLabel,
  resolvePaymentPlate,
  transactionTypeLabel,
  vehicleTypeLabel,
} from '@/components/manager/dashboardData';
import type { DashboardPaymentItem } from '@/domain/entities/lot-dashboard.entity';

const METHOD_BADGE_CLASSES: Record<string, string> = {
  Wallet: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25',
  PayOs: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25',
  Vnpay: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/25',
  Cash: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25',
};

/** Props cấu hình bảng giao dịch thanh toán trên Manager Dashboard. */
export interface DashboardTransactionTableProps {
  /** Danh sách giao dịch thanh toán cần hiển thị. */
  payments: DashboardPaymentItem[];
  /** Chế độ bảng: `compact` (4 cột cho 5 dòng gần nhất) hoặc `expanded` (6 cột cho bảng lịch sử mở rộng). */
  variant?: 'compact' | 'expanded';
  /** Khi `true`, bỏ khung viền ngoài để ghép liền mạch với thanh phân trang trong cùng một container. */
  embedded?: boolean;
}

/** Bảng giao dịch thanh toán dùng chung cho khung 5 dòng gần nhất (4 cột) và mục mở rộng phân trang (6 cột). */
export const DashboardTransactionTable: React.FC<DashboardTransactionTableProps> = ({
  payments,
  variant = 'compact',
  embedded = false,
}) => {
  const isExpanded = variant === 'expanded';
  const headerPad = isExpanded ? 'py-3 px-3.5' : 'py-2.5 px-3';
  const cellPad = isExpanded ? 'py-3 px-3.5' : 'py-2.5 px-3';
  const idColWidthClass = isExpanded ? 'w-[25%]' : 'w-[40%]';
  const otherColWidthClass = isExpanded ? 'w-[15%]' : 'w-[20%]';

  return (
    <div className={embedded ? 'overflow-x-auto' : 'overflow-x-auto rounded-xl border border-[var(--border-main)]'}>
      <table className={`w-full table-fixed ${isExpanded ? 'min-w-[840px]' : 'min-w-[520px]'} text-xs sm:text-sm`}>
        <colgroup>
          <col className={idColWidthClass} />
          {isExpanded && <col className={otherColWidthClass} />}
          {isExpanded && <col className={otherColWidthClass} />}
          <col className={otherColWidthClass} />
          <col className={otherColWidthClass} />
          <col className={otherColWidthClass} />
        </colgroup>
        <thead className="bg-[var(--bg-surface-2)] border-b border-[var(--border-main)] text-xs text-[var(--text-muted)]">
          <tr>
            <th scope="col" className={`${headerPad} ${idColWidthClass} font-semibold text-center whitespace-nowrap`}>
              Mã giao dịch
            </th>
            {isExpanded && (
              <th scope="col" className={`${headerPad} ${otherColWidthClass} font-semibold text-center whitespace-nowrap`}>
                Biển số &amp; loại xe
              </th>
            )}
            {isExpanded && (
              <th scope="col" className={`${headerPad} ${otherColWidthClass} font-semibold text-center whitespace-nowrap`}>
                Loại giao dịch
              </th>
            )}
            <th scope="col" className={`${headerPad} ${otherColWidthClass} font-semibold text-center whitespace-nowrap`}>
              Phương thức
            </th>
            <th scope="col" className={`${headerPad} ${otherColWidthClass} font-semibold text-center whitespace-nowrap`}>
              Thời gian
            </th>
            <th scope="col" className={`${headerPad} ${otherColWidthClass} font-semibold text-center whitespace-nowrap`}>
              Số tiền
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-main)] tabular-nums">
          {payments.map((p) => {
            const netAmount = Math.max(0, p.amount - p.refundedAmount);
            const badgeClass =
              METHOD_BADGE_CLASSES[p.paymentMethod] ??
              'bg-[var(--bg-surface-2)] text-[var(--text-main)] border-[var(--border-main)]';
            const plate = isExpanded ? resolvePaymentPlate(p) : '';
            const vehicleKind = isExpanded ? vehicleTypeLabel(p.vehicleType) : '';
            const txLabel = isExpanded ? transactionTypeLabel(p.transactionType, p.paymentType) : '';

            return (
              <tr key={p.id} className="hover:bg-[var(--bg-surface-2)]/40 transition-colors">
                <td className={cellPad}>
                  <div
                    className="font-semibold text-xs truncate w-full"
                    title={p.orderInfo ? `${p.transactionReference} — ${p.orderInfo}` : p.transactionReference}
                  >
                    {p.transactionReference}
                  </div>
                  {isExpanded && p.orderInfo && (
                    <div
                      className="text-[11px] text-[var(--text-muted)] truncate w-full mt-0.5"
                      title={p.orderInfo}
                    >
                      {p.orderInfo}
                    </div>
                  )}
                </td>

                {isExpanded && (
                  <td className={`${cellPad} text-center whitespace-nowrap`}>
                    <div className="font-semibold text-xs text-[var(--text-main)]">{plate}</div>
                    {vehicleKind && (
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{vehicleKind}</div>
                    )}
                  </td>
                )}

                {isExpanded && (
                  <td className={`${cellPad} text-center whitespace-nowrap`}>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--bg-surface-2)] text-[var(--text-main)] border border-[var(--border-main)]">
                      {txLabel}
                    </span>
                  </td>
                )}

                <td className={`${cellPad} text-center whitespace-nowrap`}>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badgeClass}`}
                  >
                    {paymentMethodLabel(p.paymentMethod)}
                  </span>
                </td>

                <td className={`${cellPad} text-center text-xs text-[var(--text-muted)] whitespace-nowrap`}>
                  {formatVnDateTimeShort(p.paidAtUtc)}
                </td>

                <td className={`${cellPad} text-right whitespace-nowrap`}>
                  <div className="font-bold text-xs sm:text-sm">{formatVnd(netAmount)}</div>
                  {p.refundedAmount > 0 && (
                    <div className="text-[10px] text-amber-600 dark:text-amber-400">
                      Hoàn {formatVnd(p.refundedAmount)}
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default DashboardTransactionTable;
