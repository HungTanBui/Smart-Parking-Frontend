import React, { useState, useEffect } from 'react';
import { Vehicle } from '@/domain/entities/vehicle.entity';

interface EditNicknameModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle: Vehicle | null;
  onSave: (vehicleId: string, nickname: string, color: string) => void;
}

export const EditNicknameModal: React.FC<EditNicknameModalProps> = ({
  isOpen,
  onClose,
  vehicle,
  onSave,
}) => {
  const [nickname, setNickname] = useState('');
  const [color, setColor] = useState('');

  useEffect(() => {
    if (vehicle) {
      setNickname(vehicle.nickname || '');
      setColor(vehicle.color || '');
    }
  }, [vehicle]);

  if (!isOpen || !vehicle) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(vehicle.id, nickname.trim() || `${vehicle.brand} ${vehicle.model}`, color.trim());
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-sm rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl p-6 flex flex-col gap-5 text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif]">
        
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[var(--primary)] text-[22px]">edit</span>
            <h3 className="text-base font-bold text-[var(--text-main)]">Đổi tên gợi nhớ</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)]"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="text-xs font-bold text-[var(--text-main)] block mb-1">
              Tên gợi nhớ cho xe
            </label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="VD: Xe gia đình, Xe đi làm"
              className="w-full h-10 bg-[var(--bg-surface-2)] rounded-xl px-3 text-xs text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="text-xs font-bold text-[var(--text-main)] block mb-1">
              Màu sắc xe
            </label>
            <input
              type="text"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="VD: Đen Obsidian, Đỏ Ruby"
              className="w-full h-10 bg-[var(--bg-surface-2)] rounded-xl px-3 text-xs text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-main)]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-xl border border-[var(--border-main)] text-xs text-[var(--text-muted)] hover:text-[var(--text-main)]"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-bold text-xs shadow-md hover:bg-[var(--primary-hover)] transition-all cursor-pointer"
            >
              Lưu thay đổi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditNicknameModal;
