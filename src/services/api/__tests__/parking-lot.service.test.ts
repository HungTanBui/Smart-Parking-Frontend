import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ParkingLotService } from '../parking-lot.service';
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
});
