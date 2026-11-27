import React, { useState } from 'react';
import { CalendarDays, Layers, MapPinned } from 'lucide-react';
import { Checkbox, DangerButton, Field, Modal, Notice, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import { toApiErrorInfo, useApiQuery } from '@/components/admin/adminHelpers';
import { Empty, TableCard, cell, headRow, vnDate, ReadableInput, ReadableSelect, YearStepper, YearlyTag, PastDivider, isLeapDay, orderDaysOff, yearOf } from '@/components/payroll/PayrollUi';
import { addedLotDayMessage } from '@/components/payroll/dayOffMessages';
import { CATEGORY_LABELS, WEEKDAY_LABELS, type PayGrade, type PayGradeCategory, type PayGradeFormValues, type WeekDay } from '@/domain/entities/payroll.entity';
import { PayrollService, formatMoney } from '@/services/api/payroll.service';

const fetchSetting = (lotId: string) => PayrollService.getLotSetting(lotId);
const fetchGrades = (lotId: string) => PayrollService.getGrades(lotId, true);
const fetchHolidays = (lotId: string, year: number) => PayrollService.getLotHolidays(lotId, year);

const REGIONS = ['I', 'II', 'III', 'IV'] as const;
const regionName = (region: number) => `vùng ${REGIONS[region - 1]}`;

interface PayrollSettingsPanelProps {
  lotId: string;
  version: number;
  onChanged: (message: string) => void;
}

/**
 * Cài đặt lương của bãi do quản lý bãi tự làm: vùng lương tối thiểu và ngày nghỉ hằng tuần, thang lương riêng của bãi,
 * ngày nghỉ có lương riêng của bãi (ngày lễ quốc gia do hệ thống quản lý, chỉ xem).
 */
export const PayrollSettingsPanel: React.FC<PayrollSettingsPanelProps> = ({ lotId, version, onChanged }) => (
  <div className="flex flex-col gap-5">
    <RegionSection lotId={lotId} version={version} onChanged={onChanged} />
    <GradesSection lotId={lotId} version={version} onChanged={onChanged} />
    <DaysOffSection lotId={lotId} version={version} onChanged={onChanged} />
  </div>
);

const sectionTitle = 'flex items-center gap-1.5 text-sm font-bold';

/** Vùng lương và ngày nghỉ tuần; chọn vùng có lương tối thiểu thấp hơn phải xác nhận, và hệ thống ghi lại ai đổi. */
const RegionSection: React.FC<PayrollSettingsPanelProps> = ({ lotId, version, onChanged }) => {
  const setting = useApiQuery([lotId], fetchSetting, version, 'Không tải được thiết lập lương.');
  const [region, setRegion] = useState<number | null>(null);
  const [rest, setRest] = useState<WeekDay | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savedRegion = setting.data?.region ?? 1;
  const currentRegion = region ?? savedRegion;
  const currentRest = rest ?? setting.data?.weeklyRestDay ?? 'Sunday';

  const save = async () => {
    setConfirming(false);
    setError(null);
    try {
      await PayrollService.saveLotSetting(lotId, currentRegion, currentRest);
      setRegion(null);
      setRest(null);
      onChanged('Đã lưu vùng lương và ngày nghỉ của bãi.');
    } catch (e) {
      setError(toApiErrorInfo(e).message);
    }
  };

  return (
    <section className="flex flex-col gap-2" aria-label="Vùng lương và ngày nghỉ tuần">
      <h3 className={sectionTitle}>
        <MapPinned size={15} aria-hidden="true" />
        Vùng lương và ngày nghỉ tuần
      </h3>
      {setting.error && <Notice type="error" text={setting.error} />}
      {error && <Notice type="error" text={error} onClose={() => setError(null)} />}
      <div className="flex flex-wrap items-end gap-2 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-4 py-3">
        <Field label="Vùng lương tối thiểu" htmlFor="lot-region">
          <ReadableSelect id="lot-region" value={currentRegion} onChange={(e) => setRegion(Number(e.target.value))}>
            {[1, 2, 3, 4].map((r) => (
              <option key={r} value={r}>
                Vùng {REGIONS[r - 1]}
              </option>
            ))}
          </ReadableSelect>
        </Field>
        <Field label="Nghỉ hằng tuần" htmlFor="lot-rest">
          <ReadableSelect id="lot-rest" value={currentRest} onChange={(e) => setRest(e.target.value as WeekDay)}>
            {(Object.keys(WEEKDAY_LABELS) as WeekDay[]).map((d) => (
              <option key={d} value={d}>
                {WEEKDAY_LABELS[d]}
              </option>
            ))}
          </ReadableSelect>
        </Field>
        <PrimaryButton disabled={!setting.data} onClick={() => (currentRegion > savedRegion ? setConfirming(true) : save())}>
          Lưu
        </PrimaryButton>
        <p className="w-full text-[11px] text-[var(--text-muted)]">
          {setting.data?.isDefault && 'Bãi đang dùng mặc định: vùng I, nghỉ Chủ nhật.'}
          {setting.data?.updatedAt &&
            ` Đổi lần cuối: ${setting.data.updatedByName ?? 'không rõ'}, ${new Date(setting.data.updatedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}.`}
        </p>
      </div>
      {confirming && (
        <Modal
          title="Chọn vùng lương thấp hơn?"
          onClose={() => setConfirming(false)}
          footer={
            <>
              <SecondaryButton onClick={() => setConfirming(false)}>Hủy</SecondaryButton>
              <DangerButton onClick={save}>Vẫn đổi sang {regionName(currentRegion)}</DangerButton>
            </>
          }
        >
          <p className="text-xs">
            {regionName(currentRegion)[0].toUpperCase() + regionName(currentRegion).slice(1)} có lương tối thiểu thấp hơn {regionName(savedRegion)}. Vùng lương
            do địa chỉ hành chính của bãi quyết định theo nghị định về lương tối thiểu vùng; chọn vùng thấp hơn thực tế là trả lương dưới mức luật cho phép. Chỉ
            đổi khi địa chỉ bãi thật sự thuộc {regionName(currentRegion)}. Hệ thống sẽ ghi lại người đổi và thời điểm đổi.
          </p>
        </Modal>
      )}
    </section>
  );
};

const emptyGrade: PayGradeFormValues = { code: '', title: '', category: 'Staff', level: 1, monthlySalary: 6000000, positionAllowance: 0, isActive: true };

/** Thang lương riêng của bãi (Điều 93 BLLĐ); bậc đang dùng không được thấp hơn lương tối thiểu vùng của bãi. */
const GradesSection: React.FC<PayrollSettingsPanelProps> = ({ lotId, version, onChanged }) => {
  const grades = useApiQuery([lotId], fetchGrades, version, 'Không tải được bậc lương.');
  const [editing, setEditing] = useState<PayGrade | 'new' | null>(null);
  return (
    <section className="flex flex-col gap-2" aria-label="Bậc lương của bãi">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className={sectionTitle}>
          <Layers size={15} aria-hidden="true" />
          Bậc lương của bãi
        </h3>
        <PrimaryButton className="ml-auto" onClick={() => setEditing('new')}>
          Thêm bậc lương
        </PrimaryButton>
      </div>
      {grades.error && <Notice type="error" text={grades.error} />}
      <TableCard label="Bậc lương của bãi">
        <thead>
          <tr className={headRow}>
            <th scope="col" className={cell}>
              Mã
            </th>
            <th scope="col" className={cell}>
              Tên
            </th>
            <th scope="col" className={cell}>
              Nhóm
            </th>
            <th scope="col" className={cell}>
              Lương tháng
            </th>
            <th scope="col" className={cell}>
              Phụ cấp chức vụ
            </th>
            <th scope="col" className={cell}>
              Đang dùng
            </th>
            <th scope="col" className={cell}>
              Thao tác
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-main)] tabular-nums">
          {(grades.data ?? []).map((g) => (
            <tr key={g.id}>
              <th scope="row" className={`${cell} font-semibold`}>
                {g.code}
              </th>
              <td className={cell}>{g.title}</td>
              <td className={cell}>{CATEGORY_LABELS[g.category]}</td>
              <td className={cell}>{formatMoney(g.monthlySalary)}</td>
              <td className={cell}>{formatMoney(g.positionAllowance)}</td>
              <td className={cell}>{g.isActive ? 'Có' : 'Không'}</td>
              <td className={cell}>
                <SecondaryButton className="!px-2 !py-1 !text-xs" onClick={() => setEditing(g)} aria-label={`Sửa bậc ${g.code}`}>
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
            await PayrollService.saveGrade(lotId, values, editing === 'new' ? undefined : editing.id);
            onChanged('Đã lưu bậc lương.');
          }}
        />
      )}
    </section>
  );
};

/** Thêm hoặc sửa một bậc lương của bãi. */
const GradeDialog: React.FC<{ grade: PayGrade | null; onSave: (values: PayGradeFormValues) => Promise<void>; onClose: () => void }> = ({
  grade,
  onSave,
  onClose,
}) => {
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
          <ReadableInput id="g-code" maxLength={30} value={values.code} onChange={(e) => set('code', e.target.value)} />
        </Field>
        <Field label="Nhóm" htmlFor="g-cat">
          <ReadableSelect id="g-cat" value={values.category} onChange={(e) => set('category', e.target.value as PayGradeCategory)}>
            {(Object.keys(CATEGORY_LABELS) as PayGradeCategory[]).map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </ReadableSelect>
        </Field>
        <Field label="Tên" htmlFor="g-title" required className="col-span-2">
          <ReadableInput id="g-title" maxLength={100} value={values.title} onChange={(e) => set('title', e.target.value)} />
        </Field>
        <Field label="Bậc" htmlFor="g-level">
          <ReadableInput id="g-level" type="number" min={1} max={20} value={values.level} onChange={(e) => set('level', Number(e.target.value))} />
        </Field>
        <Field label="Lương tháng" htmlFor="g-salary">
          <ReadableInput id="g-salary" type="number" min={0} value={values.monthlySalary} onChange={(e) => set('monthlySalary', Number(e.target.value))} />
        </Field>
        <Field label="Phụ cấp chức vụ" htmlFor="g-pos">
          <ReadableInput id="g-pos" type="number" min={0} value={values.positionAllowance} onChange={(e) => set('positionAllowance', Number(e.target.value))} />
        </Field>
        <div className="flex items-end">
          <Checkbox id="g-active" label="Đang dùng" checked={values.isActive} onChange={(c) => set('isActive', c)} />
        </div>
        <p className="col-span-2 text-[var(--text-muted)]">Bậc đang dùng phải có lương tháng không thấp hơn lương tối thiểu vùng của bãi.</p>
      </div>
    </Modal>
  );
};

/** Ngày nghỉ có lương: ngày lễ quốc gia (chỉ xem) và ngày nghỉ riêng của bãi (thêm / xoá), trả lương như ngày lễ. */
const DaysOffSection: React.FC<PayrollSettingsPanelProps> = ({ lotId, version, onChanged }) => {
  const [year, setYear] = useState(new Date().getFullYear());
  const [local, setLocal] = useState(0);
  const days = useApiQuery([lotId, year], fetchHolidays, version + local, 'Không tải được ngày nghỉ.');
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [yearly, setYearly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<unknown>, message: string) => {
    setError(null);
    try {
      await action();
      setLocal((x) => x + 1);
      onChanged(message);
    } catch (e) {
      setError(toApiErrorInfo(e).message);
    }
  };

  return (
    <section className="flex flex-col gap-2" aria-label="Ngày nghỉ của bãi">
      <h3 className={sectionTitle}>
        <CalendarDays size={15} aria-hidden="true" />
        Ngày nghỉ có lương
      </h3>
      {error && <Notice type="error" text={error} onClose={() => setError(null)} />}
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Ngày" htmlFor="d-date">
          <ReadableInput id="d-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Tên ngày nghỉ của bãi" htmlFor="d-name" className="min-w-[220px]">
          <ReadableInput id="d-name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <div className="pb-2">
          <Checkbox id="d-yearly" label="Lặp lại hằng năm" checked={yearly} onChange={setYearly} />
        </div>
        <PrimaryButton
          disabled={!date || !name.trim() || (yearly && isLeapDay(date))}
          onClick={() =>
            run(async () => {
              await PayrollService.addLotHoliday(lotId, date, name.trim(), yearly);
              setYear(yearOf(date));
              setDate('');
              setName('');
              setYearly(false);
            }, addedLotDayMessage(date, name))
          }
        >
          Thêm ngày nghỉ
        </PrimaryButton>
        {yearly && isLeapDay(date) && <p className="w-full text-xs text-[var(--status-occ)]">Ngày 29/02 không có ở mọi năm nên không đặt lặp lại hằng năm được.</p>}
      </div>
      <p className="text-[11px] text-[var(--text-muted)]">
        Ngày lễ quốc gia do hệ thống quản lý theo luật, bãi không bỏ được. Bãi có thể thêm ngày nghỉ có lương riêng (ví dụ ngày thành lập), tính lương như ngày
        lễ. Chọn "Lặp lại hằng năm" để ngày đó tự có ở các năm sau; bỏ chọn nếu chỉ nghỉ trong năm đó.
      </p>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold">Ngày nghỉ năm {year}</span>
        <YearStepper year={year} onChange={setYear} label="danh sách ngày nghỉ" />
      </div>
      {days.error && <Notice type="error" text={days.error} />}
      {(days.data ?? []).length === 0 ? (
        <Empty text="Năm này chưa có ngày nghỉ." />
      ) : (
        <ul className="flex flex-col divide-y divide-[var(--border-main)] rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs">
          {orderDaysOff(days.data!).map(({ day: h, past, firstPast }) => (
            <React.Fragment key={h.id}>
              {firstPast && <PastDivider />}
              <li className={`flex items-center justify-between gap-2 px-4 py-2 ${past ? 'opacity-60' : ''}`}>
                <span className="flex flex-wrap items-center gap-2">
                  <span>
                    <strong className="tabular-nums">{vnDate(h.date)}</strong> · {h.name}
                  </span>
                  {h.repeatsYearly && <YearlyTag firstYear={h.firstYear} />}
                </span>
                {h.isLotDay ? (
                  <DangerButton
                    className="!px-2 !py-1 !text-xs"
                    aria-label={`Xoá ngày nghỉ ${h.name}`}
                    onClick={() =>
                      run(() => PayrollService.deleteLotHoliday(lotId, h.id), h.repeatsYearly ? 'Đã xoá ngày nghỉ của bãi ở mọi năm.' : 'Đã xoá ngày nghỉ của bãi.')
                    }
                  >
                    Xoá
                  </DangerButton>
                ) : (
                  <span className="rounded-full border border-[var(--border-main)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">Lễ quốc gia</span>
                )}
              </li>
            </React.Fragment>
          ))}
        </ul>
      )}
    </section>
  );
};

export default PayrollSettingsPanel;
