import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemedDatePicker } from '../ThemedDatePicker';

describe('ThemedDatePicker', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-05-15T10:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens and closes calendar via button, keyboard keys, Escape, outside click, and Xong button', () => {
    const onChange = vi.fn();
    render(
      <div>
        <span data-testid="outside">Outside</span>
        <ThemedDatePicker
          id="start-date"
          value="2026-05-20"
          inputAriaLabel="Ngày bắt đầu"
          buttonAriaLabel="Mở lịch bắt đầu"
          dropdownTestId="calendar-popup"
          onChange={onChange}
        />
      </div>
    );

    const input = screen.getByLabelText('Ngày bắt đầu');
    const toggleBtn = screen.getByRole('button', { name: 'Mở lịch bắt đầu' });

    expect(screen.queryByTestId('calendar-popup')).not.toBeInTheDocument();

    // Open via toggle button
    fireEvent.click(toggleBtn);
    expect(screen.getByTestId('calendar-popup')).toBeInTheDocument();
    expect(screen.getByText('Tháng 5, 2026')).toBeInTheDocument();

    // Close via toggle button when already open
    fireEvent.click(toggleBtn);
    expect(screen.queryByTestId('calendar-popup')).not.toBeInTheDocument();

    // Open via Space key on input; ignore non-trigger key first
    fireEvent.keyDown(input, { key: 'Tab' });
    expect(screen.queryByTestId('calendar-popup')).not.toBeInTheDocument();

    fireEvent.keyDown(input, { key: ' ' });
    expect(screen.getByTestId('calendar-popup')).toBeInTheDocument();

    // Non-Escape keydown does not close; Escape closes
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(screen.getByTestId('calendar-popup')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('calendar-popup')).not.toBeInTheDocument();

    // Open via Enter key and close via outside mousedown (inside mousedown keeps open)
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.mouseDown(screen.getByTestId('calendar-popup'));
    expect(screen.getByTestId('calendar-popup')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(screen.queryByTestId('calendar-popup')).not.toBeInTheDocument();

    // Open via F4 key and close via Xong button
    fireEvent.keyDown(input, { key: 'F4' });
    expect(screen.getByTestId('calendar-popup')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xong' }));
    expect(screen.queryByTestId('calendar-popup')).not.toBeInTheDocument();
  });

  it('handles empty and malformed initial values by falling back to current month', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <ThemedDatePicker
        value=""
        inputAriaLabel="Ngày"
        buttonAriaLabel="Chọn lịch"
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByLabelText('Ngày'));
    expect(screen.getByText('Tháng 5, 2026')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xong' }));

    // Malformed format
    rerender(
      <ThemedDatePicker
        value="not-a-date"
        inputAriaLabel="Ngày"
        buttonAriaLabel="Chọn lịch"
        onChange={onChange}
      />
    );
    fireEvent.click(screen.getByLabelText('Ngày'));
    expect(screen.getByText('Tháng 5, 2026')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xong' }));

    // Out-of-range month/day in regex match
    rerender(
      <ThemedDatePicker
        value="2026-13-40"
        inputAriaLabel="Ngày"
        buttonAriaLabel="Chọn lịch"
        onChange={onChange}
      />
    );
    fireEvent.click(screen.getByLabelText('Ngày'));
    expect(screen.getByText('Tháng 5, 2026')).toBeInTheDocument();
  });

  it('navigates months, enforces min date on grid & manual input, and selects today', () => {
    const onChange = vi.fn();
    render(
      <ThemedDatePicker
        value="2026-05-20"
        min="2026-05-10"
        enforceMinOnChange
        inputAriaLabel="Ngày đặt"
        buttonAriaLabel="Mở lịch"
        onChange={onChange}
      />
    );

    const input = screen.getByLabelText('Ngày đặt');

    // Manual input empty -> ignored
    fireEvent.change(input, { target: { value: '' } });
    expect(onChange).not.toHaveBeenCalled();

    // Manual input below min with enforceMinOnChange -> ignored
    fireEvent.change(input, { target: { value: '2026-05-05' } });
    expect(onChange).not.toHaveBeenCalled();

    // Manual input >= min -> emits
    fireEvent.change(input, { target: { value: '2026-05-22' } });
    expect(onChange).toHaveBeenCalledWith('2026-05-22');

    // Open calendar: prev month should be disabled since 2026-04-30 < 2026-05-10
    fireEvent.click(screen.getByRole('button', { name: 'Mở lịch' }));
    const prevBtn = screen.getByRole('button', { name: 'Tháng trước' });
    expect(prevBtn).toBeDisabled();

    // Disabled day before min
    const disabledDay = screen.getByRole('button', { name: '2026-05-09' });
    expect(disabledDay).toBeDisabled();

    // Shift to next month and back
    fireEvent.click(screen.getByRole('button', { name: 'Tháng sau' }));
    expect(screen.getByText('Tháng 6, 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tháng trước' })).not.toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Tháng trước' }));
    expect(screen.getByText('Tháng 5, 2026')).toBeInTheDocument();

    // Click Hôm nay (2026-05-15 >= min)
    fireEvent.click(screen.getByRole('button', { name: 'Hôm nay' }));
    expect(onChange).toHaveBeenCalledWith('2026-05-15');

    // Re-open and select a specific valid day
    fireEvent.click(screen.getByRole('button', { name: 'Mở lịch' }));
    fireEvent.click(screen.getByRole('button', { name: '2026-05-25' }));
    expect(onChange).toHaveBeenCalledWith('2026-05-25');
  });

  it('supports controlled open state, disabled state, and disables Hôm nay when min > today', () => {
    const onChange = vi.fn();
    const onOpenChange = vi.fn();

    const { rerender } = render(
      <ThemedDatePicker
        value="2026-05-20"
        disabled
        inputAriaLabel="Ngày khóa"
        buttonAriaLabel="Lịch khóa"
        dropdownTestId="locked-cal"
        onChange={onChange}
      />
    );

    fireEvent.click(screen.getByLabelText('Ngày khóa'));
    fireEvent.click(screen.getByRole('button', { name: 'Lịch khóa' }));
    expect(screen.queryByTestId('locked-cal')).not.toBeInTheDocument();

    // Controlled mode with min > today (2026-05-15)
    rerender(
      <ThemedDatePicker
        value="2026-05-25"
        min="2026-05-20"
        isOpen={true}
        onOpenChange={onOpenChange}
        inputAriaLabel="Ngày mở"
        buttonAriaLabel="Lịch mở"
        dropdownTestId="controlled-cal"
        onChange={onChange}
      />
    );

    expect(screen.getByTestId('controlled-cal')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hôm nay' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Xong' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
