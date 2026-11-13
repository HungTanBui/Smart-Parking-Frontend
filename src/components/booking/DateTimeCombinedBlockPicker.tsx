import React, { useMemo, useState, useEffect, useRef } from 'react';
import { Calendar, CalendarDays, Clock, AlertTriangle, LogIn, LogOut} from 'lucide-react';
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
  const dateInputRef = useRef<HTMLInputElement>(null);

  const openDatePicker = () => {
    const dateInput = dateInputRef.current;
    if (!dateInput) return;
    if (typeof dateInput.showPicker === 'function') {
      dateInput.showPicker();
    } else {
      dateInput.focus();
    }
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
          <div className="w-8 h-8 rounded-lg  flex items-center justify-center shrink-0">
            {label.toLowerCase().includes('bắt đầu') ? (
              <LogIn className="size-5" />
            ) : (
              <LogOut className="size-4" />
            )}
          </div>
          <span className="text-xs sm:text-sm font-bold text-[var(--text-main)]">{label}</span>
        </div>

        {/* Right: Date & Time Inputs on the same line, aligned right */}
        <div className="flex flex-wrap items-center justify-start md:justify-end gap-x-2 sm:gap-x-2.5 gap-y-2">
          <div className="flex flex-col gap-1">
            <label
              htmlFor={`${idPrefix}-date`}
              className="text-[10px] font-semibold text-[var(--text-muted)] tracking-wider uppercase"
            >
              Ngày
            </label>
            <div className="relative flex items-center">
              <input
                ref={dateInputRef}
                id={`${idPrefix}-date`}
                type="date"
                lang="vi"
                value={dateValue}
                min={minDate}
                disabled={disabled}
                aria-label={`Ngày đặt chỗ - ${label}`}
                onChange={(event) => {
                  const nextDate = event.target.value;
                  if (nextDate && (!minDate || nextDate >= minDate)) {
                    onDateChange(nextDate);
                  }
                }}
                className="appearance-none w-44 h-9 pl-3 pr-10 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-sm font-bold text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)] disabled:opacity-50"
              />
              <button
                type="button"
                onClick={openDatePicker}
                disabled={disabled}
                aria-label={`Chọn ngày - ${label}`}
                className="absolute right-1 h-7 w-7 rounded-lg flex items-center justify-center text-[var(--primary)] hover:bg-[var(--primary)]/10 disabled:opacity-50"
              >
                <CalendarDays className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>

        {/* Vertical Divider between Date and Time */}
        <div className="hidden sm:block h-10 w-[1px] bg-[var(--border-main)] mx-1 self-center" />

        {/* Time Group: 24-hour [Giờ] : [Phút] */}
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
