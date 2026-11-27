import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DonutChart, Meter, PairedLineChart, PieChart } from '../DashboardCharts';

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
});
