import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ActionBar } from '../ActionBar';

describe('ActionBar (Check-in / Check-out Confirm Button)', () => {
  it('renders check-in confirm button with gray color styling and calls onConfirm when clicked', () => {
    const handleConfirm = vi.fn();
    const handleCancel = vi.fn();

    render(
      <ActionBar
        mode="checkin"
        uiState="success"
        canConfirm={true}
        isSubmitting={false}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    );

    const button = screen.getByRole('button', { name: /Xác nhận Check-in/i });
    expect(button).toBeDefined();
    expect(button.className).toContain('bg-slate-600');
    expect(button.className).toContain('dark:bg-slate-700');
    expect(button.className).toContain('text-white');

    fireEvent.click(button);
    expect(handleConfirm).toHaveBeenCalledTimes(1);
  });

  it('renders check-out confirm button with gray color styling in checkout mode', () => {
    render(
      <ActionBar
        mode="checkout"
        uiState="success"
        canConfirm={true}
        isSubmitting={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    const button = screen.getByRole('button', { name: /Xác nhận Check-out/i });
    expect(button).toBeDefined();
    expect(button.className).toContain('bg-slate-600');
    expect(button.className).toContain('dark:bg-slate-700');
  });

  it('disables the confirm button when uiState is empty or canConfirm is false', () => {
    const { rerender } = render(
      <ActionBar
        mode="checkin"
        uiState="empty"
        canConfirm={false}
        isSubmitting={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    const button = screen.getByRole('button', { name: /Xác nhận Check-in/i });
    expect(button).toBeDisabled();

    rerender(
      <ActionBar
        mode="checkin"
        uiState="processing"
        canConfirm={true}
        isSubmitting={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(button).toBeDisabled();

    rerender(
      <ActionBar
        mode="checkin"
        uiState="success"
        canConfirm={true}
        isSubmitting={true}
        confirmLabelOverride="Cho phép vào sớm"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: /Đang lưu.../i })).toBeDisabled();

    rerender(
      <ActionBar
        mode="checkin"
        uiState="success"
        canConfirm={true}
        isSubmitting={false}
        confirmLabelOverride="Cho phép vào sớm"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: /Cho phép vào sớm/i })).toBeEnabled();
  });
});
