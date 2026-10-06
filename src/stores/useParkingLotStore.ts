import { create } from 'zustand';

// Quản lý activeLotId, activeFloorId, activeSpotId
interface ParkingLotState {
  activeLotId: string | null;
  activeFloorId: string | null;
  activeSpotId: string | null;
  setActiveLotId: (lotId: string | null) => void;
  setActiveFloorId: (floorId: string | null) => void;
  setActiveSpotId: (spotId: string | null) => void;
}

export const useParkingLotStore = create<ParkingLotState>((set) => ({
  activeLotId: null,
  activeFloorId: null,
  activeSpotId: null,
  setActiveLotId: (lotId) => set({ activeLotId: lotId }),
  setActiveFloorId: (floorId) => set({ activeFloorId: floorId }),
  setActiveSpotId: (spotId) => set({ activeSpotId: spotId }),
}));
