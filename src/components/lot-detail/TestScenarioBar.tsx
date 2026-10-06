import React from 'react';

export type ScenarioType = 'default' | 'b1_full' | 'all_full' | 'transient' | 'debt_warning';

interface TestScenarioBarProps {
  currentScenario: ScenarioType;
  onScenarioChange: (scenario: ScenarioType) => void;
}

const SCENARIOS: { id: ScenarioType; label: string }[] = [
  { id: 'default', label: '1. Mặc định (Sơ đồ chọn ô)' },
  { id: 'b1_full', label: '2. Tầng B1 Đầy' },
  { id: 'all_full', label: '3. Toàn bãi đầy' },
  { id: 'transient', label: '4. Khách vãng lai' },
  { id: 'debt_warning', label: '5. Cảnh báo nợ' },
];

export const TestScenarioBar: React.FC<TestScenarioBarProps> = ({
  currentScenario,
  onScenarioChange,
}) => {
  return (
    <div className="h-10 px-4 md:px-6 flex items-center justify-between border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs select-none shrink-0 overflow-x-auto gap-4">
      {/* Live sync badge */}
      <div className="flex items-center gap-3 shrink-0">
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)]">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] animate-pulse" />
          TRỰC TIẾP &lt; 2s (LPR AI SYNC)
        </span>
        <span className="text-[var(--text-muted)] font-medium hidden sm:inline">
          Kịch bản thử nghiệm:
        </span>
      </div>

      {/* Scenario buttons */}
      <div className="flex items-center gap-1.5 shrink-0">
        {SCENARIOS.map((sc) => {
          const isActive = currentScenario === sc.id;
          return (
            <button
              key={sc.id}
              onClick={() => onScenarioChange(sc.id)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-all ${
                isActive
                  ? 'bg-[var(--primary)] text-black dark:text-[#0b140e] font-semibold shadow-xs'
                  : 'bg-[var(--bg-surface-3)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)]'
              }`}
            >
              {sc.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default TestScenarioBar;
