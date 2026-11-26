import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { AccessibleDialog } from '@/components/common/AccessibleDialog';

/** The existing booking that blocks a new one (BE 409 PLATE_TIME_CONFLICT / ACTIVE_RESERVATION_EXISTS `data`). */
export interface ConflictingReservation {
  reservationId: string;
  reservationCode: string;
  parkingLotName?: string | null;
  slotCode: string;
  plateNumber: string;
  status: string;
  startTime: string;
  endTime: string;
  canCancel: boolean;
  refundPercent: number;
  cancelNote: string;
}

export const isConflictingReservation = (value: unknown): value is ConflictingReservation =>
  typeof value === 'object' && value !== null
  && typeof (value as ConflictingReservation).reservationId === 'string'
  && typeof (value as ConflictingReservation).canCancel === 'boolean';

const time = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

interface Props {
  conflict: ConflictingReservation;
  busy?: boolean;
  error?: string | null;
  onCancelAndRebook: () => void;
  onViewHistory: () => void;
  onClose: () => void;
}

/**
 * One car may hold one place per time window (Owner 17/11): instead of a bare error, show the booking in the way
 * and let the driver cancel it before the new booking is created.
 */
export const ReservationConflictDialog: React.FC<Props> = ({ conflict, busy, error, onCancelAndRebook, onViewHistory, onClose }) => {
  const paid = conflict.status !== 'Pending';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60" role="presentation">
      <AccessibleDialog
        label="Xe đã có lượt đặt trùng giờ"
        onClose={() => {
          if (!busy) onClose();
        }}
        aria-describedby="conflict-desc"
        className="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] text-[var(--text-main)] p-5 flex flex-col gap-4"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle aria-hidden="true" className="shrink-0 text-[var(--status-res-text)]" />
          <div id="conflict-desc" className="flex flex-col gap-1 text-sm">
            <p className="font-bold text-base">Xe {conflict.plateNumber} đã có lượt đặt trùng giờ</p>
            <p>
              Vé <strong>{conflict.reservationCode}</strong>
              {conflict.parkingLotName ? ` tại ${conflict.parkingLotName}` : ''}, ô {conflict.slotCode},{' '}
              {time(conflict.startTime)} – {time(conflict.endTime)} ({paid ? 'đã thanh toán' : 'chưa thanh toán'}).
            </p>
            <p>Một xe chỉ giữ được một chỗ trong cùng khung giờ. Muốn đặt chỗ mới, bạn cần huỷ vé cũ trước.</p>
            <p className="font-semibold">{conflict.cancelNote}</p>
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm text-[var(--status-occ)]">{error}</p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onViewHistory}
            disabled={busy}
            className="px-3 py-2 rounded-lg border border-[var(--border-main)] text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[var(--primary)] disabled:opacity-50"
          >
            Xem vé cũ
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="px-3 py-2 rounded-lg border border-[var(--border-main)] text-sm font-semibold focus-visible:outline-2 focus-visible:outline-[var(--primary)] disabled:opacity-50"
          >
            Giữ vé cũ
          </button>
          {conflict.canCancel && (
            <button
              type="button"
              onClick={onCancelAndRebook}
              disabled={busy}
              className="px-3 py-2 rounded-lg bg-[var(--primary)] text-white text-sm font-bold focus-visible:outline-2 focus-visible:outline-[var(--primary)] disabled:opacity-50"
            >
              {busy ? 'Đang huỷ…' : 'Huỷ vé cũ và đặt vé này'}
            </button>
          )}
        </div>
      </AccessibleDialog>
    </div>
  );
};
