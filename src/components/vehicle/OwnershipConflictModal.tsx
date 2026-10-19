import React, { useState } from 'react';

interface OwnershipConflictModalProps {
  isOpen: boolean;
  onClose: () => void;
  plate: string;
  onRequestShare?: () => void;
  onClaimOwnership?: (certFile: File | null, note: string) => void;
}

export const OwnershipConflictModal: React.FC<OwnershipConflictModalProps> = ({
  isOpen,
  onClose,
  plate,
  onRequestShare,
  onClaimOwnership,
}) => {
  const [activeAction, setActiveAction] = useState<'options' | 'claim_form' | 'success'>('options');
  const [claimNote, setClaimNote] = useState('');
  const [claimFile, setClaimFile] = useState<File | null>(null);
  const [successMessage, setSuccessMessage] = useState('');

  if (!isOpen) return null;

  const handleSendShareRequest = () => {
    if (onRequestShare) onRequestShare();
    setSuccessMessage(`Đã gửi yêu cầu cấp quyền sử dụng xe ${plate} đến chủ phương tiện. Bạn sẽ nhận được thông báo ngay khi chủ xe phê duyệt.`);
    setActiveAction('success');
  };

  const handleSubmittingClaim = (e: React.FormEvent) => {
    e.preventDefault();
    if (onClaimOwnership) {
      onClaimOwnership(claimFile, claimNote);
    }
    setSuccessMessage(`Đã tiếp nhận hồ sơ khiếu nại chính chủ cho biển số ${plate}. Bộ phận Quản trị viên sẽ đối chiếu cà-vẹt trong vòng 24h.`);
    setActiveAction('success');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-lg rounded-2xl bg-[var(--bg-surface)] border border-amber-500/30 shadow-2xl p-6 flex flex-col gap-5 text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif]">
        
        {/* Header with Amber Warning Icon */}
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 border border-amber-500/30 flex items-center justify-center">
              <span className="material-symbols-outlined text-[24px]">verified_user</span>
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[var(--text-main)]">
                Xung đột quyền sở hữu phương tiện
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Quy định OR-USER-07 &amp; Bảo mật tài sản người dùng
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {activeAction === 'options' && (
          <div className="flex flex-col gap-4">
            {/* Plate highlight */}
            <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between">
              <span className="text-xs text-[var(--text-muted)]">Biển số đang yêu cầu:</span>
              <span className="font-bold tracking-widest text-sm text-[var(--primary)] uppercase bg-[var(--bg-surface-3)] px-3 py-1 rounded-lg border border-[var(--border-main)]">
                {plate || '51H-928.11'}
              </span>
            </div>

            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Biển số xe này hiện đang được đăng ký trên hệ thống bởi một tài khoản khác (<strong className="text-[var(--text-main)]">Nguyễn T***</strong>). Để bảo vệ an toàn và ngăn chặn đăng ký trùng lặp, vui lòng chọn một trong hai phương án giải quyết:
            </p>

            {/* Option 1: Shared Access */}
            <div className="p-4 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:border-[var(--primary)] transition-all flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-[var(--primary)]">share</span>
                <span className="text-xs font-bold text-[var(--text-main)]">
                  1. Yêu cầu cấp quyền chia sẻ (Shared Access)
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Dành cho thành viên gia đình, bạn bè hoặc tài xế mượn xe. Chủ xe hiện tại sẽ nhận được thông báo và phê duyệt quyền lái xe cho bạn.
              </p>
              <button
                type="button"
                onClick={handleSendShareRequest}
                className="mt-2 w-full py-2 rounded-lg bg-[var(--primary-soft)] hover:bg-[var(--primary)] text-[var(--primary)] hover:text-[var(--on-primary)] border border-[var(--border-accent)] text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">send</span>
                <span>Gửi lời mời xin quyền chia sẻ</span>
              </button>
            </div>

            {/* Option 2: Claim Ownership */}
            <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 hover:border-amber-500/40 transition-all flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-amber-500">gavel</span>
                <span className="text-xs font-bold text-amber-400">
                  2. Khiếu nại xác minh quyền chính chủ (Claim Ownership)
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Dành cho trường hợp bạn vừa mua lại xe hoặc chủ cũ chưa gỡ biển số khỏi hệ thống. Bạn chỉ cần tải ảnh Cà-vẹt để Admin đối chiếu và chuyển quyền sở hữu.
              </p>
              <button
                type="button"
                onClick={() => setActiveAction('claim_form')}
                className="mt-2 w-full py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500 text-amber-400 hover:text-black border border-amber-500/30 text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">upload_file</span>
                <span>Gửi hồ sơ cà-vẹt xác minh</span>
              </button>
            </div>
          </div>
        )}

        {/* Claim Form Sub-step */}
        {activeAction === 'claim_form' && (
          <form onSubmit={handleSubmittingClaim} className="flex flex-col gap-4">
            <p className="text-xs text-[var(--text-muted)]">
              Vui lòng đính kèm ảnh chụp 2 mặt Cà-vẹt (Giấy chứng nhận đăng ký xe) để Quản trị viên tiến hành chuyển nhượng phương tiện sang tài khoản của bạn.
            </p>

            <div>
              <label className="text-xs font-bold text-[var(--text-main)] block mb-1">
                Tệp Cà-vẹt xe *
              </label>
              <input
                type="file"
                accept="image/*,.pdf"
                required
                onChange={(e) => setClaimFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-[var(--text-muted)] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[var(--primary)] file:text-[var(--on-primary)] file:cursor-pointer bg-[var(--bg-surface-2)] p-2 rounded-xl border border-[var(--border-main)]"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-[var(--text-main)] block mb-1">
                Ghi chú thêm (Tùy chọn)
              </label>
              <textarea
                rows={2}
                value={claimNote}
                onChange={(e) => setClaimNote(e.target.value)}
                placeholder="VD: Tôi vừa mua lại xe từ chủ cũ ngày 10/10/2026..."
                className="w-full bg-[var(--bg-surface-2)] rounded-xl p-3 text-xs text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-main)]">
              <button
                type="button"
                onClick={() => setActiveAction('options')}
                className="px-3.5 py-2 rounded-xl border border-[var(--border-main)] text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                Quay lại
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-bold text-xs shadow-md transition-all cursor-pointer flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">check_circle</span>
                <span>Gửi yêu cầu xác minh</span>
              </button>
            </div>
          </form>
        )}

        {/* Success step */}
        {activeAction === 'success' && (
          <div className="py-4 flex flex-col items-center text-center gap-3">
            <div className="w-14 h-14 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center border border-[var(--border-accent)]">
              <span className="material-symbols-outlined text-[32px]">check</span>
            </div>
            <h4 className="text-sm font-bold text-[var(--text-main)]">Yêu cầu đã được gửi</h4>
            <p className="text-xs text-[var(--text-muted)] max-w-sm">
              {successMessage}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-2 px-6 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-bold text-xs shadow-md cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default OwnershipConflictModal;
