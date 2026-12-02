import { afterEach, describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import OperationalHeatmap from '../OperationalHeatmap';
import { sampleDashboard, sampleHeatmap } from './fixtures';
import { useVizColors, type VizColors } from '../vizColors';
import { useThemeStore } from '@/stores/useThemeStore';

const ThemeColorsProbe = ({ dashboard }: { dashboard: ReturnType<typeof sampleDashboard> }) => {
  const vizColors = useVizColors();
  return <OperationalHeatmap dashboard={dashboard} colors={vizColors} />;
};

const colors: VizColors = {
  s1: '#059669',
  s2: '#0284c7',
  surface: '#ffffff',
  primary: '#059669',
  occupied: '#f43f5e',
  reserved: '#f59e0b',
  available: '#10b981',
  maintenance: '#94a3b8',
  unavailable: '#475569',
  revenue: '#f59e0b',
  heatScale: ['#f1f5f9', '#a7f3d0', '#38bdf8', '#f59e0b', '#f43f5e'],
};

describe('OperationalHeatmap', () => {
  afterEach(() => {
    act(() => {
      useThemeStore.getState().setTheme('light');
    });
  });

  it('supports dark theme palette via useVizColors and 7x24 matrix hover/focus/blur', () => {
    act(() => {
      useThemeStore.getState().setTheme('dark');
    });
    render(<ThemeColorsProbe dashboard={sampleDashboard({ heatmap: sampleHeatmap() })} />);

    expect(screen.getByRole('img', { name: 'Bản đồ nhiệt lượt xe vào theo Thứ và Giờ' })).toBeInTheDocument();
    expect(screen.getByText(/Thứ 2 08h \(8 lượt\)/)).toBeInTheDocument();

    const cell = screen.getByRole('button', { name: 'Thứ 2 08:00–09:00: 8 lượt vào' });
    fireEvent.mouseEnter(cell);
    expect(screen.getByText(/100% so với đỉnh/)).toBeInTheDocument();

    fireEvent.mouseLeave(cell);
    expect(screen.queryByText(/100% so với đỉnh/)).not.toBeInTheDocument();

    fireEvent.focus(cell);
    expect(screen.getByText(/100% so với đỉnh/)).toBeInTheDocument();
    fireEvent.blur(cell);
  });

  it('switches to Spatial Zone & Slot tab, switches floors, handles Unavailable status, and toggles Activity <-> Live mode', () => {
    const hm = sampleHeatmap();
    hm.slots.push(
      {
        slotId: 's5',
        floorId: 'f1',
        zoneId: 'z1',
        slotCode: '1-A04',
        status: 'Unavailable',
        slotType: 'Standard',
        isNearElevator: false,
        row: 0,
        col: 3,
        checkIns: 0,
      },
      {
        slotId: 's6',
        floorId: 'f1',
        zoneId: 'z1',
        slotCode: '1-A05',
        status: 'Custom',
        slotType: 'Standard',
        isNearElevator: false,
        row: 0,
        col: 4,
        checkIns: 2,
      }
    );
    render(<OperationalHeatmap dashboard={sampleDashboard({ heatmap: hm })} colors={colors} loading />);

    fireEvent.click(screen.getByRole('tab', { name: /Khu vực & Ô đỗ/ }));

    expect(screen.getByText(/Khu A \(A\)/)).toBeInTheDocument();
    const slotBtn = screen.getByRole('button', { name: /Ô 1-A01, Đang đỗ, 6 lượt vào/ });
    fireEvent.mouseEnter(slotBtn);
    expect(screen.getByText(/Sạc điện EV/)).toBeInTheDocument();
    expect(screen.getByText(/Gần thang máy/)).toBeInTheDocument();
    fireEvent.mouseLeave(slotBtn);
    fireEvent.focus(slotBtn);
    fireEvent.mouseLeave(slotBtn);

    const customSlotBtn = screen.getByRole('button', { name: /Ô 1-A05, Custom, 2 lượt vào/ });
    fireEvent.mouseEnter(customSlotBtn);
    expect(screen.getByText(/2 lượt vào/)).toBeInTheDocument();
    fireEvent.mouseLeave(customSlotBtn);

    fireEvent.click(screen.getByRole('button', { name: 'Tần suất trong kỳ' }));
    expect(screen.getByLabelText('Thang mật độ nhiệt')).toBeInTheDocument();
    expect(slotBtn).toHaveTextContent('6 lượt');

    fireEvent.click(screen.getByRole('button', { name: 'Tức thời (Live)' }));
    expect(slotBtn).toHaveTextContent('Đang đỗ');

    fireEvent.click(screen.getByRole('button', { name: 'Tầng 2 (4 ô)' }));
    expect(screen.getByText(/Khu B \(B\)/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ô 2-B01, Bảo trì, 3 lượt vào/ })).toBeInTheDocument();

    // Switch back to Khung giờ × Thứ tab
    fireEvent.click(screen.getByRole('tab', { name: /Khung giờ × Thứ/ }));
    expect(screen.getByRole('img', { name: 'Bản đồ nhiệt lượt xe vào theo Thứ và Giờ' })).toBeInTheDocument();
  });

  it('falls back gracefully when heatmap payload is null, period has zero check-ins, or lot has no floors', () => {
    const zeroHourly = Array.from({ length: 24 }, (_, hour) => ({ hour, checkIns: 0, checkOuts: 0 }));
    const { rerender } = render(<OperationalHeatmap dashboard={sampleDashboard({ heatmap: null, hourly: zeroHourly })} colors={colors} />);

    expect(screen.getByText(/Chưa có lượt xe vào nào được ghi nhận/)).toBeInTheDocument();
    const h08 = screen.getByRole('button', { name: 'Khung 08:00–09:00: 0 lượt vào' });
    fireEvent.focus(h08);
    expect(screen.getByText(/Cả kỳ/)).toBeInTheDocument();
    fireEvent.mouseLeave(h08);
    fireEvent.mouseEnter(h08);
    fireEvent.mouseLeave(h08);

    fireEvent.click(screen.getByRole('tab', { name: /Khu vực & Ô đỗ/ }));
    expect(screen.getByText(/Chưa có chi tiết ô đỗ từ máy chủ/)).toBeInTheDocument();

    rerender(<OperationalHeatmap dashboard={sampleDashboard({ floors: [], heatmap: null })} colors={colors} />);
    expect(screen.getByText(/Bãi đỗ chưa có tầng hoặc ô đỗ nào/)).toBeInTheDocument();
  });
});
