import React, { useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { currentMonthVn } from './dashboardData';
import { useFloatingPopover } from './useFloatingPopover';

/** Props cho nút chọn tháng tích hợp hộp lịch năm/tháng tùy biến theo phong cách SPACEIN. */
export interface MonthPickerButtonProps {
  /** Tháng đang chọn theo định dạng `'yyyy-MM'`. */
  value: string;
  /** Callback khi người dùng chọn một tháng mới (`'yyyy-MM'`). */
  onChange: (yearMonth: string) => void;
  /** Giới hạn tháng tối đa cho phép chọn (`'yyyy-MM'`). */
  maxMonth?: string;
  /** Danh sách các tháng khả dụng (`'yyyy-MM'`); nếu truyền vào, chỉ cho phép chọn tháng nằm trong danh sách. */
  availableMonths?: string[];
  /** Vô hiệu hóa nút chọn tháng. */
  disabled?: boolean;
  /** Căn lề popup lịch so với nút bấm. */
  align?: 'left' | 'right';
  /** Nhãn trợ năng (ARIA label) cho nút bấm. */
  label?: string;
  className?: string;
}

const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** Tách chuỗi `'yyyy-MM'` thành `{ year, month }` (1–12), trả về null nếu sai định dạng. */
const parseYearMonth = (raw?: string): { year: number; month: number } | null => {
  if (!raw) return null;
  const match = MONTH_PATTERN.exec(raw.trim());
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]) };
};

/**
 * Nút chọn tháng dạng full-button: mở popup chọn Tháng/Năm responsive (tự lật lên/xuống theo không gian màn hình).
 */
export const MonthPickerButton: React.FC<MonthPickerButtonProps> = ({
  value,
  onChange,
  maxMonth,
  availableMonths,
  disabled = false,
  align = 'left',
  label = 'Tháng thống kê',
  className = '',
}) => {
  const todayMonth = currentMonthVn();
  const parsedValue = parseYearMonth(value) ?? parseYearMonth(todayMonth)!;
  const parsedMax = parseYearMonth(maxMonth);

  const hasFilter = availableMonths !== undefined;
  const availableMonthSet = useMemo(() => {
    if (!hasFilter) return null;
    return new Set(availableMonths.filter((m) => MONTH_PATTERN.test(m)));
  }, [hasFilter, availableMonths]);

  const sortedAvailableMonths = useMemo(() => {
    if (!availableMonthSet) return [];
    return Array.from(availableMonthSet).sort((a, b) => b.localeCompare(a));
  }, [availableMonthSet]);

  const availableYearsAsc = useMemo(() => {
    if (!availableMonthSet) return [];
    const set = new Set<number>();
    for (const ym of availableMonthSet) {
      const parsed = parseYearMonth(ym);
      if (parsed) set.add(parsed.year);
    }
    return Array.from(set).sort((a, b) => a - b);
  }, [availableMonthSet]);

  const [viewYear, setViewYear] = useState(parsedValue.year);

  const dialogId = useId();
  const { open, setOpen, style, rootRef, triggerRef, popoverRef, toggleOpen, closeAndFocusTrigger } = useFloatingPopover({
    popoverWidth: 276,
    estimatedHeight: 292,
    align,
    onOpen: () => {
      if (availableYearsAsc.length > 0 && !availableYearsAsc.includes(parsedValue.year)) {
        setViewYear(availableYearsAsc[availableYearsAsc.length - 1]);
      } else {
        setViewYear(parsedValue.year);
      }
    },
  });

  const noData = hasFilter && sortedAvailableMonths.length === 0;
  const formattedLabel = noData
    ? 'Chưa có dữ liệu'
    : `Tháng ${String(parsedValue.month).padStart(2, '0')}, ${parsedValue.year}`;

  const yearIdx = availableYearsAsc.indexOf(viewYear);
  const isPrevYearDisabled = hasFilter
    ? availableYearsAsc.length === 0 || (yearIdx !== -1 && yearIdx <= 0) || viewYear <= availableYearsAsc[0]
    : viewYear <= 2000;
  const isNextYearDisabled = hasFilter
    ? availableYearsAsc.length === 0 ||
      (yearIdx !== -1 && yearIdx >= availableYearsAsc.length - 1) ||
      viewYear >= availableYearsAsc[availableYearsAsc.length - 1]
    : parsedMax !== null && viewYear >= parsedMax.year;

  const isTodayAllowed =
    (!parsedMax || todayMonth <= `${parsedMax.year}-${String(parsedMax.month).padStart(2, '0')}`) &&
    (!availableMonthSet || availableMonthSet.has(todayMonth));
  const latestAvailable = sortedAvailableMonths[0];

  const stepYear = (delta: -1 | 1) => {
    if (hasFilter && availableYearsAsc.length > 0) {
      const candidates = delta < 0
        ? availableYearsAsc.filter((y) => y < viewYear)
        : availableYearsAsc.filter((y) => y > viewYear);
      if (candidates.length > 0) {
        setViewYear(delta < 0 ? candidates[candidates.length - 1] : candidates[0]);
      }
      return;
    }
    setViewYear((y) => Math.max(2000, y + delta));
  };

  const selectMonth = (year: number, month: number) => {
    const formatted = `${year}-${String(month).padStart(2, '0')}`;
    onChange(formatted);
    closeAndFocusTrigger();
  };

  const popover =
    open &&
    !noData &&
    typeof document !== 'undefined' &&
    createPortal(
      <div
        ref={popoverRef}
        id={dialogId}
        role="dialog"
        aria-label="Lịch chọn tháng thống kê"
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
        {/* Thanh điều hướng năm */}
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

        {/* Lưới 12 tháng */}
        <div className="p-2.5 grid grid-cols-3 gap-1.5">
          {Array.from({ length: 12 }, (_, idx) => {
            const monthNum = idx + 1;
            const ym = `${viewYear}-${String(monthNum).padStart(2, '0')}`;
            const isSelected = viewYear === parsedValue.year && monthNum === parsedValue.month;
            const isCurrent = ym === todayMonth;
            const isFutureDisabled =
              parsedMax !== null && (viewYear > parsedMax.year || (viewYear === parsedMax.year && monthNum > parsedMax.month));
            const isUnavailable = availableMonthSet !== null && !availableMonthSet.has(ym);
            const isCellDisabled = isFutureDisabled || isUnavailable;

            return (
              <button
                key={monthNum}
                type="button"
                disabled={isCellDisabled}
                aria-label={`Tháng ${monthNum} năm ${viewYear}`}
                aria-pressed={isSelected}
                onClick={() => selectMonth(viewYear, monthNum)}
                className={`px-2 py-2 rounded-xl text-xs tabular-nums transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] font-bold shadow-xs'
                    : isCurrent && !isUnavailable
                      ? 'border border-[var(--border-accent)] bg-[var(--primary-soft)] text-[var(--primary)] font-semibold hover:bg-[var(--primary)]/20'
                      : 'text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] font-medium'
                }`}
              >
                Thg {monthNum}
              </button>
            );
          })}
        </div>

        {/* Thanh tác vụ chân lịch */}
        <div className="flex items-center justify-between px-3 py-2 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)]/60">
          {isTodayAllowed ? (
            <button
              type="button"
              onClick={() => {
                const nowParts = parseYearMonth(todayMonth)!;
                selectMonth(nowParts.year, nowParts.month);
              }}
              className="text-xs font-semibold text-[var(--primary)] hover:underline underline-offset-2 cursor-pointer"
            >
              Tháng hiện tại
            </button>
          ) : latestAvailable ? (
            <button
              type="button"
              onClick={() => {
                const latestParts = parseYearMonth(latestAvailable)!;
                selectMonth(latestParts.year, latestParts.month);
              }}
              className="text-xs font-semibold text-[var(--primary)] hover:underline underline-offset-2 cursor-pointer"
            >
              Tháng mới nhất
            </button>
          ) : (
            <button
              type="button"
              disabled
              className="text-xs text-[var(--text-muted)] opacity-50 cursor-not-allowed"
            >
              Tháng hiện tại
            </button>
          )}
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
        disabled={disabled || noData}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        onClick={() => !disabled && !noData && toggleOpen()}
        className="w-full min-w-[185px] flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:border-[var(--border-accent)] focus:outline-none focus:border-[var(--primary)] disabled:opacity-55 disabled:cursor-not-allowed transition-colors shadow-2xs cursor-pointer text-left"
      >
        <span className="flex items-center gap-2 min-w-0">
          <span
            className="w-6 h-6 rounded-lg bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <Calendar size={13} />
          </span>
          <span className="text-xs font-semibold text-[var(--text-main)] tabular-nums truncate">{formattedLabel}</span>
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

export default MonthPickerButton;
