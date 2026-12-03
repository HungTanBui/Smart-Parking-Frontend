import React, { useEffect, useState } from 'react';
import { Banknote, Calculator, CheckCircle2, Download, FileText, Lock, Plus, RefreshCw, Settings2, Undo2, UserCog } from 'lucide-react';
import { toast } from 'sonner';
import { Field, Modal, Notice, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import { toApiErrorInfo, useApiQuery } from '@/components/admin/adminHelpers';
import { Empty, PayslipDialog, SalaryProfileDialog, StatusBadge, TableCard, cell, headRow, ReadableInput, ReadableSelect } from '@/components/payroll/PayrollUi';
import { saveBlob } from '@/components/manager/shifts/shiftFormat';
import { SubTabs } from '@/components/manager/shifts/SubTabs';
import { PayrollSettingsPanel } from '@/components/manager/payroll/PayrollSettingsPanel';
import { CONTRACT_LABELS, type LotStaffPay, type PayrollPeriodStatus, type Payslip, type PayslipRow } from '@/domain/entities/payroll.entity';
import { PayrollService, formatMoney } from '@/services/api/payroll.service';
import { todayVnDate } from '@/utils/dateTime';

const fetchPeriods = (lotId: string) => PayrollService.getLotPeriods(lotId);
const fetchPeriod = (lotId: string, periodId: string) => PayrollService.getLotPeriod(lotId, periodId);
const fetchProfiles = (lotId: string) => PayrollService.getLotProfiles(lotId);
const fetchGrades = (lotId: string) => PayrollService.getGrades(lotId);

/** Tháng trước (mặc định khi tạo bảng lương). */
const previousMonth = () => {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
};

interface PayrollTabProps {
  lotId: string;
  version: number;
  onChanged: (message: string) => void;
}

type PayrollView = 'payroll' | 'settings';

/**
 * Tab "Lương" của quản lý bãi, người tự vận hành lương của bãi. "Bảng lương": hồ sơ lương nhân viên, tạo bảng lương
 * tháng từ kỳ công đã chốt, xem phiếu, nhập thưởng / tạm ứng / khấu trừ (bản nháp), tính lại, tải CSV, rồi duyệt →
 * chốt → đã trả. "Cài đặt lương": vùng lương, ngày nghỉ tuần, thang lương và ngày nghỉ riêng của bãi.
 */
export const PayrollTab: React.FC<PayrollTabProps> = ({ lotId, version, onChanged }) => {
  const [local, setLocal] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editingProfile, setEditingProfile] = useState<LotStaffPay | null>(null);
  const [adjusting, setAdjusting] = useState<PayslipRow | null>(null);
  const [viewing, setViewing] = useState<Payslip | null>(null);
  const [paying, setPaying] = useState(false);
  const [view, setView] = useState<PayrollView>('payroll');
  const v = version + local;
  const reload = () => setLocal((x) => x + 1);

  const periodsQuery = useApiQuery([lotId], fetchPeriods, v, 'Không tải được bảng lương.');
  const profilesQuery = useApiQuery([lotId], fetchProfiles, v, 'Không tải được hồ sơ lương.');
  const gradesQuery = useApiQuery([lotId], fetchGrades, v, 'Không tải được bậc lương.');
  const periods = periodsQuery.data ?? [];
  const periodId = selectedId ?? periods[0]?.id ?? null;
  const periodQuery = useApiQuery(periodId ? [lotId, periodId] : null, fetchPeriod, v, 'Không tải được bảng lương.');
  const period = periodQuery.data;
  const isDraft = period?.period.status === 'Draft';

  useEffect(() => setSelectedId(null), [lotId]);

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try {
      await action();
      onChanged(message);
      reload();
    } catch (e) {
      toast.error(toApiErrorInfo(e).message);
    } finally {
      setBusy(false);
    }
  };

  const openPayslip = async (row: PayslipRow) => {
    try {
      setViewing(await PayrollService.getLotPayslip(lotId, period!.period.id, row.id));
    } catch (e) {
      toast.error(toApiErrorInfo(e).message);
    }
  };

  const download = async () => {
    setBusy(true);
    try {
      const file = await PayrollService.downloadLotPeriod(lotId, period!.period.id);
      saveBlob(file.blob, file.fileName);
      onChanged('Đã tải bảng lương.');
    } catch (e) {
      toast.error(toApiErrorInfo(e).message);
    } finally {
      setBusy(false);
    }
  };

  const step = (action: 'approve' | 'reopen' | 'finalize' | 'mark-paid', message: string, paidOn?: string) =>
    run(() => PayrollService.changeLotPeriod(lotId, period!.period.id, action, paidOn), message);

  const staff = profilesQuery.data ?? [];
  const missingCount = staff.filter((s) => !s.profile).length;

  return (
    <section className="flex flex-col gap-5" aria-label="Lương">
      <SubTabs<PayrollView>
        label="Phần của tab Lương"
        value={view}
        onChange={setView}
        options={[
          { id: 'payroll', label: 'Bảng lương', icon: <FileText size={14} aria-hidden="true" /> },
          { id: 'settings', label: 'Cài đặt lương', icon: <Settings2 size={14} aria-hidden="true" /> },
        ]}
      />
      {view === 'settings' ? (
        <PayrollSettingsPanel
          lotId={lotId}
          version={v}
          onChanged={(message) => {
            onChanged(message);
            reload();
          }}
        />
      ) : (
        <>
          {/* Bảng lương */}
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Bảng lương" htmlFor="payroll-period" className="min-w-[220px]">
              <ReadableSelect id="payroll-period" value={periodId ?? ''} onChange={(e) => setSelectedId(e.target.value)} disabled={periods.length === 0}>
                {periods.length === 0 && <option value="">Chưa có bảng lương</option>}
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    Tháng {p.month}/{p.year}
                  </option>
                ))}
              </ReadableSelect>
            </Field>
            <div className="flex flex-wrap gap-2 ml-auto">
              <SecondaryButton onClick={reload} disabled={periodsQuery.loading}>
                <RefreshCw size={15} className={periodsQuery.loading ? 'animate-spin' : ''} aria-hidden="true" />
                Làm mới
              </SecondaryButton>
              {period && (
                <SecondaryButton onClick={download} disabled={busy}>
                  <Download size={15} aria-hidden="true" />
                  Tải CSV
                </SecondaryButton>
              )}
              {period && isDraft && (
                <SecondaryButton
                  onClick={() => run(() => PayrollService.recalculateLotPeriod(lotId, period.period.id), 'Đã tính lại bảng lương.')}
                  disabled={busy}
                >
                  <Calculator size={15} aria-hidden="true" />
                  Tính lại
                </SecondaryButton>
              )}
              <PrimaryButton onClick={() => setCreating(true)}>
                <Plus size={15} aria-hidden="true" />
                Tính lương tháng
              </PrimaryButton>
            </div>
          </div>

          {periodsQuery.error && <Notice type="error" text={periodsQuery.error} />}

          {period && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <StatusBadge status={period.period.status} kind="period" />
                <span>
                  {period.period.standardDays} ngày công chuẩn · {period.payslips.length} phiếu
                </span>
                <span className="ml-auto tabular-nums">
                  Tổng thực nhận <strong>{formatMoney(period.totalNet)}</strong> · Chi phí DN <strong>{formatMoney(period.totalEmployerCost)}</strong>
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Duyệt và trả lương">
                {period.period.status === 'Draft' && (
                  <PrimaryButton onClick={() => step('approve', 'Đã duyệt bảng lương: không sửa được nữa.')} disabled={busy}>
                    <CheckCircle2 size={15} aria-hidden="true" />
                    Duyệt
                  </PrimaryButton>
                )}
                {period.period.status === 'Approved' && (
                  <>
                    <SecondaryButton onClick={() => step('reopen', 'Đã mở lại bảng lương về nháp.')} disabled={busy}>
                      <Undo2 size={15} aria-hidden="true" />
                      Mở lại
                    </SecondaryButton>
                    <PrimaryButton onClick={() => step('finalize', 'Đã chốt: nhân viên đã xem được phiếu lương.')} disabled={busy}>
                      <Lock size={15} aria-hidden="true" />
                      Chốt
                    </PrimaryButton>
                  </>
                )}
                {period.period.status === 'Finalized' && (
                  <PrimaryButton onClick={() => setPaying(true)} disabled={busy}>
                    <Banknote size={15} aria-hidden="true" />
                    Đã trả lương
                  </PrimaryButton>
                )}
                <span className="text-xs text-[var(--text-muted)]">{STEP_HINTS[period.period.status]}</span>
              </div>
              {period.missingProfiles.length > 0 && (
                <Notice
                  type="error"
                  text={`Chưa có hồ sơ lương nên chưa tính: ${period.missingProfiles.map((m) => m.fullName ?? m.staffUserId).join(', ')}. Lập hồ sơ rồi bấm "Tính lại".`}
                />
              )}
              {period.payslips.length === 0 ? (
                <Empty text="Bảng lương chưa có phiếu nào." />
              ) : (
                <TableCard label="Bảng lương">
                  <thead>
                    <tr className={headRow}>
                      <th scope="col" className={cell}>
                        Nhân viên
                      </th>
                      <th scope="col" className={cell}>
                        Hợp đồng
                      </th>
                      <th scope="col" className={cell}>
                        Ngày công
                      </th>
                      <th scope="col" className={cell}>
                        Giờ làm thêm
                      </th>
                      <th scope="col" className={cell}>
                        Tổng thu nhập
                      </th>
                      <th scope="col" className={cell}>
                        BH
                      </th>
                      <th scope="col" className={cell}>
                        Thuế
                      </th>
                      <th scope="col" className={cell}>
                        Thưởng / Tạm ứng / Khấu trừ
                      </th>
                      <th scope="col" className={cell}>
                        Thực nhận
                      </th>
                      <th scope="col" className={cell}>
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-main)] tabular-nums">
                    {period.payslips.map((r) => (
                      <tr key={r.id} className="hover:bg-[var(--bg-surface-hover)]">
                        <th scope="row" className={`${cell} font-semibold text-left`}>
                          {r.staffName}
                          <span className="block text-[11px] font-normal text-[var(--text-muted)]">{r.gradeTitle}</span>
                        </th>
                        <td className={cell}>{CONTRACT_LABELS[r.contractType]}</td>
                        <td className={cell}>{r.paidDays.toLocaleString('vi-VN')}</td>
                        <td className={cell}>{r.premiumHours.toLocaleString('vi-VN')}</td>
                        <td className={cell}>{formatMoney(r.gross)}</td>
                        <td className={cell}>{formatMoney(r.employeeInsurance)}</td>
                        <td className={cell}>{formatMoney(r.tax)}</td>
                        <td className={cell}>
                          {formatMoney(r.bonus)} / {formatMoney(r.advance)} / {formatMoney(r.deduction)}
                        </td>
                        <td className={`${cell} font-bold`}>{formatMoney(r.net)}</td>
                        <td className={`${cell} whitespace-nowrap`}>
                          <SecondaryButton onClick={() => openPayslip(r)} className="!px-2.5 !py-1 !text-xs" aria-label={`Xem phiếu lương của ${r.staffName}`}>
                            <FileText size={13} aria-hidden="true" />
                            Phiếu
                          </SecondaryButton>
                          {isDraft && (
                            <SecondaryButton
                              onClick={() => setAdjusting(r)}
                              className="!px-2.5 !py-1 !text-xs ml-1"
                              aria-label={`Điều chỉnh lương của ${r.staffName}`}
                            >
                              Điều chỉnh
                            </SecondaryButton>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </TableCard>
              )}
            </div>
          )}

          {/* Hồ sơ lương */}
          <div className="flex flex-col gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <UserCog size={16} className="text-[var(--text-muted)]" aria-hidden="true" />
              Hồ sơ lương nhân viên
              {missingCount > 0 && <span className="text-xs font-semibold text-amber-600">({missingCount} người chưa có)</span>}
            </h2>
            {profilesQuery.error && <Notice type="error" text={profilesQuery.error} />}
            {staff.length === 0 ? (
              <Empty text="Bãi chưa có nhân viên trực." />
            ) : (
              <TableCard label="Hồ sơ lương">
                <thead>
                  <tr className={headRow}>
                    <th scope="col" className={cell}>
                      Nhân viên
                    </th>
                    <th scope="col" className={cell}>
                      Hợp đồng
                    </th>
                    <th scope="col" className={cell}>
                      Bậc lương
                    </th>
                    <th scope="col" className={cell}>
                      Lương / đơn giá
                    </th>
                    <th scope="col" className={cell}>
                      Người phụ thuộc
                    </th>
                    <th scope="col" className={cell}>
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-main)]">
                  {staff.map((s) => (
                    <tr key={s.staffUserId}>
                      <th scope="row" className={`${cell} font-semibold text-left`}>
                        {s.fullName ?? 'Không rõ tên'}
                      </th>
                      <td className={cell}>{s.profile ? CONTRACT_LABELS[s.profile.contractType] : '—'}</td>
                      <td className={cell}>{s.profile?.gradeTitle ?? '—'}</td>
                      <td className={`${cell} tabular-nums`}>
                        {s.profile ? (s.profile.hourlyRate > 0 ? `${formatMoney(s.profile.hourlyRate)}/giờ` : formatMoney(s.profile.monthlySalary)) : '—'}
                      </td>
                      <td className={cell}>{s.profile?.dependents ?? '—'}</td>
                      <td className={cell}>
                        <SecondaryButton onClick={() => setEditingProfile(s)} className="!px-2.5 !py-1 !text-xs" disabled={!gradesQuery.data}>
                          {s.profile ? 'Sửa' : 'Lập hồ sơ'}
                        </SecondaryButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </TableCard>
            )}
          </div>

          {creating && (
            <CreatePeriodDialog
              onClose={() => setCreating(false)}
              onCreate={async (year, month) => {
                const created = await PayrollService.createLotPeriod(lotId, year, month);
                setSelectedId(created.period.id);
                onChanged(`Đã tính lương tháng ${month}/${year}.`);
                reload();
              }}
            />
          )}
          {editingProfile && gradesQuery.data && (
            <SalaryProfileDialog
              name={editingProfile.fullName ?? 'nhân viên'}
              profile={editingProfile.profile}
              grades={gradesQuery.data}
              onClose={() => setEditingProfile(null)}
              onSave={async (values) => {
                await PayrollService.saveLotProfile(lotId, editingProfile.staffUserId, values);
                onChanged('Đã lưu hồ sơ lương.');
                reload();
              }}
            />
          )}
          {adjusting && period && (
            <AdjustDialog
              row={adjusting}
              onClose={() => setAdjusting(null)}
              onSave={async (bonus, advance, deduction, note) => {
                await PayrollService.adjustLotPayslip(lotId, period.period.id, adjusting.id, { bonus, advance, deduction, note });
                onChanged('Đã lưu điều chỉnh và tính lại.');
                reload();
              }}
            />
          )}
          {viewing && <PayslipDialog payslip={viewing} onClose={() => setViewing(null)} />}
          {paying && period && (
            <PaidDialog
              onClose={() => setPaying(false)}
              onSave={async (date) => {
                await PayrollService.changeLotPeriod(lotId, period.period.id, 'mark-paid', date);
                onChanged('Đã ghi nhận ngày trả lương.');
                reload();
              }}
            />
          )}
        </>
      )}
    </section>
  );
};

/** Bước tiếp theo của từng trạng thái, cho quản lý bãi. */
const STEP_HINTS: Partial<Record<PayrollPeriodStatus, string>> = {
  Approved: 'Đã duyệt: mở lại nếu cần sửa, hoặc chốt để nhân viên xem phiếu lương.',
  Finalized: 'Đã chốt: nhân viên đã xem được phiếu. Trả lương xong thì ghi ngày trả.',
  Paid: 'Đã trả lương. Sai sót thì điều chỉnh ở tháng sau.',
};

/** Nhập ngày trả lương. */
const PaidDialog: React.FC<{ onSave: (date: string) => Promise<void>; onClose: () => void }> = ({ onSave, onClose }) => {
  const [date, setDate] = useState(() => todayVnDate());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (!date || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSave(date);
      onClose();
    } catch (err) {
      const message = toApiErrorInfo(err, 'Không lưu được ngày trả lương.').message;
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Ngày trả lương"
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={busy}>Hủy</SecondaryButton>
          <PrimaryButton onClick={() => void handleSave()} disabled={!date || busy}>
            {busy ? 'Đang lưu...' : 'Lưu'}
          </PrimaryButton>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {error && <Notice type="error" text={error} />}
        <Field label="Ngày trả" htmlFor="paid-on">
          <ReadableInput id="paid-on" type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={busy} />
        </Field>
      </div>
    </Modal>
  );
};

/** Chọn tháng để tính lương. */
export const CreatePeriodDialog: React.FC<{ onCreate: (year: number, month: number) => Promise<void>; onClose: () => void }> = ({ onCreate, onClose }) => {
  const initial = previousMonth();
  const [value, setValue] = useState(`${initial.year}-${String(initial.month).padStart(2, '0')}`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const [year, month] = value.split('-').map(Number);
    setBusy(true);
    setError(null);
    try {
      await onCreate(year, month);
      onClose();
    } catch (e) {
      const message = toApiErrorInfo(e).message;
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Tính lương tháng"
      onClose={onClose}
      footer={
        <>
          <SecondaryButton onClick={onClose}>Hủy</SecondaryButton>
          <PrimaryButton onClick={submit} disabled={busy || !value}>
            Tính lương
          </PrimaryButton>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-xs">
        {error && <Notice type="error" text={error} />}
        <Field label="Tháng" htmlFor="period-month" hint="Tháng đã kết thúc và đã chốt kỳ công của cả tháng.">
          <ReadableInput id="period-month" type="month" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
};

/** Thưởng, tạm ứng và khấu trừ bồi thường (≤ 30% lương thực trả) của một phiếu nháp. */
export const AdjustDialog: React.FC<{
  row: PayslipRow;
  onSave: (bonus: number, advance: number, deduction: number, note: string) => Promise<void>;
  onClose: () => void;
}> = ({ row, onSave, onClose }) => {
  const [bonus, setBonus] = useState(String(row.bonus));
  const [advance, setAdvance] = useState(String(row.advance));
  const [deduction, setDeduction] = useState(String(row.deduction));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSave(Number(bonus) || 0, Number(advance) || 0, Number(deduction) || 0, note.trim());
      onClose();
    } catch (e) {
      const message = toApiErrorInfo(e).message;
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={`Điều chỉnh lương – ${row.staffName}`}
      onClose={onClose}
      footer={
        <>
          <SecondaryButton onClick={onClose}>Hủy</SecondaryButton>
          <PrimaryButton onClick={submit} disabled={busy}>
            Lưu và tính lại
          </PrimaryButton>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-xs">
        {error && <Notice type="error" text={error} />}
        <Field label="Thưởng (chịu thuế, không đóng BH)" htmlFor="adj-bonus">
          <ReadableInput id="adj-bonus" type="number" min={0} value={bonus} onChange={(e) => setBonus(e.target.value)} />
        </Field>
        <Field label="Thu hồi tạm ứng" htmlFor="adj-advance">
          <ReadableInput id="adj-advance" type="number" min={0} value={advance} onChange={(e) => setAdvance(e.target.value)} />
        </Field>
        <Field label="Khấu trừ bồi thường thiệt hại" htmlFor="adj-deduction" hint="Không quá 30% lương thực trả sau bảo hiểm và thuế (Điều 102 BLLĐ).">
          <ReadableInput id="adj-deduction" type="number" min={0} value={deduction} onChange={(e) => setDeduction(e.target.value)} />
        </Field>
        <Field label="Ghi chú" htmlFor="adj-note">
          <ReadableInput id="adj-note" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
};

export default PayrollTab;
