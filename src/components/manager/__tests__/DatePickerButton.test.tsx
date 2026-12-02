import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import DatePickerButton from '../DatePickerButton';
import { addDays, todayVn } from '../dashboardData';

describe('DatePickerButton', () => {
  it('opens calendar popover, allows navigating months and picking a past date or today, and disables future dates', () => {
    const today = todayVn();
    const yesterday = addDays(today, -1);
    const tomorrow = addDays(today, 1);
    const onChange = vi.fn();

    render(<DatePickerButton value={today} maxDate={today} onChange={onChange} />);

    const trigger = screen.getByRole('button', { name: 'Chọn ngày xem doanh thu' });
    fireEvent.click(trigger);

    expect(screen.getByRole('dialog', { name: 'Lịch chọn ngày xem doanh thu' })).toBeInTheDocument();

    // Future date (tomorrow) in same month must be disabled if in same month
    if (tomorrow.slice(0, 7) === today.slice(0, 7)) {
      const tomorrowLabel = `Ngày ${tomorrow.split('-').reverse().join('/')}`;
      expect(screen.getByRole('button', { name: tomorrowLabel })).toBeDisabled();
    }

    // Next month button must be disabled at maxDate's month
    expect(screen.getByRole('button', { name: 'Tháng sau' })).toBeDisabled();

    // Navigate to previous month and back
    fireEvent.click(screen.getByRole('button', { name: 'Tháng trước' }));
    expect(screen.getByRole('button', { name: 'Tháng sau' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Tháng sau' }));

    // Select yesterday (or navigate to previous month if today is day 1)
    if (yesterday.slice(0, 7) !== today.slice(0, 7)) {
      fireEvent.click(screen.getByRole('button', { name: 'Tháng trước' }));
    }
    const yesterdayLabel = `Ngày ${yesterday.split('-').reverse().join('/')}`;
    fireEvent.click(screen.getByRole('button', { name: yesterdayLabel }));

    expect(onChange).toHaveBeenCalledWith(yesterday);
    expect(screen.queryByRole('dialog', { name: 'Lịch chọn ngày xem doanh thu' })).not.toBeInTheDocument();

    // Re-open and click "Hôm nay"
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Hôm nay' }));
    expect(onChange).toHaveBeenLastCalledWith(today);
  });

  it('supports toolbar variant with custom labels', () => {
    const today = todayVn();
    render(
      <DatePickerButton
        variant="toolbar"
        value={today}
        maxDate={today}
        label="Ngày thống kê"
        dialogAriaLabel="Lịch chọn ngày thống kê"
        buttonText="Ngày 01/12/2026"
        onChange={vi.fn()}
      />
    );

    const trigger = screen.getByRole('button', { name: 'Ngày thống kê' });
    expect(trigger).toHaveTextContent('Ngày 01/12/2026');
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Lịch chọn ngày thống kê' })).toBeInTheDocument();
  });
});
