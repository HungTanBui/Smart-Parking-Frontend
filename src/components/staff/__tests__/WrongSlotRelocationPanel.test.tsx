import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { WrongSlotRelocationPanel } from '../WrongSlotRelocationPanel';
import { checkinService } from '@/services/api/checkin.service';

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
    confirmRelocation: vi.fn(),
    cancelWrongSlotReport: vi.fn(),
  },
}));

describe('WrongSlotRelocationPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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
      targetPenaltySlotCode: 'G-P02',
      status: 'PendingRelocation',
      reportedByStaffId: 'staff-1',
      reportedAtUtc: '2026-12-02T03:05:00Z',
    });

    render(<WrongSlotRelocationPanel lotId="lot-1" prefilledSlotCode="G-A05" />);

    fireEvent.click(screen.getByRole('button', { name: /Báo đậu sai \(G-A05\)/i }));

    const slotInput = screen.getByLabelText(/Vị trí ô đỗ bị đậu sai/i) as HTMLInputElement;
    expect(slotInput.value).toBe('G-A05');

    fireEvent.change(screen.getByLabelText(/Biển số xe đậu sai/i), { target: { value: '51B-999.99' } });
    fireEvent.click(screen.getByRole('button', { name: /Ghi nhận & Chỉ định ô phạt/i }));

    await waitFor(() => {
      expect(checkinService.reportWrongSlot).toHaveBeenCalledWith({
        parkingLotId: 'lot-1',
        misplacedSlotCode: 'G-A05',
        licensePlate: '51B-999.99',
        notes: undefined,
      });
    });
  });
});
