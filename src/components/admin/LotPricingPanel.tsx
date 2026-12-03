import React, { useEffect, useRef, useState } from 'react';
import { CalendarClock, CheckCircle2, ChevronDown, ChevronUp, DollarSign, History, Pencil, Save, X } from 'lucide-react';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ApiError } from '@/services/api/apiClient';
import type { LotPricingPolicy, UpdatePricingRequest } from '@/domain/entities/pricing-policy.entity';
import { useUserStore } from '@/stores/useUserStore';
import { PeakScheduleEditor } from './PeakScheduleEditor';
import { PeakWeekChart } from './PeakWeekChart';
import {
  buildPeakWindows,
  effectivePeakWindows,
  formatSchedule,
  mapServerPeakErrors,
  sameSchedule,
  toWindowForms,
  type PeakWindowForm,
} from './peakSchedule';

// Bảng giá dịch vụ của một bãi (SRS 3.5.1), dùng API /api/v1/manager/parking-lots/{id}/pricing (giá hiện hành đọc công khai):
// mỗi lần đổi giá là một phiên bản mới (áp dụng ngay hoặc hẹn giờ), phiên bản cũ giữ trong lịch sử.

type NumberField =
  | 'graceMinutes'
  | 'roundingMinutes'
  | 'firstBlockMinutes'
  | 'firstBlockPrice'
  | 'hourlyPrice'
  | 'extendedBlockMinutes'
  | 'extendedBlockPrice'
  | 'overnightFee'
  | 'monthlyFee'
  | 'maxDynamicMultiplier'
  | 'peakMultiplier';

type FieldKind = 'vnd' | 'minutes' | 'multiplier';

interface FieldSpec {
  key: NumberField;
  label: string;
  kind: FieldKind;
  min: number;
  max: number;
  hint?: string;
  /** Used when an older backend does not send the field. */
  fallback?: number;
}

const MAX_VND = 1_000_000_000;

const FIELDS: FieldSpec[] = [
  { key: 'graceMinutes', label: 'Miễn phí (phút)', kind: 'minutes', min: 1, max: 1440, hint: 'Đỗ ngắn hơn thì không tính tiền' },
  { key: 'roundingMinutes', label: 'Làm tròn (phút)', kind: 'minutes', min: 1, max: 1440, hint: 'Bước làm tròn khi tính tiền' },
  { key: 'firstBlockMinutes', label: 'Block đầu (phút)', kind: 'minutes', min: 1, max: 1439, hint: 'Phải ngắn hơn 24 giờ' },
  { key: 'firstBlockPrice', label: 'Giá block đầu (₫)', kind: 'vnd', min: 0, max: MAX_VND },
  { key: 'hourlyPrice', label: 'Giá mỗi giờ tiếp theo (₫)', kind: 'vnd', min: 0, max: MAX_VND },
  { key: 'extendedBlockMinutes', label: 'Block khi đỗ quá 24 giờ (phút)', kind: 'minutes', min: 1, max: 10080 },
  { key: 'extendedBlockPrice', label: 'Giá mỗi block quá 24 giờ (₫)', kind: 'vnd', min: 0, max: MAX_VND },
  { key: 'overnightFee', label: 'Phí qua đêm (₫)', kind: 'vnd', min: 0, max: MAX_VND },
  { key: 'monthlyFee', label: 'Vé tháng (₫)', kind: 'vnd', min: 0, max: MAX_VND },
  {
    key: 'peakMultiplier',
    label: 'Hệ số giờ cao điểm (×)',
    kind: 'multiplier',
    min: 1,
    max: 1.5,
    hint: '1,0 – 1,5; 1,0 = không tăng giá giờ cao điểm',
    fallback: 1.2,
  },
  { key: 'maxDynamicMultiplier', label: 'Hệ số giá động tối đa (×)', kind: 'multiplier', min: 1, max: 1.5, hint: 'Trần của hệ số giờ cao điểm, 1,0 – 1,5 (BR-PAY-05)' },
];

type TimeField = 'overnightStart' | 'overnightEnd';

const TIME_FIELDS: { key: TimeField; label: string; placeholder: string }[] = [
  { key: 'overnightStart', label: 'Qua đêm từ (giờ VN)', placeholder: '22:00' },
  { key: 'overnightEnd', label: 'Qua đêm đến (giờ VN)', placeholder: '06:00' },
];

interface PricingForm {
  values: Record<NumberField, string>;
  overnightStart: string;
  overnightEnd: string;
  peakWindows: PeakWindowForm[];
  applyNow: boolean;
  /** Giờ Việt Nam, dạng của input datetime-local ("YYYY-MM-DDTHH:mm"). */
  effectiveLocal: string;
}

interface PricingData {
  current: LotPricingPolicy | null;
  history: LotPricingPolicy[];
}

// ── Định dạng (giờ hiển thị luôn là giờ Việt Nam, không phụ thuộc máy người dùng) ──

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

const formatVnd = (value: number) => `${Math.round(value).toLocaleString('vi-VN')} ₫`;

const formatMinutes = (minutes: number) => {
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} giờ` : `${hours} giờ ${rest} phút`;
};

const formatMultiplier = (value: number) => `×${value.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}`;

const formatVnDateTime = (iso: string) =>
  new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(iso));

/** "YYYY-MM-DDTHH:mm" giờ Việt Nam → ISO UTC ("…Z"); null nếu sai dạng. */
const vnLocalToUtcIso = (local: string): string | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])) - VN_OFFSET_MS;
  return new Date(utc).toISOString();
};

const formatValue = (spec: FieldSpec, value: number) => {
  if (spec.kind === 'vnd') return formatVnd(value);
  if (spec.kind === 'minutes') return formatMinutes(value);
  return formatMultiplier(value);
};

const valueOf = (p: LotPricingPolicy, spec: FieldSpec): number | undefined => p[spec.key] ?? spec.fallback;

/** Whole weekly schedule as text; older backends without the schedule show their two legacy windows. */
const formatPeakWindows = (p: LotPricingPolicy) => formatSchedule(effectivePeakWindows(p));

// ── Details of one tariff version (shown for the current price and for each version in the history) ──

interface DetailItem {
  key: string;
  label: string;
  value: string;
  /** Value in the previous version, set only when this item changed. */
  previous?: string;
}

const detailItems = (p: LotPricingPolicy, previous?: LotPricingPolicy): DetailItem[] => {
  const item = (key: string, label: string, value: string, prevValue?: string): DetailItem => ({
    key,
    label,
    value,
    previous: prevValue !== undefined && prevValue !== value ? prevValue : undefined,
  });
  return [
    ...FIELDS.map((spec) =>
      item(
        spec.key,
        spec.label.replace(/ \((₫|phút|×|%)\)$/, ''),
        formatValue(spec, valueOf(p, spec) ?? 0),
        previous ? formatValue(spec, valueOf(previous, spec) ?? 0) : undefined,
      ),
    ),
    item(
      'overnightWindow',
      'Khung qua đêm (giờ VN)',
      `${p.overnightStart} – ${p.overnightEnd}`,
      previous ? `${previous.overnightStart} – ${previous.overnightEnd}` : undefined,
    ),
    // Compared as a set: the same windows in another order are not a change
    item(
      'peakWindow',
      'Giờ cao điểm (giờ VN)',
      formatPeakWindows(p),
      previous && !sameSchedule(effectivePeakWindows(p), effectivePeakWindows(previous)) ? formatPeakWindows(previous) : undefined,
    ),
  ];
};

interface PricingDetailsGridProps {
  policy: LotPricingPolicy;
  /** Previous version: items that differ are highlighted with their old value. */
  previous?: LotPricingPolicy;
  /** data-testid prefix; the current price keeps its existing "price-…" ids. */
  testIdPrefix: string;
}

const PricingDetailsGrid: React.FC<PricingDetailsGridProps> = ({ policy, previous, testIdPrefix }) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
    {detailItems(policy, previous).map((d) => (
      <div
        key={d.key}
        className={`p-3 rounded-xl border ${
          d.previous !== undefined
            ? 'border-[var(--status-warning-border)] bg-[var(--status-warning-bg)]'
            : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/60'
        }`}
        data-changed={d.previous !== undefined ? 'true' : undefined}
      >
        <div className="text-[11px] text-[var(--text-muted)]">{d.label}</div>
        <div className="font-bold text-[var(--text-main)] tabular-nums whitespace-normal mt-0.5" data-testid={`${testIdPrefix}-${d.key}`}>
          {d.value}
        </div>
        {d.previous !== undefined && (
          <div className="text-[10px] font-semibold text-[var(--text-muted)] tabular-nums mt-0.5 whitespace-normal">
            Trước: {d.previous}
          </div>
        )}
      </div>
    ))}
    <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)]">
      <div className="text-[11px] text-[var(--text-muted)]">Áp dụng từ</div>
      <div className="font-bold text-[var(--text-main)] tabular-nums mt-0.5">{formatVnDateTime(policy.effectiveFrom)}</div>
    </div>
    {policy.createdAt && (
      <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)]">
        <div className="text-[11px] text-[var(--text-muted)]">Tạo lúc</div>
        <div className="font-bold text-[var(--text-main)] tabular-nums mt-0.5">{formatVnDateTime(policy.createdAt)}</div>
      </div>
    )}
    <div className="col-span-full p-3 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)]">
      <PeakWeekChart windows={effectivePeakWindows(policy)} sharedMultiplier={policy.peakMultiplier ?? 1.2} testIdPrefix={`${testIdPrefix}-week`} />
    </div>
  </div>
);

// ── Form ──

const toForm = (p: LotPricingPolicy): PricingForm => ({
  values: Object.fromEntries(FIELDS.map((f) => [f.key, String(valueOf(p, f) ?? '')])) as Record<NumberField, string>,
  overnightStart: p.overnightStart,
  overnightEnd: p.overnightEnd,
  peakWindows: toWindowForms(effectivePeakWindows(p)),
  applyNow: true,
  effectiveLocal: '',
});

/** Cho phép gõ "30.000" hoặc "30 000" cho tiền, "1,5" cho hệ số. */
const parseField = (spec: FieldSpec, raw: string): number | null => {
  const text = raw.trim();
  if (!text) return null;
  if (spec.kind === 'multiplier') {
    const value = Number(text.replace(',', '.'));
    return Number.isFinite(value) ? value : null;
  }
  const digits = text.replace(/[.\s,]/g, '');
  return /^-?\d+$/.test(digits) ? Number(digits) : null;
};

const fieldError = (spec: FieldSpec, value: number | null): string | null => {
  if (value === null) return 'Vui lòng nhập số hợp lệ.';
  if (spec.kind === 'vnd' && (value < 0 || value > MAX_VND)) return 'Giá phải là số nguyên VND từ 0 đến 1.000.000.000.';
  if (spec.kind === 'minutes' && (value < spec.min || value > spec.max)) {
    return spec.key === 'firstBlockMinutes' ? 'Block đầu phải ngắn hơn 1440 phút (24 giờ).' : `Số phút phải từ ${spec.min} đến ${spec.max}.`;
  }
  if (spec.kind === 'multiplier' && (value < spec.min || value > spec.max)) return `${spec.label.replace(' (×)', '')} phải từ 1,0 đến 1,5.`;
  return null;
};

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Kiểm tra giống backend; trả về body gửi đi hoặc lỗi theo từng trường. */
const buildRequest = (form: PricingForm): { body?: UpdatePricingRequest; errors: Record<string, string> } => {
  const errors: Record<string, string> = {};
  const body: UpdatePricingRequest = {};

  for (const spec of FIELDS) {
    const value = parseField(spec, form.values[spec.key]);
    const error = fieldError(spec, value);
    if (error) errors[spec.key] = error;
    else body[spec.key] = value as number;
  }

  if (!TIME_PATTERN.test(form.overnightStart)) errors.overnightStart = 'Giờ phải có dạng HH:mm, ví dụ 22:00.';
  if (!TIME_PATTERN.test(form.overnightEnd)) errors.overnightEnd = 'Giờ phải có dạng HH:mm, ví dụ 06:00.';
  if (!errors.overnightStart && !errors.overnightEnd && form.overnightStart === form.overnightEnd) {
    errors.overnightEnd = 'Giờ bắt đầu và giờ kết thúc qua đêm không được trùng nhau.';
  }
  body.overnightStart = form.overnightStart;
  body.overnightEnd = form.overnightEnd;

  // The weekly schedule replaces the legacy peak fields, so they are not sent
  const schedule = buildPeakWindows(form.peakWindows);
  Object.assign(errors, schedule.errors);
  if (schedule.windows) body.peakWindows = schedule.windows;

  if (form.applyNow) {
    body.effectiveFrom = null;
  } else {
    const iso = vnLocalToUtcIso(form.effectiveLocal);
    if (!iso) errors.effectiveFrom = 'Vui lòng chọn thời điểm áp dụng.';
    else if (new Date(iso).getTime() <= Date.now()) errors.effectiveFrom = 'Thời điểm áp dụng phải ở tương lai.';
    else body.effectiveFrom = iso;
  }

  return Object.keys(errors).length > 0 ? { errors } : { body, errors };
};

/** True when the request would save exactly the tariff in force (the backend refuses it too). */
const isUnchanged = (body: UpdatePricingRequest, current: LotPricingPolicy) =>
  FIELDS.every((spec) => body[spec.key] === valueOf(current, spec)) &&
  body.overnightStart === current.overnightStart &&
  body.overnightEnd === current.overnightEnd &&
  sameSchedule(body.peakWindows ?? [], effectivePeakWindows(current));

const loadPricing = async (lotId: string, withHistory: boolean): Promise<PricingData> => {
  const [current, history] = await Promise.all([
    ParkingLotService.getCurrentPricing(lotId),
    // Lịch sử chỉ chủ bãi (Manager) xem được
    withHistory ? ParkingLotService.getPricingHistory(lotId) : Promise.resolve([]),
  ]);
  return { current, history };
};

const inputClass =
  'w-full px-3 py-1.5 rounded-xl border bg-[var(--bg-surface-2)] text-xs font-semibold focus:outline-none focus:border-[var(--primary)] ' +
  // index.css ép màu chữ của mọi input (!important) cho thẻ nền sáng; ở đây theo màu chữ của giao diện
  '![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)]';

const versionBadge = (p: LotPricingPolicy) =>
  p.isCurrent
    ? { text: 'Đang áp dụng', className: 'bg-[var(--status-success-bg)] text-[var(--status-avail-text)] border-[var(--status-success-border)]' }
    : p.isScheduled
      ? { text: 'Hẹn giờ', className: 'bg-[var(--status-info-bg)] text-[var(--status-info)] border-[var(--status-info-border)]' }
      : { text: 'Hết hiệu lực', className: 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]' };

interface LotPricingPanelProps {
  lotId: string;
  /** Hiển thị như trang chính độc lập thay vì panel nhúng trong chi tiết bãi. */
  standalone?: boolean;
  /** Gọi sau khi tạo phiên bản mới (để trang cha cập nhật giá hiển thị). */
  onPricingChanged?: (created: LotPricingPolicy) => void;
}

export const LotPricingPanel: React.FC<LotPricingPanelProps> = ({ lotId, standalone = false, onPricingChanged }) => {
  // Chủ bãi (Manager) đổi giá và xem lịch sử; vai trò khác chỉ xem giá hiện hành
  const canEdit = useUserStore((s) => s.role) === 'manager';
  const [data, setData] = useState<PricingData | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [form, setForm] = useState<PricingForm | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [expandedVersionId, setExpandedVersionId] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // The form is long (schedule + week chart): bring the first error into view after a refused save
  useEffect(() => {
    if (!serverError && Object.keys(errors).length === 0) return;
    formRef.current?.querySelector('[role="alert"]')?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  }, [errors, serverError]);

  useEffect(() => {
    let alive = true;
    loadPricing(lotId, canEdit).then((result) => {
      if (alive) setData(result);
    });
    return () => {
      alive = false;
    };
  }, [lotId, canEdit, reloadKey]);

  const current = data?.current ?? null;
  const history = data?.history ?? [];
  const expandedIndex = history.findIndex((p) => p.id === expandedVersionId);
  const expandedVersion = expandedIndex >= 0 ? history[expandedIndex] : null;
  // History is newest first, so the previous version is the next item
  const expandedPrevious = expandedIndex >= 0 ? history[expandedIndex + 1] : undefined;
  const expandedChangedCount =
    expandedVersion && expandedPrevious ? detailItems(expandedVersion, expandedPrevious).filter((d) => d.previous !== undefined).length : 0;

  const startEdit = () => {
    if (!current) return;
    setForm(toForm(current));
    setErrors({});
    setServerError(null);
    setNotice(null);
  };

  const cancelEdit = () => {
    setForm(null);
    setErrors({});
    setServerError(null);
  };

  const setValue = (key: NumberField, value: string) =>
    setForm((f) => (f ? { ...f, values: { ...f.values, [key]: value } } : f));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const { body, errors: clientErrors } = buildRequest(form);
    setErrors(clientErrors);
    setServerError(null);
    if (!body) return;
    // A scheduled version is compared on the server with the version in force at that time
    if (body.effectiveFrom === null && current && isUnchanged(body, current)) {
      setServerError('Bạn chưa thay đổi gì so với bảng giá đang áp dụng. Hãy sửa ít nhất một mục rồi lưu.');
      return;
    }

    setSaving(true);
    try {
      const created = await ParkingLotService.updatePricing(lotId, body);
      setForm(null);
      setNotice(
        created
          ? created.isScheduled
            ? `Đã tạo phiên bản ${created.version}, áp dụng từ ${formatVnDateTime(created.effectiveFrom)}.`
            : `Đã tạo phiên bản ${created.version}, áp dụng ngay.`
          : 'Đã lưu bảng giá mới.',
      );
      if (created) onPricingChanged?.(created);
      setReloadKey((k) => k + 1);
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message);
        if (error.errors) {
          const serverErrors = Object.fromEntries(Object.entries(error.errors).map(([k, v]) => [k, v[0]]));
          setErrors(mapServerPeakErrors(serverErrors, form.peakWindows));
        }
      } else {
        setServerError('Không lưu được bảng giá. Vui lòng thử lại.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={`${standalone ? '' : 'mt-4 '}p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs text-xs`}
      data-testid="lot-pricing-panel"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-3.5 border-b border-[var(--border-main)]">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)]">
            <DollarSign size={18} />
          </div>
          <div>
            <h4 className="font-bold text-xs sm:text-sm text-[var(--text-main)] flex items-center gap-2">
              Bảng giá dịch vụ
              {current && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[var(--bg-surface-2)] text-[var(--text-muted)] border border-[var(--border-main)] tabular-nums">
                  phiên bản {current.version}
                </span>
              )}
            </h4>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Tiền là số nguyên VND. Mỗi lần đổi giá tạo một phiên bản mới; phiên đỗ đã bắt đầu vẫn tính theo giá cũ.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {notice && (
            <span className="text-xs font-semibold text-[var(--status-avail-text)] flex items-center gap-1.5">
              <CheckCircle2 size={14} className="shrink-0" />
              <span>{notice}</span>
            </span>
          )}
          {canEdit && current && !form && (
            <button
              type="button"
              onClick={startEdit}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Pencil size={13} />
              <span>Đổi giá</span>
            </button>
          )}
        </div>
      </div>

      {!data && <p className="text-[var(--text-muted)]">Đang tải bảng giá...</p>}
      {data && !current && <p className="text-[var(--danger-text)]">Không tải được bảng giá của bãi này.</p>}

      {/* Bảng giá đang áp dụng */}
      {current && !form && <PricingDetailsGrid policy={current} testIdPrefix="price" />}
      {current && !canEdit && <p className="mt-2.5 text-[11px] text-[var(--text-muted)]">Chỉ chủ bãi được đổi giá và xem lịch sử phiên bản.</p>}

      {/* Form đổi giá (ngay trên trang, không mở popup) */}
      {form && (
        <form ref={formRef} onSubmit={handleSave} noValidate className="space-y-3" aria-label="Đổi giá">
          {serverError && (
            <div role="alert" className="p-2.5 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-[var(--danger-text)] font-semibold">
              {serverError}
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
            {FIELDS.map((spec) => (
              <div key={spec.key}>
                <label htmlFor={`pricing-${spec.key}`} className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
                  {spec.label} <span className="text-[var(--danger-text)]">*</span>
                </label>
                <input
                  id={`pricing-${spec.key}`}
                  inputMode={spec.kind === 'multiplier' ? 'decimal' : 'numeric'}
                  value={form.values[spec.key]}
                  onChange={(e) => setValue(spec.key, e.target.value)}
                  aria-invalid={errors[spec.key] ? true : undefined}
                  className={`${inputClass} ${errors[spec.key] ? 'border-[var(--danger-text)]' : 'border-[var(--border-main)]'}`}
                />
                {errors[spec.key] ? (
                  <span className="text-[11px] text-[var(--danger-text)]" role="alert">{errors[spec.key]}</span>
                ) : (
                  spec.hint && <span className="text-[10px] text-[var(--text-muted)]">{spec.hint}</span>
                )}
              </div>
            ))}
            {TIME_FIELDS.map(({ key, label, placeholder }) => (
              <div key={key}>
                <label htmlFor={`pricing-${key}`} className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
                  {label} <span className="text-[var(--danger-text)]">*</span>
                </label>
                <input
                  id={`pricing-${key}`}
                  placeholder={placeholder}
                  value={form[key]}
                  onChange={(e) => setForm((f) => (f ? { ...f, [key]: e.target.value } : f))}
                  aria-invalid={errors[key] ? true : undefined}
                  className={`${inputClass} ${errors[key] ? 'border-[var(--danger-text)]' : 'border-[var(--border-main)]'}`}
                />
                {errors[key] && <span className="text-[11px] text-[var(--danger-text)]" role="alert">{errors[key]}</span>}
              </div>
            ))}
          </div>
          <div className="grid gap-3 xl:grid-cols-2">
            <PeakScheduleEditor
              windows={form.peakWindows}
              onChange={(update) => setForm((f) => (f ? { ...f, peakWindows: update(f.peakWindows) } : f))}
              errors={errors}
              sharedMultiplierText={`×${(form.values.peakMultiplier || '1.2').replace('.', ',')}`}
              inputClass={inputClass}
            />
            <PeakWeekChart
              windows={buildPeakWindows(form.peakWindows).windows ?? form.peakWindows.map((w) => ({ ...w, multiplier: null }))}
              sharedMultiplier={Number(form.values.peakMultiplier.replace(',', '.')) || 1.2}
              testIdPrefix="peak-week-form"
            />
          </div>
          <p data-testid="dynamic-pricing-rule-note" className="text-[11px] text-[var(--text-muted)]">
            Chỉ phần thời gian xe gửi trong khung bị tính thêm theo hệ số; phần ngoài khung tính giá thường. Bãi đầy hay vắng
            không làm đổi giá. Đặt trước chốt giá lúc đặt. Đặt hệ số tối đa 1,0 để tắt giá động.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--border-main)]">
            <label className="inline-flex items-center gap-2 font-semibold text-[var(--text-main)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.applyNow}
                onChange={(e) => setForm((f) => (f ? { ...f, applyNow: e.target.checked } : f))}
                className="w-4 h-4 accent-[var(--primary)]"
              />
              Áp dụng ngay
            </label>
            {!form.applyNow && (
              <div className="flex items-center gap-2">
                <label htmlFor="pricing-effectiveFrom" className="flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)]">
                  <CalendarClock size={13} /> Áp dụng từ (giờ VN)
                </label>
                <input
                  id="pricing-effectiveFrom"
                  type="datetime-local"
                  value={form.effectiveLocal}
                  onChange={(e) => setForm((f) => (f ? { ...f, effectiveLocal: e.target.value } : f))}
                  aria-invalid={errors.effectiveFrom ? true : undefined}
                  className={`${inputClass} w-auto ${errors.effectiveFrom ? 'border-[var(--danger-text)]' : 'border-[var(--border-main)]'}`}
                />
                {errors.effectiveFrom && <span className="text-[11px] text-[var(--danger-text)]" role="alert">{errors.effectiveFrom}</span>}
              </div>
            )}
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={cancelEdit}
                disabled={saving}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] cursor-pointer disabled:opacity-50"
              >
                <X size={13} /> Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Save size={13} /> {saving ? 'Đang lưu...' : 'Lưu phiên bản mới'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Lịch sử phiên bản (Admin) */}
      {canEdit && data && data.history.length > 0 && (
        <div className="mt-5 pt-4 border-t border-[var(--border-main)]">
          <div className="flex items-center gap-2 font-bold text-[var(--text-main)] mb-2.5">
            <History size={14} className="text-[var(--primary)]" />
            <span>Lịch sử phiên bản</span>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-surface-2)] text-[var(--text-muted)] border border-[var(--border-main)] tabular-nums">
              {data.history.length}
            </span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[var(--border-main)]">
            <table className="w-full text-left whitespace-nowrap" aria-label="Lịch sử bảng giá">
              <thead className="bg-[var(--bg-surface-2)] text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <tr>
                  <th className="px-3.5 py-2.5">Phiên bản</th>
                  <th className="px-3.5 py-2.5">Áp dụng từ (giờ VN)</th>
                  <th className="px-3.5 py-2.5">Trạng thái</th>
                  <th className="px-3.5 py-2.5">Block đầu</th>
                  <th className="px-3.5 py-2.5">Mỗi giờ</th>
                  <th className="px-3.5 py-2.5">Qua đêm</th>
                  <th className="px-3.5 py-2.5">Vé tháng</th>
                  <th className="px-3.5 py-2.5">Hệ số</th>
                </tr>
              </thead>
              <tbody>
                {data.history.map((p) => {
                  const badge = versionBadge(p);
                  const expanded = expandedVersion?.id === p.id;
                  return (
                    <tr
                      key={p.id}
                      className={`border-t border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] transition-colors ${expanded ? 'bg-[var(--primary-soft)]/50' : ''}`}
                      data-testid={`pricing-version-${p.version}`}
                    >
                      <td className="px-3.5 py-2.5">
                        {/* First column, so the toggle stays visible when the table scrolls sideways on phones */}
                        <button
                          type="button"
                          onClick={() => setExpandedVersionId(expanded ? null : p.id)}
                          aria-expanded={expanded}
                          aria-controls={expanded ? 'pricing-version-detail' : undefined}
                          aria-label={`${expanded ? 'Ẩn' : 'Xem'} chi tiết phiên bản ${p.version}`}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold tabular-nums cursor-pointer hover:border-[var(--primary)] hover:text-[var(--primary)] ${
                            expanded
                              ? 'border-[var(--primary)] text-[var(--primary)] bg-[var(--bg-surface)]'
                              : 'border-[var(--border-main)] text-[var(--text-main)] bg-[var(--bg-surface)]'
                          }`}
                        >
                          v{p.version}
                          {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        </button>
                      </td>
                      <td className="px-3.5 py-2.5 tabular-nums">{formatVnDateTime(p.effectiveFrom)}</td>
                      <td className="px-3.5 py-2.5">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badge.className}`}>{badge.text}</span>
                      </td>
                      <td className="px-3.5 py-2.5 font-medium tabular-nums">{formatMinutes(p.firstBlockMinutes)} · {formatVnd(p.firstBlockPrice)}</td>
                      <td className="px-3.5 py-2.5 font-medium tabular-nums">{formatVnd(p.hourlyPrice)}</td>
                      <td className="px-3.5 py-2.5 font-medium tabular-nums">{formatVnd(p.overnightFee)}</td>
                      <td className="px-3.5 py-2.5 font-medium tabular-nums">{formatVnd(p.monthlyFee)}</td>
                      <td className="px-3.5 py-2.5 font-medium tabular-nums">{formatMultiplier(p.maxDynamicMultiplier)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">Bấm số phiên bản để xem đầy đủ bảng giá của phiên bản đó.</p>

          {/* Outside the scrolling table so the details fit the screen width */}
          {expandedVersion && (
            <section
              id="pricing-version-detail"
              aria-label={`Chi tiết phiên bản ${expandedVersion.version}`}
              className="mt-3 p-3.5 rounded-xl border border-[var(--border-accent)] bg-[var(--bg-surface)]"
              data-testid={`pricing-version-detail-${expandedVersion.version}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                <div>
                  <div className="font-bold text-[var(--text-main)]">Chi tiết phiên bản {expandedVersion.version}</div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {expandedPrevious
                      ? expandedChangedCount > 0
                        ? `Đổi ${expandedChangedCount} mục so với phiên bản ${expandedPrevious.version} (tô màu, kèm giá trước đó).`
                        : `Giữ nguyên mọi mục so với phiên bản ${expandedPrevious.version}.`
                      : 'Phiên bản đầu tiên của bãi.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedVersionId(null)}
                  aria-label={`Đóng chi tiết phiên bản ${expandedVersion.version}`}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                >
                  <X size={13} /> Đóng
                </button>
              </div>
              <PricingDetailsGrid policy={expandedVersion} previous={expandedPrevious} testIdPrefix={`v${expandedVersion.version}-price`} />
            </section>
          )}
        </div>
      )}
    </div>
  );
};

export default LotPricingPanel;
