import React, { useId, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { CalendarRange, ChevronDown } from 'lucide-react';
import { useFloatingPopover } from './useFloatingPopover';

/** Props cho nút chọn năm tùy biến theo phong cách SPACEIN, chỉ hiển thị các năm có dữ liệu. */
export interface YearPickerButtonProps {
  /** Năm đang chọn, hoặc `null` nếu chưa có năm khả dụng. */
  value: number | null;
  /** Danh sách các năm có dữ liệu khả dụng (sẽ tự động khử trùng & sắp xếp giảm dần). */
  availableYears: number[];
  /** Callback khi người dùng chọn một năm mới. */
  onChange: (year: number) => void;
  /** Vô hiệu hóa nút chọn năm. */
  disabled?: boolean;
  /** Căn lề popup so với nút bấm. */
  align?: 'left' | 'right';
  /** Nhãn trợ năng (ARIA label) cho nút bấm. */
  label?: string;
  /** Tiêu đề hiển thị trên phần đầu popup chọn năm. */
  dialogTitle?: string;
  /** Nhãn trợ năng (ARIA label) cho popup danh sách năm. */
  dialogAriaLabel?: string;
  className?: string;
}

/**
 * Nút chọn năm dạng full-button đồng bộ với MonthPickerButton:
 * chỉ hiển thị các năm có dữ liệu và tự động lật lên/xuống theo không gian màn hình.
 */
export const YearPickerButton: React.FC<YearPickerButtonProps> = ({
  value,
  availableYears,
  onChange,
  disabled = false,
  align = 'left',
  label = 'Chọn năm xuất báo cáo',
  dialogTitle = 'Năm có dữ liệu',
  dialogAriaLabel = 'Danh sách năm xuất báo cáo',
  className = '',
}) => {
  const sortedYears = useMemo(
    () => Array.from(new Set(availableYears)).sort((a, b) => b - a),
    [availableYears]
  );

  const noData = sortedYears.length === 0;
  const activeYear = value !== null && sortedYears.includes(value) ? value : (sortedYears[0] ?? null);
  const formattedLabel = noData || activeYear === null ? 'Chưa có dữ liệu' : `Năm ${activeYear}`;
  const latestYear = sortedYears[0] ?? null;

  const dialogId = useId();
  const { open, setOpen, style, rootRef, triggerRef, popoverRef, toggleOpen, closeAndFocusTrigger } = useFloatingPopover({
    popoverWidth: 256,
    estimatedHeight: 200,
    align,
  });

  const selectYear = (year: number) => {
    onChange(year);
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
        aria-label={dialogAriaLabel}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        style={
          style ?? {
            position: 'fixed',
            top: 0,
            left: 0,
            width: 256,
            zIndex: 60,
          }
        }
        className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-dropdown)] shadow-[var(--shadow-dropdown)] overflow-y-auto overscroll-contain"
      >
        {/* Tiêu đề popup */}
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--border-main)] bg-[var(--bg-surface-2)]">
          <span className="text-xs font-bold text-[var(--text-main)]">{dialogTitle}</span>
          <span className="text-[11px] font-semibold text-[var(--text-muted)] tabular-nums">
            {sortedYears.length} năm
          </span>
        </div>

        {/* Lưới các năm khả dụng */}
        <div className="p-2.5 grid grid-cols-2 gap-1.5">
          {sortedYears.map((y) => {
            const isSelected = y === activeYear;
            return (
              <button
                key={y}
                type="button"
                aria-label={`Năm ${y}`}
                aria-pressed={isSelected}
                onClick={() => selectYear(y)}
                className={`px-3 py-2 rounded-xl text-xs tabular-nums transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] font-bold shadow-xs'
                    : 'text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] font-medium border border-[var(--border-main)]/60'
                }`}
              >
                Năm {y}
              </button>
            );
          })}
        </div>

        {/* Chân popup */}
        <div className="flex items-center justify-between px-3 py-2 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)]/60">
          {latestYear !== null ? (
            <button
              type="button"
              onClick={() => selectYear(latestYear)}
              className="text-xs font-semibold text-[var(--primary)] hover:underline underline-offset-2 cursor-pointer"
            >
              Năm mới nhất
            </button>
          ) : (
            <span />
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
        className="w-full min-w-[165px] flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:border-[var(--border-accent)] focus:outline-none focus:border-[var(--primary)] disabled:opacity-55 disabled:cursor-not-allowed transition-colors shadow-2xs cursor-pointer text-left"
      >
        <span className="flex items-center gap-2 min-w-0">
          <span
            className="w-6 h-6 rounded-lg bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <CalendarRange size={13} />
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

export default YearPickerButton;
