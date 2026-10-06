import React from 'react';
import { X, Check } from 'lucide-react';

export interface SpotInfo {
  id: string;
  floorName?: string;
  zone?: string;
  distanceToLift?: string;
  pricePer90Min?: string;
  isNearElevator?: boolean;
  status?: string;
}

interface SelectedSpotCardProps {
  spot: SpotInfo | null;
  onClose: () => void;
  onConfirm: (spot: SpotInfo) => void;
  onChangeSpot: () => void;
}

export const SelectedSpotCard: React.FC<SelectedSpotCardProps> = ({
  spot,
  onClose,
  onConfirm,
  onChangeSpot,
}) => {
  if (!spot) return null;

  return (
    <div className="absolute bottom-14 right-4 md:right-6 w-80 md:w-88 p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl z-20 select-none animate-in fade-in slide-in-from-bottom-3 duration-200">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-2">
          <span className="text-xl font-extrabold text-[var(--text-main)] tracking-tight">
            {spot.id}
          </span>
          {spot.isNearElevator !== false && (
            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)]">
              Gần Thang Máy
            </span>
          )}
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors"
          title="Đóng thẻ"
        >
          <X size={16} />
        </button>
      </div>

      {/* Subtitle */}
      <div className="text-xs text-[var(--text-muted)] mb-3">
        {spot.floorName || 'Tầng hầm B1'} • {spot.zone || 'Khu A'} • {spot.distanceToLift || 'Cách sảnh 15m'}
      </div>

      {/* Price box */}
      <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between text-xs mb-3">
        <span className="text-[var(--text-muted)]">Phí tiêu chuẩn 90p:</span>
        <span className="text-base font-extrabold text-[var(--text-main)]">
          {spot.pricePer90Min || '30.000 đ'}
        </span>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => onConfirm(spot)}
          className="flex-1 py-2.5 px-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-black dark:text-[#0b140e] font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-[var(--primary-glow)]"
        >
          <Check size={16} />
          Chọn chỗ này
        </button>
        <button
          onClick={onChangeSpot}
          className="py-2.5 px-3 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-main)] font-semibold text-xs transition-colors"
        >
          Đổi chỗ
        </button>
      </div>
    </div>
  );
};

export default SelectedSpotCard;
