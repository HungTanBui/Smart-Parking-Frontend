import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DonutChart, HorizontalBarChart, Legend, Meter, PairedBarChart, PairedLineChart, PieChart, RevenueTrendChart, StackedBar } from '../DashboardCharts';

describe('DashboardCharts', () => {
  it('renders steady dots when PairedLineChart receives a single day point', () => {
    const { container } = render(
      <PairedLineChart
        data={[{ label: '21/11', title: '21/11/2026', a: 5, b: 3 }]}
        colors={['#10b981', '#0284c7']}
        names={['Vào', 'Ra']}
        ariaLabel="Biểu đồ 1 ngày"
        surface="#ffffff"
      />
    );

    const dots = container.querySelectorAll('circle[r="3.5"]');
    expect(dots).toHaveLength(2);
  });

  it('ignores mouseMove safely when PairedLineChart is empty', () => {
    render(
      <PairedLineChart
        data={[]}
        colors={['#10b981', '#0284c7']}
        names={['Vào', 'Ra']}
        ariaLabel="Biểu đồ rỗng"
        surface="#ffffff"
      />
    );

    const svg = screen.getByRole('img', { name: 'Biểu đồ rỗng' });
    fireEvent.mouseMove(svg, { clientX: 120, clientY: 50 });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('clamps Meter bar width to 100% when value exceeds total', () => {
    render(<Meter value={150} total={100} color="#10b981" label="Vượt ngưỡng" />);
    const meter = screen.getByRole('meter', { name: 'Vượt ngưỡng' });
    const inner = meter.firstElementChild as HTMLElement;
    expect(inner.style.width).toBe('100%');
  });

  it('renders compact DonutChart layout cleanly', () => {
    const { container } = render(
      <DonutChart
        compact
        segments={[
          { key: 'occupied', label: 'Đang đỗ', value: 4, color: '#2563eb' },
          { key: 'available', label: 'Trống', value: 6, color: '#059669' },
        ]}
        centerValue="40%"
        centerLabel="lấp đầy"
        surface="#ffffff"
      />
    );

    expect(container.querySelector('.w-36.h-36')).toBeInTheDocument();
    expect(container.querySelector('.text-2xl')).toHaveTextContent('40%');
  });

  it('keeps sufficient right margin in PairedLineChart so the last date label is not clipped', () => {
    const data = ['15/11', '16/11', '17/11', '18/11', '19/11', '20/11', '21/11'].map((label, idx) => ({
      label,
      a: idx,
      b: idx + 1,
    }));

    const { container } = render(
      <PairedLineChart
        data={data}
        colors={['#10b981', '#0284c7']}
        names={['Vào', 'Ra']}
        ariaLabel="Lượt vào và ra 7 ngày"
        surface="#ffffff"
      />
    );

    const svg = screen.getByRole('img', { name: 'Lượt vào và ra 7 ngày' });
    const viewBoxWidth = Number(svg.getAttribute('viewBox')!.split(' ')[2]);
    const texts = Array.from(container.querySelectorAll('text'));
    const lastLabel = texts.find((el) => el.textContent === '21/11');
    expect(lastLabel).toBeDefined();
    const lastX = Number(lastLabel!.getAttribute('x'));
    expect(viewBoxWidth - lastX).toBeGreaterThanOrEqual(24);
  });

  it('skips crowded penultimate X-axis label for 29-day series while keeping the final label', () => {
    const data = Array.from({ length: 29 }, (_, idx) => ({
      label: `${String(idx + 1).padStart(2, '0')}/11`,
      a: idx,
      b: 0,
    }));

    const { container } = render(
      <PairedLineChart
        data={data}
        colors={['#10b981', '#0284c7']}
        names={['Vào', 'Ra']}
        ariaLabel="Lượt vào và ra 29 ngày"
        surface="#ffffff"
      />
    );

    const xLabels = Array.from(container.querySelectorAll('text'))
      .filter((t) => t.getAttribute('text-anchor') === 'middle')
      .map((t) => t.textContent);
    expect(xLabels).toContain('01/11');
    expect(xLabels).toContain('29/11');
    expect(xLabels).not.toContain('28/11');
  });

  it('renders solid PieChart wedges with percentage labels and legend', () => {
    render(
      <PieChart
        ariaLabel="Biểu đồ phương thức thanh toán"
        surface="#ffffff"
        segments={[
          { key: 'wallet', label: 'Ví SPACEIN', value: 42, color: '#10b981' },
          { key: 'payos', label: 'VietQR', value: 58, color: '#0284c7' },
        ]}
      />
    );

    expect(screen.getByRole('img', { name: 'Biểu đồ phương thức thanh toán' })).toBeInTheDocument();
    expect(screen.getByText('42%')).toBeInTheDocument();
    expect(screen.getByText('58%')).toBeInTheDocument();
    expect(screen.getByText('Ví SPACEIN')).toBeInTheDocument();
    expect(screen.getByText('VietQR')).toBeInTheDocument();
  });

  it('renders Legend with line and square swatches, optional values, StackedBar, and zero-total Meter', () => {
    const { container } = render(
      <div>
        <Legend
          line
          items={[
            { label: 'Lượt vào', color: '#10b981', value: '12' },
            { label: 'Lượt ra', color: '#0284c7' },
          ]}
        />
        <StackedBar
          label="Theo tầng"
          segments={[
            { key: 'occ', label: 'Đang đỗ', value: 3, color: '#ef4444' },
            { key: 'empty', label: 'Trống', value: 0, color: '#10b981' },
          ]}
        />
        <StackedBar label="Rỗng" segments={[{ key: 'occ', label: 'Đang đỗ', value: 0, color: '#ef4444' }]} />
        <Meter value={0} total={0} color="#10b981" label="Meter rỗng" />
      </div>
    );

    expect(screen.getByText('12')).toBeInTheDocument();
    expect(container.querySelector('.w-3.h-0\\.5')).toBeInTheDocument();
    const zeroMeter = screen.getByRole('meter', { name: 'Meter rỗng' });
    expect((zeroMeter.firstElementChild as HTMLElement).style.width).toBe('0%');
  });

  it('handles DonutChart non-compact mode, hover on circle & legend item, single segment, and zero total', () => {
    const { container, rerender } = render(
      <DonutChart
        segments={[
          { key: 'occupied', label: 'Đang đỗ', value: 1200, color: '#2563eb' },
          { key: 'available', label: 'Trống', value: 800, color: '#059669' },
        ]}
        centerValue="60%"
        centerLabel="lấp đầy"
        surface="#ffffff"
      />
    );

    const circles = container.querySelectorAll('svg circle');
    // circles[0] is background track, circles[1] is 'occupied', circles[2] is 'available'
    fireEvent.mouseEnter(circles[1]);
    expect(screen.getAllByText('1.200').length).toBeGreaterThanOrEqual(2);
    fireEvent.mouseLeave(circles[1]);
    expect(container.querySelector('.text-3xl')).toHaveTextContent('60%');

    const listItems = container.querySelectorAll('li');
    fireEvent.mouseEnter(listItems[1]);
    expect(screen.getAllByText('800').length).toBeGreaterThanOrEqual(2);
    fireEvent.mouseLeave(listItems[1]);

    // Single visible segment (gap = 0) and zero-total fallback
    rerender(
      <DonutChart
        segments={[
          { key: 'only', label: 'Duy nhất', value: 5, color: '#2563eb' },
          { key: 'zero', label: 'Không', value: 0, color: '#059669' },
        ]}
        centerValue="100%"
        centerLabel="đầy"
        surface="#ffffff"
      />
    );
    expect(container.querySelector('.text-3xl')).toHaveTextContent('100%');

    rerender(
      <DonutChart
        segments={[{ key: 'zero', label: 'Không', value: 0, color: '#059669' }]}
        centerValue="0%"
        centerLabel="trống"
        surface="#ffffff"
      />
    );
    expect(container.querySelector('.text-3xl')).toHaveTextContent('0%');
  });

  it('renders PairedBarChart with large values, zero bars, hover tooltips with and without title', () => {
    const data = Array.from({ length: 14 }, (_, idx) => ({
      label: `${idx}h`,
      title: idx === 0 ? '00:00–01:00' : undefined,
      a: idx === 0 ? 182 : 0,
      b: idx === 1 ? 45 : 0,
    }));

    const { container } = render(
      <PairedBarChart
        data={data}
        colors={['#10b981', '#0284c7']}
        names={['Vào', 'Ra']}
        ariaLabel="Biểu đồ cột đôi"
      />
    );

    const groups = container.querySelectorAll('svg > g');
    // First 5 <g> are YAxis ticks (0..4); bar groups start at index 5
    const barGroup0 = groups[5];
    const barGroup1 = groups[6];

    fireEvent.mouseEnter(barGroup0);
    expect(screen.getByRole('tooltip')).toHaveTextContent('00:00–01:00');
    fireEvent.mouseLeave(barGroup0);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    fireEvent.mouseEnter(barGroup1);
    expect(screen.getByRole('tooltip')).toHaveTextContent('1h');
    fireEvent.mouseLeave(barGroup1);
  });

  it('handles PairedLineChart hover tooltip, zero-width bounding box, and single-point hover', () => {
    const data = [
      { label: '01/11', title: 'Ngày 01/11', a: 10, b: 4 },
      { label: '02/11', a: 20, b: 8 },
    ];
    const { rerender } = render(
      <PairedLineChart
        data={data}
        colors={['#10b981', '#0284c7']}
        names={['Vào', 'Ra']}
        ariaLabel="Đường đôi hover"
        surface="#ffffff"
      />
    );

    const svg = screen.getByRole('img', { name: 'Đường đôi hover' });
    // width = 0 guard
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 0, bottom: 220, width: 0, height: 220, x: 0, y: 0, toJSON: () => ({}),
    });
    fireEvent.mouseMove(svg, { clientX: 50, clientY: 50 });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    // Valid bounding box: hover first point (with title) and second point (without title)
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 640, bottom: 220, width: 640, height: 220, x: 0, y: 0, toJSON: () => ({}),
    });
    fireEvent.mouseMove(svg, { clientX: 42, clientY: 50 });
    expect(screen.getByRole('tooltip')).toHaveTextContent('Ngày 01/11');

    fireEvent.mouseMove(svg, { clientX: 610, clientY: 50 });
    expect(screen.getByRole('tooltip')).toHaveTextContent('02/11');

    fireEvent.mouseLeave(svg);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    // Single-point data hover (step === 0 branch)
    rerender(
      <PairedLineChart
        data={[{ label: '05/11', a: 6, b: 2 }]}
        colors={['#10b981', '#0284c7']}
        names={['Vào', 'Ra']}
        ariaLabel="Đường đôi hover"
        surface="#ffffff"
      />
    );
    fireEvent.mouseMove(svg, { clientX: 320, clientY: 50 });
    expect(screen.getByRole('tooltip')).toHaveTextContent('05/11');
  });

  it('renders RevenueTrendChart for multi-day, single-day, and empty datasets with hover tooltip', () => {
    const { container, rerender } = render(
      <RevenueTrendChart
        data={[
          { label: '20/11', title: '20/11/2026', netRevenue: 150_000, refundedAmount: 10_000, transactionCount: 3 },
          { label: '21/11', netRevenue: 300_000, refundedAmount: 0, transactionCount: 4 },
        ]}
        color="#f59e0b"
        surface="#ffffff"
        ariaLabel="Doanh thu thuần theo ngày"
      />
    );

    const bars = container.querySelectorAll('g.cursor-pointer');
    expect(bars).toHaveLength(2);
    fireEvent.mouseEnter(bars[0]);
    expect(screen.getByRole('tooltip')).toHaveTextContent('20/11/2026');
    expect(screen.getByRole('tooltip')).toHaveTextContent('150.000đ');
    expect(screen.getByRole('tooltip')).toHaveTextContent('Hoàn 10.000đ');
    fireEvent.mouseLeave(bars[0]);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    fireEvent.mouseEnter(bars[1]);
    expect(screen.getByRole('tooltip')).toHaveTextContent('21/11');
    expect(screen.getByRole('tooltip')).not.toHaveTextContent('Hoàn');

    // Single day renders steady dot; empty dataset renders cleanly
    rerender(
      <RevenueTrendChart
        data={[{ label: '22/11', netRevenue: 0, refundedAmount: 0, transactionCount: 0 }]}
        color="#f59e0b"
        surface="#ffffff"
        ariaLabel="Doanh thu 1 ngày"
      />
    );
    expect(container.querySelectorAll('circle[r="4"]')).toHaveLength(1);

    rerender(<RevenueTrendChart data={[]} color="#f59e0b" surface="#ffffff" ariaLabel="Doanh thu rỗng" />);
    expect(screen.getByRole('img', { name: 'Doanh thu rỗng' })).toBeInTheDocument();
  });

  it('renders HorizontalBarChart items, badges, and empty fallback', () => {
    const { rerender } = render(
      <HorizontalBarChart
        ariaLabel="Cơ cấu dịch vụ"
        valueFormatter={(v) => `${v}đ`}
        items={[
          { key: 's1', label: 'Gửi theo giờ', value: 120_000, subLabel: '(2 GD)', color: '#10b981', badge: 'Cao tải' },
          { key: 's2', label: 'Vé tháng', value: 80_000, maxValue: 100_000, color: '#0284c7' },
        ]}
      />
    );

    expect(screen.getByText('Cao tải')).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: 'Gửi theo giờ: 120000đ' })).toBeInTheDocument();

    rerender(<HorizontalBarChart ariaLabel="Trống" items={[]} emptyText="Chưa có dữ liệu dịch vụ." />);
    expect(screen.getByText('Chưa có dữ liệu dịch vụ.')).toBeInTheDocument();
  });
});
