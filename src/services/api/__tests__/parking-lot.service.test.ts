import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  ParkingLotService,
  parkingLotAdminService,
  toLotRequestBody,
  buildLotListQuery,
} from '../parking-lot.service';
import { parkingApiClient } from '../apiClient';

describe('ParkingLotService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('Parking Lots Endpoints', () => {
    it('getParkingLots should query /parking-lots with parameters and return paginated data', async () => {
      const mockResult = {
        items: [
          {
            id: 'lot-1',
            code: 'bai-xe-nguyen-hue',
            name: 'Bãi xe Nguyễn Huệ',
            address: '68A Nguyễn Huệ',
            latitude: 10.774512,
            longitude: 106.703418,
            status: 'Open',
            isActive: true,
            is24Hours: true,
            isCovered: true,
            totalFloors: 4,
            totalCapacity: 401,
            width: 86,
            depth: 42,
            floorHeight: 3.8,
          },
        ],
        page: 1,
        pageSize: 20,
        totalCount: 1,
        totalPages: 1,
      };

      const getSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValue({
        success: true,
        message: 'Success',
        data: mockResult,
      });

      const res = await ParkingLotService.getParkingLots({
        search: 'Nguyễn Huệ',
        status: 'Open',
        includeInactive: true,
        page: 1,
        pageSize: 20,
      });

      expect(getSpy).toHaveBeenCalledWith(
        '/parking-lots?search=Nguy%E1%BB%85n+Hu%E1%BB%87&status=Open&includeInactive=true&page=1&pageSize=20'
      );
      expect(res.items.length).toBe(1);
      expect(res.items[0].code).toBe('bai-xe-nguyen-hue');
    });

    it('getMyLots reads the lot owner list and throws by default on errors; getManagedLot the owner view of one lot', async () => {
      const getSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValue({ success: true, message: '', data: { items: [], page: 1, pageSize: 50, totalCount: 0, totalPages: 0 } });

      await ParkingLotService.getMyLots();
      expect(getSpy).toHaveBeenCalledWith('/manager/parking-lots?pageSize=50');

      getSpy.mockRejectedValueOnce(new Error('503 Unavailable'));
      await expect(ParkingLotService.getMyLots()).rejects.toThrow('503 Unavailable');

      getSpy.mockRejectedValueOnce(new Error('503 Unavailable'));
      expect((await ParkingLotService.getMyLots(undefined, { throwOnError: false })).items).toEqual([]);

      await ParkingLotService.getManagedLot('lot-1');
      expect(getSpy).toHaveBeenLastCalledWith('/manager/parking-lots/lot-1');
    });

    it('getLotStaff reads the manager staff route and throws backend errors', async () => {
      const getSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({ success: true, message: '', data: { lotId: 'lot-1', staff: [], directoryAvailable: true } });

      const staff = await ParkingLotService.getLotStaff('lot-1');
      expect(getSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/staff');
      expect(staff.staff).toEqual([]);

      getSpy.mockRejectedValueOnce(new Error('Không tìm thấy bãi đỗ.'));
      await expect(ParkingLotService.getLotStaff('lot-2')).rejects.toThrow('Không tìm thấy bãi đỗ.');
    });

    it('calls the manager staff assignment routes', async () => {
      const getSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({ success: true, message: '', data: [{ staffUserId: 's1', fullName: 'An', phoneNumber: null }] });
      const postSpy = vi.spyOn(parkingApiClient, 'post').mockResolvedValueOnce({ success: true, message: '', data: { staffUserId: 's1' } as any });
      const patchSpy = vi.spyOn(parkingApiClient, 'patch').mockResolvedValueOnce({ success: true, message: '', data: null as any });
      const deleteSpy = vi.spyOn(parkingApiClient, 'delete').mockResolvedValueOnce(null as any);

      expect(await ParkingLotService.getAvailableStaff()).toHaveLength(1);
      expect(getSpy).toHaveBeenCalledWith('/manager/staff/available');
      expect((await ParkingLotService.assignLotStaff('lot-1', 's1', 'Ca sáng'))?.staffUserId).toBe('s1');
      expect(postSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/staff', { staffUserId: 's1', note: 'Ca sáng' });
      expect(await ParkingLotService.updateLotStaffNote('lot-1', 's1', null)).toBeNull();
      expect(patchSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/staff/s1', { note: null });
      await ParkingLotService.unassignLotStaff('lot-1', 's1');
      expect(deleteSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/staff/s1');

      getSpy.mockResolvedValueOnce({ success: true, message: '', data: null as any });
      expect(await ParkingLotService.getAvailableStaff()).toEqual([]);
      postSpy.mockRejectedValueOnce(new Error('Nhân viên này đang trực ở một bãi khác.'));
      await expect(ParkingLotService.assignLotStaff('lot-1', 's1', null)).rejects.toThrow('đang trực ở một bãi khác');
    });

    it('getDashboard sends the date range and throws backend errors', async () => {
      const getSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({ success: true, message: '', data: { lotId: 'lot-1' } });

      const d = await ParkingLotService.getDashboard('lot-1', '2026-10-01', '2026-10-07');
      expect(getSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/dashboard?from=2026-10-01&to=2026-10-07');
      expect(d?.lotId).toBe('lot-1');

      getSpy.mockRejectedValueOnce(new Error('Khoảng thống kê tối đa 92 ngày.'));
      await expect(ParkingLotService.getDashboard('lot-1', '2026-01-01', '2026-10-07')).rejects.toThrow('Khoảng thống kê tối đa 92 ngày.');
    });

    it('getLotById should query /parking-lots/:id and return lot detail', async () => {
      const mockLot = {
        id: 'lot-1',
        code: 'bai-xe-nguyen-hue',
        name: 'Bãi xe Nguyễn Huệ',
        address: '68A Nguyễn Huệ',
        latitude: 10.774512,
        longitude: 106.703418,
        status: 'Open',
        isActive: true,
        is24Hours: true,
        isCovered: true,
        totalFloors: 4,
        totalCapacity: 401,
        width: 86,
        depth: 42,
        floorHeight: 3.8,
      };

      vi.spyOn(parkingApiClient, 'get').mockResolvedValue({
        success: true,
        message: 'Success',
        data: mockLot,
      });

      const result = await ParkingLotService.getLotById('lot-1');
      expect(result?.code).toBe('bai-xe-nguyen-hue');
    });

    it('createLot should call POST /parking-lots with payload', async () => {
      const postSpy = vi.spyOn(parkingApiClient, 'post').mockResolvedValue({
        success: true,
        message: 'Tạo bãi đỗ thành công.',
        data: { id: 'new-lot-id', name: 'Bãi xe Lê Lợi' } as any,
      });

      const newLot = await ParkingLotService.createLot({
        code: 'bai-xe-le-loi',
        name: 'Bãi xe Lê Lợi',
        address: '120 Lê Lợi',
        latitude: 10.7721,
        longitude: 106.6983,
        is24Hours: true,
        isCovered: true,
      });

      expect(postSpy).toHaveBeenCalledWith('/admin/parking-lots', expect.objectContaining({ name: 'Bãi xe Lê Lợi' }));
      expect(newLot?.id).toBe('new-lot-id');
    });

    it('updateLot should call PUT /parking-lots/:id', async () => {
      const putSpy = vi.spyOn(parkingApiClient, 'put').mockResolvedValue({
        success: true,
        message: 'Cập nhật bãi đỗ thành công.',
        data: { id: 'lot-1', name: 'Bãi xe Mới' } as any,
      });

      const res = await ParkingLotService.updateLot('lot-1', {
        name: 'Bãi xe Mới',
        address: '120 Lê Lợi',
        latitude: 10.7721,
        longitude: 106.6983,
      });

      expect(putSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1', expect.objectContaining({ name: 'Bãi xe Mới' }));
      expect(res?.name).toBe('Bãi xe Mới');
    });

    it('changeLotStatus should call PATCH /parking-lots/:id/status', async () => {
      const patchSpy = vi.spyOn(parkingApiClient, 'patch').mockResolvedValue({
        success: true,
        message: 'Đổi trạng thái bãi đỗ thành công.',
        data: { id: 'lot-1', status: 'Maintenance' } as any,
      });

      const res = await ParkingLotService.changeLotStatus('lot-1', 'Maintenance', 'Bảo trì PCCC');
      expect(patchSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/status', {
        status: 'Maintenance',
        reason: 'Bảo trì PCCC',
      });
      expect(res?.status).toBe('Maintenance');
    });

    it('deactivateLot and activateLot should call POST deactivate/activate', async () => {
      const postSpy = vi.spyOn(parkingApiClient, 'post').mockResolvedValue({
        success: true,
        message: 'Success',
        data: { id: 'lot-1', isActive: false } as any,
      });

      await ParkingLotService.deactivateLot('lot-1');
      expect(postSpy).toHaveBeenCalledWith('/admin/parking-lots/lot-1/deactivate');

      await ParkingLotService.activateLot('lot-1');
      expect(postSpy).toHaveBeenCalledWith('/admin/parking-lots/lot-1/activate');
    });
  });

  describe('Floors, Zones & Slots Endpoints', () => {
    it('getFloors and createFloor should work as expected', async () => {
      vi.spyOn(parkingApiClient, 'get').mockResolvedValue({
        success: true,
        message: 'Success',
        data: [{ id: 'f-1', floorNumber: 0, name: 'Tầng G', shortName: 'G', slotPrefix: 'G', elevation: 0, isRooftop: false }],
      });

      const floors = await ParkingLotService.getFloors('lot-1');
      expect(floors.length).toBe(1);
      expect(floors[0].slotPrefix).toBe('G');

      const postSpy = vi.spyOn(parkingApiClient, 'post').mockResolvedValue({
        success: true,
        message: 'Created',
        data: { id: 'f-2', floorNumber: 1, name: 'Tầng 1' } as any,
      });

      const newFloor = await ParkingLotService.createFloor('lot-1', {
        floorNumber: 1,
        name: 'Tầng 1',
        shortName: 'F1',
        slotPrefix: '1',
      });
      expect(postSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/floors', expect.any(Object));
      expect(newFloor?.id).toBe('f-2');
    });

    it('deleteFloor should call DELETE and return boolean', async () => {
      const deleteSpy = vi.spyOn(parkingApiClient, 'delete').mockResolvedValue({
        success: true,
        message: 'Đã xóa tầng.',
      });

      const ok = await ParkingLotService.deleteFloor('lot-1', 'f-1');
      expect(deleteSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/floors/f-1');
      expect(ok).toBe(true);
    });

    it('bulkCreateSlots should call POST bulk slots endpoint', async () => {
      const postSpy = vi.spyOn(parkingApiClient, 'post').mockResolvedValue({
        success: true,
        message: 'Đã tạo 2 ô đỗ.',
        data: {
          slots: [
            { id: 's-1', slotCode: 'G-A01', slotNumber: 1, status: 'Available', slotType: 'EV' },
            { id: 's-2', slotCode: 'G-A02', slotNumber: 2, status: 'Available', slotType: 'EV' },
          ],
          totalCapacity: 2,
        } as any,
      });

      const res = await ParkingLotService.bulkCreateSlots('lot-1', 'zone-1', {
        count: 2,
        startNumber: 1,
        slotType: 'EV',
      });

      expect(postSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/zones/zone-1/slots/bulk', {
        count: 2,
        startNumber: 1,
        slotType: 'EV',
      });
      expect(res?.slots.length).toBe(2);
      expect(res?.totalCapacity).toBe(2);
    });

    it('updateSlot and deleteSlot should work as expected', async () => {
      const putSpy = vi.spyOn(parkingApiClient, 'put').mockResolvedValue({
        success: true,
        message: 'Updated',
        data: { id: 's-1', isNearElevator: true } as any,
      });

      const updated = await ParkingLotService.updateSlot('lot-1', 's-1', { isNearElevator: true });
      expect(putSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/slots/s-1', { isNearElevator: true });
      expect(updated?.isNearElevator).toBe(true);

      const deleteSpy = vi.spyOn(parkingApiClient, 'delete').mockResolvedValue({ success: true, message: 'Deleted' });
      const deleted = await ParkingLotService.deleteSlot('lot-1', 's-1');
      expect(deleteSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/slots/s-1');
      expect(deleted).toBe(true);
    });
  });

  describe('Pricing Policy Endpoints', () => {
    it('getCurrentPricing and updatePricing should query and append pricing policies', async () => {
      vi.spyOn(parkingApiClient, 'get').mockResolvedValue({
        success: true,
        message: 'Success',
        data: {
          id: 'p-1',
          parkingLotId: 'lot-1',
          version: 1,
          effectiveFrom: '2026-10-19T08:00:00Z',
          hourlyPrice: 10000,
          firstBlockPrice: 30000,
          overnightFee: 50000,
        } as any,
      });

      const policy = await ParkingLotService.getCurrentPricing('lot-1');
      expect(policy?.hourlyPrice).toBe(10000);

      const putSpy = vi.spyOn(parkingApiClient, 'put').mockResolvedValue({
        success: true,
        message: 'Đã tạo phiên bản bảng giá mới.',
        data: {
          id: 'p-2',
          parkingLotId: 'lot-1',
          version: 2,
          hourlyPrice: 12000,
        } as any,
      });

      const updated = await ParkingLotService.updatePricing('lot-1', {
        hourlyPrice: 12000,
        firstBlockPrice: 35000,
      });

      expect(putSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/pricing', {
        hourlyPrice: 12000,
        firstBlockPrice: 35000,
      });
      expect(updated?.version).toBe(2);
    });
  });

  describe('Fallback behavior when network is down', () => {
    it('getNearbyLots should safely return empty array when backend throws', async () => {
      vi.spyOn(parkingApiClient, 'get').mockRejectedValue(new Error('Network error'));
      const result = await ParkingLotService.getNearbyLots({ query: 'Landmark' });
      expect(result).toEqual([]);
    });

    it('getLotById should safely return null when backend throws', async () => {
      vi.spyOn(parkingApiClient, 'get').mockRejectedValue(new Error('Network error'));
      const result = await ParkingLotService.getLotById('unknown-id');
      expect(result).toBeNull();
    });
  });

  describe('Lot Code to Guid Resolution (resolveLotId)', () => {
    beforeEach(() => {
      ParkingLotService.clearLotCodeCache();
    });

    it('returns valid GUID immediately without querying backend', async () => {
      const getSpy = vi.spyOn(parkingApiClient, 'get');
      const guid = '7ff6456d-4d25-4e80-84a0-5b4a4bf11659';
      const resolved = await ParkingLotService.resolveLotId(guid);
      expect(resolved).toBe(guid);
      expect(getSpy).not.toHaveBeenCalled();
    });

    it('resolves lot code (e.g. lot-outdoor) to its backend GUID and caches it', async () => {
      const outdoorGuid = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
      const getSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: [
          {
            id: outdoorGuid,
            code: 'lot-outdoor',
            name: 'Bãi xe ngoài trời B',
            address: '159 Đào Duy Anh, Phú Nhuận',
            status: 'Active',
            totalSlots: 60,
            availableSlots: 45,
          },
        ] as any,
      });

      const firstResolved = await ParkingLotService.resolveLotId('lot-outdoor');
      expect(firstResolved).toBe(outdoorGuid);
      expect(getSpy).toHaveBeenCalledTimes(1);

      // Second call uses in-memory cache without extra network request
      const secondResolved = await ParkingLotService.resolveLotId('lot-outdoor');
      expect(secondResolved).toBe(outdoorGuid);
      expect(getSpy).toHaveBeenCalledTimes(1);
    });

    it('resolves known lot code before calling getCurrentPricing', async () => {
      const outdoorGuid = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
      const getSpy = vi
        .spyOn(parkingApiClient, 'get')
        .mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: [
            {
              id: outdoorGuid,
              code: 'lot-outdoor',
              name: 'Bãi xe ngoài trời B',
              address: '159 Đào Duy Anh',
              status: 'Active',
              totalSlots: 60,
              availableSlots: 45,
            },
          ] as any,
        })
        .mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: {
            id: 'p-outdoor',
            parkingLotId: outdoorGuid,
            version: 1,
            effectiveFrom: '2026-10-19T08:00:00Z',
            hourlyPrice: 15000,
          } as any,
        });

      const policy = await ParkingLotService.getCurrentPricing('lot-outdoor');
      expect(policy?.hourlyPrice).toBe(15000);
      expect(getSpy).toHaveBeenNthCalledWith(2, `/parking-lots/${outdoorGuid}/pricing`);
    });

    it('throws clear Vietnamese error when lot code cannot be resolved to a GUID', async () => {
      vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: [],
      });

      await expect(ParkingLotService.resolveLotId('lot-unknown-code')).rejects.toThrow(
        /Không tìm thấy.*bãi đỗ xe/i
      );
    });
  });

  describe('Additional ParkingLotService query and error paths', () => {
    beforeEach(() => {
      ParkingLotService.clearLotCodeCache();
    });

    it('getParkingLots passes US-3.2 filters, omits status=all, handles null/throwOnError', async () => {
      const getSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: null as any,
      });

      const empty = await ParkingLotService.getParkingLots({
        status: 'all',
        userLat: 10.7,
        userLng: 106.7,
        radiusMeters: 2000,
        minPrice: 10000,
        maxPrice: 50000,
        hasAvailableSlots: true,
        hasEvCharging: false,
        sortBy: 'distance',
        sortOrder: 'asc',
      });
      expect(empty.items).toEqual([]);
      const calledUrl = String(getSpy.mock.calls[0][0]);
      expect(calledUrl).not.toContain('status=all');
      expect(calledUrl).toContain('userLat=10.7');
      expect(calledUrl).toContain('radiusMeters=2000');
      expect(calledUrl).toContain('hasEvCharging=false');
      expect(calledUrl).toContain('sortBy=distance');

      getSpy.mockRejectedValueOnce(new Error('500'));
      await expect(ParkingLotService.getParkingLots(undefined, { throwOnError: true })).rejects.toThrow('500');
    });

    it('resolveLotId rejects blank input and matches lot aliases by Vietnamese name', async () => {
      await expect(ParkingLotService.resolveLotId('   ')).rejects.toThrow(/Không tìm thấy/);

      const gA = '11111111-1111-1111-1111-111111111111';
      const gB = '22222222-2222-2222-2222-222222222222';
      const gC = '33333333-3333-3333-3333-333333333333';
      const gD = '44444444-4444-4444-4444-444444444444';
      vi.spyOn(parkingApiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: {
          items: [
            { id: gA, code: 'other-a', name: 'Bãi xe nhiều tầng A' },
            { id: gB, code: 'other-b', name: 'Bãi xe ngoài trời B' },
            { id: gC, code: 'other-c', name: 'Bãi xe ngầm C' },
            { id: gD, code: 'other-d', name: 'Bãi xe ngoài trời D' },
          ],
          page: 1,
          pageSize: 50,
          totalCount: 4,
          totalPages: 1,
        },
      } as any);

      expect(await ParkingLotService.resolveLotId('lot-a')).toBe(gA);
      expect(await ParkingLotService.resolveLotId('lot-b')).toBe(gB);
      expect(await ParkingLotService.resolveLotId('lot-c')).toBe(gC);
      expect(await ParkingLotService.resolveLotId('lot-d')).toBe(gD);
    });

    it('handles floors, zones, slots, pricing, dynamic-pricing, and saveLayout methods and fallbacks', async () => {
      const getSpy = vi.spyOn(parkingApiClient, 'get');
      const postSpy = vi.spyOn(parkingApiClient, 'post');
      const putSpy = vi.spyOn(parkingApiClient, 'put');
      const patchSpy = vi.spyOn(parkingApiClient, 'patch');
      const delSpy = vi.spyOn(parkingApiClient, 'delete');

      getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: [{ id: 'pf-1' }] } as any);
      expect(await ParkingLotService.getPublicFloors('lot/1')).toHaveLength(1);
      expect(getSpy).toHaveBeenLastCalledWith('/parking-lots/lot%2F1/floors');

      getSpy.mockRejectedValueOnce(new Error('fail'));
      expect(await ParkingLotService.getPublicFloors('lot-1')).toEqual([]);

      getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: { id: 'f-1' } } as any);
      expect((await ParkingLotService.getFloorById('lot-1', 'f-1'))?.id).toBe('f-1');

      putSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: { id: 'f-1', name: 'T1' } } as any);
      expect((await ParkingLotService.updateFloor('lot-1', 'f-1', { name: 'T1' } as any))?.name).toBe('T1');

      getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: [{ id: 'z-1' }] } as any);
      expect(await ParkingLotService.getZones('lot-1', 'f-1')).toHaveLength(1);

      getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: { id: 'z-1' } } as any);
      expect((await ParkingLotService.getZoneById('lot-1', 'z-1'))?.id).toBe('z-1');

      postSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: { id: 'z-2' } } as any);
      expect((await ParkingLotService.createZone('lot-1', 'f-1', { zoneCode: 'B' } as any))?.id).toBe('z-2');

      putSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: { id: 'z-2' } } as any);
      expect((await ParkingLotService.updateZone('lot-1', 'z-2', { zoneName: 'Khu B' } as any))?.id).toBe('z-2');

      delSpy.mockResolvedValueOnce({ success: true, message: 'OK' } as any);
      expect(await ParkingLotService.deleteZone('lot-1', 'z-2')).toBe(true);

      getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: [{ id: 's-1' }] } as any);
      expect(await ParkingLotService.getSlotsByZone('lot-1', 'z-1')).toHaveLength(1);

      getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: { id: 's-1' } } as any);
      expect((await ParkingLotService.getSlotById('lot-1', 's-1'))?.id).toBe('s-1');

      getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: { active: true, multiplier: 1.2 } } as any);
      expect((await ParkingLotService.getDynamicPricing('lot-1'))?.active).toBe(true);

      getSpy.mockRejectedValueOnce(new Error('err'));
      expect(await ParkingLotService.getDynamicPricing('lot-1')).toBeNull();

      getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: [{ version: 1 }] } as any);
      expect(await ParkingLotService.getPricingHistory('lot-1')).toHaveLength(1);

      getSpy.mockRejectedValueOnce(new Error('err'));
      expect(await ParkingLotService.getPricingHistory('lot-1')).toEqual([]);

      expect(await ParkingLotService.getCurrentPricing('   ')).toBeNull();

      postSpy.mockResolvedValueOnce({ success: true, message: 'OK' } as any);
      expect((await ParkingLotService.saveLayout('lot-1', 'f-1', { rows: [] })).success).toBe(true);

      postSpy.mockRejectedValueOnce(new Error('not implemented'));
      const layoutFail = await ParkingLotService.saveLayout('lot-1', 'f-1', {});
      expect(layoutFail.success).toBe(false);
      expect(layoutFail.isImplemented).toBe(false);

      // Catch fallbacks for remaining static methods
      postSpy.mockRejectedValue(new Error('fail'));
      patchSpy.mockRejectedValue(new Error('fail'));
      putSpy.mockRejectedValue(new Error('fail'));
      delSpy.mockRejectedValue(new Error('fail'));
      getSpy.mockRejectedValue(new Error('fail'));

      expect(await ParkingLotService.createLot({ name: 'X' })).toBeNull();
      expect(await ParkingLotService.changeLotStatus('lot-1', 'Closed')).toBeNull();
      expect(await ParkingLotService.deactivateLot('lot-1')).toBeNull();
      expect(await ParkingLotService.activateLot('lot-1')).toBeNull();
      expect(await ParkingLotService.getManagedLot('lot-1')).toBeNull();
      expect(await ParkingLotService.getFloors('lot-1')).toEqual([]);
      expect(await ParkingLotService.getFloorById('lot-1', 'f-1')).toBeNull();
      expect(await ParkingLotService.createFloor('lot-1', {} as any)).toBeNull();
      expect(await ParkingLotService.updateFloor('lot-1', 'f-1', {} as any)).toBeNull();
      expect(await ParkingLotService.deleteFloor('lot-1', 'f-1')).toBe(false);
      expect(await ParkingLotService.getZones('lot-1', 'f-1')).toEqual([]);
      expect(await ParkingLotService.getZoneById('lot-1', 'z-1')).toBeNull();
      expect(await ParkingLotService.createZone('lot-1', 'f-1', {} as any)).toBeNull();
      expect(await ParkingLotService.updateZone('lot-1', 'z-1', {} as any)).toBeNull();
      expect(await ParkingLotService.deleteZone('lot-1', 'z-1')).toBe(false);
      expect(await ParkingLotService.getSlotsByZone('lot-1', 'z-1')).toEqual([]);
      expect(await ParkingLotService.getSlotById('lot-1', 's-1')).toBeNull();
      expect(await ParkingLotService.bulkCreateSlots('lot-1', 'z-1', {} as any)).toBeNull();
      expect(await ParkingLotService.updateSlot('lot-1', 's-1', {} as any)).toBeNull();
      expect(await ParkingLotService.deleteSlot('lot-1', 's-1')).toBe(false);

      await expect(
        ParkingLotService.changeLotStatus('lot-1', 'Open', undefined, { throwOnError: true })
      ).rejects.toThrow('fail');
      await expect(
        ParkingLotService.updateSlot('lot-1', 's-1', {} as any, { throwOnError: true })
      ).rejects.toThrow('fail');
    });
  });

  describe('toLotRequestBody, buildLotListQuery, and parkingLotAdminService', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('toLotRequestBody trims strings, converts blanks to null, and clears times when 24h', () => {
      const baseValues = {
        code: '  LOT-01  ',
        name: '  Bãi Trung Tâm  ',
        address: '  12 Nguyễn Huệ  ',
        description: '   ',
        latitude: 10.77,
        longitude: 106.7,
        is24Hours: true,
        openTime: '06:00',
        closeTime: '22:00',
        contactPhone: '  ',
        isCovered: true,
        amenities: ['Camera' as const],
      };

      const createBody = toLotRequestBody(baseValues, true);
      expect(createBody).toMatchObject({
        code: 'LOT-01',
        name: 'Bãi Trung Tâm',
        address: '12 Nguyễn Huệ',
        description: null,
        openTime: null,
        closeTime: null,
        contactPhone: null,
        supportedVehicleTypes: ['Car'],
      });

      const updateBody = toLotRequestBody({ ...baseValues, is24Hours: false, openTime: ' 07:00 ', closeTime: ' 23:00 ' }, false);
      expect('code' in updateBody).toBe(false);
      expect(updateBody.openTime).toBe('07:00');
      expect(updateBody.closeTime).toBe('23:00');
    });

    it('buildLotListQuery constructs query string with defaults and filters', () => {
      expect(buildLotListQuery()).toBe('?page=1&pageSize=20');
      expect(
        buildLotListQuery({
          search: ' trung tâm ',
          status: 'Open',
          includeInactive: true,
          page: 2,
          pageSize: 10,
        })
      ).toBe('?search=trung+t%C3%A2m&status=Open&includeInactive=true&page=2&pageSize=10');
    });

    it('parkingLotAdminService calls admin/manager endpoints and unwraps data', async () => {
      const fetchMock = vi.fn().mockImplementation(async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, message: 'OK', data: { items: [], id: 'x' } }),
      }));
      vi.stubGlobal('fetch', fetchMock);

      await parkingLotAdminService.getAdminLots({ page: 2, search: 'A' });
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining('/admin/parking-lots?search=A&page=2&pageSize=20'),
        expect.objectContaining({ method: 'GET' })
      );

      await parkingLotAdminService.assignManager('lot/1', 'mgr-1');
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining('/admin/parking-lots/lot%2F1/manager'),
        expect.objectContaining({ method: 'PUT', body: JSON.stringify({ managerId: 'mgr-1' }) })
      );

      await parkingLotAdminService.getLots({ status: 'Closed' });
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining('/manager/parking-lots?status=Closed&page=1&pageSize=20'),
        expect.objectContaining({ method: 'GET' })
      );

      await parkingLotAdminService.getLot('lot-1');
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining('/manager/parking-lots/lot-1'),
        expect.objectContaining({ method: 'GET' })
      );

      await parkingLotAdminService.createLot({
        code: 'c1',
        name: 'Lot 1',
        address: 'Addr',
        latitude: 10,
        longitude: 106,
        is24Hours: true,
        isCovered: false,
        amenities: [],
      });
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining('/admin/parking-lots'),
        expect.objectContaining({ method: 'POST' })
      );

      await parkingLotAdminService.updateLot('lot-1', {
        name: 'Lot 1',
        address: 'Addr',
        latitude: 10,
        longitude: 106,
        is24Hours: true,
        isCovered: false,
        amenities: [],
      });
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining('/manager/parking-lots/lot-1'),
        expect.objectContaining({ method: 'PUT' })
      );

      await parkingLotAdminService.changeStatus('lot-1', 'Maintenance', '  ');
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining('/manager/parking-lots/lot-1/status'),
        expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ status: 'Maintenance', reason: null }) })
      );

      await parkingLotAdminService.deactivateLot('lot-1');
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining('/admin/parking-lots/lot-1/deactivate'),
        expect.objectContaining({ method: 'POST' })
      );

      await parkingLotAdminService.activateLot('lot-1');
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining('/admin/parking-lots/lot-1/activate'),
        expect.objectContaining({ method: 'POST' })
      );

      await parkingLotAdminService.getFloors('lot-1');
      await parkingLotAdminService.createFloor('lot-1', {
        floorNumber: 1,
        name: ' Tầng 1 ',
        shortName: ' ',
        slotPrefix: ' f1 ',
        isRooftop: false,
      });
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining('/manager/parking-lots/lot-1/floors'),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ floorNumber: 1, name: 'Tầng 1', shortName: null, slotPrefix: 'F1', elevation: null, isRooftop: false }),
        })
      );

      await parkingLotAdminService.updateFloor('lot-1', 'f-1', { floorNumber: 1, name: 'T1', isRooftop: true });
      await parkingLotAdminService.deleteFloor('lot-1', 'f-1');

      await parkingLotAdminService.getZones('lot-1', 'f-1');
      await parkingLotAdminService.createZone('lot-1', 'f-1', { zoneCode: ' a ', zoneName: ' Khu A ', description: ' ' });
      await parkingLotAdminService.updateZone('lot-1', 'z-1', { zoneName: 'Khu A2' });
      await parkingLotAdminService.deleteZone('lot-1', 'z-1');

      await parkingLotAdminService.getZoneSlots('lot-1', 'z-1');
      await parkingLotAdminService.bulkCreateSlots('lot-1', 'z-1', { count: 5, slotType: 'EV' });
      await parkingLotAdminService.updateSlot('lot-1', 's-1', { slotType: 'Standard', isNearElevator: true });
      await parkingLotAdminService.deleteSlot('lot-1', 's-1');
    });
  });

  describe('Lot list shape handling and cached aliases', () => {
    beforeEach(() => {
      ParkingLotService.clearLotCodeCache();
    });

    it('returns the paginated payload as-is when the backend sends items', async () => {
      const getSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          items: [],
          page: 2,
          pageSize: 5,
          totalCount: 11,
          totalPages: 3,
        },
      });

      const res = await ParkingLotService.getParkingLots({ page: 2, pageSize: 5 });

      expect(getSpy.mock.calls[0][0]).toBe('/parking-lots?page=2&pageSize=5');
      expect(res).toEqual({ items: [], page: 2, pageSize: 5, totalCount: 11, totalPages: 3 });
    });

    it('wraps a plain array reply into a one-page result', async () => {
      vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: [
          { id: '11111111-1111-1111-1111-111111111111', code: 'lot-a', name: 'Bãi A' },
          { id: '22222222-2222-2222-2222-222222222222', code: 'lot-b', name: 'Bãi B' },
        ],
      } as any);

      const res = await ParkingLotService.getParkingLots();

      expect(res.items).toHaveLength(2);
      expect(res.page).toBe(1);
      expect(res.pageSize).toBe(2);
      expect(res.totalCount).toBe(2);
      expect(res.totalPages).toBe(1);
    });

    it('falls back to an empty page when the backend reply is not a list', async () => {
      vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {},
      } as any);

      const res = await ParkingLotService.getParkingLots();

      expect(res).toEqual({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 });
    });

    it('caches the aliases of the well-known lot codes for later lookups', async () => {
      const centralGuid = '11111111-1111-1111-1111-111111111111';
      const undergroundGuid = '22222222-2222-2222-2222-222222222222';
      const diagonalGuid = '33333333-3333-3333-3333-333333333333';
      const getSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          items: [
            { id: centralGuid, code: 'bai-xe-nguyen-hue', name: 'Bãi xe Nguyễn Huệ' },
            { id: undergroundGuid, code: 'lot-underground', name: 'Bãi xe ngầm C' },
            { id: diagonalGuid, code: 'lot-diagonal', name: 'Bãi xe ngoài trời D' },
          ],
          page: 1,
          pageSize: 50,
          totalCount: 3,
          totalPages: 1,
        },
      } as any);

      await ParkingLotService.getParkingLots();

      expect(await ParkingLotService.resolveLotId('lot-central')).toBe(centralGuid);
      expect(await ParkingLotService.resolveLotId('lot-a')).toBe(centralGuid);
      expect(await ParkingLotService.resolveLotId('lot-c')).toBe(undergroundGuid);
      expect(await ParkingLotService.resolveLotId('lot-d')).toBe(diagonalGuid);
      expect(await ParkingLotService.resolveLotId('lot-outdoor-d')).toBe(diagonalGuid);
      expect(getSpy).toHaveBeenCalledTimes(1);
    });

    it('matches a lot by its raw code or guid text when the alias does not apply', async () => {
      const byCodeGuid = '44444444-4444-4444-4444-444444444444';
      const byIdGuid = '55555555-5555-5555-5555-555555555555';
      vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          items: [
            { id: byCodeGuid, code: 'lot-custom', name: 'Bãi tự đặt' },
            { id: byIdGuid, code: 'bai-xyz', name: 'Bãi khác' },
          ],
          page: 1,
          pageSize: 50,
          totalCount: 2,
          totalPages: 1,
        },
      } as any);

      expect(await ParkingLotService.resolveLotId(' LOT-CUSTOM ')).toBe(byCodeGuid);
      expect(await ParkingLotService.resolveLotId(byIdGuid)).toBe(byIdGuid);
    });

    it('resolves an alias from the cache filled by an earlier fetch even without a code match', async () => {
      const outdoorGuid = '66666666-6666-6666-6666-666666666666';
      vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: [{ id: outdoorGuid, code: 'lot-outdoor', name: 'Bãi xe ngoài trời B' }],
      } as any);

      expect(await ParkingLotService.resolveLotId('lot-b')).toBe(outdoorGuid);
    });

    it('throws when the matching lot has no usable guid', async () => {
      vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: [{ id: 'not-a-guid', code: 'lot-custom', name: 'Bãi tự đặt' }],
      } as any);

      await expect(ParkingLotService.resolveLotId('lot-custom')).rejects.toThrow(/Không tìm thấy/);
    });
  });

  describe('Pricing and read fallbacks', () => {
    beforeEach(() => {
      ParkingLotService.clearLotCodeCache();
    });

    it('returns null for unknown lot codes and for a failed pricing lookup', async () => {
      vi.spyOn(parkingApiClient, 'get').mockRejectedValueOnce(new Error('down'));
      expect(await ParkingLotService.getCurrentPricing('lot-not-known')).toBeNull();
    });

    it('resolves a known lot code, then returns null when its pricing request fails', async () => {
      const outdoorGuid = '77777777-7777-7777-7777-777777777777';
      vi.spyOn(parkingApiClient, 'get')
        .mockResolvedValueOnce({ success: true, message: 'OK', data: [{ id: outdoorGuid, code: 'lot-outdoor', name: 'Bãi B' }] } as any)
        .mockRejectedValueOnce(new Error('down'));

      expect(await ParkingLotService.getCurrentPricing('lot-outdoor')).toBeNull();
    });

    it('returns null when a known lot code cannot be resolved', async () => {
      vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({ success: true, message: 'OK', data: [] } as any);
      expect(await ParkingLotService.getCurrentPricing('lot-diagonal')).toBeNull();
    });

    it('returns null when read endpoints reply without data', async () => {
      vi.spyOn(parkingApiClient, 'get').mockResolvedValue({ success: true, message: 'OK', data: null } as any);

      expect(await ParkingLotService.getManagedLot('lot-1')).toBeNull();
      expect(await ParkingLotService.getDashboard('lot-1')).toBeNull();
      expect(await ParkingLotService.getFloors('lot-1')).toEqual([]);
      expect(await ParkingLotService.getFloorById('lot-1', 'f-1')).toBeNull();
      expect(await ParkingLotService.getZones('lot-1', 'f-1')).toEqual([]);
      expect(await ParkingLotService.getZoneById('lot-1', 'z-1')).toBeNull();
      expect(await ParkingLotService.getSlotsByZone('lot-1', 'z-1')).toEqual([]);
      expect(await ParkingLotService.getSlotById('lot-1', 's-1')).toBeNull();
      expect(await ParkingLotService.getCurrentPricing('11111111-1111-1111-1111-111111111111')).toBeNull();
      expect(await ParkingLotService.getDynamicPricing('lot-1')).toBeNull();
      expect(await ParkingLotService.getPricingHistory('lot-1')).toEqual([]);
      expect(await ParkingLotService.getLotById('lot-1')).toBeNull();
    });

    it('returns null when write endpoints reply without data', async () => {
      vi.spyOn(parkingApiClient, 'post').mockResolvedValue({ success: true, message: 'OK', data: null } as any);
      vi.spyOn(parkingApiClient, 'put').mockResolvedValue({ success: true, message: 'OK', data: null } as any);
      vi.spyOn(parkingApiClient, 'patch').mockResolvedValue({ success: true, message: 'OK', data: null } as any);

      expect(await ParkingLotService.createLot({ name: 'X' })).toBeNull();
      expect(await ParkingLotService.updateLot('lot-1', { name: 'X' } as any)).toBeNull();
      expect(await ParkingLotService.changeLotStatus('lot-1', 'Closed')).toBeNull();
      expect(await ParkingLotService.deactivateLot('lot-1')).toBeNull();
      expect(await ParkingLotService.activateLot('lot-1')).toBeNull();
      expect(await ParkingLotService.createFloor('lot-1', {} as any)).toBeNull();
      expect(await ParkingLotService.updateFloor('lot-1', 'f-1', {} as any)).toBeNull();
      expect(await ParkingLotService.createZone('lot-1', 'f-1', {} as any)).toBeNull();
      expect(await ParkingLotService.updateZone('lot-1', 'z-1', {} as any)).toBeNull();
      expect(await ParkingLotService.bulkCreateSlots('lot-1', 'z-1', {} as any)).toBeNull();
      expect(await ParkingLotService.updateSlot('lot-1', 's-1', {} as any)).toBeNull();
      expect(await ParkingLotService.updatePricing('lot-1', {} as any)).toBeNull();
    });

    it('serves the dashboard without a date range and the staff fallbacks without data', async () => {
      const getSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValue({ success: true, message: 'OK', data: null } as any);

      await ParkingLotService.getDashboard('lot-1');
      expect(getSpy.mock.calls[0][0]).toBe('/manager/parking-lots/lot-1/dashboard');

      expect(await ParkingLotService.getLotStaff('lot-1')).toEqual({
        lotId: 'lot-1',
        staff: [],
        directoryAvailable: true,
      });

      vi.spyOn(parkingApiClient, 'post').mockResolvedValueOnce({ success: true, message: 'OK', data: null } as any);
      expect(await ParkingLotService.assignLotStaff('lot-1', 's1', null)).toBeNull();

      const patchSpy = vi.spyOn(parkingApiClient, 'patch').mockResolvedValueOnce({ success: true, message: 'OK', data: undefined } as any);
      expect(await ParkingLotService.updateLotStaffNote('lot-1', 's1', null)).toBeNull();
      expect(patchSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/staff/s1', { note: null });
    });

    it('returns empty lists when the nearby-lots query fails on a plain array reply', async () => {
      vi.spyOn(parkingApiClient, 'get').mockResolvedValueOnce({ success: true, message: 'OK', data: null } as any);
      expect(await ParkingLotService.getNearbyLots()).toEqual([]);
    });
  });

  describe('Managed lot request builders', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('sends a null slot prefix when the floor form leaves it blank', async () => {
      const fetchMock = vi.fn().mockImplementation(async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, message: 'OK', data: { id: 'f-9', floorNumber: 2 } }),
      }));
      vi.stubGlobal('fetch', fetchMock);

      const floor = await parkingLotAdminService.createFloor('lot-1', {
        floorNumber: 2,
        name: 'Tầng 2',
        shortName: undefined,
        slotPrefix: '   ',
        elevation: 0,
        isRooftop: false,
      });

      expect(floor.floorNumber).toBe(2);
      expect(fetchMock).toHaveBeenLastCalledWith(
        expect.stringContaining('/manager/parking-lots/lot-1/floors'),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ floorNumber: 2, name: 'Tầng 2', shortName: null, slotPrefix: null, elevation: 0, isRooftop: false }),
        })
      );
    });
  });
});
