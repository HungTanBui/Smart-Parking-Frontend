import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import QuarterPickerButton from '../QuarterPickerButton';

describe('QuarterPickerButton', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens quarter popover, steps years, disables future quarters, and selects a quarter', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-05-10T03:00:00Z')); // 2026-Q2 in Vietnam time

    const onChange = vi.fn();
    render(
      <QuarterPickerButton
        value="2026-Q2"
        maxQuarter="2026-Q2"
        onChange={onChange}
      />
    );

    const trigger = screen.getByRole('button', { name: 'Quý thống kê' });
    expect(trigger).toHaveTextContent('Quý 2, 2026');
    fireEvent.click(trigger);

    expect(screen.getByRole('dialog', { name: 'Lịch chọn quý thống kê' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Quý 3 năm 2026' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Quý 4 năm 2026' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Năm sau' })).toBeDisabled();

    // Navigate to previous year where all 4 quarters are allowed
    fireEvent.click(screen.getByRole('button', { name: 'Năm trước' }));
    expect(screen.getByRole('button', { name: 'Quý 4 năm 2025' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Quý 4 năm 2025' }));

    expect(onChange).toHaveBeenCalledWith('2025-Q4');
    expect(screen.queryByRole('dialog', { name: 'Lịch chọn quý thống kê' })).not.toBeInTheDocument();

    // Re-open and jump back to current quarter
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Quý hiện tại' }));
    expect(onChange).toHaveBeenLastCalledWith('2026-Q2');
  });
});
