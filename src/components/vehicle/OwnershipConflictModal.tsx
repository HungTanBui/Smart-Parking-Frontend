import React from 'react';
import { ShieldAlert, X, Share2, Gavel, Phone, Mail } from 'lucide-react';
import { AccessibleDialog } from '@/components/common/AccessibleDialog';

interface OwnershipConflictModalProps {
  isOpen: boolean;
  onClose: () => void;
  plate: string;
}

export const OwnershipConflictModal: React.FC<OwnershipConflictModalProps> = ({
  isOpen,
  onClose,
  plate,
}) => {
  if (!isOpen) return null;

  return (
    <AccessibleDialog
      label="Xung đột quyền sở hữu phương tiện"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[var(--bg-surface)] border border-amber-500/30 shadow-2xl p-6 flex flex-col gap-5 text-[var(--text-main)]">
        {/* Header with Amber Warning Icon */}
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 border border-amber-500/30 flex items-center justify-center">
              <ShieldAlert size={22} />
            </div>
            <div>
              <h3 id="ownership-conflict-title" className="text-base sm:text-lg font-bold text-[var(--text-main)]">
                Xung đột quyền sở hữu phương tiện
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Quy định OR-USER-07 &amp; Bảo mật tài sản người dùng
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại xung đột quyền sở hữu"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex flex-col gap-4">
          {/* Plate highlight */}
          <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between">
            <span className="text-xs text-[var(--text-muted)]">Biển số đang yêu cầu:</span>
            <span className="font-bold tracking-widest text-sm text-[var(--primary)] uppercase bg-[var(--bg-surface-3)] px-3 py-1 rounded-lg border border-[var(--border-main)] tabular-nums">
              {plate || '—'}
            </span>
          </div>

          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            Biển số xe này hiện đang được đăng ký trên hệ thống bởi một tài khoản khác. Để bảo vệ an toàn và ngăn chặn đăng ký trùng lặp, vui lòng thực hiện theo một trong hai hướng dẫn sau:
          </p>

          {/* Option 1: Shared Access */}
          <div className="p-4 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Share2 size={18} className="text-[var(--primary)] shrink-0" />
              <span className="text-xs font-bold text-[var(--text-main)]">
                1. Nhận quyền chia sẻ từ chủ xe (Shared Access)
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Dành cho thành viên gia đình hoặc người sử dụng chung xe. Chủ xe hiện tại có thể vào mục <strong className="text-[var(--text-main)]">Xe của tôi → Chia sẻ quyền sử dụng</strong> và nhập email/số điện thoại SPACEIN của bạn.
            </p>
          </div>

          {/* Option 2: Claim Ownership via Support */}
          <div className="p-4 rounded-xl border border-amber-500/25 bg-amber-500/5 flex flex-col gap-2.5">
            <div className="flex items-center gap-2">
              <Gavel size={18} className="text-amber-500 shrink-0" />
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                2. Xác minh chuyển quyền sở hữu (Chủ xe mới)
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
              Nếu bạn vừa mua lại xe hoặc chủ cũ chưa gỡ biển số khỏi hệ thống, vui lòng gửi ảnh chụp 2 mặt giấy đăng ký xe (cà-vẹt) kèm biển số <strong className="text-[var(--text-main)]">{plate || '—'}</strong> qua kênh hỗ trợ để Quản trị viên xác minh chuyển quyền:
            </p>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-main)] pt-1">
              <span className="inline-flex items-center gap-1.5">
                <Phone size={13} className="text-[var(--primary)]" />
                <strong className="tabular-nums">1900 6868</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Mail size={13} className="text-[var(--primary)]" />
                <strong>support@spacein.vn</strong>
              </span>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-xs cursor-pointer transition-colors"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      </div>
    </AccessibleDialog>
  );
};

export default OwnershipConflictModal;
