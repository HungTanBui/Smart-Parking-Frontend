import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNonPassiveWheelZoom } from '@/hooks/useNonPassiveWheelZoom';

interface Point {
  x: number;
  y: number;
}

interface UseMapPanZoomOptions {
  /** Key whose change resets zoom back to 100% and clears pan offset. */
  resetKey?: string;
}

const ZERO_POINT: Point = { x: 0, y: 0 };
const DRAG_CLICK_THRESHOLD_PX = 8;

/**
 * Shared 2D SVG map pan & zoom controller.
 *
 * Updates the DOM `transform` directly during active mouse/touch drags so
 * panning runs smoothly on the compositor without triggering 60fps React
 * re-renders across hundreds of SVG slot nodes, committing React state once on
 * drag end and isolating mouse wheel zoom inside the map container.
 */
export function useMapPanZoom(options: UseMapPanZoomOptions = {}) {
  const { resetKey } = options;

  const containerRef = useRef<HTMLDivElement>(null);
  const transformRef = useRef<HTMLDivElement>(null);

  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [panOffset, setPanOffset] = useState<Point>(ZERO_POINT);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [prevResetKey, setPrevResetKey] = useState<string | undefined>(resetKey);

  const zoomRef = useRef<number>(1.0);
  const livePanRef = useRef<Point>(ZERO_POINT);
  const isDraggingRef = useRef<boolean>(false);
  const dragStartRef = useRef<Point>(ZERO_POINT);
  const dragDistanceRef = useRef<number>(0);
  const touchStartRef = useRef<Point | null>(null);
  const endWindowDragRef = useRef<(() => void) | null>(null);

  if (resetKey !== prevResetKey) {
    setPrevResetKey(resetKey);
    setZoomLevel(1.0);
    setPanOffset(ZERO_POINT);
    setIsDragging(false);
  }

  const endWindowListeners = useCallback(() => {
    if (endWindowDragRef.current) {
      endWindowDragRef.current();
      endWindowDragRef.current = null;
    }
  }, []);

  const clearPanningAttr = useCallback(() => {
    transformRef.current?.removeAttribute('data-panning');
  }, []);

  useEffect(() => {
    if (resetKey === undefined) return;
    endWindowListeners();
    zoomRef.current = 1.0;
    livePanRef.current = ZERO_POINT;
    isDraggingRef.current = false;
    dragDistanceRef.current = 0;
    touchStartRef.current = null;
    clearPanningAttr();
  }, [resetKey, clearPanningAttr, endWindowListeners]);

  const applyLiveTransform = useCallback((x: number, y: number, zoom: number, suppressSvg: boolean) => {
    livePanRef.current = { x, y };
    const el = transformRef.current;
    if (!el) return;
    el.style.transition = 'none';
    el.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
    if (suppressSvg) {
      el.setAttribute('data-panning', 'true');
    } else {
      el.removeAttribute('data-panning');
    }
  }, []);

  const handleZoomIn = useCallback(() => {
    const next = Math.min(Number((zoomRef.current + 0.25).toFixed(2)), 3.0);
    if (next === zoomRef.current) return;
    zoomRef.current = next;
    if (isDraggingRef.current || touchStartRef.current !== null) {
      const committed = livePanRef.current;
      setPanOffset((prev) =>
        prev.x === committed.x && prev.y === committed.y ? prev : { x: committed.x, y: committed.y }
      );
    }
    setZoomLevel(next);
  }, []);

  const handleZoomOut = useCallback(() => {
    const next = Math.max(Number((zoomRef.current - 0.25).toFixed(2)), 1.0);
    zoomRef.current = next;
    if (next <= 1.0) {
      endWindowListeners();
      livePanRef.current = ZERO_POINT;
      dragDistanceRef.current = 0;
      isDraggingRef.current = false;
      touchStartRef.current = null;
      clearPanningAttr();
      setIsDragging(false);
      setPanOffset(ZERO_POINT);
    } else if (isDraggingRef.current || touchStartRef.current !== null) {
      const committed = livePanRef.current;
      setPanOffset((prev) =>
        prev.x === committed.x && prev.y === committed.y ? prev : { x: committed.x, y: committed.y }
      );
    }
    setZoomLevel(next);
  }, [clearPanningAttr, endWindowListeners]);

  const handleResetZoom = useCallback(() => {
    endWindowListeners();
    zoomRef.current = 1.0;
    livePanRef.current = ZERO_POINT;
    dragDistanceRef.current = 0;
    isDraggingRef.current = false;
    touchStartRef.current = null;
    clearPanningAttr();
    setIsDragging(false);
    setZoomLevel(1.0);
    setPanOffset(ZERO_POINT);
  }, [clearPanningAttr, endWindowListeners]);

  useNonPassiveWheelZoom(containerRef, {
    onZoomIn: handleZoomIn,
    onZoomOut: handleZoomOut,
  });

  const finishDrag = useCallback(() => {
    endWindowListeners();
    const wasDragging = isDraggingRef.current || touchStartRef.current !== null;
    isDraggingRef.current = false;
    touchStartRef.current = null;
    clearPanningAttr();
    if (!wasDragging) return;
    setIsDragging(false);
    const committed = livePanRef.current;
    setPanOffset((prev) =>
      prev.x === committed.x && prev.y === committed.y ? prev : { x: committed.x, y: committed.y }
    );
  }, [clearPanningAttr, endWindowListeners]);

  useEffect(() => endWindowListeners, [endWindowListeners]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      dragDistanceRef.current = 0;
      if (e.button !== 0 || e.shiftKey || zoomRef.current <= 1.0) return;
      if ((e.target as HTMLElement).closest('button')) return;

      endWindowListeners();
      isDraggingRef.current = true;
      dragStartRef.current = {
        x: e.clientX - livePanRef.current.x,
        y: e.clientY - livePanRef.current.y,
      };
      setIsDragging(true);

      const onWindowEnd = () => finishDrag();
      window.addEventListener('mouseup', onWindowEnd);
      window.addEventListener('blur', onWindowEnd);
      endWindowDragRef.current = () => {
        window.removeEventListener('mouseup', onWindowEnd);
        window.removeEventListener('blur', onWindowEnd);
      };
    },
    [endWindowListeners, finishDrag]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDraggingRef.current || zoomRef.current <= 1.0) return;
      const nextX = e.clientX - dragStartRef.current.x;
      const nextY = e.clientY - dragStartRef.current.y;
      dragDistanceRef.current +=
        Math.abs(nextX - livePanRef.current.x) + Math.abs(nextY - livePanRef.current.y);
      applyLiveTransform(nextX, nextY, zoomRef.current, dragDistanceRef.current > 3);
    },
    [applyLiveTransform]
  );

  const handleMouseUp = useCallback(() => {
    finishDrag();
  }, [finishDrag]);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    dragDistanceRef.current = 0;
    if (zoomRef.current <= 1.0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.touches.length === 1) {
      touchStartRef.current = {
        x: e.touches[0].clientX - livePanRef.current.x,
        y: e.touches[0].clientY - livePanRef.current.y,
      };
      setIsDragging(true);
    }
  }, []);

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (!touchStartRef.current || e.touches.length !== 1 || zoomRef.current <= 1.0) return;
      const nextX = e.touches[0].clientX - touchStartRef.current.x;
      const nextY = e.touches[0].clientY - touchStartRef.current.y;
      dragDistanceRef.current +=
        Math.abs(nextX - livePanRef.current.x) + Math.abs(nextY - livePanRef.current.y);
      applyLiveTransform(nextX, nextY, zoomRef.current, dragDistanceRef.current > 3);
    },
    [applyLiveTransform]
  );

  const handleTouchEnd = useCallback(() => {
    finishDrag();
  }, [finishDrag]);

  const shouldIgnoreDragClick = useCallback(() => dragDistanceRef.current > DRAG_CLICK_THRESHOLD_PX, []);

  const transformStyle: React.CSSProperties = {
    transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel})`,
    transformOrigin: 'center center',
    transition: isDragging ? 'none' : 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)',
    willChange: zoomLevel > 1.0 ? 'transform' : 'auto',
  };

  const cursorStyle = zoomLevel > 1.0 ? (isDragging ? 'grabbing' : 'grab') : 'default';

  return {
    containerRef,
    transformRef,
    zoomLevel,
    panOffset,
    isDragging,
    transformStyle,
    cursorStyle,
    handleZoomIn,
    handleZoomOut,
    handleResetZoom,
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    shouldIgnoreDragClick,
  };
}

