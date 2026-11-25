import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ALL_DAYS, DAY_LONG, DAY_SHORT, MAX_PEAK_WINDOWS, WEEKDAYS, WEEKEND, blankWindow, peakErrorKey, type PeakWindowForm } from './peakSchedule';

interface PeakScheduleEditorProps {
  windows: PeakWindowForm[];
  /** Receives an updater so quick successive edits never work on a stale list. */
  onChange: (update: (windows: PeakWindowForm[]) => PeakWindowForm[]) => void;
  /** Errors from buildPeakWindows ("peakWindows.{row id}.{field}" and "peakWindows"). */
  errors: Record<string, string>;
  /** Shared peak multiplier, shown as the placeholder of the per-window multiplier. */
  sharedMultiplierText: string;
  inputClass: string;
}

const QUICK_DAYS: { label: string; days: number[] }[] = [
  { label: 'T2 – T6', days: WEEKDAYS },
  { label: 'Cuối tuần', days: WEEKEND },
  { label: 'Cả tuần', days: ALL_DAYS },
];

const sameDays = (a: number[], b: number[]) => a.length === b.length && a.every((d) => b.includes(d));

/** List editor of the weekly peak schedule: days, start/end and an optional multiplier per window. */
export const PeakScheduleEditor: React.FC<PeakScheduleEditorProps> = ({ windows, onChange, errors, sharedMultiplierText, inputClass }) => {
  const updateWindow = (id: string, change: (w: PeakWindowForm) => Partial<PeakWindowForm>) =>
    onChange((list) => list.map((w) => (w.id === id ? { ...w, ...change(w) } : w)));
  const update = (id: string, patch: Partial<PeakWindowForm>) => updateWindow(id, () => patch);
  const toggleDay = (id: string, day: number) =>
    updateWindow(id, (w) => ({ days: w.days.includes(day) ? w.days.filter((d) => d !== day) : [...w.days, day].sort((a, b) => a - b) }));

  return (
    <fieldset className="space-y-2" aria-describedby="peak-schedule-help">
      <legend className="text-[11px] font-semibold text-[var(--text-muted)] mb-1">Khung giờ cao điểm (giờ VN)</legend>
      <p id="peak-schedule-help" className="text-[10px] text-[var(--text-muted)]">
        Mỗi khung có ngày áp dụng và hệ số riêng (bỏ trống hệ số = dùng hệ số giờ cao điểm chung). Chỉ phần thời gian xe gửi trong
        khung bị tính thêm theo hệ số; phần ngoài khung tính giá thường. Khung qua nửa đêm tính theo ngày bắt đầu, ví dụ T6 22:00 –
        02:00 áp dụng tới 2 giờ sáng T7. Các khung không được chồng giờ lên nhau.
      </p>

      {windows.length === 0 && (
        <p className="p-2.5 rounded-xl border border-dashed border-[var(--border-main)] text-[var(--text-muted)]">
          Không có giờ cao điểm: bãi chỉ tăng giá khi gần đầy.
        </p>
      )}

      {windows.map((w, index) => {
        const key = peakErrorKey(w.id);
        const label = `Khung giờ ${index + 1}`;
        return (
          <div
            key={w.id}
            role="group"
            aria-label={label}
            className="p-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] space-y-2"
            data-testid={`peak-window-${index}`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-[var(--text-main)] mr-1">{label}</span>
              <div className="flex flex-wrap gap-1" role="group" aria-label={`Ngày áp dụng của ${label.toLowerCase()}`}>
                {ALL_DAYS.map((day) => {
                  const on = w.days.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={on}
                      aria-label={DAY_LONG[day]}
                      onClick={() => toggleDay(w.id, day)}
                      className={`w-8 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        on
                          ? 'bg-[var(--primary)] text-[var(--on-primary)] border-[var(--primary)]'
                          : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      {DAY_SHORT[day]}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-1">
                {QUICK_DAYS.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => update(w.id, { days: [...q.days] })}
                    aria-pressed={sameDays(w.days, q.days)}
                    className="px-2 py-1 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[10px] font-semibold text-[var(--text-muted)] hover:text-[var(--primary)] hover:border-[var(--primary)] cursor-pointer"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onChange((list) => list.filter((x) => x.id !== w.id))}
                aria-label={`Xoá ${label.toLowerCase()}`}
                className="ml-auto flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--border-main)] text-[11px] font-semibold text-[var(--color-error)] hover:bg-[var(--color-error)]/10 cursor-pointer"
              >
                <Trash2 size={13} /> Xoá
              </button>
            </div>
            {errors[`${key}.days`] && (
              <span className="block text-[11px] text-[var(--color-error)]" role="alert">
                {errors[`${key}.days`]}
              </span>
            )}

            <div className="grid grid-cols-3 gap-2 max-w-md">
              <div>
                <label htmlFor={`${w.id}-start`} className="text-[10px] font-semibold text-[var(--text-muted)] block mb-0.5">
                  Từ
                </label>
                <input
                  id={`${w.id}-start`}
                  inputMode="numeric"
                  placeholder="HH:mm"
                  value={w.start}
                  onChange={(e) => update(w.id, { start: e.target.value })}
                  aria-invalid={errors[`${key}.start`] ? true : undefined}
                  className={`${inputClass} ${errors[`${key}.start`] ? 'border-[var(--color-error)]' : 'border-[var(--border-main)]'}`}
                />
              </div>
              <div>
                <label htmlFor={`${w.id}-end`} className="text-[10px] font-semibold text-[var(--text-muted)] block mb-0.5">
                  Đến
                </label>
                <input
                  id={`${w.id}-end`}
                  inputMode="numeric"
                  placeholder="HH:mm"
                  value={w.end}
                  onChange={(e) => update(w.id, { end: e.target.value })}
                  aria-invalid={errors[`${key}.end`] ? true : undefined}
                  className={`${inputClass} ${errors[`${key}.end`] ? 'border-[var(--color-error)]' : 'border-[var(--border-main)]'}`}
                />
              </div>
              <div>
                <label htmlFor={`${w.id}-multiplier`} className="text-[10px] font-semibold text-[var(--text-muted)] block mb-0.5">
                  Hệ số (×)
                </label>
                <input
                  id={`${w.id}-multiplier`}
                  inputMode="decimal"
                  placeholder={`Chung ${sharedMultiplierText}`}
                  value={w.multiplier}
                  onChange={(e) => update(w.id, { multiplier: e.target.value })}
                  aria-invalid={errors[`${key}.multiplier`] ? true : undefined}
                  className={`${inputClass} ${errors[`${key}.multiplier`] ? 'border-[var(--color-error)]' : 'border-[var(--border-main)]'}`}
                />
              </div>
            </div>
            {(['start', 'end', 'multiplier'] as const).map(
              (field) =>
                errors[`${key}.${field}`] && (
                  <span key={field} className="block text-[11px] text-[var(--color-error)]" role="alert">
                    {errors[`${key}.${field}`]}
                  </span>
                ),
            )}
          </div>
        );
      })}

      {errors.peakWindows && (
        <span className="block text-[11px] text-[var(--color-error)]" role="alert">
          {errors.peakWindows}
        </span>
      )}
      <button
        type="button"
        onClick={() => onChange((list) => (list.length >= MAX_PEAK_WINDOWS ? list : [...list, blankWindow()]))}
        disabled={windows.length >= MAX_PEAK_WINDOWS}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-dashed border-[var(--primary)] text-[var(--primary)] text-xs font-bold hover:bg-[var(--primary)]/5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <Plus size={13} /> Thêm khung giờ {windows.length >= MAX_PEAK_WINDOWS ? `(tối đa ${MAX_PEAK_WINDOWS})` : ''}
      </button>
    </fieldset>
  );
};

export default PeakScheduleEditor;
