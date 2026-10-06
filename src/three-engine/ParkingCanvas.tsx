import React from 'react';

// Nhận prop `lotId` & `floorId` để render 3D
interface ParkingCanvasProps {
  lotId?: string;
  floorId?: string;
}

export const ParkingCanvas: React.FC<ParkingCanvasProps> = ({ lotId, floorId }) => {
  return (
    <div className="w-full h-full min-h-[400px]">
      {/* TODO: Mount Three.js Canvas */}
    </div>
  );
};

export default ParkingCanvas;
