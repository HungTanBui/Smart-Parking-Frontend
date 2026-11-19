import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, ArrowRight } from 'lucide-react';
import { useUserStore, extractRoleFromJwt } from '@/stores/useUserStore';
import { usePendingBookingStore, getRemainingHoldSeconds } from '@/stores/usePendingBookingStore';

export interface PendingBookingBannerProps {
  /** 'card' fits inside regular page containers; 'strip' sits edge-to-edge under header in map views. */
  variant?: 'card' | 'strip';
  className?: string;
}

const formatMmSs = (totalSeconds: number): string => {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export const PendingBookingBanner: React.FC<PendingBookingBannerProps> = ({
  variant = 'card',
  className = '',
}) => {
  const navigate = useNavigate();
  const { isLoggedIn, role: storeRole, accessToken } = useUserStore();
  const effectiveRole = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : 'guest';
  const canBook = isLoggedIn && (effectiveRole === 'user' || effectiveRole === 'admin');

  const { pendingBooking, fetchPendingBooking, clearPendingBooking } = usePendingBookingStore();
  const [secondsLeft, setSecondsLeft] = useState(() => getRemainingHoldSeconds(pendingBooking));

  useEffect(() => {
    if (canBook) {
      void fetchPendingBooking();
    }
  }, [canBook, fetchPendingBooking]);

  useEffect(() => {
    if (!pendingBooking) {
      setSecondsLeft(0);
      return;
    }
    const update = () => {
      const next = getRemainingHoldSeconds(pendingBooking);
      setSecondsLeft(next);
      if (next <= 0) {
        clearPendingBooking();
      }
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [pendingBooking, clearPendingBooking]);

  if (!canBook || !pendingBooking || secondsLeft <= 0) {
    return null;
  }

  const slotLabel = pendingBooking.slotCode ? `Ô ${pendingBooking.slotCode}` : 'Ô tự phân bổ';

  return (
    <div
      data-testid="pending-booking-banner"
      className={
        variant === 'strip'
          ? `w-full bg-amber-500/12 border-b border-amber-500/25 px-4 md:px-10 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-sans shrink-0 ${className}`
          : `w-full rounded-2xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm font-sans shadow-xs ${className}`
      }
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
          <Clock className="size-4" />
        </div>
        <div className="min-w-0">
          <span className="font-semibold text-[var(--text-main)]">
            Bạn có đơn đang giữ chỗ ({pendingBooking.bookingCode})
          </span>
          <span className="text-[var(--text-muted)] ml-1.5">
            {pendingBooking.lotName ? `${pendingBooking.lotName} · ` : ''}
            {slotLabel} · {pendingBooking.licensePlate} · còn{' '}
            <strong className="font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
              {formatMmSs(secondsLeft)}
            </strong>
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => navigate('/bookings')}
          className="px-2.5 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-medium text-[var(--text-main)] transition-colors cursor-pointer"
        >
          Xem đơn
        </button>
        <button
          type="button"
          onClick={() => navigate(`/booking?resume=${encodeURIComponent(pendingBooking.id)}`)}
          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
        >
          <span>Tiếp tục thanh toán</span>
          <ArrowRight className="size-3.5" />
        </button>
      </div>
    </div>
  );
};

export default PendingBookingBanner;
