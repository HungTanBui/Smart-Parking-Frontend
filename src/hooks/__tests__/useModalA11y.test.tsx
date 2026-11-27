import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, renderHook, fireEvent } from '@testing-library/react';
import { useModalA11y } from '../useModalA11y';

function DialogHarness({
  onClose,
  empty = false,
}: {
  onClose: () => void;
  empty?: boolean;
}) {
  const ref = useModalA11y<HTMLDivElement>(onClose);
  return (
    <div ref={ref} role="dialog" tabIndex={-1} data-testid="dialog">
      {!empty && (
        <>
          <button data-testid="first">First</button>
          <input data-testid="middle" />
          <button data-testid="last">Last</button>
        </>
      )}
    </div>
  );
}

describe('useModalA11y', () => {
  it('handles unattached ref safely', () => {
    const { result } = renderHook(() => useModalA11y(vi.fn()));
    expect(result.current.current).toBeNull();
  });

  it('focuses first element on mount, traps Tab/Shift+Tab, handles Escape with latest callback, and restores opener focus', () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    expect(document.activeElement).toBe(opener);

    const onClose1 = vi.fn();
    const onClose2 = vi.fn();
    const { getByTestId, rerender, unmount } = render(<DialogHarness onClose={onClose1} />);

    const dialog = getByTestId('dialog');
    const first = getByTestId('first');
    const middle = getByTestId('middle');
    const last = getByTestId('last');

    expect(document.activeElement).toBe(first);

    // Shift+Tab from first wraps to last
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Tab from last wraps to first
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: false });
    expect(document.activeElement).toBe(first);

    // Tab on middle element does not intercept
    middle.focus();
    const midTab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    dialog.dispatchEvent(midTab);
    expect(midTab.defaultPrevented).toBe(false);

    // Unrelated key is ignored
    fireEvent.keyDown(dialog, { key: 'Enter' });
    expect(onClose1).not.toHaveBeenCalled();

    // Update onClose prop without stealing focus, then press Escape
    rerender(<DialogHarness onClose={onClose2} />);
    expect(document.activeElement).toBe(middle);
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(onClose1).not.toHaveBeenCalled();
    expect(onClose2).toHaveBeenCalledTimes(1);

    // Unmount restores focus to opener
    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it('focuses dialog container and blocks Tab when no focusable children exist', () => {
    const { getByTestId } = render(<DialogHarness onClose={vi.fn()} empty />);
    const dialog = getByTestId('dialog');
    expect(document.activeElement).toBe(dialog);

    const tabEvt = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    dialog.dispatchEvent(tabEvt);
    expect(tabEvt.defaultPrevented).toBe(true);
  });
});
