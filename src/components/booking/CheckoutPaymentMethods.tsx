import { AlertTriangle, Lock, PlusCircle, Wallet } from 'lucide-react';
import type { Ref } from 'react';
import type { WalletInfo } from '@/domain/entities/wallet.entity';

export type CheckoutPaymentMethod = 'payos' | 'wallet' | 'vnpay';

interface CheckoutPaymentMethodsProps {
  paymentMethod: CheckoutPaymentMethod;
  setPaymentMethod: (method: CheckoutPaymentMethod) => void;
  wallet: Pick<WalletInfo, 'balance' | 'limits'> | null;
  hasSufficientBalance: boolean;
  missingAmount: number;
  requiresWalletPin: boolean;
  walletPin: string;
  setWalletPin: (pin: string) => void;
  pinError?: string | null;
  onTopUp?: () => void;
  walletUnavailableMessage?: string;
  headingRef?: Ref<HTMLHeadingElement>;
}

export function CheckoutPaymentMethods({
  paymentMethod, setPaymentMethod, wallet, hasSufficientBalance, missingAmount,
  requiresWalletPin, walletPin, setWalletPin, pinError, onTopUp, walletUnavailableMessage, headingRef,
}: CheckoutPaymentMethodsProps) {
  return (
    <div className="rounded-2xl border border-[var(--border-main)] shadow-xs overflow-hidden bg-[var(--bg-surface)]">
      <div className="bg-[var(--primary)] text-[var(--on-primary)] p-3.5 sm:p-4 flex items-center justify-between">
        <h2 ref={headingRef} data-step-heading tabIndex={-1} className="text-sm sm:text-base font-semibold tracking-wide outline-none">
          Bạn muốn thanh toán thế nào?
        </h2>
      </div>

      <div role="radiogroup" aria-label="Phương thức thanh toán" className="p-4 space-y-3">
        {/* Option 1: VietQR (PayOS) */}
        <div
          data-testid="payment-option-payos"
          onClick={() => setPaymentMethod('payos')}
          className={`p-4 rounded-xl border-2 transition-all cursor-pointer focus-within:ring-2 focus-within:ring-[var(--primary)] ${paymentMethod === 'payos'
            ? 'border-[var(--primary)] bg-[var(--primary)]/5 ring-1 ring-[var(--primary)]/25'
            : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/30 hover:border-[var(--border-hover)]'
            }`}
        >
          <div className="flex items-start gap-3">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <div className="pt-0.5">
                <div
                  className={`relative w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${paymentMethod === 'payos'
                    ? 'border-[var(--primary)] bg-[var(--primary)]'
                    : 'border-slate-300 dark:border-slate-600 bg-transparent'
                    }`}
                >
                  <input
                    type="radio"
                    name="payment-method"
                    aria-label="VietQR (PayOS)"
                    checked={paymentMethod === 'payos'}
                    onChange={() => setPaymentMethod('payos')}
                    onKeyDown={(e) => {
                      // Native radios select on Space/arrows only; Enter is expected too.
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        setPaymentMethod('payos');
                      }
                    }}
                    className="absolute -inset-2 m-0 opacity-0 cursor-pointer"
                  />
                  {paymentMethod === 'payos' && <div className="w-2 h-2 rounded-full bg-[var(--on-primary)]" />}
                </div>
              </div>
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] px-2 py-0.5 rounded-lg font-semibold bg-[var(--primary)]/5 text-[var(--primary)] border border-[var(--primary)]/20">
                    Thanh toán dễ dàng bằng ứng dụng ngân hàng điện tử bằng cách lưu mã QR
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm sm:text-base font-bold text-[var(--text-main)]">
                    VietQR
                  </span>
                  <img
                    src="/payments/vietqr-logo.png"
                    alt="VietQR"
                    className="h-5 object-contain"
                  />
                </div>
              </div>
            </div>
          </div>

          <div
            className={`grid transition-all duration-300 ease-in-out ${paymentMethod === 'payos' ? 'grid-rows-[1fr] opacity-100 mt-4' : 'grid-rows-[0fr] opacity-0 mt-0'
              }`}
            aria-hidden={paymentMethod !== 'payos'}
          >
            <div className="overflow-hidden">
              <div className="p-4 rounded-xl bg-[var(--primary)]/5 border border-[var(--primary)]/20 text-xs text-slate-700 dark:text-slate-300 space-y-2 leading-relaxed">
                <div className="flex items-start gap-2">
                  <span className="text-[var(--primary)]">•</span>
                  <span>Đảm bảo bạn có ví điện tử hoặc ứng dụng ngân hàng di động hỗ trợ thanh toán bằng VietQR.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-[var(--primary)]">•</span>
                  <span>Mã QR sẽ xuất hiện sau khi bạn nhấp vào nút 'Thanh toán &amp; Hiển thị mã QR'. Chỉ cần lưu hoặc chụp màn hình mã QR để hoàn tất thanh toán của bạn trong thời hạn m-banking của bạn.</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="text-[var(--primary)]">•</span>
                  <span>Vui lòng sử dụng mã QR mới nhất được cung cấp để hoàn tất thanh toán của bạn.</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Option 2: VNPay */}
        <div
          data-testid="payment-option-vnpay"
          onClick={() => setPaymentMethod('vnpay')}
          className={`p-4 rounded-xl border-2 transition-all cursor-pointer focus-within:ring-2 focus-within:ring-[var(--primary)] ${paymentMethod === 'vnpay'
            ? 'border-[var(--primary)] bg-[var(--primary)]/5 ring-1 ring-[var(--primary)]/25'
            : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/30 hover:border-[var(--border-hover)]'
            }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`relative w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors shrink-0 ${paymentMethod === 'vnpay'
                  ? 'border-[var(--primary)] bg-[var(--primary)]'
                  : 'border-slate-300 dark:border-slate-600 bg-transparent'
                  }`}
              >
                <input
                    type="radio"
                    name="payment-method"
                    aria-label="VNPay (Thẻ ATM & Quốc tế)"
                    checked={paymentMethod === 'vnpay'}
                    onChange={() => setPaymentMethod('vnpay')}
                    onKeyDown={(e) => {
                      // Native radios select on Space/arrows only; Enter is expected too.
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        setPaymentMethod('vnpay');
                      }
                    }}
                    className="absolute -inset-2 m-0 opacity-0 cursor-pointer"
                  />
                  {paymentMethod === 'vnpay' && <div className="w-2 h-2 rounded-full bg-[var(--on-primary)]" />}
              </div>
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-bold text-[var(--text-main)]">
                  VNPay (Thẻ ATM &amp; Quốc tế)
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                  Thẻ ATM nội địa (NCB) và thẻ quốc tế Visa / MasterCard qua cổng VNPay
                </div>
              </div>
            </div>

            <div className="w-16 h-8 flex items-center justify-end shrink-0">
              <img
                src="/payments/vnpay-logo.png"
                alt="VNPay"
                className="h-6 object-contain"
              />
            </div>
          </div>
        </div>

        {/* Option 3: SPACEIN PAY (Digital Wallet) */}
        <div
          data-testid="payment-option-wallet"
          onClick={() => setPaymentMethod('wallet')}
          className={`p-4 rounded-xl border-2 transition-all cursor-pointer focus-within:ring-2 focus-within:ring-[var(--primary)] ${paymentMethod === 'wallet'
            ? 'border-[var(--primary)] bg-[var(--primary)]/5 ring-1 ring-[var(--primary)]/25'
            : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/30 hover:border-[var(--border-hover)]'
            }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`relative w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors shrink-0 ${paymentMethod === 'wallet'
                  ? 'border-[var(--primary)] bg-[var(--primary)]'
                  : 'border-slate-300 dark:border-slate-600 bg-transparent'
                  }`}
              >
                <input
                    type="radio"
                    name="payment-method"
                    aria-label="SPACEIN PAY (Ví điện tử)"
                    checked={paymentMethod === 'wallet'}
                    onChange={() => setPaymentMethod('wallet')}
                    onKeyDown={(e) => {
                      // Native radios select on Space/arrows only; Enter is expected too.
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        setPaymentMethod('wallet');
                      }
                    }}
                    className="absolute -inset-2 m-0 opacity-0 cursor-pointer"
                  />
                  {paymentMethod === 'wallet' && <div className="w-2 h-2 rounded-full bg-[var(--on-primary)]" />}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm sm:text-base font-bold text-[var(--text-main)]">
                    SPACEIN PAY (Ví điện tử)
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] font-semibold">
                    Khuyên dùng • 1 Chạm
                  </span>
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5 flex items-center gap-2 flex-wrap">
                  <span>Số dư ví:</span>
                  <span className="font-bold text-[var(--text-main)] tabular-nums">
                    {wallet ? `${wallet.balance.toLocaleString('vi-VN')} ₫` : '...'}
                  </span>
                  {walletUnavailableMessage && !missingAmount ? (
                    <span className="text-[10px] font-semibold text-[var(--danger-text)]">{walletUnavailableMessage}</span>
                  ) : hasSufficientBalance ? (
                    <span className="text-[10px] font-semibold text-emerald-500">(Đủ số dư)</span>
                  ) : (
                    <span className="text-[10px] font-semibold text-rose-500">
                      (Thiếu {missingAmount.toLocaleString('vi-VN')} ₫)
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="w-8 h-8 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
              <Wallet className="size-4" />
            </div>
          </div>

          {paymentMethod === 'wallet' && !hasSufficientBalance && (
            <div className="mt-3 pt-3 border-t border-[var(--border-main)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs text-amber-500">
                <AlertTriangle className="size-3.5 shrink-0" />
                <span>{walletUnavailableMessage || 'Số dư ví chưa đủ cho đơn đặt chỗ này'}</span>
              </div>
              {onTopUp && (<button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onTopUp?.();
                }}
                className="px-3 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-bold flex items-center gap-1 shadow-xs hover:opacity-95 transition-all cursor-pointer"
              >
                <PlusCircle className="size-3.5" />
                <span>Nạp thêm {missingAmount.toLocaleString('vi-VN')} ₫</span>
              </button>)}
            </div>
          )}

          {paymentMethod === 'wallet' && hasSufficientBalance && requiresWalletPin && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="mt-3 pt-3 border-t border-[var(--border-main)] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <Lock className="size-3.5 text-[var(--primary)] shrink-0" />
                <span>Giao dịch trên {wallet?.limits.perTransaction.toLocaleString('vi-VN')} ₫ cần nhập mã PIN ví:</span>
              </div>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={walletPin}
                onChange={(e) => {
                  setWalletPin(e.target.value.replace(/\D/g, '').slice(0, 6));

                }}
                placeholder="Nhập PIN 6 số"
                aria-label="Mã PIN Ví SPACEIN"
                aria-invalid={Boolean(pinError)}
                aria-describedby={pinError ? 'booking-pin-error' : undefined}
                className="w-full sm:w-36 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs font-bold tracking-widest text-center focus:outline-none focus:border-[var(--primary)]"
              />
              {pinError && (
                <p id="booking-pin-error" role="alert" className="w-full text-xs text-rose-500 sm:basis-full">
                  {pinError}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
