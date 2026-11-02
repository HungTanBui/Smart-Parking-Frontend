import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ParkingSpotService,
  STATUS_ENUM_TO_STRING,
  normalizeSlotStatus,
  normalizeSlotType,
  ParkingSlotApiDto,
} from '../parking-spot.service';

describe('ParkingSpotService and status enum mappings', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('STATUS_ENUM_TO_STRING mapping', () => {
    it('should map numeric status enum to textual values', () => {
      // Arrange & Act & Assert
      expect(STATUS_ENUM_TO_STRING[0]).toBe('available');
      expect(STATUS_ENUM_TO_STRING[1]).toBe('reserved');
      expect(STATUS_ENUM_TO_STRING[2]).toBe('occupied');
      expect(STATUS_ENUM_TO_STRING[3]).toBe('maintenance');
    });

    it('should map string status enums to normalized lowercase values', () => {
      expect(STATUS_ENUM_TO_STRING['Available']).toBe('available');
      expect(STATUS_ENUM_TO_STRING['Occupied']).toBe('occupied');
      expect(STATUS_ENUM_TO_STRING['Reserved']).toBe('reserved');
      expect(STATUS_ENUM_TO_STRING['Maintenance']).toBe('maintenance');
      expect(STATUS_ENUM_TO_STRING['Unavailable']).toBe('unavailable');

      expect(normalizeSlotStatus('Occupied')).toBe('occupied');
      expect(normalizeSlotStatus(2)).toBe('occupied');
      expect(normalizeSlotStatus(null)).toBe('available');

      expect(normalizeSlotType('EV')).toBe('ev');
      expect(normalizeSlotType(3)).toBe('ev');
      expect(normalizeSlotType('Handicap')).toBe('handicap');
    });
  });

  describe('ParkingSpotService.getSlots', () => {
    it('should fetch slots for all floors when floorNumber is not provided', async () => {
      // Arrange
      const mockSlots: Partial<ParkingSlotApiDto>[] = [
        { id: 's1', slotCode: 'A-01', status: 0 },
        { id: 's2', slotCode: 'A-02', status: 2 },
      ];
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: mockSlots }),
      });

      // Act
      const result = await ParkingSpotService.getSlots();

      // Assert
      expect(global.fetch).toHaveBeenCalledWith(expect.stringMatching(/\/slots$/));
      expect(result).toEqual(mockSlots);
    });

    it('should fallback to empty array when json.data is undefined', async () => {
      // Arrange
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true }),
      });

      // Act
      const result = await ParkingSpotService.getSlots();

      // Assert
      expect(result).toEqual([]);
    });

    it('should fetch slots for a specific floor when floorNumber is provided', async () => {
      // Arrange
      const mockSlots: Partial<ParkingSlotApiDto>[] = [{ id: 's3', slotCode: 'B-01', status: 1 }];
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: mockSlots }),
      });

      // Act
      const result = await ParkingSpotService.getSlots(2);

      // Assert
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/slots/floor-number/2')
      );
      expect(result).toHaveLength(1);
    });

    it('should return empty array if response is not ok', async () => {
      // Arrange
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
      });

      // Act
      const result = await ParkingSpotService.getSlots(99);

      // Assert
      expect(result).toEqual([]);
    });

    it('should return empty array when network error occurs', async () => {
      // Arrange
      global.fetch = vi.fn().mockRejectedValue(new Error('Network offline'));

      // Act
      const result = await ParkingSpotService.getSlots();

      // Assert
      expect(result).toEqual([]);
    });
  });

  describe('ParkingSpotService.getFacilityInfo', () => {
    it('should return facility info on successful response', async () => {
      // Arrange
      const mockFacility = {
        id: 'lot-1',
        code: 'LOT-01',
        name: 'SpaceIn Landmark',
        totalFloors: 3,
        totalCapacity: 150,
      };
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: mockFacility }),
      });

      // Act
      const result = await ParkingSpotService.getFacilityInfo();

      // Assert
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/slots/facility-info')
      );
      expect(result).toEqual(mockFacility);
    });

    it('should return null when facility info json.data is undefined', async () => {
      // Arrange
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true }),
      });

      // Act
      const result = await ParkingSpotService.getFacilityInfo();

      // Assert
      expect(result).toBeNull();
    });

    it('should return null when response is not ok', async () => {
      // Arrange
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
      });

      // Act
      const result = await ParkingSpotService.getFacilityInfo();

      // Assert
      expect(result).toBeNull();
    });

    it('should return null when fetch throws an error', async () => {
      // Arrange
      global.fetch = vi.fn().mockRejectedValue(new Error('DNS Failure'));

      // Act
      const result = await ParkingSpotService.getFacilityInfo();

      // Assert
      expect(result).toBeNull();
    });
  });

  describe('ParkingSpotService.updateSlotStatus', () => {
    it('should send PATCH request with status and plate number', async () => {
      // Arrange
      const mockResult = { success: true, message: 'Status updated' };
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockResult,
      });

      // Act
      const result = await ParkingSpotService.updateSlotStatus('A-01', 2, '29A-123.45');

      // Assert
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/slots/A-01/status'),
        expect.objectContaining({
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 2, plateNumber: '29A-123.45' }),
        })
      );
      expect(result).toEqual(mockResult);
    });
  });
});
