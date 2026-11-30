import { describe, expect, it, vi, beforeEach } from 'vitest';
import { apiClient, parkingApiClient } from '../apiClient';
import { getAuditLog, listAuditLogs } from '../audit.service';

vi.mock('../apiClient', () => {
  const client = () => ({ get: vi.fn() });
  return {
    apiClient: client(),
    parkingApiClient: client(),
    sessionApiClient: client(),
    paymentApiClient: client(),
    bookingApiClient: client(),
    workforceApiClient: client(),
  };
});

const identityGet = vi.mocked(apiClient.get);
const parkingGet = vi.mocked(parkingApiClient.get);

beforeEach(() => {
  identityGet.mockReset();
  parkingGet.mockReset();
});

describe('audit service', () => {
  it('reads a module through its own service client and drops empty filters', async () => {
    const page = { items: [], nextBeforeId: 12 };
    parkingGet.mockResolvedValue({ success: true, message: '', data: page });

    expect(await listAuditLogs('parking', { lotId: 'lot 1', beforeId: 42, action: undefined, entityId: '' })).toEqual(page);
    expect(parkingGet).toHaveBeenCalledWith('/audit-logs/parking?lotId=lot+1&beforeId=42');
    expect(identityGet).not.toHaveBeenCalled();
  });

  it('loads detail and reports envelope errors', async () => {
    const item = { id: 1 };
    identityGet.mockResolvedValueOnce({ success: true, message: '', data: item });
    expect(await getAuditLog('identity', 1)).toEqual(item);
    expect(identityGet).toHaveBeenCalledWith('/audit-logs/identity/1');

    identityGet.mockResolvedValueOnce({ success: false, message: 'Không được phép' });
    await expect(listAuditLogs('identity')).rejects.toThrow('Không được phép');

    identityGet.mockResolvedValueOnce({ success: true, message: '', data: undefined });
    await expect(listAuditLogs('identity')).rejects.toThrow('Không thể tải nhật ký');

    identityGet.mockResolvedValueOnce({ success: false, message: '' });
    await expect(getAuditLog('identity', 99)).rejects.toThrow('Không thể tải chi tiết');

    identityGet.mockResolvedValueOnce({ success: true, message: 'Thiếu dữ liệu', data: undefined });
    await expect(getAuditLog('identity', 100)).rejects.toThrow('Thiếu dữ liệu');
  });
});
