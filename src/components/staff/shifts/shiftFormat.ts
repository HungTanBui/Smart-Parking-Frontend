// Định dạng ngày / giờ / phút cho trang Ca làm của nhân viên (luôn theo giờ Việt Nam).
import { ApiError } from '@/services/api/apiClient';
import type {
  AttendancePhase,
  AttendanceReviewStatus,
  FaceCheck,
  ShiftAssignment,
} from '@/domain/entities/shift.entity';

const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh';
const DAY_MS = 24 * 60 * 60 * 1000;

const timeFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: VN_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: VN_TIME_ZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export interface ClockInTimingStatus {
  kind: 'onTime' | 'early' | 'late';
  minutes: number;
  message: string | null;
}

export interface ClockOutTimingStatus {
  kind: 'onTime' | 'early' | 'after';
  minutes: number;
  message: string | null;
}

/** Đánh giá sớm / đúng giờ / trễ theo phút hiển thị HH:mm so với giờ bắt đầu ca. */
export const evaluateClockInTiming = (
  startsAtIso: string,
  nowMs: number = Date.now(),
): ClockInTimingStatus => {
  const startsAtMs = Date.parse(startsAtIso);
  if (Number.isNaN(startsAtMs)) {
    return { kind: 'onTime', minutes: 0, message: null };
  }
  const diffMinutes = Math.floor(nowMs / 60_000) - Math.floor(startsAtMs / 60_000);
  if (diffMinutes < 0) {
    const minutes = Math.abs(diffMinutes);
    return { kind: 'early', minutes, message: `Bạn đã đến sớm ${minutes} phút` };
  }
  if (diffMinutes > 0) {
    return { kind: 'late', minutes: diffMinutes, message: `Bạn đã đến trễ ${diffMinutes} phút` };
  }
  return { kind: 'onTime', minutes: 0, message: null };
};

/** Đánh giá sớm / đúng giờ / sau giờ kết thúc ca theo phút hiển thị HH:mm. */
export const evaluateClockOutTiming = (
  endsAtIso: string,
  nowMs: number = Date.now(),
): ClockOutTimingStatus => {
  const endsAtMs = Date.parse(endsAtIso);
  if (Number.isNaN(endsAtMs)) {
    return { kind: 'onTime', minutes: 0, message: null };
  }
  const diffMinutes = Math.floor(nowMs / 60_000) - Math.floor(endsAtMs / 60_000);
  if (diffMinutes < 0) {
    const minutes = Math.abs(diffMinutes);
    return { kind: 'early', minutes, message: `Bạn đang kết thúc ca sớm ${minutes} phút` };
  }
  if (diffMinutes > 0) {
    return { kind: 'after', minutes: diffMinutes, message: `Đã qua giờ kết thúc ca ${diffMinutes} phút` };
  }
  return { kind: 'onTime', minutes: 0, message: null };
};

/** ISO UTC → "15:04" (giờ VN). */
export const formatTime = (iso: string | null | undefined): string => {
  if (!iso) return '--:--';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '--:--' : timeFormat.format(date);
};

/** ISO UTC → "04/11/2026" (giờ VN). */
export const formatDate = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : dateFormat.format(date);
};

/** ISO UTC → "15:04 · 04/11/2026" (giờ VN). */
export const formatDateTime = (iso: string | null | undefined): string =>
  iso ? `${formatTime(iso)} · ${formatDate(iso)}` : '—';

/** 0 → "0 phút"; 90 → "1 giờ 30 phút". */
export const formatMinutes = (minutes: number | null | undefined): string => {
  if (minutes == null || Number.isNaN(minutes)) return '—';
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  if (hours === 0) return `${rest} phút`;
  return rest === 0 ? `${hours} giờ` : `${hours} giờ ${rest} phút`;
};

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Date → giá trị <input type="datetime-local"> ("2026-11-04T08:00") theo giờ Việt Nam. */
export const toVnLocalInputValue = (date: Date): string => {
  const vn = new Date(date.getTime() + VN_OFFSET_MS);
  return vn.toISOString().slice(0, 16);
};

/**
 * Giá trị <input type="datetime-local"> hiểu là GIỜ VIỆT NAM → ISO UTC.
 * Không phụ thuộc múi giờ của máy người dùng; sai định dạng → null.
 */
export const vnLocalInputToUtcIso = (value: string): string | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, year, month, day, hour, minute] = match.map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour, minute) - VN_OFFSET_MS).toISOString();
};

/** Ngày hôm nay "yyyy-MM-dd" theo giờ Việt Nam. */
export const vnToday = (): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: VN_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

/** Cộng / trừ ngày trên chuỗi "yyyy-MM-dd". */
export const addDays = (date: string, days: number): string => {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day) + days * DAY_MS).toISOString().slice(0, 10);
};

/** Tuần hiện tại (Thứ 2 – Chủ nhật) theo giờ Việt Nam. */
export const vnWeekRange = (): { from: string; to: string } => {
  const today = vnToday();
  const [year, month, day] = today.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const offsetFromMonday = (weekday + 6) % 7;
  return { from: addDays(today, -offsetFromMonday), to: addDays(today, 6 - offsetFromMonday) };
};

const WEEKDAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/** "2026-11-04" → "T3 04/11". */
export const formatWorkDate = (workDate: string): string => {
  const [year, month, day] = workDate.split('-').map(Number);
  if (!year || !month || !day) return workDate;
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return `${WEEKDAY_LABELS[weekday]} ${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`;
};

/** Toàn bộ khoảng ngày của lịch sử chấm công (30 ngày gần nhất, tính cả hôm nay). */
export const attendanceHistoryRange = (): { from: string; to: string } => {
  const to = vnToday();
  return { from: addDays(to, -30), to };
};

const PHASE_BADGE: Record<AttendancePhase, string> = {
  Upcoming: 'border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]',
  Open: 'border-[var(--status-avail)] bg-[var(--status-avail)]/10 text-[var(--status-avail-text)]',
  Working: 'border-[var(--status-avail)] bg-[var(--status-avail)]/10 text-[var(--status-avail-text)]',
  Finished: 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]',
  Absent: 'border-[var(--status-occ)] bg-[var(--status-occ)]/10 text-[var(--status-occ)]',
  MissingClockOut: 'border-[var(--status-res)] bg-[var(--status-res)]/10 text-[var(--status-res-text)]',
};

export const phaseBadgeClass = (phase: AttendancePhase): string => PHASE_BADGE[phase];

const REVIEW_BADGE: Record<AttendanceReviewStatus, string> = {
  AutoApproved: 'border-[var(--status-avail)] bg-[var(--status-avail)]/10 text-[var(--status-avail-text)]',
  PendingReview: 'border-[var(--status-res)] bg-[var(--status-res)]/10 text-[var(--status-res-text)]',
  Approved: 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]',
};

export const reviewBadgeClass = (status: AttendanceReviewStatus): string => REVIEW_BADGE[status];

const faceFailureReason = (face: FaceCheck, actionLabel: string): string | null => {
  if (face === 'Mismatch') return `khuôn mặt ${actionLabel} không khớp với mẫu đã đăng ký`;
  if (face === 'LivenessFailed') return `kiểm tra người thật ${actionLabel} không đạt (nghi ảnh giả)`;
  if (face === 'NotEnrolled') return 'bạn chưa đăng ký khuôn mặt';
  if (face === 'Unavailable') return 'dịch vụ nhận diện khuôn mặt tạm thời không khả dụng';
  if (face === 'NotChecked') return `chưa có ảnh khuôn mặt ${actionLabel}`;
  return null;
};

/**
 * Lý do chấm công phải chờ quản lý duyệt, đọc từ cờ geofence / kết quả khuôn mặt của attendance.
 * ReviewStatus giữ PendingReview từ lần vào ca, nên khi kết thúc ca vẫn xét cả hai lượt.
 */
export const pendingReviewReasons = (
  assignment: ShiftAssignment,
  action: 'clockIn' | 'clockOut'
): string[] => {
  const attendance = assignment.attendance;
  if (!attendance || attendance.reviewStatus !== 'PendingReview') return [];

  const reasons: string[] = [];
  const clockInIssues = action === 'clockIn' || Boolean(attendance.clockOutAt);
  const clockOutIssues = action === 'clockOut';

  if (clockInIssues) {
    if (attendance.clockInOutsideGeofence) {
      reasons.push('vị trí vào ca ngoài phạm vi bãi (hơn 300 m hoặc không có toạ độ)');
    }
    const faceReason = faceFailureReason(attendance.clockInFace, 'vào ca');
    if (faceReason) reasons.push(faceReason);
  }
  if (clockOutIssues) {
    if (attendance.clockOutOutsideGeofence) {
      reasons.push('vị trí kết thúc ca ngoài phạm vi bãi (hơn 300 m hoặc không có toạ độ)');
    }
    const faceReason = faceFailureReason(attendance.clockOutFace, 'kết thúc ca');
    if (faceReason) reasons.push(faceReason);
  }
  return reasons;
};

export interface ShiftError {
  /** Thông báo của server (tiếng Việt), hoặc câu dự phòng khi không có. */
  message: string;
  code?: string;
  /** Gợi ý xử lý theo errorCode (chỉ khi mã lỗi đã biết). */
  hint?: string;
}

/**
 * Gợi ý theo errorCode của chấm công / khuôn mặt / giải trình (SPEC_SHIFT §2, §4, §6).
 * Không có mã lạ thì giữ nguyên thông báo của server.
 */
const ERROR_CODE_HINTS: Record<string, string> = {
  ATTENDANCE_OUTSIDE_WINDOW:
    'Ngoài khung giờ chấm công: vào ca mở từ 15 phút trước giờ bắt đầu cho đến trước giờ kết thúc ca (vẫn cho phép vào ca trễ trong giờ ca), kết thúc ca muộn nhất 2 giờ sau giờ kết thúc. Quá hạn thì gửi Giải trình ở mục Lịch sử chấm công.',
  ATTENDANCE_ALREADY_CLOCKED_IN: 'Bạn đã vào ca này rồi – chỉ cần Kết thúc ca khi hết ca.',
  ATTENDANCE_NOT_CLOCKED_IN: 'Bạn chưa vào ca nên chưa thể kết thúc ca.',
  ATTENDANCE_ALREADY_CLOCKED_OUT: 'Ca này đã được kết thúc trước đó. Nếu giờ ra sai, hãy gửi Giải trình.',
  ATTENDANCE_PERIOD_LOCKED:
    'Kỳ công của ngày này đã được quản lý chốt nên không chấm công / giải trình được nữa. Vui lòng liên hệ quản lý bãi.',
  SHIFT_ASSIGNMENT_NOT_FOUND: 'Không tìm thấy ca này – có thể phân công đã bị huỷ. Hãy tải lại trang.',
  SHIFT_ASSIGNMENT_STARTED: 'Không thể thay đổi phân công khi ca đã bắt đầu.',
  CORRECTION_ALREADY_PENDING: 'Bạn đã có một giải trình đang chờ duyệt cho ca này.',
  CORRECTION_ALREADY_REVIEWED: 'Giải trình này đã được quản lý xử lý.',
  ATTENDANCE_TIME_INVALID:
    'Giờ giải trình phải nằm trong khoảng 2 giờ trước khi ca bắt đầu đến 4 giờ sau khi ca kết thúc, và giờ vào không được sau giờ ra.',
  FACE_SERVICE_UNAVAILABLE:
    'Dịch vụ nhận diện khuôn mặt tạm thời không khả dụng. Thử lại sau ít phút; bạn vẫn có thể nhờ quản lý bãi chấm công hộ.',
  FACE_NOT_ENROLLED:
    'Bạn chưa đăng ký khuôn mặt (hoặc chưa được duyệt). Đăng ký ở mục "Khuôn mặt của tôi" để dùng chấm công bằng khuôn mặt.',
  FACE_ENROLLMENT_PENDING: 'Đăng ký khuôn mặt của bạn đang chờ quản lý bãi duyệt.',
  FACE_CONSENT_REQUIRED: 'Bạn cần đánh dấu đồng ý xử lý dữ liệu khuôn mặt trước khi đăng ký.',
};

/** Lỗi chấm công / giải trình mà bấm "Thử lại" ngay không giải quyết được (phải đợi hoặc làm việc khác). */
export const isTerminalShiftError = (code?: string): boolean =>
  code === 'ATTENDANCE_OUTSIDE_WINDOW' ||
  code === 'ATTENDANCE_ALREADY_CLOCKED_IN' ||
  code === 'ATTENDANCE_NOT_CLOCKED_IN' ||
  code === 'ATTENDANCE_ALREADY_CLOCKED_OUT' ||
  code === 'ATTENDANCE_PERIOD_LOCKED' ||
  code === 'SHIFT_ASSIGNMENT_NOT_FOUND' ||
  code === 'SHIFT_ASSIGNMENT_STARTED' ||
  code === 'ATTENDANCE_TIME_INVALID';

/** Lỗi từ server (ApiError: message tiếng Việt + errorCode) hoặc lỗi mạng. */
export const describeShiftError = (error: unknown, fallback: string): ShiftError => {
  if (error instanceof ApiError) {
    const code = error.code;
    return {
      message: error.message || fallback,
      code,
      hint: code ? ERROR_CODE_HINTS[code] : undefined,
    };
  }
  if (error instanceof Error && error.message) return { message: error.message };
  return { message: fallback };
};
