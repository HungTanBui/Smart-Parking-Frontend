import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DateTimeCombinedBlockPicker, getTimePeriod, getDateLabel } from '../DateTimeCombinedBlockPicker';

describe('DateTimeCombinedBlockPicker', () => {
  it('determines AM / PM correctly according to rules (00:00 - 12:00 is AM, 12:01 - 23:59 is PM)', () => {
    expect(getTimePeriod(0, 0)).toBe('AM');
    expect(getTimePeriod(9, 30)).toBe('AM');
    expect(getTimePeriod(12, 0)).toBe('AM');
    expect(getTimePeriod(12, 1)).toBe('PM');
    expect(getTimePeriod(14, 0)).toBe('PM');
    expect(getTimePeriod(23, 59)).toBe('PM');
  });

  it('renders date and time on the same line/box and shows static AM badge without toggle', () => {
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
    expect(screen.getByDisplayValue('03')).toBeInTheDocument();
    expect(screen.getByDisplayValue('11')).toBeInTheDocument();
    expect(screen.getByDisplayValue('26')).toBeInTheDocument();
    expect(screen.getByDisplayValue('09')).toBeInTheDocument();
    expect(screen.getByDisplayValue('00')).toBeInTheDocument();

    // Static AM badge with no toggle buttons
    expect(screen.getByText('AM')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^PM$/i })).not.toBeInTheDocument();
  });

  it('shows PM badge for afternoon time', () => {
    render(
      <DateTimeCombinedBlockPicker
        label="Thời gian kết thúc dự kiến"
        idPrefix="end"
        dateValue="2026-11-03"
        timeValue="14:30"
        onDateChange={vi.fn()}
        onTimeChange={vi.fn()}
      />
    );

    expect(screen.getByText('PM')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^AM$/i })).not.toBeInTheDocument();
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

  it('increments day and month through external buttons', () => {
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

    const incDayBtn = screen.getByRole('button', { name: /Tăng Ngày/i });
    fireEvent.click(incDayBtn);
    expect(onDateChange).toHaveBeenCalledWith('2026-11-04');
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

  it('displays aligned AM/PM box with BUỔI label and displays error message with auto-advance button', () => {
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

    // Aligned BUỔI label
    expect(screen.getByText('BUỔI')).toBeInTheDocument();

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
});

