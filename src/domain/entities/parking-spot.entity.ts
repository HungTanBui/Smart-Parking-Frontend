// Ô đỗ (SpotId, LotId, FloorId, Vector3, Status)
export interface ParkingSpot {
  spotId: string;
  lotId: string;
  floorId: string;
  position: {
    x: number;
    y: number;
    z: number;
  };
  status: string;
}
