import React from 'react';

export type VehicleScenarioType =
  | 'default'
  | 'shared'
  | 'modal_add'
  | 'conflict'
  | 'delete_dialog'
  | 'empty'
  | 'max_limit';

interface VehicleScenarioBarProps {
  currentScenario: VehicleScenarioType;
  onScenarioChange: (scenario: VehicleScenarioType) => void;
}

const SCENARIOS: { id: VehicleScenarioType; label: string }[] = [
  { id: 'default', label: '1. Mặc định (51H-123.45)' },
  { id: 'shared', label: '2. Xe được chia sẻ (30A-678.90)' },
  { id: 'modal_add', label: '3. Mở popup Thêm xe' },
  { id: 'conflict', label: '4. Xung đột sở hữu' },
  { id: 'delete_dialog', label: '5. Dialog Xóa xe' },
  { id: 'empty', label: '6. Danh sách trống' },
  { id: 'max_limit', label: '7. Đạt giới hạn (10/10)' },
];

export const VehicleScenarioBar: React.FC<VehicleScenarioBarProps> = ({
  currentScenario,
  onScenarioChange,
}) => {
  return (
    <div className="w-full bg-[var(--bg-surface-2)] border-b border-[var(--border-main)] py-2 px-4 sm:px-6 select-none shrink-0 overflow-x-auto">
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-3 min-w-max">
        {/* Scenario Header label */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="material-symbols-outlined text-[var(--primary)] text-[18px]">tune</span>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            KỊCH BẢN KIỂM THỬ:
          </span>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          {SCENARIOS.map((sc) => {
            const isActive = currentScenario === sc.id;
            return (
              <button
                key={sc.id}
                onClick={() => onScenarioChange(sc.id)}
                className={`scenario-btn px-3 py-1 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
                  isActive
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] font-semibold shadow-xs'
                    : 'bg-[var(--bg-surface-3)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)]'
                }`}
              >
                {isActive && <span className="w-1.5 h-1.5 rounded-full bg-[var(--on-primary)] animate-pulse" />}
                {sc.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default VehicleScenarioBar;
