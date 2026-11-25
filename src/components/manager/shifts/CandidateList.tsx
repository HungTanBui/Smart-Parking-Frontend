import React from 'react';
import { RefreshCw } from 'lucide-react';
import { Notice, SecondaryButton } from '@/components/admin/AdminUi';
import type { ReplacementCandidate } from '@/domain/entities/shift.entity';

interface CandidateListProps {
  name: string;
  legend: string;
  candidates: ReplacementCandidate[] | null;
  loading: boolean;
  error: string | null;
  selectedId: string;
  disabled?: boolean;
  onSelect: (staffUserId: string) => void;
  onRetry: () => void;
}

/** Danh sách ứng viên thay thế dạng radio: người sẵn sàng lên trước, người bận xám kèm lý do. */
export const CandidateList: React.FC<CandidateListProps> = ({
  name,
  legend,
  candidates,
  loading,
  error,
  selectedId,
  disabled,
  onSelect,
  onRetry,
}) => {
  if (loading) {
    return (
      <div className="py-6 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
        <RefreshCw size={16} className="animate-spin text-[var(--primary)]" aria-hidden="true" />
        <span>Đang tải danh sách nhân viên...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-start gap-2">
        <Notice type="error" text={error} />
        <SecondaryButton onClick={onRetry} disabled={disabled}>
          Thử lại
        </SecondaryButton>
      </div>
    );
  }

  if (!candidates || candidates.length === 0) {
    return (
      <p className="py-4 text-center text-xs text-[var(--text-muted)] rounded-xl border border-dashed border-[var(--border-main)]">
        Không có nhân viên nào phù hợp.
      </p>
    );
  }

  const ordered = [...candidates].sort((a, b) => Number(b.available) - Number(a.available));
  const noneAvailable = ordered.every((c) => !c.available);

  return (
    <fieldset className="flex flex-col gap-2 min-w-0">
      <legend className="text-xs font-semibold text-[var(--text-muted)] mb-1">
        {legend}
        <span className="text-[var(--status-error)]"> *</span>
      </legend>
      <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto pr-0.5">
        {ordered.map((c) => {
          const checked = selectedId === c.staffUserId;
          return (
            <label
              key={c.staffUserId}
              className={`flex items-start gap-2.5 px-3 py-2 rounded-xl border text-xs transition-colors ${
                !c.available
                  ? 'opacity-60 cursor-not-allowed bg-[var(--bg-surface-2)] border-[var(--border-main)] text-[var(--text-muted)]'
                  : checked
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)] cursor-pointer'
                    : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] cursor-pointer'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={c.staffUserId}
                checked={checked}
                disabled={!c.available || disabled}
                onChange={() => onSelect(c.staffUserId)}
                className="mt-0.5 accent-[var(--primary)]"
              />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-[var(--text-main)] truncate">
                  {c.fullName ?? 'Không rõ tên'}
                </span>
                {!c.available && c.reason && (
                  <span className="block text-[11px] text-[var(--text-muted)] mt-0.5">{c.reason}</span>
                )}
              </span>
            </label>
          );
        })}
      </div>
      {noneAvailable && (
        <p className="text-[11px] text-[var(--text-muted)]">Hiện không có nhân viên nào sẵn sàng nhận ca này.</p>
      )}
    </fieldset>
  );
};

export default CandidateList;
