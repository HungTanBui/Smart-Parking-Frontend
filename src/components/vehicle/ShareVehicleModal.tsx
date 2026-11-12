import React, { useState } from 'react';
import { Vehicle } from '@/domain/entities/vehicle.entity';
import { vehicleService, CheckRecipientResult } from '@/services/api/vehicle.service';

interface ShareVehicleModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle: Vehicle | null;
  onInvite: (data: { email: string; name?: string }) => Promise<{ success: boolean; error?: string } | void> | void;
  onCheckRecipient?: (email: string) => Promise<{ success: boolean; data?: CheckRecipientResult; error?: string }>;
}

export const ShareVehicleModal: React.FC<ShareVehicleModalProps> = ({
  isOpen,
  onClose,
  vehicle,
  onInvite,
  onCheckRecipient,
}) => {
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const [verifiedUser, setVerifiedUser] = useState<CheckRecipientResult | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !vehicle) return null;

  const handleCheckUser = async (emailToCheck?: string) => {
    const email = (emailToCheck ?? recipientEmail).trim().toLowerCase();
    if (!email) {
      setError('Vui lòng nhập địa chỉ email người nhận để kiểm tra.');
      return null;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setError('Địa chỉ email không hợp lệ (VD: nguoidung@email.com).');
      return null;
    }

    try {
      setIsChecking(true);
      setError(null);

      const checkFn = onCheckRecipient
        ? onCheckRecipient(email)
        : vehicleService.checkShareRecipient(vehicle.id, email);

      const res = await checkFn;

      if (!res.success || !res.data) {
        setVerifiedUser(null);
        setError(res.error || 'Không tìm thấy người dùng với email này trong hệ thống.');
        return null;
      }

      setVerifiedUser(res.data);
      if (!recipientName.trim()) {
        setRecipientName(res.data.fullName);
      }
      return res.data;
    } catch (err: any) {
      setVerifiedUser(null);
      setError(err?.message || 'Không thể kiểm tra người dùng. Vui lòng thử lại.');
      return null;
    } finally {
      setIsChecking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = recipientEmail.trim().toLowerCase();
    if (!trimmedEmail) {
      setError('Vui lòng nhập địa chỉ email người nhận.');
      return;
    }

    // Step 1: Ensure user availability is checked in DB
    let targetUser = verifiedUser;
    if (!targetUser || targetUser.email.toLowerCase() !== trimmedEmail) {
      targetUser = await handleCheckUser(trimmedEmail);
      if (!targetUser) return;
    }

    // Step 2: Submit invite
    try {
      setIsSubmitting(true);
      setError(null);

      const res = await onInvite({
        name: recipientName.trim() || targetUser.fullName,
        email: trimmedEmail,
      });

      if (res && !res.success) {
        setError(res.error || 'Không thể chia sẻ xe. Vui lòng thử lại.');
        return;
      }

      setRecipientName('');
      setRecipientEmail('');
      setVerifiedUser(null);
      setError(null);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Có lỗi xảy ra khi gửi lời mời chia sẻ.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (isSubmitting || isChecking) return;
    setError(null);
    setVerifiedUser(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl p-6 flex flex-col gap-5 text-[var(--text-main)]">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] flex items-center justify-center">
              <span className="material-symbols-outlined text-[24px]">person_add</span>
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-main)]">
                Chia sẻ quyền sử dụng xe
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                Quy định chia sẻ gia đình / tài xế BR-VEH-03
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            disabled={isSubmitting || isChecking}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer disabled:opacity-50"
            aria-label="Đóng modal"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Vehicle Info */}
        <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[var(--primary)]">directions_car</span>
            <span className="text-xs font-semibold text-[var(--text-main)]">{vehicle.brand} {vehicle.model}</span>
          </div>
          <span className="text-xs font-bold tracking-widest text-[var(--primary)] bg-[var(--bg-surface-3)] px-2.5 py-1 rounded border border-[var(--border-main)]">
            {vehicle.licensePlate}
          </span>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {/* Step: Search & Verify user by Email */}
          <div>
            <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
              Email người nhận * (Kiểm tra trong CSDL hệ thống)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => {
                  setRecipientEmail(e.target.value);
                  setVerifiedUser(null);
                  if (error) setError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !verifiedUser) {
                    e.preventDefault();
                    handleCheckUser();
                  }
                }}
                placeholder="VD: nguoidung@email.com"
                className="flex-1 h-11 bg-[var(--bg-surface-2)] rounded-xl px-3.5 text-xs text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none"
                required
                disabled={isSubmitting || isChecking}
                autoFocus
              />
              <button
                type="button"
                onClick={() => handleCheckUser()}
                disabled={isChecking || isSubmitting || !recipientEmail.trim()}
                className="h-11 px-3.5 rounded-xl border border-[var(--border-accent)] bg-[var(--primary-soft)] text-[var(--primary)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] font-semibold text-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Kiểm tra người dùng trong CSDL hệ thống"
              >
                {isChecking ? (
                  <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                ) : (
                  <span className="material-symbols-outlined text-[16px]">person_search</span>
                )}
                <span>Kiểm tra</span>
              </button>
            </div>
            <span className="text-[11px] text-[var(--text-muted)] block mt-1">
              Chỉ có thể chia sẻ cho tài khoản có vai trò người dùng (User) đã đăng ký trong hệ thống.
            </span>
          </div>

          {/* Verified User Card */}
          {verifiedUser && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between animate-in fade-in">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-xs shrink-0">
                  {verifiedUser.fullName.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                    {verifiedUser.fullName}
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-medium">
                      ✓ Đã tìm thấy trong CSDL
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {verifiedUser.email} • Vai trò: {verifiedUser.role}
                  </div>
                </div>
              </div>
              <span className="material-symbols-outlined text-emerald-400 text-[20px]">check_circle</span>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
              Tên gợi nhớ / Biệt danh (Tùy chọn)
            </label>
            <input
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="VD: Em trai, Vợ, Bác tài xế..."
              className="w-full h-11 bg-[var(--bg-surface-2)] rounded-xl px-3.5 text-xs text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none"
              disabled={isSubmitting || isChecking}
            />
          </div>

          {/* Fixed Entry-Only Permission Notice */}
          <div className="p-3.5 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-soft)]/40 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] flex items-center justify-center shrink-0 mt-0.5">
              <span className="material-symbols-outlined text-[18px]">admin_panel_settings</span>
            </div>
            <div className="text-xs">
              <span className="font-bold text-[var(--text-main)] block mb-0.5">
                Quyền ra/vào bãi &amp; Mở barie tự động
              </span>
              <span className="text-[11px] text-[var(--text-muted)] leading-relaxed block">
                Hệ thống tự động mở barie khi nhận diện biển số xe này. Người được chia sẻ sẽ tự thanh toán phí đỗ xe phát sinh (không dùng ví của chủ xe).
              </span>
            </div>
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] shrink-0">error</span>
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-main)]">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting || isChecking}
              className="px-4 py-2 rounded-xl border border-[var(--border-main)] text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] disabled:opacity-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isChecking}
              className="px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-bold text-xs shadow-md hover:bg-[var(--primary-hover)] transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                  <span>Đang gửi lời mời...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[16px]">send</span>
                  <span>Gửi lời mời chia sẻ</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ShareVehicleModal;
