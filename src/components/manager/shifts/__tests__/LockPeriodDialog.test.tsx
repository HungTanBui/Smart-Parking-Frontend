import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LockPeriodDialog } from '../LockPeriodDialog';

describe('LockPeriodDialog', () => {
  it('validates dates and submits the selected period', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onDone = vi.fn();
    render(
      <LockPeriodDialog
        defaultFrom="2026-11-01"
        defaultTo="2026-11-30"
        onSubmit={onSubmit}
        onDone={onDone}
        onClose={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Đến ngày/), { target: { value: '2026-10-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chốt kỳ' }));
    expect(screen.getByText('Ngày kết thúc phải sau ngày bắt đầu.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Đến ngày/), { target: { value: '2026-11-30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Chốt kỳ' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('2026-11-01', '2026-11-30'));
    expect(onDone).toHaveBeenCalledWith('Đã chốt kỳ công.');
  });
  it('shows an error when locking fails', async () => {
    render(
      <LockPeriodDialog
        defaultFrom="2026-11-01"
        defaultTo="2026-11-30"
        onSubmit={vi.fn().mockRejectedValue(new Error())}
        onDone={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Chốt kỳ' }));
    expect(await screen.findByText('Không chốt được kỳ công. Vui lòng thử lại.')).toBeInTheDocument();
  });
});

it('clears the date error after changing the start', () => {
  render(
    <LockPeriodDialog
      defaultFrom="2026-11-01"
      defaultTo="2026-10-01"
      onSubmit={vi.fn()}
      onDone={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: /^Chốt kỳ$/ }));
  expect(screen.getByText(/Ngày kết thúc phải sau/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText(/Từ ngày/), { target: { value: '2026-09-01' } });
  expect(screen.queryByText(/Ngày kết thúc phải sau/)).not.toBeInTheDocument();
});

it('shows dash placeholders when from or to is empty', () => {
  render(
    <LockPeriodDialog
      defaultFrom=""
      defaultTo=""
      onSubmit={vi.fn()}
      onDone={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  expect(screen.getAllByText('—')).toHaveLength(2);
});
