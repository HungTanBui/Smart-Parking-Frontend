import React, { useState } from 'react';
import { MapPin, Trash2 } from 'lucide-react';
import { Notice, SecondaryButton } from '@/components/admin/AdminUi';
import ManagerDialog from '@/components/manager/ManagerDialog';
import { errorText } from '@/components/manager/staffFormat';
import { PhaseBadge, SoftBadge, WarnBadge } from '@/components/manager/shifts/ShiftBadges';
import { formatDate, formatTime } from '@/components/manager/shifts/shiftFormat';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';
import { ApiError } from '@/services/api/apiClient';

interface AssignmentDetailDialogProps {
  assignment: ShiftAssignment;
  staffName: string;
  onRemove: (assignmentId: string) => Promise<void>;
  onRemoved: (message: string) => void;
  onClose: () => void;
}

/** Thông tin một phân công trên lịch, kèm thao tác bỏ phân công (không cho khi đã vào ca). */
export const AssignmentDetailDialog: React.FC<AssignmentDetailDialogProps> = ({
  assignment,
  staffName,
  onRemove,
  onRemoved,
  onClose,
}) => {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await onRemove(assignment.id);
      onRemoved(`Đã bỏ phân công ${assignment.shiftName} của ${staffName} ngày ${formatDate(assignment.workDate)}.`);
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === 'SHIFT_ASSIGNMENT_STARTED'
          ? err.message
          : errorText(err, 'Không bỏ được phân công. Vui lòng thử lại.')
      );
      setBusy(false);
    }
  };

  const clockedIn = Boolean(assignment.attendance?.clockInAt);

  return (
    <ManagerDialog
      title="Chi tiết phân công"
      onClose={onClose}
      busy={busy}
      footer={
        confirming ? (
          <>
            <SecondaryButton onClick={() => setConfirming(false)} disabled={busy}>
              Giữ lại
            </SecondaryButton>
            <SecondaryButton
              onClick={remove}
              disabled={busy}
              className="!border-[var(--status-occ)]/40 !text-[var(--status-occ)] hover:!bg-[var(--status-occ)]/10"
            >
              {busy ? 'Đang bỏ...' : 'Bỏ phân công'}
            </SecondaryButton>
          </>
        ) : (
          <>
            <SecondaryButton onClick={onClose} disabled={busy}>
              Đóng
            </SecondaryButton>
            <SecondaryButton
              onClick={() => setConfirming(true)}
              disabled={busy || clockedIn}
              title={clockedIn ? 'Nhân viên đã vào ca, không bỏ được phân công.' : undefined}
            >
              <Trash2 size={15} aria-hidden="true" />
              Bỏ phân công
            </SecondaryButton>
          </>
        )
      }
    >
      {error && <Notice type="error" text={error} />}

      <div className="flex flex-col gap-1">
        <div className="text-lg font-bold">{assignment.shiftName}</div>
        <div className="text-xs text-[var(--text-muted)]">
          {staffName} · {formatDate(assignment.workDate)}
        </div>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
        <dt className="text-[var(--text-muted)]">Thời gian</dt>
        <dd className="font-medium tabular-nums">
          {formatTime(assignment.startsAt)}–{formatTime(assignment.endsAt)}
          {assignment.breakStartsAt && assignment.breakEndsAt ? (
            <span className="text-[var(--text-muted)]">
              {' '}· nghỉ {formatTime(assignment.breakStartsAt)}–{formatTime(assignment.breakEndsAt)}
            </span>
          ) : assignment.breakMinutes > 0 ? (
            <span className="text-[var(--text-muted)]"> · nghỉ {assignment.breakMinutes} phút</span>
          ) : null}
        </dd>
        <dt className="text-[var(--text-muted)]">Vị trí</dt>
        <dd className="font-medium inline-flex items-center gap-1.5">
          <MapPin size={13} className="text-[var(--text-muted)]" aria-hidden="true" />
          {assignment.position}
        </dd>
        <dt className="text-[var(--text-muted)]">Trạng thái</dt>
        <dd className="flex flex-wrap items-center gap-1.5">
          <PhaseBadge phase={assignment.phase} />
          {assignment.isLate && <WarnBadge text={`Trễ ${assignment.lateMinutes} phút`} />}
          {assignment.isEarlyLeave && <WarnBadge text={`Về sớm ${assignment.earlyLeaveMinutes} phút`} />}
          {assignment.attendance?.clockInOutsideGeofence && <SoftBadge text="Vào ca ngoài vùng" />}
        </dd>
        {assignment.attendance && (
          <>
            <dt className="text-[var(--text-muted)]">Chấm công</dt>
            <dd className="font-medium tabular-nums">
              Vào {formatTime(assignment.attendance.clockInAt)} · Ra {formatTime(assignment.attendance.clockOutAt)}
            </dd>
          </>
        )}
        <dt className="text-[var(--text-muted)]">Ghi chú</dt>
        <dd>{assignment.note || '—'}</dd>
      </dl>

      {confirming && (
        <p className="text-xs text-[var(--status-occ)] leading-relaxed">
          Bỏ phân công này? Nhân viên sẽ không thấy ca này nữa; thao tác không hoàn tác được.
        </p>
      )}
      {clockedIn && !confirming && (
        <p className="text-[11px] text-[var(--text-muted)]">Nhân viên đã vào ca nên không thể bỏ phân công.</p>
      )}
    </ManagerDialog>
  );
};

export default AssignmentDetailDialog;
