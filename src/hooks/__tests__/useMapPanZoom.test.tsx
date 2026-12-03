import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, renderHook, fireEvent, act } from '@testing-library/react';
import { useMapPanZoom } from '../useMapPanZoom';

function MapHarness({
  resetKey,
  onReady,
}: {
  resetKey?: string;
  onReady?: (api: ReturnType<typeof useMapPanZoom>) => void;
}) {
  const api = useMapPanZoom({ resetKey });
  onReady?.(api);
  return (
    <div
      data-testid="map-container"
      ref={api.containerRef}
      style={{ cursor: api.cursorStyle }}
      onMouseDown={api.handleMouseDown}
      onMouseMove={api.handleMouseMove}
      onMouseUp={api.handleMouseUp}
      onTouchStart={api.handleTouchStart}
      onTouchMove={api.handleTouchMove}
      onTouchEnd={api.handleTouchEnd}
    >
      <button data-testid="ctrl-btn" type="button">
        Control
      </button>
      <div data-testid="map-transform" ref={api.transformRef} style={api.transformStyle}>
        <span data-testid="slot-node">Slot A01</span>
      </div>
    </div>
  );
}

describe('useMapPanZoom', () => {
  it('supports zoom in up to 3.0x, zoom out back to 1.0x, and resetZoom', () => {
    let latest!: ReturnType<typeof useMapPanZoom>;
    const { getByTestId } = render(<MapHarness onReady={(api) => (latest = api)} />);
    const container = getByTestId('map-container');

    expect(latest.zoomLevel).toBe(1.0);
    expect(container.style.cursor).toBe('default');

    // Zoom in 9 steps -> clamps at 3.0
    act(() => {
      for (let i = 0; i < 9; i++) {
        latest.handleZoomIn();
      }
    });
    expect(latest.zoomLevel).toBe(3.0);
    expect(container.style.cursor).toBe('grab');

    // Step down once -> 2.75
    act(() => {
      latest.handleZoomOut();
    });
    expect(latest.zoomLevel).toBe(2.75);

    // Reset zoom -> 1.0
    act(() => {
      latest.handleResetZoom();
    });
    expect(latest.zoomLevel).toBe(1.0);
    expect(latest.panOffset).toEqual({ x: 0, y: 0 });
  });

  it('handles mouse drag panning, button exclusion, zoom-while-dragging, window blur, and drag-click threshold', () => {
    let latest!: ReturnType<typeof useMapPanZoom>;
    const { getByTestId, rerender } = render(
      <MapHarness resetKey="floor-1" onReady={(api) => (latest = api)} />
    );
    const container = getByTestId('map-container');
    const transformEl = getByTestId('map-transform');
    const ctrlBtn = getByTestId('ctrl-btn');

    // Mouse down at 1.0x zoom is ignored
    fireEvent.mouseDown(container, { button: 0, clientX: 50, clientY: 50 });
    expect(latest.isDragging).toBe(false);
    fireEvent.mouseMove(container, { clientX: 80, clientY: 80 });
    fireEvent.mouseUp(container);

    // Zoom in to 1.5x
    act(() => {
      latest.handleZoomIn();
      latest.handleZoomIn();
    });
    expect(latest.zoomLevel).toBe(1.5);

    // Right click or clicking inside a button is ignored
    fireEvent.mouseDown(container, { button: 2, clientX: 50, clientY: 50 });
    expect(latest.isDragging).toBe(false);
    fireEvent.mouseDown(ctrlBtn, { button: 0, clientX: 50, clientY: 50 });
    expect(latest.isDragging).toBe(false);

    // Start valid mouse drag: tiny move (<= 3px) then large move (> 8px)
    fireEvent.mouseDown(container, { button: 0, clientX: 100, clientY: 100 });
    expect(latest.isDragging).toBe(true);
    expect(container.style.cursor).toBe('grabbing');

    fireEvent.mouseMove(container, { clientX: 101, clientY: 101 });
    expect(transformEl.getAttribute('data-panning')).toBeNull();
    expect(latest.shouldIgnoreDragClick()).toBe(false);

    fireEvent.mouseMove(container, { clientX: 130, clientY: 120 });
    expect(transformEl.getAttribute('data-panning')).toBe('true');
    expect(latest.shouldIgnoreDragClick()).toBe(true);

    // Zoom in & out while actively dragging commits livePanRef
    act(() => {
      latest.handleZoomIn(); // 1.75, commits {30, 20}
      latest.handleZoomIn(); // 2.0, same pan {30, 20}
      latest.handleZoomOut(); // 1.75, still > 1.0 while dragging
    });
    expect(latest.panOffset).toEqual({ x: 30, y: 20 });

    fireEvent.mouseUp(container);
    expect(latest.isDragging).toBe(false);
    expect(transformEl.getAttribute('data-panning')).toBeNull();

    // Window blur ends active drag cleanly
    fireEvent.mouseDown(container, { button: 0, clientX: 100, clientY: 100 });
    expect(latest.isDragging).toBe(true);
    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(latest.isDragging).toBe(false);

    // Zooming all the way back to 1.0 resets panOffset
    act(() => {
      latest.handleZoomOut();
      latest.handleZoomOut();
      latest.handleZoomOut();
    });
    expect(latest.zoomLevel).toBe(1.0);
    expect(latest.panOffset).toEqual({ x: 0, y: 0 });

    // Changing resetKey resets zoom and pan immediately
    act(() => {
      latest.handleZoomIn();
    });
    expect(latest.zoomLevel).toBe(1.25);
    rerender(<MapHarness resetKey="floor-2" onReady={(api) => (latest = api)} />);
    expect(latest.zoomLevel).toBe(1.0);
    expect(latest.panOffset).toEqual({ x: 0, y: 0 });
  });

  it('handles single-touch panning and ignores multi-touch or unzoomed touches', () => {
    let latest!: ReturnType<typeof useMapPanZoom>;
    const { getByTestId } = render(<MapHarness onReady={(api) => (latest = api)} />);
    const container = getByTestId('map-container');
    const ctrlBtn = getByTestId('ctrl-btn');

    // Ignored at 1.0x zoom
    fireEvent.touchStart(container, { touches: [{ clientX: 10, clientY: 10 }] });
    expect(latest.isDragging).toBe(false);

    act(() => {
      latest.handleZoomIn();
    });

    // Ignored on control button and multi-touch
    fireEvent.touchStart(ctrlBtn, { touches: [{ clientX: 10, clientY: 10 }] });
    expect(latest.isDragging).toBe(false);
    fireEvent.touchStart(container, {
      touches: [
        { clientX: 10, clientY: 10 },
        { clientX: 20, clientY: 20 },
      ],
    });
    expect(latest.isDragging).toBe(false);

    // Valid single-touch drag: small move then larger move
    fireEvent.touchStart(container, { touches: [{ clientX: 50, clientY: 50 }] });
    expect(latest.isDragging).toBe(true);

    fireEvent.touchMove(container, { touches: [{ clientX: 51, clientY: 51 }] });
    fireEvent.touchMove(container, { touches: [{ clientX: 75, clientY: 65 }] });
    // Multi-touch move ignored mid-gesture
    fireEvent.touchMove(container, {
      touches: [
        { clientX: 80, clientY: 80 },
        { clientX: 90, clientY: 90 },
      ],
    });
    fireEvent.touchEnd(container);

    expect(latest.isDragging).toBe(false);
    expect(latest.panOffset).toEqual({ x: 25, y: 15 });
  });

  it('safely handles drag moves when transformRef is not attached to a DOM node', () => {
    const { result } = renderHook(() => useMapPanZoom());
    act(() => {
      result.current.handleZoomIn();
    });
    const fakeTarget = document.createElement('div');
    act(() => {
      result.current.handleMouseDown({
        button: 0,
        clientX: 10,
        clientY: 10,
        target: fakeTarget,
      } as unknown as React.MouseEvent);
      result.current.handleMouseMove({
        clientX: 30,
        clientY: 30,
      } as unknown as React.MouseEvent);
      result.current.handleMouseUp();
    });
    expect(result.current.panOffset).toEqual({ x: 20, y: 20 });
  });

  it('ignores Shift + drag mouseDown when zoomed in so box selection does not pan', () => {
    let latest!: ReturnType<typeof useMapPanZoom>;
    const { getByTestId } = render(<MapHarness onReady={(api) => (latest = api)} />);
    const container = getByTestId('map-container');

    act(() => {
      latest.handleZoomIn();
    });

    fireEvent.mouseDown(container, { button: 0, shiftKey: true, clientX: 50, clientY: 50 });
    expect(latest.isDragging).toBe(false);
    fireEvent.mouseMove(container, { clientX: 120, clientY: 130 });
    fireEvent.mouseUp(container);
    expect(latest.panOffset).toEqual({ x: 0, y: 0 });
  });
});
