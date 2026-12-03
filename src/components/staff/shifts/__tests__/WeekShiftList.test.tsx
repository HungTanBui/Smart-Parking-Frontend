import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import WeekShiftList from '../WeekShiftList';
import { ShiftService } from '@/services/api/shift.service';
import { ApiError } from '@/services/api/apiClient';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';
import { assignment } from './fixtures';

// Wednesday 04/11/2026 in Vietnam; the week runs 02/11 – 08/11.
const THIS_WEEK = '2026-11-04T03:00:00Z';

const shift = (overrides: Partial<React.ComponentProps<typeof WeekShiftList>['shifts'][number]> = {}) =>
  assignment({
    phase: 'Upcoming',
    attendance: null,
    lotName: 'Bãi xe Trung tâm',
    ...overrides,
  });

beforeEach(() => {
  vi.restoreAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(THIS_WEEK));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('WeekShiftList – current week', () => {
  it('shows a loading message while the page loads the shifts', () => {
    render(<WeekShiftList shifts={[]} loading />);
    expect(screen.getByRole('heading', { name: 'Ca làm tuần này' })).toBeInTheDocument();
    expect(screen.getByText('Đang tải lịch ca…')).toBeInTheDocument();
  });

  it('says the week is empty and offers navigation but no "this week" shortcut', () => {
    render(<WeekShiftList shifts={[]} />);
    expect(screen.getByText('Tuần này bạn chưa được phân ca nào.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByText('02/11 – 08/11')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tuần trước' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tuần sau' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tuần này' })).not.toBeInTheDocument();
  });

  it('lays out one row per shift and one cell per assigned day', () => {
    vi.spyOn(ShiftService, 'getMyShifts').mockResolvedValue([]);
    render(
      <WeekShiftList
        shifts={[
          shift({
            id: 'mon',
            workDate: '2026-11-02',
            phase: 'Finished',
            startsAt: '2026-11-02T01:00:00Z',
            endsAt: '2026-11-02T09:00:00Z',
          }),
          shift({
            id: 'wed',
            workDate: '2026-11-04',
            startsAt: '2026-11-04T01:00:00Z',
            endsAt: '2026-11-04T09:00:00Z',
          }),
          shift({ id: 'wed-2', workDate: '2026-11-03' }),
        ]}
      />,
    );

    const table = screen.getByRole('table', { name: 'Lịch ca của tôi theo ca và ngày' });
    // Days of the week, with today highlighted.
    expect(within(table).getByRole('columnheader', { name: /T2 02\/11/ })).toBeInTheDocument();
    const todayHeader = within(table).getByRole('columnheader', {
      name: (name) => name.includes('T4 04/11') && name.includes('Hôm nay'),
    });
    expect(todayHeader).toHaveAttribute('aria-current', 'date');
    expect(within(table).getByRole('columnheader', { name: /CN 08\/11/ })).not.toHaveAttribute('aria-current');

    // All three assignments are the same shift, so they share one row.
    expect(within(table).getAllByRole('rowheader')).toHaveLength(1);
    expect(within(table).getByText('Ca sáng')).toBeInTheDocument();
    expect(within(table).getByText('08:00–16:00')).toBeInTheDocument();

    // Three assigned days → three cells in that row.
    const cells = within(table).getAllByRole('button', { name: /Cổng vào/ });
    expect(cells).toHaveLength(3);
    expect(cells[0]).toHaveAttribute('title', 'Ca sáng 02/11 · Cổng vào · Đã xong');
    expect(within(cells[0]).getByText('Đã xong')).toBeInTheDocument();
    expect(within(cells[1]).getByText('Sắp tới')).toBeInTheDocument();

    // Header badges: count and lot.
    expect(screen.getByText('· 3 ca')).toBeInTheDocument();
    expect(screen.getByText('Bãi xe Trung tâm')).toBeInTheDocument();
  });

  it('shows the fixed break line in the row header', () => {
    render(
      <WeekShiftList
        shifts={[shift({ breakStartsAt: '2026-11-04T04:00:00Z', breakEndsAt: '2026-11-04T04:30:00Z' })]}
      />,
    );
    expect(screen.getByText('nghỉ 11:00–11:30')).toBeInTheDocument();
  });

  it('sorts shift rows by start time and colours them by period', () => {
    render(
      <WeekShiftList
        shifts={[
          shift({
            id: 'night',
            shiftId: 's-night',
            shiftName: 'Ca tối',
            startsAt: '2026-11-04T12:00:00Z',
            endsAt: '2026-11-04T20:00:00Z',
          }),
          shift({
            id: 'morning',
            shiftId: 's-morning',
            shiftName: 'Ca sáng',
            startsAt: '2026-11-04T01:00:00Z',
            endsAt: '2026-11-04T09:00:00Z',
          }),
          shift({
            id: 'afternoon',
            shiftId: 's-afternoon',
            shiftName: 'Ca chiều',
            startsAt: '2026-11-04T06:00:00Z',
            endsAt: '2026-11-04T14:00:00Z',
          }),
        ]}
      />,
    );
    const rows = screen.getAllByRole('rowheader').map((row) => row.textContent);
    expect(rows[0]).toContain('Ca sáng');
    expect(rows[1]).toContain('Ca chiều');
    expect(rows[2]).toContain('Ca tối');

    // Legend: shift periods and phase dots.
    expect(screen.getByLabelText('Chú thích')).toHaveTextContent('Ca sáng');
    expect(screen.getByLabelText('Chú thích')).toHaveTextContent('Ca chiều');
    expect(screen.getByLabelText('Chú thích')).toHaveTextContent('Ca tối');
    expect(screen.getByLabelText('Chú thích')).toHaveTextContent('Thiếu giờ ra');
  });

  it('opens the shift details when an assigned day is clicked', () => {
    render(<WeekShiftList shifts={[shift({ id: 'wed', workDate: '2026-11-04' })]} />);
    fireEvent.click(screen.getByRole('button', { name: /Cổng vào/ }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Ca sáng' })).toBeInTheDocument();
    expect(within(dialog).getByText(/T4 04\/11 • 08:00 - 16:00/)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows an unknown phase from the server verbatim', () => {
    // A phase added on the server before the frontend knows it must not break the calendar.
    const futurePhase = shift({
      id: 'future',
      workDate: '2026-11-04',
      phase: 'OnHold' as never,
    });
    render(<WeekShiftList shifts={[futurePhase]} />);

    const cell = screen.getByRole('button', { name: /Cổng vào/ });
    expect(cell).toHaveAttribute('title', 'Ca sáng 04/11 · Cổng vào · OnHold');
    expect(within(cell).getByText('OnHold')).toBeInTheDocument();
  });

  it('keeps a shift that spans several days on a single row', () => {
    render(
      <WeekShiftList
        shifts={[shift({ id: 'a', workDate: '2026-11-02' }), shift({ id: 'b', workDate: '2026-11-05' })]}
      />,
    );
    // Both assignments share shiftId, so the shift appears once with two day cells.
    expect(screen.getAllByRole('rowheader')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /Cổng vào/ })).toHaveLength(2);
  });
});

describe('WeekShiftList – other weeks', () => {
  it('loads another week with the Monday–Sunday range and shows only its shifts', async () => {
    const getMyShifts = vi
      .spyOn(ShiftService, 'getMyShifts')
      .mockResolvedValue([shift({ id: 'prev', workDate: '2026-10-28', phase: 'Absent' })]);

    render(<WeekShiftList shifts={[shift({ id: 'wed', workDate: '2026-11-04' })]} />);
    expect(screen.getByRole('heading', { name: 'Ca làm tuần này' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tuần trước' }));

    // While the request runs the table is replaced by the loading text.
    expect(screen.getByText('Đang tải lịch ca…')).toBeInTheDocument();
    await waitFor(() => expect(getMyShifts).toHaveBeenCalledWith('2026-10-26', '2026-11-01'));

    expect(await screen.findByRole('heading', { name: 'Ca làm theo tuần' })).toBeInTheDocument();
    expect(screen.getByText('26/10 – 01/11')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Lịch ca của tôi theo ca và ngày' });
    expect(within(table).getByRole('button', { name: /Cổng vào/ })).toHaveTextContent('Vắng');
    // This week's shift is no longer shown.
    expect(screen.queryByText('Hôm nay')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tuần này' })).toBeInTheDocument();
  });

  it('moves forward again and back to the current week without refetching it', async () => {
    const getMyShifts = vi.spyOn(ShiftService, 'getMyShifts').mockResolvedValueOnce([]).mockResolvedValueOnce([]);

    render(<WeekShiftList shifts={[shift({ id: 'wed', workDate: '2026-11-04' })]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tuần sau' }));
    await waitFor(() => expect(getMyShifts).toHaveBeenCalledWith('2026-11-09', '2026-11-15'));
    expect(await screen.findByText('Tuần này bạn chưa được phân ca nào.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tuần sau' }));
    await waitFor(() => expect(getMyShifts).toHaveBeenLastCalledWith('2026-11-16', '2026-11-22'));

    fireEvent.click(screen.getByRole('button', { name: 'Tuần này' }));
    // The current week comes from the props again: no extra request.
    expect(getMyShifts).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('heading', { name: 'Ca làm tuần này' })).toBeInTheDocument();
  });

  it('shows an error when another week cannot be loaded and retries on next navigation', async () => {
    const getMyShifts = vi
      .spyOn(ShiftService, 'getMyShifts')
      .mockRejectedValueOnce(new ApiError('Mất kết nối', 500))
      .mockResolvedValueOnce([]);

    render(<WeekShiftList shifts={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tuần trước' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được lịch ca của tuần này.');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    // Going forward one week is back to the current week: the props are used again.
    fireEvent.click(screen.getByRole('button', { name: 'Tuần sau' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ca làm tuần này' })).toBeInTheDocument();
    expect(getMyShifts).toHaveBeenCalledTimes(1);

    // A further week is fetched normally.
    fireEvent.click(screen.getByRole('button', { name: 'Tuần sau' }));
    await waitFor(() => expect(getMyShifts).toHaveBeenLastCalledWith('2026-11-09', '2026-11-15'));
    expect(await screen.findByText('Tuần này bạn chưa được phân ca nào.')).toBeInTheDocument();
  });

  it('ignores a week that finishes loading after the user has moved on', async () => {
    let resolveFirst: (value: ShiftAssignment[]) => void = () => undefined;
    vi.spyOn(ShiftService, 'getMyShifts')
      .mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)))
      .mockResolvedValueOnce([shift({ id: 'older', workDate: '2026-10-21', phase: 'Absent' })]);

    render(<WeekShiftList shifts={[]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tuần trước' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tuần trước' }));

    const table = await screen.findByRole('table', { name: 'Lịch ca của tôi theo ca và ngày' });
    expect(screen.getByText('19/10 – 25/10')).toBeInTheDocument();
    expect(within(table).getByRole('button', { name: /Cổng vào/ })).toHaveTextContent('Vắng');

    // The stale answer for 26/10 must not replace the week the user is looking at.
    resolveFirst([shift({ id: 'stale', workDate: '2026-10-28', phase: 'Finished' })]);
    await waitFor(() => expect(screen.getByText('19/10 – 25/10')).toBeInTheDocument());
    expect(within(table).getByRole('button', { name: /Cổng vào/ })).toHaveTextContent('Vắng');
  });
});
