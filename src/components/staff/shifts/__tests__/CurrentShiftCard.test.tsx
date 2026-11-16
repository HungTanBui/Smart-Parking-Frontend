import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import CurrentShiftCard from '../CurrentShiftCard';
import { assignment, attendance } from './fixtures';

const working = () =>
  assignment({
    phase: 'Working',
    attendance: attendance({ clockOutAt: null, workedMinutes: 0 }),
  });

describe('CurrentShiftCard without a current shift', () => {
  it('says that no shift is open and hides the clock button', () => {
    render(<CurrentShiftCard shift={null} onClock={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Ca hiện tại' })).toBeInTheDocument();
    expect(screen.getByText('Hiện không có ca nào đang mở chấm công.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText('Ca kế tiếp:')).not.toBeInTheDocument();
  });

  it('shows the next shift with its date, hours and position', () => {
    render(
      <CurrentShiftCard
        shift={null}
        nextShift={assignment({ phase: 'Upcoming', shiftName: 'Ca chiều', position: 'Cổng ra' })}
        onClock={vi.fn()}
      />,
    );
    expect(screen.getByText('Ca kế tiếp:')).toBeInTheDocument();
    expect(screen.getByText('Ca chiều')).toBeInTheDocument();
    expect(screen.getByText(/T3 03\/11 · 08:00–16:00/)).toBeInTheDocument();
    expect(screen.getByText('Cổng ra')).toBeInTheDocument();
  });

  it('shows the notice about when the next shift opens', () => {
    render(<CurrentShiftCard shift={null} notice="Ca sáng mở chấm công từ 07:45." onClock={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Ca sáng mở chấm công từ 07:45.');
  });
});

describe('CurrentShiftCard with a current shift', () => {
  it('offers clock-in for an open shift and reports the action', () => {
    const onClock = vi.fn();
    render(
      <CurrentShiftCard
        shift={assignment({ phase: 'Open', shiftName: 'Ca sáng', position: 'Cổng vào' })}
        onClock={onClock}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Ca hiện tại' })).toBeInTheDocument();
    expect(screen.getByText('Ca sáng')).toBeInTheDocument();
    expect(screen.getByText('Cổng vào')).toBeInTheDocument();
    expect(screen.getByText('Đang mở chấm công')).toBeInTheDocument();
    expect(screen.getByText(/T3 03\/11 • 08:00 - 16:00/)).toBeInTheDocument();
    expect(screen.getByText('Bãi xe Trung tâm')).toBeInTheDocument();
    // No attendance yet: both times are placeholders.
    expect(screen.getAllByText('--:--')).toHaveLength(2);
    expect(screen.getByText('Giờ vào')).toBeInTheDocument();
    expect(screen.getByText('Giờ ra')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Vào ca' }));
    expect(onClock).toHaveBeenCalledWith('clockIn');
  });

  it('offers clock-out for a working shift and shows the worked time', () => {
    const onClock = vi.fn();
    render(<CurrentShiftCard shift={working()} onClock={onClock} />);

    expect(screen.getByText('Đang làm')).toBeInTheDocument();
    expect(screen.getByText('--:--')).toBeInTheDocument(); // clock-out still empty
    expect(screen.getByText('08:12')).toBeInTheDocument(); // clock-in in Vietnam time
    // Still working: the card shows the shift's break instead of the worked minutes.
    expect(screen.getByText('Ca 30 phút nghỉ')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Kết thúc ca' }));
    expect(onClock).toHaveBeenCalledWith('clockOut');
  });

  it('treats a missing clock-out as still working', () => {
    render(<CurrentShiftCard shift={assignment({ phase: 'MissingClockOut' })} onClock={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Kết thúc ca' })).toBeEnabled();
    expect(screen.getByText('Thiếu giờ ra')).toBeInTheDocument();
  });

  it('shows the finished hours when both clock times exist', () => {
    render(<CurrentShiftCard shift={assignment({ phase: 'Finished', attendance: attendance() })} onClock={vi.fn()} />);
    expect(screen.getByText('7 giờ 18 phút đã làm')).toBeInTheDocument();
    // A finished shift can no longer be clocked.
    expect(screen.getByRole('button', { name: 'Vào ca' })).toBeDisabled();
  });

  it('shows the fixed break window instead of the break length', () => {
    render(
      <CurrentShiftCard
        shift={assignment({
          phase: 'Upcoming',
          attendance: null,
          breakStartsAt: '2026-11-03T04:00:00Z',
          breakEndsAt: '2026-11-03T04:30:00Z',
        })}
        onClock={vi.fn()}
      />,
    );
    expect(screen.getByText('Nghỉ giữa ca: 11:00 - 11:30')).toBeInTheDocument();
    expect(screen.queryByText(/nghỉ$/)).not.toBeInTheDocument();
  });

  it('falls back to the break length when there is no fixed break window', () => {
    render(
      <CurrentShiftCard
        shift={assignment({ phase: 'Upcoming', attendance: null, breakMinutes: 30 })}
        onClock={vi.fn()}
      />,
    );
    expect(screen.getByText('Ca 30 phút nghỉ')).toBeInTheDocument();
  });

  it('disables the clock button while a request is running', () => {
    render(<CurrentShiftCard shift={assignment({ phase: 'Open' })} busy onClock={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Vào ca' })).toBeDisabled();
  });

  it('warns about a late clock-in', () => {
    render(
      <CurrentShiftCard
        shift={assignment({
          phase: 'Working',
          isLate: true,
          lateMinutes: 12,
          attendance: attendance({ clockOutAt: null }),
        })}
        onClock={vi.fn()}
      />,
    );
    expect(screen.getByText('Vào ca muộn 12 phút')).toBeInTheDocument();
  });

  it('shows the pending-review badge from the attendance', () => {
    render(
      <CurrentShiftCard
        shift={assignment({
          phase: 'Working',
          attendance: attendance({ clockOutAt: null, reviewStatus: 'PendingReview' }),
        })}
        onClock={vi.fn()}
      />,
    );
    expect(screen.getByText('Chờ duyệt')).toBeInTheDocument();
  });

  it('marks clock-in and clock-out outside the lot', () => {
    render(
      <CurrentShiftCard
        shift={assignment({
          phase: 'Working',
          attendance: attendance({
            clockInOutsideGeofence: true,
            clockOutOutsideGeofence: true,
            reviewStatus: 'PendingReview',
          }),
        })}
        onClock={vi.fn()}
      />,
    );
    expect(screen.getByText('Vào ca ngoài phạm vi')).toBeInTheDocument();
    expect(screen.getByText('Ra ca ngoài phạm vi')).toBeInTheDocument();
  });

  it('marks only the clock-in outside the lot', () => {
    render(
      <CurrentShiftCard
        shift={assignment({ phase: 'Working', attendance: attendance({ clockInOutsideGeofence: true }) })}
        onClock={vi.fn()}
      />,
    );
    expect(screen.getByText('Vào ca ngoài phạm vi')).toBeInTheDocument();
    expect(screen.queryByText('Ra ca ngoài phạm vi')).not.toBeInTheDocument();
  });

  it('marks only the clock-out outside the lot', () => {
    render(
      <CurrentShiftCard
        shift={assignment({ phase: 'Working', attendance: attendance({ clockOutOutsideGeofence: true }) })}
        onClock={vi.fn()}
      />,
    );
    expect(screen.queryByText('Vào ca ngoài phạm vi')).not.toBeInTheDocument();
    expect(screen.getByText('Ra ca ngoài phạm vi')).toBeInTheDocument();
  });

  it('shows the notice below the shift', () => {
    render(
      <CurrentShiftCard shift={assignment({ phase: 'Open' })} notice="Chấm công đã được tự duyệt." onClock={vi.fn()} />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Chấm công đã được tự duyệt.');
  });

  it('hides the lot when the assignment has no lot name', () => {
    render(
      <CurrentShiftCard
        shift={assignment({ phase: 'Open', lotName: null, note: 'Gặp quản lý bãi' })}
        onClock={vi.fn()}
      />,
    );
    expect(screen.queryByText('Bãi xe Trung tâm')).not.toBeInTheDocument();
    // A note is not shown on the card; only the shift details dialog shows it.
    expect(screen.queryByText('Gặp quản lý bãi')).not.toBeInTheDocument();
  });
});
