import React, { useRef, useEffect } from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';

export interface BlendedStepperBlockProps {
  label: string; // e.g. "NGÀY", "THÁNG", "NĂM", "GIỜ", "PHÚT"
  value: string; // Formatted 2-digit string
  onIncrement: () => void;
  onDecrement: () => void;
  onChangeRaw: (val: string) => void;
  onBlur?: () => void;
  canDecrement?: boolean;
  canIncrement?: boolean;
  disabled?: boolean;
  ariaLabel: string;
  id?: string;
  describedBy?: string;
  maxLength?: number;
  stepNote?: string;
  className?: string;
}

/**
 * Stepper block with separate external up/down buttons and an isolated input box
 * that only displays the numerical value.
 */
export const BlendedStepperBlock: React.FC<BlendedStepperBlockProps> = ({
  label,
  value,
  onIncrement,
  onDecrement,
  onChangeRaw,
  onBlur,
  canDecrement = true,
  canIncrement = true,
  disabled = false,
  ariaLabel,
  id,
  describedBy,
  maxLength = 2,
  stepNote,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  // Wheel listener: prevent browser scroll and step number up/down
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let wheelAccumulator = 0;
    const WHEEL_THRESHOLD = 30;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (disabled) return;

      wheelAccumulator += e.deltaY;
      if (Math.abs(wheelAccumulator) >= WHEEL_THRESHOLD) {
        if (wheelAccumulator < 0) {
          if (canIncrement) onIncrement();
        } else {
          if (canDecrement) onDecrement();
        }
        wheelAccumulator = 0;
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [disabled, canIncrement, canDecrement, onIncrement, onDecrement]);

  return (
    <div
      ref={containerRef}
      className={`flex flex-col items-center w-12 sm:w-14 select-none ${className}`}
    >
      {/* Label above block */}
      <div className="text-[10px] font-semibold text-[var(--text-muted)] tracking-wider uppercase mb-0.5 flex items-center gap-0.5">
        <span>{label}</span>
        {stepNote && <span className="text-[9px] text-[var(--primary)] font-sans">({stepNote})</span>}
      </div>

      {/* External Up Button (Outside the input box) */}
      <button
        type="button"
        onClick={onIncrement}
        disabled={disabled || !canIncrement}
        aria-label={`Tăng ${ariaLabel}`}
        className="w-full h-4.5 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--primary)]/10 rounded-md disabled:opacity-20 disabled:hover:bg-transparent disabled:hover:text-[var(--text-muted)] disabled:cursor-not-allowed transition-colors cursor-pointer mb-0.5"
      >
        <ChevronUp className="size-3.5" />
      </button>

      {/* Isolated Input Box: ONLY shows the value */}
      <div className="w-full">
        <input
          type="text"
          inputMode="numeric"
          id={id}
          value={value}
          onChange={(e) => onChangeRaw(e.target.value)}
          onBlur={onBlur}
          disabled={disabled}
          aria-label={ariaLabel}
          aria-describedby={describedBy}
          maxLength={maxLength}
          className="w-full h-8 text-center font-sans font-bold text-xs sm:text-sm leading-none bg-[var(--bg-surface)] dark:bg-slate-800 text-slate-900 dark:text-white border border-[var(--border-main)] dark:border-slate-700 hover:border-[var(--primary)]/50 focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)]/25 rounded-lg shadow-xs focus:outline-none transition-all select-all"
        />
      </div>

      {/* External Down Button (Outside the input box) */}
      <button
        type="button"
        onClick={onDecrement}
        disabled={disabled || !canDecrement}
        aria-label={`Giảm ${ariaLabel}`}
        className="w-full h-4.5 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--primary)]/10 rounded-md disabled:opacity-20 disabled:hover:bg-transparent disabled:hover:text-[var(--text-muted)] disabled:cursor-not-allowed transition-colors cursor-pointer mt-0.5"
      >
        <ChevronDown className="size-3.5" />
      </button>
    </div>
  );
};

export default BlendedStepperBlock;
