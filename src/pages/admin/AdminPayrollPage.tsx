import React, { useEffect, useState } from 'react';
import { BadgeDollarSign, CalendarDays, Gavel, Layers, MapPinned, Users } from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import { DangerButton, Field, Modal, Notice, PrimaryButton, SecondaryButton, SelectInput, TextInput, Checkbox } from '@/components/admin/AdminUi';
import { toApiErrorInfo, useApiQuery } from '@/components/admin/adminHelpers';
import { AdjustDialog, CreatePeriodDialog } from '@/components/manager/payroll/PayrollTab';
import { Empty, PayslipDialog, SalaryProfileDialog, StatusBadge, TableCard, cell, headRow, vnDate } from '@/components/payroll/PayrollUi';
import { saveBlob } from '@/components/manager/shifts/shiftFormat';
import {
  CATEGORY_LABELS,
  CONTRACT_LABELS,
  PERIOD_STATUS_LABELS,
  WEEKDAY_LABELS,
  type PayGrade,
  type PayGradeCategory,
  type PayGradeFormValues,
  type PayrollPeriodStatus,
  type PayrollRuleValues,
  type Payslip,
  type PayslipRow,
  type SalaryProfile,
  type WeekDay,
} from '@/domain/entities/payroll.entity';
import { PayrollService, formatMoney } from '@/services/api/payroll.service';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { UserManagementService } from '@/services/api/user-management.service';

type Tab = 'periods' | 'managers' | 'grades' | 'holidays' | 'rules' | 'lots';

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'periods', label: 'Duyệt bảng lương', icon: <BadgeDollarSign size={15} /> },
  { id: 'managers', label: 'Lương quản lý', icon: <Users size={15} /> },
  { id: 'grades', label: 'Bậc lương', icon: <Layers size={15} /> },
  { id: 'holidays', label: 'Ngày lễ', icon: <CalendarDays size={15} /> },
  { id: 'rules', label: 'Tham số luật', icon: <Gavel size={15} /> },
  { id: 'lots', label: 'Vùng lương của bãi', icon: <MapPinned size={15} /> },
];

const fetchPeriods = (status: string) => PayrollService.getPeriods({ status: (status || undefined) as PayrollPeriodStatus | undefined });
const fetchPeriod = (periodId: string) => PayrollService.getPeriod(periodId);
/** Parking and Identity answer at most 50 items per page; a larger page is rejected with a validation error. */
const MAX_PAGE_SIZE = 50;

const fetchLots = () => ParkingLotService.getParkingLots({ pageSize: MAX_PAGE_SIZE });
const fetchGrades = () => PayrollService.getAllGrades(true);
const fetchManagerProfiles = () => PayrollService.getManagerProfiles();
const fetchManagers = () => UserManagementService.getUsers({ role: 'Manager', pageSize: MAX_PAGE_SIZE });
const fetchHolidays = (year: number) => PayrollService.getHolidays(year);
const fetchRules = () => PayrollService.getRuleSets();
const fetchLotSetting = (lotId: string) => PayrollService.getAdminLotSetting(lotId);

/** Admin (kế toán/HR): duyệt, chốt, trả lương; lương quản lý; bậc lương; ngày lễ; tham số luật; vùng lương của bãi. */
export const AdminPayrollPage: React.FC = () => {
  const [tab, setTab] = useState<Tab>('periods');
  const [notice, setNotice] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const changed = (message: string) => {
    setNotice(message);
    setVersion((v) => v + 1);
  };

  useEffect(() => {
    const previous = document.title;
    document.title = 'Lương – SPACEIN';
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[var(--bg-main)] text-[var(--text-main)]">
      <AdminHeader activeTab="payroll" />
      <main className="mx-auto max-w-7xl px-4 py-6 flex flex-col gap-4">
        <h1 className="text-xl font-bold">Lương</h1>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Lương">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border ${
                tab === t.id ? 'border-[var(--primary)] bg-[var(--primary)]/10' : 'border-[var(--border-main)] bg-[var(--bg-surface)]'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
        {notice && <Notice type="success" text={notice} onClose={() => setNotice(null)} />}
        {tab === 'periods' && <PeriodsPanel version={version} onChanged={changed} />}
        {tab === 'managers' && <ManagersPanel version={version} onChanged={changed} />}
        {tab === 'grades' && <GradesPanel version={version} onChanged={changed} />}
        {tab === 'holidays' && <HolidaysPanel version={version} onChanged={changed} />}
        {tab === 'rules' && <RulesPanel version={version} onChanged={changed} />}
        {tab === 'lots' && <LotsPanel version={version} onChanged={changed} />}
      </main>
    </div>
  );
};

interface PanelProps {
  version: number;
  onChanged: (message: string) => void;
}

/** Danh sách bảng lương của mọi bãi và của quản lý: duyệt → chốt → đã trả. */
const PeriodsPanel: React.FC<PanelProps> = ({ version, onChanged }) => {
  const [status, setStatus] = useState<string>('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState<Payslip | null>(null);
  const [adjusting, setAdjusting] = useState<PayslipRow | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const periods = useApiQuery([status], fetchPeriods, version, 'Không tải được bảng lương.');
  const lots = useApiQuery([], fetchLots, 0, 'Không tải được danh sách bãi.');
  const detail = useApiQuery(openId ? [openId] : null, fetchPeriod, version, 'Không tải được bảng lương.');
  const lotName = (id: string | null) => (id ? (lots.data?.items.find((l) => l.id === id)?.name ?? 'Bãi') : 'Quản lý bãi (toàn hệ thống)');

  const step = async (id: string, action: 'approve' | 'reopen' | 'finalize' | 'mark-paid', message: string, paidOn?: string) => {
    setError(null);
    try {
      await PayrollService.changePeriod(id, action, paidOn);
      onChanged(message);
    } catch (e) {
      setError(toApiErrorInfo(e).message);
    }
  };

  const openPayslip = async (periodId: string, payslipId: string) => {
    try {
      setViewing(await PayrollService.getPayslip(periodId, payslipId));
    } catch (e) {
      setError(toApiErrorInfo(e).message);
    }
  };

  const download = async (id: string) => {
    try {
      const file = await PayrollService.downloadPeriod(id);
      saveBlob(file.blob, file.fileName);
    } catch (e) {
      setError(toApiErrorInfo(e).message);
    }
  };

  return (
    <section className="flex flex-col gap-3" aria-label="Duyệt bảng lương">
      {error && <Notice type="error" text={error} onClose={() => setError(null)} />}
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Trạng thái" htmlFor="period-status" className="min-w-[180px]">
          <SelectInput id="period-status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Tất cả</option>
            {(Object.keys(PERIOD_STATUS_LABELS) as PayrollPeriodStatus[]).map((s) => (
              <option key={s} value={s}>
                {PERIOD_STATUS_LABELS[s]}
              </option>
            ))}
          </SelectInput>
        </Field>
        <PrimaryButton className="ml-auto" onClick={() => setCreating(true)}>
          Tính lương quản lý
        </PrimaryButton>
      </div>
      {periods.error && <Notice type="error" text={periods.error} />}
      {(periods.data ?? []).length === 0 ? (
        <Empty text="Chưa có bảng lương nào." />
      ) : (
        <TableCard label="Bảng lương">
          <thead>
            <tr className={headRow}>
              <th scope="col" className={cell}>Tháng</th>
              <th scope="col" className={cell}>Bãi</th>
              <th scope="col" className={cell}>Trạng thái</th>
              <th scope="col" className={cell}>Ngày trả</th>
              <th scope="col" className={cell}>Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-main)]">
            {periods.data!.map((p) => (
              <tr key={p.id} className={openId === p.id ? 'bg-[var(--bg-surface-2)]' : ''}>
                <th scope="row" className={`${cell} font-semibold`}>
                  {p.month}/{p.year}
                </th>
                <td className={cell}>{lotName(p.parkingLotId)}</td>
                <td className={cell}>
                  <StatusBadge status={p.status} kind="period" />
                </td>
                <td className={cell}>{p.paidOn ? vnDate(p.paidOn) : '—'}</td>
                <td className={`${cell} whitespace-nowrap flex flex-wrap justify-center gap-1`}>
                  <SecondaryButton className="!px-2 !py-1 !text-xs" onClick={() => setOpenId(openId === p.id ? null : p.id)}>
                    {openId === p.id ? 'Đóng' : 'Xem'}
                  </SecondaryButton>
                  <SecondaryButton className="!px-2 !py-1 !text-xs" onClick={() => download(p.id)}>
                    CSV
                  </SecondaryButton>
                  {p.status === 'Draft' && (
                    <PrimaryButton className="!px-2 !py-1 !text-xs" onClick={() => step(p.id, 'approve', 'Đã duyệt bảng lương.')}>
                      Duyệt
                    </PrimaryButton>
                  )}
                  {p.status === 'Approved' && (
                    <>
                      <SecondaryButton className="!px-2 !py-1 !text-xs" onClick={() => step(p.id, 'reopen', 'Đã trả bảng lương về nháp.')}>
                        Mở lại
                      </SecondaryButton>
                      <PrimaryButton className="!px-2 !py-1 !text-xs" onClick={() => step(p.id, 'finalize', 'Đã chốt: nhân viên đã xem được phiếu lương.')}>
                        Chốt
                      </PrimaryButton>
                    </>
                  )}
                  {p.status === 'Finalized' && (
                    <PrimaryButton className="!px-2 !py-1 !text-xs" onClick={() => setPaying(p.id)}>
                      Đã trả
                    </PrimaryButton>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </TableCard>
      )}

      {detail.data && openId && (
        <div className="flex flex-col gap-2">
          <p className="text-xs">
            {lotName(detail.data.period.parkingLotId)} · tháng {detail.data.period.month}/{detail.data.period.year} · tổng thực nhận{' '}
            <strong>{formatMoney(detail.data.totalNet)}</strong> · chi phí DN <strong>{formatMoney(detail.data.totalEmployerCost)}</strong>
          </p>
          <TableCard label="Phiếu lương của bảng">
            <thead>
              <tr className={headRow}>
                <th scope="col" className={cell}>Người lao động</th>
                <th scope="col" className={cell}>Hợp đồng</th>
                <th scope="col" className={cell}>Tổng thu nhập</th>
                <th scope="col" className={cell}>BH</th>
                <th scope="col" className={cell}>Thuế</th>
                <th scope="col" className={cell}>Thực nhận</th>
                <th scope="col" className={cell}>Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-main)] tabular-nums">
              {detail.data.payslips.map((r) => (
                <tr key={r.id}>
                  <th scope="row" className={`${cell} font-semibold text-left`}>{r.staffName}</th>
                  <td className={cell}>{CONTRACT_LABELS[r.contractType]}</td>
                  <td className={cell}>{formatMoney(r.gross)}</td>
                  <td className={cell}>{formatMoney(r.employeeInsurance)}</td>
                  <td className={cell}>{formatMoney(r.tax)}</td>
                  <td className={`${cell} font-bold`}>{formatMoney(r.net)}</td>
                  <td className={cell}>
                    <SecondaryButton
                      className="!px-2 !py-1 !text-xs"
                      onClick={() => openPayslip(detail.data!.period.id, r.id)}
                    >
                      Phiếu
                    </SecondaryButton>
                    {detail.data!.period.status === 'Draft' && detail.data!.period.parkingLotId === null && (
                      <SecondaryButton className="!px-2 !py-1 !text-xs ml-1" onClick={() => setAdjusting(r)}>
                        Điều chỉnh
                      </SecondaryButton>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableCard>
        </div>
      )}

      {creating && (
        <CreatePeriodDialog
          title="Tính lương quản lý"
          onClose={() => setCreating(false)}
          onCreate={async (year, month) => {
            const created = await PayrollService.createManagerPeriod(year, month);
            setOpenId(created.period.id);
            onChanged(`Đã tính lương quản lý tháng ${month}/${year}.`);
          }}
        />
      )}
      {viewing && <PayslipDialog payslip={viewing} onClose={() => setViewing(null)} />}
      {adjusting && openId && (
        <AdjustDialog
          row={adjusting}
          onClose={() => setAdjusting(null)}
          onSave={async (bonus, advance, deduction, note) => {
            await PayrollService.adjustPayslip(openId, adjusting.id, { bonus, advance, deduction, note });
            onChanged('Đã lưu điều chỉnh.');
          }}
        />
      )}
      {paying && <PaidDialog onClose={() => setPaying(null)} onSave={(date) => step(paying, 'mark-paid', 'Đã ghi nhận ngày trả lương.', date)} />}
    </section>
  );
};

/** Nhập ngày trả lương. */
const PaidDialog: React.FC<{ onSave: (date: string) => Promise<void>; onClose: () => void }> = ({ onSave, onClose }) => {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  return (
    <Modal
      title="Ngày trả lương"
      onClose={onClose}
      footer={
        <>
          <SecondaryButton onClick={onClose}>Hủy</SecondaryButton>
          <PrimaryButton
            onClick={async () => {
              await onSave(date);
              onClose();
            }}
            disabled={!date}
          >
            Lưu
          </PrimaryButton>
        </>
      }
    >
      <Field label="Ngày trả" htmlFor="paid-on">
        <TextInput id="paid-on" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
    </Modal>
  );
};

/** Hồ sơ lương của các tài khoản quản lý bãi (Admin lập lương cho quản lý). */
const ManagersPanel: React.FC<PanelProps> = ({ version, onChanged }) => {
  const managers = useApiQuery([], fetchManagers, version, 'Không tải được danh sách quản lý.');
  const profiles = useApiQuery([], fetchManagerProfiles, version, 'Không tải được hồ sơ lương quản lý.');
  const grades = useApiQuery([], fetchGrades, 0, 'Không tải được bậc lương.');
  const [editing, setEditing] = useState<{ id: string; name: string; profile: SalaryProfile | null } | null>(null);
  const rows = (managers.data?.items ?? []).map((m) => ({ user: m, profile: (profiles.data ?? []).find((p) => p.staffUserId === m.id) ?? null }));
  return (
    <section className="flex flex-col gap-3" aria-label="Lương quản lý">
      {(managers.error || profiles.error) && <Notice type="error" text={managers.error ?? profiles.error!} />}
      {rows.length === 0 ? (
        <Empty text="Chưa có tài khoản quản lý." />
      ) : (
        <TableCard label="Hồ sơ lương quản lý">
          <thead>
            <tr className={headRow}>
              <th scope="col" className={cell}>Quản lý</th>
              <th scope="col" className={cell}>Bậc lương</th>
              <th scope="col" className={cell}>Lương</th>
              <th scope="col" className={cell}>Người phụ thuộc</th>
              <th scope="col" className={cell}>Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-main)]">
            {rows.map(({ user, profile }) => (
              <tr key={user.id}>
                <th scope="row" className={`${cell} font-semibold text-left`}>
                  {user.fullName}
                  <span className="block text-[11px] font-normal text-[var(--text-muted)]">{user.email}</span>
                </th>
                <td className={cell}>{profile?.gradeTitle ?? '—'}</td>
                <td className={`${cell} tabular-nums`}>{profile ? formatMoney(profile.monthlySalary) : '—'}</td>
                <td className={cell}>{profile?.dependents ?? '—'}</td>
                <td className={cell}>
                  <SecondaryButton className="!px-2 !py-1 !text-xs" onClick={() => setEditing({ id: user.id, name: user.fullName, profile })} disabled={!grades.data}>
                    {profile ? 'Sửa' : 'Lập hồ sơ'}
                  </SecondaryButton>
                </td>
              </tr>
            ))}
          </tbody>
        </TableCard>
      )}
      {editing && grades.data && (
        <SalaryProfileDialog
          name={editing.name}
          profile={editing.profile}
          grades={grades.data.filter((g) => g.isActive && g.category === 'Manager')}
          onClose={() => setEditing(null)}
          onSave={async (values) => {
            await PayrollService.saveProfile(editing.id, values);
            onChanged('Đã lưu hồ sơ lương quản lý.');
          }}
        />
      )}
    </section>
  );
};

const emptyGrade: PayGradeFormValues = { code: '', title: '', category: 'Staff', level: 1, monthlySalary: 6000000, positionAllowance: 0, isActive: true };

/** Thang bảng lương của doanh nghiệp (Điều 93 BLLĐ). */
const GradesPanel: React.FC<PanelProps> = ({ version, onChanged }) => {
  const grades = useApiQuery([], fetchGrades, version, 'Không tải được bậc lương.');
  const [editing, setEditing] = useState<PayGrade | 'new' | null>(null);
  return (
    <section className="flex flex-col gap-3" aria-label="Bậc lương">
      <div className="flex justify-end">
        <PrimaryButton onClick={() => setEditing('new')}>Thêm bậc lương</PrimaryButton>
      </div>
      {grades.error && <Notice type="error" text={grades.error} />}
      <TableCard label="Bậc lương">
        <thead>
          <tr className={headRow}>
            <th scope="col" className={cell}>Mã</th>
            <th scope="col" className={cell}>Tên</th>
            <th scope="col" className={cell}>Nhóm</th>
            <th scope="col" className={cell}>Lương tháng</th>
            <th scope="col" className={cell}>Phụ cấp chức vụ</th>
            <th scope="col" className={cell}>Đang dùng</th>
            <th scope="col" className={cell}>Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-main)] tabular-nums">
          {(grades.data ?? []).map((g) => (
            <tr key={g.id}>
              <th scope="row" className={`${cell} font-semibold`}>{g.code}</th>
              <td className={cell}>{g.title}</td>
              <td className={cell}>{CATEGORY_LABELS[g.category]}</td>
              <td className={cell}>{formatMoney(g.monthlySalary)}</td>
              <td className={cell}>{formatMoney(g.positionAllowance)}</td>
              <td className={cell}>{g.isActive ? 'Có' : 'Không'}</td>
              <td className={cell}>
                <SecondaryButton className="!px-2 !py-1 !text-xs" onClick={() => setEditing(g)}>
                  Sửa
                </SecondaryButton>
              </td>
            </tr>
          ))}
        </tbody>
      </TableCard>
      {editing && (
        <GradeDialog
          grade={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={async (values) => {
            await PayrollService.saveGrade(values, editing === 'new' ? undefined : editing.id);
            onChanged('Đã lưu bậc lương.');
          }}
        />
      )}
    </section>
  );
};

/** Sửa một bậc lương. */
const GradeDialog: React.FC<{ grade: PayGrade | null; onSave: (values: PayGradeFormValues) => Promise<void>; onClose: () => void }> = ({ grade, onSave, onClose }) => {
  const [values, setValues] = useState<PayGradeFormValues>(grade ? { ...grade } : emptyGrade);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof PayGradeFormValues>(key: K, value: PayGradeFormValues[K]) => setValues((v) => ({ ...v, [key]: value }));
  const save = async () => {
    setError(null);
    try {
      await onSave(values);
      onClose();
    } catch (e) {
      setError(toApiErrorInfo(e).message);
    }
  };

  return (
    <Modal
      title={grade ? `Sửa bậc ${grade.code}` : 'Thêm bậc lương'}
      onClose={onClose}
      footer={
        <>
          <SecondaryButton onClick={onClose}>Hủy</SecondaryButton>
          <PrimaryButton onClick={save}>Lưu</PrimaryButton>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3 text-xs">
        {error && (
          <div className="col-span-2">
            <Notice type="error" text={error} />
          </div>
        )}
        <Field label="Mã" htmlFor="g-code" required>
          <TextInput id="g-code" maxLength={30} value={values.code} onChange={(e) => set('code', e.target.value)} />
        </Field>
        <Field label="Nhóm" htmlFor="g-cat">
          <SelectInput id="g-cat" value={values.category} onChange={(e) => set('category', e.target.value as PayGradeCategory)}>
            {(Object.keys(CATEGORY_LABELS) as PayGradeCategory[]).map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Tên" htmlFor="g-title" required className="col-span-2">
          <TextInput id="g-title" maxLength={100} value={values.title} onChange={(e) => set('title', e.target.value)} />
        </Field>
        <Field label="Bậc" htmlFor="g-level">
          <TextInput id="g-level" type="number" min={1} max={20} value={values.level} onChange={(e) => set('level', Number(e.target.value))} />
        </Field>
        <Field label="Lương tháng" htmlFor="g-salary">
          <TextInput id="g-salary" type="number" min={0} value={values.monthlySalary} onChange={(e) => set('monthlySalary', Number(e.target.value))} />
        </Field>
        <Field label="Phụ cấp chức vụ" htmlFor="g-pos">
          <TextInput id="g-pos" type="number" min={0} value={values.positionAllowance} onChange={(e) => set('positionAllowance', Number(e.target.value))} />
        </Field>
        <div className="flex items-end">
          <Checkbox id="g-active" label="Đang dùng" checked={values.isActive} onChange={(c) => set('isActive', c)} />
        </div>
      </div>
    </Modal>
  );
};

/** Lịch nghỉ lễ có hưởng lương (Điều 112 BLLĐ) theo năm. */
const HolidaysPanel: React.FC<PanelProps> = ({ version, onChanged }) => {
  const [year, setYear] = useState(new Date().getFullYear());
  const holidays = useApiQuery([year], fetchHolidays, version, 'Không tải được ngày lễ.');
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<unknown>, message: string) => {
    setError(null);
    try {
      await action();
      onChanged(message);
    } catch (e) {
      setError(toApiErrorInfo(e).message);
    }
  };

  return (
    <section className="flex flex-col gap-3" aria-label="Ngày lễ">
      {error && <Notice type="error" text={error} onClose={() => setError(null)} />}
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Năm" htmlFor="h-year">
          <TextInput id="h-year" type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} />
        </Field>
        <Field label="Ngày" htmlFor="h-date">
          <TextInput id="h-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Tên ngày lễ / nghỉ bù" htmlFor="h-name" className="min-w-[220px]">
          <TextInput id="h-name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <PrimaryButton
          disabled={!date || !name.trim()}
          onClick={() =>
            run(async () => {
              await PayrollService.addHoliday(date, name.trim());
              setDate('');
              setName('');
            }, 'Đã thêm ngày lễ.')
          }
        >
          Thêm
        </PrimaryButton>
      </div>
      <p className="text-xs text-[var(--text-muted)]">Ngày Tết âm lịch và ngày nghỉ bù cần đối chiếu thông báo hằng năm của Chính phủ.</p>
      {(holidays.data ?? []).length === 0 ? (
        <Empty text="Năm này chưa có ngày lễ." />
      ) : (
        <ul className="flex flex-col divide-y divide-[var(--border-main)] rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs">
          {holidays.data!.map((h) => (
            <li key={h.id} className="flex items-center justify-between px-4 py-2">
              <span>
                <strong className="tabular-nums">{vnDate(h.date)}</strong> · {h.name}
              </span>
              <DangerButton className="!px-2 !py-1 !text-xs" onClick={() => run(() => PayrollService.deleteHoliday(h.id), 'Đã xoá ngày lễ.')}>
                Xoá
              </DangerButton>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

const RULE_FIELDS: { key: keyof PayrollRuleValues; label: string }[] = [
  { key: 'minimumWageRegion1', label: 'Lương tối thiểu vùng I' },
  { key: 'minimumWageRegion2', label: 'Lương tối thiểu vùng II' },
  { key: 'minimumWageRegion3', label: 'Lương tối thiểu vùng III' },
  { key: 'minimumWageRegion4', label: 'Lương tối thiểu vùng IV' },
  { key: 'referenceWage', label: 'Mức tham chiếu (trần BHXH = 20 lần)' },
  { key: 'personalDeduction', label: 'Giảm trừ bản thân' },
  { key: 'dependentDeduction', label: 'Giảm trừ mỗi người phụ thuộc' },
];

/** Các bộ tham số luật theo ngày hiệu lực; luật đổi thì thêm bộ mới dựa trên bộ mới nhất. */
const RulesPanel: React.FC<PanelProps> = ({ version, onChanged }) => {
  const rules = useApiQuery([], fetchRules, version, 'Không tải được tham số luật.');
  const [draft, setDraft] = useState<(PayrollRuleValues & { note: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = rules.data?.[0]?.values;
  return (
    <section className="flex flex-col gap-3" aria-label="Tham số luật">
      <div className="flex justify-end">
        <PrimaryButton disabled={!latest} onClick={() => setDraft({ ...latest!, effectiveFrom: '', note: '' })}>
          Thêm bộ tham số mới
        </PrimaryButton>
      </div>
      {rules.error && <Notice type="error" text={rules.error} />}
      <TableCard label="Tham số luật">
        <thead>
          <tr className={headRow}>
            <th scope="col" className={cell}>Hiệu lực từ</th>
            <th scope="col" className={cell}>Vùng I</th>
            <th scope="col" className={cell}>Mức tham chiếu</th>
            <th scope="col" className={cell}>BH NLĐ / DN</th>
            <th scope="col" className={cell}>Giảm trừ</th>
            <th scope="col" className={cell}>Căn cứ</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-main)] tabular-nums">
          {(rules.data ?? []).map((r) => {
            const v = r.values;
            const employee = (v.employeeSocialRate + v.employeeHealthRate + v.employeeUnemploymentRate) * 100;
            const employer = (v.employerSocialRate + v.employerHealthRate + v.employerUnemploymentRate) * 100;
            return (
              <tr key={r.id}>
                <th scope="row" className={`${cell} font-semibold`}>{vnDate(v.effectiveFrom)}</th>
                <td className={cell}>{formatMoney(v.minimumWageRegion1)}</td>
                <td className={cell}>{formatMoney(v.referenceWage)}</td>
                <td className={cell}>
                  {employee.toLocaleString('vi-VN')}% / {employer.toLocaleString('vi-VN')}%
                </td>
                <td className={cell}>
                  {formatMoney(v.personalDeduction)} + {formatMoney(v.dependentDeduction)}/người
                </td>
                <td className={`${cell} max-w-[320px] text-left`}>{v.note}</td>
              </tr>
            );
          })}
        </tbody>
      </TableCard>
      {draft && (
        <Modal
          title="Bộ tham số luật mới"
          onClose={() => setDraft(null)}
          wide
          footer={
            <>
              <SecondaryButton onClick={() => setDraft(null)}>Hủy</SecondaryButton>
              <PrimaryButton
                disabled={!draft.effectiveFrom}
                onClick={async () => {
                  setError(null);
                  try {
                    await PayrollService.addRuleSet(draft);
                    setDraft(null);
                    onChanged('Đã thêm bộ tham số luật.');
                  } catch (e) {
                    setError(toApiErrorInfo(e).message);
                  }
                }}
              >
                Lưu
              </PrimaryButton>
            </>
          }
        >
          <div className="grid grid-cols-2 gap-3 text-xs">
            {error && (
              <div className="col-span-2">
                <Notice type="error" text={error} />
              </div>
            )}
            <Field label="Hiệu lực từ" htmlFor="r-from" required>
              <TextInput id="r-from" type="date" value={draft.effectiveFrom} onChange={(e) => setDraft({ ...draft, effectiveFrom: e.target.value })} />
            </Field>
            <Field label="Căn cứ pháp lý" htmlFor="r-note">
              <TextInput id="r-note" maxLength={500} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
            </Field>
            {RULE_FIELDS.map((f) => (
              <Field key={f.key} label={f.label} htmlFor={`r-${f.key}`}>
                <TextInput
                  id={`r-${f.key}`}
                  type="number"
                  min={0}
                  value={draft[f.key] as number}
                  onChange={(e) => setDraft({ ...draft, [f.key]: Number(e.target.value) })}
                />
              </Field>
            ))}
            <p className="col-span-2 text-[var(--text-muted)]">Các tỷ lệ bảo hiểm, biểu thuế 5 bậc và hệ số làm thêm giờ giữ như bộ mới nhất.</p>
          </div>
        </Modal>
      )}
    </section>
  );
};

/** Vùng lương tối thiểu (theo địa bàn) và ngày nghỉ hằng tuần của từng bãi. */
const LotsPanel: React.FC<PanelProps> = ({ version, onChanged }) => {
  const lots = useApiQuery([], fetchLots, 0, 'Không tải được danh sách bãi.');
  return (
    <section className="flex flex-col gap-2" aria-label="Vùng lương của bãi">
      {lots.error && <Notice type="error" text={lots.error} />}
      {(lots.data?.items ?? []).map((l) => (
        <LotSettingRow key={l.id} lotId={l.id} name={l.name} version={version} onChanged={onChanged} />
      ))}
    </section>
  );
};

/** Một dòng thiết lập của bãi. */
const LotSettingRow: React.FC<{ lotId: string; name: string } & PanelProps> = ({ lotId, name, version, onChanged }) => {
  const setting = useApiQuery([lotId], fetchLotSetting, version, 'Không tải được thiết lập.');
  const [region, setRegion] = useState<number | null>(null);
  const [rest, setRest] = useState<WeekDay | null>(null);
  const [error, setError] = useState<string | null>(null);
  const currentRegion = region ?? setting.data?.region ?? 1;
  const currentRest = rest ?? setting.data?.weeklyRestDay ?? 'Sunday';
  return (
    <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-4 py-3">
      <p className="text-sm font-semibold min-w-[200px]">
        {name}
        {setting.data?.isDefault && <span className="block text-[11px] font-normal text-[var(--text-muted)]">Đang dùng mặc định</span>}
      </p>
      <Field label="Vùng" htmlFor={`region-${lotId}`}>
        <SelectInput id={`region-${lotId}`} value={currentRegion} onChange={(e) => setRegion(Number(e.target.value))}>
          {[1, 2, 3, 4].map((r) => (
            <option key={r} value={r}>
              Vùng {['I', 'II', 'III', 'IV'][r - 1]}
            </option>
          ))}
        </SelectInput>
      </Field>
      <Field label="Nghỉ hằng tuần" htmlFor={`rest-${lotId}`}>
        <SelectInput id={`rest-${lotId}`} value={currentRest} onChange={(e) => setRest(e.target.value as WeekDay)}>
          {(Object.keys(WEEKDAY_LABELS) as WeekDay[]).map((d) => (
            <option key={d} value={d}>
              {WEEKDAY_LABELS[d]}
            </option>
          ))}
        </SelectInput>
      </Field>
      <PrimaryButton
        onClick={async () => {
          setError(null);
          try {
            await PayrollService.saveLotSetting(lotId, currentRegion, currentRest);
            onChanged(`Đã lưu thiết lập lương của ${name}.`);
          } catch (e) {
            setError(toApiErrorInfo(e).message);
          }
        }}
      >
        Lưu
      </PrimaryButton>
      {error && <Notice type="error" text={error} />}
    </div>
  );
};

export default AdminPayrollPage;
