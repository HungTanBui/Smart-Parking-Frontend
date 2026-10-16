import { describe, it, expect, beforeEach } from 'vitest';
import { useParkingLotStore } from '../useParkingLotStore';

describe('useParkingLotStore', () => {
  beforeEach(() => {
    useParkingLotStore.setState({
      activeLotId: null,
      activeFloorId: null,
      activeSpotId: null,
    });
  });

  it('should initialize with null ids', () => {
    // Arrange & Act
    const state = useParkingLotStore.getState();

    // Assert
    expect(state.activeLotId).toBeNull();
    expect(state.activeFloorId).toBeNull();
    expect(state.activeSpotId).toBeNull();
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
});
