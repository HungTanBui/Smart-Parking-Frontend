import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import OwnershipConflictModal from '../OwnershipConflictModal';

describe('OwnershipConflictModal', () => {
  it('returns null when closed', () => {
    const { container } = render(
      <OwnershipConflictModal isOpen={false} onClose={vi.fn()} plate="51H-123.45" />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('displays conflict guidance, plate fallback, and closes via buttons or backdrop click', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <OwnershipConflictModal isOpen onClose={onClose} plate="51H-123.45" />
    );

    expect(screen.getByText('Xung đột quyền sở hữu phương tiện')).toBeInTheDocument();
    expect(screen.getAllByText('51H-123.45')).toHaveLength(2);
    expect(screen.getByText('1900 6868')).toBeInTheDocument();
    expect(screen.getByText('support@spacein.vn')).toBeInTheDocument();

    // Clicking inside dialog content does not close
    fireEvent.click(screen.getByText('Xung đột quyền sở hữu phương tiện'));
    expect(onClose).not.toHaveBeenCalled();

    // Clicking backdrop closes
    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).toHaveBeenCalledTimes(1);

    // Header close button and primary CTA close
    fireEvent.click(screen.getByLabelText('Đóng hộp thoại xung đột quyền sở hữu'));
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'Đã hiểu' }));
    expect(onClose).toHaveBeenCalledTimes(3);

    // Empty plate falls back to em-dash
    rerender(<OwnershipConflictModal isOpen onClose={onClose} plate="" />);
    expect(screen.getAllByText('—')).toHaveLength(2);
  });
});
