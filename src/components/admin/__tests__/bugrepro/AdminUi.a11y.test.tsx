// BugRepro A11Y-10: ConfirmDialog (used for the staff "plate mismatch" prompt) is not a managed modal.
//   No initial focus, focus is not trapped, Esc does not close -> AdminUi.tsx:168 (owner: nguyenhongduy1122-ui)
//   Staff usage: StaffCheckInOutPage.tsx:815.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { ConfirmDialog } from '../../AdminUi';

const setup = () => {
  const onClose = vi.fn();
  render(
    <div>
      <button type="button">Outside trigger</button>
      <ConfirmDialog
        title="Biển số không khớp"
        message="Biển số ra khác biển số vào. Vẫn cho xe ra?"
        confirmLabel="Vẫn cho xe ra"
        danger
        onConfirm={vi.fn()}
        onClose={onClose}
      />
    </div>
  );
  return { onClose, dialog: screen.getByRole('dialog') };
};

describe('[BugRepro][A11Y-10] ConfirmDialog focus management', () => {
  it('moves focus into the dialog when it opens', () => {
    const { dialog } = setup();
    expect(dialog.contains(document.activeElement), 'A11Y-10: no initial focus inside dialog').toBe(true);
  });

  it('closes on Escape', () => {
    const { onClose } = setup();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(onClose, 'A11Y-10: Esc does not close the dialog').toHaveBeenCalled();
  });

  it('keeps Tab focus trapped inside the dialog (wraps from the last control to the first)', () => {
    const { dialog } = setup();
    const controls = Array.from(dialog.querySelectorAll<HTMLElement>('button'));
    const last = controls[controls.length - 1];
    last.focus();
    // jsdom has no sequential navigation: a trap must handle Tab itself and call preventDefault().
    const notPrevented = fireEvent.keyDown(last, { key: 'Tab' });
    expect(notPrevented, 'A11Y-10: Tab from the last control is not intercepted, focus escapes the dialog').toBe(false);
    expect(dialog.contains(document.activeElement)).toBe(true);
  });
});
