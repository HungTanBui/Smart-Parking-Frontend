import React from 'react';

export interface SubTabOption<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  /** Số việc đang chờ (hiện thành huy hiệu khi lớn hơn 0). */
  count?: number;
}

interface SubTabsProps<T extends string> {
  /** Tên nhóm cho trình đọc màn hình. */
  label: string;
  options: SubTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

/**
 * Nút chuyển qua lại giữa các phần trong một tab (ví dụ Ca làm / Vị trí), để trang không phải có quá nhiều tab.
 */
export function SubTabs<T extends string>({ label, options, value, onChange }: SubTabsProps<T>) {
  return (
    <div
      className="inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] p-1 self-start"
      role="tablist"
      aria-label={label}
    >
      {options.map((o) => {
        const active = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              active
                ? 'bg-[var(--bg-surface)] text-[var(--primary)] border border-[var(--border-accent)]/60 shadow-2xs'
                : 'border border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            {o.icon}
            {o.label}
            {!!o.count && (
              <span
                className="min-w-[18px] rounded-full bg-[var(--primary)] px-1.5 text-[10px] leading-[18px] font-bold tabular-nums text-[var(--on-primary)]"
                aria-label={`${o.count} đang chờ`}
              >
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default SubTabs;
