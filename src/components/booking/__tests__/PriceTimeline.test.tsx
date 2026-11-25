import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PriceTimeline } from '../PriceTimeline';
import { buildPriceTimeline } from '../priceTimelineModel';
import type { FeeBlock, PeakLine } from '@/services/api/pricing.types';

// Lot A, Monday 23/11 10:00–22:00 (UTC+7): 90 minutes 30.000, then 11 hours of 10.000, peak 17:00–20:00 +20% = +7.000.
const at = (h: number, m = 0) => new Date(Date.UTC(2026, 10, 23, h - 7, m)).toISOString();
const blocks: FeeBlock[] = [
  { kind: 'FirstBlock', start: at(10), end: at(11, 30), minutes: 90, price: 30_000 },
  ...Array.from({ length: 10 }, (_, i): FeeBlock => ({
    kind: 'Hourly', start: at(11 + i, 30), end: at(12 + i, 30), minutes: 60, price: 10_000,
  })),
  { kind: 'Hourly', start: at(21, 30), end: at(22), minutes: 30, price: 10_000 },
];
const peak: PeakLine = {
  kind: 'Peak', label: '', start: at(17), end: at(20), scheduleStart: '17:00', scheduleEnd: '20:00',
  minutes: 180, multiplier: 1.2, amount: 7_000,
};
const input = { blocks, peakLines: [peak], baseAmount: 140_000, peakSurcharge: 7_000, overnightAmount: 0 };

describe('buildPriceTimeline', () => {
  it('splits the stay into normal and peak segments that add up to the total', () => {
    const model = buildPriceTimeline(input)!;
    expect(model.segments.map((s) => [s.label, s.amount, s.isPeak])).toEqual([
      ['90 phút đầu', 30_000, false],
      ['5 giờ × 10.000', 50_000, false],
      ['4 giờ × 10.000', 40_000, true],
      ['2 giờ × 10.000', 20_000, false],
    ]);
    expect(model.segments[2].peakLines).toEqual([peak]);
    const sum = model.segments.reduce((t, s) => t + s.amount + s.peakLines.reduce((a, l) => a + l.amount, 0), 0);
    expect(sum).toBe(147_000);
    expect(model.multiDay).toBe(false);
  });

  it('gives no timeline when the blocks do not add up to the server base fee', () => {
    expect(buildPriceTimeline({ ...input, baseAmount: 150_000 })).toBeNull();
    expect(buildPriceTimeline({ ...input, blocks: [] })).toBeNull();
    expect(buildPriceTimeline({ ...input, peakSurcharge: 8_000 })).toBeNull();
  });
});

describe('PriceTimeline', () => {
  it('stays collapsed until opened, then lists each segment with its price and the peak line', () => {
    render(<PriceTimeline model={buildPriceTimeline({ ...input, overnightAmount: 50_000 })!} />);
    const toggle = screen.getByRole('button', { name: /xem theo khung giờ/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('booking-price-timeline-segment')).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const rows = screen.getAllByTestId('booking-price-timeline-segment');
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent('10:00–11:30');
    expect(rows[2]).toHaveTextContent('16:30–20:30');
    expect(rows[2]).toHaveTextContent('Cao điểm 17:00–20:00 (+20%, 180 phút)');
    expect(rows[2]).toHaveTextContent('+7.000 VND');
    expect(rows[3]).toHaveTextContent('20:30–22:00');
    expect(screen.getByText('Phụ phí gửi qua đêm')).toBeInTheDocument();
    const bar = screen.getAllByTestId('booking-price-timeline-bar-segment');
    expect(bar).toHaveLength(4);
    // The peak segment shows its base fee plus the surcharge on the bar.
    expect(bar[2]).toHaveTextContent('47.000');
    expect(bar[1]).toHaveTextContent('50.000');
    expect(screen.getByTestId('booking-price-timeline-note')).toHaveTextContent('block 1 giờ kể từ giờ vào');
  });
});
