import React from 'react';
import { CalendarClock, LogIn, LogOut, MapPin, MapPinOff } from 'lucide-react';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';
import { formatMinutes, formatTime, formatWorkDate } from './shiftFormat';
import { PhaseBadge, PositionBadge, ReviewBadge } from './ShiftStatusBadges';
import { isGeofenceEnabled } from './geolocation';

export type ClockAction = 'clockIn' | 'clockOut';

export interface CurrentShiftCardProps {
  shift: ShiftAssignment | null;
  /** Ca kế tiếp khi hiện không có ca mở chấm công (để người dùng biết khi nào vào ca). */
  nextShift?: ShiftAssignment | null;
  busy?: boolean;
  /** Lý do không chấm công được (ngoài khung giờ, đã chấm…). */
  notice?: string | null;
  onClock: (action: ClockAction) => void;
}

const WorkedLabel: React.FC<{ shift: ShiftAssignment }> = ({ shift }) => {
  const attendance = shift.attendance;
  if (attendance?.clockInAt && attendance.clockOutAt) {
    return <span>{formatMinutes(attendance.workedMinutes)} đã làm</span>;
  }
  if (shift.breakStartsAt && shift.breakEndsAt) {
    return (
      <span>
        Nghỉ {formatTime(shift.breakStartsAt)}–{formatTime(shift.breakEndsAt)}
      </span>
    );
  }
  return <span>Ca {formatMinutes(shift.breakMinutes)} nghỉ</span>;
};

/**
 * Thẻ "Ca hiện tại": ca đang mở chấm công hoặc đang làm, kèm nút Vào ca / Kết thúc ca.
 * Không có ca thì chỉ hiện ca kế tiếp.
 */
export const CurrentShiftCard: React.FC<CurrentShiftCardProps> = ({
  shift,
  nextShift,
  busy,
  notice,
  onClock,
}) => {
  if (!shift) {
    return (
      <section
        aria-labelledby="current-shift-title"
        className="flex flex-col gap-3 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-4 shadow-xs sm:p-5"
      >
        <div className="flex items-center gap-2">
          <CalendarClock className="size-4 text-[var(--text-muted)]" aria-hidden="true" />
          <h2 id="current-shift-title" className="text-sm font-semibold text-[var(--text-main)]">
            Ca hiện tại
          </h2>
        </div>
        <p className="text-sm text-[var(--text-muted)]">Hiện không có ca nào đang mở chấm công.</p>
        {nextShift && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--bg-surface-2)] px-3 py-2 text-sm text-[var(--text-main)]">
            <span className="font-semibold">Ca kế tiếp:</span>
            <span>{nextShift.shiftName}</span>
            <span className="text-[var(--text-muted)]">
              {formatWorkDate(nextShift.workDate)} · {formatTime(nextShift.startsAt)}–
              {formatTime(nextShift.endsAt)}
            </span>
            <PositionBadge position={nextShift.position} />
          </div>
        )}
        {notice && (
          <p role="status" className="text-sm text-[var(--status-res)]">
            {notice}
          </p>
        )}
      </section>
    );
  }

  const attendance = shift.attendance;
  const working = shift.phase === 'Working' || shift.phase === 'MissingClockOut';
  const action: ClockAction = working ? 'clockOut' : 'clockIn';
  const canClock = shift.phase === 'Open' || working;

  return (
    <section
      aria-labelledby="current-shift-title"
      className="flex flex-col gap-3 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-4 shadow-xs sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock className="size-4 text-[var(--primary)]" aria-hidden="true" />
          <h2 id="current-shift-title" className="text-sm font-semibold text-[var(--text-main)]">
            Ca hiện tại
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <PhaseBadge phase={shift.phase} />
          {attendance && <ReviewBadge status={attendance.reviewStatus} />}
        </div>
      </div>

      {/* Thông tin ca | giờ vào/ra | nút chấm công trên một hàng để trang không phải cuộn. */}
      <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-[1.4fr_1fr_auto]">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-lg font-bold leading-tight text-[var(--text-main)]">{shift.shiftName}</p>
          <p className="text-sm text-[var(--text-muted)]">
            {formatWorkDate(shift.workDate)} · {formatTime(shift.startsAt)}–{formatTime(shift.endsAt)}
            {shift.lotName ? ` · ${shift.lotName}` : ''}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <PositionBadge position={shift.position} />
            <WorkedLabel shift={shift} />
          </div>
          {shift.isLate && (
            <p className="text-xs text-[var(--status-res)]">Vào ca muộn {shift.lateMinutes} phút.</p>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg-surface-2)] px-3 py-2 text-xs">
          <div>
            <dt className="text-[var(--text-muted)]">Giờ vào</dt>
            <dd className="font-semibold text-[var(--text-main)]">{formatTime(attendance?.clockInAt)}</dd>
          </div>
          <div>
            <dt className="text-[var(--text-muted)]">Giờ ra</dt>
            <dd className="font-semibold text-[var(--text-main)]">{formatTime(attendance?.clockOutAt)}</dd>
          </div>
          {(attendance?.clockInOutsideGeofence || attendance?.clockOutOutsideGeofence) && (
            <div className="col-span-2 flex flex-wrap items-center gap-3">
              {attendance?.clockInOutsideGeofence && (
                <span className="inline-flex items-center gap-1 text-[var(--status-res)]">
                  <MapPinOff className="size-3.5" aria-hidden="true" />
                  Vào ca ngoài phạm vi
                </span>
              )}
              {attendance?.clockOutOutsideGeofence && (
                <span className="inline-flex items-center gap-1 text-[var(--status-res)]">
                  <MapPinOff className="size-3.5" aria-hidden="true" />
                  Ra ca ngoài phạm vi
                </span>
              )}
            </div>
          )}
        </dl>

        <button
          type="button"
          onClick={() => onClock(action)}
          disabled={busy || !canClock}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-6 py-3 text-sm font-bold text-[var(--on-primary)] transition-colors hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {working ? (
            <>
              <LogOut className="size-4" aria-hidden="true" />
              Kết thúc ca
            </>
          ) : (
            <>
              <LogIn className="size-4" aria-hidden="true" />
              Vào ca
            </>
          )}
        </button>
      </div>

      {notice && (
        <p role="status" className="rounded-xl bg-[var(--bg-surface-2)] px-3 py-2 text-sm text-[var(--text-main)]">
          {notice}
        </p>
      )}

      <p className="inline-flex items-center justify-center gap-1 text-center text-xs text-[var(--text-muted)]">
        <MapPin className="size-3.5" aria-hidden="true" />
        {isGeofenceEnabled()
          ? 'Cần quyền vị trí và camera khuôn mặt để chấm công.'
          : 'Cần quyền camera để quét khuôn mặt khi chấm công.'}
      </p>
    </section>
  );
};

export default CurrentShiftCard;
