import React, { useMemo, useState, useEffect } from 'react';
import { Calendar, Clock, Sun, Moon, AlertTriangle } from 'lucide-react';
import { BlendedStepperBlock } from './BlendedStepperBlock';

export interface DateTimeCombinedBlockPickerProps {
  dateValue: string; // "YYYY-MM-DD"
  timeValue: string; // "HH:mm" (24h)
  onDateChange: (dateStr: string) => void;
  onTimeChange: (timeStr: string) => void;
  minDate?: string; // "YYYY-MM-DD"
  label: string; // e.g. "Thời gian bắt đầu" / "Thời gian kết thúc dự kiến"
  idPrefix: string;
  disabled?: boolean;
  className?: string;
  error?: string | null;
  onAutoAdvanceEndDate?: () => void;
  onResetTimePlusOneHour?: () => void;
}

/**
 * Returns number of days in a given year and month (1-12)
 */
export const getDaysInMonth = (year: number, month: number): number => {
  return new Date(year, month, 0).getDate();
};

/**
 * Formats day of week or special relative tag (Hôm nay, Ngày mai)
 */
export const getDateLabel = (dateStr: string): string => {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(y, m - 1, d);

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (target.getTime() === today.getTime()) return 'Hôm nay';
  if (target.getTime() === tomorrow.getTime()) return 'Ngày mai';

  const dayOfWeek = target.getDay();
  const days = ['Chủ Nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  return days[dayOfWeek] || '';
};

/**
 * Determines whether a time (hour:minute) is AM or PM per rule:
 * - 00:00 - 12:00 is AM
 * - 12:01 - 23:59 is PM
 */
export const getTimePeriod = (hour: number, minute: number): 'AM' | 'PM' => {
  if (hour < 12) return 'AM';
  if (hour === 12 && minute === 0) return 'AM';
  return 'PM';
};

/**
 * Formats ISO "YYYY-MM-DD" to "dd/mm/yy"
 * e.g. "2026-11-03" -> "03/11/26"
 */
export const formatToDdMmYy = (dateStr?: string): string => {
  if (!dateStr) return '';
  const parts = dateStr.split('T')[0].split('-');
  if (parts.length === 3) {
    const [y, m, d] = parts;
    return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y.slice(-2)}`;
  }
  return dateStr;
};

export const DateTimeCombinedBlockPicker: React.FC<DateTimeCombinedBlockPickerProps> = ({
  dateValue,
  timeValue,
  onDateChange,
  onTimeChange,
  minDate,
  label,
  idPrefix,
  disabled = false,
  className = '',
  error,
  onAutoAdvanceEndDate,
  onResetTimePlusOneHour,
}) => {
  // ── DATE LOGIC ─────────────────────────────────────────────────────────
  const parsedDate = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    const target = dateValue || minDate || today;
    const parts = target.split('-').map(Number);
    const y = parts[0] || new Date().getFullYear();
    const m = parts[1] || new Date().getMonth() + 1;
    const d = parts[2] || new Date().getDate();

    return {
      year: y,
      year2Digit: String(y).slice(-2),
      month: m,
      day: d,
      dateStr: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    };
  }, [dateValue, minDate]);

  const minDateParsed = useMemo(() => {
    if (!minDate) return null;
    const parts = minDate.split('-').map(Number);
    return {
      year: parts[0] || new Date().getFullYear(),
      month: parts[1] || 1,
      day: parts[2] || 1,
    };
  }, [minDate]);

  const canDecrementYear = useMemo(() => {
    if (!minDateParsed) return true;
    return parsedDate.year > minDateParsed.year;
  }, [parsedDate.year, minDateParsed]);

  const canDecrementMonth = useMemo(() => {
    if (!minDateParsed) return true;
    if (parsedDate.year > minDateParsed.year) return true;
    return parsedDate.month > minDateParsed.month;
  }, [parsedDate.year, parsedDate.month, minDateParsed]);

  const canDecrementDay = useMemo(() => {
    if (!minDateParsed) return true;
    if (parsedDate.year > minDateParsed.year) return true;
    if (parsedDate.year === minDateParsed.year && parsedDate.month > minDateParsed.month) return true;
    return parsedDate.day > minDateParsed.day;
  }, [parsedDate.year, parsedDate.month, parsedDate.day, minDateParsed]);

  const [dayInput, setDayInput] = useState(String(parsedDate.day).padStart(2, '0'));
  const [monthInput, setMonthInput] = useState(String(parsedDate.month).padStart(2, '0'));
  const [yearInput, setYearInput] = useState(parsedDate.year2Digit);

  useEffect(() => {
    setDayInput(String(parsedDate.day).padStart(2, '0'));
    setMonthInput(String(parsedDate.month).padStart(2, '0'));
    setYearInput(parsedDate.year2Digit);
  }, [parsedDate.day, parsedDate.month, parsedDate.year2Digit]);

  const daysInMonth = useMemo(() => {
    return getDaysInMonth(parsedDate.year, parsedDate.month);
  }, [parsedDate.year, parsedDate.month]);

  const emitDate = (y: number, m: number, d: number) => {
    const maxDays = getDaysInMonth(y, m);
    const clampedD = Math.max(1, Math.min(maxDays, d));
    const nextDateStr = `${y}-${String(m).padStart(2, '0')}-${String(clampedD).padStart(2, '0')}`;

    if (minDate && nextDateStr < minDate) {
      onDateChange(minDate);
      return;
    }
    onDateChange(nextDateStr);
  };

  const handleIncrementDay = () => {
    if (parsedDate.day < daysInMonth) {
      emitDate(parsedDate.year, parsedDate.month, parsedDate.day + 1);
    } else {
      handleIncrementMonth(1);
    }
  };

  const handleDecrementDay = () => {
    if (!canDecrementDay) return;
    if (parsedDate.day > 1) {
      emitDate(parsedDate.year, parsedDate.month, parsedDate.day - 1);
    } else {
      const prevMonth = parsedDate.month > 1 ? parsedDate.month - 1 : 12;
      const prevYear = parsedDate.month > 1 ? parsedDate.year : parsedDate.year - 1;
      const prevMaxDays = getDaysInMonth(prevYear, prevMonth);
      emitDate(prevYear, prevMonth, prevMaxDays);
    }
  };

  const handleIncrementMonth = (forcedDay?: number) => {
    const targetDay = forcedDay ?? parsedDate.day;
    if (parsedDate.month < 12) {
      emitDate(parsedDate.year, parsedDate.month + 1, targetDay);
    } else {
      emitDate(parsedDate.year + 1, 1, targetDay);
    }
  };

  const handleDecrementMonth = () => {
    if (!canDecrementMonth) return;
    if (parsedDate.month > 1) {
      emitDate(parsedDate.year, parsedDate.month - 1, parsedDate.day);
    } else if (parsedDate.year > (minDateParsed?.year ?? 2024)) {
      emitDate(parsedDate.year - 1, 12, parsedDate.day);
    }
  };

  const handleIncrementYear = () => {
    emitDate(parsedDate.year + 1, parsedDate.month, parsedDate.day);
  };

  const handleDecrementYear = () => {
    if (!canDecrementYear) return;
    emitDate(parsedDate.year - 1, parsedDate.month, parsedDate.day);
  };

  // ── TIME LOGIC (Cycles 23 -> 00 -> 01 without hard-locking) ─────────────
  const parseTime = (val: string) => {
    const [hStr, mStr] = (val || '09:00').split(':');
    let h = parseInt(hStr, 10);
    if (Number.isNaN(h) || h < 0) h = 9;
    if (h > 23) h = 23;

    let m = parseInt(mStr, 10);
    if (Number.isNaN(m) || m < 0) m = 0;
    if (m > 59) m = 59;

    return {
      hourNum: h,
      minuteNum: m,
      hour: h.toString().padStart(2, '0'),
      minute: m.toString().padStart(2, '0'),
      totalMinutes: h * 60 + m,
      period: getTimePeriod(h, m),
    };
  };

  const parsedTime = useMemo(() => parseTime(timeValue), [timeValue]);

  const [hourInput, setHourInput] = useState(parsedTime.hour);
  const [minuteInput, setMinuteInput] = useState(parsedTime.minute);

  useEffect(() => {
    setHourInput(parsedTime.hour);
    setMinuteInput(parsedTime.minute);
  }, [parsedTime.hour, parsedTime.minute]);

  const emitTime = (h: number, m: number) => {
    const cleanH = Math.max(0, Math.min(23, h));
    const cleanM = Math.max(0, Math.min(59, m));
    const hh = cleanH.toString().padStart(2, '0');
    const mm = cleanM.toString().padStart(2, '0');
    onTimeChange(`${hh}:${mm}`);
  };

  // Hour can cycle 23 -> 00 -> 01 and 00 -> 23 freely
  const handleIncrementHour = () => {
    const nextH = (parsedTime.hourNum + 1) % 24;
    emitTime(nextH, parsedTime.minuteNum);
  };

  const handleDecrementHour = () => {
    const prevH = (parsedTime.hourNum - 1 + 24) % 24;
    emitTime(prevH, parsedTime.minuteNum);
  };

  // Minute cycles 00 -> 15 -> 30 -> 45 -> 00
  const handleIncrementMinute = () => {
    const currentM = parsedTime.minuteNum;
    const nextM = (Math.floor(currentM / 15) * 15 + 15) % 60;
    if (nextM === 0) {
      handleIncrementHour();
    }
    emitTime(parsedTime.hourNum, nextM);
  };

  const handleDecrementMinute = () => {
    const currentM = parsedTime.minuteNum;
    const prevM = (Math.ceil(currentM / 15) * 15 - 15 + 60) % 60;
    if (prevM === 45) {
      handleDecrementHour();
      return;
    }
    emitTime(parsedTime.hourNum, prevM);
  };

  return (
    <div
      className={`p-3.5 sm:p-4 rounded-2xl bg-[var(--bg-surface)] border shadow-xs transition-colors ${
        error
          ? 'border-rose-500/60 ring-1 ring-rose-500/25 bg-rose-500/[0.02]'
          : 'border-[var(--border-main)]'
      } ${className}`}
    >
      {/* Single Row: Header on the left, Space in the middle, Inputs on the right */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        {/* Left: Icon and Header Label */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
            {label.toLowerCase().includes('bắt đầu') ? (
              <Clock className="size-4" />
            ) : (
              <Calendar className="size-4" />
            )}
          </div>
          <span className="text-xs sm:text-sm font-bold text-[var(--text-main)]">{label}</span>
        </div>

        {/* Right: Date & Time Inputs on the same line, aligned right */}
        <div className="flex flex-wrap items-center justify-start md:justify-end gap-x-2 sm:gap-x-2.5 gap-y-2">
          {/* Date Group: [Ngày] / [Tháng] / [Năm] */}
          <div className="flex items-center gap-1 sm:gap-1.5">
          <BlendedStepperBlock
            label="Ngày"
            value={dayInput}
            onIncrement={handleIncrementDay}
            onDecrement={handleDecrementDay}
            canDecrement={canDecrementDay}
            onChangeRaw={(val) => {
              const raw = val.replace(/\D/g, '').slice(0, 2);
              setDayInput(raw);
              const num = parseInt(raw, 10);
              if (!Number.isNaN(num) && num >= 1 && num <= daysInMonth) {
                emitDate(parsedDate.year, parsedDate.month, num);
              }
            }}
            onBlur={() => {
              let d = parseInt(dayInput, 10);
              if (Number.isNaN(d) || d < 1) d = 1;
              if (d > daysInMonth) d = daysInMonth;
              setDayInput(String(d).padStart(2, '0'));
              emitDate(parsedDate.year, parsedDate.month, d);
            }}
            disabled={disabled}
            ariaLabel="Ngày"
            id={`${idPrefix}-day`}
            maxLength={2}
          />

          {/* Separator / vertically aligned with input boxes */}
          <div className="flex flex-col items-center justify-center">
            <div className="text-[10px] uppercase mb-1 opacity-0 select-none">/</div>
            <div className="h-5 mb-1" aria-hidden="true" />
            <div className="h-9 flex items-center justify-center">
              <span className="font-sans font-bold text-slate-900 dark:text-white select-none text-base">/</span>
            </div>
            <div className="h-5 mt-1" aria-hidden="true" />
          </div>

          <BlendedStepperBlock
            label="Tháng"
            value={monthInput}
            onIncrement={() => handleIncrementMonth()}
            onDecrement={handleDecrementMonth}
            canDecrement={canDecrementMonth}
            onChangeRaw={(val) => {
              const raw = val.replace(/\D/g, '').slice(0, 2);
              setMonthInput(raw);
              const num = parseInt(raw, 10);
              if (!Number.isNaN(num) && num >= 1 && num <= 12) {
                emitDate(parsedDate.year, num, parsedDate.day);
              }
            }}
            onBlur={() => {
              let m = parseInt(monthInput, 10);
              if (Number.isNaN(m) || m < 1) m = 1;
              if (m > 12) m = 12;
              setMonthInput(String(m).padStart(2, '0'));
              emitDate(parsedDate.year, m, parsedDate.day);
            }}
            disabled={disabled}
            ariaLabel="Tháng"
            id={`${idPrefix}-month`}
            maxLength={2}
          />

          {/* Separator / vertically aligned with input boxes */}
          <div className="flex flex-col items-center justify-center">
            <div className="text-[10px] uppercase mb-1 opacity-0 select-none">/</div>
            <div className="h-5 mb-1" aria-hidden="true" />
            <div className="h-9 flex items-center justify-center">
              <span className="font-sans font-bold text-slate-900 dark:text-white select-none text-base">/</span>
            </div>
            <div className="h-5 mt-1" aria-hidden="true" />
          </div>

          <BlendedStepperBlock
            label="Năm"
            value={yearInput}
            onIncrement={handleIncrementYear}
            onDecrement={handleDecrementYear}
            canDecrement={canDecrementYear}
            onChangeRaw={(val) => {
              const raw = val.replace(/\D/g, '').slice(0, 2);
              setYearInput(raw);
              if (raw.length === 2) {
                const num = 2000 + parseInt(raw, 10);
                if (!Number.isNaN(num) && num >= 2024 && num <= 2035) {
                  emitDate(num, parsedDate.month, parsedDate.day);
                }
              }
            }}
            onBlur={() => {
              let y = parseInt(yearInput, 10);
              if (Number.isNaN(y)) y = parseInt(parsedDate.year2Digit, 10);
              if (y < 100) y = 2000 + y;
              if (y < 2024) y = 2026;
              if (y > 2035) y = 2035;
              setYearInput(String(y).slice(-2));
              emitDate(y, parsedDate.month, parsedDate.day);
            }}
            disabled={disabled}
            ariaLabel="Năm"
            id={`${idPrefix}-year`}
            maxLength={2}
          />
        </div>

        {/* Vertical Divider between Date and Time */}
        <div className="hidden sm:block h-10 w-[1px] bg-[var(--border-main)] mx-1 self-center" />

        {/* Time Group: [Giờ] : [Phút] + Aligned AM/PM Box */}
        <div className="flex items-center gap-1 sm:gap-1.5">
          <BlendedStepperBlock
            label="Giờ"
            value={hourInput}
            onIncrement={handleIncrementHour}
            onDecrement={handleDecrementHour}
            canDecrement={true}
            onChangeRaw={(val) => {
              const raw = val.replace(/\D/g, '').slice(0, 2);
              setHourInput(raw);
              const num = parseInt(raw, 10);
              if (!Number.isNaN(num) && num >= 0 && num <= 23) {
                emitTime(num, parsedTime.minuteNum);
              }
            }}
            onBlur={() => {
              let h = parseInt(hourInput, 10);
              if (Number.isNaN(h) || h < 0) h = 0;
              if (h > 23) h = 23;
              setHourInput(h.toString().padStart(2, '0'));
              emitTime(h, parsedTime.minuteNum);
            }}
            disabled={disabled}
            ariaLabel="Giờ"
            id={`${idPrefix}-hour`}
            maxLength={2}
          />

          {/* Separator : vertically aligned with input boxes */}
          <div className="flex flex-col items-center justify-center">
            <div className="text-[10px] uppercase mb-1 opacity-0 select-none">:</div>
            <div className="h-5 mb-1" aria-hidden="true" />
            <div className="h-9 flex items-center justify-center">
              <span className="font-sans font-bold text-slate-900 dark:text-white select-none text-base">:</span>
            </div>
            <div className="h-5 mt-1" aria-hidden="true" />
          </div>

          <BlendedStepperBlock
            label="Phút"
            stepNote="15'"
            value={minuteInput}
            onIncrement={handleIncrementMinute}
            onDecrement={handleDecrementMinute}
            canDecrement={true}
            onChangeRaw={(val) => {
              const raw = val.replace(/\D/g, '').slice(0, 2);
              setMinuteInput(raw);
              const num = parseInt(raw, 10);
              if (!Number.isNaN(num) && num >= 0 && num <= 59) {
                emitTime(parsedTime.hourNum, num);
              }
            }}
            onBlur={() => {
              let m = parseInt(minuteInput, 10);
              if (Number.isNaN(m) || m < 0) m = 0;
              if (m > 59) m = 59;
              setMinuteInput(m.toString().padStart(2, '0'));
              emitTime(parsedTime.hourNum, m);
            }}
            disabled={disabled}
            ariaLabel="Phút"
            id={`${idPrefix}-minute`}
            maxLength={2}
          />

          {/* Static AM / PM Box ALIGNED to the EXACT SAME SIZE as the input boxes */}
          <div className="flex flex-col items-center w-12 sm:w-14 select-none">
            {/* Label "BUỔI" matching "GIỜ" / "PHÚT" */}
            <div className="text-[10px] font-semibold text-[var(--text-muted)] tracking-wider uppercase mb-1 flex items-center justify-center">
              <span>BUỔI</span>
            </div>

            {/* Dummy top spacer to match Up Button height (h-5 mb-1) */}
            <div className="w-full h-5 mb-1" aria-hidden="true" />

            {/* Aligned AM/PM Box: w-full h-9 rounded-xl border */}
            <div
              className={`w-full h-9 rounded-xl border flex items-center justify-center font-sans font-bold text-xs sm:text-sm shadow-xs transition-colors ${
                parsedTime.period === 'AM'
                  ? 'bg-amber-500/10 border-amber-500/35 text-amber-500'
                  : 'bg-indigo-500/10 border-indigo-500/35 text-indigo-400'
              }`}
              title={`Thời gian: ${parsedTime.hour}:${parsedTime.minute} (${parsedTime.period})`}
            >
              {parsedTime.period === 'AM' ? (
                <Sun className="size-3.5 text-amber-500 shrink-0 mr-1" />
              ) : (
                <Moon className="size-3.5 text-indigo-400 shrink-0 mr-1" />
              )}
              <span>{parsedTime.period}</span>
            </div>

            {/* Dummy bottom spacer to match Down Button height (h-5 mt-1) */}
            <div className="w-full h-5 mt-1" aria-hidden="true" />
          </div>
        </div>
      </div>
    </div>

      {/* Time Error Warning Notice with Action Button to auto-advance end date */}
      {error && (
        <div className="mt-2.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-500 text-xs flex flex-wrap items-center justify-between gap-2 animate-in fade-in">
          <div className="flex items-center gap-1.5 font-medium">
            <AlertTriangle className="size-4 shrink-0 text-rose-500" />
            <span>{error}</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {onResetTimePlusOneHour && (
              <button
                type="button"
                onClick={onResetTimePlusOneHour}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors cursor-pointer shadow-xs flex items-center gap-1 shrink-0"
              >
                <Clock className="size-3" />
                <span>Đặt lại giờ bắt đầu +1h</span>
              </button>
            )}
            {onAutoAdvanceEndDate && (
              <button
                type="button"
                onClick={onAutoAdvanceEndDate}
                className="px-2.5 py-1 rounded-lg bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs transition-colors cursor-pointer shadow-xs shrink-0"
              >
                Đổi sang ngày sau (+1 ngày)
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default DateTimeCombinedBlockPicker;
