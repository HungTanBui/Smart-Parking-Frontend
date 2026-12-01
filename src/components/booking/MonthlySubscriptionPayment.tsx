import { WalletPaymentPin } from '@/components/booking/WalletPaymentPin';
import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, Lock } from 'lucide-react';
import type { WalletInfo } from '@/domain/entities/wallet.entity';
import { CheckoutPaymentMethods, type CheckoutPaymentMethod } from './CheckoutPaymentMethods';
import { MonthlyCheckoutMobileBar, MonthlyCheckoutSummary, formatCheckoutAmount } from './MonthlyCheckoutSummary';

const actions = {
  payos: ['Thanh toán & Hiển thị mã QR', 'Thanh toán QR'],
  vnpay: ['Thanh toán qua VNPay', 'Thanh toán VNPay'],
  wallet: ['Thanh toán bằng Ví SPACEIN', 'Thanh toán Ví'],
};

interface MonthlySubscriptionPaymentProps {
  summary: Parameters<typeof MonthlyCheckoutSummary>[0];
  amount: number;
  monthlyFee?: number;
  wallet: WalletInfo | null;
  submitting: boolean;
  onPay: (method: CheckoutPaymentMethod, pin: string) => string | void | Promise<string | void>;
}

export function MonthlySubscriptionPayment({
  summary, amount, monthlyFee, wallet, submitting, onPay,
}: MonthlySubscriptionPaymentProps) {
  const [method, setMethod] = useState<CheckoutPaymentMethod>('payos');
  const [confirmWallet, setConfirmWallet] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const walletSelected = method === 'wallet';
  const missingAmount = Math.max(0, amount - (wallet?.balance ?? 0));
  const walletMessage = !wallet ? 'Chưa tải được số dư ví.'
    : wallet.status === 'locked' ? 'Ví SPACEIN đang bị khóa.'
      : missingAmount > 0 ? 'Số dư ví chưa đủ cho đơn vé tháng này.'
        : null;
  const paymentDisabled = submitting || (walletSelected && (Boolean(walletMessage) || wallet?.hasPin === false));
  const total = formatCheckoutAmount(amount);

  useLayoutEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (paymentDisabled) return;
          if (walletSelected) setConfirmWallet(true);
          else onPay(method, '');
        }}
        className="flex flex-col items-start gap-4 lg:grid lg:grid-cols-12 lg:gap-5"
      >
        <div className="w-full lg:col-span-8">
          <CheckoutPaymentMethods
            paymentMethod={method}
            setPaymentMethod={(value) => {
              if (!submitting && value !== method) {
                setMethod(value);
                setConfirmWallet(false);
              }
            }}
            wallet={wallet}
            hasSufficientBalance={!walletMessage}
            missingAmount={missingAmount}
            walletUnavailableMessage={walletMessage || undefined}
            headingRef={headingRef}
          />
        </div>
        <aside className="w-full overflow-hidden rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs lg:sticky lg:top-20 lg:col-span-4">
          <MonthlyCheckoutSummary {...summary} payment />
          <div className="space-y-3 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)]/30 p-4">
            <details className="group">
              <summary className="flex cursor-pointer list-none flex-wrap items-baseline justify-between gap-2 [&::-webkit-details-marker]:hidden">
                <span className="text-xs font-bold sm:text-sm">Tổng giá tiền</span>
                <span className="flex items-center gap-1 text-xl font-extrabold tabular-nums text-[var(--checkout-price)]">
                  {total}<ChevronDown className="size-4 text-[var(--text-muted)] group-open:rotate-180" aria-hidden="true" />
                </span>
              </summary>
              <div className="mt-2 flex justify-between gap-2 border-t border-[var(--border-main)] pt-2 text-xs text-[var(--text-muted)]">
                <span>{monthlyFee != null ? 'Đơn giá mỗi tháng' : 'Vé tháng'}</span>
                <strong className="tabular-nums text-[var(--text-main)]">{monthlyFee != null ? formatCheckoutAmount(monthlyFee) : total}</strong>
              </div>
            </details>
            <button
              type="submit"
              disabled={paymentDisabled}
              className="hidden w-full cursor-pointer items-center justify-center rounded-full bg-[var(--checkout-action)] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[var(--checkout-action-hover)] disabled:cursor-not-allowed disabled:opacity-50 lg:flex"
            >
              {submitting ? 'Đang xử lý giao dịch…' : actions[method][0]}
            </button>
            <p className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-[var(--status-avail-text)]">
              <Lock className="size-3" aria-hidden="true" /> Thanh toán an toàn
            </p>
          </div>
        </aside>
        <MonthlyCheckoutMobileBar
          total={total}
          action={submitting ? 'Đang xử lý…' : actions[method][1]}
          disabled={paymentDisabled}
          payment
        />
      </form>
      {confirmWallet && (
        <WalletPaymentPin key={amount} amount={amount} onClose={() => setConfirmWallet(false)}
          onConfirm={pin => {
            if (!paymentDisabled) return onPay('wallet', pin);
          }} />
      )}
    </>
  );
}
