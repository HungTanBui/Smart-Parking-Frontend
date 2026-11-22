import { describe, it, expect, vi, beforeEach } from 'vitest';
import { checkinService, lotAccessErrorMessage } from '../checkin.service';
import { ApiError, sessionApiClient } from '../apiClient';

const sessionDto = {
  id: 's1',
  sessionCode: 'SC1',
  slotCode: 'A-01',
  status: 'Active',
  entryLicensePlate: '51K-123.45',
  entryDate: '11-11-2026',
  entryTime: '08:00:00',
  entryTimeUtc: '2026-11-11T01:00:00Z',
  entryFullImageUrl: '',
  entryConfidence: 90,
  totalDuration: '1h',
  totalFeeVnd: 0,
};

const checkoutPayload = {
  entryLicensePlate: '51K-123.45',
  exitLicensePlate: '51K-123.45',
  checkInTime: 'x',
  checkOutTime: 'y',
  lotId: 'lot-1',
};

describe('checkinService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('recognizeVehiclePlate', () => {
    it('throws instead of returning sample data when the service fails', async () => {
      vi.spyOn(sessionApiClient, 'post').mockRejectedValue(new ApiError('down'));
      await expect(
        checkinService.recognizeVehiclePlate(new File(['x'], 'a.jpg'), 'checkin', 'lot-1')
      ).rejects.toBeInstanceOf(ApiError);
    });
  });

  describe('confirmCheckOut', () => {
    it('does not send totalFee and always sends lotId', async () => {
      const post = vi
        .spyOn(sessionApiClient, 'post')
        .mockResolvedValue({ success: true, message: 'ok', data: undefined } as never);
      await checkinService.confirmCheckOut(checkoutPayload);
      const form = post.mock.calls[0][1] as FormData;
      expect(form.has('totalFee')).toBe(false);
      expect(form.get('lotId')).toBe('lot-1');
      expect(form.has('confirmPlateMismatch')).toBe(false);
    });

    it('sends confirmPlateMismatch when the staff confirmed the mismatch', async () => {
      const post = vi
        .spyOn(sessionApiClient, 'post')
        .mockResolvedValue({ success: true, message: 'ok', data: undefined } as never);
      await checkinService.confirmCheckOut({ ...checkoutPayload, confirmPlateMismatch: true });
      expect((post.mock.calls[0][1] as FormData).get('confirmPlateMismatch')).toBe('true');
    });

    it('sends the exit ticket code or the lost-ticket reason, trimmed, and nothing when blank (US-5.5)', async () => {
      const post = vi
        .spyOn(sessionApiClient, 'post')
        .mockResolvedValue({ success: true, message: 'ok', data: undefined } as never);
      await checkinService.confirmCheckOut({ ...checkoutPayload, exitTicketCode: ' a1b2c3 ' });
      await checkinService.confirmCheckOut({ ...checkoutPayload, exitTicketCode: '  ', lostTicketReason: ' Đã xem CCCD ' });
      const first = post.mock.calls[0][1] as FormData;
      const second = post.mock.calls[1][1] as FormData;
      expect(first.get('exitTicketCode')).toBe('a1b2c3');
      expect(first.has('lostTicketReason')).toBe(false);
      expect(second.has('exitTicketCode')).toBe(false);
      expect(second.get('lostTicketReason')).toBe('Đã xem CCCD');
    });

    it.each(['EXIT_CODE_REQUIRED', 'EXIT_CODE_MISMATCH'])('flags %s (400) with the backend message', async (code) => {
      vi.spyOn(sessionApiClient, 'post').mockRejectedValue(new ApiError('Số vé không khớp với xe này.', 400, undefined, code));
      const res = await checkinService.confirmCheckOut(checkoutPayload);
      expect(res).toEqual({ success: false, message: 'Số vé không khớp với xe này.', exitCodeProblem: true });
    });

    it('flags PLATE_MISMATCH (400) so the page can ask for confirmation', async () => {
      vi.spyOn(sessionApiClient, 'post').mockRejectedValue(
        new ApiError('Biển số không khớp', 400, undefined, 'PLATE_MISMATCH')
      );
      const res = await checkinService.confirmCheckOut(checkoutPayload);
      expect(res.success).toBe(false);
      expect(res.plateMismatch).toBe(true);
    });

    it('reports a network error (no status) as not recorded, never as success', async () => {
      vi.spyOn(sessionApiClient, 'post').mockRejectedValue(new ApiError('Failed to fetch'));
      const res = await checkinService.confirmCheckOut(checkoutPayload);
      expect(res).toEqual({
        success: false,
        message: 'Không kết nối được hệ thống, chưa ghi nhận xe ra. Vui lòng thử lại.',
      });
    });

    it('keeps the server message for an HTTP error', async () => {
      vi.spyOn(sessionApiClient, 'post').mockRejectedValue(new ApiError('Phiên không tồn tại', 404));
      const res = await checkinService.confirmCheckOut(checkoutPayload);
      expect(res).toEqual({ success: false, message: 'Phiên không tồn tại' });
    });
  });

  describe('lotAccessErrorMessage', () => {
    it('maps lot-access errorCodes to their own messages and ignores other errors', () => {
      expect(lotAccessErrorMessage(new ApiError('x', 400, undefined, 'LOT_ID_REQUIRED'))).toMatch(/Chưa chọn bãi/);
      expect(lotAccessErrorMessage(new ApiError('x', 403, undefined, 'LOT_NOT_MANAGED_BY_USER'))).toMatch(/không quản lý bãi/);
      expect(lotAccessErrorMessage(new ApiError('Chưa phân công', 403, undefined, 'STAFF_NOT_ASSIGNED_TO_LOT'))).toBe('Chưa phân công');
      expect(lotAccessErrorMessage(new ApiError('x', 400, undefined, 'PLATE_MISMATCH'))).toBeNull();
      expect(lotAccessErrorMessage(new Error('down'))).toBeNull();
    });

    it('is used for check-in refusals', async () => {
      vi.spyOn(sessionApiClient, 'post').mockRejectedValue(
        new ApiError('raw', 403, undefined, 'LOT_NOT_MANAGED_BY_USER')
      );
      const res = await checkinService.confirmCheckIn({ licensePlate: 'A', checkInTime: 'x', assignedSlot: 'A-01', confidence: 90 });
      expect(res).toEqual({ success: false, message: 'Bạn không quản lý bãi đỗ này nên không thể soát vé tại đây.' });
    });
  });

  describe('confirmCheckIn', () => {
    it('reports a network error as not recorded', async () => {
      vi.spyOn(sessionApiClient, 'post').mockRejectedValue(new Error('boom'));
      const res = await checkinService.confirmCheckIn({
        licensePlate: '51K-123.45',
        checkInTime: 'x',
        assignedSlot: 'A-01',
        confidence: 90,
      });
      expect(res).toEqual({
        success: false,
        message: 'Không kết nối được hệ thống, chưa ghi nhận xe vào. Vui lòng thử lại.',
      });
    });
  });

  describe('lookupActiveSession', () => {
    it('maps slotCode to assignedSlotCode when looking up by plate', async () => {
      vi.spyOn(sessionApiClient, 'get').mockResolvedValue({ success: true, message: '', data: sessionDto } as never);
      const res = await checkinService.lookupActiveSessionByPlate('  51K-123.45 ', 'lot-1');
      expect(res?.assignedSlotCode).toBe('A-01');
      expect(res?.checkInTime).toBe('08:00:00');
      expect(res?.entryTimeUtc).toBe('2026-11-11T01:00:00Z');
    });

    it('does not throw on an undefined plate', async () => {
      expect(await checkinService.lookupActiveSessionByPlate(undefined as unknown as string)).toBeNull();
    });
  });

  describe('walk-in ticket', () => {
    it('looks a car up by ticket number in the lot, and returns null for an unknown number', async () => {
      const get = vi
        .spyOn(sessionApiClient, 'get')
        .mockResolvedValueOnce({ success: true, message: '', data: sessionDto } as never)
        .mockRejectedValueOnce(new ApiError('Không tìm thấy phiên đỗ xe đang hoạt động.', 404));

      const found = await checkinService.lookupActiveSessionByTicket(' a1b2c3 ', 'lot-1');
      expect(found?.assignedSlotCode).toBe('A-01');
      expect(String(get.mock.calls[0][0])).toBe('/api/v1/sessions/active-lookup?ticket=a1b2c3&lotId=lot-1');
      expect(await checkinService.lookupActiveSessionByTicket('ZZZZZZ', 'lot-1')).toBeNull();
      expect(await checkinService.lookupActiveSessionByTicket('   ')).toBeNull();
      expect(get).toHaveBeenCalledTimes(2);
    });

    it('lets other lookup errors through so the staff sees them', async () => {
      vi.spyOn(sessionApiClient, 'get').mockRejectedValue(new ApiError('Mất kết nối.', 503));
      await expect(checkinService.lookupActiveSessionByTicket('A1B2C3', 'lot-1')).rejects.toThrow('Mất kết nối.');
    });

    it('gets the ticket of a session, and fails with the server message', async () => {
      const get = vi
        .spyOn(sessionApiClient, 'get')
        .mockResolvedValueOnce({ success: true, message: '', data: { ticketNumber: 'SES-20261122-A1B2C3' } } as never)
        .mockResolvedValueOnce({ success: false, message: 'Không tìm thấy vé gửi xe.', data: null } as never)
        .mockResolvedValueOnce({ success: false, message: '', data: null } as never);

      expect((await checkinService.getSessionTicket('s/1')).ticketNumber).toBe('SES-20261122-A1B2C3');
      expect(get.mock.calls[0][0]).toBe('/api/v1/sessions/s%2F1/ticket');
      await expect(checkinService.getSessionTicket('s-2')).rejects.toThrow('Không tìm thấy vé gửi xe.');
      await expect(checkinService.getSessionTicket('s-3')).rejects.toThrow('Không lấy được vé gửi xe.');
    });
  });

  describe('getFeeEstimate', () => {
    it('returns the fee from the backend', async () => {
      const get = vi.spyOn(sessionApiClient, 'get').mockResolvedValue({ success: true, message: '', data: { feeVnd: 25000 } } as never);
      const fee = await checkinService.getFeeEstimate('lot-1', '2026-11-11T01:00:00Z', '2026-11-11T03:00:00Z');
      expect(fee).toBe(25000);
      expect(String(get.mock.calls[0][0])).toContain('/api/v1/sessions/fee-estimate?lotId=lot-1');
    });

    it('returns null (not 0) when the estimate fails', async () => {
      vi.spyOn(sessionApiClient, 'get').mockRejectedValue(new ApiError('down'));
      expect(await checkinService.getFeeEstimate('lot-1', '2026-11-11T01:00:00Z')).toBeNull();
    });
  });
});
