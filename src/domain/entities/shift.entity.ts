// Kiểu dữ liệu Ca làm / Phân công / Chấm công (Shift Manager).
// Khớp DTO backend (camelCase): giờ ca là "HH:mm" giờ Việt Nam, thời điểm là ISO UTC (có "Z"),
// ngày làm việc là "yyyy-MM-dd", enum trả về dạng CHUỖI.

export type AttendancePhase = 'Upcoming' | 'Open' | 'Working' | 'Finished' | 'Absent' | 'MissingClockOut';
export type FaceCheck = 'NotChecked' | 'Matched' | 'Mismatch' | 'LivenessFailed' | 'NotEnrolled' | 'Unavailable';
export type AttendanceReviewStatus = 'AutoApproved' | 'PendingReview' | 'Approved';
export type CorrectionStatus = 'Pending' | 'Approved' | 'Rejected';
export type FaceEnrollmentStatus = 'PendingApproval' | 'Approved' | 'Rejected' | 'Revoked';
export type AttendanceChangeSource = 'ManagerEdit' | 'CorrectionApproved';
export type FaceChallenge = 'turnLeft' | 'turnRight';
export type FacePoseIssue =
  | 'FACE_NOT_FOUND'
  | 'MULTIPLE_FACES'
  | 'FACE_TOO_SMALL'
  | 'FACE_TOO_DARK'
  | 'FACE_TOO_BRIGHT'
  | 'FACE_BLURRY'
  | 'INVALID_IMAGE';

/** Ca làm của một bãi (GET /manager/parking-lots/{lotId}/shifts). */
export interface Shift {
  id: string;
  name: string;
  /** "HH:mm" giờ Việt Nam */
  startTime: string;
  /** "HH:mm" giờ Việt Nam; endTime <= startTime là ca qua đêm */
  endTime: string;
  breakMinutes: number;
  /** "HH:mm" giờ VN bắt đầu nghỉ; null khi ca không có nghỉ */
  breakStartTime: string | null;
  /** "HH:mm" giờ VN hết nghỉ; null khi ca không có nghỉ */
  breakEndTime: string | null;
  isOvernight: boolean;
  /** Thời lượng ca trừ giờ nghỉ */
  paidMinutes: number;
  isActive: boolean;
}

export interface ShiftFormValues {
  name: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  /** "HH:mm" giờ VN bắt đầu nghỉ (bắt buộc khi có nghỉ) */
  breakStartTime: string | null;
}

/** Vị trí làm việc của một bãi (Cổng vào, Khu sạc EV…) – quản lý tự thêm / sửa. */
export interface LotPosition {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export interface LotPositionFormValues {
  name: string;
  sortOrder: number;
  isActive: boolean;
}

/** Tóm tắt chấm công của một phân công (null khi chưa chấm công). */
export interface AttendanceSummary {
  clockInAt: string | null;
  clockOutAt: string | null;
  clockInOutsideGeofence: boolean;
  clockOutOutsideGeofence: boolean;
  clockInFace: FaceCheck;
  clockOutFace: FaceCheck;
  reviewStatus: AttendanceReviewStatus;
  workedMinutes: number;
  nightMinutes: number;
}

/** Một nhân viên được phân vào một ca trong một ngày làm việc. */
export interface ShiftAssignment {
  id: string;
  shiftId: string;
  shiftName: string;
  staffUserId: string;
  /** "yyyy-MM-dd" – ngày làm việc bắt đầu ca (giờ VN) */
  workDate: string;
  positionId: string;
  /** Tên vị trí (chụp lại lúc phân công) */
  position: string;
  note: string | null;
  startsAt: string;
  endsAt: string;
  /** Phút nghỉ giữa ca (chụp lại lúc phân công) */
  breakMinutes: number;
  /** Giờ nghỉ cố định (ISO UTC); null khi ca không có nghỉ */
  breakStartsAt: string | null;
  breakEndsAt: string | null;
  lotId: string;
  /** Chỉ có ở API của nhân viên */
  lotName: string | null;
  attendance: AttendanceSummary | null;
  phase: AttendancePhase;
  isLate: boolean;
  lateMinutes: number;
  /** Chưa chấm công vào dù đã quá giờ bắt đầu ca 15 phút và ca chưa kết thúc. */
  isMissingClockIn?: boolean;
  isEarlyLeave: boolean;
  earlyLeaveMinutes: number;
}

export interface ScheduleStaff {
  staffUserId: string;
  /** Tên lấy từ Identity; null khi không tra được */
  fullName: string | null;
}

/** Lịch phân công của bãi trong một khoảng ngày. */
/** Luật thời giờ làm việc mà lịch đang vi phạm (BLLĐ 2019 Điều 105, 109, 111). */
export interface ScheduleWarning {
  staffUserId: string;
  code: 'SHORT_REST_BETWEEN_SHIFTS' | 'NO_WEEKLY_REST' | 'OVER_WEEKLY_HOURS';
  /** "yyyy-MM-dd": ngày bắt đầu vấn đề (thứ Hai với luật theo tuần) */
  date: string;
  message: string;
}

export type VacancyReason = 'Leave' | 'Removed';

/** Ca trống cần tìm người thay (do nhân viên nghỉ phép hoặc bị gỡ khỏi ca có giữ ô trống). */
export interface Vacancy {
  id: string;
  shiftId: string;
  shiftName: string;
  /** "yyyy-MM-dd" – ngày làm việc bắt đầu ca (giờ VN) */
  workDate: string;
  startsAt: string;
  endsAt: string;
  positionId: string;
  positionName: string;
  formerStaffUserId: string;
  formerStaffName: string | null;
  reason: VacancyReason;
  /** "nghỉ phép" | "bị gỡ khỏi ca" */
  reasonText: string;
}

/** Ứng viên có thể thay ca (người sẵn sàng đứng trước). */
export interface ReplacementCandidate {
  staffUserId: string;
  fullName: string | null;
  available: boolean;
  reason: string | null;
}

export interface LotSchedule {
  from: string;
  to: string;
  staff: ScheduleStaff[];
  assignments: ShiftAssignment[];
  vacancies?: Vacancy[];
  /** Cảnh báo luật lao động của lịch đang xem (chỉ cảnh báo, không chặn) */
  warnings?: ScheduleWarning[];
}

export interface AssignShiftsRequest {
  shiftId: string;
  staffUserId: string;
  /** Các ngày "yyyy-MM-dd" (1–31 ngày) */
  dates: string[];
  positionId: string;
  note?: string;
}

/** Một dòng bảng chấm công của quản lý (GET .../attendance). */
export interface AttendanceRow {
  assignmentId: string;
  staffUserId: string;
  /** Tên lấy từ Identity; null khi không tra được */
  fullName: string | null;
  workDate: string;
  shiftName: string;
  startsAt: string;
  endsAt: string;
  clockInAt: string | null;
  clockOutAt: string | null;
  phase: AttendancePhase;
  isLate: boolean;
  lateMinutes: number;
  isEarlyLeave: boolean;
  earlyLeaveMinutes: number;
  workedMinutes: number;
  nightMinutes: number;
  clockInOutsideGeofence: boolean;
  clockOutOutsideGeofence: boolean;
  /** null khi chưa có dòng chấm công */
  clockInFace: FaceCheck | null;
  clockOutFace: FaceCheck | null;
  /** null khi chưa có dòng chấm công */
  reviewStatus: AttendanceReviewStatus | null;
  hasPendingCorrection: boolean;
  isLocked: boolean;
}

/** Một lần sửa giờ chấm công (GET .../attendance/{assignmentId}/history). */
export interface AttendanceChange {
  id: string;
  assignmentId: string;
  changedBy: string;
  changedAt: string;
  oldClockIn: string | null;
  oldClockOut: string | null;
  newClockIn: string | null;
  newClockOut: string | null;
  reason: string;
  source: AttendanceChangeSource;
}

/** Giải trình chấm công của nhân viên (nhân viên gửi, quản lý duyệt). */
export interface Correction {
  id: string;
  assignmentId: string;
  /** Tên nhân viên – có ở danh sách của quản lý */
  staffName: string | null;
  requestedClockIn: string | null;
  requestedClockOut: string | null;
  reason: string;
  status: CorrectionStatus;
  createdAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
  staffUserId: string;
}

/** Tổng hợp công theo nhân viên (GET .../attendance/summary). */
export interface AttendanceSummaryRow {
  staffUserId: string;
  /** Tên lấy từ Identity; null khi không tra được */
  fullName: string | null;
  shifts: number;
  workedMinutes: number;
  nightMinutes: number;
  lateCount: number;
  earlyLeaveCount: number;
  absentCount: number;
  missingClockOutCount: number;
  pendingCount: number;
}

/** Kỳ công đã chốt (GET .../attendance/locks). */
export interface AttendanceLock {
  id: string;
  lotId: string;
  /** "yyyy-MM-dd", inclusive */
  from: string;
  /** "yyyy-MM-dd", inclusive */
  to: string;
  /** Cùng giá trị với from (backend trả thêm) */
  fromDate: string;
  /** Cùng giá trị với to (backend trả thêm) */
  toDate: string;
  lockedBy: string;
  lockedAt: string;
}

/** Body chấm công vào / ra ca. */
export interface ClockRequest {
  latitude?: number;
  longitude?: number;
  /** Ảnh data URL (1–5 ảnh) */
  faceImages?: string[];
  challenge?: FaceChallenge;
}

/** Kết quả kiểm tra tư thế mặt của Vision (POST /staff/face/check). */
export interface FaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FacePoseCheck {
  faceFound: boolean;
  issue: FacePoseIssue | null;
  yaw: number | null;
  frontal: boolean;
  box: FaceBox | null;
  imageWidth: number;
  imageHeight: number;
}

/**
 * Trạng thái đăng ký khuôn mặt: bản của nhân viên (GET /staff/face) chỉ có các trường đầu,
 * bản của quản lý (GET .../face-enrollments) thêm nhân viên, thời điểm đồng ý và ảnh chờ duyệt.
 */
export interface FaceEnrollmentInfo {
  id: string;
  status: FaceEnrollmentStatus;
  createdAt: string;
  reviewedAt: string | null;
  rejectReason: string | null;
  /** Nhân viên đã có mẫu được duyệt (bản của nhân viên) */
  hasApprovedTemplate?: boolean;
  // Bổ sung cho danh sách của quản lý
  staffUserId?: string;
  /** Tên nhân viên; null khi không tra được */
  staffName?: string | null;
  consentAt?: string | null;
  /** Ảnh duyệt (data URL), chỉ còn khi PendingApproval */
  photos?: string[] | null;
}

/** Hồ sơ khuôn mặt chi tiết của nhân viên khi quản lý xem hồ sơ. */
export interface StaffFaceProfile {
  id: string;
  status: FaceEnrollmentStatus;
  createdAt: string;
  reviewedAt: string | null;
  rejectReason: string | null;
  hasApprovedTemplate: boolean;
  photos: string[];
}

/** Thống kê ca trực của nhân viên tại bãi. */
export interface StaffShiftStats {
  totalShifts: number;
  completedShifts: number;
  upcomingShifts: number;
  workingNow: boolean;
  totalWorkedMinutes: number;
  lateCount: number;
  absentCount: number;
  missingClockOutCount: number;
}

/** Một ca trực gần đây hoặc sắp tới trong hồ sơ nhân viên. */
export interface StaffRecentShift {
  assignmentId: string;
  workDate: string;
  shiftName: string;
  position: string;
  startsAt: string;
  endsAt: string;
  phase: AttendancePhase;
  clockInAt: string | null;
  clockOutAt: string | null;
  isLate: boolean;
  lateMinutes: number;
  workedMinutes: number;
}

/** Hồ sơ chi tiết nhân viên trực tại bãi dành cho chủ bãi. */
export interface ManagerStaffProfile {
  staffUserId: string;
  lotId: string;
  fullName: string | null;
  phoneNumber: string | null;
  isActive: boolean;
  accountCreatedAt: string | null;
  avatarUrl: string | null;
  assignedFrom: string;
  directoryAvailable: boolean;
  faceEnrollment: StaffFaceProfile | null;
  shiftStats: StaffShiftStats;
  recentShifts: StaffRecentShift[];
}

// ── Nhãn tiếng Việt ─────────────────────────────────────────────────────

export const ATTENDANCE_PHASE_LABELS: Record<AttendancePhase, string> = {
  Upcoming: 'Sắp tới',
  Open: 'Đang mở chấm công',
  Working: 'Đang làm',
  Finished: 'Đã xong',
  Absent: 'Vắng',
  MissingClockOut: 'Thiếu giờ ra',
};

export const FACE_CHECK_LABELS: Record<FaceCheck, string> = {
  NotChecked: 'Chưa kiểm tra',
  Matched: 'Khớp',
  Mismatch: 'Không khớp',
  LivenessFailed: 'Nghi ảnh giả',
  NotEnrolled: 'Chưa đăng ký',
  Unavailable: 'Không khả dụng',
};

export const ATTENDANCE_REVIEW_STATUS_LABELS: Record<AttendanceReviewStatus, string> = {
  AutoApproved: 'Tự duyệt',
  PendingReview: 'Chờ duyệt',
  Approved: 'Đã duyệt',
};

export const FACE_ENROLLMENT_STATUS_LABELS: Record<FaceEnrollmentStatus, string> = {
  PendingApproval: 'Chờ duyệt',
  Approved: 'Đã duyệt',
  Rejected: 'Từ chối',
  Revoked: 'Đã thu hồi',
};

export const ATTENDANCE_CHANGE_SOURCE_LABELS: Record<AttendanceChangeSource, string> = {
  ManagerEdit: 'Quản lý sửa',
  CorrectionApproved: 'Duyệt giải trình',
};

export const FACE_POSE_ISSUE_LABELS: Record<FacePoseIssue, string> = {
  FACE_NOT_FOUND: 'Không thấy khuôn mặt',
  MULTIPLE_FACES: 'Có nhiều khuôn mặt trong khung',
  FACE_TOO_SMALL: 'Đưa mặt lại gần hơn',
  FACE_TOO_DARK: 'Ra chỗ sáng hơn',
  FACE_TOO_BRIGHT: 'Tránh ánh sáng mạnh',
  FACE_BLURRY: 'Giữ yên, ảnh cần rõ hơn',
  INVALID_IMAGE: 'Ảnh không hợp lệ',
};
