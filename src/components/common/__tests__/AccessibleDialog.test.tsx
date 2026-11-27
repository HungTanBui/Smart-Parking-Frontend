import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AccessibleDialog } from '../AccessibleDialog';

describe('AccessibleDialog', () => {
  it('renders dialog with aria-label, children, extra attributes, and closes on Escape', () => {
    const onClose = vi.fn();
    render(
      <AccessibleDialog label="Chi tiết vé" onClose={onClose} data-testid="custom-dialog" className="p-4">
        <button type="button">Đóng</button>
      </AccessibleDialog>
    );

    const dialog = screen.getByRole('dialog', { name: 'Chi tiết vé' });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('data-testid', 'custom-dialog');
    expect(dialog).toHaveClass('p-4');
    expect(screen.getByRole('button', { name: 'Đóng' })).toBeInTheDocument();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
