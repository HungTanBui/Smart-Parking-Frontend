import { describe, it, expect } from 'vitest';
import { ParkingLotService } from '../parking-lot.service';

describe('ParkingLotService', () => {
  it('getNearbyLots should return an empty array by default', async () => {
    // Arrange
    const params = { lat: 21.0285, lng: 105.8542, query: 'Landmark' };

    // Act
    const result = await ParkingLotService.getNearbyLots(params);

    // Assert
    expect(result).toEqual([]);
  });

  it('getLotById should return null by default', async () => {
    // Arrange
    const lotId = 'lot-123';

    // Act
    const result = await ParkingLotService.getLotById(lotId);

    // Assert
    expect(result).toBeNull();
  });
});
