import React, { useRef } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, renderHook } from '@testing-library/react';
import { useNonPassiveWheelZoom } from '../useNonPassiveWheelZoom';

function WheelHarness({
  onZoomIn,
  onZoomOut,
}: {
  onZoomIn: () => void;
  onZoomOut: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useNonPassiveWheelZoom(ref, { onZoomIn, onZoomOut });
  return <div data-testid="wheel-box" ref={ref} />;
}

describe('useNonPassiveWheelZoom', () => {
  it('handles unattached containerRef safely', () => {
    const nullRef = { current: null };
    expect(() =>
      renderHook(() =>
        useNonPassiveWheelZoom(nullRef, { onZoomIn: vi.fn(), onZoomOut: vi.fn() })
      )
    ).not.toThrow();
  });

  it('intercepts wheel events non-passively, routes deltaY to zoom callbacks, and cleans up on unmount', () => {
    const onZoomIn1 = vi.fn();
    const onZoomOut1 = vi.fn();
    const onZoomIn2 = vi.fn();
    const onZoomOut2 = vi.fn();

    const { getByTestId, rerender, unmount } = render(
      <WheelHarness onZoomIn={onZoomIn1} onZoomOut={onZoomOut1} />
    );
    const box = getByTestId('wheel-box');

    const upEvent = new WheelEvent('wheel', { deltaY: -120, cancelable: true, bubbles: true });
    const preventSpy = vi.spyOn(upEvent, 'preventDefault');
    box.dispatchEvent(upEvent);
    expect(preventSpy).toHaveBeenCalled();
    expect(onZoomIn1).toHaveBeenCalledTimes(1);

    const zeroEvent = new WheelEvent('wheel', { deltaY: 0, cancelable: true });
    box.dispatchEvent(zeroEvent);
    expect(onZoomIn1).toHaveBeenCalledTimes(1);
    expect(onZoomOut1).not.toHaveBeenCalled();

    // Update callbacks and dispatch non-cancelable positive deltaY
    rerender(<WheelHarness onZoomIn={onZoomIn2} onZoomOut={onZoomOut2} />);
    const downEvent = new WheelEvent('wheel', { deltaY: 100, cancelable: false });
    box.dispatchEvent(downEvent);
    expect(onZoomOut2).toHaveBeenCalledTimes(1);

    unmount();
    box.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, cancelable: true }));
    expect(onZoomIn2).not.toHaveBeenCalled();
  });
});
