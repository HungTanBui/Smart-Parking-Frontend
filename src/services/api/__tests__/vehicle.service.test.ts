import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mapApiVehicleToDomain, vehicleService } from '../vehicle.service';
import { vehicleApiClient, ApiError } from '../apiClient';
import type { Vehicle } from '@/domain/entities/vehicle.entity';

describe('vehicle.service - mapApiVehicleToDomain', () => {
  it('preserves autoPayment for owned vehicle', () => {
    const rawOwnerVehicle = {
      id: 'v-1',
      vehicleId: 'veh-1',
      licensePlate: '51H-123.45',
      accessRole: 'Owner',
      autoPayment: true,
    };

    const domain = mapApiVehicleToDomain(rawOwnerVehicle);
    expect(domain.isShared).toBe(false);
    expect(domain.autoPayment).toBe(true);
    expect(domain.ePassSynced).toBe(true);
  });

  it('turns autoPayment off (false) for shared vehicle even if raw has autoPayment true', () => {
    const rawSharedVehicle = {
      id: 'v-2',
      vehicleId: 'veh-2',
      licensePlate: '51H-999.99',
      accessRole: 'Shared',
      sharedBy: 'Anh Trai',
      autoPayment: true,
    };

    const domain = mapApiVehicleToDomain(rawSharedVehicle);
    expect(domain.isShared).toBe(true);
    expect(domain.accessRole).toBe('Shared');
    expect(domain.sharedBy).toBe('Anh Trai');
    expect(domain.autoPayment).toBe(false);
    expect(domain.ePassSynced).toBe(false);
  });
});

describe('vehicle.service - full API & business logic', () => {
  const makeVehicle = (overrides: Partial<Vehicle> = {}): Vehicle => ({
    id: 'veh-1',
    licensePlate: '51H-123.45',
    normalizedPlate: '51H12345',
    provinceCode: '51',
    provinceName: 'TP. Hồ Chí Minh',
    brand: 'VinFast',
    model: 'VF 8',
    nickname: 'Xe nhà',
    color: 'Đen',
    type: 'ev',
    isPrimary: false,
    isShared: false,
    registrationDate: '01/01/2026',
    rfidTag: 'SP-1',
    odoKm: 0,
    totalParks: 0,
    totalSpent: 0,
    insuranceTier: 'Chuẩn',
    ePassSynced: true,
    autoPayment: true,
    status: 'available',
    sharedUsers: [],
    parkingHistory: [],
    ownershipStatus: 'verified',
    ...overrides,
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    vehicleService.resetInMemoryVehicles();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('mapApiVehicleToDomain maps engine variants, fallbacks, and sharedUsers', () => {
    const ev = mapApiVehicleToDomain({
      id: '12345678-abcd',
      licensePlate: '30A12345',
      engineType: 'Electric',
      vehicleBrand: 'VinFast',
      vehicleModel: 'VF 5',
      customName: '',
      vehicleColor: '',
      createdAt: '2026-10-01T00:00:00Z',
      sharedUsers: [
        { id: 'sh-1', recipientName: 'Minh', recipientEmail: 'minh@x.vn', status: 'Active', createdAt: '2026-10-02T00:00:00Z' },
        { shareId: 'sh-2', recipientEmail: 'lan@x.vn', status: 'Pending' },
      ],
    });
    expect(ev.type).toBe('ev');
    expect(ev.nickname).toBe('VinFast VF 5');
    expect(ev.color).toBe('Màu tiêu chuẩn');
    expect(ev.provinceName).toBe('Hà Nội');
    expect(ev.sharedUsers).toHaveLength(2);
    expect(ev.sharedUsers[0].status).toBe('active');
    expect(ev.sharedUsers[1].status).toBe('pending');

    const hybrid = mapApiVehicleToDomain({ id: 'h1', licensePlate: '51H12345', engineType: 'Hybrid' });
    expect(hybrid.type).toBe('hybrid');

    const gas = mapApiVehicleToDomain({ id: 'g1', licensePlate: '51H12345', engineType: 'diesel' });
    expect(gas.type).toBe('gas/oil');
  });

  it('getMyVehicles fetches, caches, merges existing fields, and clears cache on error', async () => {
    const getSpy = vi.spyOn(vehicleApiClient, 'get').mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: [{ id: 'v-100', licensePlate: '51H-123.45', vehicleBrand: 'Toyota', vehicleModel: 'Vios' }],
    } as any);

    const res = await vehicleService.getMyVehicles();
    expect(getSpy).toHaveBeenCalledWith('/vehicles');
    expect(res.success).toBe(true);
    expect(res.vehicles).toHaveLength(1);
    expect(vehicleService.getDefaultVehicles()).toHaveLength(1);

    getSpy.mockRejectedValueOnce(new ApiError('Server error', 500));
    const fail = await vehicleService.getMyVehicles();
    expect(fail.success).toBe(false);
    expect(fail.status).toBe(500);
    expect(fail.vehicles).toEqual([]);
    expect(vehicleService.getDefaultVehicles()).toEqual([]);
  });

  it('getVehicleById handles success, 404 null data, and error', async () => {
    const getSpy = vi.spyOn(vehicleApiClient, 'get');
    getSpy.mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: { id: 'v/1', licensePlate: '51H-123.45', vehicleBrand: 'Mazda' },
    } as any);

    const ok = await vehicleService.getVehicleById('v/1');
    expect(getSpy).toHaveBeenCalledWith('/vehicles/v%2F1');
    expect(ok.success).toBe(true);
    expect(ok.vehicle?.brand).toBe('Mazda');

    getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: null } as any);
    const notFound = await vehicleService.getVehicleById('v-missing');
    expect(notFound.success).toBe(false);
    expect(notFound.status).toBe(404);

    getSpy.mockRejectedValueOnce(new ApiError('Bad', 403));
    const err = await vehicleService.getVehicleById('v-err');
    expect(err.success).toBe(false);
    expect(err.status).toBe(403);
  });

  it('addVehicle validates plate & brand before calling API and handles API/network errors', async () => {
    const postSpy = vi.spyOn(vehicleApiClient, 'post');

    const badPlate = await vehicleService.addVehicle({ licensePlate: '123', vehicleBrand: 'Toyota' });
    expect(badPlate.success).toBe(false);
    expect(badPlate.status).toBe(400);
    expect(postSpy).not.toHaveBeenCalled();

    const noBrand = await vehicleService.addVehicle({ licensePlate: '51H-123.45', vehicleBrand: '   ' });
    expect(noBrand.success).toBe(false);
    expect(noBrand.error).toMatch(/hãng xe/i);

    postSpy.mockResolvedValueOnce({
      success: true,
      message: 'Created',
      data: { id: 'v-new', licensePlate: '51H-123.45', vehicleBrand: 'Toyota', engineType: 'gas/oil' },
    } as any);
    const created = await vehicleService.addVehicle({ licensePlate: '51H-123.45', vehicleBrand: 'Toyota' });
    expect(created.success).toBe(true);
    expect(created.status).toBe(201);
    expect(postSpy).toHaveBeenCalledWith(
      '/vehicles',
      expect.objectContaining({
        licensePlate: '51H-123.45',
        vehicleBrand: 'Toyota',
        customName: 'Xe Toyota',
        vehicleColor: 'Màu tiêu chuẩn',
        autoPayment: true,
      })
    );

    postSpy.mockRejectedValueOnce(new ApiError('Trùng biển số', 409));
    const conflict = await vehicleService.addVehicle({ licensePlate: '51H-123.45', vehicleBrand: 'Toyota' });
    expect(conflict.success).toBe(false);
    expect(conflict.status).toBe(409);

    postSpy.mockRejectedValueOnce(new Error('Network fail'));
    const netErr = await vehicleService.addVehicle({ licensePlate: '51H-123.45', vehicleBrand: 'Toyota' });
    expect(netErr.status).toBe(500);
  });

  it('editVehicle and removeVehicle update cache and handle errors', async () => {
    vi.spyOn(vehicleApiClient, 'get').mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: [{ id: 'v-1', licensePlate: '51H-123.45', vehicleBrand: 'VinFast', vehicleColor: 'Trắng', engineType: 'ev' }],
    } as any);
    await vehicleService.getMyVehicles();

    const putSpy = vi.spyOn(vehicleApiClient, 'put').mockResolvedValueOnce({
      success: true,
      message: 'Updated',
      data: { id: 'v-1', licensePlate: '51H-123.45', vehicleBrand: 'VinFast', customName: 'Mới' },
    } as any);
    const edited = await vehicleService.editVehicle('v-1', { customName: ' Mới ', autoPayment: false });
    expect(edited.success).toBe(true);
    expect(putSpy).toHaveBeenCalledWith(
      '/vehicles/v-1',
      expect.objectContaining({ customName: 'Mới', autoPayment: false, vehicleBrand: 'VinFast' })
    );

    putSpy.mockRejectedValueOnce(new ApiError('Forbidden', 403));
    expect((await vehicleService.editVehicle('v-1', { customName: 'X' })).status).toBe(403);

    const delSpy = vi.spyOn(vehicleApiClient, 'delete').mockResolvedValueOnce({ success: true, message: 'Deleted' } as any);
    const removed = await vehicleService.removeVehicle('v-1');
    expect(removed.success).toBe(true);
    expect(delSpy).toHaveBeenCalledWith('/vehicles/v-1');
    expect(vehicleService.getDefaultVehicles()).toEqual([]);

    delSpy.mockRejectedValueOnce(new Error('Network fail'));
    expect((await vehicleService.removeVehicle('v-1')).status).toBe(500);
  });

  it('addVehicleCertificate, uploadVehicleImage, getVehicleImageBlobUrl, and deleteVehicleImage work and handle errors', async () => {
    const file = new File(['img'], 'car.jpg', { type: 'image/jpeg' });
    const postSpy = vi.spyOn(vehicleApiClient, 'post').mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: { licensePlate: '51H-123.45', vehicleBrand: 'Toyota' },
    } as any);
    const ocr = await vehicleService.addVehicleCertificate(file);
    expect(ocr.success).toBe(true);
    expect(postSpy).toHaveBeenCalledWith('/vehicles/certificate/ocr', expect.any(FormData));

    postSpy.mockRejectedValueOnce(new ApiError('Bad image', 400));
    expect((await vehicleService.addVehicleCertificate(file)).status).toBe(400);

    const putSpy = vi.spyOn(vehicleApiClient, 'put').mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: { id: 'v-img', licensePlate: '51H-123.45', hasImage: true },
    } as any);
    const up = await vehicleService.uploadVehicleImage('v-img', file);
    expect(up.success).toBe(true);
    expect(putSpy).toHaveBeenCalledWith('/vehicles/v-img/image', expect.any(FormData));

    putSpy.mockRejectedValueOnce(new ApiError('Upload fail', 500));
    expect((await vehicleService.uploadVehicleImage('v-img', file)).success).toBe(false);

    localStorage.setItem('spacein_access_token', 'tok-123');
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob(['bytes']),
    });
    vi.stubGlobal('fetch', fetchSpy);
    const createObjSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');

    const url1 = await vehicleService.getVehicleImageBlobUrl('img-cache-1');
    const url2 = await vehicleService.getVehicleImageBlobUrl('img-cache-1');
    expect(url1).toBe('blob:mock-url');
    expect(url2).toBe('blob:mock-url');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(expect.stringContaining('/vehicles/img-cache-1/image'), {
      headers: { Authorization: 'Bearer tok-123' },
    });
    expect(createObjSpy).toHaveBeenCalledTimes(1);

    fetchSpy.mockResolvedValueOnce({ ok: false });
    expect(await vehicleService.getVehicleImageBlobUrl('img-fail-404')).toBeNull();

    fetchSpy.mockRejectedValueOnce(new Error('net'));
    expect(await vehicleService.getVehicleImageBlobUrl('img-fail-net')).toBeNull();

    const delSpy = vi.spyOn(vehicleApiClient, 'delete').mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: { id: 'img-cache-1', hasImage: false },
    } as any);
    expect((await vehicleService.deleteVehicleImage('img-cache-1')).success).toBe(true);
    expect(delSpy).toHaveBeenCalledWith('/vehicles/img-cache-1/image');
  });

  it('registerVehicle enforces 10-car limit, duplicates, conflicts, and optional image upload', async () => {
    const tenOwned = Array.from({ length: 10 }, (_, i) =>
      makeVehicle({ id: `v-${i}`, normalizedPlate: `51H1000${i}`, isShared: false })
    );
    const limitRes = await vehicleService.registerVehicle(tenOwned, {
      licensePlate: '51H-999.99',
      vehicleBrand: 'Kia',
    });
    expect(limitRes.success).toBe(false);
    expect(limitRes.error).toMatch(/10 xe/);

    const dupRes = await vehicleService.registerVehicle([makeVehicle({ normalizedPlate: '51H12345' })], {
      licensePlate: '51H-123.45',
      vehicleBrand: 'VinFast',
    });
    expect(dupRes.success).toBe(false);
    expect(dupRes.error).toMatch(/đã có trong danh mục/);

    const postSpy = vi.spyOn(vehicleApiClient, 'post').mockRejectedValueOnce(
      new ApiError('Biển số đã tồn tại', 409)
    );
    const conflictRes = await vehicleService.registerVehicle([], {
      licensePlate: '51H-123.45',
      vehicleBrand: 'VinFast',
    });
    expect(conflictRes.success).toBe(false);
    expect(conflictRes.conflict).toBe(true);

    postSpy.mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: { id: 'v-reg-1', licensePlate: '51H-123.45', vehicleBrand: 'VinFast' },
    } as any);
    const putSpy = vi.spyOn(vehicleApiClient, 'put').mockRejectedValueOnce(new Error('Image down'));
    const partialOk = await vehicleService.registerVehicle([], {
      licensePlate: '51H-123.45',
      vehicleBrand: 'VinFast',
      vehicleImage: new File(['a'], 'a.jpg', { type: 'image/jpeg' }),
    });
    expect(partialOk.success).toBe(true);
    expect(partialOk.imageError).toBeTruthy();

    postSpy.mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: { id: 'v-reg-2', licensePlate: '30A-222.22', vehicleBrand: 'Honda' },
    } as any);
    putSpy.mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: { id: 'v-reg-2', licensePlate: '30A-222.22', vehicleBrand: 'Honda', hasImage: true },
    } as any);
    const fullOk = await vehicleService.registerVehicle([], {
      licensePlate: '30A-222.22',
      vehicleBrand: 'Honda',
      vehicleImage: new File(['a'], 'a.jpg', { type: 'image/jpeg' }),
    });
    expect(fullOk.success).toBe(true);
    expect(fullOk.vehicle?.hasImage).toBe(true);
  });

  it('canDeleteVehicle, checkoutParking, and sharing endpoints behave as expected', async () => {
    expect(vehicleService.canDeleteVehicle(makeVehicle({ status: 'parked' })).canDelete).toBe(false);
    expect(vehicleService.canDeleteVehicle(makeVehicle({ status: 'reserved' })).canDelete).toBe(false);
    expect(vehicleService.canDeleteVehicle(makeVehicle({ isShared: true, sharedBy: 'An' })).canDelete).toBe(false);
    expect(vehicleService.canDeleteVehicle(makeVehicle()).canDelete).toBe(true);

    const parked = makeVehicle({
      status: 'parked',
      activeParking: {
        lotId: 'l1',
        lotName: 'Bãi A',
        slotCode: 'A01',
        zone: 'A',
        floor: 'G',
        entryTime: '08:00',
        durationFormatted: '2h',
        durationMinutes: 120,
        currentFee: 40000,
        gateLpr: 'Gate 1',
        securityNote: 'OK',
      },
    });
    const checkedOut = vehicleService.checkoutParking(parked);
    expect(checkedOut.status).toBe('available');
    expect(checkedOut.activeParking).toBeUndefined();
    expect(checkedOut.totalParks).toBe(1);
    expect(checkedOut.totalSpent).toBe(40000);
    expect(checkedOut.parkingHistory).toHaveLength(1);

    const getSpy = vi.spyOn(vehicleApiClient, 'get');
    getSpy.mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: [{ id: 'sh-1', recipientEmail: 'a@b.vn', status: 'Active' }],
    } as any);
    const shares = await vehicleService.getVehicleShares('v-1');
    expect(shares.shares).toHaveLength(1);

    getSpy.mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: { userId: 'u2', email: 'a@b.vn', fullName: 'Nguyen B', role: 'User' },
    } as any);
    const checked = await vehicleService.checkShareRecipient('v-1', ' A@B.VN ');
    expect(getSpy).toHaveBeenLastCalledWith('/vehicles/v-1/shares/check-recipient?email=a%40b.vn');
    expect(checked.success).toBe(true);

    getSpy.mockRejectedValueOnce(new Error('Not found'));
    expect((await vehicleService.checkShareRecipient('v-1', 'x@y.vn')).success).toBe(false);

    const postSpy = vi.spyOn(vehicleApiClient, 'post').mockResolvedValueOnce({
      success: true,
      message: 'OK',
      data: { id: 'sh-2', recipientEmail: 'b@c.vn', recipientName: 'C', status: 'Pending' },
    } as any);
    const shared = await vehicleService.shareVehicle('v-1', { recipientEmail: 'B@C.VN', recipientName: 'C' });
    expect(shared.success).toBe(true);
    expect(shared.data?.status).toBe('pending');

    postSpy.mockRejectedValueOnce(new ApiError('Fail', 400));
    expect((await vehicleService.shareVehicle('v-1', { recipientEmail: 'b@c.vn' })).success).toBe(false);

    const delSpy = vi.spyOn(vehicleApiClient, 'delete').mockResolvedValueOnce({ success: true } as any);
    expect((await vehicleService.revokeVehicleShare('v-1', 'sh-2')).success).toBe(true);
    expect(delSpy).toHaveBeenCalledWith('/vehicles/v-1/shares/sh-2');

    delSpy.mockRejectedValueOnce(new ApiError('Server error', 500));
    expect((await vehicleService.revokeVehicleShare('v-1', 'sh-2')).success).toBe(false);

    delSpy.mockRejectedValueOnce(new ApiError('Not found', 404));
    expect((await vehicleService.revokeVehicleShare('v-1', 'sh-2')).success).toBe(true);

    postSpy.mockResolvedValueOnce({ success: true } as any);
    expect((await vehicleService.resendVehicleShare('v-1', 'sh-2')).success).toBe(true);
    postSpy.mockRejectedValueOnce(new ApiError('Server error', 500));
    expect((await vehicleService.resendVehicleShare('v-1', 'sh-2')).success).toBe(false);
    postSpy.mockRejectedValueOnce(new ApiError('Not found', 404));
    expect((await vehicleService.resendVehicleShare('v-1', 'sh-2')).success).toBe(true);
  });
});

