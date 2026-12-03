import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Clock,
  RotateCcw,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { ThemedDatePicker } from '@/components/common/ThemedDatePicker';

export interface TimeRangeFilterBarProps {
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  minDate: string;
  isFilterActive: boolean;
  isLoading: boolean;
  availableCount?: number | null;
  totalCapacity?: number | null;
  errorMessage?: string | null;
  onStartDateChange: (val: string) => void;
  onStartTimeChange: (val: string) => void;
  onEndDateChange: (val: string) => void;
  onEndTimeChange: (val: string) => void;
  onApplyFilter?: () => void;
  onClearFilter: () => void;
}

const HOURS_24 = Array.from({ length: 24 }, (_, idx) => String(idx).padStart(2, '0'));
const QUARTER_MINUTES = ['00', '15', '30', '45'] as const;
type QuarterMinute = (typeof QUARTER_MINUTES)[number];
type ActivePopup = 'start-date' | 'start-time' | 'end-date' | 'end-time' | null;

/**
 * Parses an "HH:mm" string and clamps/snaps minutes strictly to 00, 15, 30, or 45.
 */
function parseAndSnapQuarterTime(timeStr: string): {
  hour: string;
  minute: QuarterMinute;
  formatted: string;
} {
  const match = (timeStr || '').trim().match(/^(\d{1,2}):(\d{1,2})$/);
  let h = match ? parseInt(match[1], 10) : 9;
  let m = match ? parseInt(match[2], 10) : 0;

  if (Number.isNaN(h) || h < 0) h = 0;
  if (h > 23) h = 23;
  if (Number.isNaN(m) || m < 0) m = 0;
  if (m > 59) m = 59;

  const snappedIdx = Math.min(3, Math.round(m / 15));
  const hour = String(h).padStart(2, '0');
  const minute = QUARTER_MINUTES[snappedIdx];
  return { hour, minute, formatted: `${hour}:${minute}` };
}

interface EndpointConfig {
  key: 'start' | 'end';
  prefixLabel: string;
  timePopoverAriaLabel: string;
  dateValue: string;
  timeValue: string;
  minDateValue: string;
  dateAriaLabel: string;
  dateButtonAriaLabel: string;
  timeAriaLabel: string;
  timeButtonAriaLabel: string;
  onDateChange: (val: string) => void;
  onTimeChange: (val: string) => void;
}

/**
 * Renders one pill with a left-aligned themed date box and a right-aligned
 * 24-hour time box whose dropdown restricts minutes strictly to 00, 15, 30, and 45.
 */
const TimeRangeEndpointPill: React.FC<{
  config: EndpointConfig;
  activePopup: ActivePopup;
  setActivePopup: React.Dispatch<React.SetStateAction<ActivePopup>>;
}> = ({ config, activePopup, setActivePopup }) => {
  const timeBoxRef = useRef<HTMLDivElement>(null);
  const hourListRef = useRef<HTMLDivElement>(null);
  const wasTimeOpenRef = useRef(false);

  const datePopupKey: ActivePopup = config.key === 'start' ? 'start-date' : 'end-date';
  const timePopupKey: ActivePopup = config.key === 'start' ? 'start-time' : 'end-time';
  const isDateOpen = activePopup === datePopupKey;
  const isTimeOpen = activePopup === timePopupKey;

  const snapped = parseAndSnapQuarterTime(config.timeValue);
  const [editingText, setEditingText] = useState<string | null>(null);
  const displayTime = editingText ?? snapped.formatted;

  // Close time dropdown when clicking outside the time box
  useEffect(() => {
    if (!isTimeOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (timeBoxRef.current && !timeBoxRef.current.contains(e.target as Node)) {
        setActivePopup((prev) => (prev === timePopupKey ? null : prev));
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isTimeOpen, setActivePopup, timePopupKey]);

  // Center the active hour cleanly inside the internal scroll container once when opened
  useEffect(() => {
    if (isTimeOpen && !wasTimeOpenRef.current && hourListRef.current) {
      const hourNum = parseInt(snapped.hour, 10);
      const listEl = hourListRef.current;
      const itemHeight = 28;
      listEl.scrollTop = Math.max(0, hourNum * itemHeight - listEl.clientHeight / 2 + itemHeight / 2);
    }
    wasTimeOpenRef.current = isTimeOpen;
  }, [isTimeOpen, snapped.hour]);

  const handleSelectHour = (nextHour: string) => {
    const next = `${nextHour}:${snapped.minute}`;
    setEditingText(null);
    config.onTimeChange(next);
  };

  const handleSelectMinute = (nextMinute: QuarterMinute) => {
    const next = `${snapped.hour}:${nextMinute}`;
    setEditingText(null);
    config.onTimeChange(next);
  };

  return (
    <div className="flex items-center justify-between lg:justify-start gap-2 w-full lg:w-auto h-9 bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-xl px-2.5 shadow-2xs">
      <div className="flex items-center gap-1.5 min-w-0">
        <span className="w-7 text-[10px] font-bold text-[var(--text-muted)] uppercase shrink-0">
          {config.prefixLabel}
        </span>

        {/* Date show box -> calendar popup aligned left-0 to this box */}
        <ThemedDatePicker
          value={config.dateValue}
          min={config.minDateValue}
          inputAriaLabel={config.dateAriaLabel}
          buttonAriaLabel={config.dateButtonAriaLabel}
          buttonTitle={`Chọn ${config.prefixLabel.toLowerCase()} ngày`}
          inputClassName="appearance-none bg-transparent text-xs font-semibold text-[var(--text-main)] focus:outline-none cursor-pointer pr-6"
          buttonClassName="absolute right-0 p-1 rounded-md text-[var(--primary)] hover:bg-[var(--primary)]/10 transition-colors cursor-pointer"
          iconClassName="size-3.5"
          dropdownTestId={`date-dropdown-${config.key}`}
          onChange={config.onDateChange}
          isOpen={isDateOpen}
          onOpenChange={(next) => setActivePopup(next ? datePopupKey : null)}
        />
      </div>

      {/* Time show box -> time popup aligned right-0 to this box */}
      <div
        ref={timeBoxRef}
        className="relative flex items-center gap-0.5 border-l border-[var(--border-main)] pl-2 shrink-0"
      >
        <input
          type="text"
          inputMode="numeric"
          aria-label={config.timeAriaLabel}
          value={displayTime}
          maxLength={5}
          onClick={() => setActivePopup(timePopupKey)}
          onChange={(e) => {
            const raw = e.target.value;
            setEditingText(raw);
            const match = raw.trim().match(/^([01]?\d|2[0-3]):(00|15|30|45)$/);
            if (match) {
              config.onTimeChange(`${match[1].padStart(2, '0')}:${match[2]}`);
            }
          }}
          onBlur={() => {
            const normalized = parseAndSnapQuarterTime(displayTime).formatted;
            setEditingText(null);
            if (normalized !== config.timeValue) {
              config.onTimeChange(normalized);
            }
          }}
          className="w-11 bg-transparent text-xs font-bold text-[var(--text-main)] focus:outline-none cursor-pointer tabular-nums"
        />
        <button
          type="button"
          onClick={() => setActivePopup((prev) => (prev === timePopupKey ? null : timePopupKey))}
          aria-label={config.timeButtonAriaLabel}
          aria-expanded={isTimeOpen}
          title={`Chọn ${config.prefixLabel.toLowerCase()} giờ`}
          className="p-1 rounded-md text-[var(--primary)] hover:bg-[var(--primary)]/10 transition-colors cursor-pointer"
        >
          <Clock size={13} aria-hidden="true" />
        </button>

        {/* Right-aligned non-jumping dropdown with Hour (00-23) and restricted Minute (00, 15, 30, 45) */}
        {isTimeOpen && (
          <div
            role="dialog"
            aria-label={config.timePopoverAriaLabel}
            data-testid={`time-dropdown-${config.key}`}
            className="absolute top-full right-0 mt-1.5 z-50 w-44 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-2 shadow-2xl"
          >
            <div className="grid grid-cols-2 gap-1.5">
              {/* Column 1: Hour 00..23 */}
              <div className="flex flex-col">
                <span className="px-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] text-center">
                  Giờ
                </span>
                <div
                  ref={hourListRef}
                  role="listbox"
                  aria-label="Chọn giờ"
                  className="h-44 overflow-y-auto pr-0.5 space-y-0.5"
                >
                  {HOURS_24.map((h) => {
                    const selected = h === snapped.hour;
                    return (
                      <button
                        key={h}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => handleSelectHour(h)}
                        className={`w-full h-7 rounded-lg text-xs font-bold tabular-nums transition-colors cursor-pointer ${selected
                          ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                          : 'text-[var(--text-main)] hover:bg-[var(--bg-surface-2)]'
                          }`}
                      >
                        {h}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Column 2: Minutes strictly restricted to 00, 15, 30, 45 */}
              <div className="flex flex-col border-l border-[var(--border-main)] pl-1.5">
                <span className="px-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] text-center">
                  Phút
                </span>
                <div role="listbox" aria-label="Chọn phút" className="space-y-1 pt-0.5">
                  {QUARTER_MINUTES.map((m) => {
                    const selected = m === snapped.minute;
                    return (
                      <button
                        key={m}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => handleSelectMinute(m)}
                        className={`w-full h-8 rounded-lg text-xs font-bold tabular-nums transition-colors cursor-pointer ${selected
                          ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                          : 'text-[var(--text-main)] hover:bg-[var(--bg-surface-2)]'
                          }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-2 pt-1.5 border-t border-[var(--border-main)] flex items-center justify-between px-1">
              <span className="text-[11px] font-bold text-[var(--text-muted)] tabular-nums">
                {snapped.formatted}
              </span>
              <button
                type="button"
                onClick={() => setActivePopup(null)}
                className="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-[var(--primary)] text-[var(--on-primary)] hover:bg-[var(--primary-hover)] transition-colors cursor-pointer"
              >
                Xong
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Compact filter strip enabling users to select a date & time range on the parking map
 * to visualize which slots are free or already booked during that window.
 */
export const TimeRangeFilterBar: React.FC<TimeRangeFilterBarProps> = ({
  startDate,
  startTime,
  endDate,
  endTime,
  minDate,
  isFilterActive,
  isLoading,
  availableCount,
  totalCapacity,
  errorMessage,
  onStartDateChange,
  onStartTimeChange,
  onEndDateChange,
  onEndTimeChange,
  onClearFilter,
}) => {
  const [activePopup, setActivePopup] = useState<ActivePopup>(null);

  useEffect(() => {
    if (!activePopup) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActivePopup(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePopup]);

  const endpoints: EndpointConfig[] = [
    {
      key: 'start',
      prefixLabel: 'Từ',
      timePopoverAriaLabel: 'Chọn giờ bắt đầu lọc',
      dateValue: startDate,
      timeValue: startTime,
      minDateValue: minDate,
      dateAriaLabel: 'Ngày bắt đầu lọc',
      dateButtonAriaLabel: 'Chọn ngày bắt đầu lọc',
      timeAriaLabel: 'Giờ bắt đầu lọc',
      timeButtonAriaLabel: 'Chọn giờ bắt đầu lọc',
      onDateChange: onStartDateChange,
      onTimeChange: onStartTimeChange,
    },
    {
      key: 'end',
      prefixLabel: 'Đến',
      timePopoverAriaLabel: 'Chọn giờ kết thúc lọc',
      dateValue: endDate,
      timeValue: endTime,
      minDateValue: startDate || minDate,
      dateAriaLabel: 'Ngày kết thúc lọc',
      dateButtonAriaLabel: 'Chọn ngày kết thúc lọc',
      timeAriaLabel: 'Giờ kết thúc lọc',
      timeButtonAriaLabel: 'Chọn giờ kết thúc lọc',
      onDateChange: onEndDateChange,
      onTimeChange: onEndTimeChange,
    },
  ];

  return (
    <div
      data-testid="time-range-filter-bar"
      className="relative px-3 md:px-5 py-2 bg-[var(--bg-surface-2)]/70 border-b border-[var(--border-main)] shrink-0 select-none z-30 transition-colors"
    >
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
          <span className="hidden lg:inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-main)] shrink-0">
            <Calendar size={14} className="text-[var(--primary)]" />
            <span>Lọc chỗ theo giờ:</span>
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 lg:flex lg:items-center lg:gap-2">
            {endpoints.map((ep, idx) => (
              <React.Fragment key={ep.key}>
                {idx > 0 && <span className="hidden lg:inline text-xs font-bold text-[var(--text-muted)]">→</span>}
                <TimeRangeEndpointPill
                  config={ep}
                  activePopup={activePopup}
                  setActivePopup={setActivePopup}
                />
              </React.Fragment>
            ))}
          </div>

          {(isLoading || isFilterActive) && (
            <div className="flex items-center gap-2">
              {isLoading && (
                <span className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-main)] text-[var(--text-muted)]">
                  <Loader2 size={13} className="animate-spin text-[var(--primary)]" />
                  <span>Đang lọc…</span>
                </span>
              )}

              {/* Reset to Live View */}
              {isFilterActive && (
                <button
                  type="button"
                  onClick={onClearFilter}
                  disabled={isLoading}
                  aria-label="Xem trực tiếp"
                  className="h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl text-xs font-semibold bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-main)] border border-[var(--border-main)] hover:border-[var(--border-accent)] transition-all cursor-pointer shrink-0"
                  title="Quay lại trạng thái trực tiếp hiện tại của bãi xe"
                >
                  <RotateCcw size={13} />
                  <span className="lg:hidden">Mặc định</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Status summary badge when filter is active */}
        {isFilterActive && !errorMessage && (
          <div
            data-testid="time-filter-active-summary"
            className="self-start lg:self-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold"
          >
            <CheckCircle2 size={13} />
            <span>
              {typeof availableCount === 'number'
                ? typeof totalCapacity === 'number' && totalCapacity > 0
                  ? `${availableCount}/${totalCapacity} chỗ trống`
                  : `${availableCount} chỗ trống`
                : 'Đang hiển thị theo khung giờ'}
            </span>
          </div>
        )}
      </div>

      {/* Inline validation error notice */}
      {errorMessage && (
        <div
          role="alert"
          className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-rose-500"
        >
          <Clock size={12} className="shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
};

export default TimeRangeFilterBar;
