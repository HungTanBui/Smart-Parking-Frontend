import React, { useState, useRef, useEffect } from 'react';
import { Hash, AlertCircle, CheckCircle2 } from 'lucide-react';
import {
  parsePlateSegments,
  combinePlateSegments,
  validateVietnamesePlate,
  removeVietnameseTones,
  normalizePlate
} from '@/domain/entities/vehicle.entity';

export interface LicensePlateBlockInputProps {
  value: string;
  onChange: (fullPlate: string) => void;
  required?: boolean;
  className?: string;
}

export const LicensePlateBlockInput: React.FC<LicensePlateBlockInputProps> = ({
  value,
  onChange,
  className = '',
}) => {
  const initial = parsePlateSegments(value);
  const [province, setProvince] = useState(initial.province);
  const [series, setSeries] = useState(initial.series);
  const [numbers, setNumbers] = useState(initial.numbers);
  const [activeBlock, setActiveBlock] = useState<'province' | 'series' | 'numbers' | null>(null);

  const provinceRef = useRef<HTMLInputElement>(null);
  const seriesRef = useRef<HTMLInputElement>(null);
  const numbersRef = useRef<HTMLInputElement>(null);

  // Synchronize when `value` prop updates from parent (e.g. OCR scan or reset)
  useEffect(() => {
    const currentNorm = normalizePlate(`${province}${series}${numbers}`);
    const propNorm = normalizePlate(value);
    if (currentNorm !== propNorm) {
      const parsed = parsePlateSegments(value);
      setProvince(parsed.province);
      setSeries(parsed.series);
      setNumbers(parsed.numbers);
    }
  }, [value]);

  // Conduct the fullstring plate from 3 segments and emit to parent
  const emitChange = (p: string, s: string, n: string) => {
    const conductedFullString = combinePlateSegments({ province: p, series: s, numbers: n });
    onChange(conductedFullString);
  };

  // Live plate validation
  const conductedPlate = combinePlateSegments({ province, series, numbers });
  const validation = conductedPlate ? validateVietnamesePlate(conductedPlate) : null;

  // 1. Province Handler (up to 2 digits)
  const handleProvinceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 2);
    setProvince(val);
    emitChange(val, series, numbers);

    if (val.length === 2) {
      seriesRef.current?.focus();
      seriesRef.current?.select();
    }
  };

  const handleProvinceKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowRight' && province.length === 2) {
      seriesRef.current?.focus();
    } else if (e.key === 'Enter' || e.key === '-' || e.key === ' ') {
      e.preventDefault();
      seriesRef.current?.focus();
    }
  };

  // 2. Series Handler (1-3 chars: e.g. 'H', 'F1', 'LD', 'MD1')
  const handleSeriesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;

    // If user already typed series (e.g. 'H' or 'F1') and types a digit, route extra digits to numbers block
    if (series.length >= 1 && /\d$/.test(raw)) {
      // If series is already 2 chars (e.g. 'F1' or 'LD') and another digit is typed, send to numbers block
      if (series.length >= 2 || (series.length === 1 && !/^[A-Z]$/.test(series))) {
        const lastDigit = raw.slice(-1);
        const newNum = (lastDigit + numbers.replace(/\D/g, '')).slice(0, 5);
        const formattedNum = newNum.length === 5 ? `${newNum.slice(0, 3)}.${newNum.slice(3, 5)}` : newNum;
        setNumbers(formattedNum);
        emitChange(province, series, formattedNum);
        numbersRef.current?.focus();
        return;
      }
    }

    const sanitized = removeVietnameseTones(raw)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 3);

    setSeries(sanitized);
    emitChange(province, sanitized, numbers);

    // Auto-advance if series complete (e.g. 'F1', 'LD', 'KT')
    if (sanitized.length === 2 && !/^[A-Z]{2}$/.test(sanitized)) {
      numbersRef.current?.focus();
      numbersRef.current?.select();
    }
  };

  const handleSeriesKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !series) {
      provinceRef.current?.focus();
    } else if (e.key === 'ArrowLeft' && (e.currentTarget.selectionStart === 0 || !series)) {
      provinceRef.current?.focus();
    } else if (e.key === 'ArrowRight') {
      numbersRef.current?.focus();
    } else if (e.key === '-' || e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      numbersRef.current?.focus();
    }
  };

  // 3. Numbers Handler (4-5 digits, e.g. 876.56, 123.45, 1234)
  const handleNumbersChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawDigits = e.target.value.replace(/\D/g, '').slice(0, 5);
    let formatted = rawDigits;
    if (rawDigits.length === 5) {
      formatted = `${rawDigits.slice(0, 3)}.${rawDigits.slice(3, 5)}`;
    }
    setNumbers(formatted);
    emitChange(province, series, formatted);
  };

  const handleNumbersKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !numbers) {
      seriesRef.current?.focus();
    } else if (e.key === 'ArrowLeft' && (e.currentTarget.selectionStart === 0 || !numbers)) {
      seriesRef.current?.focus();
    }
  };

  // Paste handling on any block: parses full plate into 3 segments
  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text');
    if (!pasted) return;

    const parsed = parsePlateSegments(pasted);
    if (parsed.province) {
      setProvince(parsed.province);
      setSeries(parsed.series);
      setNumbers(parsed.numbers);
      emitChange(parsed.province, parsed.series, parsed.numbers);
      numbersRef.current?.focus();
    }
  };

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      {/* Header with Title */}
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold text-[var(--text-main)] flex items-center gap-1.5">
          <Hash className="size-3.5 text-[var(--primary)]" />
          <span>Biển số xe</span>
          <span className="text-rose-500">*</span>
        </label>
      </div>

      {/* 3-Block Segmented Input Card */}
      <div className="p-3 sm:p-3.5 rounded-xl bg-[var(--bg-surface-2)]/70 border border-[var(--border-main)] transition-all hover:border-[var(--border-accent)]">
        <div className="flex items-center justify-center gap-1.5 sm:gap-2.5">

          {/* Block 1: Mã tỉnh */}
          <div className="flex flex-col items-center gap-1">
            <input
              ref={provinceRef}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={2}
              value={province}
              onChange={handleProvinceChange}
              onKeyDown={handleProvinceKeyDown}
              onPaste={handlePaste}
              onFocus={() => setActiveBlock('province')}
              onBlur={() => setActiveBlock(null)}
              placeholder="51"
              className={`w-15 sm:w-20 h-11 text-center text-lg sm:text-xl font-semibold font-sans tabular-nums tracking-wider rounded-xl border bg-[var(--bg-surface)] text-[var(--primary)] placeholder:text-[var(--text-dim)] focus:outline-none transition-all shadow-xs ${activeBlock === 'province'
                  ? 'border-[var(--primary)] ring-2 ring-[var(--primary-soft)]'
                  : 'border-[var(--border-main)] hover:border-[var(--border-accent)]'
                }`}
              required
            />
            <span className="text-[10px] font-medium text-[var(--text-muted)]">
              Mã tỉnh
            </span>
          </div>

          {/* Separator 1 */}
          <div className="pb-4">
            <span className="text-lg font-medium text-[var(--text-muted)] select-none">-</span>
          </div>

          {/* Block 2: Ký hiệu */}
          <div className="flex flex-col items-center gap-1">
            <input
              ref={seriesRef}
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              maxLength={3}
              value={series}
              onChange={handleSeriesChange}
              onKeyDown={handleSeriesKeyDown}
              onPaste={handlePaste}
              onFocus={() => setActiveBlock('series')}
              onBlur={() => setActiveBlock(null)}
              placeholder="F1"
              className={`w-17 sm:w-22 h-11 text-center text-lg sm:text-xl font-semibold font-sans tracking-wider uppercase rounded-xl border bg-[var(--bg-surface)] text-[var(--primary)] placeholder:text-[var(--text-dim)] focus:outline-none transition-all shadow-xs ${activeBlock === 'series'
                  ? 'border-[var(--primary)] ring-2 ring-[var(--primary-soft)]'
                  : 'border-[var(--border-main)] hover:border-[var(--border-accent)]'
                }`}
              required
            />
            <span className="text-[10px] font-medium text-[var(--text-muted)]">
              Ký hiệu
            </span>
          </div>

          {/* Separator 2 */}
          <div className="pb-4">
            <span className="text-lg font-medium text-[var(--text-muted)] select-none">-</span>
          </div>

          {/* Block 3: Số xe */}
          <div className="flex-1 max-w-[160px] flex flex-col items-center gap-1">
            <input
              ref={numbersRef}
              type="text"
              inputMode="numeric"
              pattern="[0-9.]*"
              maxLength={6}
              value={numbers}
              onChange={handleNumbersChange}
              onKeyDown={handleNumbersKeyDown}
              onPaste={handlePaste}
              onFocus={() => setActiveBlock('numbers')}
              onBlur={() => setActiveBlock(null)}
              placeholder="876.56"
              className={`w-full h-11 text-center text-lg sm:text-xl font-semibold font-sans tabular-nums tracking-widest rounded-xl border bg-[var(--bg-surface)] text-[var(--primary)] placeholder:text-[var(--text-dim)] focus:outline-none transition-all shadow-xs ${activeBlock === 'numbers'
                  ? 'border-[var(--primary)] ring-2 ring-[var(--primary-soft)]'
                  : 'border-[var(--border-main)] hover:border-[var(--border-accent)]'
                }`}
              required
            />
            <span className="text-[10px] font-medium text-[var(--text-muted)]">
              Số xe
            </span>
          </div>

        </div>
      </div>

      {/* System Conducted Fullstring Plate & Live Status */}
      {(conductedPlate || (validation && !validation.isValid && conductedPlate.length >= 4)) && (
        <div className="flex items-center justify-between px-0.5 min-h-[20px]">
          {validation && !validation.isValid && conductedPlate.length >= 4 ? (
            <p className="text-xs text-rose-500 flex items-center gap-1 font-medium">
              <AlertCircle className="size-3.5 shrink-0" />
              <span>{validation.message}</span>
            </p>
          ) : (
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] flex-wrap">
              <span>Biển số:</span>
              <span className="font-sans font-semibold tabular-nums text-[var(--primary)] bg-[var(--primary-soft)] px-2 py-0.5 rounded-md border border-[var(--border-accent)] tracking-wider">
                {conductedPlate}
              </span>
              {validation?.isValid && (
                <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-medium">
                  <CheckCircle2 className="size-3.5" />
                  <span>Hợp lệ</span>
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default LicensePlateBlockInput;
