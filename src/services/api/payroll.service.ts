import { workforceApiClient, ApiError, WORKFORCE_API_URL, type ApiResponse } from './apiClient';
import type {
  Holiday,
  LeaveImpact,
  LeaveOverview,
  LeaveReplacement,
  LeaveRequest,
  LeaveType,
  LotPayrollSetting,
  LotStaffPay,
  OvertimeRequest,
  OvertimeStatus,
  PayGrade,
  PayGradeFormValues,
  PayrollPeriod,
  PayrollPeriodSummary,
  PayrollRuleValues,
  Payslip,
  PayslipAdjustment,
  RequestStatus,
  RuleSet,
  SalaryProfile,
  SalaryProfileFormValues,
  ShiftSwap,
  SwapCandidate,
  WeekDay,
} from '@/domain/entities/payroll.entity';

const ADMIN = '/admin/payroll';
const STAFF = '/staff';
const lotPayroll = (lotId: string) => `/manager/parking-lots/${encodeURIComponent(lotId)}/payroll`;
const id = (value: string) => encodeURIComponent(value);

/** Lấy dữ liệu hoặc báo lỗi theo phong bì ApiResponse của nhóm. */
function unwrap<T>(res: ApiResponse<T>, fallback: string): T {
  if (res.success && res.data !== undefined && res.data !== null) return res.data;
  throw new ApiError(res.message || fallback, 400, res.errors, res.errorCode ?? undefined);
}

const query = (params: Record<string, string | number | boolean | null | undefined>) => {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return entries.length === 0 ? '' : `?${new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString()}`;
};

export interface DownloadedFile {
  blob: Blob;
  fileName: string;
}

/** Tải file CSV có xác thực (fetch thô vì apiClient chỉ đọc JSON). */
async function download(path: string, fallbackName: string): Promise<DownloadedFile> {
  const token = localStorage.getItem('spacein_access_token');
  const response = await fetch(`${WORKFORCE_API_URL.replace(/\/+$/, '')}${path}`, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(body?.message || `Lỗi máy chủ (${response.status})`, response.status, body?.errors, body?.errorCode ?? undefined);
  }

  const disposition = response.headers.get('Content-Disposition') ?? '';
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  return { blob: await response.blob(), fileName: match ? decodeURIComponent(match[1]) : fallbackName };
}

/**
 * Lương: quản lý bãi tự vận hành lương của bãi (thang lương, vùng, ngày nghỉ, bảng lương); admin chỉ quản lý tham số
 * luật và ngày lễ quốc gia; nhân viên xem phiếu lương và gửi đơn từ.
 */
export class PayrollService {
  // ── Chủ bãi ──────────────────────────────────────────────────────────────────────────────

  static async getLotSetting(lotId: string): Promise<LotPayrollSetting> {
    return unwrap(await workforceApiClient.get<LotPayrollSetting>(`${lotPayroll(lotId)}/settings`), 'Không tải được thiết lập lương của bãi.');
  }

  /** Quản lý bãi đổi vùng lương tối thiểu và ngày nghỉ hằng tuần của bãi (hệ thống ghi lại ai đổi). */
  static async saveLotSetting(lotId: string, region: number, weeklyRestDay: WeekDay): Promise<LotPayrollSetting> {
    return unwrap(
      await workforceApiClient.put<LotPayrollSetting>(`${lotPayroll(lotId)}/settings`, { region, weeklyRestDay }),
      'Không lưu được thiết lập lương của bãi.'
    );
  }

  /** Thang lương riêng của bãi (lần đầu, hệ thống chép thang mặc định cho bãi). */
  static async getGrades(lotId: string, includeInactive = false): Promise<PayGrade[]> {
    return unwrap(await workforceApiClient.get<PayGrade[]>(`${lotPayroll(lotId)}/grades${query({ includeInactive })}`), 'Không tải được bậc lương.');
  }

  static async saveGrade(lotId: string, values: PayGradeFormValues, gradeId?: string): Promise<PayGrade> {
    const res = gradeId
      ? await workforceApiClient.put<PayGrade>(`${lotPayroll(lotId)}/grades/${id(gradeId)}`, values)
      : await workforceApiClient.post<PayGrade>(`${lotPayroll(lotId)}/grades`, values);
    return unwrap(res, 'Không lưu được bậc lương.');
  }

  /** Ngày lễ quốc gia và ngày nghỉ riêng của bãi trong một năm. */
  static async getLotHolidays(lotId: string, year: number): Promise<Holiday[]> {
    return unwrap(await workforceApiClient.get<Holiday[]>(`${lotPayroll(lotId)}/holidays${query({ year })}`), 'Không tải được ngày nghỉ.');
  }

  static async addLotHoliday(lotId: string, date: string, name: string, repeatsYearly = false): Promise<Holiday> {
    return unwrap(await workforceApiClient.post<Holiday>(`${lotPayroll(lotId)}/holidays`, { date, name, repeatsYearly }), 'Không thêm được ngày nghỉ.');
  }

  static async deleteLotHoliday(lotId: string, holidayId: string): Promise<void> {
    await workforceApiClient.delete(`${lotPayroll(lotId)}/holidays/${id(holidayId)}`);
  }

  static async getLotProfiles(lotId: string): Promise<LotStaffPay[]> {
    return unwrap(await workforceApiClient.get<LotStaffPay[]>(`${lotPayroll(lotId)}/profiles`), 'Không tải được hồ sơ lương.');
  }

  static async saveLotProfile(lotId: string, staffUserId: string, values: SalaryProfileFormValues): Promise<SalaryProfile> {
    return unwrap(await workforceApiClient.put<SalaryProfile>(`${lotPayroll(lotId)}/profiles/${id(staffUserId)}`, values), 'Không lưu được hồ sơ lương.');
  }

  static async getLotPeriods(lotId: string): Promise<PayrollPeriodSummary[]> {
    return unwrap(await workforceApiClient.get<PayrollPeriodSummary[]>(`${lotPayroll(lotId)}/periods`), 'Không tải được bảng lương.');
  }

  static async createLotPeriod(lotId: string, year: number, month: number): Promise<PayrollPeriod> {
    return unwrap(await workforceApiClient.post<PayrollPeriod>(`${lotPayroll(lotId)}/periods`, { year, month }), 'Không tạo được bảng lương.');
  }

  static async getLotPeriod(lotId: string, periodId: string): Promise<PayrollPeriod> {
    return unwrap(await workforceApiClient.get<PayrollPeriod>(`${lotPayroll(lotId)}/periods/${id(periodId)}`), 'Không tải được bảng lương.');
  }

  static async getLotPayslip(lotId: string, periodId: string, payslipId: string): Promise<Payslip> {
    return unwrap(
      await workforceApiClient.get<Payslip>(`${lotPayroll(lotId)}/periods/${id(periodId)}/payslips/${id(payslipId)}`),
      'Không tải được phiếu lương.'
    );
  }

  static async recalculateLotPeriod(lotId: string, periodId: string): Promise<PayrollPeriod> {
    return unwrap(await workforceApiClient.post<PayrollPeriod>(`${lotPayroll(lotId)}/periods/${id(periodId)}/recalculate`, {}), 'Không tính lại được.');
  }

  static async adjustLotPayslip(lotId: string, periodId: string, payslipId: string, adjustment: PayslipAdjustment): Promise<PayrollPeriod> {
    return unwrap(
      await workforceApiClient.put<PayrollPeriod>(`${lotPayroll(lotId)}/periods/${id(periodId)}/payslips/${id(payslipId)}/adjustments`, adjustment),
      'Không lưu được điều chỉnh.'
    );
  }

  /** Quản lý bãi tự duyệt / mở lại / chốt / đánh dấu đã trả bảng lương của bãi mình. */
  static async changeLotPeriod(
    lotId: string,
    periodId: string,
    action: 'approve' | 'reopen' | 'finalize' | 'mark-paid',
    paidOn?: string
  ): Promise<PayrollPeriodSummary> {
    return unwrap(
      await workforceApiClient.post<PayrollPeriodSummary>(`${lotPayroll(lotId)}/periods/${id(periodId)}/${action}`, action === 'mark-paid' ? { paidOn } : {}),
      'Không cập nhật được bảng lương.'
    );
  }

  static downloadLotPeriod(lotId: string, periodId: string): Promise<DownloadedFile> {
    return download(`${lotPayroll(lotId)}/periods/${id(periodId)}/export.csv`, 'bang-luong.csv');
  }

  static async getLotOvertime(lotId: string, status?: OvertimeStatus): Promise<OvertimeRequest[]> {
    return unwrap(await workforceApiClient.get<OvertimeRequest[]>(`${lotPayroll(lotId)}/overtime${query({ status })}`), 'Không tải được đơn làm thêm giờ.');
  }

  static async reviewOvertime(lotId: string, requestId: string, approve: boolean, note?: string): Promise<OvertimeRequest> {
    return unwrap(
      await workforceApiClient.post<OvertimeRequest>(`${lotPayroll(lotId)}/overtime/${id(requestId)}/review`, { approve, note: note || null }),
      'Không xử lý được đơn làm thêm giờ.'
    );
  }

  static async getLotLeave(lotId: string, status?: RequestStatus): Promise<LeaveRequest[]> {
    return unwrap(await workforceApiClient.get<LeaveRequest[]>(`${lotPayroll(lotId)}/leave${query({ status })}`), 'Không tải được đơn nghỉ.');
  }

  /** Danh sách ca làm sẽ bị trống nếu duyệt đơn nghỉ phép. */
  static async getLeaveImpact(lotId: string, leaveId: string): Promise<LeaveImpact[]> {
    return unwrap(
      await workforceApiClient.get<LeaveImpact[]>(`${lotPayroll(lotId)}/leave/${id(leaveId)}/impact`),
      'Không tải được danh sách ca bị ảnh hưởng.'
    );
  }

  static async reviewLeave(
    lotId: string,
    requestId: string,
    approve: boolean,
    note?: string,
    replacements?: LeaveReplacement[]
  ): Promise<LeaveRequest> {
    const body: { approve: boolean; note: string | null; replacements?: LeaveReplacement[] } = {
      approve,
      note: note || null,
    };
    if (replacements && replacements.length > 0) {
      body.replacements = replacements;
    }
    return unwrap(
      await workforceApiClient.post<LeaveRequest>(`${lotPayroll(lotId)}/leave/${id(requestId)}/review`, body),
      'Không xử lý được đơn nghỉ.'
    );
  }

  static async getLotSwaps(lotId: string, status?: RequestStatus): Promise<ShiftSwap[]> {
    return unwrap(await workforceApiClient.get<ShiftSwap[]>(`${lotPayroll(lotId)}/swaps${query({ status })}`), 'Không tải được yêu cầu đổi ca.');
  }

  static async reviewSwap(lotId: string, requestId: string, approve: boolean, note?: string): Promise<ShiftSwap> {
    return unwrap(
      await workforceApiClient.post<ShiftSwap>(`${lotPayroll(lotId)}/swaps/${id(requestId)}/review`, { approve, note: note || null }),
      'Không xử lý được yêu cầu đổi ca.'
    );
  }

  // ── Admin ────────────────────────────────────────────────────────────────────────────────

  static async getRuleSets(): Promise<RuleSet[]> {
    return unwrap(await workforceApiClient.get<RuleSet[]>(`${ADMIN}/rule-sets`), 'Không tải được tham số luật.');
  }

  static async addRuleSet(values: PayrollRuleValues): Promise<RuleSet> {
    return unwrap(await workforceApiClient.post<RuleSet>(`${ADMIN}/rule-sets`, values), 'Không thêm được bộ tham số.');
  }

  static async getHolidays(year: number): Promise<Holiday[]> {
    return unwrap(await workforceApiClient.get<Holiday[]>(`${ADMIN}/holidays${query({ year })}`), 'Không tải được ngày lễ.');
  }

  static async addHoliday(date: string, name: string, repeatsYearly = false): Promise<Holiday> {
    return unwrap(await workforceApiClient.post<Holiday>(`${ADMIN}/holidays`, { date, name, repeatsYearly }), 'Không thêm được ngày lễ.');
  }

  static async deleteHoliday(holidayId: string): Promise<void> {
    await workforceApiClient.delete(`${ADMIN}/holidays/${id(holidayId)}`);
  }

  // ── Nhân viên ────────────────────────────────────────────────────────────────────────────

  static async getMyPayslips(): Promise<Payslip[]> {
    return unwrap(await workforceApiClient.get<Payslip[]>(`${STAFF}/payslips`), 'Không tải được phiếu lương.');
  }

  static async submitOvertime(assignmentId: string, startsAt: string, endsAt: string, reason: string): Promise<OvertimeRequest> {
    return unwrap(
      await workforceApiClient.post<OvertimeRequest>(`${STAFF}/overtime-requests`, { assignmentId, startsAt, endsAt, reason }),
      'Không gửi được đơn làm thêm giờ.'
    );
  }

  static async getMyOvertime(): Promise<OvertimeRequest[]> {
    return unwrap(await workforceApiClient.get<OvertimeRequest[]>(`${STAFF}/overtime-requests`), 'Không tải được đơn làm thêm giờ.');
  }

  static async submitLeave(type: LeaveType, fromDate: string, toDate: string, reason: string): Promise<LeaveRequest> {
    return unwrap(await workforceApiClient.post<LeaveRequest>(`${STAFF}/leave-requests`, { type, fromDate, toDate, reason }), 'Không gửi được đơn nghỉ.');
  }

  static async getMyLeave(year: number): Promise<LeaveOverview> {
    return unwrap(await workforceApiClient.get<LeaveOverview>(`${STAFF}/leave-requests${query({ year })}`), 'Không tải được ngày phép.');
  }

  static async cancelLeave(requestId: string): Promise<LeaveRequest> {
    return unwrap(await workforceApiClient.post<LeaveRequest>(`${STAFF}/leave-requests/${id(requestId)}/cancel`, {}), 'Không rút được đơn nghỉ.');
  }

  static async getSwapCandidates(): Promise<SwapCandidate[]> {
    return unwrap(await workforceApiClient.get<SwapCandidate[]>(`${STAFF}/shift-swaps/candidates`), 'Không tải được danh sách đồng nghiệp.');
  }

  static async createSwap(assignmentId: string, colleagueId: string, colleagueAssignmentId: string | null, message?: string): Promise<ShiftSwap> {
    return unwrap(
      await workforceApiClient.post<ShiftSwap>(`${STAFF}/shift-swaps`, { assignmentId, colleagueId, colleagueAssignmentId, message: message || null }),
      'Không gửi được yêu cầu đổi ca.'
    );
  }

  static async getMySwaps(): Promise<ShiftSwap[]> {
    return unwrap(await workforceApiClient.get<ShiftSwap[]>(`${STAFF}/shift-swaps`), 'Không tải được yêu cầu đổi ca.');
  }

  /** Đồng nghiệp nhận / từ chối, hoặc người gửi rút yêu cầu. */
  static async respondSwap(requestId: string, action: 'accept' | 'decline' | 'cancel'): Promise<ShiftSwap> {
    return unwrap(await workforceApiClient.post<ShiftSwap>(`${STAFF}/shift-swaps/${id(requestId)}/${action}`, {}), 'Không cập nhật được yêu cầu đổi ca.');
  }
}

/** Id người dùng đang đăng nhập (claim sub / nameidentifier của access token); null khi chưa đăng nhập. */
export const currentUserId = (): string | null => {
  const token = localStorage.getItem('spacein_access_token');
  const payload = token?.split('.')[1];
  if (!payload) return null;
  try {
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as Record<string, unknown>;
    const id = json.sub ?? json['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'];
    return typeof id === 'string' ? id : null;
  } catch {
    return null;
  }
};

/** Định dạng tiền đồng. */
export const formatMoney = (value: number) => `${Math.round(value).toLocaleString('vi-VN')} đ`;
