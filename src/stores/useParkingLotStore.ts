import { create } from 'zustand';

const REMEMBERED_LOT_STORAGE_KEY = 'spacein_remembered_lot_path';

function readStoredRememberedLotPath(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(REMEMBERED_LOT_STORAGE_KEY);
    return raw && raw.startsWith('/lots/') ? raw : null;
  } catch {
    return null;
  }
}

function writeStoredRememberedLotPath(path: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (path && path.startsWith('/lots/')) {
      window.sessionStorage.setItem(REMEMBERED_LOT_STORAGE_KEY, path);
    } else {
      window.sessionStorage.removeItem(REMEMBERED_LOT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
}

// Quản lý activeLotId, activeFloorId, activeSpotId và đường dẫn bãi đang xem
interface ParkingLotState {
  activeLotId: string | null;
  activeLotName: string | null;
  activeLotCode: string | null;
  activeLotAddress: string | null;
  activeFloorId: string | null;
  activeSpotId: string | null;
  rememberedLotPath: string | null;
  setActiveLotId: (lotId: string | null) => void;
  setActiveFloorId: (floorId: string | null) => void;
  setActiveSpotId: (spotId: string | null) => void;
  setActiveLot: (lot: { id: string; name?: string; code?: string; address?: string } | null) => void;
  setRememberedLotPath: (path: string | null) => void;
}

export const useParkingLotStore = create<ParkingLotState>((set) => ({
  activeLotId: null,
  activeLotName: null,
  activeLotCode: null,
  activeLotAddress: null,
  activeFloorId: null,
  activeSpotId: null,
  rememberedLotPath: readStoredRememberedLotPath(),
  setActiveLotId: (lotId) =>
    set((state) => ({
      activeLotId: lotId,
      ...(lotId !== state.activeLotId ? { activeFloorId: null, activeSpotId: null } : {}),
    })),
  setActiveFloorId: (floorId) => set({ activeFloorId: floorId }),
  setActiveSpotId: (spotId) => set({ activeSpotId: spotId }),
  setActiveLot: (lot) =>
    set((state) => ({
      activeLotId: lot ? lot.id : null,
      activeLotName: lot?.name ?? null,
      activeLotCode: lot?.code ?? null,
      activeLotAddress: lot?.address ?? null,
      ...(lot?.id !== state.activeLotId ? { activeFloorId: null, activeSpotId: null } : {}),
    })),
  setRememberedLotPath: (path) => {
    const normalized = path && path.startsWith('/lots/') ? path : null;
    writeStoredRememberedLotPath(normalized);
    set({ rememberedLotPath: normalized });
  },
}));
