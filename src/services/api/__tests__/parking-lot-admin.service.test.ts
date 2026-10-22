import { describe, it, expect, vi, beforeEach } from 'vitest';
import { parkingLotAdminService, buildLotListQuery, toLotRequestBody } from '../parking-lot.service';
import { ApiError } from '../apiClient';
import type { LotFormValues } from '@/domain/entities/parking-lot-management.entity';

const BASE = 'http://localhost:5002/api/v1';

const okResponse = (data: unknown, status = 200) => ({ ok: true, status, json: async () => ({ success: true, message: 'OK', data }) });

const lastCall = (mock: ReturnType<typeof vi.fn>) => {
  const [url, init] = mock.mock.calls[mock.mock.calls.length - 1];
  return { url: url as string, method: init.method as string, body: init.body ? JSON.parse(init.body) : undefined, headers: init.headers };
};

const formValues: LotFormValues = {
  code: '  ',
  name: '  Bãi A ',
  address: '1 Lê Lợi',
  description: '',
  latitude: 10.77,
  longitude: 106.7,
  entranceLatitude: null,
  entranceLongitude: null,
  is24Hours: false,
  openTime: '06:00',
  closeTime: '22:00',
  contactPhone: ' ',
  heightLimitMeters: 2.2,
  isCovered: true,
  amenities: ['EvCharging'],
  searchRadiusMeters: 1500,
};

describe('parkingLotAdminService', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue(okResponse({}));
    global.fetch = fetchMock as unknown as typeof fetch;
    localStorage.setItem('spacein_access_token', 'admin-token');
  });

  it('builds the list query (search, status, includeInactive, paging)', () => {
    expect(buildLotListQuery({ search: ' nguyen hue ', status: 'Closed', includeInactive: true, page: 2, pageSize: 10 }))
      .toBe('?search=nguyen+hue&status=Closed&includeInactive=true&page=2&pageSize=10');
    expect(buildLotListQuery()).toBe('?page=1&pageSize=20');
  });

  it('GET list uses VITE_PARKING_API_URL and the bearer token', async () => {
    fetchMock.mockResolvedValueOnce(okResponse({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 }));

    const result = await parkingLotAdminService.getLots({ search: 'da nang' });

    const call = lastCall(fetchMock);
    expect(call.url).toBe(`${BASE}/parking-lots?search=da+nang&page=1&pageSize=20`);
    expect(call.method).toBe('GET');
    expect(call.headers.Authorization).toBe('Bearer admin-token');
    expect(result.totalCount).toBe(0);
  });

  it('POST create sends the normalized body (blank code → null, car only)', async () => {
    fetchMock.mockResolvedValueOnce(okResponse({ id: 'lot-1', code: 'bai-a' }, 201));

    const lot = await parkingLotAdminService.createLot(formValues);

    const call = lastCall(fetchMock);
    expect(call.url).toBe(`${BASE}/parking-lots`);
    expect(call.method).toBe('POST');
    expect(call.body).toMatchObject({
      code: null,
      name: 'Bãi A',
      description: null,
      contactPhone: null,
      openTime: '06:00',
      closeTime: '22:00',
      amenities: ['EvCharging'],
      supportedVehicleTypes: ['Car'],
    });
    expect(lot.code).toBe('bai-a');
  });

  it('PUT update never sends the code; 24h lots send no opening hours', async () => {
    await parkingLotAdminService.updateLot('lot-1', { ...formValues, code: 'khac', is24Hours: true });

    const call = lastCall(fetchMock);
    expect(call.url).toBe(`${BASE}/parking-lots/lot-1`);
    expect(call.method).toBe('PUT');
    expect(call.body).not.toHaveProperty('code');
    expect(call.body.openTime).toBeNull();
    expect(toLotRequestBody(formValues, true)).toHaveProperty('code', null);
  });

  it('status, deactivate and activate hit the right endpoints', async () => {
    await parkingLotAdminService.changeStatus('lot-1', 'Maintenance', '  Sửa ống  ');
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/parking-lots/lot-1/status`, method: 'PATCH', body: { status: 'Maintenance', reason: 'Sửa ống' } });

    await parkingLotAdminService.deactivateLot('lot-1');
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/parking-lots/lot-1/deactivate`, method: 'POST' });

    await parkingLotAdminService.activateLot('lot-1');
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/parking-lots/lot-1/activate`, method: 'POST' });
  });

  it('floor / zone / slot endpoints follow the nested routes', async () => {
    await parkingLotAdminService.createFloor('L', { floorNumber: -1, name: ' Hầm 1 ', slotPrefix: 'b1', isRooftop: false });
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/parking-lots/L/floors`, method: 'POST', body: { floorNumber: -1, name: 'Hầm 1', slotPrefix: 'B1' } });

    await parkingLotAdminService.updateFloor('L', 'F', { floorNumber: 1, name: 'T1', slotPrefix: 'X', isRooftop: true });
    expect(lastCall(fetchMock).body).not.toHaveProperty('slotPrefix');

    await parkingLotAdminService.deleteFloor('L', 'F');
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/parking-lots/L/floors/F`, method: 'DELETE' });

    await parkingLotAdminService.createZone('L', 'F', { zoneCode: ' a ', zoneName: 'Khu A' });
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/parking-lots/L/floors/F/zones`, body: { zoneCode: 'A', zoneName: 'Khu A' } });

    await parkingLotAdminService.updateZone('L', 'Z', { zoneCode: 'B', zoneName: 'Khu', description: '' });
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/parking-lots/L/zones/Z`, method: 'PUT', body: { zoneName: 'Khu', description: null } });

    await parkingLotAdminService.bulkCreateSlots('L', 'Z', { count: 10, startNumber: null, slotType: 'EV' });
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/parking-lots/L/zones/Z/slots/bulk`, method: 'POST', body: { count: 10, startNumber: null, slotType: 'EV' } });

    await parkingLotAdminService.updateSlot('L', 'S', { slotType: 'Handicap', isNearElevator: true });
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/parking-lots/L/slots/S`, method: 'PUT', body: { slotType: 'Handicap', isNearElevator: true } });

    await parkingLotAdminService.deleteSlot('L', 'S');
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/parking-lots/L/slots/S`, method: 'DELETE' });
  });

  it('pricing endpoints', async () => {
    await parkingLotAdminService.getPricing('L');
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/parking-lots/L/pricing`, method: 'GET' });
    await parkingLotAdminService.getPricingHistory('L');
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/parking-lots/L/pricing/history`, method: 'GET' });
    await parkingLotAdminService.updatePricing('L', {
      effectiveFrom: null, graceMinutes: 15, roundingMinutes: 15, firstBlockMinutes: 90, firstBlockPrice: 30000, hourlyPrice: 10000,
      extendedBlockMinutes: 720, extendedBlockPrice: 75000, overnightFee: 50000, overnightStart: '22:00', overnightEnd: '06:00',
      monthlyFee: 1600000, maxDynamicMultiplier: 1.5,
    });
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/parking-lots/L/pricing`, method: 'PUT', body: { hourlyPrice: 10000, effectiveFrom: null } });
  });

  it('turns backend errors into ApiError with the Vietnamese message and field errors', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({ success: false, message: 'Mã bãi đỗ đã tồn tại.', errorCode: 'Conflict' }),
    });
    await expect(parkingLotAdminService.createLot(formValues)).rejects.toMatchObject({ status: 409, message: 'Mã bãi đỗ đã tồn tại.' });

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ success: false, message: 'Dữ liệu không hợp lệ.', errors: { latitude: ['Vĩ độ phải nằm trong khoảng -90 đến 90.'] } }),
    });
    const error = await parkingLotAdminService.createLot(formValues).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(400);
    expect(error.errors.latitude[0]).toBe('Vĩ độ phải nằm trong khoảng -90 đến 90.');
  });
});
