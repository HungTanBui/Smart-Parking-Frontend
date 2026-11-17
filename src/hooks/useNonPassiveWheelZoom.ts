import { RefObject, useEffect, useRef } from 'react';

interface UseNonPassiveWheelZoomOptions {
  onZoomIn: () => void;
  onZoomOut: () => void;
}

/**
 * Attaches a non-passive DOM `wheel` listener to a 2D map container so mouse
 * wheel scrolling zooms only the map and never scrolls the surrounding page.
 */
export function useNonPassiveWheelZoom<T extends HTMLElement>(
  containerRef: RefObject<T | null>,
  { onZoomIn, onZoomOut }: UseNonPassiveWheelZoomOptions,
) {
  const callbacksRef = useRef({ onZoomIn, onZoomOut });

  useEffect(() => {
    callbacksRef.current = { onZoomIn, onZoomOut };
  }, [onZoomIn, onZoomOut]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleNativeWheel = (e: WheelEvent) => {
      // Non-passive listener allows blocking page/parent scroll even at min/max zoom.
      if (e.cancelable) {
        e.preventDefault();
      }
      e.stopPropagation();

      if (e.deltaY === 0) return;
      if (e.deltaY < 0) {
        callbacksRef.current.onZoomIn();
      } else {
        callbacksRef.current.onZoomOut();
      }
    };

    el.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleNativeWheel);
    };
  }, [containerRef]);
}
