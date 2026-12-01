import React, { useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { WEEKDAY_SHORT_LABELS, todayVn } from './dashboardData';
import { useFloatingPopover } from './useFloatingPopover';

export interface DatePickerButtonProps {
  /** Ngày đang chọn theo định dạng `'yyyy-MM-dd'`. */
  value: string;
  /** Callback khi người dùng chọn một ngày mới (`'yyyy-MM-dd'`). */
  onChange: (date: string) => void;
  /** Giới hạn ngày tối đa cho phép chọn (`'yyyy-MM-dd'`, mặc định hôm nay giờ VN). */
  maxDate?: string;
  /** Vô hiệu hóa nút chọn ngày. */
  disabled?: boolean;
  /** Căn lề popup lịch so với nút bấm. */
  align?: 'left' | 'right';
  /** Kiểu hiển thị nút: thu gọn hoặc đồng bộ thanh bộ lọc dashboard. */
  variant?: 'compact' | 'toolbar';
  /** Nhãn trợ năng (ARIA label) cho nút bấm. */
  label?: string;
  /** Nhãn trợ năng (ARIA label) cho hộp lịch popup. */
  dialogAriaLabel?: string;
  /** Nhãn hiển thị trên nút bấm. */
  buttonText?: string;
  className?: string;
}

const DATE_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const parseDateParts = (raw?: string): { year: number; month: number; day: number } | null => {
  if (!raw) return null;
  const match = DATE_PATTERN.exec(raw.trim());
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
};

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * Nút chọn ngày tùy biến theo phong cách SPACEIN để xem doanh thu chi tiết của bất kỳ ngày nào.
 */
export const DatePickerButton: React.FC<DatePickerButtonProps> = ({
  value,
  onChange,
  maxDate,
  disabled = false,
  align = 'right',
  variant = 'compact',
  label = 'Chọn ngày xem doanh thu',
  dialogAriaLabel = 'Lịch chọn ngày xem doanh thu',
  buttonText = 'Chọn ngày',
  className = '',
}) => {
  const todayStr = todayVn();
  const effectiveMax = maxDate ?? todayStr;
  const parsedValue = parseDateParts(value) ?? parseDateParts(todayStr)!;
  const parsedMax = parseDateParts(effectiveMax) ?? parseDateParts(todayStr)!;

  const [viewYear, setViewYear] = useState(parsedValue.year);
  const [viewMonth, setViewMonth] = useState(parsedValue.month);

  const dialogId = useId();
  const { open, setOpen, style, rootRef, triggerRef, popoverRef, toggleOpen, closeAndFocusTrigger } =
    useFloatingPopover({
      popoverWidth: 280,
      estimatedHeight: 332,
      align,
      onOpen: () => {
        setViewYear(parsedValue.year);
        setViewMonth(parsedValue.month);
      },
    });

  const isPrevMonthDisabled = viewYear <= 2000 && viewMonth <= 1;
  const isNextMonthDisabled =
    viewYear > parsedMax.year || (viewYear === parsedMax.year && viewMonth >= parsedMax.month);

  const stepMonth = (delta: -1 | 1) => {
    let nextMonth = viewMonth + delta;
    let nextYear = viewYear;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    if (nextYear < 2000) return;
    if (nextYear > parsedMax.year || (nextYear === parsedMax.year && nextMonth > parsedMax.month)) {
      return;
    }
    setViewYear(nextYear);
    setViewMonth(nextMonth);
  };

  const daysGrid = useMemo(() => {
    const firstDow = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
    // Monday = 0 .. Sunday = 6
    const leadingEmpty = (firstDow + 6) % 7;
    const totalDays = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
    const cells: Array<{ day: number; iso: string } | null> = [];
    for (let i = 0; i < leadingEmpty; i++) cells.push(null);
    for (let d = 1; d <= totalDays; d++) {
      cells.push({
        day: d,
        iso: `${viewYear}-${pad2(viewMonth)}-${pad2(d)}`,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const selectDate = (iso: string) => {
    if (iso > effectiveMax) return;
    onChange(iso);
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
        aria-label={dialogAriaLabel}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        style={
          style ?? {
            position: 'fixed',
            top: 0,
            left: 0,
            width: 280,
            zIndex: 60,
          }
        }
        className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-dropdown)] shadow-[var(--shadow-dropdown)] overflow-y-auto overscroll-contain"
      >
        {/* Thanh điều hướng tháng/năm */}
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-[var(--border-main)] bg-[var(--bg-surface-2)]">
          <button
            type="button"
            aria-label="Tháng trước"
            disabled={isPrevMonthDisabled}
            onClick={() => stepMonth(-1)}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronLeft size={15} />
          </button>
          <span className="text-xs sm:text-sm font-bold text-[var(--text-main)] tabular-nums">
            Tháng {pad2(viewMonth)}/{viewYear}
          </span>
          <button
            type="button"
            aria-label="Tháng sau"
            disabled={isNextMonthDisabled}
            onClick={() => stepMonth(1)}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronRight size={15} />
          </button>
        </div>

        {/* Tiêu đề thứ trong tuần */}
        <div className="px-2.5 pt-2.5 grid grid-cols-7 gap-1 text-center">
          {WEEKDAY_SHORT_LABELS.map((wd) => (
            <span key={wd} className="text-[10px] font-bold text-[var(--text-muted)] py-1">
              {wd}
            </span>
          ))}
        </div>

        {/* Lưới ngày trong tháng */}
        <div className="p-2.5 pt-1 grid grid-cols-7 gap-1">
          {daysGrid.map((cell, idx) => {
            if (!cell) {
              return <span key={`empty-${idx}`} className="h-8" aria-hidden="true" />;
            }
            const isSelected = cell.iso === value;
            const isToday = cell.iso === todayStr;
            const isFutureDisabled = cell.iso > effectiveMax;
            const displayLabel = `Ngày ${pad2(cell.day)}/${pad2(viewMonth)}/${viewYear}`;

            return (
              <button
                key={cell.iso}
                type="button"
                disabled={isFutureDisabled}
                aria-label={displayLabel}
                aria-pressed={isSelected}
                onClick={() => selectDate(cell.iso)}
                className={`h-8 rounded-lg text-xs tabular-nums transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] font-bold shadow-xs'
                    : isToday
                      ? 'border border-[var(--border-accent)] bg-[var(--primary-soft)] text-[var(--primary)] font-semibold hover:bg-[var(--primary)]/20'
                      : 'text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] font-medium'
                }`}
              >
                {cell.day}
              </button>
            );
          })}
        </div>

        {/* Thanh tác vụ chân lịch */}
        <div className="flex items-center justify-between px-3 py-2 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)]/60">
          <button
            type="button"
            disabled={todayStr > effectiveMax}
            onClick={() => selectDate(todayStr)}
            className="text-xs font-semibold text-[var(--primary)] hover:underline underline-offset-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Hôm nay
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
      {variant === 'toolbar' ? (
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? dialogId : undefined}
          onClick={() => !disabled && toggleOpen()}
          className="w-full min-w-[175px] flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:border-[var(--border-accent)] focus:outline-none focus:border-[var(--primary)] disabled:opacity-55 disabled:cursor-not-allowed transition-colors shadow-2xs cursor-pointer text-left"
        >
          <span className="flex items-center gap-2 min-w-0">
            <span
              className="w-6 h-6 rounded-lg bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <Calendar size={13} />
            </span>
            <span className="text-xs font-semibold text-[var(--text-main)] tabular-nums truncate">{buttonText}</span>
          </span>
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          />
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? dialogId : undefined}
          onClick={() => !disabled && toggleOpen()}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:border-[var(--border-accent)] focus:outline-none focus:border-[var(--primary)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-[11px] font-semibold text-[var(--text-main)] cursor-pointer"
        >
          <Calendar size={12} className="text-[var(--primary)] shrink-0" aria-hidden="true" />
          <span>{buttonText}</span>
        </button>
      )}

      {popover}
    </div>
  );
};

export default DatePickerButton;
