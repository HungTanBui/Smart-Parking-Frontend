import React from 'react';
import {
  ATTENDANCE_PHASE_LABELS,
  ATTENDANCE_REVIEW_STATUS_LABELS,
  type AttendancePhase,
  type AttendanceReviewStatus,
  type FaceCheck,
  FACE_CHECK_LABELS,
} from '@/domain/entities/shift.entity';

/** Màu badge theo pha chấm công (dùng token trong index.css, đọc được cả 2 theme). */
const PHASE_CLASS: Record<AttendancePhase, string> = {
  Upcoming: 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]',
  Open: 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--primary)]/30',
  Working: 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--primary)]/30',
  Finished: 'bg-[var(--status-avail)]/15 text-[var(--status-avail-text)] border-[var(--status-avail)]/30',
  Absent: 'bg-[var(--status-occ)]/15 text-[var(--status-occ)] border-[var(--status-occ)]/30',
  MissingClockOut: 'bg-[var(--status-res)]/15 text-[var(--status-res-text)] border-[var(--status-res)]/30',
};

const REVIEW_CLASS: Record<AttendanceReviewStatus, string> = {
  AutoApproved: 'bg-[var(--status-avail)]/15 text-[var(--status-avail-text)] border-[var(--status-avail)]/30',
  PendingReview: 'bg-[var(--status-res)]/15 text-[var(--status-res-text)] border-[var(--status-res)]/30',
  Approved: 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--primary)]/30',
};

const badgeClass = 'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap';

/** Pha của một phân công: Sắp tới / Đang mở chấm công / Đang làm / Đã xong / Vắng / Thiếu giờ ra. */
export const PhaseBadge: React.FC<{ phase: AttendancePhase }> = ({ phase }) => (
  <span className={`${badgeClass} ${PHASE_CLASS[phase]}`}>{ATTENDANCE_PHASE_LABELS[phase] ?? phase}</span>
);

/** Trạng thái duyệt của dòng chấm công; null = chưa chấm công. */
export const ReviewStatusBadge: React.FC<{ status: AttendanceReviewStatus | null }> = ({ status }) =>
  status ? (
    <span className={`${badgeClass} ${REVIEW_CLASS[status]}`}>{ATTENDANCE_REVIEW_STATUS_LABELS[status] ?? status}</span>
  ) : (
    <span className="text-[var(--text-muted)]">—</span>
  );

/** Kết quả so khớp khuôn mặt. */
export const FaceBadge: React.FC<{ result: FaceCheck | null }> = ({ result }) => {
  if (!result) return <span className="text-[var(--text-muted)]">—</span>;
  const tone =
    result === 'Matched'
      ? 'text-[var(--status-avail-text)]'
      : result === 'NotChecked'
        ? 'text-[var(--text-muted)]'
        : 'text-[var(--status-occ)]';
  return <span className={`text-[11px] font-semibold ${tone}`}>{FACE_CHECK_LABELS[result] ?? result}</span>;
};

/** Chấm đỏ cho cờ bất thường (ngoài vùng, trễ, về sớm). */
export const WarnBadge: React.FC<{ text: string }> = ({ text }) => (
  <span className={`${badgeClass} bg-[var(--status-occ)]/15 text-[var(--status-occ)] border-[var(--status-occ)]/30`}>{text}</span>
);

/** Chấm vàng cho thông tin cần chú ý nhưng không phải lỗi. */
export const SoftBadge: React.FC<{ text: string }> = ({ text }) => (
  <span className={`${badgeClass} bg-[var(--status-res)]/15 text-[var(--status-res-text)] border-[var(--status-res)]/30`}>{text}</span>
);
