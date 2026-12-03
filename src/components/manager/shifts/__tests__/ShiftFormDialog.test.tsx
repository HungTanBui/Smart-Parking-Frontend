import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ShiftFormDialog, breakEndTime, defaultBreakStart } from '../ShiftFormDialog';

describe('ShiftFormDialog', () => {
  it('calculates a default break and wraps the end time across midnight', () => {
    expect(defaultBreakStart('06:00', '14:00', 30)).toBe('09:45');
    expect(defaultBreakStart('bad', '14:00', 30)).toBeNull();
    expect(defaultBreakStart('06:00', '14:00', 0)).toBeNull();
    expect(breakEndTime('23:45', 30)).toBe('00:15');
  });
  it('validates required name and submits trimmed values', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onSaved = vi.fn();
    render(<ShiftFormDialog onSubmit={onSubmit} onSaved={onSaved} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Tạo ca' }));
    expect(screen.getByText('Vui lòng nhập tên ca.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Tên ca/), { target: { value: '  Ca sáng  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo ca' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        name: 'Ca sáng',
        startTime: '06:00',
        endTime: '14:00',
        breakMinutes: 30,
        breakStartTime: '09:45',
      }),
    );
    expect(onSaved).toHaveBeenCalledWith('Đã tạo ca làm việc.');
  });
  it('rejects invalid duration and break and shows a save error', async () => {
    const onSubmit = vi.fn().mockRejectedValue(new Error('network'));
    render(<ShiftFormDialog onSubmit={onSubmit} onSaved={vi.fn()} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/Tên ca/), { target: { value: 'Ca tối' } });
    fireEvent.change(screen.getByLabelText(/Giờ kết thúc/), { target: { value: '06:30' } });
    fireEvent.change(screen.getByLabelText(/Nghỉ \(phút\)/), { target: { value: '181' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo ca' }));
    expect(screen.getByText('Thời lượng ca phải từ 1 giờ đến 16 giờ.')).toBeInTheDocument();
    expect(screen.getByText('Giờ nghỉ phải từ 0 đến 180 phút.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Giờ kết thúc/), { target: { value: '14:00' } });
    fireEvent.change(screen.getByLabelText(/Nghỉ \(phút\)/), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo ca' }));
    expect(await screen.findByText('network')).toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ breakMinutes: 0, breakStartTime: null }));
  });
});

it('validates duration and break placement', () => {
  render(<ShiftFormDialog onSubmit={vi.fn()} onSaved={vi.fn()} onClose={vi.fn()} />);
  const name = screen.getByLabelText(/Tên ca/);
  const end = screen.getByLabelText(/Giờ kết thúc/);
  const minutes = screen.getByLabelText(/Nghỉ \(phút\)/);
  const start = screen.getByLabelText(/Bắt đầu nghỉ/);
  fireEvent.change(name, { target: { value: 'Shift' } });
  fireEvent.change(end, { target: { value: '23:00' } });
  fireEvent.click(screen.getByRole('button', { name: /^Tạo ca$/ }));
  expect(screen.getByText(/Thời lượng ca phải/)).toBeInTheDocument();
  fireEvent.change(end, { target: { value: '07:00' } });
  fireEvent.change(minutes, { target: { value: '60' } });
  fireEvent.click(screen.getByRole('button', { name: /^Tạo ca$/ }));
  expect(screen.getByText(/Giờ nghỉ phải ngắn hơn/)).toBeInTheDocument();
  fireEvent.change(minutes, { target: { value: '30' } });
  fireEvent.change(start, { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: /^Tạo ca$/ }));
  expect(screen.getByText(/Vui lòng nhập giờ bắt đầu nghỉ/)).toBeInTheDocument();
  fireEvent.change(start, { target: { value: '06:50' } });
  fireEvent.click(screen.getByRole('button', { name: /^Tạo ca$/ }));
  expect(screen.getByText(/Giờ nghỉ phải nằm trọn trong ca/)).toBeInTheDocument();
});

it('suggests a break when enabling it for an existing shift', () => {
  const shift = {
    id: 's',
    name: 'Shift',
    startTime: '06:00',
    endTime: '14:00',
    breakMinutes: 0,
    breakStartTime: null,
    breakEndTime: null,
    isOvernight: false,
    paidMinutes: 480,
    isActive: true,
  };
  render(<ShiftFormDialog shift={shift} onSubmit={vi.fn()} onSaved={vi.fn()} onClose={vi.fn()} />);
  fireEvent.change(screen.getByLabelText(/Nghỉ \(phút\)/), { target: { value: '30' } });
  expect(screen.getByLabelText(/Bắt đầu nghỉ/)).toHaveValue('09:45');
});

it('reports missing start and end times', () => {
  render(<ShiftFormDialog onSubmit={vi.fn()} onSaved={vi.fn()} onClose={vi.fn()} />);
  fireEvent.change(screen.getByLabelText(/Tên ca/), { target: { value: 'Shift' } });
  fireEvent.change(screen.getByLabelText(/Giờ bắt/), { target: { value: '' } });
  fireEvent.change(screen.getByLabelText(/Giờ kết thúc/), { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: /^Tạo ca$/ }));
  expect(screen.getByText(/Giờ bắt đầu không hợp lệ/)).toBeInTheDocument();
  expect(screen.getByText(/Giờ kết thúc không hợp lệ/)).toBeInTheDocument();
});
