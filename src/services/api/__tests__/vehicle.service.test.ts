import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mapApiVehicleToDomain, vehicleService } from '../vehicle.service';
import { vehicleApiClient, ApiError } from '../apiClient';
import type { Vehicle } from '@/domain/entities/vehicle.entity';

describe('vehicle response mapping and cache updates', () => {
  const raw = { id: 'vehicle', licensePlate: '51H-123.45', vehicleBrand: 'Toyota' };
  const file = new File(['image'], 'car.jpg', { type: 'image/jpeg' });
  beforeEach(() => {
    vi.restoreAllMocks();
    vehicleService.resetInMemoryVehicles();
    localStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  });
  async function cacheVehicle(data: Record<string, unknown> = raw) {
    vi.spyOn(vehicleApiClient, 'get').mockResolvedValueOnce({ data: [data] } as any);
    const result = await vehicleService.getMyVehicles();
    expect(result.success).toBe(true);
    return result.vehicles[0];
  }

  it('maps absent fields to domain defaults', () => {
    expect(mapApiVehicleToDomain({})).toMatchObject({ id: '', vehicleCode: '', licensePlate: '51H-000.00', brand: 'Khác', model: '', nickname: 'Khác', color: 'Màu tiêu chuẩn', type: 'gas/oil', hasImage: false, imageUrl: null, rfidTag: 'SP-VN-', sharedUsers: [] });
    expect(mapApiVehicleToDomain({ normalizedPlate: '0012345' }).provinceName).toBe('Việt Nam');
  });

  it('uses a generic display name when malformed brand and model values stringify to empty text', () => {
    expect(mapApiVehicleToDomain({ vehicleBrand: [], vehicleModel: [] })).toMatchObject({ brand: '', model: '', nickname: 'Xe ô tô' });
  });

  it.each([
    { vehicleId: 'alternate', code: 'code', plate: '30A12345', brand: 'Honda', model: ' City ', nickname: ' Home ', color: ' Blue ', type: 'ev' },
    { 'vehicle id': 'alternate', code: 'code', 'license plate': '30A12345', 'vehicle brand': 'Honda', 'vehicle model': ' City ', 'custom name': ' Home ', 'vehicle color': ' Blue ', 'engine type': 'ev' },
  ])('accepts alternate API property names %j', (data) => {
    expect(mapApiVehicleToDomain(data)).toMatchObject({ id: 'alternate', vehicleCode: 'code', licensePlate: '30A-123.45', brand: 'Honda', model: 'City', nickname: 'Home', color: 'Blue', type: 'ev' });
  });

  it.each([
    ['oil', 'gas/oil'], ['xăng', 'gas/oil'], ['dầu', 'gas/oil'], ['unknown', 'gas/oil'], ['điện', 'ev'],
  ])('maps engine description %s to %s', (engineType, expected) => {
    expect(mapApiVehicleToDomain({ engineType }).type).toBe(expected);
  });

  it('preserves local metadata and settings when a partial response omits them', () => {
    const existing = { ...mapApiVehicleToDomain({ ...raw, vehicleCode: 'code', vehicleType: 'Truck', engineType: 'hybrid', autoPayment: true, hasImage: true, imageUrl: '/image', createdAt: '2026-01-01', updatedAt: '2026-02-01', rfidTag: 'tag' }),
      isPrimary: true, nickname: 'Home', color: 'Blue', odoKm: 100, totalParks: 2, totalSpent: 50, insuranceTier: 'Plus', status: 'reserved' as const, ownershipStatus: 'pending_review' as const };
    const mapped = mapApiVehicleToDomain({ customName: '', vehicleColor: null, sharedUsers: {} }, existing);
    expect(mapped).toMatchObject({ id: 'vehicle', vehicleCode: 'code', licensePlate: raw.licensePlate, brand: 'Toyota', vehicleType: 'Truck', nickname: 'Home', color: 'Blue', type: 'hybrid', isPrimary: true, autoPayment: true, hasImage: true, imageUrl: '/image', updatedAt: '2026-02-01', rfidTag: 'tag', odoKm: 100, totalParks: 2, totalSpent: 50, insuranceTier: 'Plus', status: 'reserved', ownershipStatus: 'pending_review' });
  });

  it.each([['Shared', 'Được chia sẻ'], ['Guest', 'Guest']])('uses the access role %s as the sharing attribution', (accessRole, sharedBy) => {
    expect(mapApiVehicleToDomain({ accessRole, autoPayment: true })).toMatchObject({ isShared: true, sharedBy, autoPayment: false });
  });

  const shares = [
    { recipientName: 'An', recipientEmail: 'an@example.com', id: 'one', status: 'Active', createdAt: '2026-01-01' },
    { name: 'Binh', email: 'binh@example.com', shareId: 'two', invitedAt: 'Yesterday' },
    { recipientEmail: 'chi@example.com' },
    {},
  ];
  const expectedShares = [
    { id: 'one', name: 'An', email: 'an@example.com', avatarInitials: 'AN', status: 'active', invitedAt: new Date('2026-01-01').toLocaleDateString('vi-VN') },
    { id: 'two', name: 'Binh', email: 'binh@example.com', avatarInitials: 'BI', status: 'pending', invitedAt: 'Yesterday' },
    { id: '', name: 'chi@example.com', email: 'chi@example.com', avatarInitials: 'CH', status: 'pending', invitedAt: 'Vừa xong' },
    { id: '', name: 'Người dùng', email: '', avatarInitials: 'ND', status: 'pending', invitedAt: 'Vừa xong' },
  ];
  it('maps optional share identities consistently in vehicles and share lists', async () => {
    expect(mapApiVehicleToDomain({ sharedUsers: shares }).sharedUsers).toEqual(expectedShares.map(s => expect.objectContaining(s)));
    vi.spyOn(vehicleApiClient, 'get').mockResolvedValueOnce({ data: shares } as any);
    expect(await vehicleService.getVehicleShares('vehicle')).toEqual({ success: true, shares: expectedShares.map(s => expect.objectContaining(s)) });
  });

  it('merges list entries by identifier or license plate and returns isolated cache copies', async () => {
    await cacheVehicle();
    const get = vi.spyOn(vehicleApiClient, 'get').mockResolvedValueOnce({ data: [{ ...raw, customName: 'New name' }, { licensePlate: raw.licensePlate }, { id: 'other' }] } as any);
    const result = await vehicleService.getMyVehicles();
    expect(result.vehicles).toHaveLength(3);
    expect(result.vehicles[0].nickname).toBe('New name');
    expect(result.vehicles[1].id).toBe('vehicle');
    expect(result.vehicles[2].id).toBe('other');
    const copy = vehicleService.getDefaultVehicles();
    copy[0].nickname = 'Changed outside';
    expect(vehicleService.getDefaultVehicles()[0].nickname).toBe('New name');
    get.mockResolvedValueOnce({ data: null } as any);
    expect(await vehicleService.getMyVehicles()).toMatchObject({ status: 200, vehicles: [], rawVehicles: [], message: 'Lấy danh sách xe thành công.' });
    expect(vehicleService.getDefaultVehicles()).toEqual([]);
  });

  it('replaces cached details instead of adding a duplicate vehicle', async () => {
    await cacheVehicle();
    vi.spyOn(vehicleApiClient, 'get').mockResolvedValueOnce({ data: { ...raw, customName: 'Updated' } } as any);
    expect(await vehicleService.getVehicleById('vehicle')).toMatchObject({ success: true, vehicle: { nickname: 'Updated' } });
    expect(vehicleService.getDefaultVehicles()).toEqual([expect.objectContaining({ nickname: 'Updated' })]);
  });

  it.each(['ev', 'hybrid', 'gas/oil', 'unknown'])('normalizes the outgoing engine %s and trims registration fields', async (engineType) => {
    await cacheVehicle();
    const post = vi.spyOn(vehicleApiClient, 'post').mockResolvedValue({ data: raw } as any);
    expect(await vehicleService.addVehicle({ licensePlate: raw.licensePlate, vehicleBrand: ' Toyota ', vehicleModel: ' Vios ', customName: ' Home ', vehicleColor: ' Blue ', vehicleType: 'Truck', engineType, autoPayment: false })).toMatchObject({ success: true, message: 'Thêm phương tiện thành công!' });
    expect(post).toHaveBeenCalledWith('/vehicles', { licensePlate: raw.licensePlate, vehicleBrand: 'Toyota', vehicleModel: 'Vios', customName: 'Home', vehicleColor: 'Blue', vehicleType: 'Truck', engineType: engineType === 'unknown' ? 'gas/oil' : engineType, autoPayment: false });
    expect(vehicleService.getDefaultVehicles()).toHaveLength(1);
  });

  it('generates a registration name from the trimmed brand and model', async () => {
    const post = vi.spyOn(vehicleApiClient, 'post').mockResolvedValue({ data: raw } as any);
    expect((await vehicleService.addVehicle({ licensePlate: raw.licensePlate, vehicleBrand: 'Toyota', vehicleModel: ' Vios ' })).success).toBe(true);
    expect(post).toHaveBeenCalledWith('/vehicles', expect.objectContaining({ customName: 'Xe Toyota Vios' }));
  });

  it.each(['ev', 'hybrid', 'gas/oil'])('sends explicit update fields with the %s engine', async (engineType) => {
    const put = vi.spyOn(vehicleApiClient, 'put').mockResolvedValue({ data: raw } as any);
    const payload = { licensePlate: raw.licensePlate, vehicleType: 'Truck', engineType, vehicleBrand: 'Toyota', vehicleModel: 'Vios', customName: ' Home ', vehicleColor: ' Blue ', autoPayment: true };
    expect(await vehicleService.editVehicle('vehicle', payload)).toMatchObject({ success: true, message: 'Cập nhật xe thành công.' });
    expect(put).toHaveBeenCalledWith('/vehicles/vehicle', { ...payload, customName: 'Home', vehicleColor: 'Blue' });
    expect(vehicleService.getDefaultVehicles()).toHaveLength(1);
  });

  it('uses default update values for a vehicle absent from the cache', async () => {
    const put = vi.spyOn(vehicleApiClient, 'put').mockResolvedValue({ data: raw } as any);
    expect((await vehicleService.editVehicle('vehicle', {})).success).toBe(true);
    expect(put).toHaveBeenCalledWith('/vehicles/vehicle', { licensePlate: '', vehicleType: 'Car', engineType: 'gas/oil', vehicleBrand: '', vehicleModel: '', customName: '', vehicleColor: '', autoPayment: true });
    put.mockResolvedValueOnce({ data: { ...raw, vehicleModel: 'Vios' } } as any);
    expect((await vehicleService.editVehicle('vehicle', {})).success).toBe(true);
    expect(put).toHaveBeenLastCalledWith('/vehicles/vehicle', expect.objectContaining({ vehicleBrand: 'Toyota', autoPayment: false }));
  });

  const failures = [
    { name: 'vehicle list', client: 'get', call: () => vehicleService.getMyVehicles(), fallback: 'Không thể tải danh sách phương tiện từ máy chủ.' },
    { name: 'vehicle detail', client: 'get', call: () => vehicleService.getVehicleById('vehicle'), fallback: 'Lỗi khi tải chi tiết phương tiện.' },
    { name: 'registration', client: 'post', call: () => vehicleService.addVehicle({ licensePlate: raw.licensePlate, vehicleBrand: 'Toyota' }), fallback: 'Không thể thêm phương tiện do lỗi kết nối máy chủ.' },
    { name: 'update', client: 'put', call: () => vehicleService.editVehicle('vehicle', {}), fallback: 'Không thể cập nhật thông tin phương tiện.' },
    { name: 'removal', client: 'delete', call: () => vehicleService.removeVehicle('vehicle'), fallback: 'Không thể gỡ phương tiện khỏi hệ thống.' },
    { name: 'certificate scanning', client: 'post', call: () => vehicleService.addVehicleCertificate(file), fallback: 'Không thể quét thông tin cà-vẹt xe từ máy chủ.' },
    { name: 'image upload', client: 'put', call: () => vehicleService.uploadVehicleImage('vehicle', file), fallback: 'Không thể tải ảnh xe lên máy chủ.' },
    { name: 'image deletion', client: 'delete', call: () => vehicleService.deleteVehicleImage('vehicle'), fallback: 'Không thể xóa ảnh xe.' },
  ] as const;
  describe.each(failures)('$name', ({ name, client, call, fallback }) => {
    it.each([null, new ApiError('', 0)])('returns a useful default error for a transport failure %s', async (error) => {
      vi.spyOn(vehicleApiClient, client).mockRejectedValue(error);
      expect(await call()).toMatchObject({ status: 500, success: false, error: fallback });
    });
    it('preserves the HTTP status and supplies a message for an unnamed server error', async () => {
      vi.spyOn(vehicleApiClient, client).mockRejectedValue(new ApiError('', 403));
      const serverFallback = ['registration', 'update', 'removal'].includes(name) ? 'Lỗi máy chủ (403)' : name === 'certificate scanning' ? 'Lỗi xử lý từ máy chủ.' : fallback;
      expect(await call()).toMatchObject({ status: 403, success: false, error: serverFallback });
    });
  });

  it('returns default success messages for removal and certificate scanning', async () => {
    vi.spyOn(vehicleApiClient, 'delete').mockResolvedValue({} as any);
    expect(await vehicleService.removeVehicle('id/1')).toEqual({ status: 200, success: true, message: 'Đã xóa xe thành công.' });
    const post = vi.spyOn(vehicleApiClient, 'post').mockResolvedValue({ data: { needsReview: ['plate'] } } as any);
    expect(await vehicleService.addVehicleCertificate(file)).toEqual({ status: 200, success: true, message: 'Đọc giấy đăng ký xe thành công.', data: { needsReview: ['plate'] } });
    expect((post.mock.calls[0][1] as FormData).get('file')).toEqual(file);
  });

  it('updates cached images and invalidates cached blob URLs after upload and deletion', async () => {
    await cacheVehicle();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['image']) }));
    vi.spyOn(URL, 'createObjectURL').mockReturnValueOnce('blob:first').mockReturnValueOnce('blob:second').mockReturnValueOnce('blob:third');
    expect(await vehicleService.getVehicleImageBlobUrl('vehicle')).toBe('blob:first');
    vi.spyOn(vehicleApiClient, 'put').mockResolvedValue({ data: { ...raw, hasImage: true } } as any);
    expect(await vehicleService.uploadVehicleImage('vehicle', file)).toMatchObject({ success: true, message: 'Tải ảnh phương tiện lên thành công.', vehicle: { hasImage: true } });
    expect(vehicleService.getDefaultVehicles()[0].hasImage).toBe(true);
    expect(await vehicleService.getVehicleImageBlobUrl('vehicle')).toBe('blob:second');
    vi.spyOn(vehicleApiClient, 'delete').mockResolvedValue({ data: { ...raw, hasImage: false } } as any);
    expect(await vehicleService.deleteVehicleImage('vehicle')).toMatchObject({ success: true, message: 'Đã xóa ảnh xe.', vehicle: { hasImage: false } });
    expect(vehicleService.getDefaultVehicles()[0].hasImage).toBe(false);
    expect(await vehicleService.getVehicleImageBlobUrl('vehicle')).toBe('blob:third');
  });

  it.each([true, false])('fetches an image without a token when a browser window is present: %s', async (browserPresent) => {
    const fetch = vi.fn().mockResolvedValue({ ok: false });
    vi.stubGlobal('fetch', fetch);
    if (!browserPresent) vi.stubGlobal('window', undefined);
    expect(await vehicleService.getVehicleImageBlobUrl('anonymous/image')).toBeNull();
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/vehicles/anonymous%2Fimage/image'), { headers: {} });
  });

  it('rejects invalid registration plates before contacting the API', async () => {
    const post = vi.spyOn(vehicleApiClient, 'post');
    expect(await vehicleService.registerVehicle([], { licensePlate: 'invalid', vehicleBrand: 'Toyota' })).toMatchObject({ success: false, error: expect.any(String) });
    expect(post).not.toHaveBeenCalled();
  });

  it.each([['tồn tại', true], ['liên kết', true], ['xung đột', true], ['Denied', false]])('recognizes a registration conflict from the message %s', async (message, conflict) => {
    vi.spyOn(vehicleApiClient, 'post').mockRejectedValue(new ApiError(message, 400));
    expect(await vehicleService.registerVehicle([], { licensePlate: raw.licensePlate, vehicleBrand: 'Toyota', vehicleType: 'Truck', engineType: 'ev' })).toEqual({ success: false, conflict, error: message });
  });

  it('registers a vehicle without an image and excludes shared vehicles from the personal limit', async () => {
    const shared = mapApiVehicleToDomain({ accessRole: 'Shared', licensePlate: '30A99999' });
    vi.spyOn(vehicleApiClient, 'post').mockResolvedValue({ data: raw } as any);
    expect(await vehicleService.registerVehicle(Array.from({ length: 10 }, () => shared), { licensePlate: raw.licensePlate, vehicleBrand: 'Toyota' })).toMatchObject({ success: true, vehicle: { id: 'vehicle' } });
  });


  it('includes the named parking location and owner in deletion restrictions', () => {
    const vehicle = mapApiVehicleToDomain(raw);
    expect(vehicleService.canDeleteVehicle({ ...vehicle, activeParking: { lotName: 'Lot A' } as Vehicle['activeParking'] }).reason).toContain('Lot A');
    expect(vehicleService.canDeleteVehicle({ ...vehicle, activeReservation: { lotName: 'Lot B' } as Vehicle['activeReservation'] }).reason).toContain('Lot B');
    expect(vehicleService.canDeleteVehicle({ ...vehicle, isShared: true }).reason).toContain('chủ sở hữu');
    expect(vehicleService.checkoutParking(vehicle)).toEqual(vehicle);
    const parked = { ...vehicle, parkingHistory: undefined, totalParks: undefined, totalSpent: undefined, activeParking: { lotName: 'Lot A', floor: 'G', slotCode: 'A1', entryTime: '08:00', durationFormatted: '1h', currentFee: 10 } } as unknown as Vehicle;
    expect(vehicleService.checkoutParking(parked)).toMatchObject({ status: 'available', totalParks: 1, totalSpent: 10, parkingHistory: [expect.objectContaining({ lotName: 'Lot A', fee: 10 })] });
    expect(parked.activeParking).toBeDefined();
  });

  it('returns cached shares when the share request fails', async () => {
    await cacheVehicle({ ...raw, sharedUsers: shares });
    const get = vi.spyOn(vehicleApiClient, 'get').mockRejectedValue(new Error('offline'));
    expect(await vehicleService.getVehicleShares('vehicle')).toEqual({ success: true, shares: expectedShares.map(s => expect.objectContaining(s)) });
    expect(await vehicleService.getVehicleShares('unknown')).toEqual({ success: true, shares: [] });
    get.mockResolvedValueOnce([] as any);
    expect(await vehicleService.getVehicleShares('vehicle')).toEqual({ success: true, shares: [] });
  });

  it.each([{}, { data: {} }])('defaults missing recipient fields in response %j', async (response) => {
    vi.spyOn(vehicleApiClient, 'get').mockResolvedValue(response as any);
    expect(await vehicleService.checkShareRecipient('id/1', ' OWNER@EXAMPLE.COM ')).toEqual({ success: true, data: { userId: '', email: 'owner@example.com', fullName: '', role: 'User' } });
  });

  it('accepts a recipient returned without a response envelope', async () => {
    const recipient = { userId: 'u', email: 'a@b.com', fullName: 'An', role: 'Owner' };
    vi.spyOn(vehicleApiClient, 'get').mockResolvedValue(recipient as any);
    expect(await vehicleService.checkShareRecipient('vehicle', 'a@b.com')).toEqual({ success: true, data: recipient });
  });

  it('generates share defaults and appends invitations to cached users', async () => {
    await cacheVehicle();
    vi.spyOn(Date, 'now').mockReturnValue(1000);
    const post = vi.spyOn(vehicleApiClient, 'post').mockResolvedValueOnce({} as any).mockResolvedValueOnce({ data: { id: 'second', status: 'Active', createdAt: '2026-01-01' } } as any);
    const first = await vehicleService.shareVehicle('vehicle', { recipientEmail: ' AN@EXAMPLE.COM ' });
    expect(first).toMatchObject({ success: true, data: { id: 'share-1000', name: 'an', email: 'an@example.com', avatarInitials: 'AN', status: 'pending', invitedAt: 'Vừa xong' } });
    expect(post).toHaveBeenCalledWith('/vehicles/vehicle/shares', { recipientEmail: 'an@example.com', recipientName: undefined });
    const second = await vehicleService.shareVehicle('vehicle', { recipientEmail: 'b@example.com', recipientName: ' Binh ' });
    expect(second).toMatchObject({ success: true, data: { name: 'Binh', avatarInitials: 'BI', status: 'active', invitedAt: new Date('2026-01-01').toLocaleDateString('vi-VN') } });
    expect(vehicleService.getDefaultVehicles()[0].sharedUsers).toEqual([first.data, second.data]);
  });

  it.each([undefined, 404, 501])('revokes a cached invitation even when the endpoint is unavailable with status %s', async (status) => {
    await cacheVehicle({ ...raw, sharedUsers: shares });
    const del = vi.spyOn(vehicleApiClient, 'delete').mockRejectedValue(status ? new ApiError('', status) : null);
    expect(await vehicleService.revokeVehicleShare('vehicle', 'one')).toEqual({ success: true });
    expect(vehicleService.getDefaultVehicles()[0].sharedUsers.map(s => s.id)).toEqual(['two', '', '']);
    expect(del).toHaveBeenCalledWith('/vehicles/vehicle/shares/one');
    vi.spyOn(vehicleApiClient, 'post').mockRejectedValue(status ? new ApiError('', status) : null);
    expect(await vehicleService.resendVehicleShare('vehicle', 'two')).toEqual({ success: true });
  });

  it('removes only the requested share after successful revocation', async () => {
    await cacheVehicle({ ...raw, sharedUsers: shares });
    vi.spyOn(vehicleApiClient, 'delete').mockResolvedValue({} as any);
    expect(await vehicleService.revokeVehicleShare('vehicle', 'two')).toEqual({ success: true });
    expect(vehicleService.getDefaultVehicles()[0].sharedUsers.map(s => s.id)).toEqual(['one', '', '']);
  });

  it.each([
    ['recipient lookup', 'get', () => vehicleService.checkShareRecipient('vehicle', 'a@b.com'), 'Không tìm thấy người dùng với email này trong hệ thống.'],
    ['sharing', 'post', () => vehicleService.shareVehicle('vehicle', { recipientEmail: 'a@b.com', recipientName: ' ' }), 'Không thể chia sẻ xe. Vui lòng kiểm tra lại.'],
    ['revocation', 'delete', () => vehicleService.revokeVehicleShare('vehicle', 'share'), 'Không thể thu hồi quyền chia sẻ.'],
    ['resending', 'post', () => vehicleService.resendVehicleShare('vehicle', 'share'), 'Không thể gửi lại lời mời chia sẻ.'],
  ] as const)('supplies a default message for a failed %s request', async (_name, client, call, error) => {
    vi.spyOn(vehicleApiClient, client).mockRejectedValue(new ApiError('', 403));
    expect(await call()).toEqual({ success: false, error });
  });
});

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

