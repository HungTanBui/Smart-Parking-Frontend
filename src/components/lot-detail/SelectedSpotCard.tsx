import React from 'react';
import { X, Check, Shuffle, LogIn, AlertCircle } from 'lucide-react';
import { formatZoneLocation } from './MapLegend';
import { useUserStore } from '@/stores/useUserStore';

import { PENALTY_SLOT_BOOKING_TOOLTIP } from './penaltyMapUtils';

export interface SpotInfo {
  id: string;
  backendSlotId?: string;
  floorName?: string;
  zone?: string;
  slotType?: 'standard' | 'ev';
  distanceToLift?: string;
  pricePer90Min?: string;
  isNearElevator?: boolean;
  isPenaltySlot?: boolean;
  isPenaltyZone?: boolean;
  status?: string;
  vehicle?: any;
}

interface SelectedSpotCardProps {
  spot: SpotInfo | null;
  isGuest?: boolean;
  onClose: () => void;
  onConfirm: (spot: SpotInfo) => void;
  onBookRandom?: () => void;
  onLogin?: () => void;
  onChangeSpot?: () => void;
}

export const SelectedSpotCard: React.FC<SelectedSpotCardProps> = ({
  spot,
  isGuest: isGuestProp,
  onClose,
  onConfirm,
  onBookRandom,
  onLogin,
  onChangeSpot: _onChangeSpot,
}) => {
  const storeIsLoggedIn = useUserStore((s) => s.isLoggedIn);
  const storeRole = useUserStore((s) => s.role);

  if (!spot) return null;

  const isGuest = isGuestProp !== undefined ? isGuestProp : (storeIsLoggedIn ? storeRole === 'guest' : false);

  const isAvailable = !spot.status || spot.status === 'available';
  const isOccupied = spot.status === 'occupied';
  const isReserved = spot.status === 'reserved';
  const isPenalty = Boolean(spot.isPenaltySlot || spot.isPenaltyZone);

  return (
    <div className="absolute bottom-12 right-4 md:right-6 w-84 md:w-92 p-4.5 rounded-2xl bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-main)] shadow-2xl z-20 select-none animate-in fade-in slide-in-from-bottom-3 duration-200">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xl font-black text-[var(--text-main)] tracking-tight">
            {spot.id}
          </span>

          {/* Status Badge */}
          {isPenalty && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--bg-surface-2)] text-[var(--status-penalty-text)] border border-[var(--status-penalty)]">
              ● Khu phạt
            </span>
          )}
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
          className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors shrink-0 cursor-pointer"
          title="Đóng thẻ (Bỏ chọn ô)"
        >
          <X size={16} />
        </button>
      </div>

      {/* Subtitle */}
      <div className="text-xs text-[var(--text-muted)] mb-3">
        {formatZoneLocation(spot.floorName, spot.zone)} • {spot.distanceToLift || 'Cách thang máy 12m'}
      </div>

      {/* Price box */}
      <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between text-xs mb-3.5">
        <span className="text-[var(--text-muted)]">Phí tiêu chuẩn 90p:</span>
        <span className="text-base font-extrabold text-[var(--primary)]">
          {spot.pricePer90Min || '30.000 đ'}
        </span>
      </div>

      {/* Guest Restriction Notice */}
      {isGuest && isAvailable && (
        <div className="text-[11px] text-amber-500 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1.5 rounded-lg font-medium mb-3 flex items-start gap-1.5">
          <AlertCircle size={14} className="shrink-0 mt-0.5" />
          <span>Khách vãng lai có thể xem thông tin ô nhưng không thể đặt đích danh ô này.</span>
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-2">
        {isPenalty ? (
          <button
            type="button"
            disabled
            aria-disabled="true"
            title={PENALTY_SLOT_BOOKING_TOOLTIP}
            className="flex-1 py-2.5 px-3 rounded-xl bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-medium text-xs flex items-center justify-center gap-1.5 border border-[var(--border-main)] cursor-not-allowed opacity-75"
          >
            Ô khu phạt — Không đặt được
          </button>
        ) : isAvailable ? (
          isGuest ? (
            <>
              <button
                type="button"
                onClick={() => (onBookRandom ? onBookRandom() : onConfirm(spot))}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-[var(--primary-glow)] cursor-pointer"
                title="Đặt chỗ với ô ngẫu nhiên do hệ thống phân bổ"
              >
                <Shuffle size={14} />
                Đặt ô ngẫu nhiên
              </button>
              {onLogin && (
                <button
                  type="button"
                  onClick={onLogin}
                  className="py-2.5 px-3 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-main)] font-semibold text-xs flex items-center gap-1 transition-colors cursor-pointer"
                  title="Đăng nhập tài khoản để tự chọn vị trí ô này"
                >
                  <LogIn size={14} />
                  Đăng nhập
                </button>
              )}
            </>
          ) : (
            <button
              onClick={() => onConfirm(spot)}
              className="flex-1 py-2.5 px-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-[var(--primary-glow)] cursor-pointer"
            >
              <Check size={16} />
              Đặt chỗ này
            </button>
          )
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
