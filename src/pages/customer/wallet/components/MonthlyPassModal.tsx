import React, { useState } from 'react';
import { X, CalendarCheck, CheckCircle2, ShieldCheck, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useWalletStore } from '@/stores/useWalletStore';

interface MonthlyPassModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MonthlyPassModal: React.FC<MonthlyPassModalProps> = ({ isOpen, onClose }) => {
  const { wallet, pay, isActionLoading } = useWalletStore();
  const [selectedPass, setSelectedPass] = useState<'lotA' | 'lotB' | 'lotC'>('lotA');
  const [isSuccess, setIsSuccess] = useState(false);
  const [successTx, setSuccessTx] = useState<any>(null);

  if (!isOpen || !wallet) return null;

  const passes = [
    {
      id: 'lotA',
      lotName: 'Bãi xe trung tâm A',
      type: 'Vé tháng ô tô',
      originalPrice: 1200000,
      walletPrice: 900000,
      discount: 'Giảm 25%',
      benefits: ['Không giới hạn lượt ra vào 24/7', 'Ưu tiên giữ vị trí tầng đẹp', 'Quét QR/Biển số vào cổng'],
    },
    {
      id: 'lotB',
      lotName: 'Bãi xe ngoài trời B',
      type: 'Vé tháng ô tô / xe máy',
      originalPrice: 800000,
      walletPrice: 600000,
      discount: 'Giảm 25%',
      benefits: ['Ra vào tự do cả ngày', 'Mái che mát toàn khu', 'Thanh toán tự động qua ví'],
    },
    {
      id: 'lotC',
      lotName: 'Bãi xe ngầm C (Lê Duẩn)',
      type: 'Vé tháng hầm cao cấp',
      originalPrice: 1500000,
      walletPrice: 1100000,
      discount: 'Giảm 30%',
      benefits: ['Đỗ xe 2 tầng hầm B1/B2', 'Có trụ sạc điện EV chuẩn', 'Bảo hiểm xe 24/7'],
    },
  ];

  const current = passes.find((p) => p.id === selectedPass)!;
  const isSufficient = wallet.balance >= current.walletPrice;

  const handleSubscribe = async () => {
    if (!isSufficient) {
      toast.error(`Số dư ví không đủ ${current.walletPrice.toLocaleString('vi-VN')} ₫. Vui lòng nạp thêm.`);
      return;
    }

    const res = await pay({
      amount: current.walletPrice,
      orderReferenceId: `PASS-MONTH-${Date.now().toString().slice(-6)}`,
      title: `Đăng ký vé tháng: ${current.lotName}`,
      description: `Gói vé tháng 30 ngày tại ${current.lotName} (${current.type})`,
      lotName: current.lotName,
    });

    if (res.success && res.transaction) {
      setSuccessTx(res.transaction);
      setIsSuccess(true);
      toast.success('Đăng ký vé tháng thành công!');
    } else {
      toast.error(res.error?.message || 'Đăng ký vé tháng thất bại');
    }
  };

  const handleReset = () => {
    setIsSuccess(false);
    setSuccessTx(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="relative w-full max-w-lg rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[var(--border-main)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-500">
              <CalendarCheck size={18} />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-[var(--text-main)]">Gói Vé Tháng SPACEIN</h3>
              <p className="text-xs text-[var(--text-muted)]">Chiết khấu độc quyền thanh toán qua ví</p>
            </div>
          </div>
          <button
            onClick={handleReset}
            className="p-1.5 rounded-xl hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {isSuccess ? (
          /* Success View */
          <div className="p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 flex items-center justify-center mx-auto">
              <CheckCircle2 size={32} />
            </div>
            <div>
              <h4 className="font-semibold text-base text-[var(--text-main)]">Đăng ký vé tháng thành công!</h4>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Thời hạn sử dụng: 30 ngày kể từ hôm nay
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-left text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Bãi đỗ xe:</span>
                <span className="font-medium text-[var(--text-main)]">{current.lotName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Số tiền thanh toán:</span>
                <span className="font-semibold text-[var(--status-avail-text)] tabular-nums">
                  {current.walletPrice.toLocaleString('vi-VN')} ₫
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Mã hợp đồng:</span>
                <span className="font-medium text-[var(--text-main)]">{successTx?.code}</span>
              </div>
            </div>
            <button
              onClick={handleReset}
              className="w-full py-3 rounded-2xl bg-[var(--primary)] text-[var(--on-primary)] font-medium text-sm shadow-md cursor-pointer"
            >
              Hoàn tất
            </button>
          </div>
        ) : (
          /* Subscription Packages View */
          <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
            {/* Packages selector */}
            <div className="space-y-3">
              {passes.map((p) => {
                const isSelected = selectedPass === p.id;
                return (
                  <div
                    key={p.id}
                    onClick={() => setSelectedPass(p.id as any)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] shadow-sm'
                        : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:border-[var(--border-accent)]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-[var(--text-main)]">{p.lotName}</span>
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                          {p.discount}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-[var(--text-muted)] line-through mr-1.5 tabular-nums">
                          {p.originalPrice.toLocaleString('vi-VN')} ₫
                        </span>
                        <span className="text-sm font-semibold text-[var(--primary)] tabular-nums">
                          {p.walletPrice.toLocaleString('vi-VN')} ₫
                        </span>
                      </div>
                    </div>

                    <div className="text-[11px] text-[var(--text-muted)] space-y-1 mt-2">
                      {p.benefits.map((b, i) => (
                        <div key={i} className="flex items-center gap-1.5">
                          <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                          <span>{b}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Wallet Balance check & CTA */}
            <div className="pt-2 border-t border-[var(--border-main)] flex items-center justify-between text-xs">
              <div>
                <span className="text-[var(--text-muted)] block">Số dư ví hiện tại:</span>
                <span className="font-semibold text-[var(--text-main)] tabular-nums">
                  {wallet.balance.toLocaleString('vi-VN')} ₫
                </span>
              </div>
              <button
                type="button"
                disabled={isActionLoading || !isSufficient}
                onClick={handleSubscribe}
                className="px-5 py-3 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-medium text-xs sm:text-sm flex items-center gap-1.5 shadow-md shadow-[var(--primary-glow)] transition-all cursor-pointer disabled:opacity-50"
              >
                <Sparkles size={15} />
                <span>{isActionLoading ? 'Đang xử lý...' : `Đăng ký (${current.walletPrice.toLocaleString('vi-VN')} ₫)`}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
