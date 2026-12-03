import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { WrongSlotRelocationPanel } from '../WrongSlotRelocationPanel';
import { checkinService } from '@/services/api/checkin.service';
import { useNotificationStore } from '@/stores/useNotificationStore';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('@/services/api/checkin.service', () => ({
  checkinService: {
    getSlotViolations: vi.fn(),
    reportWrongSlot: vi.fn(),
    lookupActiveSessionByPlate: vi.fn(),
    confirmRelocation: vi.fn(),
    cancelWrongSlotReport: vi.fn(),
  },
}));

describe('WrongSlotRelocationPanel', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(checkinService.getSlotViolations).mockResolvedValue([]);
    useNotificationStore.getState().reset();
  });

  it('loads pending relocations and allows confirming relocation', async () => {
    vi.mocked(checkinService.getSlotViolations).mockResolvedValue([
      {
        id: 'v-1',
        parkingLotId: 'lot-1',
        sessionId: 's-1',
        sessionCode: 'SS-001',
        licensePlate: '51A-123.45',
        originalSlotId: 'slot-orig',
        originalSlotCode: 'G-A02',
        misplacedSlotId: 'slot-mis',
        misplacedSlotCode: 'G-A01',
        targetPenaltySlotId: 'slot-pen',
        targetPenaltySlotCode: 'G-P01',
        status: 'PendingRelocation',
        reportedByStaffId: 'staff-1',
        reportedAtUtc: '2026-12-02T03:00:00Z',
      },
    ]);
    vi.mocked(checkinService.confirmRelocation).mockResolvedValue({} as never);

    const onChanged = vi.fn();
    render(<WrongSlotRelocationPanel lotId="lot-1" onRelocationChanged={onChanged} />);

    expect(await screen.findByText('51A-123.45')).toBeInTheDocument();
    expect(screen.getByText(/Ô phạt G-P01/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Đã di dời/i }));

    await waitFor(() => {
      expect(checkinService.confirmRelocation).toHaveBeenCalledWith('v-1', 'lot-1');
      expect(onChanged).toHaveBeenCalled();
    });
  });

  it('submits wrong-slot report modal with prefilled slot code', async () => {
    vi.mocked(checkinService.getSlotViolations).mockResolvedValue([]);
    vi.mocked(checkinService.lookupActiveSessionByPlate).mockResolvedValue({
      id: 's-2', assignedSlotCode: 'G-A03', entryLicensePlate: '51B-999.99',
    } as never);
    vi.mocked(checkinService.reportWrongSlot).mockResolvedValue({
      id: 'v-2',
      parkingLotId: 'lot-1',
      sessionId: 's-2',
      sessionCode: 'SS-002',
      licensePlate: '51B-999.99',
      originalSlotId: 'slot-orig',
      originalSlotCode: 'G-A03',
      misplacedSlotId: 'slot-mis',
      misplacedSlotCode: 'G-A05',
      targetPenaltySlotId: 'slot-pen',
      targetPenaltySlotCode: '',
      status: 'Penalized',
      reportedByStaffId: 'staff-1',
      reportedAtUtc: '2026-12-02T03:05:00Z',
    });

    render(<WrongSlotRelocationPanel lotId="lot-1" prefilledSlotCode="G-A05" />);

    fireEvent.click(screen.getByRole('button', { name: /Báo đậu sai \(G-A05\)/i }));

    const slotInput = screen.getByLabelText(/Vị trí ô đỗ bị đậu sai/i) as HTMLInputElement;
    expect(slotInput.value).toBe('G-A05');

    fireEvent.change(screen.getByLabelText(/Biển số xe đậu sai/i), { target: { value: '51B-999.99' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tra cứu lượt gửi xe' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Gỡ ô và ghi nhận phạt' }));

    await waitFor(() => {
      expect(checkinService.reportWrongSlot).toHaveBeenCalledWith({
        parkingLotId: 'lot-1',
        misplacedSlotCode: 'G-A05',
        licensePlate: '51B-999.99',
        notes: undefined,
        expectedSessionId: 's-2',
        expectedSlotCode: 'G-A03',
      });
    });
  });

  it('renders red relocation banner, Overstay/WrongSlot badges, reporter metadata, and refreshes on Violation notification', async () => {
    vi.mocked(checkinService.getSlotViolations)
      .mockResolvedValueOnce([
        {
          id: 'v-overstay',
          parkingLotId: 'lot-1',
          sessionId: 's-10',
          sessionCode: 'SS-010',
          licensePlate: '51H-555.55',
          type: 'Overstay',
          originalSlotId: 'slot-a1',
          originalSlotCode: 'G-A01',
          misplacedSlotId: 'slot-a1',
          misplacedSlotCode: 'G-A01',
          targetPenaltySlotId: 'slot-p1',
          targetPenaltySlotCode: 'G-P01',
          status: 'PendingRelocation',
          reportedByStaffId: 'system',
          reportedByStaffName: 'Hệ thống',
          reportedAtUtc: '2026-12-02T03:00:00Z',
        },
        {
          id: 'v-wrong',
          parkingLotId: 'lot-1',
          sessionId: 's-11',
          sessionCode: 'SS-011',
          licensePlate: '51K-777.77',
          type: 'WrongSlot',
          originalSlotId: 'slot-a2',
          originalSlotCode: 'G-A02',
          misplacedSlotId: 'slot-a3',
          misplacedSlotCode: 'G-A03',
          targetPenaltySlotId: 'slot-p2',
          targetPenaltySlotCode: 'G-P02',
          status: 'PendingRelocation',
          reportedByStaffId: 'staff-2',
          reportedByStaffName: 'Nguyễn Văn A',
          reportedAtUtc: '2026-12-02T03:10:00Z',
        },
      ])
      .mockResolvedValueOnce([]);

    render(<WrongSlotRelocationPanel lotId="lot-1" />);

    expect(await screen.findByTestId('relocation-alert-banner')).toHaveTextContent(
      '2 xe cần dời sang khu vực phạt'
    );
    expect(screen.getByText('Quá giờ')).toBeInTheDocument();
    expect(screen.getByText('Đỗ sai chỗ')).toBeInTheDocument();
    expect(screen.getByText(/Hệ thống/)).toBeInTheDocument();
    expect(screen.getByText(/Nguyễn Văn A/)).toBeInTheDocument();

    act(() => {
      useNotificationStore.getState().received({
        id: 'notif-v-1',
        category: 'Violation',
        title: 'Xe quá giờ',
        body: 'Dời xe',
        priority: 'High',
        isRead: false,
        createdAt: '2026-12-02T03:15:00Z',
      });
    });

    await waitFor(() => {
      expect(checkinService.getSlotViolations).toHaveBeenCalledTimes(4);
      expect(screen.queryByTestId('relocation-alert-banner')).not.toBeInTheDocument();
    });
  });

  it('allows cancelling before confirmation without calling reportWrongSlot', async () => {
    vi.mocked(checkinService.lookupActiveSessionByPlate).mockResolvedValue({
      id: 's-cancel', assignedSlotCode: 'A01', entryLicensePlate: '51A-111.11',
    } as never);

    render(<WrongSlotRelocationPanel lotId="lot-1" />);
    fireEvent.click(screen.getByRole('button', { name: /Báo đậu sai ô/i }));
    fireEvent.change(screen.getByLabelText(/Vị trí ô đỗ bị đậu sai/i), { target: { value: 'B02' } });
    fireEvent.change(screen.getByLabelText(/Biển số xe đậu sai/i), { target: { value: '51A-111.11' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tra cứu lượt gửi xe' }));
    expect(await screen.findByRole('button', { name: 'Gỡ ô và ghi nhận phạt' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(checkinService.reportWrongSlot).not.toHaveBeenCalled();
  });

  it('displays error and lets staff retry a PendingSlotRelease queue item', async () => {
    const pendingItem = {
      id: 'v-retry',
      parkingLotId: 'lot-1',
      sessionId: 's-retry',
      sessionCode: 'SS-RETRY',
      licensePlate: '51A-222.22',
      originalSlotId: 'slot-a1',
      originalSlotCode: 'A01',
      misplacedSlotId: 'slot-b2',
      misplacedSlotCode: 'B02',
      targetPenaltySlotId: '',
      targetPenaltySlotCode: '',
      status: 'PendingSlotRelease' as const,
      reportedByStaffId: 'staff-1',
      reportedAtUtc: '2026-12-03T03:00:00Z',
    };

    vi.mocked(checkinService.getSlotViolations)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([pendingItem])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([pendingItem]);
    vi.mocked(checkinService.reportWrongSlot)
      .mockRejectedValueOnce(new Error('Dịch vụ Parking tạm bận'))
      .mockResolvedValueOnce({ ...pendingItem, status: 'Penalized' });

    render(<WrongSlotRelocationPanel lotId="lot-1" />);

    const retryBtn = await screen.findByRole('button', { name: 'Thử lại' });
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(checkinService.reportWrongSlot).toHaveBeenCalledTimes(1);
    });

    // Retry again after transient failure
    vi.mocked(checkinService.getSlotViolations).mockResolvedValue([pendingItem]);
    fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }));

    await waitFor(() => {
      expect(checkinService.reportWrongSlot).toHaveBeenCalledTimes(2);
    });
  });
});
