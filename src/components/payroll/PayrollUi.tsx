import React, { useState } from 'react';
import { Field, Modal, Notice, PrimaryButton, SecondaryButton, SelectInput, TextArea, TextInput, Checkbox, DangerButton } from '@/components/admin/AdminUi';
import { toApiErrorInfo } from '@/components/admin/adminHelpers';
import {
  CONTRACT_LABELS,
  PERIOD_STATUS_LABELS,
  REQUEST_STATUS_LABELS,
  type ContractType,
  type PayGrade,
  type PayrollPeriodStatus,
  type Payslip,
  type PayslipLine,
  type RequestStatus,
  type SalaryProfile,
  type SalaryProfileFormValues,
} from '@/domain/entities/payroll.entity';
import { formatMoney } from '@/services/api/payroll.service';

// TODO(global-css): index.css forces dark text (#0b3b2c, !important) on every input and select, so they are unreadable
// on dark surfaces; fix it there (owned by the shared UI) and remove these wrappers.
/** Keeps the text of payroll inputs readable in the dark theme despite the global input colour. */
const readable = '![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)]';

/**
 * Chọn năm để xem danh sách ngày nghỉ (năm trước / năm sau). Chỉ để lọc danh sách, không liên quan đến ngày đang thêm.
 * @param label Tên của danh sách, dùng cho nhãn đọc màn hình.
 */
export const YearStepper: React.FC<{ year: number; onChange: (year: number) => void; label: string }> = ({ year, onChange, label }) => {
  const [draft, setDraft] = useState(String(year));
  const [shown, setShown] = useState(year);
  if (shown !== year) {
    // The year changed from outside (arrows, or adding a day of another year): show it in the box.
    setShown(year);
    setDraft(String(year));
  }
  const go = (next: number) => onChange(Math.min(MAX_YEAR, Math.max(MIN_YEAR, next)));
  const typed = (text: string) => {
    setDraft(text);
    const value = Number(text);
    if (/^\d{4}$/.test(text) && value >= MIN_YEAR && value <= MAX_YEAR) onChange(value);
  };
  return (
    <div className="flex items-center gap-1 text-xs" role="group" aria-label={`Năm của ${label}`}>
      <SecondaryButton className="!px-2 !py-1" aria-label="Năm trước" disabled={year <= MIN_YEAR} onClick={() => go(year - 1)}>
        ‹
      </SecondaryButton>
      <input
        aria-label="Năm đang xem"
        inputMode="numeric"
        maxLength={4}
        value={draft}
        onChange={(e) => typed(e.target.value.replace(/\D/g, ''))}
        onBlur={() => setDraft(String(year))}
        className="w-[4.5rem] rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] px-2 py-1 text-center font-bold tabular-nums ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)]"
      />
      <SecondaryButton className="!px-2 !py-1" aria-label="Năm sau" disabled={year >= MAX_YEAR} onClick={() => go(year + 1)}>
        ›
      </SecondaryButton>
    </div>
  );
};

/** Năm xem được (giới hạn của máy chủ). */
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;

/** Hôm nay theo giờ Việt Nam, dạng yyyy-MM-dd. */
export const vnToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

/**
 * Xếp ngày nghỉ cho dễ xử lý: các ngày sắp tới (từ hôm nay) lên trên theo thứ tự ngày, các ngày đã qua xuống dưới.
 * @param days Danh sách ngày nghỉ của một năm.
 * @param today Hôm nay (yyyy-MM-dd).
 * @returns Từng ngày kèm cờ đã qua và cờ là ngày đã qua đầu tiên (để chèn dòng "Đã qua").
 */
export const orderDaysOff = <T extends { date: string }>(days: T[], today = vnToday()) => {
  const byDate = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = byDate.filter((d) => d.date >= today);
  const past = byDate.filter((d) => d.date < today);
  return [
    ...upcoming.map((day) => ({ day, past: false, firstPast: false })),
    ...past.map((day, i) => ({ day, past: true, firstPast: i === 0 && upcoming.length > 0 })),
  ];
};

/**
 * Xếp đơn cho dễ xử lý: đơn còn chờ mình xử lý lên đầu (ngày gần nhất trước, vì gấp hơn), sau đó các đơn đã xong,
 * mới nhất trước.
 * @param items Các đơn.
 * @param isOpen Đơn còn chờ xử lý không.
 * @param dateOf Ngày của đơn (yyyy-MM-dd hoặc ISO), dùng để xếp.
 * @returns Bản sao đã xếp.
 */
export const pendingFirst = <T,>(items: readonly T[], isOpen: (item: T) => boolean, dateOf: (item: T) => string): T[] =>
  [...items].sort((a, b) => {
    const openA = isOpen(a);
    const openB = isOpen(b);
    if (openA !== openB) return openA ? -1 : 1;
    return openA ? dateOf(a).localeCompare(dateOf(b)) : dateOf(b).localeCompare(dateOf(a));
  });

/** Dòng ngăn giữa ngày sắp tới và ngày đã qua. */
export const PastDivider: React.FC = () => (
  <li className="bg-[var(--bg-surface-2)] px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Đã qua</li>
);

/** Năm của một ngày dạng yyyy-MM-dd. */
export const yearOf = (date: string) => Number(date.slice(0, 4));

/** Ngày 29/02 không có ở mọi năm nên không đặt lặp lại hằng năm được. */
export const isLeapDay = (date: string) => date.slice(5) === '02-29';

/**
 * Nhãn "Hằng năm" của ngày nghỉ lặp lại, kèm năm bắt đầu.
 * @param firstYear Năm bắt đầu lặp lại.
 */
export const YearlyTag: React.FC<{ firstYear?: number }> = ({ firstYear }) => (
  <span className="rounded-full border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-2 py-0.5 text-[10px] text-[var(--primary)]">
    Hằng năm{firstYear ? ` từ ${firstYear}` : ''}
  </span>
);

/** {@link TextInput} whose text follows the theme. */
export const ReadableInput: React.FC<React.ComponentProps<typeof TextInput>> = ({ className = '', ...props }) => (
  <TextInput {...props} className={`${readable} ${className}`} />
);

/** {@link TextArea} whose text follows the theme. */
export const ReadableTextArea: React.FC<React.ComponentProps<typeof TextArea>> = ({ className = '', ...props }) => (
  <TextArea {...props} className={`${readable} ${className}`} />
);

/** {@link SelectInput} whose text follows the theme. */
export const ReadableSelect: React.FC<React.ComponentProps<typeof SelectInput>> = ({ className = '', ...props }) => (
  <SelectInput {...props} className={`${readable} ${className}`} />
);

/** Bảng có khung, dùng chung cho các bảng lương / đơn từ. */
export const TableCard: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] overflow-hidden shadow-xs">
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full text-center border-collapse text-xs">
        <caption className="sr-only">{label}</caption>
        {children}
      </table>
    </div>
  </div>
);

export const headRow = 'border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-bold uppercase tracking-wider';
export const cell = 'py-2.5 px-3';

/** Ô trống khi chưa có dữ liệu. */
export const Empty: React.FC<{ text: string }> = ({ text }) => (
  <p className="p-6 rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-muted)]">{text}</p>
);

const tone: Record<string, string> = {
  Draft: 'bg-slate-500/15 text-[var(--text-main)]',
  Pending: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  Accepted: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  Approved: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  Finalized: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  Paid: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  Rejected: 'bg-red-500/15 text-red-700 dark:text-red-300',
  Declined: 'bg-red-500/15 text-red-700 dark:text-red-300',
  Cancelled: 'bg-slate-500/15 text-[var(--text-muted)]',
};

/** Nhãn trạng thái của bảng lương hoặc đơn. */
export const StatusBadge: React.FC<{ status: PayrollPeriodStatus | RequestStatus; kind?: 'period' | 'request' }> = ({ status, kind = 'request' }) => {
  const label =
    kind === 'period' ? PERIOD_STATUS_LABELS[status as PayrollPeriodStatus] : REQUEST_STATUS_LABELS[status as RequestStatus];
  return <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${tone[status]}`}>{label}</span>;
};

const GROUPS: { id: PayslipLine['group']; title: string }[] = [
  { id: 'Earning', title: 'Thu nhập' },
  { id: 'Deduction', title: 'Khấu trừ' },
  { id: 'EmployerCost', title: 'Doanh nghiệp đóng thêm (không trừ vào lương)' },
];

const lineDetail = (l: PayslipLine) => {
  if (l.quantity == null) return '';
  if (l.rate == null) return formatMoney(l.quantity);
  if (l.rate < 1 && l.group !== 'Earning') return `${formatMoney(l.quantity)} × ${(l.rate * 100).toLocaleString('vi-VN')}%`;
  return `${l.quantity.toLocaleString('vi-VN')} × ${formatMoney(l.rate)}`;
};

/** Phiếu lương theo Điều 95 BLLĐ: từng khoản thu nhập, làm thêm, làm đêm, khấu trừ. */
export const PayslipDetail: React.FC<{ payslip: Payslip }> = ({ payslip }) => {
  const { row } = payslip;
  return (
    <div className="flex flex-col gap-3 text-xs" aria-label={`Phiếu lương tháng ${payslip.month}/${payslip.year}`}>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1">
        <span className="text-[var(--text-muted)]">Nhân viên</span>
        <span className="font-semibold text-right">{row.staffName}</span>
        <span className="text-[var(--text-muted)]">Bậc lương · hợp đồng</span>
        <span className="text-right">
          {row.gradeTitle} · {CONTRACT_LABELS[row.contractType]}
        </span>
        <span className="text-[var(--text-muted)]">Ngày công tính lương</span>
        <span className="text-right tabular-nums">
          {row.paidDays.toLocaleString('vi-VN')} / {payslip.standardDays}
        </span>
      </div>
      {GROUPS.map((g) => {
        const lines = payslip.lines.filter((l) => l.group === g.id);
        if (lines.length === 0) return null;
        return (
          <div key={g.id}>
            <p className="font-bold mb-1">{g.title}</p>
            <ul className="flex flex-col divide-y divide-[var(--border-main)] rounded-xl border border-[var(--border-main)]">
              {lines.map((l) => (
                <li key={l.code} className="flex items-center justify-between gap-3 px-3 py-1.5">
                  <span>
                    {l.label}
                    {lineDetail(l) && <span className="block text-[11px] text-[var(--text-muted)] tabular-nums">{lineDetail(l)}</span>}
                  </span>
                  <span className="tabular-nums font-semibold whitespace-nowrap">{formatMoney(l.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {payslip.adjustmentNote && <p className="text-[var(--text-muted)]">Ghi chú: {payslip.adjustmentNote}</p>}
      <div className="flex items-center justify-between rounded-xl bg-[var(--bg-surface-2)] px-3 py-2 text-sm">
        <span className="font-bold">Thực nhận</span>
        <span className="font-bold tabular-nums">{formatMoney(row.net)}</span>
      </div>
    </div>
  );
};

/** Hộp thoại xem phiếu lương. */
export const PayslipDialog: React.FC<{ payslip: Payslip; onClose: () => void }> = ({ payslip, onClose }) => (
  <Modal title={`Phiếu lương tháng ${payslip.month}/${payslip.year}`} onClose={onClose} wide>
    <PayslipDetail payslip={payslip} />
  </Modal>
);

const emptyProfile = (grades: PayGrade[]): SalaryProfileFormValues => ({
  contractType: 'FullTime',
  payGradeId: grades[0]?.id ?? '',
  hourlyRate: 0,
  responsibilityAllowance: 0,
  mealAllowance: 730000,
  dependents: 0,
  longTermContract: true,
  employmentStartDate: new Date().toISOString().slice(0, 10),
});

/** Sửa hồ sơ lương: hợp đồng, bậc, phụ cấp, người phụ thuộc. */
export const SalaryProfileDialog: React.FC<{
  name: string;
  profile: SalaryProfile | null;
  grades: PayGrade[];
  onSave: (values: SalaryProfileFormValues) => Promise<unknown>;
  onClose: () => void;
}> = ({ name, profile, grades, onSave, onClose }) => {
  const [values, setValues] = useState<SalaryProfileFormValues>(() =>
    profile
      ? {
          contractType: profile.contractType,
          payGradeId: profile.payGradeId,
          hourlyRate: profile.hourlyRate,
          responsibilityAllowance: profile.responsibilityAllowance,
          mealAllowance: profile.mealAllowance,
          dependents: profile.dependents,
          longTermContract: profile.longTermContract,
          employmentStartDate: profile.employmentStartDate,
        }
      : emptyProfile(grades)
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hourly = values.contractType === 'PartTime' || values.contractType === 'Seasonal';
  const set = <K extends keyof SalaryProfileFormValues>(key: K, value: SalaryProfileFormValues[K]) => setValues((v) => ({ ...v, [key]: value }));
  const num = (v: string) => (v === '' ? 0 : Number(v));

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSave({ ...values, hourlyRate: hourly ? values.hourlyRate : 0 });
      onClose();
    } catch (e) {
      setError(toApiErrorInfo(e, 'Không lưu được hồ sơ lương.').message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Hồ sơ lương – ${name}`}
      onClose={onClose}
      footer={
        <>
          <SecondaryButton onClick={onClose}>Hủy</SecondaryButton>
          <PrimaryButton onClick={save} disabled={busy || !values.payGradeId}>
            Lưu
          </PrimaryButton>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {error && <Notice type="error" text={error} />}
        <Field label="Loại hợp đồng" htmlFor="sp-contract" required>
          <ReadableSelect id="sp-contract" value={values.contractType} onChange={(e) => set('contractType', e.target.value as ContractType)}>
            {(Object.keys(CONTRACT_LABELS) as ContractType[]).map((c) => (
              <option key={c} value={c}>
                {CONTRACT_LABELS[c]}
              </option>
            ))}
          </ReadableSelect>
        </Field>
        <Field label="Bậc lương" htmlFor="sp-grade" required>
          <ReadableSelect id="sp-grade" value={values.payGradeId} onChange={(e) => set('payGradeId', e.target.value)}>
            {grades.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title} – {formatMoney(g.monthlySalary)}
              </option>
            ))}
          </ReadableSelect>
        </Field>
        {hourly && (
          <Field label="Đơn giá giờ (đ)" htmlFor="sp-hourly" required hint="Không thấp hơn lương tối thiểu giờ của vùng.">
            <ReadableInput id="sp-hourly" type="number" min={0} value={values.hourlyRate} onChange={(e) => set('hourlyRate', num(e.target.value))} />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Phụ cấp trách nhiệm/tháng" htmlFor="sp-resp">
            <ReadableInput id="sp-resp" type="number" min={0} value={values.responsibilityAllowance} onChange={(e) => set('responsibilityAllowance', num(e.target.value))} />
          </Field>
          <Field label="Tiền ăn ca/tháng" htmlFor="sp-meal" hint="Miễn thuế tới 730.000 đ.">
            <ReadableInput id="sp-meal" type="number" min={0} value={values.mealAllowance} onChange={(e) => set('mealAllowance', num(e.target.value))} />
          </Field>
          <Field label="Người phụ thuộc" htmlFor="sp-dep" hint="Giảm trừ 6.200.000 đ/người.">
            <ReadableInput id="sp-dep" type="number" min={0} max={20} value={values.dependents} onChange={(e) => set('dependents', num(e.target.value))} />
          </Field>
          <Field label="Ngày bắt đầu làm" htmlFor="sp-start">
            <ReadableInput id="sp-start" type="date" value={values.employmentStartDate} onChange={(e) => set('employmentStartDate', e.target.value)} />
          </Field>
        </div>
        <Checkbox
          id="sp-long"
          label="Hợp đồng từ 3 tháng trở lên (thuế lũy tiến, không khấu trừ 10%)"
          checked={values.longTermContract}
          disabled={values.contractType === 'Seasonal'}
          onChange={(c) => set('longTermContract', c)}
        />
      </div>
    </Modal>
  );
};

/** Duyệt hoặc từ chối một đơn (từ chối phải có lý do). */
export const ReviewDialog: React.FC<{
  title: string;
  summary: React.ReactNode;
  approveLabel?: string;
  onReview: (approve: boolean, note: string) => Promise<unknown>;
  onClose: () => void;
}> = ({ title, summary, approveLabel = 'Duyệt', onReview, onClose }) => {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (approve: boolean) => {
    if (!approve && note.trim().length === 0) {
      setError('Vui lòng nhập lý do từ chối.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await onReview(approve, note.trim());
      onClose();
    } catch (e) {
      setError(toApiErrorInfo(e, 'Không xử lý được đơn.').message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <DangerButton onClick={() => submit(false)} disabled={busy}>
            Từ chối
          </DangerButton>
          <PrimaryButton onClick={() => submit(true)} disabled={busy}>
            {approveLabel}
          </PrimaryButton>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-xs">
        {summary}
        {error && <Notice type="error" text={error} />}
        <Field label="Ghi chú (bắt buộc khi từ chối)" htmlFor="review-note">
          <ReadableTextArea id="review-note" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
};

/** Giờ "HH:mm" theo giờ Việt Nam của một mốc ISO. */
export const vnTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

/** Ngày "dd/MM/yyyy" của chuỗi "yyyy-MM-dd". */
export const vnDate = (date: string) => {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
};
