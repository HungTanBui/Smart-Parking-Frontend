import React, { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarRange, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { currentQuarterVn } from './dashboardData';
import { useFloatingPopover } from './useFloatingPopover';

export interface QuarterPickerButtonProps {
  /** Quý đang chọn theo định dạng `'yyyy-Qn'` (ví dụ `'2026-Q4'`). */
  value: string;
  /** Callback khi người dùng chọn một quý mới (`'yyyy-Qn'`). */
  onChange: (yearQuarter: string) => void;
  /** Giới hạn quý tối đa cho phép chọn (`'yyyy-Qn'`). */
  maxQuarter?: string;
  /** Vô hiệu hóa nút chọn quý. */
  disabled?: boolean;
  /** Căn lề popup lịch so với nút bấm. */
  align?: 'left' | 'right';
  /** Nhãn trợ năng (ARIA label) cho nút bấm. */
  label?: string;
  className?: string;
}

const QUARTER_PATTERN = /^(\d{4})-Q([1-4])$/;

const QUARTER_MONTH_HINTS: Record<number, string> = {
  1: 'Thg 1 – Thg 3',
  2: 'Thg 4 – Thg 6',
  3: 'Thg 7 – Thg 9',
  4: 'Thg 10 – Thg 12',
};

const parseYearQuarter = (raw?: string): { year: number; quarter: number } | null => {
  if (!raw) return null;
  const match = QUARTER_PATTERN.exec(raw.trim());
  if (!match) return null;
  return { year: Number(match[1]), quarter: Number(match[2]) };
};

/**
 * Nút chọn quý dạng full-button đồng bộ với MonthPickerButton & YearPickerButton.
 */
export const QuarterPickerButton: React.FC<QuarterPickerButtonProps> = ({
  value,
  onChange,
  maxQuarter,
  disabled = false,
  align = 'left',
  label = 'Quý thống kê',
  className = '',
}) => {
  const todayQuarter = currentQuarterVn();
  const parsedValue = parseYearQuarter(value) ?? parseYearQuarter(todayQuarter)!;
  const parsedMax = parseYearQuarter(maxQuarter);

  const [viewYear, setViewYear] = useState(parsedValue.year);

  const dialogId = useId();
  const { open, setOpen, style, rootRef, triggerRef, popoverRef, toggleOpen, closeAndFocusTrigger } =
    useFloatingPopover({
      popoverWidth: 276,
      estimatedHeight: 236,
      align,
      onOpen: () => {
        setViewYear(parsedValue.year);
      },
    });

  const formattedLabel = `Quý ${parsedValue.quarter}, ${parsedValue.year}`;
  const isPrevYearDisabled = viewYear <= 2000;
  const isNextYearDisabled = parsedMax !== null && viewYear >= parsedMax.year;
  const todayParts = parseYearQuarter(todayQuarter)!;
  const isCurrentQuarterAllowed =
    !parsedMax ||
    todayParts.year < parsedMax.year ||
    (todayParts.year === parsedMax.year && todayParts.quarter <= parsedMax.quarter);

  const stepYear = (delta: -1 | 1) => {
    setViewYear((y) => {
      const next = Math.max(2000, y + delta);
      if (parsedMax && next > parsedMax.year) return parsedMax.year;
      return next;
    });
  };

  const selectQuarter = (year: number, quarter: number) => {
    onChange(`${year}-Q${quarter}`);
    closeAndFocusTrigger();
  };

  const popover =
    open &&
    typeof document !== 'undefined' &&
    createPortal(
      <div
        ref={popoverRef}
        id={dialogId}
        role="dialog"
        aria-label="Lịch chọn quý thống kê"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        style={
          style ?? {
            position: 'fixed',
            top: 0,
            left: 0,
            width: 276,
            zIndex: 60,
          }
        }
        className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-dropdown)] shadow-[var(--shadow-dropdown)] overflow-y-auto overscroll-contain"
      >
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-[var(--border-main)] bg-[var(--bg-surface-2)]">
          <button
            type="button"
            aria-label="Năm trước"
            disabled={isPrevYearDisabled}
            onClick={() => stepYear(-1)}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronLeft size={15} />
          </button>
          <span className="text-sm font-bold text-[var(--text-main)] tabular-nums">{viewYear}</span>
          <button
            type="button"
            aria-label="Năm sau"
            disabled={isNextYearDisabled}
            onClick={() => stepYear(1)}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronRight size={15} />
          </button>
        </div>

        <div className="p-2.5 grid grid-cols-2 gap-2">
          {[1, 2, 3, 4].map((q) => {
            const isSelected = viewYear === parsedValue.year && q === parsedValue.quarter;
            const isCurrent = viewYear === todayParts.year && q === todayParts.quarter;
            const isFutureDisabled =
              parsedMax !== null &&
              (viewYear > parsedMax.year || (viewYear === parsedMax.year && q > parsedMax.quarter));

            return (
              <button
                key={q}
                type="button"
                disabled={isFutureDisabled}
                aria-label={`Quý ${q} năm ${viewYear}`}
                aria-pressed={isSelected}
                onClick={() => selectQuarter(viewYear, q)}
                className={`flex flex-col items-start gap-0.5 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] font-bold shadow-xs'
                    : isCurrent
                      ? 'border border-[var(--border-accent)] bg-[var(--primary-soft)] text-[var(--primary)] font-semibold hover:bg-[var(--primary)]/20'
                      : 'border border-[var(--border-main)]/60 text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] font-medium'
                }`}
              >
                <span className="text-xs font-bold tabular-nums">Quý {q}</span>
                <span
                  className={`text-[11px] tabular-nums ${
                    isSelected ? 'text-[var(--on-primary)]/85' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {QUARTER_MONTH_HINTS[q]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between px-3 py-2 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)]/60">
          <button
            type="button"
            disabled={!isCurrentQuarterAllowed}
            onClick={() => selectQuarter(todayParts.year, todayParts.quarter)}
            className="text-xs font-semibold text-[var(--primary)] hover:underline underline-offset-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Quý hiện tại
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>,
      document.body
    );

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        onClick={() => !disabled && toggleOpen()}
        className="w-full min-w-[165px] flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:border-[var(--border-accent)] focus:outline-none focus:border-[var(--primary)] disabled:opacity-55 disabled:cursor-not-allowed transition-colors shadow-2xs cursor-pointer text-left"
      >
        <span className="flex items-center gap-2 min-w-0">
          <span
            className="w-6 h-6 rounded-lg bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <CalendarRange size={13} />
          </span>
          <span className="text-xs font-semibold text-[var(--text-main)] tabular-nums truncate">
            {formattedLabel}
          </span>
        </span>
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={`text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {popover}
    </div>
  );
};

export default QuarterPickerButton;
