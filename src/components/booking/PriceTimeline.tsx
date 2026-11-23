import { useId, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { surchargePercent } from '@/services/api/pricing.types';
import { formatTimelineTime, type PriceTimelineModel } from './priceTimelineModel';

const vnd = (amount: number) => `${amount.toLocaleString('vi-VN')} VND`;

interface PriceTimelineProps {
  model: PriceTimelineModel;
}

/**
 * Collapsible "by time" view of a quote: a bar of the segments with their amounts, a strip marking the exact peak minutes, and one row per segment
 * with its price. It sits under the existing price lines and does not replace them.
 * @param props The timeline model built from the server quote.
 * @returns The collapsible timeline.
 */
export function PriceTimeline({ model }: PriceTimelineProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const span = Math.max(1, model.end - model.start);
  const pct = (ms: number) => `${((ms - model.start) / span) * 100}%`;
  const time = (ms: number) => formatTimelineTime(ms, model.multiDay);

  return (
    <div data-testid="booking-price-timeline" className="border-t border-[var(--border-subtle)] pt-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] rounded"
      >
        {open ? <ChevronUp aria-hidden="true" className="size-3.5" /> : <ChevronDown aria-hidden="true" className="size-3.5" />}
        Xem theo khung giờ
      </button>

      {open && (
        <div id={panelId} className="mt-2 space-y-2">
          <div aria-hidden="true">
            <div data-testid="booking-price-timeline-bar" className="flex h-6 w-full overflow-hidden rounded-md">
              {model.segments.map((seg) => {
                const width = ((seg.end - seg.start) / span) * 100;
                const total = seg.amount + seg.peakLines.reduce((sum, line) => sum + line.amount, 0);
                return (
                  <div
                    key={seg.key}
                    data-testid="booking-price-timeline-bar-segment"
                    title={`${time(seg.start)}–${time(seg.end)}: ${vnd(total)}`}
                    className={`flex min-w-0 items-center justify-center border-r border-[var(--bg-surface)] last:border-r-0 text-[10px] font-semibold tabular-nums ${
                      seg.isPeak
                        ? 'bg-[var(--warning-card-bg)] text-[var(--warning-card-title)]'
                        : 'bg-[var(--primary-soft)] text-[var(--text-main)]'
                    }`}
                    style={{ width: `${width}%` }}
                  >
                    {/* Too narrow a segment keeps only its tooltip; the rows below always list the amount. */}
                    {width >= 12 && <span className="truncate px-1">{total.toLocaleString('vi-VN')}</span>}
                  </div>
                );
              })}
            </div>
            <div className="relative mt-0.5 h-1 w-full overflow-hidden rounded-full bg-[var(--primary-soft)]">
              {model.peakRanges.map((r) => (
                <span
                  key={`${r.start}-${r.end}`}
                  className="absolute inset-y-0 bg-[var(--warning-card-title)]"
                  style={{ left: pct(r.start), width: `calc(${pct(r.end)} - ${pct(r.start)})` }}
                />
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-[var(--text-muted)] tabular-nums">
              <span>{time(model.start)}</span>
              {model.peakRanges.length > 0 && (
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block size-2 rounded-full bg-[var(--warning-card-title)]" />
                  Giờ cao điểm
                </span>
              )}
              <span>{time(model.end)}</span>
            </div>
          </div>
          {model.peakRanges.length > 0 && (
            // Segments follow the billing blocks, so a segment edge can differ from the peak window edge.
            <p data-testid="booking-price-timeline-note" className="text-[10px] text-[var(--text-muted)]">
              Tính theo block 1 giờ kể từ giờ vào; block có phần trong giờ cao điểm được gộp vào đoạn cao điểm, phụ thu chỉ tính phần phút trong khung.
            </p>
          )}

          <ol className="space-y-1 text-[11px] text-[var(--text-muted)]">
            {model.segments.map((seg) => (
              <li key={seg.key} data-testid="booking-price-timeline-segment">
                <div className="flex justify-between gap-3">
                  <span className="min-w-0">
                    <span className="tabular-nums text-[var(--text-main)]">{time(seg.start)}–{time(seg.end)}</span>
                    {' · '}
                    {seg.label}
                  </span>
                  <span className="font-semibold text-[var(--text-main)] whitespace-nowrap tabular-nums">{vnd(seg.amount)}</span>
                </div>
                {seg.peakLines.map((line) => (
                  <div key={`${line.start}-${line.end}`} className="flex justify-between gap-3 pl-3 text-[var(--warning-card-title)]">
                    <span>
                      ↳ Cao điểm {line.scheduleStart && line.scheduleEnd ? `${line.scheduleStart}–${line.scheduleEnd} ` : ''}
                      (+{surchargePercent(line.multiplier)}%, {line.minutes} phút)
                    </span>
                    <span className="font-semibold whitespace-nowrap tabular-nums">+{vnd(line.amount)}</span>
                  </div>
                ))}
              </li>
            ))}
            {model.occupancyLines.map((line) => (
              <li key={`occ-${line.start}`} className="flex justify-between gap-3">
                <span>Phụ thu bãi gần đầy (+{surchargePercent(line.multiplier)}%)</span>
                <span className="font-semibold text-[var(--text-main)] whitespace-nowrap tabular-nums">+{vnd(line.amount)}</span>
              </li>
            ))}
            {model.overnightAmount > 0 && (
              <li className="flex justify-between gap-3">
                <span>Phụ phí gửi qua đêm</span>
                <span className="font-semibold text-[var(--text-main)] whitespace-nowrap tabular-nums">+{vnd(model.overnightAmount)}</span>
              </li>
            )}
          </ol>
        </div>
      )}
    </div>
  );
}
