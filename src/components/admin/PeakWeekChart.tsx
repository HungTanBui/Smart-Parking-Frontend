import React from 'react';
import type { PeakWindow } from '@/domain/entities/pricing-policy.entity';
import { ALL_DAYS, DAY_LONG, DAY_SHORT, weekSegments } from './peakSchedule';

interface PeakWeekChartProps {
  windows: PeakWindow[];
  /** Multiplier of windows without their own one. */
  sharedMultiplier: number;
  /** Prefix of data-testid, so several charts on one page stay distinct. */
  testIdPrefix?: string;
}

const HOUR_TICKS = [0, 6, 12, 18, 24];

const pad = (n: number) => String(n).padStart(2, '0');
const minutesText = (m: number) => (m >= 1440 ? '24:00' : `${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
const multiplierText = (value: number) => `×${value.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}`;

/** Higher multiplier = stronger colour, so a glance shows the expensive hours. */
const segmentOpacity = (multiplier: number) => Math.min(1, 0.35 + (multiplier - 1) * 1.3);

/**
 * Monday-to-Sunday × 24 h preview of the peak schedule. Windows crossing midnight continue on the next row.
 * Screen readers get the same content as a list.
 */
export const PeakWeekChart: React.FC<PeakWeekChartProps> = ({ windows, sharedMultiplier, testIdPrefix = 'peak-week' }) => {
  const segments = weekSegments(windows, sharedMultiplier);

  return (
    <figure className="m-0" data-testid={testIdPrefix}>
      <figcaption className="text-[11px] font-semibold text-[var(--text-muted)] mb-1.5">Lịch giờ cao điểm trong tuần (giờ VN)</figcaption>
      <div aria-hidden="true" className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="w-7 shrink-0" />
          <div className="relative flex-1 h-3 text-[9px] text-[var(--text-muted)]">
            {HOUR_TICKS.map((h) => (
              <span
                key={h}
                className="absolute"
                // Edge labels stay inside the bar; the others are centred on their tick
                style={{ left: `${(h / 24) * 100}%`, transform: h === 0 ? 'none' : h === 24 ? 'translateX(-100%)' : 'translateX(-50%)' }}
              >
                {h}h
              </span>
            ))}
          </div>
        </div>
        {ALL_DAYS.map((day) => (
          <div key={day} className="flex items-center gap-2">
            <span className="w-7 shrink-0 text-[10px] font-bold text-[var(--text-muted)]">{DAY_SHORT[day]}</span>
            <div className="relative flex-1 h-4 rounded-md bg-[var(--bg-surface)] border border-[var(--border-main)] overflow-hidden">
              {HOUR_TICKS.slice(1, -1).map((h) => (
                <span key={h} className="absolute top-0 bottom-0 w-px bg-[var(--border-main)]" style={{ left: `${(h / 24) * 100}%` }} />
              ))}
              {segments
                .filter((s) => s.day === day)
                .map((s, i) => (
                  <span
                    key={`${s.windowIndex}-${i}`}
                    data-testid={`${testIdPrefix}-day${day}-segment`}
                    title={`${DAY_LONG[day]} ${minutesText(s.from)} – ${minutesText(s.to)} ${multiplierText(s.multiplier)}`}
                    className="absolute top-0 bottom-0 bg-[var(--status-res)]"
                    style={{ left: `${(s.from / 1440) * 100}%`, width: `${((s.to - s.from) / 1440) * 100}%`, opacity: segmentOpacity(s.multiplier) }}
                  />
                ))}
            </div>
          </div>
        ))}
      </div>
      <ul className="sr-only">
        {ALL_DAYS.map((day) => {
          const own = segments.filter((s) => s.day === day);
          return (
            <li key={day}>
              {DAY_LONG[day]}:{' '}
              {own.length === 0
                ? 'không có giờ cao điểm'
                : own.map((s) => `${minutesText(s.from)} – ${minutesText(s.to)} ${multiplierText(s.multiplier)}`).join(', ')}
            </li>
          );
        })}
      </ul>
    </figure>
  );
};

export default PeakWeekChart;
