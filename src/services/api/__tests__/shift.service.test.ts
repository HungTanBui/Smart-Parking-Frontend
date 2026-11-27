import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ShiftService } from '../shift.service';
import { workforceApiClient } from '../apiClient';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';

const ok = <T>(data: T) => ({ success: true, message: 'OK', data });
const empty = { success: true, message: 'OK', data: undefined };

const assignment: ShiftAssignment = {
  id: 'asg-1',
  shiftId: 'shift-1',
  shiftName: 'Ca sáng',
  staffUserId: 'staff-1',
  workDate: '2026-11-02',
  positionId: 'pos-1',
  position: 'Cổng vào',
  note: null,
  startsAt: '2026-11-02T01:00:00Z',
  endsAt: '2026-11-02T09:00:00Z',
  breakMinutes: 30,
  breakStartsAt: null,
  breakEndsAt: null,
  lotId: 'lot-1',
  lotName: null,
  attendance: null,
  phase: 'Upcoming',
  isLate: false,
  lateMinutes: 0,
  isEarlyLeave: false,
  earlyLeaveMinutes: 0,
};

describe('ShiftService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  describe('Manager shifts & schedule', () => {
    it('getShifts calls GET /manager/parking-lots/{lotId}/shifts with includeInactive and defaults to []', async () => {
      const getSpy = vi.spyOn(workforceApiClient, 'get').mockResolvedValue(ok([{ id: 'shift-1' }]) as any);
      await ShiftService.getShifts('lot-1');
      expect(getSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/shifts?includeInactive=false');

      await ShiftService.getShifts('lot 2', true);
      expect(getSpy).toHaveBeenLastCalledWith('/manager/parking-lots/lot%202/shifts?includeInactive=true');

      getSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.getShifts('lot-1')).toEqual([]);
    });

    it('createShift posts to /shifts and returns null when data is missing', async () => {
      const postSpy = vi.spyOn(workforceApiClient, 'post').mockResolvedValueOnce(ok({ id: 'shift-1' }) as any);
      const values = { name: 'Ca sáng', startTime: '06:00', endTime: '14:00', breakMinutes: 30, breakStartTime: '09:45' };

      const created = await ShiftService.createShift('lot-1', values);
      expect(postSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/shifts', values);
      expect(created?.id).toBe('shift-1');

      postSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.createShift('lot-1', values)).toBeNull();
    });

    it('updateShift puts to /shifts/{shiftId} (encoded) and returns null when data is missing', async () => {
      const putSpy = vi.spyOn(workforceApiClient, 'put').mockResolvedValueOnce(ok({ id: 'shift/1' }) as any);
      const values = { name: 'Ca chiều', startTime: '14:00', endTime: '22:00', breakMinutes: 0, breakStartTime: null };

      const updated = await ShiftService.updateShift('lot-1', 'shift/1', values);
      expect(putSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/shifts/shift%2F1', values);
      expect(updated?.id).toBe('shift/1');

      putSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.updateShift('lot-1', 'shift-1', values)).toBeNull();
    });

    it('deactivateShift deletes /shifts/{shiftId}', async () => {
      const deleteSpy = vi.spyOn(workforceApiClient, 'delete').mockResolvedValueOnce(empty as any);
      await ShiftService.deactivateShift('lot-1', 'shift-1');
      expect(deleteSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/shifts/shift-1');
    });

    it('manages lot positions (get, create, update, deactivate)', async () => {
      const getSpy = vi.spyOn(workforceApiClient, 'get').mockResolvedValueOnce(ok([{ id: 'pos-1' }]) as any);
      expect(await ShiftService.getPositions('lot-1')).toEqual([{ id: 'pos-1' }]);
      expect(getSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/positions?includeInactive=false');

      getSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.getPositions('lot-1', true)).toEqual([]);
      expect(getSpy).toHaveBeenLastCalledWith('/manager/parking-lots/lot-1/positions?includeInactive=true');

      const postSpy = vi.spyOn(workforceApiClient, 'post').mockResolvedValueOnce(ok({ id: 'pos-2' }) as any);
      expect((await ShiftService.createPosition('lot-1', { name: 'Cổng ra', displayOrder: 1 }))?.id).toBe('pos-2');
      postSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.createPosition('lot-1', { name: 'Cổng ra', displayOrder: 1 })).toBeNull();

      const putSpy = vi.spyOn(workforceApiClient, 'put').mockResolvedValueOnce(ok({ id: 'pos-2' }) as any);
      expect(
        (await ShiftService.updatePosition('lot-1', 'pos/2', { name: 'Cổng A', displayOrder: 2, isActive: true }))?.id
      ).toBe('pos-2');
      expect(putSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/positions/pos%2F2', {
        name: 'Cổng A',
        displayOrder: 2,
        isActive: true,
      });
      putSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.updatePosition('lot-1', 'pos-2', { name: 'Cổng A', displayOrder: 2, isActive: false })).toBeNull();

      const deleteSpy = vi.spyOn(workforceApiClient, 'delete').mockResolvedValueOnce(empty as any);
      await ShiftService.deactivatePosition('lot-1', 'pos/2');
      expect(deleteSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/positions/pos%2F2');
    });

    it('getSchedule builds the date query and defaults to an empty schedule', async () => {
      const getSpy = vi.spyOn(workforceApiClient, 'get').mockResolvedValue(
        ok({ from: '2026-11-02', to: '2026-11-08', staff: [], assignments: [] }) as any
      );

      await ShiftService.getSchedule('lot-1', '2026-11-02', '2026-11-08');
      expect(getSpy).toHaveBeenCalledWith(
        '/manager/parking-lots/lot-1/schedule?from=2026-11-02&to=2026-11-08'
      );

      await ShiftService.getSchedule('lot-1');
      expect(getSpy).toHaveBeenLastCalledWith('/manager/parking-lots/lot-1/schedule');

      getSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.getSchedule('lot-1', '2026-11-02', '2026-11-08')).toEqual({
        from: '2026-11-02',
        to: '2026-11-08',
        staff: [],
        assignments: [],
        vacancies: [],
      });

      getSpy.mockResolvedValueOnce(
        ok({
          from: '2026-11-02',
          to: '2026-11-08',
          staff: [],
          assignments: [],
          vacancies: [{ id: 'vac-1', shiftId: 'shift-1', reasonText: 'nghỉ phép' }],
        }) as any
      );
      const withVacancy = await ShiftService.getSchedule('lot-1', '2026-11-02', '2026-11-08');
      expect(withVacancy.vacancies).toHaveLength(1);
    });

    it('assignShifts posts the request to /schedule and defaults to []', async () => {
      const postSpy = vi.spyOn(workforceApiClient, 'post').mockResolvedValueOnce(ok([assignment]) as any);
      const request = {
        shiftId: 'shift-1',
        staffUserId: 'staff-1',
        dates: ['2026-11-02', '2026-11-03'],
        positionId: 'pos-1',
        note: 'Ca sáng',
      };

      const result = await ShiftService.assignShifts('lot-1', request);
      expect(postSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/schedule', request);
      expect(result).toHaveLength(1);

      postSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.assignShifts('lot-1', request)).toEqual([]);
    });

    it('removeAssignment deletes /schedule/{assignmentId} and supports keepVacancy', async () => {
      const deleteSpy = vi.spyOn(workforceApiClient, 'delete').mockResolvedValue(empty as any);
      await ShiftService.removeAssignment('lot-1', 'asg-1');
      expect(deleteSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/schedule/asg-1');

      await ShiftService.removeAssignment('lot-1', 'asg/2', true);
      expect(deleteSpy).toHaveBeenLastCalledWith('/manager/parking-lots/lot-1/schedule/asg%2F2?keepVacancy=true');
    });

    it('getReplacements fetches /schedule/{assignmentId}/replacements and defaults to []', async () => {
      const candidates = [{ staffUserId: 'u-2', fullName: 'Bình', available: true, reason: null }];
      const getSpy = vi.spyOn(workforceApiClient, 'get').mockResolvedValueOnce(ok(candidates) as any);

      expect(await ShiftService.getReplacements('lot-1', 'asg/1')).toEqual(candidates);
      expect(getSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/schedule/asg%2F1/replacements');

      getSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.getReplacements('lot-1', 'asg-1')).toEqual([]);
    });

    it('replaceStaff posts { staffUserId, reason } to /schedule/{assignmentId}/replace', async () => {
      const postSpy = vi.spyOn(workforceApiClient, 'post').mockResolvedValueOnce(ok(assignment) as any);

      const updated = await ShiftService.replaceStaff('lot-1', 'asg/1', 'staff-2', 'Bận việc gia đình');
      expect(postSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/schedule/asg%2F1/replace', {
        staffUserId: 'staff-2',
        reason: 'Bận việc gia đình',
      });
      expect(updated).toEqual(assignment);

      postSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.replaceStaff('lot-1', 'asg-1', 'staff-2', 'Lý do')).toBeNull();
    });

    it('getVacancyCandidates fetches /schedule/vacancies/{vacancyId}/candidates and defaults to []', async () => {
      const candidates = [{ staffUserId: 'u-3', fullName: 'Chi', available: true, reason: null }];
      const getSpy = vi.spyOn(workforceApiClient, 'get').mockResolvedValueOnce(ok(candidates) as any);

      expect(await ShiftService.getVacancyCandidates('lot-1', 'vac/1')).toEqual(candidates);
      expect(getSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/schedule/vacancies/vac%2F1/candidates');

      getSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.getVacancyCandidates('lot-1', 'vac-1')).toEqual([]);
    });

    it('fillVacancy posts { staffUserId } to /schedule/vacancies/{vacancyId}/fill', async () => {
      const postSpy = vi.spyOn(workforceApiClient, 'post').mockResolvedValueOnce(ok(assignment) as any);

      const created = await ShiftService.fillVacancy('lot-1', 'vac/1', 'staff-3');
      expect(postSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/schedule/vacancies/vac%2F1/fill', {
        staffUserId: 'staff-3',
      });
      expect(created).toEqual(assignment);

      postSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.fillVacancy('lot-1', 'vac-1', 'staff-3')).toBeNull();
    });

    it('dismissVacancy deletes /schedule/vacancies/{vacancyId}', async () => {
      const deleteSpy = vi.spyOn(workforceApiClient, 'delete').mockResolvedValueOnce(empty as any);
      await ShiftService.dismissVacancy('lot-1', 'vac/1');
      expect(deleteSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/schedule/vacancies/vac%2F1');
    });
  });

  describe('Staff shifts & clock in/out', () => {
    it('getMyShifts queries /staff/shifts with the date range and defaults to []', async () => {
      const getSpy = vi.spyOn(workforceApiClient, 'get').mockResolvedValue(ok([assignment]) as any);

      const shifts = await ShiftService.getMyShifts('2026-11-01', '2026-11-08');
      expect(getSpy).toHaveBeenCalledWith('/staff/shifts?from=2026-11-01&to=2026-11-08');
      expect(shifts).toHaveLength(1);

      await ShiftService.getMyShifts();
      expect(getSpy).toHaveBeenLastCalledWith('/staff/shifts');

      getSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.getMyShifts()).toEqual([]);
    });

    it('getCurrentShift reads /staff/shifts/current and returns null when there is none', async () => {
      const getSpy = vi.spyOn(workforceApiClient, 'get').mockResolvedValueOnce(ok(assignment) as any);

      expect(await ShiftService.getCurrentShift()).toEqual(assignment);
      expect(getSpy).toHaveBeenCalledWith('/staff/shifts/current');

      getSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.getCurrentShift()).toBeNull();
    });

    it('clockIn posts the body to /staff/shifts/{id}/clock-in', async () => {
      const postSpy = vi.spyOn(workforceApiClient, 'post').mockResolvedValueOnce(ok(assignment) as any);
      const body = {
        latitude: 10.77,
        longitude: 106.7,
        faceImages: ['data:image/jpeg;base64,abc'],
        challenge: 'turnLeft' as const,
      };

      const result = await ShiftService.clockIn('asg-1', body);
      expect(postSpy).toHaveBeenCalledWith('/staff/shifts/asg-1/clock-in', body);
      expect(result).toEqual(assignment);

      postSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.clockIn('asg-1')).toBeNull();
      expect(postSpy).toHaveBeenLastCalledWith('/staff/shifts/asg-1/clock-in', {});
    });

    it('clockOut posts the body to /staff/shifts/{id}/clock-out', async () => {
      const postSpy = vi.spyOn(workforceApiClient, 'post').mockResolvedValueOnce(ok(assignment) as any);

      await ShiftService.clockOut('asg-1', { challenge: 'turnRight' });
      expect(postSpy).toHaveBeenCalledWith('/staff/shifts/asg-1/clock-out', { challenge: 'turnRight' });

      postSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.clockOut('asg-1')).toBeNull();
    });

    it('getFaceChallenge reads /staff/face-challenge and falls back to turnLeft', async () => {
      const getSpy = vi.spyOn(workforceApiClient, 'get').mockResolvedValueOnce(ok({ challenge: 'turnRight' }) as any);

      expect(await ShiftService.getFaceChallenge()).toBe('turnRight');
      expect(getSpy).toHaveBeenCalledWith('/staff/face-challenge');

      getSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.getFaceChallenge()).toBe('turnLeft');
    });

    it('submitCorrection posts to /staff/shifts/{id}/corrections and returns null when data is missing', async () => {
      const postSpy = vi.spyOn(workforceApiClient, 'post').mockResolvedValueOnce(ok({ id: 'corr-1' }) as any);
      const body = { requestedClockIn: '2026-11-02T01:10:00Z', reason: 'Quên chấm công vào' };

      const created = await ShiftService.submitCorrection('asg-1', body);
      expect(postSpy).toHaveBeenCalledWith('/staff/shifts/asg-1/corrections', body);
      expect(created?.id).toBe('corr-1');

      postSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.submitCorrection('asg-1', body)).toBeNull();
    });

    it('getMyAttendance queries /staff/attendance and defaults to []', async () => {
      const getSpy = vi.spyOn(workforceApiClient, 'get').mockResolvedValueOnce(ok([assignment]) as any);

      await ShiftService.getMyAttendance('2026-11-01', '2026-11-08');
      expect(getSpy).toHaveBeenCalledWith('/staff/attendance?from=2026-11-01&to=2026-11-08');

      getSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.getMyAttendance()).toEqual([]);
      expect(getSpy).toHaveBeenLastCalledWith('/staff/attendance');
    });
  });

  describe('Manager attendance', () => {
    it('getAttendance sends from/to/status with the page and defaults to an empty page', async () => {
      const getSpy = vi
        .spyOn(workforceApiClient, 'get')
        .mockResolvedValue(ok({ items: [{ assignmentId: 'asg-1' }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1 }) as any);

      const rows = await ShiftService.getAttendance('lot-1', {
        from: '2026-11-01',
        to: '2026-11-07',
        status: 'late',
      });
      expect(getSpy).toHaveBeenCalledWith(
        '/manager/parking-lots/lot-1/attendance?from=2026-11-01&to=2026-11-07&status=late&page=1&pageSize=20'
      );
      expect(rows.items).toHaveLength(1);

      await ShiftService.getAttendance('lot-1', {}, 3, 12);
      expect(getSpy).toHaveBeenLastCalledWith('/manager/parking-lots/lot-1/attendance?page=3&pageSize=12');

      getSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.getAttendance('lot-1')).toEqual({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 });
    });

    it('editAttendance patches /attendance/{assignmentId} and returns null when data is missing', async () => {
      const patchSpy = vi.spyOn(workforceApiClient, 'patch').mockResolvedValueOnce(ok({ assignmentId: 'asg-1' }) as any);
      const body = { clockInAt: '2026-11-02T01:05:00Z', clockOutAt: null, reason: 'Sửa theo bảng chấm công giấy' };

      const updated = await ShiftService.editAttendance('lot-1', 'asg-1', body);
      expect(patchSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/attendance/asg-1', body);
      expect(updated?.assignmentId).toBe('asg-1');

      patchSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.editAttendance('lot-1', 'asg-1', body)).toBeNull();
    });

    it('getAttendanceHistory reads /attendance/{assignmentId}/history and defaults to []', async () => {
      const getSpy = vi.spyOn(workforceApiClient, 'get').mockResolvedValueOnce(ok([{ id: 'chg-1' }]) as any);

      await ShiftService.getAttendanceHistory('lot-1', 'asg-1');
      expect(getSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/attendance/asg-1/history');

      getSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.getAttendanceHistory('lot-1', 'asg-1')).toEqual([]);
    });

    it('approveAttendance posts the ids and normalizes the result defaults', async () => {
      const postSpy = vi.spyOn(workforceApiClient, 'post').mockResolvedValueOnce(
        ok({ approved: 2, skipped: 1 }) as any
      );

      expect(await ShiftService.approveAttendance('lot-1', ['a', 'b', 'c'], 'Duyệt hàng loạt')).toEqual({
        approved: 2,
        skipped: 1,
      });
      expect(postSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/attendance/approve', {
        assignmentIds: ['a', 'b', 'c'],
        note: 'Duyệt hàng loạt',
      });

      postSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.approveAttendance('lot-1', ['a'])).toEqual({ approved: 0, skipped: 0 });
      expect(postSpy).toHaveBeenLastCalledWith('/manager/parking-lots/lot-1/attendance/approve', {
        assignmentIds: ['a'],
        note: undefined,
      });
    });

    it('getCorrections filters by status (default Pending) with the page and defaults to an empty page', async () => {
      const getSpy = vi.spyOn(workforceApiClient, 'get').mockResolvedValue(ok({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 }) as any);

      await ShiftService.getCorrections('lot-1');
      expect(getSpy).toHaveBeenCalledWith(
        '/manager/parking-lots/lot-1/attendance/corrections?status=Pending&page=1&pageSize=20'
      );

      await ShiftService.getCorrections('lot-1', 'Approved');
      expect(getSpy).toHaveBeenLastCalledWith(
        '/manager/parking-lots/lot-1/attendance/corrections?status=Approved&page=1&pageSize=20'
      );

      getSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.getCorrections('lot-1')).toEqual({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 });
    });

    it('approveCorrection posts to /corrections/{id}/approve and returns null when data is missing', async () => {
      const postSpy = vi.spyOn(workforceApiClient, 'post').mockResolvedValueOnce(ok({ id: 'corr-1' }) as any);

      const approved = await ShiftService.approveCorrection('lot-1', 'corr-1', 'Đồng ý');
      expect(postSpy).toHaveBeenCalledWith(
        '/manager/parking-lots/lot-1/attendance/corrections/corr-1/approve',
        { note: 'Đồng ý' }
      );
      expect(approved?.id).toBe('corr-1');

      postSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.approveCorrection('lot-1', 'corr-1')).toBeNull();
    });

    it('rejectCorrection posts the required note to /corrections/{id}/reject', async () => {
      const postSpy = vi.spyOn(workforceApiClient, 'post').mockResolvedValueOnce(ok({ id: 'corr-1' }) as any);

      const rejected = await ShiftService.rejectCorrection('lot-1', 'corr-1', 'Giờ không đúng');
      expect(postSpy).toHaveBeenCalledWith(
        '/manager/parking-lots/lot-1/attendance/corrections/corr-1/reject',
        { note: 'Giờ không đúng' }
      );
      expect(rejected?.id).toBe('corr-1');

      postSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.rejectCorrection('lot-1', 'corr-1', 'Giờ không đúng')).toBeNull();
    });

    it('getSummary sends the range and defaults to []', async () => {
      const getSpy = vi.spyOn(workforceApiClient, 'get').mockResolvedValueOnce(ok([{ staffUserId: 's1' }]) as any);

      await ShiftService.getSummary('lot-1', '2026-11-01', '2026-11-30');
      expect(getSpy).toHaveBeenCalledWith(
        '/manager/parking-lots/lot-1/attendance/summary?from=2026-11-01&to=2026-11-30'
      );

      getSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.getSummary('lot-1', '2026-11-01', '2026-11-30')).toEqual([]);
    });

    it('downloadSummaryCsv fetches the CSV with the auth token and reads the file name', async () => {
      localStorage.setItem('spacein_access_token', 'token-123');
      const blob = new Blob(['Mã nhân viên'], { type: 'text/csv' });
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => blob,
        headers: {
          get: (key: string) =>
            key === 'Content-Disposition'
              ? 'attachment; filename="cham-cong-LOT-1-2026-11-01-2026-11-30.csv"'
              : null,
        },
      });
      global.fetch = fetchMock;

      const file = await ShiftService.downloadSummaryCsv('lot-1', '2026-11-01', '2026-11-30');

      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe(
        'http://localhost:5010/api/v1/manager/parking-lots/lot-1/attendance/summary.csv?from=2026-11-01&to=2026-11-30'
      );
      expect(init.method).toBe('GET');
      expect(init.headers).toEqual({ Authorization: 'Bearer token-123' });
      expect(file.blob).toBe(blob);
      expect(file.fileName).toBe('cham-cong-LOT-1-2026-11-01-2026-11-30.csv');
    });

    it('downloadSummaryCsv decodes filename* and falls back on a default name', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => new Blob(['csv']),
        headers: {
          get: () => `attachment; filename*=UTF-8''${encodeURIComponent('cham-cong-bãi-1.csv')}`,
        },
      });
      global.fetch = fetchMock;

      const file = await ShiftService.downloadSummaryCsv('lot-1', '2026-11-01', '2026-11-30');
      expect(file.fileName).toBe('cham-cong-bãi-1.csv');

      fetchMock.mockResolvedValueOnce({
        ok: true,
        blob: async () => new Blob(['csv']),
        headers: { get: () => null },
      });
      const fallback = await ShiftService.downloadSummaryCsv('lot-1', '2026-11-01', '2026-11-30');
      expect(fallback.fileName).toBe('cham-cong-2026-11-01-2026-11-30.csv');
    });

    it('downloadSummaryCsv throws an ApiError with the server message and code', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ message: 'Khoảng thống kê tối đa 31 ngày.', errorCode: 'ATTENDANCE_TIME_INVALID' }),
      });
      global.fetch = fetchMock;

      await expect(ShiftService.downloadSummaryCsv('lot-1', '2026-01-01', '2026-12-31')).rejects.toMatchObject({
        message: 'Khoảng thống kê tối đa 31 ngày.',
        status: 400,
        code: 'ATTENDANCE_TIME_INVALID',
      });

      // Malformed filename* and invalid JSON error body without token
      fetchMock.mockResolvedValueOnce({
        ok: true,
        blob: async () => new Blob(['csv']),
        headers: { get: () => "attachment; filename*=UTF-8''%E0%A4%A" },
      });
      const malformed = await ShiftService.downloadSummaryCsv('lot-1', '2026-11-01', '2026-11-30');
      expect(malformed.fileName).toBe('cham-cong-2026-11-01-2026-11-30.csv');

      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => {
          throw new Error('not json');
        },
      });
      await expect(ShiftService.downloadSummaryCsv('lot-1', '2026-11-01', '2026-11-30')).rejects.toMatchObject({
        message: 'Lỗi máy chủ (503)',
        status: 503,
      });
    });

    it('lockPeriod posts the range to /locks and returns null when data is missing', async () => {
      const postSpy = vi.spyOn(workforceApiClient, 'post').mockResolvedValueOnce(ok({ id: 'lock-1' }) as any);

      const lock = await ShiftService.lockPeriod('lot-1', '2026-11-01', '2026-11-30');
      expect(postSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/attendance/locks', {
        from: '2026-11-01',
        to: '2026-11-30',
      });
      expect(lock?.id).toBe('lock-1');

      postSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.lockPeriod('lot-1', '2026-11-01', '2026-11-30')).toBeNull();
    });

    it('getLocks reads /locks and defaults to []', async () => {
      const getSpy = vi.spyOn(workforceApiClient, 'get').mockResolvedValueOnce(ok([{ id: 'lock-1' }]) as any);

      await ShiftService.getLocks('lot-1');
      expect(getSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/attendance/locks');

      getSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.getLocks('lot-1')).toEqual([]);
    });
  });

  describe('Face', () => {
    it('checkFacePose posts the image to /staff/face/check and defaults safely', async () => {
      const pose = {
        faceFound: true,
        issue: null,
        yaw: 0.04,
        frontal: true,
        box: { x: 1, y: 2, width: 3, height: 4 },
        imageWidth: 480,
        imageHeight: 360,
      };
      const postSpy = vi.spyOn(workforceApiClient, 'post').mockResolvedValueOnce(ok(pose) as any);

      expect(await ShiftService.checkFacePose('data:image/jpeg;base64,abc')).toEqual(pose);
      expect(postSpy).toHaveBeenCalledWith('/staff/face/check', { image: 'data:image/jpeg;base64,abc' });

      postSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.checkFacePose('data:image/jpeg;base64,abc')).toEqual({
        faceFound: false,
        issue: null,
        yaw: null,
        frontal: false,
        box: null,
        imageWidth: 0,
        imageHeight: 0,
      });
    });

    it('getMyFace reads /staff/face and returns null when there is no enrollment', async () => {
      const enrollment = {
        id: 'face-1',
        status: 'PendingApproval',
        createdAt: '2026-11-01T03:00:00Z',
        reviewedAt: null,
        rejectReason: null,
        hasApprovedTemplate: false,
      };
      const getSpy = vi.spyOn(workforceApiClient, 'get').mockResolvedValueOnce(ok(enrollment) as any);

      expect(await ShiftService.getMyFace()).toEqual(enrollment);
      expect(getSpy).toHaveBeenCalledWith('/staff/face');

      getSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.getMyFace()).toBeNull();
    });

    it('enrollFace posts images, challenge and consent', async () => {
      const postSpy = vi.spyOn(workforceApiClient, 'post').mockResolvedValueOnce(
        ok({ id: 'face-1', status: 'PendingApproval', hasApprovedTemplate: true }) as any
      );

      const info = await ShiftService.enrollFace(['img-1'], 'turnLeft');
      expect(info?.hasApprovedTemplate).toBe(true);
      expect(postSpy).toHaveBeenCalledWith('/staff/face', {
        images: ['img-1'],
        challenge: 'turnLeft',
        consent: true,
      });
      expect(info?.id).toBe('face-1');

      postSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.enrollFace(['img-1'], 'turnRight', false)).toBeNull();
      expect(postSpy).toHaveBeenLastCalledWith('/staff/face', {
        images: ['img-1'],
        challenge: 'turnRight',
        consent: false,
      });
    });

    it('withdrawFace deletes /staff/face', async () => {
      const deleteSpy = vi.spyOn(workforceApiClient, 'delete').mockResolvedValueOnce(empty as any);
      await ShiftService.withdrawFace();
      expect(deleteSpy).toHaveBeenCalledWith('/staff/face');
    });

    it('getFaceEnrollments filters by status (default PendingApproval) with the page and defaults to an empty page', async () => {
      const getSpy = vi.spyOn(workforceApiClient, 'get').mockResolvedValue(ok({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 }) as any);

      await ShiftService.getFaceEnrollments('lot-1');
      expect(getSpy).toHaveBeenCalledWith(
        '/manager/parking-lots/lot-1/face-enrollments?status=PendingApproval&page=1&pageSize=20'
      );

      await ShiftService.getFaceEnrollments('lot-1', 'Approved');
      expect(getSpy).toHaveBeenLastCalledWith(
        '/manager/parking-lots/lot-1/face-enrollments?status=Approved&page=1&pageSize=20'
      );

      getSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.getFaceEnrollments('lot-1')).toEqual({ items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 });
    });

    it('approveFaceEnrollment posts to /face-enrollments/{id}/approve', async () => {
      const postSpy = vi.spyOn(workforceApiClient, 'post').mockResolvedValueOnce(ok({ id: 'enr-1' }) as any);

      expect((await ShiftService.approveFaceEnrollment('lot-1', 'enr-1'))?.id).toBe('enr-1');
      expect(postSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/face-enrollments/enr-1/approve');

      postSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.approveFaceEnrollment('lot-1', 'enr-1')).toBeNull();
    });

    it('rejectFaceEnrollment posts the reason to /face-enrollments/{id}/reject', async () => {
      const postSpy = vi.spyOn(workforceApiClient, 'post').mockResolvedValueOnce(ok({ id: 'enr-1' }) as any);

      expect((await ShiftService.rejectFaceEnrollment('lot-1', 'enr-1', 'Ảnh mờ'))?.id).toBe('enr-1');
      expect(postSpy).toHaveBeenCalledWith('/manager/parking-lots/lot-1/face-enrollments/enr-1/reject', {
        reason: 'Ảnh mờ',
      });

      postSpy.mockResolvedValueOnce(empty as any);
      expect(await ShiftService.rejectFaceEnrollment('lot-1', 'enr-1', 'Ảnh mờ')).toBeNull();
    });
  });
});
