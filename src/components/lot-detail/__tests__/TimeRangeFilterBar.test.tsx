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

  it('handles time input click/exact-match typing, outside mousedown, Escape close, loading/active summary badges, clear, and error alert', () => {
    const onStartTimeChange = vi.fn();
    const onEndTimeChange = vi.fn();
    const onApplyFilter = vi.fn();
    const onClearFilter = vi.fn();

    const { rerender } = render(
      <div>
        <div data-testid="outside-area">Outside</div>
        <TimeRangeFilterBar
          {...baseProps}
          startDate=""
          startTime=""
          endTime="25:75"
          onStartTimeChange={onStartTimeChange}
          onEndTimeChange={onEndTimeChange}
          onApplyFilter={onApplyFilter}
          onClearFilter={onClearFilter}
        />
      </div>
    );

    // Empty startTime snaps to 09:00; out-of-range endTime 25:75 clamps to 23:45
    const startTimeInput = screen.getByLabelText('Giờ bắt đầu lọc') as HTMLInputElement;
    const endTimeInput = screen.getByLabelText('Giờ kết thúc lọc') as HTMLInputElement;
    expect(startTimeInput.value).toBe('09:00');
    expect(endTimeInput.value).toBe('23:45');

    // Click input opens start-time popup; inside mousedown keeps open; outside mousedown closes
    fireEvent.click(startTimeInput);
    expect(screen.getByTestId('time-dropdown-start')).toBeInTheDocument();
    fireEvent.mouseDown(startTimeInput);
    expect(screen.getByTestId('time-dropdown-start')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByTestId('outside-area'));
    expect(screen.queryByTestId('time-dropdown-start')).not.toBeInTheDocument();

    // Open via clock button, non-Escape key keeps open, Escape closes, clock button toggles closed too
    const endClockBtn = screen.getByRole('button', { name: 'Chọn giờ kết thúc lọc' });
    fireEvent.click(endClockBtn);
    expect(screen.getByTestId('time-dropdown-end')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(screen.getByTestId('time-dropdown-end')).toBeInTheDocument();
    fireEvent.click(endClockBtn);
    expect(screen.queryByTestId('time-dropdown-end')).not.toBeInTheDocument();

    fireEvent.click(endClockBtn);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('time-dropdown-end')).not.toBeInTheDocument();

    // Typing exact quarter-hour emits immediately; blurring unchanged value skips extra emit
    rerender(
      <TimeRangeFilterBar
        {...baseProps}
        startTime="16:30"
        onStartTimeChange={onStartTimeChange}
        onApplyFilter={onApplyFilter}
        onClearFilter={onClearFilter}
      />
    );
    fireEvent.blur(screen.getByLabelText('Giờ bắt đầu lọc'));
    expect(onStartTimeChange).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Giờ bắt đầu lọc'), { target: { value: '8:15' } });
    expect(onStartTimeChange).toHaveBeenCalledWith('08:15');

    // Apply button closes active popup and calls onApplyFilter
    fireEvent.click(screen.getByRole('button', { name: 'Chọn giờ bắt đầu lọc' }));
    fireEvent.click(screen.getByRole('button', { name: /Lọc chỗ trống/i }));
    expect(onApplyFilter).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('time-dropdown-start')).not.toBeInTheDocument();

    // Loading state + active filter with availableCount / totalCapacity variations + Clear button
    rerender(
      <TimeRangeFilterBar
        {...baseProps}
        isLoading
        isFilterActive
        availableCount={12}
        totalCapacity={50}
        onClearFilter={onClearFilter}
      />
    );
    expect(screen.getByText('Đang lọc...')).toBeInTheDocument();
    expect(screen.getByTestId('time-filter-active-summary')).toHaveTextContent('12/50 chỗ trống');

    rerender(
      <TimeRangeFilterBar
        {...baseProps}
        isLoading={false}
        isFilterActive
        availableCount={7}
        totalCapacity={0}
        onClearFilter={onClearFilter}
      />
    );
    expect(screen.getByTestId('time-filter-active-summary')).toHaveTextContent('7 chỗ trống');
    fireEvent.click(screen.getByRole('button', { name: 'Xem trực tiếp' }));
    expect(onClearFilter).toHaveBeenCalledTimes(1);

    rerender(
      <TimeRangeFilterBar
        {...baseProps}
        isFilterActive
        availableCount={null}
      />
    );
    expect(screen.getByTestId('time-filter-active-summary')).toHaveTextContent('Đang hiển thị theo khung giờ');

    // Error alert hides active summary and displays message
    rerender(
      <TimeRangeFilterBar
        {...baseProps}
        isFilterActive
        errorMessage="Giờ kết thúc không hợp lệ"
      />
    );
    expect(screen.queryByTestId('time-filter-active-summary')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Giờ kết thúc không hợp lệ');
  });
});
