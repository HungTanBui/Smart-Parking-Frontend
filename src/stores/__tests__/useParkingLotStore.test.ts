import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useParkingLotStore } from '../useParkingLotStore';

describe('useParkingLotStore', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    useParkingLotStore.setState({
      activeLotId: null,
      activeFloorId: null,
      activeSpotId: null,
      rememberedLotPath: null,
    });
  });

  it('should initialize with null ids', () => {
    // Arrange & Act
    const state = useParkingLotStore.getState();

    // Assert
    expect(state.activeLotId).toBeNull();
    expect(state.activeFloorId).toBeNull();
    expect(state.activeSpotId).toBeNull();
    expect(state.rememberedLotPath).toBeNull();
  });

  it('should update activeLotId, activeFloorId, and activeSpotId', () => {
    // Arrange
    const lotId = 'lot-landmark-72';
    const floorId = 'floor-b2';
    const spotId = 'spot-b2-45';

    // Act
    useParkingLotStore.getState().setActiveLotId(lotId);
    useParkingLotStore.getState().setActiveFloorId(floorId);
    useParkingLotStore.getState().setActiveSpotId(spotId);

    // Assert
    const state = useParkingLotStore.getState();
    expect(state.activeLotId).toBe(lotId);
    expect(state.activeFloorId).toBe(floorId);
    expect(state.activeSpotId).toBe(spotId);
  });

  it('remembers and clears selected lot routes in store and sessionStorage', () => {
    useParkingLotStore.getState().setRememberedLotPath('/lots/lot-outdoor?view=2d');
    expect(useParkingLotStore.getState().rememberedLotPath).toBe('/lots/lot-outdoor?view=2d');
    expect(window.sessionStorage.getItem('spacein_remembered_lot_path')).toBe('/lots/lot-outdoor?view=2d');

    // Non-lot paths are ignored
    useParkingLotStore.getState().setRememberedLotPath('/booking');
    expect(useParkingLotStore.getState().rememberedLotPath).toBeNull();
    expect(window.sessionStorage.getItem('spacein_remembered_lot_path')).toBeNull();
  });

  it('keeps floor/spot when setting same lotId and updates full lot metadata via setActiveLot', () => {
    const store = useParkingLotStore.getState();
    store.setActiveLot({ id: 'lot-1', name: 'Bãi A', code: 'LOT-A', address: '123 Đường A' });
    store.setActiveFloorId('fl-1');
    store.setActiveSpotId('sp-1');

    // Same lotId preserves activeFloorId/activeSpotId
    useParkingLotStore.getState().setActiveLotId('lot-1');
    expect(useParkingLotStore.getState().activeFloorId).toBe('fl-1');
    expect(useParkingLotStore.getState().activeSpotId).toBe('sp-1');

    // Same lot in setActiveLot preserves floor/spot and defaults optional metadata to null
    useParkingLotStore.getState().setActiveLot({ id: 'lot-1' });
    expect(useParkingLotStore.getState().activeFloorId).toBe('fl-1');
    expect(useParkingLotStore.getState().activeLotName).toBeNull();

    // Clearing lot resets everything
    useParkingLotStore.getState().setActiveLot(null);
    expect(useParkingLotStore.getState().activeLotId).toBeNull();
    expect(useParkingLotStore.getState().activeFloorId).toBeNull();
  });

  it('handles storage errors and SSR environment gracefully', async () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => useParkingLotStore.getState().setRememberedLotPath('/lots/lot-a')).not.toThrow();
    setItemSpy.mockRestore();

    const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.resetModules();
    const reloaded = await import('../useParkingLotStore');
    expect(reloaded.useParkingLotStore.getState().rememberedLotPath).toBeNull();
    getItemSpy.mockRestore();

    vi.stubGlobal('window', undefined);
    vi.resetModules();
    const ssrStore = await import('../useParkingLotStore');
    expect(ssrStore.useParkingLotStore.getState().rememberedLotPath).toBeNull();
    expect(() => ssrStore.useParkingLotStore.getState().setRememberedLotPath('/lots/lot-ssr')).not.toThrow();
    vi.unstubAllGlobals();
  });
});
