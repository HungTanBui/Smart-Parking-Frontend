import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CorrectionReviewDialog } from '../CorrectionReviewDialog';
import type { Correction } from '@/domain/entities/shift.entity';
const correction: Correction = {
  id: 'c1',
  assignmentId: 'a1',
  staffUserId: 's1',
  staffName: 'An',
  requestedClockIn: '2026-11-01T01:00:00Z',
  requestedClockOut: null,
  reason: 'Quên chấm công',
  status: 'Pending',
  createdAt: '2026-11-01T03:00:00Z',
  reviewedAt: null,
  reviewNote: null,
};

describe('CorrectionReviewDialog', () => {
  it('shows the request and approves without an optional note', async () => {
    const onApprove = vi.fn().mockResolvedValue(undefined);
    const onDone = vi.fn();
    render(
      <CorrectionReviewDialog
        correction={correction}
        onApprove={onApprove}
        onReject={vi.fn()}
        onDone={onDone}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText('Quên chấm công')).toBeInTheDocument();
    expect(screen.getByText('01/11/2026 08:00')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt' }));
    await waitFor(() => expect(onApprove).toHaveBeenCalledWith(undefined));
    expect(onDone).toHaveBeenCalledWith('Đã duyệt giải trình của An.');
  });
  it('requires a reason to reject and submits the trimmed reason', async () => {
    const onReject = vi.fn().mockResolvedValue(undefined);
    const onDone = vi.fn();
    render(
      <CorrectionReviewDialog
        correction={correction}
        onApprove={vi.fn()}
        onReject={onReject}
        onDone={onDone}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }));
    fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }));
    expect(screen.getByText('Vui lòng nhập lý do từ chối.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Lý do từ chối/), { target: { value: '  Sai giờ  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }));
    await waitFor(() => expect(onReject).toHaveBeenCalledWith('Sai giờ'));
    expect(onDone).toHaveBeenCalledWith('Đã từ chối giải trình của An.');
  });
  it('shows an approval failure', async () => {
    render(
      <CorrectionReviewDialog
        correction={correction}
        onApprove={vi.fn().mockRejectedValue(new Error())}
        onReject={vi.fn()}
        onDone={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt' }));
    expect(await screen.findByText('Không xử lý được giải trình. Vui lòng thử lại.')).toBeInTheDocument();
  });
});

it('returns from the rejection form', () => {
  render(
    <CorrectionReviewDialog
      correction={correction}
      onApprove={vi.fn()}
      onReject={vi.fn()}
      onDone={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: /^Từ chối$/ }));
  fireEvent.click(screen.getByRole('button', { name: /^Quay lại$/ }));
  expect(screen.getByRole('button', { name: /^Duyệt$/ })).toBeInTheDocument();
});

it('approves with a note, shows requestedClockOut, and falls back to Không rõ tên', async () => {
  const onApprove = vi.fn().mockResolvedValue(undefined);
  const onDone = vi.fn();
  render(
    <CorrectionReviewDialog
      correction={{
        ...correction,
        staffName: null,
        requestedClockIn: null,
        requestedClockOut: '2026-11-01T09:00:00Z',
      }}
      onApprove={onApprove}
      onReject={vi.fn()}
      onDone={onDone}
      onClose={vi.fn()}
    />,
  );
  expect(screen.getByText('Không rõ tên')).toBeInTheDocument();
  expect(screen.getByText('01/11/2026 16:00')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/Ghi chú duyệt/), { target: { value: '  Đã đối chiếu  ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Duyệt' }));
  await waitFor(() => expect(onApprove).toHaveBeenCalledWith('Đã đối chiếu'));
  expect(onDone).toHaveBeenCalledWith('Đã duyệt giải trình của Không rõ tên.');
});
