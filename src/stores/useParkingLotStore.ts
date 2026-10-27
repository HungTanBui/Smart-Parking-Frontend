import { create } from 'zustand';

// Quản lý activeLotId, activeFloorId, activeSpotId
interface ParkingLotState {
  activeLotId: string | null;
  activeLotName: string | null;
  activeLotCode: string | null;
  activeLotAddress: string | null;
  activeFloorId: string | null;
  activeSpotId: string | null;
  setActiveLotId: (lotId: string | null) => void;
  setActiveFloorId: (floorId: string | null) => void;
  setActiveSpotId: (spotId: string | null) => void;
  setActiveLot: (lot: { id: string; name?: string; code?: string; address?: string } | null) => void;
}

export const useParkingLotStore = create<ParkingLotState>((set) => ({
  activeLotId: null,
  activeLotName: null,
  activeLotCode: null,
  activeLotAddress: null,
  activeFloorId: null,
  activeSpotId: null,
  setActiveLotId: (lotId) => set({ activeLotId: lotId }),
  setActiveFloorId: (floorId) => set({ activeFloorId: floorId }),
  setActiveSpotId: (spotId) => set({ activeSpotId: spotId }),
  setActiveLot: (lot) =>
    set({
      activeLotId: lot ? lot.id : null,
      activeLotName: lot?.name ?? null,
      activeLotCode: lot?.code ?? null,
      activeLotAddress: lot?.address ?? null,
    }),
}));
