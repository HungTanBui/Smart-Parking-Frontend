import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parkingPolicyService } from '../parking-policy.service';
import { ParkingLotService } from '../parking-lot.service';
import { ApiError } from '../apiClient';

const BASE = 'http://localhost:5002/api/v1';
const LOT = '11111111-2222-3333-4444-555555555555';

const okResponse = (data: unknown) => ({
  ok: true,
  status: 200,
  headers: { get: () => 'application/json' },
  json: async () => ({ success: true, message: 'OK', data }),
});

const lastCall = (mock: ReturnType<typeof vi.fn>) => {
  const [url, init] = mock.mock.calls[mock.mock.calls.length - 1];
  return { url: url as string, method: init.method as string, body: init.body ? JSON.parse(init.body) : undefined };
};

describe('parkingPolicyService', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.restoreAllMocks();
    fetchMock = vi.fn().mockResolvedValue(okResponse({}));
    global.fetch = fetchMock as unknown as typeof fetch;
    localStorage.setItem('spacein_access_token', 'customer-token');
  });

  it('GET customer policy resolves a lot code to its Guid first', async () => {
    vi.spyOn(ParkingLotService, 'resolveLotId').mockResolvedValue(LOT);
    fetchMock.mockResolvedValueOnce(okResponse({ policyVersionId: 'v1', accepted: false }));

    const policy = await parkingPolicyService.getLotPolicy('bai-xe-nguyen-hue');

    expect(ParkingLotService.resolveLotId).toHaveBeenCalledWith('bai-xe-nguyen-hue');
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/parking-lots/${LOT}/policy`, method: 'GET' });
    expect(policy).toMatchObject({ policyVersionId: 'v1', accepted: false });
  });

  it('POST acceptance sends the version id', async () => {
    fetchMock.mockResolvedValueOnce(okResponse({ policyVersionId: 'v1', accepted: true, acceptedAt: '2026-11-17T01:00:00Z' }));

    const result = await parkingPolicyService.acceptLotPolicy(LOT, 'v1');

    expect(lastCall(fetchMock)).toEqual({ url: `${BASE}/parking-lots/${LOT}/policy/acceptances`, method: 'POST', body: { policyVersionId: 'v1' } });
    expect(result.acceptedAt).toBe('2026-11-17T01:00:00Z');
  });

  it('keeps the server error code (POLICY_VERSION_OUTDATED) on the thrown ApiError', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 400,
      headers: { get: () => 'application/json' },
      json: async () => ({
        success: false,
        message: 'Chính sách bãi đỗ vừa được cập nhật. Vui lòng đọc lại và đồng ý phiên bản mới.',
        errorCode: 'POLICY_VERSION_OUTDATED',
      }),
    });

    const error = await parkingPolicyService.acceptLotPolicy(LOT, 'old').catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe('POLICY_VERSION_OUTDATED');
    expect(error.status).toBe(400);
    expect(error.message).toMatch(/vừa được cập nhật/);
  });

  it('calls the 5 manager routes with the right verbs', async () => {
    const state = { published: null, draft: null, defaultPolicy: { policyVersionId: 'd1' } };
    fetchMock.mockResolvedValue(okResponse(state));
    const draft = { title: 'Nội quy', clauses: [{ title: 'A', body: 'B' }] };

    await parkingPolicyService.getManagerPolicy(LOT);
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/manager/parking-lots/${LOT}/policy`, method: 'GET' });

    await parkingPolicyService.saveDraft(LOT, draft);
    expect(lastCall(fetchMock)).toEqual({ url: `${BASE}/manager/parking-lots/${LOT}/policy/draft`, method: 'PUT', body: draft });

    await parkingPolicyService.publishDraft(LOT);
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/manager/parking-lots/${LOT}/policy/publish`, method: 'POST' });

    await parkingPolicyService.discardDraft(LOT);
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/manager/parking-lots/${LOT}/policy/draft`, method: 'DELETE' });

    const result = await parkingPolicyService.resetToDefault(LOT);
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/manager/parking-lots/${LOT}/policy`, method: 'DELETE' });
    expect(result).toEqual(state);
  });

  it('calls the 2 manager history routes', async () => {
    const history = [{ policyVersionId: 'v 2', versionNumber: 2, status: 'Published' }];
    fetchMock.mockResolvedValueOnce(okResponse(history));

    expect(await parkingPolicyService.getPolicyHistory(LOT)).toEqual(history);
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/manager/parking-lots/${LOT}/policy/history`, method: 'GET' });

    fetchMock.mockResolvedValueOnce(okResponse({ policyVersionId: 'v 2', contentHash: 'abc' }));
    const detail = await parkingPolicyService.getPolicyVersion(LOT, 'v 2');
    expect(lastCall(fetchMock)).toMatchObject({ url: `${BASE}/manager/parking-lots/${LOT}/policy/versions/v%202`, method: 'GET' });
    expect(detail.contentHash).toBe('abc');
  });

  it('returns an empty history as an empty list, not an error', async () => {
    fetchMock.mockResolvedValueOnce(okResponse([]));
    await expect(parkingPolicyService.getPolicyHistory(LOT)).resolves.toEqual([]);
  });

  it('treats a response without data as an error', async () => {
    fetchMock.mockResolvedValueOnce(okResponse(null));
    await expect(parkingPolicyService.getManagerPolicy(LOT)).rejects.toBeInstanceOf(ApiError);

    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ success: true, message: '', data: undefined }),
    });
    await expect(parkingPolicyService.getManagerPolicy(LOT)).rejects.toThrow(
      'Máy chủ không trả về dữ liệu chính sách bãi đỗ.'
    );
  });
});
