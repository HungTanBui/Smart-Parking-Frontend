import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Maximize2,
  Minimize2,
  Pencil,
  Phone,
  RefreshCw,
  ScanFace,
  UserMinus,
  UserX,
} from 'lucide-react';
import { Notice, SecondaryButton, Spinner } from '@/components/admin/AdminUi';
import ManagerDialog from '@/components/manager/ManagerDialog';
import { errorText, formatOnDutySince, staffInitials } from '@/components/manager/staffFormat';
import type { LotStaffMember } from '@/domain/entities/lot-staff.entity';
import type { AttendancePhase, FaceEnrollmentStatus, ManagerStaffProfile } from '@/domain/entities/shift.entity';
import { ShiftService } from '@/services/api/shift.service';

export interface StaffDetailRow extends LotStaffMember {
  lotId: string;
  lotName: string;
  workingNow?: boolean;
}

interface StaffDetailDialogProps {
  row: StaffDetailRow;
  onClose: () => void;
  onEditNote: () => void;
  onUnassign: () => void;
}

const vnTimeFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const vnDateFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const formatTimeHm = (iso: string): string => vnTimeFormat.format(new Date(iso));

const formatWorkDate = (ymd: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return vnDateFormat.format(new Date(ymd));
};

const formatWorkedHours = (minutes: number): string => {
  if (minutes <= 0) return '0g';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}g` : `${hours}g ${rest}p`;
};

const FACE_STATUS_META: Record<FaceEnrollmentStatus, { label: string; className: string }> = {
  Approved: {
    label: 'Đã duyệt',
    className: 'bg-[var(--status-success-bg)] text-[var(--status-avail-text)] border-[var(--status-success-border)]',
  },
  PendingApproval: {
    label: 'Chờ duyệt',
    className: 'bg-[var(--status-warning-bg)] text-[var(--status-res-text)] border-[var(--status-warning-border)]',
  },
  Rejected: {
    label: 'Bị từ chối',
    className: 'bg-[var(--status-error-bg)] text-[var(--danger-text)] border-[var(--status-error-border)]',
  },
  Revoked: {
    label: 'Đã thu hồi',
    className: 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]',
  },
};

const PHASE_META: Record<AttendancePhase, { label: string; className: string }> = {
  Working: {
    label: 'Đang làm',
    className: 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--border-accent)]',
  },
  Finished: {
    label: 'Hoàn thành',
    className: 'bg-[var(--status-success-bg)] text-[var(--status-avail-text)] border-[var(--status-success-border)]',
  },
  Open: {
    label: 'Đang mở',
    className: 'bg-[var(--status-info-bg)] text-[var(--status-info)] border-[var(--status-info-border)]',
  },
  Upcoming: {
    label: 'Sắp tới',
    className: 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]',
  },
  Absent: {
    label: 'Vắng mặt',
    className: 'bg-[var(--status-error-bg)] text-[var(--danger-text)] border-[var(--status-error-border)]',
  },
  MissingClockOut: {
    label: 'Thiếu giờ ra',
    className: 'bg-[var(--status-warning-bg)] text-[var(--status-res-text)] border-[var(--status-warning-border)]',
  },
};

const InlineCopyPhone: React.FC<{ phone: string; name: string }> = ({ phone, name }) => {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard refused: number remains selectable on screen
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
      aria-label={`Sao chép số điện thoại của ${name}`}
    >
      <Copy size={12} aria-hidden="true" />
      <span aria-live="polite">{copied ? 'Đã chép' : 'Chép'}</span>
    </button>
  );
};

/**
 * Rich manager modal showing a staff member's full profile: basic identity info, account creation date,
 * registered face enrollment status & photo(s), and shift/attendance statistics.
 */
export const StaffDetailDialog: React.FC<StaffDetailDialogProps> = ({
  row,
  onClose,
  onEditNote,
  onUnassign,
}) => {
  const [profile, setProfile] = useState<ManagerStaffProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [zoomedPhotoIndex, setZoomedPhotoIndex] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    ShiftService.getManagerStaffProfile(row.lotId, row.staffUserId)
      .then((data) => {
        if (!active) return;
        setProfile(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(errorText(err, 'Không tải được đầy đủ hồ sơ nhân viên.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [row.lotId, row.staffUserId, reloadKey]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    setReloadKey((k) => k + 1);
  };

  const fullName = profile?.fullName ?? row.fullName ?? 'Không rõ tên';
  const phoneNumber = profile?.phoneNumber ?? row.phoneNumber;
  const isActive = profile?.isActive ?? row.isActive;
  const accountCreatedAt = profile?.accountCreatedAt ?? row.accountCreatedAt ?? null;
  const avatarUrl = profile?.avatarUrl ?? row.avatarUrl ?? null;
  const assignedFrom = profile?.assignedFrom ?? row.assignedFrom;
  const face = profile?.faceEnrollment ?? null;
  const stats = profile?.shiftStats ?? null;
  const isWorkingNow = Boolean(isActive && (profile ? profile.shiftStats.workingNow : row.workingNow));
  const faceMeta = face ? FACE_STATUS_META[face.status] : null;
  const facePhotos = face?.photos ?? [];

  return (
    <ManagerDialog
      title="Thông tin nhân viên"
      maxWidthClass="max-w-2xl"
      onClose={onClose}
      footer={
        <>
          <SecondaryButton onClick={onUnassign}>
            <UserMinus size={15} aria-hidden="true" />
            Gỡ khỏi bãi
          </SecondaryButton>
          <SecondaryButton onClick={onEditNote}>
            <Pencil size={15} aria-hidden="true" />
            Sửa ghi chú
          </SecondaryButton>
        </>
      }
    >
      {/* Profile Hero Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={`Ảnh đại diện ${fullName}`}
              className="w-14 h-14 rounded-2xl object-cover border border-[var(--border-main)] shrink-0"
            />
          ) : (
            <div
              aria-hidden="true"
              className="w-14 h-14 rounded-2xl bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center font-bold text-base shrink-0"
            >
              {staffInitials(fullName)}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-lg font-bold text-[var(--text-main)] truncate">{fullName}</div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {!isActive ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-[var(--status-error-bg)] text-[var(--danger-text)] border-[var(--status-error-border)]">
                  <UserX size={12} aria-hidden="true" />
                  <span>Tài khoản đã khoá</span>
                </span>
              ) : isWorkingNow ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-[var(--status-success-bg)] text-[var(--status-avail-text)] border-[var(--status-success-border)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-avail)] animate-pulse" aria-hidden="true" />
                  <span>Đang trực</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]">
                  <Clock size={12} aria-hidden="true" />
                  <span>Tạm nghỉ</span>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Basic Identity & Lot Info Grid */}
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/50 text-xs sm:text-sm">
        <div>
          <dt className="text-[var(--text-muted)] text-xs flex items-center gap-1.5">
            <Phone size={12} aria-hidden="true" />
            <span>Số điện thoại</span>
          </dt>
          <dd className="font-semibold mt-1">
            {phoneNumber ? (
              <span className="inline-flex items-center gap-1">
                <span className="tabular-nums select-all">{phoneNumber}</span>
                <InlineCopyPhone phone={phoneNumber} name={fullName} />
              </span>
            ) : (
              '--'
            )}
          </dd>
        </div>

        <div>
          <dt className="text-[var(--text-muted)] text-xs flex items-center gap-1.5">
            <Clock size={12} aria-hidden="true" />
            <span>Ngày tạo tài khoản</span>
          </dt>
          <dd className="font-semibold mt-1 tabular-nums">
            {accountCreatedAt ? <time dateTime={accountCreatedAt}>{formatOnDutySince(accountCreatedAt)}</time> : '--'}
          </dd>
        </div>

        <div>
          <dt className="text-[var(--text-muted)] text-xs flex items-center gap-1.5">
            <Building2 size={12} aria-hidden="true" />
            <span>Bãi làm việc</span>
          </dt>
          <dd className="font-semibold mt-1">{row.lotName}</dd>
        </div>

        <div>
          <dt className="text-[var(--text-muted)] text-xs flex items-center gap-1.5">
            <CalendarClock size={12} aria-hidden="true" />
            <span>Trực từ</span>
          </dt>
          <dd className="font-semibold mt-1 tabular-nums">
            <time dateTime={assignedFrom}>{formatOnDutySince(assignedFrom)}</time>
          </dd>
        </div>

        <div className="sm:col-span-2 pt-2 border-t border-[var(--border-main)]">
          <dt className="text-[var(--text-muted)] text-xs">Ghi chú</dt>
          <dd className="font-medium mt-0.5 text-[var(--text-main)]">{row.note || '--'}</dd>
        </div>
      </dl>

      {/* Async Profile Details: Stats, Face Photo, Recent Shifts */}
      {loading && !profile ? (
        <Spinner text="Đang tải thống kê ca trực và khuôn mặt..." />
      ) : error && !profile ? (
        <div className="flex flex-col items-start gap-2">
          <Notice type="error" text={error} />
          <SecondaryButton onClick={handleRetry}>
            <RefreshCw size={14} aria-hidden="true" />
            Thử lại
          </SecondaryButton>
        </div>
      ) : (
        <>
          {stats && (
            <section aria-label="Thống kê ca trực" className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Thống kê ca trực tại bãi
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/40">
                  <div className="text-[11px] text-[var(--text-muted)] font-medium">Tổng số ca trực</div>
                  <div className="mt-1 text-lg font-extrabold tabular-nums text-[var(--text-main)]">{stats.totalShifts}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">ca được phân</div>
                </div>
                <div className="p-3 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/40">
                  <div className="text-[11px] text-[var(--text-muted)] font-medium">Ca hoàn thành</div>
                  <div className="mt-1 text-lg font-extrabold tabular-nums text-[var(--status-avail-text)]">
                    {stats.completedShifts}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {formatWorkedHours(stats.totalWorkedMinutes)} công
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/40">
                  <div className="text-[11px] text-[var(--text-muted)] font-medium">Ca sắp tới</div>
                  <div className="mt-1 text-lg font-extrabold tabular-nums text-[var(--text-main)]">{stats.upcomingShifts}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">chờ thực hiện</div>
                </div>
                <div className="p-3 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/40">
                  <div className="text-[11px] text-[var(--text-muted)] font-medium">Đi muộn / Vắng</div>
                  <div
                    className={`mt-1 text-lg font-extrabold tabular-nums ${
                      stats.lateCount > 0 || stats.absentCount > 0 ? 'text-[var(--status-res-text)]' : 'text-[var(--text-main)]'
                    }`}
                  >
                    {stats.lateCount} / {stats.absentCount}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {stats.missingClockOutCount > 0 ? `${stats.missingClockOutCount} thiếu giờ ra` : 'lần ghi nhận'}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Face Enrollment Photo & Status */}
          <section
            aria-label="Đăng ký khuôn mặt"
            className="p-4 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/40 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ScanFace size={16} className="text-[var(--primary)]" aria-hidden="true" />
                <h3 className="text-xs sm:text-sm font-bold text-[var(--text-main)]">Khuôn mặt chấm công</h3>
              </div>
              {faceMeta ? (
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${faceMeta.className}`}>
                  {face?.status === 'Approved' && <CheckCircle2 size={12} aria-hidden="true" />}
                  {face?.status === 'Rejected' && <AlertCircle size={12} aria-hidden="true" />}
                  <span>{faceMeta.label}</span>
                </span>
              ) : (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
                  Chưa đăng ký
                </span>
              )}
            </div>

            {face ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-muted)] tabular-nums">
                  <span>Gửi đăng ký: {formatOnDutySince(face.createdAt)}</span>
                  {face.reviewedAt && <span>Duyệt/xử lý: {formatOnDutySince(face.reviewedAt)}</span>}
                </div>

                {face.rejectReason && (
                  <p className="text-xs text-[var(--danger-text)] bg-[var(--status-error-bg)] border border-[var(--status-error-border)] rounded-lg px-3 py-2">
                    Lý do từ chối: {face.rejectReason}
                  </p>
                )}

                {facePhotos.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-3">
                      {facePhotos.map((src, idx) => {
                        const zoomed = zoomedPhotoIndex === idx;
                        return (
                          <div key={`${face.id}-photo-${idx}`} className="relative group">
                            <img
                              src={src}
                              alt={`Ảnh khuôn mặt đã đăng ký của ${fullName}`}
                              className={`${
                                zoomed ? 'w-64 h-64' : 'w-28 h-28'
                              } rounded-xl object-cover border border-[var(--border-main)] bg-[var(--bg-surface)] transition-all cursor-pointer`}
                              onClick={() => setZoomedPhotoIndex(zoomed ? null : idx)}
                            />
                            <button
                              type="button"
                              onClick={() => setZoomedPhotoIndex(zoomed ? null : idx)}
                              aria-label={zoomed ? 'Thu nhỏ ảnh khuôn mặt' : 'Phóng to ảnh khuôn mặt'}
                              className="absolute bottom-1.5 right-1.5 p-1 rounded-lg bg-[var(--bg-surface)]/90 border border-[var(--border-main)] text-[var(--text-main)] shadow-xs cursor-pointer hover:border-[var(--primary)]"
                            >
                              {zoomed ? <Minimize2 size={12} aria-hidden="true" /> : <Maximize2 size={12} aria-hidden="true" />}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">
                    {face.status === 'Approved'
                      ? 'Mẫu khuôn mặt đã được duyệt (ảnh hồ sơ cũ đã được ẩn sau khi duyệt trước đó).'
                      : 'Không có ảnh lưu trữ cho hồ sơ này.'}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">Nhân viên chưa gửi đăng ký khuôn mặt.</p>
            )}
          </section>

          {/* Recent & Upcoming Shifts */}
          {profile && profile.recentShifts.length > 0 && (
            <section aria-label="Ca trực gần đây" className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Ca trực gần đây &amp; sắp tới
              </h3>
              <div className="rounded-xl border border-[var(--border-main)] overflow-hidden divide-y divide-[var(--border-main)]">
                {profile.recentShifts.map((shift) => {
                  const phaseMeta = PHASE_META[shift.phase] ?? PHASE_META.Upcoming;
                  return (
                    <div
                      key={shift.assignmentId}
                      className="px-3.5 py-2.5 bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--text-main)] flex flex-wrap items-center gap-2">
                          <span className="tabular-nums">{formatWorkDate(shift.workDate)}</span>
                          <span>· {shift.shiftName || 'Ca trực'}</span>
                          <span className="text-[var(--text-muted)] font-normal tabular-nums">
                            ({formatTimeHm(shift.startsAt)}–{formatTimeHm(shift.endsAt)})
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums flex flex-wrap items-center gap-2">
                          <span>Vị trí: {shift.position}</span>
                          {shift.clockInAt && (
                            <span>
                              · Vào {formatTimeHm(shift.clockInAt)}
                              {shift.clockOutAt ? ` – Ra ${formatTimeHm(shift.clockOutAt)}` : ''}
                            </span>
                          )}
                          {shift.isLate && shift.lateMinutes > 0 && (
                            <span className="text-[var(--status-res-text)] font-semibold">· Muộn {shift.lateMinutes} phút</span>
                          )}
                        </div>
                      </div>
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold border ${phaseMeta.className}`}>
                        {phaseMeta.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      <p className="text-[11px] text-[var(--text-muted)]">
        Đổi bãi giữa các chủ bãi và sửa tài khoản nhân viên do Admin thực hiện.
      </p>
    </ManagerDialog>
  );
};

export default StaffDetailDialog;
