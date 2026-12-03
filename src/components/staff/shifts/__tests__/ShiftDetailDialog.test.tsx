import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import ShiftDetailDialog from '../ShiftDetailDialog';
import { assignment, attendance } from './fixtures';

const openDialog = (props: Partial<React.ComponentProps<typeof ShiftDetailDialog>> = {}) => {
  const onClose = vi.fn();
  render(<ShiftDetailDialog shift={assignment()} onClose={onClose} {...props} />);
  return { onClose, dialog: screen.getByRole('dialog') };
};

describe('ShiftDetailDialog', () => {
  it('shows the shift, its lot, break, note and attendance details', () => {
    const { dialog } = openDialog({
      shift: assignment({
        shiftName: 'Ca sáng',
        position: 'Cổng vào',
        note: 'Gặp quản lý bãi để nhận chìa khoá',
        breakStartsAt: '2026-11-03T04:00:00Z',
        breakEndsAt: '2026-11-03T04:30:00Z',
        attendance: attendance({ nightMinutes: 60 }),
      }),
    });

    expect(within(dialog).getByRole('heading', { name: 'Chi tiết ca trực' })).toBeInTheDocument();
    expect(within(dialog).getByRole('heading', { name: 'Ca sáng' })).toBeInTheDocument();
    expect(within(dialog).getByText('Cổng vào')).toBeInTheDocument();
    expect(within(dialog).getByText('Đã xong')).toBeInTheDocument();
    expect(within(dialog).getByText('Tự duyệt')).toBeInTheDocument();
    expect(within(dialog).getByText(/T3 03\/11 • 08:00 - 16:00/)).toBeInTheDocument();
    expect(within(dialog).getByText('Bãi xe Trung tâm')).toBeInTheDocument();
    expect(within(dialog).getByText('Nghỉ giữa ca: 11:00 - 11:30')).toBeInTheDocument();
    expect(within(dialog).getByText('Gặp quản lý bãi để nhận chìa khoá')).toBeInTheDocument();

    expect(within(dialog).getByText('Vào: 08:12')).toBeInTheDocument();
    expect(within(dialog).getByText('Ra: 16:00')).toBeInTheDocument();
    expect(within(dialog).getByText('Đã làm 7 giờ 18 phút')).toBeInTheDocument();
    expect(within(dialog).getByText('Làm đêm 1 giờ')).toBeInTheDocument();
    expect(within(dialog).getByText('Khuôn mặt – vào: Khớp, ra: Khớp')).toBeInTheDocument();
  });

  it('omits optional lines that are empty', () => {
    const { dialog } = openDialog({
      shift: assignment({
        lotName: null,
        note: null,
        breakStartsAt: null,
        breakEndsAt: null,
        attendance: attendance({ nightMinutes: 0 }),
      }),
    });
    expect(within(dialog).queryByText('Bãi xe Trung tâm')).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/^Nghỉ giữa ca/)).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/^Làm đêm/)).not.toBeInTheDocument();
  });

  it('says so when the shift has no attendance yet', () => {
    const { dialog } = openDialog({ shift: assignment({ attendance: null, phase: 'Upcoming' }) });
    expect(within(dialog).getByText('Chưa có dữ liệu chấm công cho ca này.')).toBeInTheDocument();
    // No review badge without an attendance record.
    expect(within(dialog).queryByText('Tự duyệt')).not.toBeInTheDocument();
  });

  it('lists lateness, early leave and out-of-lot warnings', () => {
    const { dialog } = openDialog({
      shift: assignment({
        isLate: true,
        lateMinutes: 12,
        isEarlyLeave: true,
        earlyLeaveMinutes: 8,
        attendance: attendance({ clockInOutsideGeofence: true }),
      }),
    });
    expect(within(dialog).getByText('Vào ca muộn 12 phút')).toBeInTheDocument();
    expect(within(dialog).getByText('Ra ca sớm 8 phút')).toBeInTheDocument();
    expect(within(dialog).getByText('Chấm công ngoài phạm vi bãi')).toBeInTheDocument();
  });

  it('does not warn when the attendance was inside the lot', () => {
    const { dialog } = openDialog({
      shift: assignment({ attendance: attendance({ clockInOutsideGeofence: false, clockOutOutsideGeofence: false }) }),
    });
    expect(within(dialog).queryByText('Chấm công ngoài phạm vi bãi')).not.toBeInTheDocument();
  });

  it('warns when only the clock-out was outside the lot', () => {
    const { dialog } = openDialog({
      shift: assignment({ attendance: attendance({ clockOutOutsideGeofence: true }) }),
    });
    expect(within(dialog).getByText('Chấm công ngoài phạm vi bãi')).toBeInTheDocument();
  });

  it('shows an em dash for a missing clock time and marks a missing clock-out', () => {
    const { dialog } = openDialog({
      shift: assignment({
        phase: 'MissingClockOut',
        attendance: attendance({ clockOutAt: null, clockOutOutsideGeofence: true, reviewStatus: 'PendingReview' }),
      }),
    });
    expect(within(dialog).getByText('Ra: —')).toBeInTheDocument();
    expect(within(dialog).getByText('Thiếu giờ ra')).toBeInTheDocument();
    expect(within(dialog).getByText('Chờ duyệt')).toBeInTheDocument();
  });

  it('shows an em dash for a missing clock-in', () => {
    const { dialog } = openDialog({
      shift: assignment({
        phase: 'Absent',
        attendance: attendance({ clockInAt: null, clockOutAt: null }),
      }),
    });
    expect(within(dialog).getByText('Vào: —')).toBeInTheDocument();
    expect(within(dialog).getByText('Ra: —')).toBeInTheDocument();
  });

  it('shows enum values added on the server verbatim', () => {
    // A newer server may return values this build does not know yet.
    const { dialog } = openDialog({
      shift: assignment({
        phase: 'OnHold' as never,
        attendance: attendance({ clockInFace: 'PartialMatch' as never, reviewStatus: 'Escalated' as never }),
      }),
    });
    expect(within(dialog).getByText('OnHold')).toBeInTheDocument();
    expect(within(dialog).getByText('Escalated')).toBeInTheDocument();
    expect(within(dialog).getByText('Khuôn mặt – vào: PartialMatch, ra: Khớp')).toBeInTheDocument();
  });

  it('closes from the close button and the Escape key', () => {
    const { onClose } = openDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
