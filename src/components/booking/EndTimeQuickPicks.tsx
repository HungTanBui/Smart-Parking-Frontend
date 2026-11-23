import React, { useState } from 'react';
import { END_TIME_QUICK_PICKS, addMinutesLocal } from '@/utils/bookingDuration';

export interface EndTimeQuickPicksProps {
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  onPick: (date: string, time: string) => void;
  disabled?: boolean;
}

/** One-tap end times so customers who struggle with the date/time steppers can still book. */
export const EndTimeQuickPicks: React.FC<EndTimeQuickPicksProps> = ({
  startDate,
  startTime,
  endDate,
  endTime,
  onPick,
  disabled = false,
}) => {
  const [announcement, setAnnouncement] = useState('');
  const currentMinutes = Math.round(
    (new Date(`${endDate}T${endTime}:00`).getTime() - new Date(`${startDate}T${startTime}:00`).getTime()) / 60_000,
  );

  return (
    <div role="group" aria-labelledby="end-quick-picks-label" className="flex flex-col gap-2 px-1">
      <span id="end-quick-picks-label" className="text-xs font-semibold text-[var(--text-muted)]">
        Chọn nhanh thời gian gửi xe (tính từ giờ bắt đầu):
      </span>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {END_TIME_QUICK_PICKS.map(({ minutes, label }) => {
          const active = currentMinutes === minutes;
          return (
            <button
              key={minutes}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => {
                const end = addMinutesLocal(startDate, startTime, minutes);
                onPick(end.date, end.time);
                const [y, m, d] = end.date.split('-');
                setAnnouncement(`Đã chọn giờ kết thúc ${end.time} ngày ${d}/${m}/${y}`);
              }}
              className={`min-h-11 rounded-xl border px-2 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] disabled:opacity-50 ${
                active
                  ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--on-primary)]'
                  : 'bg-[var(--bg-surface)] border-[var(--border-main)] text-[var(--text-main)] hover:border-[var(--primary)] hover:text-[var(--primary)]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
};
