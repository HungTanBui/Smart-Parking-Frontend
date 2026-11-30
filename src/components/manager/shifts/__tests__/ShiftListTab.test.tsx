import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ShiftListTab } from '../ShiftListTab';
import { ShiftService } from '@/services/api/shift.service';
import type { Shift } from '@/domain/entities/shift.entity';
const shift: Shift = {
  id: 's1',
  name: 'Ca sáng',
  startTime: '06:00',
  endTime: '14:00',
  breakMinutes: 30,
  breakStartTime: '09:45',
  breakEndTime: '10:15',
  isOvernight: false,
  paidMinutes: 450,
  isActive: true,
};
afterEach(() => vi.restoreAllMocks());
describe('ShiftListTab', () => {
  it('shows an empty list and creates a shift', async () => {
    vi.spyOn(ShiftService, 'getShifts').mockResolvedValue([]);
    const create = vi.spyOn(ShiftService, 'createShift').mockResolvedValue(shift);
    const changed = vi.fn();
    render(<ShiftListTab lotId="lot" version={0} onChanged={changed} />);
    expect(await screen.findByText('Bãi chưa có ca làm việc nào.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tạo ca' }));
    fireEvent.change(screen.getByLabelText(/Tên ca/), { target: { value: 'Ca sáng' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Tạo ca' }));
    await waitFor(() => expect(create).toHaveBeenCalledWith('lot', expect.objectContaining({ name: 'Ca sáng' })));
    expect(changed).toHaveBeenCalledWith('Đã tạo ca làm việc.');
  });
  it('renders a shift and confirms deactivation', async () => {
    vi.spyOn(ShiftService, 'getShifts').mockResolvedValue([shift]);
    const deactivate = vi.spyOn(ShiftService, 'deactivateShift').mockResolvedValue(undefined);
    const changed = vi.fn();
    render(<ShiftListTab lotId="lot" version={0} onChanged={changed} />);
    expect(await screen.findByRole('rowheader', { name: 'Ca sáng' })).toBeInTheDocument();
    expect(screen.getByText('Đang hoạt động')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ngừng ca Ca sáng' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ngừng ca' }));
    await waitFor(() => expect(deactivate).toHaveBeenCalledWith('lot', 's1'));
    expect(changed).toHaveBeenCalledWith('Đã ngừng ca Ca sáng.');
  });
  it('shows a loading failure and offers retry', async () => {
    const get = vi
      .spyOn(ShiftService, 'getShifts')
      .mockRejectedValueOnce(new Error('Mất kết nối'))
      .mockResolvedValue([]);
    render(<ShiftListTab lotId="lot" version={0} onChanged={vi.fn()} />);
    expect(await screen.findByText('Mất kết nối')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Bãi chưa có ca làm việc nào.')).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(2);
  });
});

it('saves an edited shift and shows deactivation failure', async () => {
  const { ApiError } = await import('@/services/api/apiClient');
  vi.spyOn(ShiftService, 'getShifts').mockResolvedValue([shift]);
  const update = vi.spyOn(ShiftService, 'updateShift').mockResolvedValue(shift);
  vi.spyOn(ShiftService, 'deactivateShift').mockRejectedValue(new ApiError('Stop failed', 400));
  render(<ShiftListTab lotId="lot" version={0} onChanged={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: /Sửa ca/ }));
  fireEvent.change(screen.getByLabelText(/Tên ca/), { target: { value: 'New shift' } });
  fireEvent.click(screen.getByRole('button', { name: /^Lưu ca$/ }));
  await waitFor(() => expect(update).toHaveBeenCalledWith('lot', 's1', expect.objectContaining({ name: 'New shift' })));
  fireEvent.click(screen.getByRole('button', { name: /Ngừng ca Ca/ }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Ngừng ca$/ }));
  expect(await screen.findByText('Stop failed')).toBeInTheDocument();
});

it('closes the edit and stop dialogs without saving', async () => {
  vi.spyOn(ShiftService, 'getShifts').mockResolvedValue([shift]);
  render(<ShiftListTab lotId="lot" version={0} onChanged={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: /Sửa ca/ }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Hủy$/ }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Ngừng ca Ca/ }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Hủy$/ }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('renders break variants, non-hour durations, inactive status, and pagination', async () => {
  const manyShifts: Shift[] = [
    {
      ...shift,
      id: 's1',
      name: 'Ca lẻ',
      startTime: '06:00',
      endTime: '14:30',
      breakMinutes: 30,
      breakStartTime: null,
      breakEndTime: null,
      paidMinutes: 480,
      isActive: true,
    },
    {
      ...shift,
      id: 's2',
      name: 'Ca ngừng',
      startTime: '14:00',
      endTime: '22:00',
      breakMinutes: 0,
      breakStartTime: null,
      breakEndTime: null,
      paidMinutes: 450,
      isActive: false,
    },
    ...Array.from({ length: 18 }, (_, i) => ({
      ...shift,
      id: `sx-${i}`,
      name: `Ca ${i + 3}`,
    })),
  ];
  vi.spyOn(ShiftService, 'getShifts').mockResolvedValue(manyShifts);
  render(<ShiftListTab lotId="lot" version={0} onChanged={vi.fn()} />);

  expect(await screen.findByText('8g 30p')).toBeInTheDocument();
  expect(screen.getByText('30 phút')).toBeInTheDocument();
  expect(screen.getByText('Không nghỉ')).toBeInTheDocument();
  expect(screen.getAllByText('7g 30p').length).toBeGreaterThanOrEqual(1);
  expect(screen.getByText('Đã ngừng')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Ngừng ca Ca ngừng' })).toBeDisabled();

  // Pagination page change
  fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
  expect(screen.getByRole('rowheader', { name: 'Ca 13' })).toBeInTheDocument();
});
