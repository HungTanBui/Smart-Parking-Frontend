import React from 'react';
import { X, Check } from 'lucide-react';
import PBotSticker from '@/components/common/PBotSticker';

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
  onChangeSpot?: () => void;
}

export const SelectedSpotCard: React.FC<SelectedSpotCardProps> = ({
  spot,
  onClose,
  onConfirm,
  onChangeSpot: _onChangeSpot,
}) => {
  if (!spot) return null;

  const isAvailable = !spot.status || spot.status === 'available';
  const isOccupied = spot.status === 'occupied';
  const isReserved = spot.status === 'reserved';

  return (
    <div className="absolute bottom-12 right-4 md:right-6 w-84 md:w-92 p-4.5 rounded-2xl bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-main)] shadow-2xl z-20 select-none animate-in fade-in slide-in-from-bottom-3 duration-200">
      {/* P-Bot Sticker dán mép trên thẻ */}
      <div className="absolute -top-9 right-10 z-30">
        <PBotSticker
          pose={isAvailable ? 'holding_sign' : 'confused'}
          size={isAvailable ? 68 : 52}
          tilt={6}
        />
      </div>

      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xl font-black text-[var(--text-main)] tracking-tight">
            {spot.id}
          </span>

          {/* Status Badge */}
          {isAvailable && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)]">
              ● Còn trống
            </span>
          )}
          {isOccupied && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-500/10 text-red-400 border border-red-500/20">
              ● Đang đỗ
            </span>
          )}
          {isReserved && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/10 text-amber-400 border border-amber-500/20">
              ● Đã đặt trước
            </span>
          )}

          {spot.isNearElevator && (
            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--bg-surface-2)] text-[var(--text-muted)] border border-[var(--border-main)]">
              Gần Thang Máy
            </span>
          )}
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors shrink-0"
          title="Đóng thẻ (Bỏ chọn ô)"
        >
          <X size={16} />
        </button>
      </div>

      {/* Subtitle */}
      <div className="text-xs text-[var(--text-muted)] mb-3">
        {spot.floorName || 'Tầng F1'} • {spot.zone || 'Khu A'} • {spot.distanceToLift || 'Cách thang máy 12m'}
      </div>

      {/* Price box */}
      <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between text-xs mb-3.5">
        <span className="text-[var(--text-muted)]">Phí tiêu chuẩn 90p:</span>
        <span className="text-base font-extrabold text-[var(--primary)]">
          {spot.pricePer90Min || '30.000 đ'}
        </span>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2">
        {isAvailable ? (
          <button
            onClick={() => onConfirm(spot)}
            className="flex-1 py-2.5 px-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-[var(--primary-glow)] cursor-pointer"
          >
            <Check size={16} />
            Đặt chỗ này
          </button>
        ) : (
          <button
            disabled
            className="flex-1 py-2.5 px-3 rounded-xl bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-medium text-xs flex items-center justify-center gap-1.5 border border-[var(--border-main)] cursor-not-allowed opacity-75"
          >
            {isOccupied ? 'Chỗ đang có xe' : 'Chỗ đã được đặt'}
          </button>
        )}
        <button
          onClick={onClose}
          className="py-2.5 px-3.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-main)] font-semibold text-xs transition-colors cursor-pointer"
          title="Hủy chọn ô này"
        >
          Hủy chọn
        </button>
      </div>
    </div>
  );
};

export default SelectedSpotCard;
