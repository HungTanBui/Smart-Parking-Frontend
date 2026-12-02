import React, { useState, useEffect } from 'react';
import {
  X,
  QrCode,
  Copy,
  Check,
  Clock,
  ArrowRight,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useWalletStore } from '@/stores/useWalletStore';
import { TopupPackage, TopupSession } from '@/domain/entities/wallet.entity';
import { PaymentType } from '@/services/api/payment.service';
import { walletService } from '@/services/api/wallet.service';
import { AccessibleDialog } from '@/components/common/AccessibleDialog';

interface TopupModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultAmount?: number;
}

export const TopupModal: React.FC<TopupModalProps> = ({
  isOpen,
  onClose,
  defaultAmount = 200000,
}) => {
  const { initiateTopup, confirmTopup, cancelTopup, isActionLoading } = useWalletStore();
  const [packages, setPackages] = useState<TopupPackage[]>([]);
  const [selectedAmount, setSelectedAmount] = useState<number>(defaultAmount);
  const [customAmountStr, setCustomAmountStr] = useState<string>('');
  const [isCustom, setIsCustom] = useState<boolean>(false);
  const [pendingMethod, setPendingMethod] = useState<'vietqr' | 'vnpay' | null>(null);
  const [session, setSession] = useState<TopupSession | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number>(900); // 15 mins

  useEffect(() => {
    walletService.getTopupPackages().then((pkgs) => {
      setPackages(pkgs);
      if (pkgs.length > 0 && !defaultAmount) {
        setSelectedAmount(pkgs.find((p) => p.popular)?.amount || pkgs[0].amount);
      }
    });
  }, [defaultAmount]);

  useEffect(() => {
    if (!session) return;
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          toast.error('Mã nạp tiền đã hết hạn, vui lòng tạo lại giao dịch mới.');
          setSession(null);
          cancelTopup();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [session, cancelTopup]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isActionLoading && !pendingMethod) {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isActionLoading, pendingMethod]);

  // The user cannot dismiss the dialog while a top-up request is running.
  const handleDismiss = () => {
    if (!isActionLoading && !pendingMethod) handleClose();
  };

  if (!isOpen) return null;

  const isOpeningGateway = pendingMethod !== null;
  const activeAmount = isCustom ? Number(customAmountStr.replace(/\D/g, '')) || 0 : selectedAmount;

  const handleCopy = (text: string, fieldName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    toast.success(`Đã sao chép ${fieldName}`);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleCreateSession = async (method: 'vietqr' | 'vnpay') => {
    if (isOpeningGateway || useWalletStore.getState().isActionLoading) return;
    if (activeAmount < 10000) {
      toast.error('Số tiền nạp tối thiểu là 10.000 đ');
      return;
    }
    if (!Number.isSafeInteger(activeAmount)) {
      toast.error('Số tiền nạp không hợp lệ.');
      return;
    }

    setPendingMethod(method);
    try {
      const nextSession = await initiateTopup(activeAmount, method, 0);
      if (!nextSession) {
        toast.error(useWalletStore.getState().error || 'Không tạo được giao dịch nạp tiền. Vui lòng thử lại.');
        return;
      }

      if (nextSession.paymentUrl) {
        try {
          sessionStorage.setItem('payment_context', JSON.stringify({
            paymentType: PaymentType.WalletTopup,
            redirectAfterSuccess: '/wallet',
            sourceTitle: 'Nạp tiền vào Ví SPACEIN',
          }));
        } catch {
          // The payment gateway sends transaction details back in its return URL.
        }
        window.location.assign(nextSession.paymentUrl);
        handleClose();
        return;
      }

      if (nextSession.qrUrl || nextSession.accountNumber) {
        setSession(nextSession);
        setCountdown(900);
      } else {
        cancelTopup();
        toast.error('Cổng thanh toán chưa trả về liên kết. Vui lòng thử lại.');
      }
    } finally {
      setPendingMethod(null);
    }
  };

  const handleConfirmDone = async () => {
    if (!session) return;
    const ok = await confirmTopup(session.id);
    if (ok) {
      toast.success(`Nạp thành công ${session.amount.toLocaleString('vi-VN')} đ vào Ví SPACEIN!`);
      handleClose();
    } else {
      toast.error(
        useWalletStore.getState().error ||
          'Chưa xác nhận được tiền nạp. Nếu bạn đã thanh toán, vui lòng đợi ít phút rồi thử lại.'
      );
    }
  };

  const handleClose = () => {
    setSession(null);
    cancelTopup();
    onClose();
  };

  const formatCountdown = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={handleDismiss}
    >
      <AccessibleDialog
        label="Nạp tiền vào Ví SPACEIN"
        onClose={() => {
          if (!isActionLoading && !pendingMethod) handleClose();
        }}
        className="relative w-full max-w-lg rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[var(--border-main)] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[var(--primary)]/15 border border-[var(--border-accent)] flex items-center justify-center text-[var(--primary)]">
              <QrCode size={20} />
            </div>
            <div>
              <h3 className="font-medium text-sm text-[var(--text-main)]">Nạp tiền vào Ví SPACEIN</h3>
              <p className="text-xs text-[var(--text-muted)]">Cộng số dư tức thì, bảo mật &amp; không mất phí</p>
            </div>
          </div>

          <button
            onClick={handleDismiss}
            disabled={isActionLoading || isOpeningGateway}
            className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
            aria-label="Đóng hộp thoại"
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {!session ? (
            /* Bước 1: Chọn số tiền và phương thức */
            <>
              {/* Chọn gói nạp nhanh */}
              <div>
                <label className="block text-xs font-medium text-[var(--text-main)] uppercase tracking-wider mb-2.5">
                  1. Chọn số tiền nạp
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {packages.map((pkg) => {
                    const isSelected = !isCustom && selectedAmount === pkg.amount;
                    return (
                      <div key={pkg.id} className="relative pt-4">
                        <button
                          type="button"
                          disabled={isOpeningGateway}
                          onClick={() => {
                            setSelectedAmount(pkg.amount);
                            setIsCustom(false);
                          }}
                          className={`w-full p-3 rounded-2xl border text-center transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--primary)]/10 border-[var(--primary)] text-[var(--text-main)] shadow-sm'
                              : 'bg-[var(--bg-surface-2)] border-[var(--border-main)] text-[var(--text-muted)] hover:border-[var(--border-accent)] hover:text-[var(--text-main)]'
                          }`}
                        >
                          <div className="font-medium text-sm tabular-nums">
                            {pkg.amount.toLocaleString('vi-VN')} ₫
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Nhập số tiền tùy chọn */}
                <div className="mt-3">
                  <button
                    type="button"
                    disabled={isOpeningGateway}
                    onClick={() => setIsCustom(true)}
                    className={`text-xs font-medium cursor-pointer mb-2 flex items-center gap-1 ${
                      isCustom ? 'text-[var(--primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    <span>Hoặc nhập số tiền khác</span>
                  </button>

                  {isCustom && (
                    <div className="relative">
                      <input
                        type="text"
                        disabled={isOpeningGateway}
                        value={customAmountStr}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '');
                          setCustomAmountStr(val ? Number(val).toLocaleString('vi-VN') : '');
                        }}
                        placeholder="Nhập số tiền (VD: 300.000)"
                        className="w-full px-4 py-3 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] focus:border-[var(--primary)] text-[var(--text-main)] text-sm font-medium focus:outline-none tabular-nums"
                      />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-medium text-[var(--text-muted)]">
                        ₫
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Tóm tắt tiền nạp */}
              <div className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between text-xs">
                <div>
                  <span className="text-[var(--text-muted)] block">Số dư sẽ được cộng:</span>
                  <span className="text-sm font-medium text-[var(--status-avail-text)] tabular-nums">
                    {activeAmount.toLocaleString('vi-VN')} ₫
                  </span>
                </div>
              </div>

              {/* Chọn kênh thanh toán */}
              <div>
                <label className="block text-xs font-medium text-[var(--text-main)] uppercase tracking-wider mb-2.5">
                  2. Chọn phương thức thanh toán
                </label>
                <div className="space-y-2">
                  {([
                    { method: 'vietqr', name: 'Chuyển khoản VietQR nhanh', logo: 'vietqr-logo.png', alt: 'VietQR', description: 'Quét mã QR qua ứng dụng ngân hàng trên PayOS' },
                    { method: 'vnpay', name: 'Cổng thanh toán VNPay', logo: 'vnpay-logo.png', alt: 'VNPay', description: 'Thẻ ATM nội địa, QR-Pay, thẻ quốc tế' },
                  ] as const).map(({ method, name, logo, alt, description }) => (
                    <button
                      key={method}
                      type="button"
                      disabled={isActionLoading || isOpeningGateway}
                      onClick={() => void handleCreateSession(method)}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] p-3.5 text-left transition-colors enabled:cursor-pointer enabled:hover:border-[var(--primary)] disabled:opacity-60"
                    >
                      <span className="flex items-center gap-3">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 shadow-sm">
                          <img src={'/payments/' + logo} alt={alt} className="size-full object-contain" />
                        </span>
                        <span>
                          <span className="block text-xs font-medium text-[var(--text-main)]">{name}</span>
                          <span className="block text-[11px] text-[var(--text-muted)]">{description}</span>
                        </span>
                      </span>
                      {pendingMethod === method
                        ? <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin text-[var(--primary)]" />
                        : <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-[var(--text-muted)]" />}
                    </button>
                  ))}
                  {isOpeningGateway && <p role="status" className="text-xs text-[var(--text-muted)]">Đang mở cổng thanh toán…</p>}
                </div>
              </div>
            </>
          ) : (
            /* Bước 2: Hiển thị VietQR hoặc Cổng xác nhận */
            <div className="space-y-4">
              {/* Countdown Alert */}
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between text-xs text-amber-400">
                <div className="flex items-center gap-2">
                  <Clock size={16} />
                  <span>Vui lòng hoàn tất thanh toán trong:</span>
                </div>
                <span className="font-medium text-xs tabular-nums">{formatCountdown(countdown)}</span>
              </div>

              {/* QR Image Box */}
              {session.qrUrl && (
                <div className="flex flex-col items-center justify-center p-6 bg-white dark:bg-slate-900 rounded-3xl border border-[var(--border-main)] shadow-inner">
                  <div className="w-52 h-52 rounded-2xl overflow-hidden bg-white p-2 border border-slate-200 shadow-md">
                    <img src={session.qrUrl} alt="VietQR" className="w-full h-full object-contain" />
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-3 text-center">
                    Mở ứng dụng ngân hàng hoặc ví điện tử để quét mã VietQR trên
                  </div>
                </div>
              )}

              {/* Thông tin chuyển khoản chi tiết */}
              {session.accountNumber && (
                <div className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">Ngân hàng thụ hưởng:</span>
                    <span className="font-medium text-[var(--text-main)]">{session.bankName}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">Chủ tài khoản:</span>
                    <span className="font-medium text-[var(--text-main)]">{session.accountName}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">Số tài khoản:</span>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-xs text-[var(--text-main)]">
                        {session.accountNumber}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(session.accountNumber || '', 'Số tài khoản')}
                        className="p-1 rounded-md hover:bg-[var(--bg-surface)] text-[var(--primary)] cursor-pointer"
                        title="Sao chép số tài khoản"
                      >
                        {copiedField === 'Số tài khoản' ? <Check size={14} /> : <Copy size={14} />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">Số tiền cần nạp:</span>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm text-[var(--status-avail-text)] tabular-nums">
                        {session.amount.toLocaleString('vi-VN')} ₫
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(session.amount.toString(), 'Số tiền')}
                        className="p-1 rounded-md hover:bg-[var(--bg-surface)] text-[var(--primary)] cursor-pointer"
                        title="Sao chép số tiền"
                      >
                        {copiedField === 'Số tiền' ? <Check size={14} /> : <Copy size={14} />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border-main)]">
                    <span className="text-[var(--text-muted)]">Nội dung chuyển khoản:</span>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-xs text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                        {session.transferContent}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(session.transferContent || '', 'Nội dung chuyển khoản')}
                        className="p-1 rounded-md hover:bg-[var(--bg-surface)] text-[var(--primary)] cursor-pointer"
                        title="Sao chép nội dung chuyển khoản"
                      >
                        {copiedField === 'Nội dung chuyển khoản' ? <Check size={14} /> : <Copy size={14} />}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Kiểm tra kết quả nạp qua QR */}
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={isActionLoading}
                  onClick={handleConfirmDone}
                  className="w-full py-3.5 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-medium text-xs flex items-center justify-center gap-2 shadow-lg shadow-[var(--primary-glow)] transition-all cursor-pointer disabled:opacity-50"
                >
                  {isActionLoading ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : (
                    <>
                      <ShieldCheck size={18} />
                      <span>Tôi đã thanh toán, kiểm tra lại</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setSession(null)}
                  className="w-full py-2.5 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                >
                  Quay lại chọn phương thức khác
                </button>
              </div>
            </div>
          )}
        </div>
      </AccessibleDialog>
    </div>
  );
};
