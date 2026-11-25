import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';

export interface ThemedDatePickerProps {
  id?: string;
  value: string; // "YYYY-MM-DD"
  min?: string; // "YYYY-MM-DD"
  disabled?: boolean;
  inputAriaLabel: string;
  buttonAriaLabel: string;
  buttonTitle?: string;
  inputClassName?: string;
  buttonClassName?: string;
  iconClassName?: string;
  dropdownTestId?: string;
  /** Enforce >= min when manual input changes (matches Booking picker semantics). */
  enforceMinOnChange?: boolean;
  onChange: (dateStr: string) => void;
  /** Optional controlled open state so parent bars can keep at most one popup open. */
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

interface CalendarDayCell {
  iso: string;
  dayNum: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isSelected: boolean;
  isDisabled: boolean;
}

function toIsoDate(year: number, monthZeroBased: number, day: number): string {
  return `${year}-${String(monthZeroBased + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseIsoDate(iso?: string): { year: number; month: number; day: number } | null {
  if (!iso) return null;
  const match = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

/**
 * Builds a fixed 42-cell (6-week, Monday-first) calendar grid for the viewed month.
 */
function buildCalendarGrid(
  viewYear: number,
  viewMonth: number,
  selectedIso: string,
  todayIso: string,
  minIso?: string
): CalendarDayCell[] {
  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  // Convert JS getDay() (0=Sun..6=Sat) to Monday-first offset (0=Mon..6=Sun)
  const leadingOffset = (firstOfMonth.getDay() + 6) % 7;
  const gridStartDate = new Date(viewYear, viewMonth, 1 - leadingOffset);

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(
      gridStartDate.getFullYear(),
      gridStartDate.getMonth(),
      gridStartDate.getDate() + i
    );
    const y = cellDate.getFullYear();
    const m = cellDate.getMonth();
    const d = cellDate.getDate();
    const iso = toIsoDate(y, m, d);

    cells.push({
      iso,
      dayNum: d,
      inCurrentMonth: y === viewYear && m === viewMonth,
      isToday: iso === todayIso,
      isSelected: iso === selectedIso,
      isDisabled: Boolean(minIso && iso < minIso),
    });
  }
  return cells;
}

/**
 * Shared themed date field pairing an accessible <input type="date"> with an explicit
 * calendar icon button and a left-aligned custom calendar dropdown styled consistently
 * across both the lot map filter bar and the booking page.
 */
export const ThemedDatePicker: React.FC<ThemedDatePickerProps> = ({
  id,
  value,
  min,
  disabled = false,
  inputAriaLabel,
  buttonAriaLabel,
  buttonTitle = 'Chọn ngày',
  inputClassName = '',
  buttonClassName = '',
  iconClassName = 'size-3.5',
  dropdownTestId,
  enforceMinOnChange = false,
  onChange,
  isOpen,
  onOpenChange,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [internalOpen, setInternalOpen] = useState(false);

  const isControlled = isOpen !== undefined;
  const open = isControlled ? isOpen : internalOpen;

  const [viewCursor, setViewCursor] = useState<{ year: number; month: number }>(() => {
    const parsed = parseIsoDate(value);
    const now = new Date();
    return parsed
      ? { year: parsed.year, month: parsed.month }
      : { year: now.getFullYear(), month: now.getMonth() };
  });

  const onOpenChangeRef = useRef(onOpenChange);
  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  const setOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setInternalOpen(next);
      }
      onOpenChangeRef.current?.(next);
    },
    [isControlled]
  );

  const openCalendar = () => {
    if (disabled) return;
    const parsed = parseIsoDate(value);
    const now = new Date();
    setViewCursor(
      parsed
        ? { year: parsed.year, month: parsed.month }
        : { year: now.getFullYear(), month: now.getMonth() }
    );
    setOpen(true);
  };

  // Close on click outside or Escape
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, setOpen]);

  const todayIso = useMemo(() => getTodayIso(), []);
  const cells = useMemo(
    () => buildCalendarGrid(viewCursor.year, viewCursor.month, value, todayIso, min),
    [viewCursor.year, viewCursor.month, value, todayIso, min]
  );

  const isPrevMonthDisabled = useMemo(() => {
    if (!min) return false;
    const lastDayPrevMonth = new Date(viewCursor.year, viewCursor.month, 0);
    const prevMonthEndIso = toIsoDate(
      lastDayPrevMonth.getFullYear(),
      lastDayPrevMonth.getMonth(),
      lastDayPrevMonth.getDate()
    );
    return prevMonthEndIso < min;
  }, [viewCursor.year, viewCursor.month, min]);

  const shiftMonth = (delta: number) => {
    const nextDate = new Date(viewCursor.year, viewCursor.month + delta, 1);
    setViewCursor({ year: nextDate.getFullYear(), month: nextDate.getMonth() });
  };

  const handleSelectDay = (iso: string) => {
    if (min && iso < min) return;
    onChange(iso);
    setOpen(false);
  };

  const isTodayDisabled = Boolean(min && todayIso < min);

  return (
    <div ref={wrapperRef} className="relative flex items-center">
      <input
        ref={inputRef}
        id={id}
        type="date"
        lang="vi"
        aria-label={inputAriaLabel}
        value={value}
        min={min}
        disabled={disabled}
        onClick={openCalendar}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter' || e.key === 'F4') {
            e.preventDefault();
            openCalendar();
          }
        }}
        onChange={(e) => {
          const nextDate = e.target.value;
          if (!nextDate) return;
          if (enforceMinOnChange && min && nextDate < min) return;
          onChange(nextDate);
        }}
        className={`${inputClassName} [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none`}
      />
      <button
        type="button"
        onClick={() => {
          if (disabled) return;
          inputRef.current?.focus();
          if (open) {
            setOpen(false);
          } else {
            openCalendar();
          }
        }}
        disabled={disabled}
        aria-label={buttonAriaLabel}
        aria-expanded={open}
        title={buttonTitle}
        className={buttonClassName}
      >
        <CalendarDays className={iconClassName} aria-hidden="true" />
      </button>

      {/* Left-aligned themed calendar dropdown matching the time picker design */}
      {open && (
        <div
          role="dialog"
          aria-label={buttonAriaLabel}
          data-testid={dropdownTestId}
          className="absolute top-full left-0 mt-1.5 z-50 w-64 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-2.5 shadow-2xl"
        >
          {/* Month / Year navigation */}
          <div className="flex items-center justify-between gap-1 pb-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              disabled={isPrevMonthDisabled}
              aria-label="Tháng trước"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="text-xs font-bold text-[var(--text-main)]">
              Tháng {viewCursor.month + 1}, {viewCursor.year}
            </span>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Tháng sau"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
            >
              <ChevronRight size={15} />
            </button>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 pb-1">
            {WEEKDAY_LABELS.map((dayLabel) => (
              <span
                key={dayLabel}
                className="text-center text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]"
              >
                {dayLabel}
              </span>
            ))}
          </div>

          {/* Day cells */}
          <div role="grid" aria-label="Lịch chọn ngày" className="grid grid-cols-7 gap-1">
            {cells.map((cell) => (
              <button
                key={cell.iso}
                type="button"
                disabled={cell.isDisabled}
                aria-label={cell.iso}
                aria-selected={cell.isSelected}
                onClick={() => handleSelectDay(cell.iso)}
                className={`h-7 w-full rounded-lg text-xs tabular-nums transition-colors ${
                  cell.isSelected
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] font-bold cursor-pointer'
                    : cell.isDisabled
                      ? 'text-[var(--text-muted)]/35 opacity-35 cursor-not-allowed'
                      : cell.isToday
                        ? 'border border-[var(--primary)]/50 text-[var(--primary)] font-bold hover:bg-[var(--bg-surface-2)] cursor-pointer'
                        : cell.inCurrentMonth
                          ? 'text-[var(--text-main)] font-semibold hover:bg-[var(--bg-surface-2)] cursor-pointer'
                          : 'text-[var(--text-muted)]/60 font-medium hover:bg-[var(--bg-surface-2)] cursor-pointer'
                }`}
              >
                {cell.dayNum}
              </button>
            ))}
          </div>

          {/* Footer matching time picker bar */}
          <div className="mt-2 pt-1.5 border-t border-[var(--border-main)] flex items-center justify-between px-1">
            <button
              type="button"
              disabled={isTodayDisabled}
              onClick={() => {
                const now = new Date();
                setViewCursor({ year: now.getFullYear(), month: now.getMonth() });
                handleSelectDay(todayIso);
              }}
              className="text-[11px] font-bold text-[var(--primary)] hover:underline disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
            >
              Hôm nay
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-[var(--primary)] text-[var(--on-primary)] hover:bg-[var(--primary-hover)] transition-colors cursor-pointer"
            >
              Xong
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ThemedDatePicker;
