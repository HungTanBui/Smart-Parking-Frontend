import React, { useState, useEffect } from 'react';
import {
  X,
  CreditCard,
  QrCode,
  Sparkles,
  Copy,
  Check,
  Clock,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import { useWalletStore } from '@/stores/useWalletStore';
import { TopupPackage, TopupSession } from '@/domain/entities/wallet.entity';
import { walletService } from '@/services/api/wallet.service';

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
  const [selectedMethod, setSelectedMethod] = useState<'vietqr' | 'vnpay' | 'bank_card'>('vietqr');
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
      if (e.key === 'Escape' && isOpen) {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const currentPackage = packages.find((p) => p.amount === selectedAmount);
  const activeAmount = isCustom ? Number(customAmountStr.replace(/\D/g, '')) || 0 : selectedAmount;
  const activeBonus = isCustom ? 0 : currentPackage?.bonusAmount || 0;

  const handleCopy = (text: string, fieldName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    toast.success(`Đã sao chép ${fieldName}`);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleCreateSession = async () => {
    if (activeAmount < 10000) {
      toast.error('Số tiền nạp tối thiểu là 10.000 đ');
      return;
    }

    const sess = await initiateTopup(activeAmount, selectedMethod, activeBonus);
    if (sess) {
      setSession(sess);
      setCountdown(900);
    } else {
      toast.error(useWalletStore.getState().error || 'Không tạo được giao dịch nạp tiền. Vui lòng thử lại.');
    }
  };

  const handleConfirmDone = async () => {
    if (!session) return;
    const ok = await confirmTopup(session.id);
    if (ok) {
      toast.success(
        `Nạp thành công ${session.amount.toLocaleString('vi-VN')} đ ${
          session.bonusAmount > 0 ? `(+ thưởng ${session.bonusAmount.toLocaleString('vi-VN')} đ)` : ''
        } vào Ví SPACEIN!`
      );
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
      onClick={handleClose}
    >
      <div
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
              <h3 className="font-bold text-base text-[var(--text-main)]">Nạp tiền vào Ví SPACEIN</h3>
              <p className="text-xs text-[var(--text-muted)]">Cộng số dư tức thì, bảo mật &amp; không mất phí</p>
            </div>
          </div>

          <button
            onClick={handleClose}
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
                <label className="block text-xs font-bold text-[var(--text-main)] uppercase tracking-wider mb-2.5">
                  1. Chọn số tiền nạp
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {packages.map((pkg) => {
                    const isSelected = !isCustom && selectedAmount === pkg.amount;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => {
                          setSelectedAmount(pkg.amount);
                          setIsCustom(false);
                        }}
                        className={`p-3 rounded-2xl border text-center transition-all cursor-pointer relative ${
                          isSelected
                            ? 'bg-[var(--primary)]/10 border-[var(--primary)] text-[var(--text-main)] shadow-sm'
                            : 'bg-[var(--bg-surface-2)] border-[var(--border-main)] text-[var(--text-muted)] hover:border-[var(--border-accent)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        {pkg.popular && (
                          <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] text-[9px] font-bold uppercase tracking-wider shadow-xs">
                            Khuyên dùng
                          </span>
                        )}
                        <div className="font-black text-sm sm:text-base tabular-nums">
                          {pkg.amount.toLocaleString('vi-VN')} ₫
                        </div>
                        {pkg.bonusAmount > 0 && (
                          <div className="text-[10px] font-bold text-[var(--status-avail)] mt-0.5 flex items-center justify-center gap-0.5">
                            <Sparkles size={10} />
                            <span>+{pkg.bonusAmount.toLocaleString('vi-VN')} ₫</span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Nhập số tiền tùy chọn */}
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => setIsCustom(true)}
                    className={`text-xs font-semibold cursor-pointer mb-2 flex items-center gap-1 ${
                      isCustom ? 'text-[var(--primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    <span>Hoặc nhập số tiền khác</span>
                  </button>

                  {isCustom && (
                    <div className="relative">
                      <input
                        type="text"
                        value={customAmountStr}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, '');
                          setCustomAmountStr(val ? Number(val).toLocaleString('vi-VN') : '');
                        }}
                        placeholder="Nhập số tiền (VD: 300.000)"
                        className="w-full px-4 py-3 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] focus:border-[var(--primary)] text-[var(--text-main)] text-base font-bold focus:outline-none tabular-nums"
                      />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--text-muted)]">
                        ₫
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Tóm tắt tiền nạp & thưởng */}
              <div className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between text-xs">
                <div>
                  <span className="text-[var(--text-muted)] block">Tổng số dư sẽ nhận:</span>
                  <span className="text-base font-black text-[var(--status-avail)] tabular-nums">
                    {(activeAmount + activeBonus).toLocaleString('vi-VN')} ₫
                  </span>
                </div>
                {activeBonus > 0 && (
                  <div className="text-right">
                    <span className="px-2.5 py-1 rounded-full bg-[var(--status-avail)]/15 border border-[var(--status-avail)]/30 text-[var(--status-avail)] font-bold text-[11px] inline-flex items-center gap-1">
                      <Sparkles size={11} />
                      Được tặng {activeBonus.toLocaleString('vi-VN')} ₫
                    </span>
                  </div>
                )}
              </div>

              {/* Chọn kênh thanh toán */}
              <div>
                <label className="block text-xs font-bold text-[var(--text-main)] uppercase tracking-wider mb-2.5">
                  2. Chọn phương thức thanh toán
                </label>
                <div className="space-y-2">
                  {/* VietQR */}
                  <label
                    onClick={() => setSelectedMethod('vietqr')}
                    className={`p-3.5 rounded-2xl border flex items-center justify-between cursor-pointer transition-all ${
                      selectedMethod === 'vietqr'
                        ? 'bg-[var(--primary)]/10 border-[var(--primary)]'
                        : 'bg-[var(--bg-surface-2)] border-[var(--border-main)] hover:border-[var(--border-accent)]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center p-1.5 shadow-sm">
                        <QrCode size={22} className="text-blue-600" />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
                          <span>Chuyển khoản VietQR nhanh</span>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-bold">
                            Tự động 24/7
                          </span>
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          Quét mã QR qua mọi ứng dụng ngân hàng &amp; ví điện tử
                        </div>
                      </div>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                        selectedMethod === 'vietqr'
                          ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                          : 'border-[var(--border-main)]'
                      }`}
                    >
                      {selectedMethod === 'vietqr' && <Check size={12} strokeWidth={3} />}
                    </div>
                  </label>

                  {/* VNPay */}
                  <label
                    onClick={() => setSelectedMethod('vnpay')}
                    className={`p-3.5 rounded-2xl border flex items-center justify-between cursor-pointer transition-all ${
                      selectedMethod === 'vnpay'
                        ? 'bg-[var(--primary)]/10 border-[var(--primary)]'
                        : 'bg-[var(--bg-surface-2)] border-[var(--border-main)] hover:border-[var(--border-accent)]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center p-1.5 shadow-sm font-black text-blue-600 text-xs">
                        VNPAY
                      </div>
                      <div>
                        <div className="text-sm font-bold text-[var(--text-main)]">Cổng thanh toán VNPay Sandbox</div>
                        <div className="text-xs text-[var(--text-muted)]">Thẻ ATM nội địa, QR-Pay, Thẻ quốc tế</div>
                      </div>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                        selectedMethod === 'vnpay'
                          ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                          : 'border-[var(--border-main)]'
                      }`}
                    >
                      {selectedMethod === 'vnpay' && <Check size={12} strokeWidth={3} />}
                    </div>
                  </label>

                  {/* Thẻ ngân hàng */}
                  <label
                    onClick={() => setSelectedMethod('bank_card')}
                    className={`p-3.5 rounded-2xl border flex items-center justify-between cursor-pointer transition-all ${
                      selectedMethod === 'bank_card'
                        ? 'bg-[var(--primary)]/10 border-[var(--primary)]'
                        : 'bg-[var(--bg-surface-2)] border-[var(--border-main)] hover:border-[var(--border-accent)]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center p-1.5 shadow-sm text-amber-500">
                        <CreditCard size={22} />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-[var(--text-main)]">Thẻ Visa / Mastercard / JCB</div>
                        <div className="text-xs text-[var(--text-muted)]">Thẻ thanh toán quốc tế trực tuyến</div>
                      </div>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                        selectedMethod === 'bank_card'
                          ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                          : 'border-[var(--border-main)]'
                      }`}
                    >
                      {selectedMethod === 'bank_card' && <Check size={12} strokeWidth={3} />}
                    </div>
                  </label>
                </div>
              </div>

              {/* Nút Tiếp tục */}
              <button
                type="button"
                disabled={isActionLoading || activeAmount <= 0}
                onClick={handleCreateSession}
                className="w-full py-3.5 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[var(--primary-glow)] transition-all cursor-pointer disabled:opacity-50"
              >
                {isActionLoading ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <>
                    <span>Tiếp tục thanh toán ({activeAmount.toLocaleString('vi-VN')} ₫)</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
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
                <span className="font-bold text-sm tabular-nums">{formatCountdown(countdown)}</span>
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
                    <span className="font-bold text-[var(--text-main)]">{session.bankName}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">Chủ tài khoản:</span>
                    <span className="font-bold text-[var(--text-main)]">{session.accountName}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">Số tài khoản:</span>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-[var(--text-main)]">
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
                      <span className="font-bold text-base text-[var(--status-avail)] tabular-nums">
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
                      <span className="font-bold text-xs text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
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

              {/* Nút mở cổng thanh toán / kiểm tra lại kết quả */}
              <div className="space-y-2 pt-1">
                {session.paymentUrl && (
                  <a
                    href={session.paymentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20 transition-all cursor-pointer"
                  >
                    <ExternalLink size={18} />
                    <span>Mở cổng thanh toán để tiếp tục</span>
                  </a>
                )}
                <button
                  type="button"
                  disabled={isActionLoading}
                  onClick={handleConfirmDone}
                  className="w-full py-3.5 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[var(--primary-glow)] transition-all cursor-pointer disabled:opacity-50"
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
                  className="w-full py-2.5 rounded-xl text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                >
                  Quay lại chọn phương thức khác
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

