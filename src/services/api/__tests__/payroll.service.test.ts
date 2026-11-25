import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PayrollService, currentUserId, formatMoney } from '../payroll.service';
import { workforceApiClient, ApiError } from '../apiClient';

const ok = <T>(data: T) => ({ success: true, message: 'OK', data });
const LOT = '/manager/parking-lots/lot%201/payroll';
const adjustment = { bonus: 100000, advance: 0, deduction: 0, note: 'Thưởng' };
const profile = {
  payGradeId: 'g-1',
  contractType: 'Official',
  baseSalaryOverride: null,
  dependants: 1,
  mealAllowance: 730000,
  otherAllowance: 0,
  employmentStartDate: '2025-01-01',
} as never;

type Method = 'get' | 'post' | 'put';
interface Case {
  name: string;
  call: () => Promise<unknown>;
  method: Method;
  url: string;
  body?: unknown;
}

const cases: Case[] = [
  { name: 'getLotSetting', call: () => PayrollService.getLotSetting('lot 1'), method: 'get', url: `${LOT}/settings` },
  {
    name: 'saveLotSetting',
    call: () => PayrollService.saveLotSetting('lot 1', 2, 'Sunday'),
    method: 'put',
    url: `${LOT}/settings`,
    body: { region: 2, weeklyRestDay: 'Sunday' },
  },
  { name: 'getGrades (active only)', call: () => PayrollService.getGrades('lot 1'), method: 'get', url: `${LOT}/grades?includeInactive=false` },
  { name: 'getGrades (all)', call: () => PayrollService.getGrades('lot 1', true), method: 'get', url: `${LOT}/grades?includeInactive=true` },
  { name: 'saveGrade (create)', call: () => PayrollService.saveGrade('lot 1', { code: 'S1' } as never), method: 'post', url: `${LOT}/grades`, body: { code: 'S1' } },
  {
    name: 'saveGrade (update)',
    call: () => PayrollService.saveGrade('lot 1', { code: 'S1' } as never, 'g/1'),
    method: 'put',
    url: `${LOT}/grades/g%2F1`,
    body: { code: 'S1' },
  },
  { name: 'getLotHolidays', call: () => PayrollService.getLotHolidays('lot 1', 2026), method: 'get', url: `${LOT}/holidays?year=2026` },
  {
    name: 'addLotHoliday',
    call: () => PayrollService.addLotHoliday('lot 1', '2026-06-01', 'Thành lập bãi'),
    method: 'post',
    url: `${LOT}/holidays`,
    body: { date: '2026-06-01', name: 'Thành lập bãi', repeatsYearly: false },
  },
  {
    name: 'addLotHoliday (yearly)',
    call: () => PayrollService.addLotHoliday('lot 1', '2026-06-01', 'Thành lập bãi', true),
    method: 'post',
    url: `${LOT}/holidays`,
    body: { date: '2026-06-01', name: 'Thành lập bãi', repeatsYearly: true },
  },
  { name: 'getLotProfiles', call: () => PayrollService.getLotProfiles('lot 1'), method: 'get', url: `${LOT}/profiles` },
  { name: 'saveLotProfile', call: () => PayrollService.saveLotProfile('lot 1', 'u/1', profile), method: 'put', url: `${LOT}/profiles/u%2F1`, body: profile },
  { name: 'getLotPeriods', call: () => PayrollService.getLotPeriods('lot 1'), method: 'get', url: `${LOT}/periods` },
  { name: 'createLotPeriod', call: () => PayrollService.createLotPeriod('lot 1', 2026, 10), method: 'post', url: `${LOT}/periods`, body: { year: 2026, month: 10 } },
  { name: 'getLotPeriod', call: () => PayrollService.getLotPeriod('lot 1', 'p-1'), method: 'get', url: `${LOT}/periods/p-1` },
  { name: 'getLotPayslip', call: () => PayrollService.getLotPayslip('lot 1', 'p-1', 's-1'), method: 'get', url: `${LOT}/periods/p-1/payslips/s-1` },
  { name: 'recalculateLotPeriod', call: () => PayrollService.recalculateLotPeriod('lot 1', 'p-1'), method: 'post', url: `${LOT}/periods/p-1/recalculate`, body: {} },
  {
    name: 'adjustLotPayslip',
    call: () => PayrollService.adjustLotPayslip('lot 1', 'p-1', 's-1', adjustment),
    method: 'put',
    url: `${LOT}/periods/p-1/payslips/s-1/adjustments`,
    body: adjustment,
  },
  { name: 'getLotOvertime (all)', call: () => PayrollService.getLotOvertime('lot 1'), method: 'get', url: `${LOT}/overtime` },
  { name: 'getLotOvertime (status)', call: () => PayrollService.getLotOvertime('lot 1', 'Pending'), method: 'get', url: `${LOT}/overtime?status=Pending` },
  {
    name: 'reviewOvertime',
    call: () => PayrollService.reviewOvertime('lot 1', 'o-1', true, 'OK'),
    method: 'post',
    url: `${LOT}/overtime/o-1/review`,
    body: { approve: true, note: 'OK' },
  },
  {
    name: 'reviewOvertime (no note)',
    call: () => PayrollService.reviewOvertime('lot 1', 'o-1', false),
    method: 'post',
    url: `${LOT}/overtime/o-1/review`,
    body: { approve: false, note: null },
  },
  { name: 'getLotLeave', call: () => PayrollService.getLotLeave('lot 1', 'Approved'), method: 'get', url: `${LOT}/leave?status=Approved` },
  { name: 'getLeaveImpact', call: () => PayrollService.getLeaveImpact('lot 1', 'l/1'), method: 'get', url: `${LOT}/leave/l%2F1/impact` },
  {
    name: 'reviewLeave (blank note becomes null)',
    call: () => PayrollService.reviewLeave('lot 1', 'l-1', false, ''),
    method: 'post',
    url: `${LOT}/leave/l-1/review`,
    body: { approve: false, note: null },
  },
  {
    name: 'reviewLeave (with replacements)',
    call: () => PayrollService.reviewLeave('lot 1', 'l-1', true, 'OK', [{ assignmentId: 'a-1', staffUserId: 'u-2' }]),
    method: 'post',
    url: `${LOT}/leave/l-1/review`,
    body: { approve: true, note: 'OK', replacements: [{ assignmentId: 'a-1', staffUserId: 'u-2' }] },
  },
  {
    name: 'reviewLeave (empty replacements omitted)',
    call: () => PayrollService.reviewLeave('lot 1', 'l-1', true, '', []),
    method: 'post',
    url: `${LOT}/leave/l-1/review`,
    body: { approve: true, note: null },
  },
  { name: 'getLotSwaps', call: () => PayrollService.getLotSwaps('lot 1'), method: 'get', url: `${LOT}/swaps` },
  { name: 'reviewSwap', call: () => PayrollService.reviewSwap('lot 1', 'w-1', true), method: 'post', url: `${LOT}/swaps/w-1/review`, body: { approve: true, note: null } },
  { name: 'getRuleSets', call: () => PayrollService.getRuleSets(), method: 'get', url: '/admin/payroll/rule-sets' },
  { name: 'addRuleSet', call: () => PayrollService.addRuleSet({ effectiveFrom: '2027-01-01' } as never), method: 'post', url: '/admin/payroll/rule-sets', body: { effectiveFrom: '2027-01-01' } },
  { name: 'getHolidays', call: () => PayrollService.getHolidays(2026), method: 'get', url: '/admin/payroll/holidays?year=2026' },
  {
    name: 'addHoliday',
    call: () => PayrollService.addHoliday('2026-09-02', 'Quốc khánh'),
    method: 'post',
    url: '/admin/payroll/holidays',
    body: { date: '2026-09-02', name: 'Quốc khánh', repeatsYearly: false },
  },
  {
    name: 'addHoliday (yearly)',
    call: () => PayrollService.addHoliday('2026-09-02', 'Quốc khánh', true),
    method: 'post',
    url: '/admin/payroll/holidays',
    body: { date: '2026-09-02', name: 'Quốc khánh', repeatsYearly: true },
  },
  {
    name: 'changeLotPeriod (approve)',
    call: () => PayrollService.changeLotPeriod('lot 1', 'p-1', 'approve'),
    method: 'post',
    url: `${LOT}/periods/p-1/approve`,
    body: {},
  },
  {
    name: 'changeLotPeriod (mark-paid sends paidOn)',
    call: () => PayrollService.changeLotPeriod('lot 1', 'p-1', 'mark-paid', '2026-11-05'),
    method: 'post',
    url: `${LOT}/periods/p-1/mark-paid`,
    body: { paidOn: '2026-11-05' },
  },
  { name: 'getMyPayslips', call: () => PayrollService.getMyPayslips(), method: 'get', url: '/staff/payslips' },
  {
    name: 'submitOvertime',
    call: () => PayrollService.submitOvertime('a-1', '2026-11-02T10:00:00Z', '2026-11-02T12:00:00Z', 'Đông khách'),
    method: 'post',
    url: '/staff/overtime-requests',
    body: { assignmentId: 'a-1', startsAt: '2026-11-02T10:00:00Z', endsAt: '2026-11-02T12:00:00Z', reason: 'Đông khách' },
  },
  { name: 'getMyOvertime', call: () => PayrollService.getMyOvertime(), method: 'get', url: '/staff/overtime-requests' },
  {
    name: 'submitLeave',
    call: () => PayrollService.submitLeave('Annual', '2026-11-20', '2026-11-21', 'Việc nhà'),
    method: 'post',
    url: '/staff/leave-requests',
    body: { type: 'Annual', fromDate: '2026-11-20', toDate: '2026-11-21', reason: 'Việc nhà' },
  },
  { name: 'getMyLeave', call: () => PayrollService.getMyLeave(2026), method: 'get', url: '/staff/leave-requests?year=2026' },
  { name: 'cancelLeave', call: () => PayrollService.cancelLeave('l-1'), method: 'post', url: '/staff/leave-requests/l-1/cancel', body: {} },
  { name: 'getSwapCandidates', call: () => PayrollService.getSwapCandidates(), method: 'get', url: '/staff/shift-swaps/candidates' },
  {
    name: 'createSwap (give away, no message)',
    call: () => PayrollService.createSwap('a-1', 'c-1', null),
    method: 'post',
    url: '/staff/shift-swaps',
    body: { assignmentId: 'a-1', colleagueId: 'c-1', colleagueAssignmentId: null, message: null },
  },
  {
    name: 'createSwap (exchange)',
    call: () => PayrollService.createSwap('a-1', 'c-1', 'a-2', 'Đổi giúp mình'),
    method: 'post',
    url: '/staff/shift-swaps',
    body: { assignmentId: 'a-1', colleagueId: 'c-1', colleagueAssignmentId: 'a-2', message: 'Đổi giúp mình' },
  },
  { name: 'getMySwaps', call: () => PayrollService.getMySwaps(), method: 'get', url: '/staff/shift-swaps' },
  { name: 'respondSwap', call: () => PayrollService.respondSwap('w-1', 'accept'), method: 'post', url: '/staff/shift-swaps/w-1/accept', body: {} },
];

describe('PayrollService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(cases)('$name calls $method $url and returns the data', async ({ call, method, url, body }) => {
    const spy = vi.spyOn(workforceApiClient, method).mockResolvedValue(ok({ id: 'x' }) as never);

    const result = await call();

    expect(result).toEqual({ id: 'x' });
    if (body === undefined) expect(spy).toHaveBeenCalledWith(url);
    else expect(spy).toHaveBeenCalledWith(url, body);
  });

  it('deleteHoliday calls DELETE and returns nothing', async () => {
    const spy = vi.spyOn(workforceApiClient, 'delete').mockResolvedValue(ok(undefined) as never);

    await expect(PayrollService.deleteHoliday('h 1')).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalledWith('/admin/payroll/holidays/h%201');
  });

  it('deleteLotHoliday calls DELETE on the lot and returns nothing', async () => {
    const spy = vi.spyOn(workforceApiClient, 'delete').mockResolvedValue(ok(undefined) as never);

    await expect(PayrollService.deleteLotHoliday('lot 1', 'h 1')).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalledWith(`${LOT}/holidays/h%201`);
  });

  it('throws an ApiError with the server message, errors and code when the call fails', async () => {
    vi.spyOn(workforceApiClient, 'get').mockResolvedValue({
      success: false,
      message: 'Bảng lương đã chốt.',
      data: null,
      errors: { period: ['locked'] },
      errorCode: 'PAYROLL_LOCKED',
    } as never);

    const error = await PayrollService.getLotPeriod('lot 1', 'p-1').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ message: 'Bảng lương đã chốt.', status: 400, errors: { period: ['locked'] }, code: 'PAYROLL_LOCKED' });
  });

  it('falls back to its own message when a successful response has no data or no message', async () => {
    const spy = vi.spyOn(workforceApiClient, 'get').mockResolvedValueOnce({ success: true, message: 'OK', data: null } as never);
    await expect(PayrollService.getRuleSets()).rejects.toThrow('OK');

    spy.mockResolvedValueOnce({ success: false, message: '', data: undefined, errorCode: null } as never);
    const error = await PayrollService.getRuleSets().catch((e: unknown) => e);
    expect(error).toMatchObject({ message: 'Không tải được tham số luật.', code: undefined });
  });

  describe('CSV downloads', () => {
    const csv = (headers: Record<string, string>, status = 200, json: unknown = null) =>
      vi.fn().mockResolvedValue({
        ok: status < 400,
        status,
        headers: new Headers(headers),
        blob: () => Promise.resolve(new Blob(['a,b'])),
        json: () => (json === null ? Promise.reject(new Error('not json')) : Promise.resolve(json)),
      });

    it('sends the access token and reads the encoded file name', async () => {
      localStorage.setItem('spacein_access_token', 'tok');
      const fetchMock = csv({ 'Content-Disposition': "attachment; filename*=UTF-8''bang-luong%2010-2026.csv" });
      vi.stubGlobal('fetch', fetchMock);

      const file = await PayrollService.downloadLotPeriod('lot 1', 'p-1');

      expect(file.fileName).toBe('bang-luong 10-2026.csv');
      expect(fetchMock.mock.calls[0][0]).toMatch(/\/manager\/parking-lots\/lot%201\/payroll\/periods\/p-1\/export\.csv$/);
      expect(fetchMock.mock.calls[0][1]).toEqual({ method: 'GET', headers: { Authorization: 'Bearer tok' } });
    });

    it('uses the fallback name and no header when signed out and the server gives no file name', async () => {
      const fetchMock = csv({});
      vi.stubGlobal('fetch', fetchMock);

      const file = await PayrollService.downloadLotPeriod('lot 1', 'p-1');

      expect(file.fileName).toBe('bang-luong.csv');
      expect(fetchMock.mock.calls[0][0]).toMatch(/\/payroll\/periods\/p-1\/export\.csv$/);
      expect(fetchMock.mock.calls[0][1].headers).toEqual({});
    });

    it('throws the server message on an error response', async () => {
      vi.stubGlobal('fetch', csv({}, 404, { message: 'Không tìm thấy bảng lương.', errorCode: 'NOT_FOUND' }));

      await expect(PayrollService.downloadLotPeriod('lot 1', 'p-1')).rejects.toMatchObject({ message: 'Không tìm thấy bảng lương.', status: 404, code: 'NOT_FOUND' });
    });

    it('throws a generic message when the error body is not JSON', async () => {
      vi.stubGlobal('fetch', csv({}, 500));

      await expect(PayrollService.downloadLotPeriod('lot 1', 'p-1')).rejects.toMatchObject({ message: 'Lỗi máy chủ (500)', status: 500, code: undefined });
    });
  });
});

describe('currentUserId', () => {
  const token = (payload: object) => `h.${btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_')}.s`;

  beforeEach(() => localStorage.clear());

  it('returns null when nobody is signed in or the token has no payload', () => {
    expect(currentUserId()).toBeNull();
    localStorage.setItem('spacein_access_token', 'broken');
    expect(currentUserId()).toBeNull();
  });

  it('reads the sub claim, then the .NET name identifier claim', () => {
    localStorage.setItem('spacein_access_token', token({ sub: 'user-1' }));
    expect(currentUserId()).toBe('user-1');

    localStorage.setItem('spacein_access_token', token({ 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier': 'user-2' }));
    expect(currentUserId()).toBe('user-2');
  });

  it('returns null when the claim is not a string or the payload is not JSON', () => {
    localStorage.setItem('spacein_access_token', token({ sub: 42 }));
    expect(currentUserId()).toBeNull();

    localStorage.setItem('spacein_access_token', 'h.@@@.s');
    expect(currentUserId()).toBeNull();
  });
});

describe('formatMoney', () => {
  it('rounds and formats Vietnamese dong', () => {
    expect(formatMoney(7979500.4)).toBe(`${(7979500).toLocaleString('vi-VN')} đ`);
    expect(formatMoney(0)).toBe('0 đ');
  });
});
