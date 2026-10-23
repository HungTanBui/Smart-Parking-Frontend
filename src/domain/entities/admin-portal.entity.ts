/**
 * Domain Entities & Types for Admin Portal & Digital Twin Studio
 * SPACEIN Smart Parking System
 */

export interface AdminParkingLot {
  id: string;
  code: string;
  name: string;
  address: string;
  district: string;
  city: string;
  lat: number;
  lng: number;
  status: 'active' | 'busy' | 'maintenance' | 'closed' | 'inactive';
  totalCapacity: number;
  occupiedSlots: number;
  availableSlots: number;
  reservedSlots: number;
  maintenanceSlots: number;
  unavailableSlots?: number;
  floorsCount: number;
  floors: {
    id: string;
    floorNumber: number;
    name: string;
    totalSlots: number;
    availableSlots: number;
    occupiedSlots: number;
  }[];
  vehicleBreakdown: {
    car: { total: number; occupied: number };
    motorbike: { total: number; occupied: number };
    evCharging: { total: number; occupied: number };
    handicap: { total: number; occupied: number };
  };
  pricing: {
    hourlyCar: number;
    hourlyMotorbike: number;
    overnightCar: number;
    overnightMotorbike: number;
    peakMultiplier: number;
    gracePeriodMinutes: number;
  };
  gatesCount: number;
  camerasCount: number;
  todayRevenue: number;
  todayCheckins: number;
  lastUpdated: string;
}

export interface AdminLprLog {
  id: string;
  timestamp: string;
  licensePlate: string;
  lotId: string;
  lotName: string;
  lane: string;
  direction: 'in' | 'out';
  vehicleType: 'car' | 'motorbike' | 'ev';
  lprConfidence: number;
  barrierStatus: 'auto_opened' | 'manual_override' | 'blocked';
  fee?: number;
  driverName?: string;
  snapshotUrl?: string;
}

export interface AdminAlert {
  id: string;
  type: 'warning' | 'error' | 'info';
  title: string;
  message: string;
  lotName: string;
  timestamp: string;
  resolved: boolean;
}

export const DEFAULT_ADMIN_LOT: AdminParkingLot = {
  id: '',
  code: '',
  name: '',
  address: '',
  district: '',
  city: '',
  lat: 0,
  lng: 0,
  status: 'inactive',
  totalCapacity: 0,
  occupiedSlots: 0,
  availableSlots: 0,
  reservedSlots: 0,
  maintenanceSlots: 0,
  floorsCount: 0,
  floors: [],
  vehicleBreakdown: {
    car: { total: 0, occupied: 0 },
    motorbike: { total: 0, occupied: 0 },
    evCharging: { total: 0, occupied: 0 },
    handicap: { total: 0, occupied: 0 },
  },
  pricing: {
    hourlyCar: 0,
    hourlyMotorbike: 0,
    overnightCar: 0,
    overnightMotorbike: 0,
    peakMultiplier: 1.0,
    gracePeriodMinutes: 0,
  },
  gatesCount: 0,
  camerasCount: 0,
  todayRevenue: 0,
  todayCheckins: 0,
  lastUpdated: '',
};

export type LotOperationalState = 'available' | 'maintenance' | 'unavailable';
export type LotOccupancyStatus = 'free' | 'occupied' | 'registered';

export interface LayoutGridSpot {
  id: string;
  code: string;
  row: number;
  col: number;
  type: 'car' | 'motorbike' | 'ev' | 'handicap';
  status: 'available' | 'occupied' | 'reserved' | 'maintenance' | 'unavailable';
  lotState?: LotOperationalState;
  lotStatus?: LotOccupancyStatus;
  pendingState?: LotOperationalState | null;
  plateNumber?: string;
  sensorId?: string;
  cameraId?: string;
  width?: number;
  height?: number;
  orientation?: 'horizontal' | 'vertical';
  slotNumber?: number;
  zoneCode?: string;
  zoneName?: string;
  physicalRow?: string;
  position?: { x: number; y: number; z: number };
  positionX?: number;
  positionY?: number;
  positionZ?: number;
  rotationY?: number;
  isNearElevator?: boolean;
  isVIP?: boolean;
  isHandicap?: boolean;
}

export interface PendingVehicleApproval {
  id: string;
  ownerName: string;
  phoneNumber: string;
  licensePlate: string;
  vehicleName: string;
  vehicleType: string;
  submittedAt: string;
  status: 'pending' | 'approved' | 'rejected';
  idCardNumberMasked: string;
  certificateUrl: string;
}

export interface StaffLotVehicle {
  id: string;
  licensePlate: string;
  vehicleType: string;
  lotName: string;
  spotCode: string;
  checkinTime: string;
  duration: string;
  currentFee: number;
  paymentStatus: 'paid_autopay' | 'unpaid' | 'monthly_pass';
  lprConfidence: number;
  isOverstayed?: boolean;
}
