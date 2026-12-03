import { describe, expect, it, vi, beforeEach } from 'vitest';
import { apiClient, parkingApiClient, sessionApiClient } from '../apiClient';
import { getAuditLog, listAuditLogs, summarizeAuditLogs } from '../audit.service';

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
const sessionGet = vi.mocked(sessionApiClient.get);

beforeEach(() => {
  identityGet.mockReset();
  parkingGet.mockReset();
  sessionGet.mockReset();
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

  it('reports default and server messages for remaining listAuditLogs and getAuditLog failure cases', async () => {
    identityGet.mockResolvedValueOnce({ success: false, message: '' });
    await expect(listAuditLogs('identity')).rejects.toThrow('Không thể tải nhật ký');

    identityGet.mockResolvedValueOnce({ success: true, message: 'Hết phiên', data: undefined });
    await expect(listAuditLogs('identity')).rejects.toThrow('Hết phiên');

    identityGet.mockResolvedValueOnce({ success: false, message: 'Không tìm thấy' });
    await expect(getAuditLog('identity', 2)).rejects.toThrow('Không tìm thấy');

    identityGet.mockResolvedValueOnce({ success: true, message: '', data: undefined });
    await expect(getAuditLog('identity', 3)).rejects.toThrow('Không thể tải chi tiết');
  });

  it('summarizes a module with and without filters while dropping pagination params', async () => {
    const summary = { fromUtc: '2026-01-01T00:00:00Z', toUtc: '2026-01-02T00:00:00Z', total: 3, items: [] };
    sessionGet.mockResolvedValueOnce({ success: true, message: '', data: summary });

    expect(await summarizeAuditLogs('session')).toEqual(summary);
    expect(sessionGet).toHaveBeenCalledWith('/audit-logs/session/summary');

    sessionGet.mockResolvedValueOnce({ success: true, message: '', data: summary });
    expect(
      await summarizeAuditLogs('session', {
        lotId: 'lot-1',
        actionPrefix: 'gate.',
        beforeId: 50,
        pageSize: 25,
        action: '',
        outcome: undefined,
      })
    ).toEqual(summary);
    expect(sessionGet).toHaveBeenLastCalledWith('/audit-logs/session/summary?lotId=lot-1&actionPrefix=gate.');
  });

  it('reports server or default errors when summarizeAuditLogs fails', async () => {
    identityGet.mockResolvedValueOnce({ success: false, message: 'Lỗi thống kê' });
    await expect(summarizeAuditLogs('identity')).rejects.toThrow('Lỗi thống kê');

    identityGet.mockResolvedValueOnce({ success: false, message: '' });
    await expect(summarizeAuditLogs('identity')).rejects.toThrow('Không thể tải thống kê nhật ký');

    identityGet.mockResolvedValueOnce({ success: true, message: 'Thiếu thống kê', data: undefined });
    await expect(summarizeAuditLogs('identity')).rejects.toThrow('Thiếu thống kê');

    identityGet.mockResolvedValueOnce({ success: true, message: '', data: undefined });
    await expect(summarizeAuditLogs('identity')).rejects.toThrow('Không thể tải thống kê nhật ký');
  });
});
