import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AssignShiftsDialog } from '../AssignShiftsDialog';
import type { Shift } from '@/domain/entities/shift.entity';
const shift: Shift = {
  id: 's1',
  name: 'Sáng',
  startTime: '06:00',
  endTime: '14:00',
  breakMinutes: 0,
  breakStartTime: null,
  breakEndTime: null,
  isOvernight: false,
  paidMinutes: 480,
  isActive: true,
};
const base = {
  weekDates: ['2026-11-16', '2026-11-17'],
  shifts: [shift],
  staff: [{ staffUserId: 'u1', fullName: 'An' }],
  positions: [{ id: 'p1', name: 'Cổng', sortOrder: 10, isActive: true }],
  onClose: vi.fn(),
  onSubmit: vi.fn().mockResolvedValue(2),
  onAssigned: vi.fn(),
};
describe('AssignShiftsDialog', () => {
  it('explains when there are no active shifts', () => {
    render(<AssignShiftsDialog {...base} shifts={[]} />);
    expect(screen.getByText(/Bãi chưa có ca nào đang hoạt động/)).toBeInTheDocument();
  });
  it('validates selected dates and submits the assignment', async () => {
    const onSubmit = vi.fn().mockResolvedValue(2);
    const onAssigned = vi.fn();
    render(<AssignShiftsDialog {...base} onSubmit={onSubmit} onAssigned={onAssigned} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ngày 16/11/2026' }));
    fireEvent.click(screen.getByRole('button', { name: 'Phân công' }));
    expect(screen.getByText('Chọn ít nhất một ngày áp dụng.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Ngày 17/11/2026' }));
    fireEvent.change(screen.getByLabelText('Ghi chú'), { target: { value: '  Bàn giao  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Phân công' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        shiftId: 's1',
        staffUserId: 'u1',
        positionId: 'p1',
        dates: ['2026-11-17'],
        note: 'Bàn giao',
      }),
    );
    expect(onAssigned).toHaveBeenCalledWith(2);
  });
  it('shows a server error', async () => {
    render(<AssignShiftsDialog {...base} onSubmit={vi.fn().mockRejectedValue(new Error('Ca bị trùng'))} />);
    fireEvent.click(screen.getByRole('button', { name: 'Phân công' }));
    expect(await screen.findByText('Ca bị trùng')).toBeInTheDocument();
  });
});

it('requires a position and permits selecting staff and shift', () => {
  const { unmount } = render(<AssignShiftsDialog {...base} positions={[]} />);
  fireEvent.click(screen.getByRole('button', { name: /^Phân công$/ }));
  expect(screen.getByText(/Vui lòng chọn vị trí làm việc/)).toBeInTheDocument();
  unmount();
  render(
    <AssignShiftsDialog
      {...base}
      shifts={[shift, { ...shift, id: 's2', name: 'Late' }]}
      staff={[...base.staff, { staffUserId: 'u2', fullName: 'Bob' }]}
    />,
  );
  const selects = screen.getAllByRole('combobox');
  fireEvent.change(selects[0], { target: { value: 's2' } });
  fireEvent.change(selects[1], { target: { value: 'u2' } });
  expect(selects[0]).toHaveValue('s2');
  expect(selects[1]).toHaveValue('u2');
});
it('removes past dates after a server error', async () => {
  const { ApiError } = await import('@/services/api/apiClient');
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-16T00:00:00Z'));
  try {
    render(
      <AssignShiftsDialog
        {...base}
        weekDates={['2026-11-15', '2026-11-17']}
        onSubmit={vi.fn().mockRejectedValue(new ApiError('Past date', 400, undefined, 'SHIFT_DATE_IN_PAST'))}
      />,
    );
    const boxes = screen.getAllByRole('checkbox');
    fireEvent.click(boxes[1]);
    fireEvent.click(screen.getByRole('button', { name: /^Phân công$/ }));
    expect(await screen.findByText('Past date')).toBeInTheDocument();
    expect(boxes[0]).not.toBeChecked();
    expect(boxes[1]).toBeChecked();
  } finally {
    vi.useRealTimers();
  }
});

it('validates missing staff, changes position, and renders break labels & unknown staff name', () => {
  const { unmount } = render(<AssignShiftsDialog {...base} staff={[]} />);
  fireEvent.submit(document.getElementById('assign-shifts-form')!);
  expect(screen.getByText('Vui lòng chọn nhân viên.')).toBeInTheDocument();
  unmount();

  render(
    <AssignShiftsDialog
      {...base}
      shifts={[{ ...shift, breakStartTime: '09:45', breakEndTime: '10:15' }]}
      staff={[{ staffUserId: 'u1', fullName: null as any }]}
      positions={[
        { id: 'p1', name: 'Cổng', sortOrder: 10, isActive: true },
        { id: 'p2', name: 'Làn B', sortOrder: 20, isActive: true },
      ]}
    />,
  );
  expect(screen.getByRole('option', { name: /nghỉ 09:45–10:15/ })).toBeInTheDocument();
  expect(screen.getByRole('option', { name: 'Không rõ tên' })).toBeInTheDocument();
  const posSelect = screen.getByLabelText(/Vị trí/);
  fireEvent.change(posSelect, { target: { value: 'p2' } });
  expect(posSelect).toHaveValue('p2');
});
