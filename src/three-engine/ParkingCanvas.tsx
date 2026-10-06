import React, { useEffect, useRef } from 'react';
// @ts-ignore
import { createBuildingViewer } from './building/createBuildingViewer.js';
// @ts-ignore
import { bus } from './building/core/EventBus.js';

interface ParkingCanvasProps {
  lotId?: string;
  floorId?: number | null;
  theme?: 'dark' | 'light';
  ui?: 'standalone' | 'embedded';
  className?: string;
  onSlotSelect?: (slot: any) => void;
}

export const ParkingCanvas: React.FC<ParkingCanvasProps> = ({
  lotId,
  floorId,
  theme = 'dark',
  ui = 'embedded',
  className = '',
  onSlotSelect,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<any>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const viewer = createBuildingViewer(containerRef.current, {
      theme,
      ui,
    });
    viewerRef.current = viewer;

    const unsubSlot = bus.on('slot:selected', (slot: any) => {
      onSlotSelect?.(slot);
    });

    return () => {
      unsubSlot?.();
      viewer?.dispose?.();
      viewerRef.current = null;
    };
  }, [lotId, ui]);

  // Update theme dynamically without recreating the 3D scene
  useEffect(() => {
    if (viewerRef.current) {
      viewerRef.current.setTheme(theme);
    }
  }, [theme]);

  // Floor isolation synchronization
  useEffect(() => {
    if (floorId !== undefined) {
      bus.emit('ui:isolate-floor', floorId);
    }
  }, [floorId]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full min-h-[400px] overflow-hidden ${className}`}
    />
  );
};

export default ParkingCanvas;
