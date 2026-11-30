import { afterEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from 'sonner';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PositionsTab } from '../PositionsTab';
import { ShiftService } from '@/services/api/shift.service';
afterEach(() => vi.restoreAllMocks());
describe('PositionsTab', () => {
  it('validates and creates a position', async () => {
    vi.spyOn(ShiftService, 'getPositions').mockResolvedValue([]);
    const create = vi
      .spyOn(ShiftService, 'createPosition')
      .mockResolvedValue({ id: 'p1', name: 'Cổng', sortOrder: 10, isActive: true });
    const changed = vi.fn();
    render(<PositionsTab lotId="lot" version={0} onChanged={changed} />);
    expect(await screen.findByText('Bãi chưa có vị trí làm việc nào.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thêm vị trí' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }));
    expect(screen.getByText('Vui lòng nhập tên vị trí.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Tên vị trí/), { target: { value: ' Cổng ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm' }));
    await waitFor(() => expect(create).toHaveBeenCalledWith('lot', { name: 'Cổng', sortOrder: 10 }));
    expect(changed).toHaveBeenCalledWith('Đã thêm vị trí Cổng.');
  });
  it('deactivates a displayed position', async () => {
    vi.spyOn(ShiftService, 'getPositions').mockResolvedValue([
      { id: 'p1', name: 'Cổng', sortOrder: 10, isActive: true },
    ]);
    const deactivate = vi.spyOn(ShiftService, 'deactivatePosition').mockResolvedValue(undefined);
    const changed = vi.fn();
    render(<PositionsTab lotId="lot" version={0} onChanged={changed} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ngừng dùng vị trí Cổng' }));
    await waitFor(() => expect(deactivate).toHaveBeenCalledWith('lot', 'p1'));
    expect(changed).toHaveBeenCalledWith('Đã ngừng dùng vị trí Cổng.');
  });
});

it('reports a failed reactivation and saves an edited position', async () => {
  const { ApiError } = await import('@/services/api/apiClient');
  const position = { id: 'p1', name: 'Gate', sortOrder: 10, isActive: false };
  vi.spyOn(ShiftService, 'getPositions').mockResolvedValue([position]);
  const update = vi
    .spyOn(ShiftService, 'updatePosition')
    .mockRejectedValueOnce(new ApiError('Update failed', 400))
    .mockResolvedValue(position);
  const changed = vi.fn();
  render(<><PositionsTab lotId="lot" version={0} onChanged={changed} /><Toaster position="top-right" /></>);
  fireEvent.click(await screen.findByRole('button', { name: /Dùng lại vị trí Gate/ }));
  expect(await screen.findByText('Update failed')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Dùng lại vị trí Gate/ }));
  await waitFor(() => expect(update).toHaveBeenCalledTimes(2));
  fireEvent.click(screen.getByRole('button', { name: /Sửa vị trí Gate/ }));
  fireEvent.change(screen.getByLabelText(/Thứ tự hiển thị/), { target: { value: '20' } });
  fireEvent.change(screen.getByLabelText(/Tên vị trí/), { target: { value: 'New gate' } });
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Lưu$/ }));
  await waitFor(() =>
    expect(update).toHaveBeenCalledWith('lot', 'p1', { name: 'New gate', sortOrder: 20, isActive: false }),
  );
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
it('shows an error when creating a position', async () => {
  const { ApiError } = await import('@/services/api/apiClient');
  vi.spyOn(ShiftService, 'getPositions').mockResolvedValue([]);
  vi.spyOn(ShiftService, 'createPosition').mockRejectedValue(new ApiError('Save failed', 400));
  render(<PositionsTab lotId="lot" version={0} onChanged={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: /Thêm vị trí/ }));
  fireEvent.change(screen.getByLabelText(/Tên vị trí/), { target: { value: 'Gate' } });
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Thêm$/ }));
  expect(await screen.findByText('Save failed')).toBeInTheDocument();
});

it('closes the position editor without saving', async () => {
  vi.spyOn(ShiftService, 'getPositions').mockResolvedValue([{ id: 'p', name: 'Gate', sortOrder: 10, isActive: true }]);
  render(<PositionsTab lotId="lot" version={0} onChanged={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: /Sửa vị trí Gate/ }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Hủy$/ }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
