import { workforceApiClient, ApiError, WORKFORCE_API_URL } from './apiClient';
import type { PagedResult } from '@/domain/entities/parking-lot-management.entity';

/** Số dòng mỗi trang của các bảng quản lý ca. */
const SHIFT_PAGE_SIZE = 20;

const emptyPage = <T,>(page: number): PagedResult<T> => ({
  items: [],
  page,
  pageSize: SHIFT_PAGE_SIZE,
  totalCount: 0,
  totalPages: 0,
});
const pageParams = (page: number, pageSize = SHIFT_PAGE_SIZE) => ({ page: String(page), pageSize: String(pageSize) });
import type {
  AssignShiftsRequest,
  AttendanceChange,
  AttendanceLock,
  AttendanceRow,
  AttendanceSummaryRow,
  ClockRequest,
  Correction,
  CorrectionStatus,
  FaceChallenge,
  FaceEnrollmentInfo,
  FaceEnrollmentStatus,
  FacePoseCheck,
  LotPosition,
  LotPositionFormValues,
  LotSchedule,
  ManagerStaffProfile,
  ReplacementCandidate,
  Shift,
  ShiftAssignment,
  ShiftFormValues,
} from '@/domain/entities/shift.entity';

/** Bộ lọc trạng thái bảng chấm công của quản lý (spec §5). */
export type AttendanceStatusFilter = 'all' | 'pending' | 'late' | 'absent' | 'missing';

export interface AttendanceQuery {
  /** "yyyy-MM-dd" (giờ VN), tối đa 31 ngày */
  from?: string;
  to?: string;
  status?: AttendanceStatusFilter;
}

export interface EditAttendanceRequest {
  /** ISO UTC; bỏ trống = giữ nguyên */
  clockInAt?: string | null;
  clockOutAt?: string | null;
  /** Bắt buộc, 5–500 ký tự */
  reason: string;
}

export interface SubmitCorrectionRequest {
  requestedClockIn?: string | null;
  requestedClockOut?: string | null;
  /** 5–500 ký tự */
  reason: string;
}

export interface ApproveAttendancesResult {
  approved: number;
  skipped: number;
}

/** File CSV tải về kèm tên file lấy từ Content-Disposition. */
export interface DownloadedFile {
  blob: Blob;
  fileName: string;
}

/** Prefix route quản lý bãi của Shift Manager. */
const MANAGER_LOTS = '/manager/parking-lots';
/** Prefix route nhân viên. */
const STAFF = '/staff';

const lotUrl = (lotId: string) => `${MANAGER_LOTS}/${encodeURIComponent(lotId)}`;
const attendanceUrl = (lotId: string) => `${lotUrl(lotId)}/attendance`;
const enrollmentUrl = (lotId: string) => `${lotUrl(lotId)}/face-enrollments`;

/** Ghép query string, bỏ qua giá trị rỗng/undefined. */
const buildQuery = (params: Record<string, string | undefined>): string => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') query.set(key, value);
  });
  const queryStr = query.toString();
  return queryStr ? `?${queryStr}` : '';
};

/** Đọc tên file từ Content-Disposition (hỗ trợ cả filename* UTF-8). */
const fileNameFromDisposition = (disposition: string | null): string | null => {
  if (!disposition) return null;
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  if (encoded?.[1]) {
    try {
      return decodeURIComponent(encoded[1].trim());
    } catch {
      return null;
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(disposition);
  return plain?.[1]?.trim() || null;
};

/** Lỗi rỗng khi thiếu dữ liệu kiểm tra tư thế (không nên xảy ra). */
const EMPTY_POSE_CHECK: FacePoseCheck = {
  faceFound: false,
  issue: null,
  yaw: null,
  frontal: false,
  box: null,
  imageWidth: 0,
  imageHeight: 0,
};

/**
 * Service Shift Manager: ca làm, lịch phân công, chấm công và khuôn mặt.
 * Backend: SmartParking.Parking.API – manager `/api/v1/manager/parking-lots/{lotId}/...`, staff `/api/v1/staff/...`.
 * Lỗi được ném ra (ApiError: message tiếng Việt + errorCode) để trang xử lý theo mã lỗi.
 */
export class ShiftService {
  // ==========================================
  // 3. QUẢN LÝ – CA LÀM & LỊCH PHÂN CÔNG
  // ==========================================

  /** Danh sách ca của bãi, sắp theo giờ bắt đầu; gồm cả ca đã ngưng khi includeInactive = true. */
  static async getShifts(lotId: string, includeInactive = false): Promise<Shift[]> {
    const res = await workforceApiClient.get<Shift[]>(
      `${lotUrl(lotId)}/shifts?includeInactive=${includeInactive}`
    );
    return res.data ?? [];
  }

  /** Tạo ca mới cho bãi (tên không trùng ca đang hoạt động, thời lượng 1–16 giờ, nghỉ < thời lượng). */
  static async createShift(lotId: string, values: ShiftFormValues): Promise<Shift | null> {
    const res = await workforceApiClient.post<Shift>(`${lotUrl(lotId)}/shifts`, values);
    return res.data ?? null;
  }

  /** Sửa ca; đổi giờ không dịch các phân công đã có (phân công giữ giờ snapshot). */
  static async updateShift(lotId: string, shiftId: string, values: ShiftFormValues): Promise<Shift | null> {
    const res = await workforceApiClient.put<Shift>(
      `${lotUrl(lotId)}/shifts/${encodeURIComponent(shiftId)}`,
      values
    );
    return res.data ?? null;
  }

  /** Vị trí làm việc của bãi theo thứ tự hiển thị; gồm cả vị trí đã ngừng khi includeInactive = true. */
  static async getPositions(lotId: string, includeInactive = false): Promise<LotPosition[]> {
    const res = await workforceApiClient.get<LotPosition[]>(
      `${lotUrl(lotId)}/positions?includeInactive=${includeInactive}`
    );
    return res.data ?? [];
  }

  /** Thêm vị trí làm việc (tên không trùng trong bãi). */
  static async createPosition(lotId: string, values: Omit<LotPositionFormValues, 'isActive'>): Promise<LotPosition | null> {
    const res = await workforceApiClient.post<LotPosition>(`${lotUrl(lotId)}/positions`, values);
    return res.data ?? null;
  }

  /** Đổi tên / thứ tự, ngừng dùng hoặc dùng lại vị trí; phân công cũ giữ tên cũ. */
  static async updatePosition(lotId: string, positionId: string, values: LotPositionFormValues): Promise<LotPosition | null> {
    const res = await workforceApiClient.put<LotPosition>(
      `${lotUrl(lotId)}/positions/${encodeURIComponent(positionId)}`,
      values
    );
    return res.data ?? null;
  }

  /** Ngừng dùng vị trí (không xoá, để giữ lịch sử phân công). */
  static async deactivatePosition(lotId: string, positionId: string): Promise<void> {
    await workforceApiClient.delete(`${lotUrl(lotId)}/positions/${encodeURIComponent(positionId)}`);
  }

  /** Ngưng hoạt động ca (không xóa); ca đã ngưng không phân công được nữa. */
  static async deactivateShift(lotId: string, shiftId: string): Promise<void> {
    await workforceApiClient.delete(`${lotUrl(lotId)}/shifts/${encodeURIComponent(shiftId)}`);
  }

  /** Lịch phân công trong khoảng from–to (≤ 31 ngày); bỏ trống = tuần hiện tại (T2–CN, giờ VN). */
  static async getSchedule(lotId: string, from?: string, to?: string): Promise<LotSchedule> {
    const res = await workforceApiClient.get<LotSchedule>(
      `${lotUrl(lotId)}/schedule${buildQuery({ from, to })}`
    );
    if (!res.data) return { from: from ?? '', to: to ?? '', staff: [], assignments: [], vacancies: [] };
    return { ...res.data, vacancies: res.data.vacancies ?? [] };
  }

  /** Phân công một nhân viên vào một ca cho nhiều ngày (all-or-nothing). */
  static async assignShifts(lotId: string, request: AssignShiftsRequest): Promise<ShiftAssignment[]> {
    const res = await workforceApiClient.post<ShiftAssignment[]>(`${lotUrl(lotId)}/schedule`, request);
    return res.data ?? [];
  }

  /** Danh sách ứng viên có thể thay thế cho một phân công chưa bắt đầu. */
  static async getReplacements(lotId: string, assignmentId: string): Promise<ReplacementCandidate[]> {
    const res = await workforceApiClient.get<ReplacementCandidate[]>(
      `${lotUrl(lotId)}/schedule/${encodeURIComponent(assignmentId)}/replacements`
    );
    return res.data ?? [];
  }

  /** Đổi nhân viên trực cho một phân công chưa bắt đầu kèm lý do. */
  static async replaceStaff(
    lotId: string,
    assignmentId: string,
    staffUserId: string,
    reason: string
  ): Promise<ShiftAssignment | null> {
    const res = await workforceApiClient.post<ShiftAssignment>(
      `${lotUrl(lotId)}/schedule/${encodeURIComponent(assignmentId)}/replace`,
      { staffUserId, reason }
    );
    return res.data ?? null;
  }

  /** Bỏ một phân công; truyền keepVacancy = true để giữ ô trống tìm người thay. */
  static async removeAssignment(lotId: string, assignmentId: string, keepVacancy = false): Promise<void> {
    const query = keepVacancy ? '?keepVacancy=true' : '';
    await workforceApiClient.delete(`${lotUrl(lotId)}/schedule/${encodeURIComponent(assignmentId)}${query}`);
  }

  /** Danh sách ứng viên có thể xếp vào một ca trống. */
  static async getVacancyCandidates(lotId: string, vacancyId: string): Promise<ReplacementCandidate[]> {
    const res = await workforceApiClient.get<ReplacementCandidate[]>(
      `${lotUrl(lotId)}/schedule/vacancies/${encodeURIComponent(vacancyId)}/candidates`
    );
    return res.data ?? [];
  }

  /** Xếp một nhân viên vào ca trống. */
  static async fillVacancy(lotId: string, vacancyId: string, staffUserId: string): Promise<ShiftAssignment | null> {
    const res = await workforceApiClient.post<ShiftAssignment>(
      `${lotUrl(lotId)}/schedule/vacancies/${encodeURIComponent(vacancyId)}/fill`,
      { staffUserId }
    );
    return res.data ?? null;
  }

  /** Đóng ca trống khi không cần tìm người thay. */
  static async dismissVacancy(lotId: string, vacancyId: string): Promise<void> {
    await workforceApiClient.delete(`${lotUrl(lotId)}/schedule/vacancies/${encodeURIComponent(vacancyId)}`);
  }

  // ==========================================
  // 4. NHÂN VIÊN – CA CỦA TÔI & CHẤM CÔNG
  // ==========================================

  /** Ca của tôi trong khoảng from–to (≤ 31 ngày); bỏ trống = hôm qua … 7 ngày tới. */
  static async getMyShifts(from?: string, to?: string): Promise<ShiftAssignment[]> {
    const res = await workforceApiClient.get<ShiftAssignment[]>(`${STAFF}/shifts${buildQuery({ from, to })}`);
    return res.data ?? [];
  }

  /** Ca đang mở chấm công hoặc tôi đang làm; null khi không có. */
  static async getCurrentShift(): Promise<ShiftAssignment | null> {
    const res = await workforceApiClient.get<ShiftAssignment>(`${STAFF}/shifts/current`);
    return res.data ?? null;
  }

  /** Vào ca: gửi vị trí (tùy chọn) + ảnh khuôn mặt (tùy chọn) + thử thách quay đầu. */
  static async clockIn(assignmentId: string, request: ClockRequest = {}): Promise<ShiftAssignment | null> {
    const res = await workforceApiClient.post<ShiftAssignment>(
      `${STAFF}/shifts/${encodeURIComponent(assignmentId)}/clock-in`,
      request
    );
    return res.data ?? null;
  }

  /** Kết thúc ca: cùng body với vào ca; muộn nhất EndsAt + 2 giờ, quá hạn phải gửi giải trình. */
  static async clockOut(assignmentId: string, request: ClockRequest = {}): Promise<ShiftAssignment | null> {
    const res = await workforceApiClient.post<ShiftAssignment>(
      `${STAFF}/shifts/${encodeURIComponent(assignmentId)}/clock-out`,
      request
    );
    return res.data ?? null;
  }

  /** Thử thách quay đầu ngẫu nhiên (turnLeft / turnRight) để hiển thị trước khi chụp. */
  static async getFaceChallenge(): Promise<FaceChallenge> {
    const res = await workforceApiClient.get<{ challenge: FaceChallenge }>(`${STAFF}/face-challenge`);
    return res.data?.challenge ?? 'turnLeft';
  }

  /** Gửi giải trình giờ vào/ra cho một ca đã qua hoặc đang diễn ra. */
  static async submitCorrection(
    assignmentId: string,
    request: SubmitCorrectionRequest
  ): Promise<Correction | null> {
    const res = await workforceApiClient.post<Correction>(
      `${STAFF}/shifts/${encodeURIComponent(assignmentId)}/corrections`,
      request
    );
    return res.data ?? null;
  }

  /** Lịch sử chấm công của tôi (các ca đã kết thúc) kèm số phút làm việc / ban đêm. */
  static async getMyAttendance(from?: string, to?: string): Promise<ShiftAssignment[]> {
    const res = await workforceApiClient.get<ShiftAssignment[]>(`${STAFF}/attendance${buildQuery({ from, to })}`);
    return res.data ?? [];
  }

  // ==========================================
  // 5. QUẢN LÝ – BẢNG CHẤM CÔNG, GIẢI TRÌNH, TỔNG HỢP, CHỐT KỲ
  // ==========================================

  /** Bảng chấm công của bãi theo khoảng ngày (≤ 31 ngày) và bộ lọc trạng thái. */
  static async getAttendance(lotId: string, query: AttendanceQuery = {}, page = 1, pageSize = SHIFT_PAGE_SIZE): Promise<PagedResult<AttendanceRow>> {
    const res = await workforceApiClient.get<PagedResult<AttendanceRow>>(
      `${attendanceUrl(lotId)}${buildQuery({ from: query.from, to: query.to, status: query.status, ...pageParams(page, pageSize) })}`
    );
    return res.data ?? emptyPage(page);
  }

  /** Quản lý sửa giờ chấm công (tạo dòng chấm công nếu chưa có) kèm lý do bắt buộc. */
  static async editAttendance(
    lotId: string,
    assignmentId: string,
    request: EditAttendanceRequest
  ): Promise<AttendanceRow | null> {
    const res = await workforceApiClient.patch<AttendanceRow>(
      `${attendanceUrl(lotId)}/${encodeURIComponent(assignmentId)}`,
      request
    );
    return res.data ?? null;
  }

  /** Lịch sử các lần sửa giờ của một phân công. */
  static async getAttendanceHistory(lotId: string, assignmentId: string): Promise<AttendanceChange[]> {
    const res = await workforceApiClient.get<AttendanceChange[]>(
      `${attendanceUrl(lotId)}/${encodeURIComponent(assignmentId)}/history`
    );
    return res.data ?? [];
  }

  /** Duyệt hàng loạt dòng chấm công (bỏ qua dòng chưa chấm công hoặc đã chốt kỳ). */
  static async approveAttendance(
    lotId: string,
    assignmentIds: string[],
    note?: string
  ): Promise<ApproveAttendancesResult> {
    const res = await workforceApiClient.post<ApproveAttendancesResult>(`${attendanceUrl(lotId)}/approve`, {
      assignmentIds,
      note,
    });
    return { approved: res.data?.approved ?? 0, skipped: res.data?.skipped ?? 0 };
  }

  /** Danh sách giải trình của bãi (mặc định chỉ các giải trình đang chờ). */
  static async getCorrections(
    lotId: string,
    status: CorrectionStatus = 'Pending',
    page = 1,
    pageSize = SHIFT_PAGE_SIZE
  ): Promise<PagedResult<Correction>> {
    const res = await workforceApiClient.get<PagedResult<Correction>>(
      `${attendanceUrl(lotId)}/corrections${buildQuery({ status, ...pageParams(page, pageSize) })}`
    );
    return res.data ?? emptyPage(page);
  }

  /** Duyệt giải trình: áp giờ yêu cầu, ghi lịch sử sửa và đặt chấm công thành Đã duyệt. */
  static async approveCorrection(lotId: string, correctionId: string, note?: string): Promise<Correction | null> {
    const res = await workforceApiClient.post<Correction>(
      `${attendanceUrl(lotId)}/corrections/${encodeURIComponent(correctionId)}/approve`,
      { note }
    );
    return res.data ?? null;
  }

  /** Từ chối giải trình; lý do bắt buộc. */
  static async rejectCorrection(lotId: string, correctionId: string, note: string): Promise<Correction | null> {
    const res = await workforceApiClient.post<Correction>(
      `${attendanceUrl(lotId)}/corrections/${encodeURIComponent(correctionId)}/reject`,
      { note }
    );
    return res.data ?? null;
  }

  /** Tổng hợp công theo nhân viên trong khoảng ngày. */
  static async getSummary(lotId: string, from: string, to: string): Promise<AttendanceSummaryRow[]> {
    const res = await workforceApiClient.get<AttendanceSummaryRow[]>(
      `${attendanceUrl(lotId)}/summary${buildQuery({ from, to })}`
    );
    return res.data ?? [];
  }

  /** Tải bảng tổng hợp công dạng CSV (UTF-8 BOM) kèm tên file từ Content-Disposition. */
  static async downloadSummaryCsv(lotId: string, from: string, to: string): Promise<DownloadedFile> {
    const token =
      typeof window !== 'undefined' ? localStorage.getItem('spacein_access_token') : null;
    const baseUrl = WORKFORCE_API_URL.replace(/\/+$/, '');
    const url = `${baseUrl}${attendanceUrl(lotId)}/summary.csv${buildQuery({ from, to })}`;

    const response = await fetch(url, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new ApiError(
        body?.message || `Lỗi máy chủ (${response.status})`,
        response.status,
        body?.errors,
        body?.errorCode ?? undefined
      );
    }

    const blob = await response.blob();
    const fileName =
      fileNameFromDisposition(response.headers.get('Content-Disposition')) ??
      `cham-cong-${from}-${to}.csv`;
    return { blob, fileName };
  }

  /** Chốt kỳ công: từ ngày `from` đến `to` (≤ 62 ngày) không sửa được nữa. */
  static async lockPeriod(lotId: string, from: string, to: string): Promise<AttendanceLock | null> {
    const res = await workforceApiClient.post<AttendanceLock>(`${attendanceUrl(lotId)}/locks`, { from, to });
    return res.data ?? null;
  }

  /** Các kỳ công đã chốt của bãi. */
  static async getLocks(lotId: string): Promise<AttendanceLock[]> {
    const res = await workforceApiClient.get<AttendanceLock[]>(`${attendanceUrl(lotId)}/locks`);
    return res.data ?? [];
  }

  // ==========================================
  // 6. KHUÔN MẶT – KIỂM TRA TƯ THẾ, ĐĂNG KÝ, DUYỆT
  // ==========================================

  /** Kiểm tra tư thế khuôn mặt cho luồng chụp có hướng dẫn (~4 lần/giây, không lưu ảnh). */
  static async checkFacePose(image: string): Promise<FacePoseCheck> {
    const res = await workforceApiClient.post<FacePoseCheck>(`${STAFF}/face/check`, { image });
    return res.data ?? EMPTY_POSE_CHECK;
  }

  /** Trạng thái đăng ký khuôn mặt của tôi; null khi chưa từng đăng ký. */
  static async getMyFace(): Promise<FaceEnrollmentInfo | null> {
    const res = await workforceApiClient.get<FaceEnrollmentInfo>(`${STAFF}/face`);
    return res.data ?? null;
  }

  /** Gửi đăng ký khuôn mặt (3 ảnh thẳng + 2 ảnh quay đầu) kèm đồng ý xử lý dữ liệu sinh trắc học. */
  static async enrollFace(
    images: string[],
    challenge: FaceChallenge,
    consent = true
  ): Promise<FaceEnrollmentInfo | null> {
    const res = await workforceApiClient.post<FaceEnrollmentInfo>(`${STAFF}/face`, {
      images,
      challenge,
      consent,
    });
    return res.data ?? null;
  }

  /** Thu hồi đồng ý đăng ký khuôn mặt (xóa template trên server). */
  static async withdrawFace(): Promise<void> {
    await workforceApiClient.delete(`${STAFF}/face`);
  }

  /** Danh sách đăng ký khuôn mặt của nhân viên trực bãi (mặc định chỉ các hồ sơ chờ duyệt). */
  static async getFaceEnrollments(
    lotId: string,
    status: FaceEnrollmentStatus = 'PendingApproval',
    page = 1,
    pageSize = SHIFT_PAGE_SIZE
  ): Promise<PagedResult<FaceEnrollmentInfo>> {
    const res = await workforceApiClient.get<PagedResult<FaceEnrollmentInfo>>(
      `${enrollmentUrl(lotId)}${buildQuery({ status, ...pageParams(page, pageSize) })}`
    );
    return res.data ?? emptyPage(page);
  }

  /** Duyệt đăng ký khuôn mặt của nhân viên. */
  static async approveFaceEnrollment(lotId: string, enrollmentId: string): Promise<FaceEnrollmentInfo | null> {
    const res = await workforceApiClient.post<FaceEnrollmentInfo>(
      `${enrollmentUrl(lotId)}/${encodeURIComponent(enrollmentId)}/approve`
    );
    return res.data ?? null;
  }

  /** Từ chối đăng ký khuôn mặt; lý do bắt buộc. */
  static async rejectFaceEnrollment(
    lotId: string,
    enrollmentId: string,
    reason: string
  ): Promise<FaceEnrollmentInfo | null> {
    const res = await workforceApiClient.post<FaceEnrollmentInfo>(
      `${enrollmentUrl(lotId)}/${encodeURIComponent(enrollmentId)}/reject`,
      { reason }
    );
    return res.data ?? null;
  }

  /** Hồ sơ chi tiết nhân viên tại bãi cho quản lý (thông tin tài khoản, ảnh khuôn mặt, thống kê ca trực). */
  static async getManagerStaffProfile(lotId: string, staffUserId: string): Promise<ManagerStaffProfile | null> {
    const res = await workforceApiClient.get<ManagerStaffProfile>(
      `${lotUrl(lotId)}/shifts/staff/${encodeURIComponent(staffUserId)}/profile`
    );
    return res.data ?? null;
  }
}
