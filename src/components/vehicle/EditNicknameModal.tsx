import React, { useState, useEffect } from 'react';
import { Vehicle, VehicleType, getVehicleTypeLabel, ENGINE_TYPE_OPTIONS } from '@/domain/entities/vehicle.entity';

interface EditNicknameModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle: Vehicle | null;
  onSave: (vehicleId: string, nickname: string, color: string, engineType: VehicleType) => Promise<void> | void;
}

export const EditNicknameModal: React.FC<EditNicknameModalProps> = ({
  isOpen,
  onClose,
  vehicle,
  onSave,
}) => {
  const [nickname, setNickname] = useState('');
  const [color, setColor] = useState('');
  const [engineType, setEngineType] = useState<VehicleType>('unspecify');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (vehicle) {
      setNickname(vehicle.nickname || '');
      setColor(vehicle.color || '');
      setEngineType(vehicle.type || 'unspecify');
      setErrorMsg(null);
      setIsSubmitting(false);
    }
  }, [vehicle, isOpen]);

  if (!isOpen || !vehicle) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await onSave(
        vehicle.id,
        nickname.trim() || `${vehicle.brand} ${vehicle.model}`,
        color.trim(),
        engineType
      );
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Không thể lưu thay đổi thông tin xe.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl p-6 flex flex-col gap-5 text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif]">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">edit_note</span>
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-main)]">Chỉnh sửa thông tin xe</h3>
              <p className="text-[11px] text-[var(--text-muted)]">Cập nhật tên gợi nhớ, loại động cơ và màu sắc</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Vehicle Summary Badge */}
        <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[20px] text-[var(--primary)]">directions_car</span>
            <div>
              <span className="text-xs font-bold text-[var(--text-main)] block">
                {vehicle.brand} {vehicle.model}
              </span>
              <span className="text-[10px] text-[var(--text-muted)]">
                Hiện tại: {getVehicleTypeLabel(vehicle.type)}
              </span>
            </div>
          </div>
          <span className="font-bold tracking-widest text-xs uppercase px-2.5 py-1 rounded bg-[var(--bg-surface-3)] text-[var(--primary)] border border-[var(--border-main)] font-mono">
            {vehicle.licensePlate}
          </span>
        </div>

        {/* Error alert if any */}
        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
              Tên gợi nhớ cho xe
            </label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="VD: Xe gia đình, Xe đi làm, Xe công tác..."
              className="w-full h-10 bg-[var(--bg-surface-2)] rounded-xl px-3.5 text-xs text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none transition-all placeholder:text-[var(--text-muted)]/50"
              required
            />
          </div>

          {/* Loại động cơ / Năng lượng */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[var(--primary)]">bolt</span>
                <span>Loại động cơ / Năng lượng</span>
              </label>
              <span className="text-[10px] text-[var(--text-muted)]">
                Đang chọn: <strong>{getVehicleTypeLabel(engineType)}</strong>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ENGINE_TYPE_OPTIONS.map((opt) => {
                const isSelected = engineType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setEngineType(opt.value)}
                    className={`p-2.5 rounded-xl border text-left flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${isSelected
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] shadow-xs'
                      : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                      }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">{opt.icon}</span>
                    <span className="text-[11px] font-bold text-center leading-tight">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
              Màu sắc xe
            </label>
            <input
              type="text"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="VD: Đen Obsidian, Trắng Ngọc Trai, Đỏ Ruby, Xám Xi Măng..."
              className="w-full h-10 bg-[var(--bg-surface-2)] rounded-xl px-3.5 text-xs text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none transition-all placeholder:text-[var(--text-muted)]/50"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--border-main)]">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[var(--border-main)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4.5 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-bold text-xs shadow-md hover:bg-[var(--primary-hover)] transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[16px]">check</span>
                  <span>Lưu thay đổi</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditNicknameModal;
