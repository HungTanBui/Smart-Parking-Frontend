import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Copy, Check, TicketPercent, Gift, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { useWalletStore } from '@/stores/useWalletStore';
import type { ParkingVoucher } from '../mockParkingVouchers';

// System-wide vouchers come from the Backend once it serves them; sample codes are not shown (real data only, Khôi 28/11)
const systemVouchers: ParkingVoucher[] = [];

interface VoucherModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenRedeem?: () => void;
}

export const VoucherModal: React.FC<VoucherModalProps> = ({ isOpen, onClose, onOpenRedeem }) => {
  const navigate = useNavigate();
  const { vouchers, fetchVouchers } = useWalletStore();
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      void fetchVouchers();
    }
  }, [isOpen, fetchVouchers]);

  if (!isOpen) return null;

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      toast.success(`Đã sao chép mã ${code}`);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      toast.error('Không thể sao chép tự động. Vui lòng chọn mã thủ công.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="relative w-full max-w-md rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[var(--border-main)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center text-rose-500">
              <TicketPercent size={18} />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-[var(--text-main)]">Kho Voucher Đỗ Xe</h3>
              <p className="text-xs text-[var(--text-muted)]">Mã giảm giá đã đổi &amp; ưu đãi từ SPACEIN</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-xl hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Voucher List */}
        <div className="p-4 sm:p-5 space-y-5 overflow-y-auto">
          {/* Redeemed Account Vouchers */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-[var(--text-main)] flex items-center gap-1.5">
                <Sparkles size={13} className="text-[var(--primary)]" />
                <span>Voucher đã đổi từ điểm thưởng ({vouchers.length})</span>
              </h4>
              {onOpenRedeem && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenRedeem();
                  }}
                  className="text-[11px] font-semibold text-[var(--primary)] hover:underline cursor-pointer inline-flex items-center gap-1"
                >
                  <Gift size={12} />
                  <span>Đổi thêm</span>
                </button>
              )}
            </div>

            {vouchers.length === 0 ? (
              <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-2)] border border-dashed border-[var(--border-main)] text-center space-y-2">
                <p className="text-xs text-[var(--text-muted)]">
                  Bạn chưa đổi voucher nào. Dùng điểm tích lũy để đổi voucher 5k, 10k hoặc 20k.
                </p>
                {onOpenRedeem && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRedeem();
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-semibold cursor-pointer hover:opacity-90 transition-opacity"
                  >
                    Đổi điểm ngay
                  </button>
                )}
              </div>
            ) : (
              vouchers.map((v) => {
                const isAvailable = v.status === 'available';
                const statusLabel =
                  v.status === 'used' ? 'Đã sử dụng' : v.status === 'expired' ? 'Hết hạn' : 'Sẵn sàng dùng';
                const statusClass =
                  v.status === 'available'
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                    : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-main)]';

                return (
                  <div
                    key={v.id}
                    className={`p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between gap-3 transition-all ${
                      isAvailable ? 'hover:border-[var(--primary)]' : 'opacity-65'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                        <span className="font-semibold text-sm text-[var(--primary)]">
                          Giảm {v.discountAmount.toLocaleString('vi-VN')} ₫
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-main)] text-[var(--text-main)] tabular-nums">
                          {v.code}
                        </span>
                        <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-md border ${statusClass}`}>
                          {statusLabel}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] leading-relaxed">{v.description}</p>
                      <div className="flex items-center gap-2 text-[10px] text-[var(--text-dim)] mt-1.5">
                        <span>HSD: {new Date(v.expiresAt).toLocaleDateString('vi-VN')}</span>
                        <span>•</span>
                        <span>Đơn từ {v.minOrderAmount.toLocaleString('vi-VN')} ₫</span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={!isAvailable}
                        onClick={() => void handleCopy(v.code)}
                        className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] border border-[var(--border-main)] text-xs font-medium text-[var(--text-main)] transition-colors flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        {copiedCode === v.code ? <Check size={13} /> : <Copy size={13} />}
                        <span>{copiedCode === v.code ? 'Đã chép' : 'Sao chép'}</span>
                      </button>
                      {isAvailable && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            navigate('/find');
                          }}
                          className="px-3 py-1 rounded-xl bg-[var(--primary)]/12 hover:bg-[var(--primary)] hover:text-[var(--on-primary)] text-[var(--primary)] text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          Dùng đặt chỗ
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* System Vouchers */}
          {systemVouchers.length > 0 && <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-[var(--text-muted)]">
              Ưu đãi hệ thống SPACEIN
            </h4>
            {systemVouchers.map((v) => (
              <div
                key={v.code}
                className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between gap-3 relative overflow-hidden group hover:border-[var(--primary)] transition-all"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-semibold text-sm text-[var(--primary)]">{v.discount}</span>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-main)] text-[var(--text-main)]">
                      {v.code}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">{v.desc}</p>
                  <div className="flex items-center gap-3 text-[10px] text-[var(--text-dim)] mt-2">
                    <span>{v.expiry}</span>
                    <span>•</span>
                    <span>{v.minOrder}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopy(v.code)}
                  className="shrink-0 px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] border border-[var(--border-main)] text-xs font-medium text-[var(--text-main)] transition-colors flex items-center gap-1 cursor-pointer"
                >
                  {copiedCode === v.code ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedCode === v.code ? 'Đã chép' : 'Sao chép'}</span>
                </button>
              </div>
            ))}
          </div>}
        </div>
      </div>
    </div>
  );
};
