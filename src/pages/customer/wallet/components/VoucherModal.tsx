import React, { useState } from 'react';
import { X, Tag, Copy, Check, TicketPercent } from 'lucide-react';
import { toast } from 'sonner';

interface VoucherModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const VoucherModal: React.FC<VoucherModalProps> = ({ isOpen, onClose }) => {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  if (!isOpen) return null;

  const vouchers = [
    {
      code: 'SPACEIN20K',
      discount: 'Giảm 20.000 ₫',
      desc: 'Áp dụng cho lượt gửi xe đầu tuần tại tất cả các bãi đỗ SPACEIN',
      expiry: 'Hạn dùng: 30/11/2026',
      minOrder: 'Đơn từ 40.000 ₫',
    },
    {
      code: 'HAMC50',
      discount: 'Giảm 50%',
      desc: 'Ưu đãi dành riêng cho khách hàng gửi xe tại Bãi xe ngầm C (Lê Duẩn)',
      expiry: 'Hạn dùng: 15/12/2026',
      minOrder: 'Tối đa giảm 30.000 ₫',
    },
    {
      code: 'VNPAY5K',
      discount: 'Giảm 5.000 ₫',
      desc: 'Giảm trực tiếp khi thanh toán tiền giữ xe bằng SPACEIN PAY',
      expiry: 'Hạn dùng: Vô thời hạn',
      minOrder: 'Mọi đơn đặt chỗ',
    },
  ];

  const handleCopy = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    toast.success(`Đã sao chép mã ${code}`);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="relative w-full max-w-md rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[var(--border-main)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center text-rose-500">
              <TicketPercent size={18} />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-[var(--text-main)]">Kho Voucher Đỗ Xe</h3>
              <p className="text-xs text-[var(--text-muted)]">Mã giảm giá cước đỗ &amp; đặt chỗ</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Voucher List */}
        <div className="p-4 sm:p-5 space-y-3 overflow-y-auto">
          {vouchers.map((v) => (
            <div
              key={v.code}
              className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between gap-3 relative overflow-hidden group hover:border-[var(--primary)] transition-all"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-extrabold text-sm text-[var(--primary)]">{v.discount}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-main)] text-[var(--text-main)]">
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
                onClick={() => handleCopy(v.code)}
                className="shrink-0 px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] border border-[var(--border-main)] text-xs font-bold text-[var(--text-main)] transition-colors flex items-center gap-1 cursor-pointer"
              >
                {copiedCode === v.code ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedCode === v.code ? 'Đã chép' : 'Sao chép'}</span>
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
