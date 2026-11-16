import { describe, it, expect, beforeEach } from 'vitest';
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
});
