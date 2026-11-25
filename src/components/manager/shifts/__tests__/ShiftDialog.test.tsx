import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ShiftDialog } from '../ShiftDialog';

describe('ShiftDialog', () => {
  it('focuses its close button, closes from escape and backdrop, and restores focus', () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    const onClose = vi.fn();
    const view = render(
      <ShiftDialog title="Details" onClose={onClose} footer="Footer">
        Content
      </ShiftDialog>,
    );
    expect(screen.getByRole('dialog', { name: 'Details' })).toHaveTextContent('Content');
    expect(screen.getByRole('button', { name: 'Đóng' })).toHaveFocus();
    fireEvent.click(screen.getByText('Content'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByRole('presentation'));
    expect(onClose).toHaveBeenCalledTimes(2);
    view.unmount();
    expect(opener).toHaveFocus();
    opener.remove();
  });
  it('prevents closing while busy', () => {
    const onClose = vi.fn();
    render(
      <ShiftDialog title="Saving" onClose={onClose} busy size="lg">
        Content
      </ShiftDialog>,
    );
    expect(screen.getByRole('button', { name: 'Đóng' })).toBeDisabled();
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByRole('presentation'));
    expect(onClose).not.toHaveBeenCalled();
  });
});
