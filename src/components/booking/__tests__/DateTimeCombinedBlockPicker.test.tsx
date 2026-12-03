import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DateTimeCombinedBlockPicker, formatToDdMmYy } from '../DateTimeCombinedBlockPicker';

describe('DateTimeCombinedBlockPicker', () => {
  it('renders a calendar date input and 24-hour time controls without an AM/PM badge', () => {
    const onDateChange = vi.fn();
    const onTimeChange = vi.fn();

    render(
      <DateTimeCombinedBlockPicker
        label="Thời gian bắt đầu"
        idPrefix="start"
        dateValue="2026-11-03"
        timeValue="09:00"
        onDateChange={onDateChange}
        onTimeChange={onTimeChange}
      />
    );

    expect(screen.getByText('Thời gian bắt đầu')).toBeInTheDocument();
    expect(screen.getByLabelText('Ngày đặt chỗ - Thời gian bắt đầu')).toHaveValue('2026-11-03');
    expect(screen.getByDisplayValue('09')).toBeInTheDocument();
    expect(screen.getByDisplayValue('00')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chọn ngày - Thời gian bắt đầu' })).toBeInTheDocument();
    expect(screen.queryByText('AM')).not.toBeInTheDocument();
    expect(screen.queryByText('PM')).not.toBeInTheDocument();
    expect(screen.queryByText('BUỔI')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Ngày đặt chỗ - Thời gian bắt đầu'), {
      target: { value: '2027-12-31' },
    });
    expect(onDateChange).toHaveBeenCalledWith('2027-12-31');
  });

  it('increments and decrements hour and minute through external buttons', () => {
    const onTimeChange = vi.fn();

    render(
      <DateTimeCombinedBlockPicker
        label="Thời gian bắt đầu"
        idPrefix="start"
        dateValue="2026-11-03"
        timeValue="09:00"
        onDateChange={vi.fn()}
        onTimeChange={onTimeChange}
      />
    );

    // Increase hour
    const incHourBtn = screen.getByRole('button', { name: /Tăng Giờ/i });
    fireEvent.click(incHourBtn);
    expect(onTimeChange).toHaveBeenCalledWith('10:00');

    // Increase minute (+15m)
    const incMinBtn = screen.getByRole('button', { name: /Tăng Phút/i });
    fireEvent.click(incMinBtn);
    expect(onTimeChange).toHaveBeenCalledWith('09:15');
  });

  it('opens the calendar picker from its calendar button', () => {
    const onDateChange = vi.fn();
    render(
      <DateTimeCombinedBlockPicker
        label="Thời gian bắt đầu"
        idPrefix="start"
        dateValue="2026-11-03"
        timeValue="09:00"
        onDateChange={onDateChange}
        onTimeChange={vi.fn()}
      />
    );

    const dateInput = screen.getByLabelText('Ngày đặt chỗ - Thời gian bắt đầu');
    fireEvent.click(screen.getByRole('button', { name: 'Chọn ngày - Thời gian bắt đầu' }));
    expect(dateInput).toHaveFocus();

    const dropdown = screen.getByTestId('start-date-dropdown');
    expect(dropdown.className).toContain('left-0');
    fireEvent.click(screen.getByRole('button', { name: '2026-11-18' }));
    expect(onDateChange).toHaveBeenCalledWith('2026-11-18');
  });

  it('cycles hour from 23 to 00 and 00 to 23 freely', () => {
    const onTimeChange = vi.fn();

    const { rerender } = render(
      <DateTimeCombinedBlockPicker
        label="Thời gian kết thúc dự kiến"
        idPrefix="end"
        dateValue="2026-11-03"
        timeValue="23:00"
        onDateChange={vi.fn()}
        onTimeChange={onTimeChange}
      />
    );

    // Click increment at 23 -> cycles to 00
    const incHourBtn = screen.getByRole('button', { name: /Tăng Giờ/i });
    fireEvent.click(incHourBtn);
    expect(onTimeChange).toHaveBeenCalledWith('00:00');

    // Rerender with 00:00
    rerender(
      <DateTimeCombinedBlockPicker
        label="Thời gian kết thúc dự kiến"
        idPrefix="end"
        dateValue="2026-11-03"
        timeValue="00:00"
        onDateChange={vi.fn()}
        onTimeChange={onTimeChange}
      />
    );

    // Click decrement at 00 -> cycles to 23
    const decHourBtn = screen.getByRole('button', { name: /Giảm Giờ/i });
    fireEvent.click(decHourBtn);
    expect(onTimeChange).toHaveBeenCalledWith('23:00');
  });

  it('displays the error message with an auto-advance button', () => {
    const onAutoAdvance = vi.fn();

    render(
      <DateTimeCombinedBlockPicker
        label="Thời gian kết thúc dự kiến"
        idPrefix="end"
        dateValue="2026-11-03"
        timeValue="01:00"
        onDateChange={vi.fn()}
        onTimeChange={vi.fn()}
        error="Giờ kết thúc không hợp lệ: nhỏ hơn giờ bắt đầu"
        onAutoAdvanceEndDate={onAutoAdvance}
      />
    );

    // Error notice
    expect(screen.getByText(/Giờ kết thúc không hợp lệ/i)).toBeInTheDocument();

    // Auto advance button
    const advanceBtn = screen.getByRole('button', { name: /Đổi sang ngày sau/i });
    expect(advanceBtn).toBeInTheDocument();
    fireEvent.click(advanceBtn);
    expect(onAutoAdvance).toHaveBeenCalled();
  });

  it('renders and invokes onResetTimePlusOneHour when error is present', () => {
    const onReset = vi.fn();

    render(
      <DateTimeCombinedBlockPicker
        label="Thời gian kết thúc dự kiến"
        idPrefix="end"
        dateValue="2026-11-03"
        timeValue="09:00"
        onDateChange={vi.fn()}
        onTimeChange={vi.fn()}
        error="Giờ kết thúc không hợp lệ"
        onResetTimePlusOneHour={onReset}
      />
    );

    const resetBtn = screen.getByRole('button', { name: /Đặt lại giờ bắt đầu \+1h/i });
    expect(resetBtn).toBeInTheDocument();
    fireEvent.click(resetBtn);
    expect(onReset).toHaveBeenCalled();
  });

  it('formats dates via formatToDdMmYy across empty, ISO, and fallback strings', () => {
    expect(formatToDdMmYy('')).toBe('');
    expect(formatToDdMmYy(undefined)).toBe('');
    expect(formatToDdMmYy('2026-11-03')).toBe('03/11/26');
    expect(formatToDdMmYy('2026-05-09T10:30:00Z')).toBe('09/05/26');
    expect(formatToDdMmYy('invalid-date')).toBe('invalid-date');
  });

  it('handles minute wrap-around, fallback time parsing, and direct hour/minute typing and clamping on blur', () => {
    const onTimeChange = vi.fn();
    const { rerender } = render(
      <DateTimeCombinedBlockPicker
        label="Thời gian kết thúc"
        idPrefix="end"
        dateValue="2026-11-03"
        timeValue=""
        onDateChange={vi.fn()}
        onTimeChange={onTimeChange}
      />
    );

    // Empty timeValue defaults to 09:00; decrementing minute at :00 wraps to :45 and decrements hour to 08
    fireEvent.click(screen.getByRole('button', { name: /Giảm Phút/i }));
    expect(onTimeChange).toHaveBeenCalledWith('08:00');

    // Rerender with out-of-bounds timeValue '99:99' -> clamps to 23:59; incrementing minute wraps to :00
    onTimeChange.mockClear();
    rerender(
      <DateTimeCombinedBlockPicker
        label="Thời gian kết thúc"
        idPrefix="end"
        dateValue="2026-11-03"
        timeValue="99:99"
        onDateChange={vi.fn()}
        onTimeChange={onTimeChange}
      />
    );
    expect(screen.getByLabelText('Giờ')).toHaveValue('23');
    expect(screen.getByLabelText('Phút')).toHaveValue('59');
    fireEvent.click(screen.getByRole('button', { name: /Tăng Phút/i }));
    expect(onTimeChange).toHaveBeenCalledWith('23:00');

    // Rerender with 10:30 -> decrementing minute steps 30 -> 15 without wrapping hour
    onTimeChange.mockClear();
    rerender(
      <DateTimeCombinedBlockPicker
        label="Thời gian kết thúc"
        idPrefix="end"
        dateValue="2026-11-03"
        timeValue="10:30"
        onDateChange={vi.fn()}
        onTimeChange={onTimeChange}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Giảm Phút/i }));
    expect(onTimeChange).toHaveBeenCalledWith('10:15');

    // Direct typing & blur clamping on Giờ and Phút inputs
    const hourInput = screen.getByLabelText('Giờ');
    const minuteInput = screen.getByLabelText('Phút');

    fireEvent.change(hourInput, { target: { value: '15' } });
    expect(onTimeChange).toHaveBeenLastCalledWith('15:30');

    // Typing > 23 does not emit until blur clamps to 23
    onTimeChange.mockClear();
    fireEvent.change(hourInput, { target: { value: '29' } });
    expect(onTimeChange).not.toHaveBeenCalled();
    fireEvent.blur(hourInput);
    expect(onTimeChange).toHaveBeenLastCalledWith('23:30');

    // Empty hour blurs to 00
    fireEvent.change(hourInput, { target: { value: '' } });
    fireEvent.blur(hourInput);
    expect(onTimeChange).toHaveBeenLastCalledWith('00:30');

    // Typing valid minute
    fireEvent.change(minuteInput, { target: { value: '42' } });
    expect(onTimeChange).toHaveBeenLastCalledWith('10:42');

    // Typing > 59 clamps to 59 on blur
    onTimeChange.mockClear();
    fireEvent.change(minuteInput, { target: { value: '88' } });
    expect(onTimeChange).not.toHaveBeenCalled();
    fireEvent.blur(minuteInput);
    expect(onTimeChange).toHaveBeenLastCalledWith('10:59');

    // Empty minute blurs to 00
    fireEvent.change(minuteInput, { target: { value: '' } });
    fireEvent.blur(minuteInput);
    expect(onTimeChange).toHaveBeenLastCalledWith('10:00');
  });
});
