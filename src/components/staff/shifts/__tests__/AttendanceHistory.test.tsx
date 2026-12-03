import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import AttendanceHistory from '../AttendanceHistory';
import { assignment, attendance } from './fixtures';

const renderHistory = (props: Partial<React.ComponentProps<typeof AttendanceHistory>> = {}) => {
  const onCorrection = vi.fn();
  const view = render(<AttendanceHistory items={[]} onCorrection={onCorrection} {...props} />);
  return { onCorrection, ...view };
};

describe('AttendanceHistory', () => {
  it('shows a loading message while the history loads', () => {
    renderHistory({ loading: true });
    expect(screen.getByRole('heading', { name: 'Lịch sử chấm công' })).toBeInTheDocument();
    expect(screen.getByText('Đang tải lịch sử…')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('shows the error instead of the list', () => {
    renderHistory({ error: 'Không tải được lịch sử chấm công.' });
    expect(screen.getByRole('alert')).toHaveTextContent('Không tải được lịch sử chấm công.');
    expect(screen.queryByText('Đang tải lịch sử…')).not.toBeInTheDocument();
  });

  it('says so when no shift ended in the last 30 days', () => {
    renderHistory();
    expect(screen.getByText('Chưa có ca nào kết thúc trong 30 ngày gần nhất.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('shows the actual times, worked minutes and approval status of a finished shift', () => {
    renderHistory({ items: [assignment({ attendance: attendance() })] });

    const row = screen.getByRole('listitem');
    expect(within(row).getByText('Ca sáng')).toBeInTheDocument();
    expect(within(row).getByText('T3 03/11')).toBeInTheDocument();
    expect(within(row).getByText('Đã xong')).toBeInTheDocument();
    expect(within(row).getByText('Tự duyệt')).toBeInTheDocument();
    expect(within(row).getByText('08:12')).toBeInTheDocument();
    expect(within(row).getByText('16:00')).toBeInTheDocument();
    expect(within(row).getByText('7 giờ 18 phút')).toBeInTheDocument();
    expect(within(row).getByText('Khớp')).toBeInTheDocument();
  });

  it('shows the night minutes when there are any', () => {
    renderHistory({ items: [assignment({ attendance: attendance({ nightMinutes: 120 }), phase: 'Finished' })] });
    expect(screen.getByText('Đêm 2 giờ')).toBeInTheDocument();
  });

  it('does not show night minutes for a day shift', () => {
    renderHistory({ items: [assignment({ attendance: attendance({ nightMinutes: 0 }) })] });
    expect(screen.queryByText(/^Đêm /)).not.toBeInTheDocument();
  });

  it('warns about a late clock-in and an early clock-out', () => {
    renderHistory({
      items: [assignment({ isLate: true, lateMinutes: 12, isEarlyLeave: true, earlyLeaveMinutes: 8 })],
    });
    expect(screen.getByText('Vào muộn 12 phút')).toBeInTheDocument();
    expect(screen.getByText('Ra sớm 8 phút')).toBeInTheDocument();
  });

  it('warns when a clock time was outside the lot', () => {
    renderHistory({
      items: [assignment({ attendance: attendance({ clockOutOutsideGeofence: true }) })],
    });
    expect(screen.getByText('Ngoài phạm vi bãi')).toBeInTheDocument();
  });

  it('shows a shift that was never clocked in', () => {
    renderHistory({ items: [assignment({ attendance: null, phase: 'Absent' })] });
    const row = screen.getByRole('listitem');
    expect(within(row).getByText('Chưa chấm công')).toBeInTheDocument();
    // Both the clock-in and the clock-out time are placeholders.
    expect(within(row).getAllByText('--:--')).toHaveLength(2);
    expect(within(row).getByText('Vắng')).toBeInTheDocument();
  });

  it.each(['Finished', 'MissingClockOut', 'Absent'] as const)('offers a correction for a %s shift', (phase) => {
    const { onCorrection } = renderHistory({
      items: [assignment({ id: `asg-${phase}`, phase })],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Giải trình' }));
    expect(onCorrection).toHaveBeenCalledWith(expect.objectContaining({ id: `asg-${phase}` }));
  });

  it('does not offer a correction for an upcoming shift', () => {
    renderHistory({ items: [assignment({ phase: 'Upcoming' })] });
    expect(screen.queryByRole('button', { name: 'Giải trình' })).not.toBeInTheDocument();
  });

  it('paginates the list and moves between pages', () => {
    const items = Array.from({ length: 25 }, (_, i) =>
      assignment({
        id: `asg-${i}`,
        shiftName: `Ca ${i + 1}`,
        workDate: '2026-11-03',
        attendance: attendance(),
      }),
    );
    renderHistory({ items });

    // The number of rows per page depends on the viewport; read it back from the DOM.
    const perPage = screen.getAllByRole('listitem').length;
    expect(perPage).toBeGreaterThan(0);
    expect(perPage).toBeLessThan(25);
    const totalPages = Math.ceil(25 / perPage);

    const nav = screen.getByRole('navigation', { name: 'Trang lịch sử' });
    const pageLabel = () =>
      within(nav)
        .getAllByText(/^\d+ \/ \d+$/)
        .map((el) => el.textContent)
        .join('');
    expect(within(nav).getByText('25 ca')).toBeInTheDocument();
    expect(pageLabel()).toBe(`1 / ${totalPages}`);
    expect(within(nav).getByRole('button', { name: 'Trang trước' })).toBeDisabled();

    fireEvent.click(within(nav).getByRole('button', { name: 'Trang sau' }));
    expect(pageLabel()).toBe(`2 / ${totalPages}`);
    expect(within(nav).getByRole('button', { name: 'Trang trước' })).toBeEnabled();
    expect(screen.getByText(`Ca ${perPage + 1}`)).toBeInTheDocument();

    fireEvent.click(within(nav).getByRole('button', { name: 'Trang trước' }));
    expect(pageLabel()).toBe(`1 / ${totalPages}`);
  });

  it('has no pager when everything fits on one page', () => {
    renderHistory({ items: [assignment({ attendance: attendance() })] });
    expect(screen.queryByRole('navigation', { name: 'Trang lịch sử' })).not.toBeInTheDocument();
  });
});
