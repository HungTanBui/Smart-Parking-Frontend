import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import DashboardExportDialog from '../DashboardExportDialog';

describe('DashboardExportDialog', () => {
  it('renders 3 export scope options and defaults to All time', () => {
    const onExport = vi.fn();
    render(
      <DashboardExportDialog
        lotName="Bãi Xe Trung Tâm"
        availableYears={[2026, 2025]}
        availableMonths={['2026-09', '2025-09']}
        onClose={vi.fn()}
        onExport={onExport}
      />
    );

    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(3);
    expect(radios[0]).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('2 năm · 2 tháng có dữ liệu')).toBeInTheDocument();
    expect(screen.getByText(/Toàn thời gian \(2025 – 2026, 2 năm\)/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xuất Báo Cáo Doanh Thu' }));
    expect(onExport).toHaveBeenCalledWith({ scope: 'all' });
  });

  it('uses custom YearPickerButton showing only available years when This year is selected', () => {
    const onExport = vi.fn();
    render(
      <DashboardExportDialog
        lotName="Bãi A"
        availableYears={[2026, 2025]}
        availableMonths={['2026-09', '2025-09']}
        onClose={vi.fn()}
        onExport={onExport}
      />
    );

    fireEvent.click(screen.getByText(/Theo năm/));
    expect(document.querySelector('select')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Chọn năm xuất báo cáo' }));
    expect(screen.queryByRole('button', { name: 'Năm 2024' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Năm 2020' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Năm 2025' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xuất Báo Cáo Doanh Thu' }));

    expect(onExport).toHaveBeenCalledWith({ scope: 'year', year: 2025 });
  });

  it('allows choosing only available months when This month is selected', () => {
    const onExport = vi.fn();
    render(
      <DashboardExportDialog
        lotName="Bãi A"
        availableYears={[2026, 2025]}
        availableMonths={['2026-09', '2025-09']}
        onClose={vi.fn()}
        onExport={onExport}
      />
    );

    fireEvent.click(screen.getByText(/Theo tháng/));
    fireEvent.click(screen.getByRole('button', { name: 'Tháng xuất báo cáo' }));
    expect(screen.getByRole('button', { name: 'Tháng 8 năm 2026' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Năm trước' }));
    expect(screen.getByRole('button', { name: 'Tháng 8 năm 2025' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Tháng 9 năm 2025' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xuất Báo Cáo Doanh Thu' }));

    expect(onExport).toHaveBeenCalledWith({ scope: 'month', year: 2025, month: 9 });
  });

  it('disables export when no available year/month exists for the selected period', () => {
    render(
      <DashboardExportDialog
        lotName="Bãi Trống"
        availableYears={[]}
        availableMonths={[]}
        onClose={vi.fn()}
        onExport={vi.fn()}
      />
    );

    fireEvent.click(screen.getByText(/Theo năm/));
    expect(screen.getByText('Chưa có dữ liệu để xuất cho phạm vi này.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xuất Báo Cáo Doanh Thu' })).toBeDisabled();
  });

  it('locks actions while exporting and renders error notice when provided', () => {
    render(
      <DashboardExportDialog
        lotName="Bãi A"
        availableYears={[2026]}
        availableMonths={['2026-09']}
        exporting
        error="Không tạo được tệp Excel."
        onClose={vi.fn()}
        onExport={vi.fn()}
      />
    );

    expect(screen.getByText('Không tạo được tệp Excel.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đang tạo báo cáo...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Hủy' })).toBeDisabled();
  });
});
