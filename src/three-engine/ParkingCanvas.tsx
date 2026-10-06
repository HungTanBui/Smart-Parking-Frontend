import React, { useEffect, useRef } from 'react';
// @ts-ignore
import { createBuildingViewer } from './building/createBuildingViewer.js';

interface ParkingCanvasProps {
  lotId?: string;
  floorId?: string;
  className?: string;
}

export const ParkingCanvas: React.FC<ParkingCanvasProps> = ({ lotId, className = '' }) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const viewer = createBuildingViewer(containerRef.current);

    return () => {
      viewer?.dispose?.();
    };
  }, [lotId]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full min-h-[400px] overflow-hidden ${className}`}
    />
  );
};

export default ParkingCanvas;
