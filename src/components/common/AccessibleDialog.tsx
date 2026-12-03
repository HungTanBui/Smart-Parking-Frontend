import React from 'react';
import { useModalA11y } from '@/hooks/useModalA11y';

interface AccessibleDialogProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'role'> {
  label: string;
  onClose: () => void;
}

/** Dialog panel with role, focus-in, Tab trap, Esc and focus return; the caller supplies backdrop and styling. */
export const AccessibleDialog: React.FC<AccessibleDialogProps> = ({ label, onClose, children, ...rest }) => {
  const ref = useModalA11y<HTMLDivElement>(onClose);
  return (
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} {...rest}>
      {children}
    </div>
  );
};
