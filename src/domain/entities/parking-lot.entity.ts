// Bãi đỗ xe (Id, Name, GPS, TotalCapacity, LayoutUrl)
export interface ParkingLot {
  id: string;
  name: string;
  gps: {
    latitude: number;
    longitude: number;
  };
  totalCapacity: number;
  layoutUrl?: string;
}
