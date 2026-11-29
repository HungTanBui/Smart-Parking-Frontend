import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  checkinService,
  lotAccessErrorMessage,
  peakSurchargeNote,
  resolveSessionImageUrl,
} from '../checkin.service';
import { ApiError, sessionApiClient, SESSION_API_URL } from '../apiClient';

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
      await checkinService.confirmCheckOut({
        ...checkoutPayload,
        exitTicketCode: '  ',
        lostTicketReason: ' Đã xem CCCD ',
        lostTicketDocumentIds: ['doc-1', '  ', 'doc-2'],
      });
      const first = post.mock.calls[0][1] as FormData;
      const second = post.mock.calls[1][1] as FormData;
      expect(first.get('exitTicketCode')).toBe('a1b2c3');
      expect(first.has('lostTicketReason')).toBe(false);
      expect(first.has('lostTicketDocumentIds')).toBe(false);
      expect(second.has('exitTicketCode')).toBe(false);
      expect(second.get('lostTicketReason')).toBe('Đã xem CCCD');
      expect(second.getAll('lostTicketDocumentIds')).toEqual(['doc-1', 'doc-2']);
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

  describe('uploadLostTicketDocuments', () => {
    it('posts files as multipart field "files" to the session documents endpoint and returns document ids', async () => {
      const post = vi.spyOn(sessionApiClient, 'post').mockResolvedValueOnce({
        success: true,
        message: 'Đã tải lên',
        data: ['doc-1', 'doc-2'],
      } as never);

      const f1 = new File(['a'], 'cccd.jpg', { type: 'image/jpeg' });
      const f2 = new File(['b'], 'cavet.png', { type: 'image/png' });
      const res = await checkinService.uploadLostTicketDocuments('sess/1', [f1, f2]);

      expect(post.mock.calls[0][0]).toBe('/api/v1/sessions/sess%2F1/lost-ticket-documents');
      const form = post.mock.calls[0][1] as FormData;
      expect(form.getAll('files')).toEqual([f1, f2]);
      expect(res).toEqual({
        success: true,
        message: 'Đã tải lên',
        documentIds: ['doc-1', 'doc-2'],
      });
    });

    it('maps HTTP errors, lot-access refusals, empty replies, and network failures like check-out', async () => {
      const file = new File(['a'], 'cccd.jpg', { type: 'image/jpeg' });
      const post = vi.spyOn(sessionApiClient, 'post');

      post.mockRejectedValueOnce(new ApiError('Ảnh vượt quá 5 MB.', 400));
      expect(await checkinService.uploadLostTicketDocuments('sess-1', [file])).toEqual({
        success: false,
        message: 'Ảnh vượt quá 5 MB.',
      });

      post.mockRejectedValueOnce(new ApiError('raw', 403, undefined, 'LOT_NOT_MANAGED_BY_USER'));
      expect(await checkinService.uploadLostTicketDocuments('sess-1', [file])).toEqual({
        success: false,
        message: 'Bạn không quản lý bãi đỗ này nên không thể soát vé tại đây.',
      });

      post.mockRejectedValueOnce(new ApiError('Failed to fetch'));
      expect(await checkinService.uploadLostTicketDocuments('sess-1', [file])).toEqual({
        success: false,
        message: 'Không kết nối được hệ thống, chưa ghi nhận xe ra. Vui lòng thử lại.',
      });

      post.mockResolvedValueOnce({ success: false, message: '', data: [] } as never);
      expect(await checkinService.uploadLostTicketDocuments('sess-1', [file])).toEqual({
        success: false,
        message: 'Không tải được ảnh giấy tờ. Vui lòng thử lại.',
      });
    });
  });

  describe('getLostTicketDocuments and getLostTicketDocumentBlob', () => {
    it('lists lost-ticket documents from the encoded session URL and handles empty replies', async () => {
      const docs = [
        {
          id: 'doc-1',
          contentType: 'image/jpeg',
          sizeBytes: 1200,
          uploadedByUserId: 'staff-1',
          uploadedAtUtc: '2026-11-29T08:00:00Z',
          expiresAtUtc: '2026-12-29T08:00:00Z',
          isAvailable: true,
        },
      ];
      const get = vi
        .spyOn(sessionApiClient, 'get')
        .mockResolvedValueOnce({ success: true, message: 'OK', data: docs } as never)
        .mockResolvedValueOnce({ success: true, message: 'OK', data: null } as never);

      expect(await checkinService.getLostTicketDocuments('sess/1')).toEqual(docs);
      expect(get.mock.calls[0][0]).toBe('/api/v1/sessions/sess%2F1/lost-ticket-documents');
      expect(await checkinService.getLostTicketDocuments('sess-empty')).toEqual([]);
    });

    it('maps listing failures, lot-access refusals, and non-Error rejections like other session calls', async () => {
      const get = vi.spyOn(sessionApiClient, 'get');

      get.mockResolvedValueOnce({ success: false, message: 'Không có quyền truy cập.', data: null } as never);
      await expect(checkinService.getLostTicketDocuments('s-1')).rejects.toThrow('Không có quyền truy cập.');

      get.mockResolvedValueOnce({ success: false, message: '', data: null } as never);
      await expect(checkinService.getLostTicketDocuments('s-1')).rejects.toThrow(
        'Không thể tải danh sách ảnh giấy tờ mất vé.'
      );

      get.mockRejectedValueOnce(new ApiError('raw', 403, undefined, 'LOT_NOT_MANAGED_BY_USER'));
      await expect(checkinService.getLostTicketDocuments('s-1')).rejects.toThrow(
        'Bạn không quản lý bãi đỗ này nên không thể soát vé tại đây.'
      );

      get.mockRejectedValueOnce(new ApiError('Không tìm thấy phiên.', 404));
      await expect(checkinService.getLostTicketDocuments('s-1')).rejects.toThrow('Không tìm thấy phiên.');

      get.mockRejectedValueOnce(new Error('Network offline'));
      await expect(checkinService.getLostTicketDocuments('s-1')).rejects.toThrow('Network offline');

      get.mockRejectedValueOnce('unexpected');
      await expect(checkinService.getLostTicketDocuments('s-1')).rejects.toThrow(
        'Không thể tải danh sách ảnh giấy tờ mất vé.'
      );
    });

    it('fetches a lost-ticket document image as a Blob from the encoded URL', async () => {
      const blob = new Blob(['image-bytes'], { type: 'image/jpeg' });
      const get = vi
        .spyOn(sessionApiClient, 'get')
        .mockResolvedValueOnce({ success: true, message: 'OK', data: blob } as never);

      const res = await checkinService.getLostTicketDocumentBlob('sess/1', 'doc/2');
      expect(res).toBe(blob);
      expect(get).toHaveBeenCalledWith(
        '/api/v1/sessions/sess%2F1/lost-ticket-documents/doc%2F2',
        { responseType: 'blob' }
      );
    });

    it('maps blob fetch failures, invalid bodies, and lot-access refusals to ApiError', async () => {
      const get = vi.spyOn(sessionApiClient, 'get');

      get.mockResolvedValueOnce({ success: true, message: 'OK', data: null } as never);
      await expect(checkinService.getLostTicketDocumentBlob('s-1', 'd-1')).rejects.toThrow(
        'Không thể tải ảnh giấy tờ mất vé.'
      );

      get.mockResolvedValueOnce({ success: false, message: 'Không thể đọc tệp.', data: null } as never);
      await expect(checkinService.getLostTicketDocumentBlob('s-1', 'd-1')).rejects.toThrow(
        'Không thể đọc tệp.'
      );

      get.mockResolvedValueOnce({ success: false, message: '', data: null } as never);
      await expect(checkinService.getLostTicketDocumentBlob('s-1', 'd-1')).rejects.toThrow(
        'Không thể tải ảnh giấy tờ mất vé.'
      );

      get.mockRejectedValueOnce(new ApiError('raw', 403, undefined, 'LOT_NOT_MANAGED_BY_USER'));
      await expect(checkinService.getLostTicketDocumentBlob('s-1', 'd-1')).rejects.toThrow(
        'Bạn không quản lý bãi đỗ này nên không thể soát vé tại đây.'
      );

      get.mockRejectedValueOnce(new ApiError('Ảnh đã hết hạn.', 410));
      await expect(checkinService.getLostTicketDocumentBlob('s-1', 'd-1')).rejects.toThrow(
        'Ảnh đã hết hạn.'
      );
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

    it('returns null when lotId or entryTimeUtc is missing or feeVnd is non-numeric', async () => {
      expect(await checkinService.getFeeEstimate('', '2026-11-11T01:00:00Z')).toBeNull();
      expect(await checkinService.getFeeEstimate('lot-1', '')).toBeNull();
      vi.spyOn(sessionApiClient, 'get').mockResolvedValue({ success: true, message: '', data: {} } as never);
      expect(await checkinService.getFeeEstimate('lot-1', '2026-11-11T01:00:00Z')).toBeNull();
    });
  });

  describe('peakSurchargeNote & resolveSessionImageUrl', () => {
    it('classifies surcharge notes for prepaid, walk-in, override, and zero surcharges', () => {
      expect(peakSurchargeNote({ fee: 50000, peakSurchargeVnd: 0 })).toBeNull();
      expect(peakSurchargeNote({ fee: 50000, peakSurchargeVnd: null })).toBeNull();
      expect(peakSurchargeNote({ fee: 0, peakSurchargeVnd: 10000, reservationId: 'res-1' })).toBe('wholeStay');
      expect(peakSurchargeNote({ fee: 0, peakSurchargeVnd: 10000, ticketType: 'Vé tháng' })).toBe('wholeStay');
      expect(peakSurchargeNote({ fee: 0, peakSurchargeVnd: 10000, ticketType: 'Đặt trước' })).toBe('wholeStay');
      expect(peakSurchargeNote({ fee: 50000, peakSurchargeVnd: 10000, ticketType: 'Vãng lai' })).toBe('included');
      expect(peakSurchargeNote({ fee: 5000, peakSurchargeVnd: 10000, ticketType: 'Vãng lai' })).toBeNull();
    });

    it('resolves relative session image URLs against SESSION_API_URL origin and leaves external/data/blob URLs unchanged', () => {
      const origin = SESSION_API_URL.replace(/\/api\/v1\/?$/, '');
      expect(resolveSessionImageUrl(null)).toBe('');
      expect(resolveSessionImageUrl('https://cdn.example/a.jpg')).toBe('https://cdn.example/a.jpg');
      expect(resolveSessionImageUrl('http://localhost/a.jpg')).toBe('http://localhost/a.jpg');
      expect(resolveSessionImageUrl('data:image/png;base64,AAA')).toBe('data:image/png;base64,AAA');
      expect(resolveSessionImageUrl('blob:http://localhost/1')).toBe('blob:http://localhost/1');
      expect(resolveSessionImageUrl('/api/v1/sessions/1/entry-image')).toBe(`${origin}/api/v1/sessions/1/entry-image`);
      expect(resolveSessionImageUrl('/other/path.jpg')).toBe('/other/path.jpg');
    });
  });

  describe('recognizeVehiclePlate success & lookup/history/detail endpoints', () => {
    it('recognizes plate, resolves images, computes feeUnavailable and normalizes peakLines', async () => {
      const post = vi.spyOn(sessionApiClient, 'post').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          sessionId: 's-1',
          licensePlate: '51K-123.45',
          entryLicensePlate: '51K-123.45',
          confidence: 95,
          fullImageUrl: '/api/v1/sessions/s-1/full',
          croppedPlateUrl: '/api/v1/sessions/s-1/plate',
          entryFullImageUrl: '/api/v1/sessions/s-1/entry-full',
          entryCroppedPlateUrl: null,
          checkInDate: '2026-11-11',
          checkInTime: '08:00',
          assignedSlot: 'A-01',
          totalDuration: '1h',
          estimatedFee: null,
          status: 'valid',
          peakSurchargeVnd: 5000,
          peakLines: [{ kind: 'Peak', label: 'Cao điểm', start: '2026-11-11T01:00:00Z', end: '2026-11-11T02:00:00Z', scheduleStart: '08:00', scheduleEnd: '09:00', minutes: 60, multiplier: 1.2, amount: 5000 }],
        },
      } as never);

      const file = new File(['x'], 'gate.jpg', { type: 'image/jpeg' });
      const res = await checkinService.recognizeVehiclePlate(file, 'checkout', 'lot-1');
      const form = post.mock.calls[0][1] as FormData;
      expect(form.get('mode')).toBe('checkout');
      expect(form.get('lotId')).toBe('lot-1');
      expect(res.ticketType).toBe('Vãng lai');
      expect(res.feeUnavailable).toBe(true);
      expect(res.fullImageUrl).toContain('/api/v1/sessions/s-1/full');
      expect(res.entryCroppedPlateUrl).toBe('');
      expect(res.peakSurchargeVnd).toBe(5000);
      expect(res.peakLines).toHaveLength(1);

      post.mockResolvedValueOnce({ success: false, message: 'Mờ ảnh', data: null } as never);
      await expect(checkinService.recognizeVehiclePlate(file, 'checkin')).rejects.toThrow('Mờ ảnh');
    });

    it('lookupBookingForCheckIn returns data on success and null on missing inputs or errors', async () => {
      expect(await checkinService.lookupBookingForCheckIn('  ', 'lot-1')).toBeNull();
      expect(await checkinService.lookupBookingForCheckIn('51K-123.45')).toBeNull();

      const get = vi.spyOn(sessionApiClient, 'get');
      get.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { hasActiveBooking: true, reservationId: 'r-1', slotCode: 'A-01' },
      } as never);
      const found = await checkinService.lookupBookingForCheckIn(' 51K-123.45 ', 'lot-1');
      expect(found?.hasActiveBooking).toBe(true);
      expect(get).toHaveBeenCalledWith('/api/v1/sessions/booking-lookup?plate=51K-123.45&lotId=lot-1');

      get.mockRejectedValueOnce(new Error('offline'));
      expect(await checkinService.lookupBookingForCheckIn('51K-123.45', 'lot-1')).toBeNull();
    });

    it('lookupActiveSessionByPlate & lookupActiveSessionBySlot handle errors and fallback slot', async () => {
      const get = vi.spyOn(sessionApiClient, 'get');

      get.mockRejectedValueOnce(new ApiError('Not found', 404));
      expect(await checkinService.lookupActiveSessionByPlate('51K-123.45', 'lot-1', { throwOnError: true })).toBeNull();

      get.mockRejectedValueOnce(new ApiError('Server down', 503));
      await expect(checkinService.lookupActiveSessionByPlate('51K-123.45', 'lot-1', { throwOnError: true })).rejects.toThrow('Server down');

      get.mockRejectedValueOnce(new ApiError('Server down', 503));
      expect(await checkinService.lookupActiveSessionByPlate('51K-123.45', 'lot-1')).toBeNull();

      expect(await checkinService.lookupActiveSessionBySlot('   ')).toBeNull();
      get.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { ...sessionDto, slotCode: '' },
      } as never);
      const bySlot = await checkinService.lookupActiveSessionBySlot(' B-02 ', 'lot-1');
      expect(bySlot?.assignedSlotCode).toBe('B-02');

      get.mockRejectedValueOnce(new Error('err'));
      expect(await checkinService.lookupActiveSessionBySlot('B-02', 'lot-1')).toBeNull();
    });

    it('confirmCheckIn & confirmCheckOut send FormData attachments and map returned session', async () => {
      const post = vi.spyOn(sessionApiClient, 'post').mockResolvedValueOnce({
        success: true,
        message: '',
        data: {
          ...sessionDto,
          entryFullImageUrl: '/api/v1/sessions/s1/entry',
          entryCroppedPlateUrl: '/api/v1/sessions/s1/plate',
        },
      } as never);

      const file = new File(['x'], 'in.jpg', { type: 'image/jpeg' });
      const inRes = await checkinService.confirmCheckIn({
        licensePlate: '51K-123.45',
        checkInTime: '08:00',
        assignedSlot: 'A-01',
        confidence: 98,
        fullImageFile: file,
        croppedPlateUrl: 'data:image/jpeg;base64,abc',
        staffName: 'Nhân viên A',
        lotId: 'lot-1',
      });
      expect(inRes.success).toBe(true);
      expect(inRes.message).toContain('51K-123.45');
      expect(inRes.session?.entryFullImageUrl).toContain('/api/v1/sessions/s1/entry');
      const inForm = post.mock.calls[0][1] as FormData;
      expect(inForm.get('fullImage')).toBe(file);
      expect(inForm.get('staffName')).toBe('Nhân viên A');

      post.mockResolvedValueOnce({
        success: true,
        message: '',
        data: { ...sessionDto, totalFeeVnd: 30000 },
      } as never);
      const outRes = await checkinService.confirmCheckOut({
        ...checkoutPayload,
        sessionId: 's1',
        assignedSlot: 'A-01',
        imageUrl: 'data:image/jpeg;base64,full',
        croppedPlateUrl: 'data:image/jpeg;base64,crop',
        staffName: 'Nhân viên B',
      });
      expect(outRes.success).toBe(true);
      expect(outRes.session?.totalFee).toBe(30000);
      const outForm = post.mock.calls[1][1] as FormData;
      expect(outForm.get('sessionId')).toBe('s1');
      expect(outForm.get('fullImageDataUrl')).toBe('data:image/jpeg;base64,full');
    });

    it('getSessionHistory and getSessionDetail build queries, normalize peakLines, and handle fallbacks', async () => {
      const get = vi.spyOn(sessionApiClient, 'get');
      get.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { items: [{ id: 'h-1' }], totalCount: 1, page: 2, pageSize: 10, totalPages: 1 },
      } as never);

      const history = await checkinService.getSessionHistory({
        search: '51K',
        status: 'All',
        lotId: 'lot-1',
        page: 2,
        pageSize: 10,
      });
      expect(history.items).toHaveLength(1);
      const histUrl = String(get.mock.calls[0][0]);
      expect(histUrl).toContain('search=51K');
      expect(histUrl).not.toContain('status=All');

      get.mockRejectedValueOnce(new Error('down'));
      const emptyHist = await checkinService.getSessionHistory({ page: 3, pageSize: 15 });
      expect(emptyHist).toEqual({
        items: [],
        totalCount: 0,
        page: 3,
        pageNumber: 3,
        pageSize: 15,
        totalPages: 1,
      });

      get.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          id: 's1',
          peakLines: [{ kind: 'Peak', label: 'Cao điểm', start: '2026-11-11T01:00:00Z', end: '2026-11-11T02:00:00Z', scheduleStart: '08:00', scheduleEnd: '09:00', minutes: 60, multiplier: 1.2, amount: 5000 }],
        },
      } as never);
      const detail = await checkinService.getSessionDetail('s1');
      expect(detail?.peakLines).toHaveLength(1);

      get.mockRejectedValueOnce(new Error('down'));
      expect(await checkinService.getSessionDetail('s1')).toBeNull();
    });
  });

  describe('session mapping fallbacks', () => {
    it('maps a session DTO with legacy date fields and no total amount', async () => {
      vi.spyOn(sessionApiClient, 'get').mockResolvedValue({
        success: true,
        message: '',
        data: {
          id: 's-legacy',
          entryLicensePlate: '51K-123.45',
          slotCode: 'A-01',
          status: 'Active',
          checkInDate: '2026-11-11',
          checkInTime: '08:00',
          checkOutDate: '2026-11-11',
          checkOutTime: '10:00',
          totalDuration: '2h',
          entryConfidence: 91,
          entryFullImageUrl: '',
        },
      } as never);

      const res = await checkinService.lookupActiveSessionByPlate('51K-123.45', 'lot-1');

      expect(res?.checkInDate).toBe('2026-11-11');
      expect(res?.checkInTime).toBe('08:00');
      expect(res?.checkOutDate).toBe('2026-11-11');
      expect(res?.checkOutTime).toBe('10:00');
      expect(res?.totalFee).toBe(0);
      expect(res?.peakSurchargeVnd).toBeUndefined();
      expect(res?.peakLines).toBeUndefined();
    });

    it('maps peak fields of a session DTO that has them', async () => {
      vi.spyOn(sessionApiClient, 'get').mockResolvedValue({
        success: true,
        message: '',
        data: {
          ...sessionDto,
          peakSurchargeVnd: 7000,
          peakLines: [{ kind: 'Peak', label: 'Cao điểm', start: '2026-11-11T01:00:00Z', end: '2026-11-11T02:00:00Z', scheduleStart: '08:00', scheduleEnd: '09:00', minutes: 60, multiplier: 1.2, amount: 7000 }],
        },
      } as never);

      const res = await checkinService.lookupActiveSessionByPlate('51K-123.45', 'lot-1');

      expect(res?.peakSurchargeVnd).toBe(7000);
      expect(res?.peakLines).toHaveLength(1);
    });

    it('looks a session up without a lot id when the lane has no lot selected', async () => {
      const getSpy = vi.spyOn(sessionApiClient, 'get').mockResolvedValue({
        success: true,
        message: '',
        data: sessionDto,
      } as never);

      await checkinService.lookupActiveSessionByTicket('A1B2C3');
      await checkinService.lookupActiveSessionBySlot('A-01');
      await checkinService.lookupActiveSessionByPlate('51K-123.45');

      expect(getSpy.mock.calls[0][0]).toBe('/api/v1/sessions/active-lookup?ticket=A1B2C3');
      expect(getSpy.mock.calls[1][0]).toBe('/api/v1/sessions/active-lookup?slotCode=A-01');
      expect(getSpy.mock.calls[2][0]).toBe('/api/v1/sessions/active-lookup?plate=51K-123.45');
    });

    it('returns null when a lookup succeeds without a session', async () => {
      vi.spyOn(sessionApiClient, 'get').mockResolvedValue({ success: true, message: '', data: null } as never);

      expect(await checkinService.lookupActiveSessionByPlate('51K-123.45', 'lot-1')).toBeNull();
      expect(await checkinService.lookupActiveSessionByTicket('A1B2C3', 'lot-1')).toBeNull();
      expect(await checkinService.lookupActiveSessionBySlot('A-01', 'lot-1')).toBeNull();
    });

    it('gets a detail session without peak lines as-is', async () => {
      vi.spyOn(sessionApiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { id: 's2', totalFeeVnd: 25000 },
      } as never);

      expect(await checkinService.getSessionDetail('s2')).toEqual({ id: 's2', totalFeeVnd: 25000 });
    });
  });

  describe('check-in and check-out request details', () => {
    it('sends a full image data URL on check-in when no file is uploaded', async () => {
      const postSpy = vi.spyOn(sessionApiClient, 'post').mockResolvedValue({
        success: true,
        message: '',
        data: undefined,
      } as never);

      const res = await checkinService.confirmCheckIn({
        licensePlate: '51K-123.45',
        checkInTime: '08:00',
        assignedSlot: 'A-01',
        confidence: 90,
        imageUrl: 'data:image/jpeg;base64,full',
        lotId: 'lot-1',
      });

      const form = postSpy.mock.calls[0][1] as FormData;
      expect(form.get('fullImageDataUrl')).toBe('data:image/jpeg;base64,full');
      expect(form.has('fullImage')).toBe(false);
      expect(form.get('lotId')).toBe('lot-1');
      expect(res.session).toBeUndefined();
      expect(res.message).toBe('Đã cho xe 51K-123.45 vào bãi');
    });

    it('reports a non-ApiError exception on check-in as a network problem', async () => {
      vi.spyOn(sessionApiClient, 'post').mockRejectedValue(new Error('boom'));
      const res = await checkinService.confirmCheckIn({
        licensePlate: '51K-123.45',
        checkInTime: '08:00',
        assignedSlot: 'A-01',
        confidence: 90,
      });
      expect(res).toEqual({
        success: false,
        message: 'Không kết nối được hệ thống, chưa ghi nhận xe vào. Vui lòng thử lại.',
      });
    });

    it('keeps the server message for an HTTP error on check-in', async () => {
      vi.spyOn(sessionApiClient, 'post').mockRejectedValue(new ApiError('Ô đỗ không còn trống.', 409));
      const res = await checkinService.confirmCheckIn({
        licensePlate: '51K-123.45',
        checkInTime: '08:00',
        assignedSlot: 'A-01',
        confidence: 90,
      });
      expect(res).toEqual({ success: false, message: 'Ô đỗ không còn trống.' });
    });

    it('sends the cropped plate image and skips the optional fields a lane does not fill', async () => {
      const postSpy = vi.spyOn(sessionApiClient, 'post').mockResolvedValue({
        success: true,
        message: 'ok',
        data: undefined,
      } as never);

      await checkinService.confirmCheckOut({
        entryLicensePlate: '51K-123.45',
        exitLicensePlate: '51K-123.45',
        checkInTime: 'x',
        checkOutTime: 'y',
        croppedPlateUrl: 'data:image/jpeg;base64,crop',
        lostTicketReason: '   ',
      });

      const form = postSpy.mock.calls[0][1] as FormData;
      expect(form.get('croppedPlateDataUrl')).toBe('data:image/jpeg;base64,crop');
      expect(form.has('lostTicketReason')).toBe(false);
      expect(form.has('staffName')).toBe(false);
      expect(form.has('assignedSlot')).toBe(false);
      expect(form.has('lotId')).toBe(false);
      expect(form.get('confidence')).toBe('0');
    });

    it('falls back to the generic checkout message when the backend sends none', async () => {
      vi.spyOn(sessionApiClient, 'post').mockResolvedValue({
        success: true,
        message: '',
        data: undefined,
      } as never);
      const res = await checkinService.confirmCheckOut(checkoutPayload);
      expect(res.message).toBe('Đã cho xe 51K-123.45 ra bãi');
      expect(res.session).toBeUndefined();
    });
  });

  describe('history and detail edge cases', () => {
    it('loads history without filters and falls back to a single page when the reply is empty', async () => {
      const getSpy = vi.spyOn(sessionApiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: null,
      } as never);

      const history = await checkinService.getSessionHistory();

      expect(getSpy.mock.calls[0][0]).toBe('/api/v1/sessions/history');
      expect(history).toEqual({
        items: [],
        totalCount: 0,
        page: 1,
        pageNumber: 1,
        pageSize: 20,
        totalPages: 1,
      });
    });

    it('passes a concrete status filter through to the query', async () => {
      const getSpy = vi.spyOn(sessionApiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { items: [], totalCount: 0, page: 1, pageSize: 20, totalPages: 1 },
      } as never);

      await checkinService.getSessionHistory({ status: 'Active', lotId: 'lot-1' });

      const url = String(getSpy.mock.calls[0][0]);
      expect(url).toContain('status=Active');
      expect(url).toContain('lotId=lot-1');
    });
  });

  describe('recognizeVehiclePlate fallbacks', () => {
    it('labels a booking recognition as a reservation and keeps a zero cockpit fee visible', async () => {
      vi.spyOn(sessionApiClient, 'post').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          sessionId: 's-2',
          licensePlate: '51K-123.45',
          entryLicensePlate: '51K-123.45',
          reservationId: 'res-1',
          confidence: 95,
          fullImageUrl: '',
          croppedPlateUrl: '',
          checkInDate: '2026-11-11',
          checkInTime: '08:00',
          assignedSlot: 'A-01',
          totalDuration: '0h',
          estimatedFee: 0,
          status: 'valid',
        },
      } as never);

      const res = await checkinService.recognizeVehiclePlate(new File(['x'], 'gate.jpg'), 'checkin', 'lot-1');

      expect(res.ticketType).toBe('Đặt trước');
      expect(res.feeUnavailable).toBe(false);
      expect(res.peakSurchargeVnd).toBeUndefined();
      expect(res.peakLines).toBeUndefined();
    });

    it('throws the default message when the recognition reply carries no body at all', async () => {
      vi.spyOn(sessionApiClient, 'post').mockResolvedValueOnce({
        success: false,
        message: '',
        data: null,
      } as never);

      await expect(
        checkinService.recognizeVehiclePlate(new File(['x'], 'a.jpg'), 'checkin')
      ).rejects.toThrow('Không nhận diện được biển số.');
    });
  });

  describe('uploaded images replace inline data URLs', () => {
    it('sends the uploaded exit image and skips the inline URL', async () => {
      const postSpy = vi.spyOn(sessionApiClient, 'post').mockResolvedValue({
        success: true,
        message: 'ok',
        data: undefined,
      } as never);

      const file = new File(['x'], 'exit.jpg', { type: 'image/jpeg' });
      await checkinService.confirmCheckOut({
        ...checkoutPayload,
        fullImageFile: file,
        imageUrl: 'data:image/jpeg;base64,ignored',
      });

      const form = postSpy.mock.calls[0][1] as FormData;
      expect(form.get('fullImage')).toBe(file);
      expect(form.has('fullImageDataUrl')).toBe(false);
    });
  });

  describe('lookups that return no session body', () => {
    it('returns null from the booking lookup when the success reply has no data', async () => {
      vi.spyOn(sessionApiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: '',
        data: null,
      } as never);

      expect(await checkinService.lookupBookingForCheckIn('51K-123.45', 'lot-1')).toBeNull();
    });

    it('returns null when the session detail reply is empty', async () => {
      vi.spyOn(sessionApiClient, 'get').mockResolvedValueOnce({
        success: true,
        message: '',
        data: null,
      } as never);

      expect(await checkinService.getSessionDetail('s-empty')).toBeNull();
    });

    it('keeps the requested page and page size in the history fallback after an error', async () => {
      vi.spyOn(sessionApiClient, 'get').mockRejectedValueOnce(new Error('down'));

      const history = await checkinService.getSessionHistory({ page: 4, pageSize: 25 });

      expect(history.page).toBe(4);
      expect(history.pageNumber).toBe(4);
      expect(history.pageSize).toBe(25);
    });

    it('defaults to the first page of 20 rows when a filtered history request fails', async () => {
      vi.spyOn(sessionApiClient, 'get').mockRejectedValueOnce(new Error('down'));

      const history = await checkinService.getSessionHistory({ search: '51K' });

      expect(history.page).toBe(1);
      expect(history.pageNumber).toBe(1);
      expect(history.pageSize).toBe(20);
    });
  });
});
