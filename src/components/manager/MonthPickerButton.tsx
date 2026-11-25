import React, { useEffect, useId, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { currentMonthVn } from './dashboardData';

/** Props cho nút chọn tháng tích hợp hộp lịch năm/tháng tùy biến theo phong cách SPACEIN. */
export interface MonthPickerButtonProps {
  /** Tháng đang chọn theo định dạng `'yyyy-MM'`. */
  value: string;
  /** Callback khi người dùng chọn một tháng mới (`'yyyy-MM'`). */
  onChange: (yearMonth: string) => void;
  /** Giới hạn tháng tối đa cho phép chọn (`'yyyy-MM'`). */
  maxMonth?: string;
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
 * Nút chọn tháng dạng full-button: bấm vào bất kỳ vị trí nào trên nút đều mở hộp lịch chọn Tháng/Năm tùy biến.
 */
export const MonthPickerButton: React.FC<MonthPickerButtonProps> = ({
  value,
  onChange,
  maxMonth,
  align = 'left',
  label = 'Tháng thống kê',
  className = '',
}) => {
  const todayMonth = currentMonthVn();
  const parsedValue = parseYearMonth(value) ?? parseYearMonth(todayMonth)!;
  const parsedMax = parseYearMonth(maxMonth);

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(parsedValue.year);

  const dialogId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const toggleOpen = () => {
    setOpen((prev) => {
      if (!prev) {
        setViewYear(parsedValue.year);
      }
      return !prev;
    });
  };

  const formattedLabel = `Tháng ${String(parsedValue.month).padStart(2, '0')}, ${parsedValue.year}`;
  const isNextYearDisabled = parsedMax !== null && viewYear >= parsedMax.year;
  const isTodayMonthAllowed = !parsedMax || todayMonth <= `${parsedMax.year}-${String(parsedMax.month).padStart(2, '0')}`;

  const selectMonth = (year: number, month: number) => {
    const formatted = `${year}-${String(month).padStart(2, '0')}`;
    onChange(formatted);
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        onClick={toggleOpen}
        className="w-full min-w-[185px] flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:border-[var(--border-accent)] focus:outline-none focus:border-[var(--primary)] transition-colors shadow-2xs cursor-pointer text-left"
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

      {open && (
        <div
          id={dialogId}
          role="dialog"
          aria-label="Lịch chọn tháng thống kê"
          className={`absolute ${
            align === 'right' ? 'right-0 left-auto' : 'left-0'
          } mt-1.5 w-[276px] z-40 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-dropdown)] shadow-[var(--shadow-dropdown)] overflow-hidden`}
        >
          {/* Thanh điều hướng năm */}
          <div className="flex items-center justify-between px-3 py-2.5 border-b border-[var(--border-main)] bg-[var(--bg-surface-2)]">
            <button
              type="button"
              aria-label="Năm trước"
              onClick={() => setViewYear((y) => Math.max(2000, y - 1))}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="text-sm font-bold text-[var(--text-main)] tabular-nums">{viewYear}</span>
            <button
              type="button"
              aria-label="Năm sau"
              disabled={isNextYearDisabled}
              onClick={() => setViewYear((y) => y + 1)}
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
              const isFutureDisabled = parsedMax !== null && (viewYear > parsedMax.year || (viewYear === parsedMax.year && monthNum > parsedMax.month));

              return (
                <button
                  key={monthNum}
                  type="button"
                  disabled={isFutureDisabled}
                  aria-label={`Tháng ${monthNum} năm ${viewYear}`}
                  aria-pressed={isSelected}
                  onClick={() => selectMonth(viewYear, monthNum)}
                  className={`px-2 py-2 rounded-xl text-xs tabular-nums transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                    isSelected
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] font-bold shadow-xs'
                      : isCurrent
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
            <button
              type="button"
              disabled={!isTodayMonthAllowed}
              onClick={() => {
                const nowParts = parseYearMonth(todayMonth)!;
                selectMonth(nowParts.year, nowParts.month);
              }}
              className="text-xs font-semibold text-[var(--primary)] hover:underline underline-offset-2 disabled:opacity-40 cursor-pointer"
            >
              Tháng hiện tại
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MonthPickerButton;
