import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { AdminParkingLot } from '@/domain/entities';

export type OperationalLotStatus = 'active' | 'closed' | 'maintenance';

export interface LotStatusControlProps {
  status: AdminParkingLot['status'];
  disabled?: boolean;
  onChange: (newStatus: OperationalLotStatus) => void;
}

const STATUS_CONFIG: Record<
  OperationalLotStatus,
  {
    label: string;
    sublabel: string;
    pillClass: string;
    dotClass: string;
    textClass: string;
  }
> = {
  active: {
    label: 'Mở cửa',
    sublabel: 'Bãi đỗ sẵn sàng đón xe vào/ra',
    pillClass:
      'bg-[var(--status-success-bg)] text-[var(--status-avail-text)] border-[var(--status-success-border)] hover:brightness-105',
    dotClass: 'bg-[var(--status-avail-text)]',
    textClass: 'text-[var(--status-avail-text)]',
  },
  closed: {
    label: 'Đóng cửa',
    sublabel: 'Tạm ngưng đón thêm lượt xe mới',
    pillClass:
      'bg-[var(--status-error-bg)] text-[var(--danger-text)] border-[var(--status-error-border)] hover:brightness-105',
    dotClass: 'bg-[var(--status-occ)]',
    textClass: 'text-[var(--danger-text)]',
  },
  maintenance: {
    label: 'Bảo trì',
    sublabel: 'Bảo dưỡng hoặc sửa chữa hệ thống',
    pillClass:
      'bg-[var(--status-warning-bg)] text-[var(--status-res-text)] border-[var(--status-warning-border)] hover:brightness-105',
    dotClass: 'bg-[var(--status-res-text)]',
    textClass: 'text-[var(--status-res-text)]',
  },
};

const OPTIONS: OperationalLotStatus[] = ['active', 'closed', 'maintenance'];

/** Nút chuyển đổi trạng thái hoạt động của bãi đỗ (Mở cửa / Đóng cửa / Bảo trì) hoặc nhãn khóa khi Admin ngừng hoạt động. */
export const LotStatusControl: React.FC<LotStatusControlProps> = ({ status, disabled = false, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  if (status === 'inactive') {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]">
        <span className="w-2 h-2 rounded-full bg-[var(--status-unavail)]" />
        Ngưng hoạt động
      </span>
    );
  }

  const normalized: OperationalLotStatus =
    status === 'closed' ? 'closed' : status === 'maintenance' ? 'maintenance' : 'active';
  const current = STATUS_CONFIG[normalized];

  return (
    <div className="relative inline-block text-left" ref={containerRef}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        title="Bấm để chuyển đổi trạng thái bãi đỗ"
        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed ${current.pillClass}`}
      >
        <span
          className={`w-2 h-2 rounded-full shrink-0 ${current.dotClass} ${
            normalized === 'active' ? 'animate-pulse' : ''
          }`}
        />
        <span>{current.label}</span>
        <ChevronDown
          size={13}
          className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Chuyển đổi trạng thái bãi đỗ"
          className="absolute right-0 top-full mt-1.5 z-50 w-68 p-1.5 rounded-2xl bg-[var(--bg-dropdown,var(--bg-surface))] border border-[var(--border-main)] shadow-2xl animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="px-3 py-1.5 text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider border-b border-[var(--border-main)] mb-1">
            Chuyển đổi trạng thái bãi đỗ
          </div>
          <div className="space-y-1">
            {OPTIONS.map((optKey) => {
              const opt = STATUS_CONFIG[optKey];
              const isSelected = normalized === optKey;
              return (
                <button
                  key={optKey}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  onClick={() => {
                    onChange(optKey);
                    setIsOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--bg-surface-2)] font-bold'
                      : 'hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)]'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${opt.dotClass}`} />
                    <div>
                      <div className={`font-bold ${opt.textClass}`}>{opt.label}</div>
                      <div className="text-[11px] text-[var(--text-muted)] leading-snug">{opt.sublabel}</div>
                    </div>
                  </div>
                  {isSelected && <Check size={14} className={`${opt.textClass} shrink-0`} aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default LotStatusControl;
