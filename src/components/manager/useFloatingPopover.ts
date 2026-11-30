import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface FloatingPopoverStyle {
  position: 'fixed';
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  zIndex: number;
}

export interface UseFloatingPopoverOptions {
  popoverWidth: number;
  estimatedHeight: number;
  align?: 'left' | 'right';
  onOpen?: () => void;
}

/**
 * Shared responsive floating popover hook for picker buttons (Month / Year).
 * Measures the trigger's viewport rect to flip above when space below is tight,
 * clamps horizontally inside the viewport, and handles outside clicks + Escape cleanly.
 */
export function useFloatingPopover({
  popoverWidth,
  estimatedHeight,
  align = 'left',
  onOpen,
}: UseFloatingPopoverOptions) {
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<FloatingPopoverStyle | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const computeStyle = useCallback((): FloatingPopoverStyle | null => {
    const trigger = triggerRef.current;
    if (!trigger) return null;

    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    const margin = 12;
    const gap = 6;

    const effectiveWidth = Math.min(popoverWidth, Math.max(200, vw - margin * 2));
    const idealLeft = align === 'right' ? rect.right - effectiveWidth : rect.left;
    const left = Math.max(margin, Math.min(idealLeft, vw - effectiveWidth - margin));

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const actualHeight = popoverRef.current?.offsetHeight || estimatedHeight;
    const openAbove = spaceBelow < actualHeight + gap && spaceAbove > spaceBelow;

    if (openAbove) {
      return {
        position: 'fixed',
        bottom: Math.max(margin, vh - rect.top + gap),
        left,
        width: effectiveWidth,
        maxHeight: Math.max(180, spaceAbove - gap),
        zIndex: 60,
      };
    }

    return {
      position: 'fixed',
      top: Math.max(margin, rect.bottom + gap),
      left,
      width: effectiveWidth,
      maxHeight: Math.max(180, spaceBelow - gap),
      zIndex: 60,
    };
  }, [align, estimatedHeight, popoverWidth]);

  const updatePosition = useCallback(() => {
    const nextStyle = computeStyle();
    if (nextStyle) setStyle(nextStyle);
  }, [computeStyle]);

  useLayoutEffect(() => {
    if (!open) return;
    const frameId = window.requestAnimationFrame(updatePosition);
    return () => window.cancelAnimationFrame(frameId);
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || popoverRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const onViewportChange = () => updatePosition();

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, updatePosition]);

  const toggleOpen = () => {
    const next = !open;
    if (next) {
      setStyle(computeStyle());
      onOpen?.();
    } else {
      setStyle(null);
    }
    setOpen(next);
  };

  const closeAndFocusTrigger = () => {
    setStyle(null);
    setOpen(false);
    triggerRef.current?.focus();
  };

  return {
    open,
    setOpen,
    style,
    rootRef,
    triggerRef,
    popoverRef,
    toggleOpen,
    closeAndFocusTrigger,
  };
}
