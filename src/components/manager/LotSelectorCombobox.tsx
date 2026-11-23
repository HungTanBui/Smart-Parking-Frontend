import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Building2, Check, ChevronDown, Search } from 'lucide-react';

/** Tùy chọn bãi đỗ hiển thị trong combobox. */
export interface LotSelectorOption {
  id: string;
  name: string;
  code?: string;
  address?: string;
  isActive?: boolean;
}

/** Props cho component chọn bãi đỗ `LotSelectorCombobox`. */
export interface LotSelectorComboboxProps {
  lots: LotSelectorOption[];
  value: string;
  onChange: (value: string) => void;
  label?: string;
  allOptionLabel?: string;
  allOptionValue?: string;
  align?: 'left' | 'right';
  className?: string;
}

/**
 * Combobox chọn bãi đỗ theo phong cách SPACEIN Main UI: nút bấm có badge emerald, trạng thái hoạt động,
 * popup danh sách tìm kiếm được (hỗ trợ ArrowUp / ArrowDown / Enter / Esc) và thẻ `<select className="sr-only">` đồng bộ.
 */
export const LotSelectorCombobox: React.FC<LotSelectorComboboxProps> = ({
  lots,
  value,
  onChange,
  label = 'Chọn bãi',
  allOptionLabel,
  allOptionValue = 'all',
  align = 'left',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onDocKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onDocKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onDocKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      searchRef.current?.focus();
    }
  }, [open]);

  const selectedLot = lots.find((l) => l.id === value) ?? null;
  const isAllSelected = Boolean(allOptionLabel) && value === allOptionValue;
  const showSearch = lots.length >= 4;

  const filteredLots = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return lots;
    return lots.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        (l.code?.toLowerCase().includes(q) ?? false) ||
        (l.address?.toLowerCase().includes(q) ?? false)
    );
  }, [lots, search]);

  const selectableIds = useMemo(
    () => [...(allOptionLabel ? [allOptionValue] : []), ...filteredLots.map((l) => l.id)],
    [allOptionLabel, allOptionValue, filteredLots]
  );

  const clampedActiveIndex =
    selectableIds.length > 0 ? Math.min(Math.max(activeIndex, 0), selectableIds.length - 1) : -1;

  const toggleOpen = () => {
    setOpen((prev) => {
      if (!prev) {
        setSearch('');
        const selectedIdx = selectableIds.indexOf(value);
        setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);
      }
      return !prev;
    });
  };

  const displayLabel = isAllSelected
    ? allOptionLabel
    : selectedLot
      ? selectedLot.name
      : allOptionLabel ?? 'Chọn bãi đỗ';

  const pick = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const selectedIdx = selectableIds.indexOf(value);
        setSearch('');
        setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);
        setOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }

    if (selectableIds.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % selectableIds.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + selectableIds.length) % selectableIds.length);
    } else if (
      e.key === 'Enter' &&
      clampedActiveIndex >= 0 &&
      (e.target === searchRef.current || e.target === triggerRef.current)
    ) {
      e.preventDefault();
      pick(selectableIds[clampedActiveIndex]);
    }
  };

  return (
    <div ref={rootRef} onKeyDown={handleKeyDown} className={`relative ${className}`}>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="sr-only"
      >
        {allOptionLabel && <option value={allOptionValue}>{allOptionLabel}</option>}
        {lots.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
            {l.isActive === false ? ' (ngừng hoạt động)' : ''}
          </option>
        ))}
      </select>

      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={toggleOpen}
        className="w-full min-w-[220px] flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:border-[var(--border-accent)] focus:outline-none focus:border-[var(--primary)] transition-colors shadow-2xs cursor-pointer text-left"
      >
        <span className="flex items-center gap-2 min-w-0">
          <span
            className="w-7 h-7 rounded-lg bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <Building2 size={14} />
          </span>
          <span className="min-w-0">
            <span className="flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  selectedLot?.isActive === false ? 'bg-slate-400' : 'bg-[var(--primary)]'
                }`}
                aria-hidden="true"
              />
              <span className="text-xs sm:text-sm font-semibold text-[var(--text-main)] truncate">
                {displayLabel}
              </span>
            </span>
            {selectedLot?.code && (
              <span className="block text-[11px] text-[var(--text-muted)] truncate pl-3">
                {selectedLot.code}
                {selectedLot.isActive === false ? ' · Ngừng hoạt động' : ''}
              </span>
            )}
          </span>
        </span>
        <ChevronDown
          size={15}
          aria-hidden="true"
          className={`text-[var(--text-muted)] shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          className={`absolute ${
            align === 'right' ? 'right-0 left-auto' : 'left-0'
          } mt-1.5 w-full min-w-[280px] max-w-[360px] z-40 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xl overflow-hidden`}
        >
          {showSearch && (
            <div className="p-2 border-b border-[var(--border-main)] bg-[var(--bg-surface-2)]">
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
                <input
                  ref={searchRef}
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setActiveIndex(0);
                  }}
                  placeholder="Tìm tên, mã hoặc địa chỉ bãi..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>
            </div>
          )}

          <ul id={listboxId} role="listbox" aria-label={label} className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
            {allOptionLabel && (
              <li role="option" aria-selected={isAllSelected}>
                <button
                  type="button"
                  onClick={() => pick(allOptionValue)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs cursor-pointer transition-colors ${
                    isAllSelected
                      ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-bold'
                      : clampedActiveIndex === 0
                        ? 'bg-[var(--bg-surface-2)] text-[var(--text-main)] ring-1 ring-[var(--border-accent)] font-medium'
                        : 'text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] font-medium'
                  }`}
                >
                  <span>{allOptionLabel}</span>
                  {isAllSelected && <Check size={14} className="shrink-0" />}
                </button>
              </li>
            )}

            {filteredLots.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                Không tìm thấy bãi đỗ phù hợp.
              </li>
            ) : (
              filteredLots.map((lot, idx) => {
                const optionIndex = allOptionLabel ? idx + 1 : idx;
                const selected = lot.id === value;
                const activeHighlight = optionIndex === clampedActiveIndex && !selected;
                const inactive = lot.isActive === false;
                return (
                  <li key={lot.id} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      onClick={() => pick(lot.id)}
                      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[var(--primary-soft)] text-[var(--primary)]'
                          : activeHighlight
                            ? 'bg-[var(--bg-surface-2)] text-[var(--text-main)] ring-1 ring-[var(--border-accent)]'
                            : 'hover:bg-[var(--bg-surface-2)] text-[var(--text-main)]'
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${inactive ? 'bg-slate-400' : 'bg-[var(--primary)]'}`}
                            aria-hidden="true"
                          />
                          <span className={`text-xs truncate ${selected ? 'font-bold text-[var(--primary)]' : 'font-semibold'}`}>
                            {lot.name}
                          </span>
                          {inactive && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--bg-surface-2)] text-[var(--text-muted)] shrink-0">
                              Ngừng
                            </span>
                          )}
                        </span>
                        {(lot.code || lot.address) && (
                          <span className="block text-[11px] text-[var(--text-muted)] truncate pl-3 mt-0.5">
                            {[lot.code, lot.address].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </span>
                      {selected && <Check size={14} className="text-[var(--primary)] shrink-0" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
};

export default LotSelectorCombobox;
