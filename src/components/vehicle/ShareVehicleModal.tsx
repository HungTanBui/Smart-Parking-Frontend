import React, { useState } from 'react';
import { Vehicle } from '@/domain/entities/vehicle.entity';

interface ShareVehicleModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle: Vehicle | null;
  onInvite: (data: { name: string; contact: string; permission: string }) => void;
}

export const ShareVehicleModal: React.FC<ShareVehicleModalProps> = ({
  isOpen,
  onClose,
  vehicle,
  onInvite,
}) => {
  const [recipientName, setRecipientName] = useState('');
  const [recipientContact, setRecipientContact] = useState('');
  const [permissionType, setPermissionType] = useState('full');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !vehicle) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientContact.trim()) {
      setError('Vui lòng nhập số điện thoại hoặc email người nhận.');
      return;
    }

    const permLabel = permissionType === 'full' 
      ? 'Cấp toàn quyền mở cổng & thanh toán' 
      : 'Chỉ quyền ra/vào bãi';

    onInvite({
      name: recipientName.trim() || 'Người dùng mới',
      contact: recipientContact.trim(),
      permission: permLabel,
    });

    setRecipientName('');
    setRecipientContact('');
    setError(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl p-6 flex flex-col gap-5 text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif]">
        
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
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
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
          <div>
            <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
              Họ tên người nhận (Tùy chọn)
            </label>
            <input
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="VD: Nguyễn Văn A (Em trai)"
              className="w-full h-11 bg-[var(--bg-surface-2)] rounded-xl px-3.5 text-xs text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
              Số điện thoại hoặc Email *
            </label>
            <input
              type="text"
              value={recipientContact}
              onChange={(e) => {
                setRecipientContact(e.target.value);
                setError(null);
              }}
              placeholder="VD: 0912345678 hoặc nguoidung@email.com"
              className="w-full h-11 bg-[var(--bg-surface-2)] rounded-xl px-3.5 text-xs text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
              Phân quyền cho người này *
            </label>
            <div className="flex flex-col gap-2">
              <label className={`p-3 rounded-xl border flex items-center gap-3 cursor-pointer transition-all ${
                permissionType === 'full'
                  ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--text-main)]'
                  : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]'
              }`}>
                <input
                  type="radio"
                  name="perm"
                  checked={permissionType === 'full'}
                  onChange={() => setPermissionType('full')}
                  className="accent-[var(--primary)]"
                />
                <div className="text-xs">
                  <span className="font-bold text-[var(--text-main)] block">Toàn quyền mở barie &amp; Sử dụng ví</span>
                  <span className="text-[11px] text-[var(--text-muted)]">Cho phép tự động trừ tiền vào ví của bạn khi người này đỗ xe</span>
                </div>
              </label>

              <label className={`p-3 rounded-xl border flex items-center gap-3 cursor-pointer transition-all ${
                permissionType === 'entry_only'
                  ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--text-main)]'
                  : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]'
              }`}>
                <input
                  type="radio"
                  name="perm"
                  checked={permissionType === 'entry_only'}
                  onChange={() => setPermissionType('entry_only')}
                  className="accent-[var(--primary)]"
                />
                <div className="text-xs">
                  <span className="font-bold text-[var(--text-main)] block">Chỉ quyền ra/vào bãi (Tự thanh toán)</span>
                  <span className="text-[11px] text-[var(--text-muted)]">Người lái xe phải tự thanh toán phí khi xe rời bãi</span>
                </div>
              </label>
            </div>
          </div>

          {error && (
            <p className="text-xs text-red-400 flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px]">error</span>
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-main)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[var(--border-main)] text-xs text-[var(--text-muted)] hover:text-[var(--text-main)]"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-bold text-xs shadow-md hover:bg-[var(--primary-hover)] transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">send</span>
              <span>Gửi lời mời chia sẻ</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ShareVehicleModal;
