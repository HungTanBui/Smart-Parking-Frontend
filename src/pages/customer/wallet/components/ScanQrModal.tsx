import React, { useState } from 'react';
import { X, ScanLine, CheckCircle2, Car, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useWalletStore } from '@/stores/useWalletStore';

import { WalletPaymentPin } from '@/components/booking/WalletPaymentPin';

interface ScanQrModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ScanQrModal: React.FC<ScanQrModalProps> = ({ isOpen, onClose }) => {
  const { wallet, pay, isActionLoading } = useWalletStore();
  const [confirmWallet, setConfirmWallet] = useState(false);
  const amount = 25000;
  const [successTx, setSuccessTx] = useState<any>(null);

  if (!isOpen || !wallet) return null;

  const handleSimulateScan = async (pin?: string) => {
    if (wallet.balance < amount) {
      toast.error('Số dư ví không đủ 25.000 ₫ để thanh toán');
      return;
    }

    if (!pin) {
      setConfirmWallet(true);
      return;
    }
    const res = await pay({
      pin,
      amount,
      orderReferenceId: `QR-BARRIER-${Date.now().toString().slice(-6)}`,
      title: 'Thanh toán quét mã QR tại trạm',
      description: 'Phí gửi xe quét mã QR tại Trạm kiểm soát Bãi đỗ xe A',
      lotName: 'Bãi xe trung tâm A',
      plateNumber: '51K-889.92',
    });

    if (res.success && res.transaction) {
      setSuccessTx(res.transaction);
      toast.success('Quét mã và thanh toán thành công!');
    } else if (res.error?.code === 'PIN_INVALID') {
      return res.error.message;
    } else {
      toast.error(res.error?.message || 'Thanh toán thất bại');
    }
  };

  const handleReset = () => {
    setConfirmWallet(false);
    setSuccessTx(null);
    onClose();
  };

  if (confirmWallet) {
    return <WalletPaymentPin amount={amount} onClose={() => setConfirmWallet(false)} onConfirm={handleSimulateScan} />;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
      <div className="relative w-full max-w-sm rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-4 border-b border-[var(--border-main)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-500">
              <ScanLine size={16} />
            </div>
            <h3 className="font-semibold text-sm text-[var(--text-main)]">Quét mã QR bãi đỗ</h3>
          </div>
          <button
            onClick={handleReset}
            className="p-1 rounded-lg hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {successTx ? (
          /* Payment Success view */
          <div className="p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 flex items-center justify-center mx-auto">
              <CheckCircle2 size={32} />
            </div>
            <div>
              <h4 className="font-semibold text-sm text-[var(--text-main)]">Thanh toán thành công!</h4>
              <p className="text-xs text-[var(--text-muted)] mt-1">Barrier đã tự động mở</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-xs text-left space-y-2">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Số tiền thanh toán:</span>
                <span className="font-semibold text-[var(--text-main)] tabular-nums">25.000 ₫</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Địa điểm:</span>
                <span className="font-medium text-[var(--text-main)]">Bãi xe trung tâm A</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Mã giao dịch:</span>
                <span className="font-medium text-[var(--text-main)]">{successTx.code}</span>
              </div>
            </div>
            <button
              onClick={handleReset}
              className="w-full py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-medium text-xs shadow-md cursor-pointer"
            >
              Đóng
            </button>
          </div>
        ) : (
          /* Scanner Viewfinder view */
          <div className="p-5 flex flex-col items-center text-center">
            {/* Viewfinder frame */}
            <div className="relative w-56 h-56 rounded-3xl bg-slate-900 border-2 border-emerald-500/40 p-3 overflow-hidden shadow-inner flex items-center justify-center">
              {/* Corner markers */}
              <div className="absolute top-2 left-2 w-6 h-6 border-t-4 border-l-4 border-emerald-400 rounded-tl-xl" />
              <div className="absolute top-2 right-2 w-6 h-6 border-t-4 border-r-4 border-emerald-400 rounded-tr-xl" />
              <div className="absolute bottom-2 left-2 w-6 h-6 border-b-4 border-l-4 border-emerald-400 rounded-bl-xl" />
              <div className="absolute bottom-2 right-2 w-6 h-6 border-b-4 border-r-4 border-emerald-400 rounded-br-xl" />

              {/* Animated scanning laser */}
              <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-lg shadow-emerald-400 animate-pulse" />

              <div className="text-center text-white/50 text-xs flex flex-col items-center gap-1">
                <Car size={32} className="text-white/40 mb-1" />
                <span>Hướng camera về mã QR</span>
                <span className="text-[10px] text-white/30">Tại trạm soát vé hoặc cột quét</span>
              </div>
            </div>

            <p className="text-xs text-[var(--text-muted)] mt-3 max-w-[240px]">
              Tự động nhận diện mã QR thanh toán hoặc mã trạm gửi xe SPACEIN
            </p>

            <button
              type="button"
              disabled={isActionLoading}
              onClick={() => void handleSimulateScan()}
              className="mt-4 w-full py-3 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-medium text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer transition-all"
            >
              <Sparkles size={14} />
              <span>{isActionLoading ? 'Đang thanh toán...' : 'Mô phỏng Quét mã thanh toán (25.000 ₫)'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
