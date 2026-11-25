import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { TimeRangeFilterBar } from '../TimeRangeFilterBar';

const baseProps = {
  startDate: '2026-11-16',
  startTime: '16:30',
  endDate: '2026-11-16',
  endTime: '19:30',
  minDate: '2026-11-16',
  isFilterActive: false,
  isLoading: false,
  onStartDateChange: vi.fn(),
  onStartTimeChange: vi.fn(),
  onEndDateChange: vi.fn(),
  onEndTimeChange: vi.fn(),
  onApplyFilter: vi.fn(),
  onClearFilter: vi.fn(),
};

describe('TimeRangeFilterBar', () => {
  it('opens a left-aligned themed calendar popup synced with booking design and avoids native popups', () => {
    const onStartDateChange = vi.fn();
    render(<TimeRangeFilterBar {...baseProps} onStartDateChange={onStartDateChange} />);

    const startDateInput = screen.getByLabelText('Ngày bắt đầu lọc') as HTMLInputElement;
    expect(startDateInput).toHaveAttribute('type', 'date');

    fireEvent.click(screen.getByRole('button', { name: 'Chọn ngày bắt đầu lọc' }));
    expect(startDateInput).toHaveFocus();

    const dateDropdown = screen.getByTestId('date-dropdown-start');
    expect(dateDropdown).toBeInTheDocument();
    expect(dateDropdown.className).toContain('left-0');
    expect(within(dateDropdown).getByText('Tháng 11, 2026')).toBeInTheDocument();
    expect(within(dateDropdown).getByRole('button', { name: 'Hôm nay' })).toBeInTheDocument();

    // Past date (< minDate 2026-11-16) is disabled; future date is selectable and closes popup
    expect(within(dateDropdown).getByRole('button', { name: '2026-11-15' })).toBeDisabled();
    fireEvent.click(within(dateDropdown).getByRole('button', { name: '2026-11-20' }));
    expect(onStartDateChange).toHaveBeenCalledWith('2026-11-20');
    expect(screen.queryByTestId('date-dropdown-start')).not.toBeInTheDocument();
  });

  it('opens a right-aligned non-jumping time dropdown restricting minutes strictly to 00, 15, 30, 45', () => {
    const onStartTimeChange = vi.fn();
    render(<TimeRangeFilterBar {...baseProps} onStartTimeChange={onStartTimeChange} />);

    // Open start-time dropdown via Clock icon button
    fireEvent.click(screen.getByRole('button', { name: 'Chọn giờ bắt đầu lọc' }));
    const dropdown = screen.getByTestId('time-dropdown-start');
    expect(dropdown).toBeInTheDocument();
    expect(dropdown.className).toContain('right-0');

    const minuteList = within(dropdown).getByRole('listbox', { name: 'Chọn phút' });
    const minuteOptions = within(minuteList).getAllByRole('option').map((el) => el.textContent);
    expect(minuteOptions).toEqual(['00', '15', '30', '45']);

    // Selecting hour 17 + minute 45 emits exact quarter-hour values
    const hourList = within(dropdown).getByRole('listbox', { name: 'Chọn giờ' });
    fireEvent.click(within(hourList).getByRole('option', { name: '17' }));
    expect(onStartTimeChange).toHaveBeenCalledWith('17:30');

    fireEvent.click(within(minuteList).getByRole('option', { name: '45' }));
    expect(onStartTimeChange).toHaveBeenCalledWith('16:45');

    fireEvent.click(within(dropdown).getByRole('button', { name: 'Xong' }));
    expect(screen.queryByTestId('time-dropdown-start')).not.toBeInTheDocument();

    // Typing a non-quarter minute snaps cleanly to nearest 00/15/30/45 on blur
    const startTimeInput = screen.getByLabelText('Giờ bắt đầu lọc');
    fireEvent.change(startTimeInput, { target: { value: '14:22' } });
    fireEvent.blur(startTimeInput);
    expect(onStartTimeChange).toHaveBeenLastCalledWith('14:15');
  });
});
