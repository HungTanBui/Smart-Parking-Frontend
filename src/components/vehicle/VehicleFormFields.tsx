import React from 'react';
import { Fuel, Zap, Leaf, Palette, Tag, Wallet } from 'lucide-react';
import { VehicleType } from '@/domain/entities/vehicle.entity';

export const MAX_VEHICLE_IMAGE_SIZE = 5 * 1024 * 1024;

export const SIMPLE_ENGINE_OPTIONS: {
  value: VehicleType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: 'gas/oil', label: 'Xăng', icon: Fuel },
  { value: 'ev', label: 'Điện', icon: Zap },
  { value: 'hybrid', label: 'Cả 2 (Hybrid)', icon: Leaf },
];

export const POPULAR_BRANDS = [
  'VinFast',
  'Toyota',
  'Hyundai',
  'Kia',
  'Mazda',
  'Honda',
];

export const POPULAR_COLORS: { label: string; dotClass: string }[] = [
  { label: 'Trắng', dotClass: 'bg-white border border-slate-300' },
  { label: 'Đen', dotClass: 'bg-neutral-900 border border-neutral-600' },
  { label: 'Bạc', dotClass: 'bg-slate-300 border border-slate-400' },
  { label: 'Xám', dotClass: 'bg-slate-500 border border-slate-400' },
  { label: 'Đỏ', dotClass: 'bg-rose-500 border border-rose-400' },
  { label: 'Xanh', dotClass: 'bg-sky-500 border border-sky-400' },
];

interface EngineTypeFieldProps {
  value: VehicleType;
  onChange: (value: VehicleType) => void;
}

export const EngineTypeField: React.FC<EngineTypeFieldProps> = ({ value, onChange }) => (
  <div className="space-y-2">
    <label className="text-xs font-semibold text-[var(--text-main)] block">
      Loại động cơ
    </label>

    <div className="grid grid-cols-3 gap-2">
      {SIMPLE_ENGINE_OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const isSelected = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-label={opt.label}
            aria-pressed={isSelected}
            onClick={() => onChange(opt.value)}
            className={`py-2.5 px-2.5 rounded-xl border flex flex-col sm:flex-row items-center justify-center gap-1.5 transition-all cursor-pointer ${
              isSelected
                ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] font-semibold ring-1 ring-[var(--border-accent)] shadow-xs'
                : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/70 text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] font-medium'
            }`}
          >
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                isSelected
                  ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
              }`}
            >
              <Icon className="size-3.5" />
            </div>
            <span className="text-xs font-semibold leading-tight">{opt.label}</span>
          </button>
        );
      })}
    </div>
  </div>
);

interface BrandAndColorFieldsProps {
  idPrefix: string;
  brand: string;
  color: string;
  onBrandChange: (value: string) => void;
  onColorChange: (value: string) => void;
  reviewFields?: string[];
}

export const BrandAndColorFields: React.FC<BrandAndColorFieldsProps> = ({
  idPrefix,
  brand,
  color,
  onBrandChange,
  onColorChange,
  reviewFields = [],
}) => {
  const needsBrandReview = reviewFields.includes('vehicleBrand');
  const needsColorReview = reviewFields.includes('vehicleColor');

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
      <div>
        <div className="flex items-center justify-between min-h-[22px] mb-1">
          <label htmlFor={`${idPrefix}-brand`} className="text-xs font-semibold text-[var(--text-main)] flex items-center gap-1">
            <span>Hãng xe</span>
            <span className="text-rose-500">*</span>
          </label>
          {needsBrandReview && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/10 text-amber-500 border border-amber-500/30">
              Cần kiểm tra
            </span>
          )}
        </div>
        <input
          id={`${idPrefix}-brand`}
          type="text"
          value={brand}
          onChange={(e) => onBrandChange(e.target.value)}
          placeholder="VD: VinFast, Toyota, Mazda..."
          className={`w-full h-10 rounded-xl px-3 text-sm font-normal text-[var(--text-main)] border focus:outline-none transition-all ${
            needsBrandReview
              ? 'border-amber-500/60 bg-amber-500/[0.03] focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20'
              : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/70 focus:bg-[var(--bg-surface)] focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-soft)]'
          }`}
          required
        />
        <div className="flex flex-wrap items-center gap-1.5 mt-2">
          {POPULAR_BRANDS.map((b) => {
            const isActive = brand.trim().toLowerCase() === b.toLowerCase();
            return (
              <button
                key={b}
                type="button"
                onClick={() => onBrandChange(b)}
                className={`text-[11px] px-2 py-0.5 rounded-lg border transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[var(--primary-soft)] border-[var(--border-accent)] text-[var(--primary)] font-semibold'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border-[var(--border-main)] font-normal'
                }`}
              >
                {b}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between min-h-[22px] mb-1">
          <label htmlFor={`${idPrefix}-color`} className="text-xs font-semibold text-[var(--text-main)] flex items-center gap-1">
            <Palette className="size-3.5 text-[var(--primary)]" />
            <span>Màu sắc xe</span>
            <span className="text-rose-500">*</span>
          </label>
          {needsColorReview && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/10 text-amber-500 border border-amber-500/30">
              Cần kiểm tra
            </span>
          )}
        </div>
        <input
          id={`${idPrefix}-color`}
          type="text"
          value={color}
          onChange={(e) => onColorChange(e.target.value)}
          placeholder="VD: Trắng, Đen, Xám..."
          className={`w-full h-10 rounded-xl px-3 text-sm font-normal text-[var(--text-main)] border focus:outline-none transition-all ${
            needsColorReview
              ? 'border-amber-500/60 bg-amber-500/[0.03] focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20'
              : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/70 focus:bg-[var(--bg-surface)] focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-soft)]'
          }`}
          required
        />
        <div className="flex flex-wrap items-center gap-1.5 mt-2">
          {POPULAR_COLORS.map((c) => {
            const isActive = color.trim().toLowerCase() === c.label.toLowerCase();
            return (
              <button
                key={c.label}
                type="button"
                onClick={() => onColorChange(c.label)}
                className={`text-[11px] px-2 py-0.5 rounded-lg border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-[var(--primary-soft)] border-[var(--border-accent)] text-[var(--primary)] font-semibold'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border-[var(--border-main)] font-normal'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${c.dotClass}`} aria-hidden="true" />
                <span>{c.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface NicknameFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
}

export const NicknameField: React.FC<NicknameFieldProps> = ({ id, value, onChange }) => (
  <div>
    <label htmlFor={id} className="text-xs font-semibold text-[var(--text-main)] flex items-center gap-1.5 mb-1">
      <Tag className="size-3.5 text-[var(--primary)]" />
      <span>Tên xe</span>
      <span className="text-[11px] font-normal text-[var(--text-muted)]">(Tùy chọn)</span>
    </label>
    <input
      id={id}
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder="VD: Xe gia đình, Xe đi làm..."
      className="w-full h-10 rounded-xl px-3 text-sm font-normal text-[var(--text-main)] bg-[var(--bg-surface-2)]/70 focus:bg-[var(--bg-surface)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-soft)] focus:outline-none transition-all"
    />
  </div>
);

interface AutoPaymentToggleFieldProps {
  checked: boolean;
  onToggle: () => void;
}

export const AutoPaymentToggleField: React.FC<AutoPaymentToggleFieldProps> = ({
  checked,
  onToggle,
}) => (
  <div className="p-3 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/50 flex items-center justify-between gap-3">
    <div className="flex items-center gap-2.5 min-w-0">
      <div
        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
          checked
            ? 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--border-accent)]'
            : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-main)]'
        }`}
      >
        <Wallet className="size-4" />
      </div>
      <div className="min-w-0">
        <span className="text-xs font-semibold text-[var(--text-main)] block">
          Tự động trừ tiền qua ví
        </span>
        <span className="text-[11px] font-normal text-[var(--text-muted)] block truncate">
          Mở cổng tự động khi ra bãi, không cần quét mã thanh toán
        </span>
      </div>
    </div>

    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label="Tự động trừ tiền qua ví"
      onClick={onToggle}
      className={`w-11 h-6 rounded-full transition-colors relative p-0.5 shrink-0 cursor-pointer ${
        checked ? 'bg-[var(--primary)]' : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <div
        className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);
