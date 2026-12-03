import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import LeaveReviewDialog from '../LeaveReviewDialog';
import { PayrollService } from '@/services/api/payroll.service';
import { ShiftService } from '@/services/api/shift.service';
import { leave } from '@/components/payroll/__tests__/payrollFixtures';

afterEach(() => vi.restoreAllMocks());

describe('LeaveReviewDialog', () => {
  it('skips impact lookup when item is not Pending and guards onClose while busy', async () => {
    const impactSpy = vi.spyOn(PayrollService, 'getLeaveImpact');
    const onClose = vi.fn();
    let resolveReview!: () => void;
    const onReview = vi.fn(() => new Promise<void>((res) => { resolveReview = res; }));

    render(
      <LeaveReviewDialog
        lotId="lot-a"
        item={leave({ status: 'Approved' })}
        onReview={onReview}
        onClose={onClose}
      />,
    );

    expect(impactSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Duyệt' }));
    // Modal close button while busy should not call onClose
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onClose).not.toHaveBeenCalled();

    resolveReview();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('handles getReplacements failure and unmounts cleanly during pending requests', async () => {
    let resolveImpact!: (v: any[]) => void;
    vi.spyOn(PayrollService, 'getLeaveImpact').mockImplementationOnce(
      () => new Promise((res) => { resolveImpact = res; }),
    );
    const onClose = vi.fn();
    const { unmount } = render(
      <LeaveReviewDialog lotId="lot-a" item={leave()} onReview={vi.fn()} onClose={onClose} />,
    );
    unmount();
    resolveImpact([]);

    // Second render: impact resolves with 1 item, getReplacements rejects -> still renders empty select
    vi.spyOn(PayrollService, 'getLeaveImpact').mockResolvedValueOnce([
      {
        assignmentId: 'a-1',
        shiftId: 's-1',
        shiftName: 'Sáng',
        workDate: '2026-11-25',
        startsAt: '2026-11-24T23:00:00Z',
        endsAt: '2026-11-25T07:00:00Z',
        positionName: 'Cổng',
      },
    ]);
    vi.spyOn(ShiftService, 'getReplacements').mockRejectedValueOnce(new Error('fail'));

    render(<LeaveReviewDialog lotId="lot-a" item={leave()} onReview={vi.fn()} onClose={onClose} />);
    expect(await screen.findByLabelText('Người thay (không bắt buộc)')).toBeInTheDocument();

    // Third render: getLeaveImpact rejects (wait for catch branch)
    vi.spyOn(PayrollService, 'getLeaveImpact').mockRejectedValueOnce(new Error('impact fail'));
    render(<LeaveReviewDialog lotId="lot-a" item={leave({ id: 'l-err' })} onReview={vi.fn()} onClose={onClose} />);
    await waitFor(() => expect(PayrollService.getLeaveImpact).toHaveBeenCalledWith('lot-a', 'l-err'));
  });

  it('shows fallback error toast and inline notice when onReview rejects with non-ApiError', async () => {
    vi.spyOn(PayrollService, 'getLeaveImpact').mockResolvedValueOnce([]);
    const onReview = vi.fn().mockRejectedValueOnce(new Error(''));
    const onClose = vi.fn();
    const toastError = vi.spyOn(toast, 'error');
    render(<LeaveReviewDialog lotId="lot-a" item={leave()} onReview={onReview} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'Duyệt' }));
    expect(await screen.findByText('Không xử lý được đơn.')).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith('Không xử lý được đơn.');
    expect(onClose).not.toHaveBeenCalled();
  });
});
