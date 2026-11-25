/** Loại hợp đồng lao động (quyết định cách tính lương, bảo hiểm, thuế). */
export type ContractType = 'FullTime' | 'PartTime' | 'Probation' | 'Seasonal';

export type PayGradeCategory = 'Staff' | 'ShiftLead';

export type PayrollPeriodStatus = 'Draft' | 'Approved' | 'Finalized' | 'Paid';

export type OvertimeStatus = 'Pending' | 'Approved' | 'Rejected';

export type RequestStatus = 'Pending' | 'Accepted' | 'Approved' | 'Rejected' | 'Declined' | 'Cancelled';

export type LeaveType = 'Annual' | 'Marriage' | 'ChildMarriage' | 'Bereavement' | 'Sick' | 'Unpaid';

export type WeekDay = 'Sunday' | 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';

/** Bộ tham số luật (có ngày hiệu lực, không sửa – luật đổi thì thêm bộ mới). */
export interface PayrollRuleValues {
  effectiveFrom: string;
  note: string | null;
  minimumWageRegion1: number;
  minimumWageRegion2: number;
  minimumWageRegion3: number;
  minimumWageRegion4: number;
  minimumHourlyRegion1: number;
  minimumHourlyRegion2: number;
  minimumHourlyRegion3: number;
  minimumHourlyRegion4: number;
  referenceWage: number;
  insuranceCapMultiplier: number;
  unemploymentCapMultiplier: number;
  employeeSocialRate: number;
  employeeHealthRate: number;
  employeeUnemploymentRate: number;
  employerSocialRate: number;
  employerHealthRate: number;
  employerUnemploymentRate: number;
  unionFeeRate: number;
  personalDeduction: number;
  dependentDeduction: number;
  taxBracketLimit1: number;
  taxBracketLimit2: number;
  taxBracketLimit3: number;
  taxBracketLimit4: number;
  taxRate1: number;
  taxRate2: number;
  taxRate3: number;
  taxRate4: number;
  taxRate5: number;
  flatTaxRate: number;
  flatTaxThreshold: number;
  overtimeNormalRate: number;
  overtimeRestDayRate: number;
  overtimeHolidayRate: number;
  nightPremiumRate: number;
  nightOvertimeExtraRate: number;
  probationRate: number;
  mealTaxExemptCap: number;
}

export interface RuleSet {
  id: string;
  values: PayrollRuleValues;
  createdAt: string;
}

export interface PayGrade {
  id: string;
  code: string;
  title: string;
  category: PayGradeCategory;
  level: number;
  monthlySalary: number;
  positionAllowance: number;
  isActive: boolean;
}

export type PayGradeFormValues = Omit<PayGrade, 'id'>;

export interface Holiday {
  id: string;
  date: string;
  name: string;
  /** Ngày nghỉ riêng của bãi (quản lý bãi xoá được); false là ngày lễ quốc gia. */
  isLotDay?: boolean;
  /** Lặp lại cùng ngày tháng mỗi năm, bắt đầu từ {@link firstYear}; `date` là ngày rơi vào năm đang xem. */
  repeatsYearly?: boolean;
  /** Năm bắt đầu của ngày lặp lại hằng năm. */
  firstYear?: number;
}

export interface LotPayrollSetting {
  parkingLotId: string;
  region: number;
  weeklyRestDay: WeekDay;
  isDefault: boolean;
  /** Ai đổi vùng / ngày nghỉ lần cuối (null khi hệ thống đặt). */
  updatedBy?: string | null;
  updatedByName?: string | null;
  updatedAt?: string | null;
}

export interface SalaryProfile {
  staffUserId: string;
  fullName: string | null;
  contractType: ContractType;
  payGradeId: string;
  gradeTitle: string;
  monthlySalary: number;
  hourlyRate: number;
  responsibilityAllowance: number;
  mealAllowance: number;
  dependents: number;
  longTermContract: boolean;
  employmentStartDate: string;
  updatedAt: string;
}

export interface SalaryProfileFormValues {
  contractType: ContractType;
  payGradeId: string;
  hourlyRate: number;
  responsibilityAllowance: number;
  mealAllowance: number;
  dependents: number;
  longTermContract: boolean;
  employmentStartDate: string;
}

export interface LotStaffPay {
  staffUserId: string;
  fullName: string | null;
  profile: SalaryProfile | null;
}

export interface PayrollPeriodSummary {
  id: string;
  parkingLotId: string;
  year: number;
  month: number;
  status: PayrollPeriodStatus;
  standardDays: number;
  calculatedAt: string;
  approvedAt: string | null;
  finalizedAt: string | null;
  paidOn: string | null;
}

export interface PayslipRow {
  id: string;
  staffUserId: string;
  staffName: string;
  gradeTitle: string;
  contractType: ContractType;
  paidDays: number;
  premiumHours: number;
  gross: number;
  employeeInsurance: number;
  tax: number;
  bonus: number;
  advance: number;
  deduction: number;
  net: number;
  employerCost: number;
}

export interface PayrollPeriod {
  period: PayrollPeriodSummary;
  payslips: PayslipRow[];
  missingProfiles: { staffUserId: string; fullName: string | null }[];
  totalGross: number;
  totalNet: number;
  totalEmployerCost: number;
}

export interface PayslipLine {
  code: string;
  label: string;
  group: 'Earning' | 'Deduction' | 'EmployerCost';
  quantity: number | null;
  rate: number | null;
  amount: number;
}

export interface Payslip {
  row: PayslipRow;
  periodId: string;
  year: number;
  month: number;
  status: PayrollPeriodStatus;
  standardDays: number;
  taxableIncome: number;
  assessableIncome: number;
  adjustmentNote: string | null;
  lines: PayslipLine[];
}

export interface PayslipAdjustment {
  bonus: number;
  advance: number;
  deduction: number;
  note?: string | null;
}

export interface OvertimeRequest {
  id: string;
  assignmentId: string;
  staffUserId: string;
  staffName: string | null;
  workDate: string;
  startsAt: string;
  endsAt: string;
  minutes: number;
  reason: string;
  status: OvertimeStatus;
  reviewNote: string | null;
  createdAt: string;
}

export interface LeaveRequest {
  id: string;
  staffUserId: string;
  staffName: string | null;
  type: LeaveType;
  isPaid: boolean;
  fromDate: string;
  toDate: string;
  days: number;
  reason: string;
  status: RequestStatus;
  reviewNote: string | null;
  createdAt: string;
}

/** Ca làm sẽ bị trống nếu duyệt đơn nghỉ phép. */
export interface LeaveImpact {
  assignmentId: string;
  shiftId: string;
  shiftName: string;
  /** "yyyy-MM-dd" */
  workDate: string;
  startsAt: string;
  endsAt: string;
  positionName: string;
}

/** Người thay thế được chọn khi duyệt đơn nghỉ phép. */
export interface LeaveReplacement {
  assignmentId: string;
  staffUserId: string;
}

export interface LeaveOverview {
  year: number;
  entitlement: number;
  used: number;
  pending: number;
  remaining: number;
  requests: LeaveRequest[];
}

export interface SwapShift {
  assignmentId: string;
  shiftName: string;
  workDate: string;
  startsAt: string;
  endsAt: string;
}

export interface ShiftSwap {
  id: string;
  requesterId: string;
  requesterName: string | null;
  requesterShift: SwapShift | null;
  colleagueId: string;
  colleagueName: string | null;
  colleagueShift: SwapShift | null;
  message: string;
  status: RequestStatus;
  reviewNote: string | null;
  createdAt: string;
}

export interface SwapCandidate {
  staffUserId: string;
  fullName: string | null;
  shifts: SwapShift[];
}

/** Nhãn tiếng Việt. */
export const CONTRACT_LABELS: Record<ContractType, string> = {
  FullTime: 'Toàn thời gian',
  PartTime: 'Bán thời gian',
  Probation: 'Thử việc',
  Seasonal: 'Thời vụ',
};

export const PERIOD_STATUS_LABELS: Record<PayrollPeriodStatus, string> = {
  Draft: 'Nháp',
  Approved: 'Đã duyệt',
  Finalized: 'Đã chốt',
  Paid: 'Đã trả',
};

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  Pending: 'Chờ xử lý',
  Accepted: 'Đồng nghiệp đã nhận',
  Approved: 'Đã duyệt',
  Rejected: 'Từ chối',
  Declined: 'Đồng nghiệp từ chối',
  Cancelled: 'Đã rút',
};

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  Annual: 'Phép năm',
  Marriage: 'Kết hôn (3 ngày)',
  ChildMarriage: 'Con kết hôn (1 ngày)',
  Bereavement: 'Tang (3 ngày)',
  Sick: 'Ốm (BHXH chi trả)',
  Unpaid: 'Không lương',
};

export const WEEKDAY_LABELS: Record<WeekDay, string> = {
  Sunday: 'Chủ nhật',
  Monday: 'Thứ Hai',
  Tuesday: 'Thứ Ba',
  Wednesday: 'Thứ Tư',
  Thursday: 'Thứ Năm',
  Friday: 'Thứ Sáu',
  Saturday: 'Thứ Bảy',
};

export const CATEGORY_LABELS: Record<PayGradeCategory, string> = {
  Staff: 'Nhân viên',
  ShiftLead: 'Trưởng ca',
};
