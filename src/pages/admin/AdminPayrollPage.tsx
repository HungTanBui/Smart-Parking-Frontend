import React, { useEffect, useState } from 'react';
import { CalendarDays, Gavel } from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import { Checkbox, DangerButton, Field, Modal, Notice, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import { toApiErrorInfo, useApiQuery } from '@/components/admin/adminHelpers';
import { Empty, TableCard, cell, headRow, vnDate, ReadableInput, YearStepper, YearlyTag, PastDivider, isLeapDay, orderDaysOff, yearOf } from '@/components/payroll/PayrollUi';
import { addedHolidayMessage } from '@/components/payroll/dayOffMessages';
import type { PayrollRuleValues, RuleSet } from '@/domain/entities/payroll.entity';
import { PayrollService, formatMoney } from '@/services/api/payroll.service';

type Tab = 'rules' | 'holidays';

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'rules', label: 'Tham số luật', icon: <Gavel size={15} /> },
  { id: 'holidays', label: 'Ngày lễ quốc gia', icon: <CalendarDays size={15} /> },
];

const fetchHolidays = (year: number) => PayrollService.getHolidays(year);
const fetchRules = () => PayrollService.getRuleSets();

/**
 * Admin chỉ quản lý phần của hệ thống: tham số luật (lương tối thiểu, bảo hiểm, thuế, hệ số làm thêm giờ) và ngày lễ
 * quốc gia. Thang lương, vùng lương, ngày nghỉ riêng và bảng lương là việc của quản lý từng bãi (tab Lương của bãi).
 */
export const AdminPayrollPage: React.FC = () => {
  const [tab, setTab] = useState<Tab>('rules');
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
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)]">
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
        {tab === 'rules' && <RulesPanel version={version} onChanged={changed} />}
        {tab === 'holidays' && <HolidaysPanel version={version} onChanged={changed} />}
      </main>
    </div>
  );
};

interface PanelProps {
  version: number;
  onChanged: (message: string) => void;
}

/** Lịch nghỉ lễ quốc gia có hưởng lương (Điều 112 BLLĐ) theo năm, dùng cho mọi bãi. */
const HolidaysPanel: React.FC<PanelProps> = ({ version, onChanged }) => {
  const [year, setYear] = useState(new Date().getFullYear());
  const holidays = useApiQuery([year], fetchHolidays, version, 'Không tải được ngày lễ.');
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [yearly, setYearly] = useState(false);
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
    <section className="flex flex-col gap-3" aria-label="Ngày lễ quốc gia">
      {error && <Notice type="error" text={error} onClose={() => setError(null)} />}
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Ngày" htmlFor="h-date">
          <ReadableInput id="h-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Tên ngày lễ / nghỉ bù" htmlFor="h-name" className="min-w-[220px]">
          <ReadableInput id="h-name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="pb-2">
          <Checkbox id="h-yearly" label="Lặp lại hằng năm" checked={yearly} onChange={setYearly} />
        </div>
        <PrimaryButton
          disabled={!date || !name.trim() || (yearly && isLeapDay(date))}
          onClick={() =>
            run(async () => {
              await PayrollService.addHoliday(date, name.trim(), yearly);
              setYear(yearOf(date));
              setDate('');
              setName('');
              setYearly(false);
            }, addedHolidayMessage(date, name))
          }
        >
          Thêm
        </PrimaryButton>
        {yearly && isLeapDay(date) && <p className="w-full text-xs text-[var(--status-occ)]">Ngày 29/02 không có ở mọi năm nên không đặt lặp lại hằng năm được.</p>}
      </div>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold">Ngày lễ năm {year}</h2>
        <YearStepper year={year} onChange={setYear} label="danh sách ngày lễ" />
      </div>
      {(holidays.data ?? []).length === 0 ? (
        <Empty text="Năm này chưa có ngày lễ." />
      ) : (
        <ul className="flex flex-col divide-y divide-[var(--border-main)] rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs">
          {orderDaysOff(holidays.data!).map(({ day: h, past, firstPast }) => (
            <React.Fragment key={h.id}>
              {firstPast && <PastDivider />}
              <li className={`flex items-center justify-between px-4 py-2 ${past ? 'opacity-60' : ''}`}>
                <span className="flex flex-wrap items-center gap-2">
                  <span>
                    <strong className="tabular-nums">{vnDate(h.date)}</strong> · {h.name}
                  </span>
                  {h.repeatsYearly && <YearlyTag firstYear={h.firstYear} />}
                </span>
                <DangerButton
                  className="!px-2 !py-1 !text-xs"
                  onClick={() => run(() => PayrollService.deleteHoliday(h.id), h.repeatsYearly ? 'Đã xoá ngày lễ ở mọi năm.' : 'Đã xoá ngày lễ.')}
                >
                  Xoá
                </DangerButton>
              </li>
            </React.Fragment>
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

const REGIONS = ['I', 'II', 'III', 'IV'] as const;

/** Tỷ lệ dạng 0,08 hiển thị thành "8%". */
const percent = (rate: number) => `${(Math.round(rate * 10000) / 100).toLocaleString('vi-VN')}%`;

/** Tổng tỷ lệ bảo hiểm của người lao động và của doanh nghiệp. */
const insuranceTotals = (v: PayrollRuleValues) => ({
  employee: v.employeeSocialRate + v.employeeHealthRate + v.employeeUnemploymentRate,
  employer: v.employerSocialRate + v.employerHealthRate + v.employerUnemploymentRate,
});

/**
 * Các bộ tham số luật theo ngày hiệu lực. Bảng chỉ hiện ngày hiệu lực và căn cứ cho gọn; "Xem chi tiết" mở đủ lương
 * tối thiểu 4 vùng, bảo hiểm, thuế và hệ số. Luật đổi thì thêm bộ mới dựa trên bộ mới nhất; bộ cũ giữ nguyên để tính
 * lại tháng cũ vẫn ra đúng số cũ.
 */
const RulesPanel: React.FC<PanelProps> = ({ version, onChanged }) => {
  const rules = useApiQuery([], fetchRules, version, 'Không tải được tham số luật.');
  const [draft, setDraft] = useState<(PayrollRuleValues & { note: string }) | null>(null);
  const [viewing, setViewing] = useState<RuleSet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = rules.data?.[0]?.values;
  return (
    <section className="flex flex-col gap-3" aria-label="Tham số luật">
      <div className="flex flex-wrap items-start gap-2">
        <PrimaryButton className="ml-auto" disabled={!latest} onClick={() => setDraft({ ...latest!, effectiveFrom: '', note: '' })}>
          Thêm bộ tham số mới
        </PrimaryButton>
      </div>
      {rules.error && <Notice type="error" text={rules.error} />}
      <TableCard label="Tham số luật">
        <thead>
          <tr className={headRow}>
            <th scope="col" className={cell}>
              Hiệu lực từ
            </th>
            <th scope="col" className={cell}>
              Căn cứ
            </th>
            <th scope="col" className={cell}>
              Thao tác
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-main)] tabular-nums">
          {(rules.data ?? []).map((r, i) => (
            <tr key={r.id}>
              <th scope="row" className={`${cell} font-semibold`}>
                {vnDate(r.values.effectiveFrom)}
                {i === 0 && <span className="block text-[11px] font-normal text-[var(--text-muted)]">Mới nhất</span>}
              </th>
              <td className={`${cell} text-left`}>{r.values.note || '—'}</td>
              <td className={cell}>
                <SecondaryButton
                  className="!px-2 !py-1 !text-xs"
                  onClick={() => setViewing(r)}
                  aria-label={`Xem chi tiết bộ tham số hiệu lực từ ${vnDate(r.values.effectiveFrom)}`}
                >
                  Xem chi tiết
                </SecondaryButton>
              </td>
            </tr>
          ))}
        </tbody>
      </TableCard>
      {viewing && <RuleSetDialog ruleSet={viewing} onClose={() => setViewing(null)} />}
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
              <ReadableInput id="r-from" type="date" value={draft.effectiveFrom} onChange={(e) => setDraft({ ...draft, effectiveFrom: e.target.value })} />
            </Field>
            <Field label="Căn cứ pháp lý" htmlFor="r-note">
              <ReadableInput id="r-note" maxLength={500} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
            </Field>
            {RULE_FIELDS.map((f) => (
              <Field key={f.key} label={f.label} htmlFor={`r-${f.key}`}>
                <ReadableInput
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

/** Một dòng "tên: giá trị" trong hộp chi tiết. */
const Row: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex justify-between gap-3 py-1">
    <dt className="text-[var(--text-muted)]">{label}</dt>
    <dd className="font-semibold tabular-nums text-right">{value}</dd>
  </div>
);

/** Toàn bộ con số của một bộ tham số luật, theo nhóm. */
const RuleSetDialog: React.FC<{ ruleSet: RuleSet; onClose: () => void }> = ({ ruleSet, onClose }) => {
  const v = ruleSet.values;
  const { employee, employer } = insuranceTotals(v);
  const limits = [v.taxBracketLimit1, v.taxBracketLimit2, v.taxBracketLimit3, v.taxBracketLimit4];
  const rates = [v.taxRate1, v.taxRate2, v.taxRate3, v.taxRate4, v.taxRate5];
  const bracket = (i: number) =>
    i === 0
      ? `Đến ${formatMoney(limits[0])}`
      : i === rates.length - 1
        ? `Trên ${formatMoney(limits[i - 1])}`
        : `${formatMoney(limits[i - 1])} – ${formatMoney(limits[i])}`;
  const group = 'rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-4 py-3';
  return (
    <Modal
      title={`Tham số luật hiệu lực từ ${vnDate(v.effectiveFrom)}`}
      onClose={onClose}
      wide
      footer={<SecondaryButton onClick={onClose}>Đóng</SecondaryButton>}
    >
      <div className="flex flex-col gap-3 text-xs">
        {v.note && <p className="text-[var(--text-muted)]">Căn cứ: {v.note}</p>}
        <div className="grid gap-3 md:grid-cols-2">
          <section className={group} aria-label="Lương tối thiểu vùng">
            <h3 className="font-bold mb-1">Lương tối thiểu vùng</h3>
            <dl>
              {REGIONS.map((r, i) => (
                <Row
                  key={r}
                  label={`Vùng ${r}`}
                  value={`${formatMoney(v[`minimumWageRegion${i + 1}` as keyof PayrollRuleValues] as number)}/tháng · ${formatMoney(
                    v[`minimumHourlyRegion${i + 1}` as keyof PayrollRuleValues] as number
                  )}/giờ`}
                />
              ))}
            </dl>
          </section>
          <section className={group} aria-label="Bảo hiểm">
            <h3 className="font-bold mb-1">Bảo hiểm</h3>
            <dl>
              <Row label="Mức tham chiếu" value={formatMoney(v.referenceWage)} />
              <Row label="Trần đóng BHXH, BHYT" value={`${v.insuranceCapMultiplier} lần mức tham chiếu`} />
              <Row label="Trần đóng BHTN" value={`${v.unemploymentCapMultiplier} lần lương tối thiểu vùng`} />
              <Row
                label="Người lao động (BHXH + BHYT + BHTN)"
                value={`${percent(v.employeeSocialRate)} + ${percent(v.employeeHealthRate)} + ${percent(v.employeeUnemploymentRate)} = ${percent(employee)}`}
              />
              <Row
                label="Doanh nghiệp (BHXH + BHYT + BHTN)"
                value={`${percent(v.employerSocialRate)} + ${percent(v.employerHealthRate)} + ${percent(v.employerUnemploymentRate)} = ${percent(employer)}`}
              />
              <Row label="Kinh phí công đoàn" value={percent(v.unionFeeRate)} />
            </dl>
          </section>
          <section className={group} aria-label="Thuế thu nhập cá nhân">
            <h3 className="font-bold mb-1">Thuế thu nhập cá nhân</h3>
            <dl>
              <Row label="Giảm trừ bản thân" value={formatMoney(v.personalDeduction)} />
              <Row label="Giảm trừ mỗi người phụ thuộc" value={formatMoney(v.dependentDeduction)} />
              {rates.map((rate, i) => (
                <Row key={i} label={`Bậc ${i + 1}: ${bracket(i)}`} value={percent(rate)} />
              ))}
              <Row label="Hợp đồng dưới 3 tháng" value={`${percent(v.flatTaxRate)} khi từ ${formatMoney(v.flatTaxThreshold)}`} />
              <Row label="Tiền ăn ca miễn thuế tới" value={formatMoney(v.mealTaxExemptCap)} />
            </dl>
          </section>
          <section className={group} aria-label="Làm thêm giờ và làm đêm">
            <h3 className="font-bold mb-1">Làm thêm giờ, làm đêm, thử việc</h3>
            <dl>
              <Row label="Làm thêm ngày thường" value={percent(v.overtimeNormalRate)} />
              <Row label="Làm thêm ngày nghỉ tuần" value={percent(v.overtimeRestDayRate)} />
              <Row label="Làm thêm ngày lễ" value={percent(v.overtimeHolidayRate)} />
              <Row label="Làm đêm (cộng thêm)" value={percent(v.nightPremiumRate)} />
              <Row label="Làm thêm ban đêm (cộng thêm theo lương ngày)" value={percent(v.nightOvertimeExtraRate)} />
              <Row label="Lương thử việc" value={percent(v.probationRate)} />
            </dl>
          </section>
        </div>
      </div>
    </Modal>
  );
};

export default AdminPayrollPage;
