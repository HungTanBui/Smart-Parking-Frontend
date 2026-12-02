import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ParkingSpotService,
  STATUS_ENUM_TO_STRING,
  normalizeSlotStatus,
  normalizeSlotType,
  ParkingSlotApiDto,
} from '../parking-spot.service';
import { ApiError, parkingApiClient } from '../apiClient';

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
      expect(normalizeSlotStatus('UNKNOWN_STATUS')).toBe('available');
      expect(normalizeSlotStatus(null)).toBe('available');
      expect(normalizeSlotStatus({} as unknown as string)).toBe('available');

      expect(normalizeSlotType('EV')).toBe('ev');
      expect(normalizeSlotType('ev')).toBe('ev');
      expect(normalizeSlotType(3)).toBe('ev');
      expect(normalizeSlotType('Standard')).toBe('car');
      expect(normalizeSlotType(0)).toBe('car');
      expect(normalizeSlotType(null)).toBe('car');
      expect(normalizeSlotType(undefined)).toBe('car');
      expect(normalizeSlotType({} as unknown as string)).toBe('car');
      // Legacy removed slot types normalize safely to Standard ('car')
      expect(normalizeSlotType('Handicap')).toBe('car');
      expect(normalizeSlotType('VIP')).toBe('car');
      expect(normalizeSlotType('SubscriptionOnly')).toBe('car');
      expect(normalizeSlotType(1)).toBe('car');
      expect(normalizeSlotType(2)).toBe('car');
      expect(normalizeSlotType(4)).toBe('car');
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
      expect(global.fetch).toHaveBeenCalledWith(expect.stringMatching(/\/slots$/), expect.anything());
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
        expect.stringContaining('/slots/floor-number/2'),
        expect.anything()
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

    it('should query slots by lotId with and without floorNumber', async () => {
      const getSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: [{ id: 's4', slotCode: 'C-01', status: 0 }],
      } as any);

      await ParkingSpotService.getSlots(null, 'lot-99');
      expect(getSpy).toHaveBeenNthCalledWith(1, '/slots?lotId=lot-99');

      await ParkingSpotService.getSlots(3, 'lot-99');
      expect(getSpy).toHaveBeenNthCalledWith(2, '/slots?floor=3&lotId=lot-99');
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

    it('should query with lotId and deduplicate concurrent in-flight requests', async () => {
      const mockFacility = { id: 'lot-dup', code: 'LOT-DUP', name: 'Dup Lot' };
      let resolveFetch!: (v: any) => void;
      const fetchSpy = vi.fn().mockImplementation(
        () =>
          new Promise((r) => {
            resolveFetch = r;
          })
      );
      global.fetch = fetchSpy;

      const p1 = ParkingSpotService.getFacilityInfo('lot-dup');
      const p2 = ParkingSpotService.getFacilityInfo(' LOT-DUP ');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy).toHaveBeenCalledWith(expect.stringContaining('/slots/facility-info?lotId=lot-dup'));

      resolveFetch({
        ok: true,
        json: async () => ({ success: true, data: mockFacility }),
      });
      const [r1, r2] = await Promise.all([p1, p2]);
      expect(r1).toEqual(mockFacility);
      expect(r2).toEqual(mockFacility);
    });
  });

  describe('ParkingSpotService.getBatchFacilityInfo', () => {
    it('should fetch multiple lots in a single batch call and map aliases cleanly', async () => {
      const lots = [
        { id: 'g-1', code: 'bai-xe-nguyen-hue', name: 'Bãi A', availableSlots: 10 },
        { id: 'g-2', code: 'lot-outdoor', name: 'Bãi B', availableSlots: 20 },
      ];
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: lots }),
      });

      const res = await ParkingSpotService.getBatchFacilityInfo(['lot-central', 'lot-outdoor', 'lot-central']);

      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/slots/facility-info/batch?lotIds=')
      );
      expect(res['lot-central']).toEqual(lots[0]);
      expect(res['lot-outdoor']).toEqual(lots[1]);
    });

    it('should fall back to single getFacilityInfo calls when batch endpoint fails', async () => {
      global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 500 });
      const singleSpy = vi
        .spyOn(ParkingSpotService, 'getFacilityInfo')
        .mockResolvedValue({ id: 'g-1', code: 'lot-outdoor', name: 'Fallback' } as any);

      try {
        const res = await ParkingSpotService.getBatchFacilityInfo(['lot-outdoor']);
        expect(singleSpy).toHaveBeenCalledWith('lot-outdoor', undefined);
        expect(res['lot-outdoor']?.name).toBe('Fallback');
      } finally {
        singleSpy.mockRestore();
      }
    });
  });

  describe('ParkingSpotService.updateSlotStatus', () => {
    it('should PATCH through the authenticated client with status and plate number only', async () => {
      // Arrange
      const mockResult = { success: true, message: 'Status updated' };
      const patchSpy = vi.spyOn(parkingApiClient, 'patch').mockResolvedValue(mockResult as any);

      // Act
      const result = await ParkingSpotService.updateSlotStatus('A-01', 2, '29A-123.45', { lotId: 'lot-1' });

      // Assert
      expect(patchSpy).toHaveBeenCalledWith('/slots/A-01/status?lotId=lot-1', {
        status: 2,
        plateNumber: '29A-123.45',
      });
      expect(result).toEqual(mockResult);
    });

    it('should propagate errors instead of swallowing them', async () => {
      vi.spyOn(parkingApiClient, 'patch').mockRejectedValue(new ApiError('Không có quyền', 403));
      await expect(ParkingSpotService.updateSlotStatus('A-01', 2)).rejects.toThrow('Không có quyền');
    });

    it('should include reason when provided without lotId', async () => {
      const patchSpy = vi.spyOn(parkingApiClient, 'patch').mockResolvedValue({ success: true } as any);
      await ParkingSpotService.updateSlotStatus('B-02', 3, undefined, { reason: 'Bảo trì' });
      expect(patchSpy).toHaveBeenCalledWith('/slots/B-02/status', {
        status: 3,
        plateNumber: undefined,
        reason: 'Bảo trì',
      });
    });
  });
});
