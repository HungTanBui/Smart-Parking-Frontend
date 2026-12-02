import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import MonthPickerButton from '../MonthPickerButton';
import { currentMonthVn } from '../dashboardData';

describe('MonthPickerButton', () => {
  it('renders a single full button trigger and opens the custom calendar popover when clicked', () => {
    const { container } = render(<MonthPickerButton value="2026-10" onChange={vi.fn()} />);

    expect(container.querySelector('input[type="month"]')).toBeNull();
    const trigger = screen.getByRole('button', { name: 'Tháng thống kê' });
    expect(trigger).toHaveTextContent('Tháng 10, 2026');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);

    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('dialog', { name: 'Lịch chọn tháng thống kê' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tháng 10 năm 2026' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('navigates years, picks a month, and closes the calendar dialog', () => {
    const onChange = vi.fn();
    render(<MonthPickerButton value="2026-10" maxMonth="2026-11" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Tháng thống kê' }));

    // Next year disabled because maxMonth is in 2026, while December 2026 is disabled as past maxMonth
    expect(screen.getByRole('button', { name: 'Năm sau' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Tháng 12 năm 2026' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Năm trước' }));
    expect(screen.getByText('2025')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tháng 5 năm 2025' }));
    expect(onChange).toHaveBeenCalledWith('2025-05');
    expect(screen.queryByRole('dialog', { name: 'Lịch chọn tháng thống kê' })).not.toBeInTheDocument();
  });

  it('supports jumping to current month and closing via Escape or outside click', () => {
    const onChange = vi.fn();
    render(
      <div>
        <div data-testid="outside">Outside</div>
        <MonthPickerButton value="2025-08" onChange={onChange} />
      </div>
    );

    const trigger = screen.getByRole('button', { name: 'Tháng thống kê' });
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(trigger);
    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Tháng hiện tại' }));
    expect(onChange).toHaveBeenCalledWith(currentMonthVn());
  });

  it('handles invalid value fallback, right alignment, next year button, close button, and maxMonth before today', () => {
    const onChange = vi.fn();
    render(
      <MonthPickerButton value="" maxMonth="2025-05" align="right" onChange={onChange} />
    );

    const trigger = screen.getByRole('button', { name: 'Tháng thống kê' });
    // Toggle open & close via trigger click
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Lịch chọn tháng thống kê' });
    expect(dialog.parentElement).toBe(document.body);
    expect(dialog.style.position).toBe('fixed');
    expect(screen.getByRole('button', { name: 'Tháng hiện tại' })).toBeDisabled();

    // Inside click and non-Escape key do not close
    fireEvent.mouseDown(dialog);
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(dialog).toBeInTheDocument();

    // Close via trigger toggle
    fireEvent.click(trigger);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Open again with malformed value and advance year after going back
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Năm trước' }));
    fireEvent.click(screen.getByRole('button', { name: 'Năm trước' }));
    const nextYearBtn = screen.getByRole('button', { name: 'Năm sau' });
    expect(nextYearBtn).not.toBeDisabled();
    fireEvent.click(nextYearBtn);

    // Close via footer "Đóng" button
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('falls back gracefully when value is malformed string', () => {
    render(<MonthPickerButton value="not-a-month" onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Tháng thống kê' })).toBeInTheDocument();
  });
});
