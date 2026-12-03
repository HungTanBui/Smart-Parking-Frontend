import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { WalkInTicketDialog, WalkInTicketPanel, printTicket, ticketPrintHtml, ticketPriceLines } from '../WalkInTicket';
import { checkinService, type ParkingSessionSummary, type SessionTicket } from '@/services/api/checkin.service';
import { ApiError } from '@/services/api/apiClient';

const ticket = (overrides: Partial<SessionTicket> = {}): SessionTicket => ({
  sessionId: 's-1',
  ticketNumber: 'SES-20261122-A1B2C3',
  shortNumber: 'A1B2C3',
  parkingLotId: 'lot-b',
  parkingLotName: 'Bãi xe ngoài trời B',
  licensePlate: '51K-882.99',
  slotCode: 'B-A07',
  entryTimeUtc: '2026-11-22T01:30:00Z',
  entryDate: '22-11-2026',
  entryTime: '08:30:00',
  ticketType: 'Vãng lai',
  status: 'Active',
  firstBlockMinutes: 90,
  firstBlockPriceVnd: 30000,
  hourlyPriceVnd: 10000,
  overnightFeeVnd: 50000,
  ...overrides,
});

const session = (overrides: Partial<ParkingSessionSummary> = {}): ParkingSessionSummary => ({
  id: 's-1',
  sessionCode: 'SES-20261122-A1B2C3',
  entryLicensePlate: '51K-882.99',
  assignedSlotCode: 'B-A07',
  entryConfidence: 96,
  entryFullImageUrl: '',
  entryCroppedPlateUrl: '',
  checkInDate: '22-11-2026',
  checkInTime: '08:30:00',
  checkOutDate: '--',
  checkOutTime: '--:--:--',
  totalDuration: '--',
  totalFee: 0,
  status: 'Active',
  ...overrides,
});

describe('WalkInTicket', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('print page', () => {
    it('has the big short number, the whole number, the car, the slot and the locked prices', () => {
      const html = ticketPrintHtml(ticket());
      expect(html).toContain('<strong>A1B2C3</strong>');
      expect(html).toContain('SES-20261122-A1B2C3');
      expect(html).toContain('51K-882.99');
      expect(html).toContain('08:30:00 22-11-2026');
      expect(html).toContain('B-A07');
      expect(html).toContain('Bãi xe ngoài trời B');
      expect(ticketPriceLines(ticket())).toEqual(['90 phút đầu: 30.000 đ', 'Mỗi giờ tiếp theo: 10.000 đ', 'Qua đêm: 50.000 đ']);
    });

    it('escapes text so a lot name cannot inject markup, and falls back to SPACEIN without a lot name', () => {
      expect(ticketPrintHtml(ticket({ parkingLotName: '<img src=x onerror="alert(1)">' }))).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
      expect(ticketPrintHtml(ticket({ parkingLotName: null }))).toContain('<div class="lot">SPACEIN</div>');
    });

    it('opens the print dialog, and says so when the browser blocks the window', () => {
      const doc = { open: vi.fn(), write: vi.fn(), close: vi.fn() };
      const win = { document: doc, focus: vi.fn(), print: vi.fn() };
      const open = vi
        .spyOn(window, 'open')
        .mockReturnValueOnce(win as unknown as Window)
        .mockReturnValueOnce(null);

      expect(printTicket(ticket())).toBe(true);
      expect(doc.write).toHaveBeenCalledWith(expect.stringContaining('VÉ GỬI XE'));
      expect(win.print).toHaveBeenCalled();
      expect(printTicket(ticket())).toBe(false);
      expect(open).toHaveBeenCalledTimes(2);
    });
  });

  describe('dialog', () => {
    it('loads and shows the ticket, and prints it', async () => {
      vi.spyOn(checkinService, 'getSessionTicket').mockResolvedValue(ticket());
      const open = vi.spyOn(window, 'open').mockReturnValue(null);
      render(<WalkInTicketDialog sessionId="s-1" onClose={vi.fn()} />);

      const card = await screen.findByRole('article', { name: 'Vé gửi xe SES-20261122-A1B2C3' });
      expect(within(card).getByText('A1B2C3')).toBeInTheDocument();
      expect(within(card).getByText('51K-882.99')).toBeInTheDocument();
      expect(checkinService.getSessionTicket).toHaveBeenCalledWith('s-1');

      fireEvent.click(screen.getByRole('button', { name: /In vé/ }));
      expect(open).toHaveBeenCalled();
      expect(await screen.findByText(/Trình duyệt đã chặn cửa sổ in/)).toBeInTheDocument();
    });

    it('closes by itself for a booked or monthly car when only walk-ins get a ticket', async () => {
      vi.spyOn(checkinService, 'getSessionTicket').mockResolvedValue(ticket({ ticketType: 'Vé tháng' }));
      const onClose = vi.fn();
      const { container } = render(<WalkInTicketDialog sessionId="s-1" onlyWalkIn onClose={onClose} />);

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(container).toBeEmptyDOMElement();
    });

    it('shows a booked car ticket when the staff opens it on purpose, and the load error', async () => {
      vi.spyOn(checkinService, 'getSessionTicket')
        .mockResolvedValueOnce(ticket({ ticketType: 'Đặt trước' }))
        .mockRejectedValueOnce(new ApiError('Không tìm thấy vé gửi xe.', 404));
      const { unmount } = render(<WalkInTicketDialog sessionId="s-1" onClose={vi.fn()} />);
      expect(await screen.findByText('Đặt trước')).toBeInTheDocument();
      unmount();

      render(<WalkInTicketDialog sessionId="s-2" onlyWalkIn onClose={vi.fn()} />);
      expect(await screen.findByRole('alert')).toHaveTextContent('Không tìm thấy vé gửi xe.');
      expect(screen.getByRole('button', { name: /In vé/ })).toBeDisabled();
    });
  });

  describe('panel', () => {
    const renderPanel = (props: Partial<React.ComponentProps<typeof WalkInTicketPanel>> = {}) => {
      const onOpenTicket = vi.fn();
      const onUseForCheckOut = vi.fn();
      const utils = render(<WalkInTicketPanel lotId="lot-b" issued={[]} onOpenTicket={onOpenTicket} onUseForCheckOut={onUseForCheckOut} {...props} />);
      fireEvent.click(screen.getByRole('button', { name: /Vé xe vãng lai/ }));
      return { ...utils, onOpenTicket, onUseForCheckOut };
    };

    it('finds the car by ticket number in the current lot and hands its entry plate to the exit lane', async () => {
      vi.spyOn(checkinService, 'lookupActiveSessionByTicket').mockResolvedValue(session());
      const { onUseForCheckOut } = renderPanel();

      fireEvent.change(screen.getByLabelText('Số vé'), { target: { value: ' a1b2c3 ' } });
      fireEvent.click(screen.getByRole('button', { name: /Tìm/ }));

      expect(await screen.findByText('51K-882.99')).toBeInTheDocument();
      expect(screen.getByText(/Vãng lai\. Đối chiếu biển số thật/)).toBeInTheDocument();
      expect(checkinService.lookupActiveSessionByTicket).toHaveBeenCalledWith('a1b2c3', 'lot-b');
      fireEvent.click(screen.getByRole('button', { name: 'Đưa sang làn ra' }));
      expect(onUseForCheckOut).toHaveBeenCalledWith('51K-882.99', 'SES-20261122-A1B2C3');
    });

    it('says when no car has that ticket, and shows a lookup error', async () => {
      vi.spyOn(checkinService, 'lookupActiveSessionByTicket').mockResolvedValueOnce(null).mockRejectedValueOnce(new ApiError('Mất kết nối.', 503));
      renderPanel();
      const input = screen.getByLabelText('Số vé');

      fireEvent.change(input, { target: { value: 'ZZZZZZ' } });
      fireEvent.submit(screen.getByRole('search', { name: 'Tìm xe theo số vé' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/Không có xe nào đang gửi với số vé này/);

      fireEvent.submit(screen.getByRole('search', { name: 'Tìm xe theo số vé' }));
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Mất kết nối.'));
      expect(screen.queryByRole('button', { name: 'Đưa sang làn ra' })).not.toBeInTheDocument();
    });

    it('cannot search without a lot or a number, and forgets the found car when the lot changes', async () => {
      vi.spyOn(checkinService, 'lookupActiveSessionByTicket').mockResolvedValue(session());
      const { rerender, onOpenTicket, onUseForCheckOut } = renderPanel({ lotId: undefined });
      expect(screen.getByText('Chưa chọn bãi.')).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText('Số vé'), { target: { value: 'A1B2C3' } });
      expect(screen.getByRole('button', { name: /Tìm/ })).toBeDisabled();

      rerender(<WalkInTicketPanel lotId="lot-b" issued={[]} onOpenTicket={onOpenTicket} onUseForCheckOut={onUseForCheckOut} />);
      fireEvent.click(screen.getByRole('button', { name: /Tìm/ }));
      expect(await screen.findByRole('button', { name: 'Đưa sang làn ra' })).toBeInTheDocument();

      rerender(<WalkInTicketPanel lotId="lot-c" issued={[]} onOpenTicket={onOpenTicket} onUseForCheckOut={onUseForCheckOut} />);
      expect(screen.queryByRole('button', { name: 'Đưa sang làn ra' })).not.toBeInTheDocument();
    });

    it('lists the tickets issued in this shift with a count, and reopens one', () => {
      const { onOpenTicket } = renderPanel({
        issued: [
          { sessionId: 's-2', plate: '30A-111.11' },
          { sessionId: 's-1', plate: '51K-882.99' },
        ],
      });

      expect(screen.getByRole('button', { name: /Vé xe vãng lai \(2\)/ })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Xem và in lại vé của xe 30A-111.11' }));
      expect(onOpenTicket).toHaveBeenCalledWith('s-2');
    });

    it('handles fallback lot name on card, non-Error rejection, unmounted dialog promises, and empty form submit', async () => {
      vi.spyOn(checkinService, 'getSessionTicket')
        .mockResolvedValueOnce(ticket({ parkingLotName: null }))
        .mockRejectedValueOnce({});

      const first = render(<WalkInTicketDialog sessionId="s-null-lot" onClose={vi.fn()} />);
      expect(await screen.findByText('SPACEIN')).toBeInTheDocument();
      first.unmount();

      const second = render(<WalkInTicketDialog sessionId="s-non-err" onClose={vi.fn()} />);
      expect(await screen.findByRole('alert')).toHaveTextContent('Không lấy được vé gửi xe.');
      second.unmount();

      // Unmount before resolution and before rejection
      let resolveLate!: (t: SessionTicket) => void;
      let rejectLate!: (e: Error) => void;
      vi.spyOn(checkinService, 'getSessionTicket')
        .mockReturnValueOnce(new Promise((r) => { resolveLate = r; }))
        .mockReturnValueOnce(new Promise((_, r) => { rejectLate = r; }));

      const u1Close = vi.fn();
      const u1 = render(<WalkInTicketDialog sessionId="s-u1" onlyWalkIn onClose={u1Close} />);
      u1.unmount();
      await act(async () => {
        resolveLate(ticket({ ticketType: 'Vé tháng' }));
      });
      expect(u1Close).not.toHaveBeenCalled();
      expect(u1.container).toBeEmptyDOMElement();

      const u2Close = vi.fn();
      const u2 = render(<WalkInTicketDialog sessionId="s-u2" onClose={u2Close} />);
      u2.unmount();
      await act(async () => {
        rejectLate(new Error('late'));
      });
      expect(u2Close).not.toHaveBeenCalled();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      // Direct submit with blank input does not call lookupActiveSessionByTicket
      const lookupSpy = vi.spyOn(checkinService, 'lookupActiveSessionByTicket');
      renderPanel();
      fireEvent.submit(screen.getByRole('search', { name: 'Tìm xe theo số vé' }));
      expect(lookupSpy).not.toHaveBeenCalled();
    });
  });
});
