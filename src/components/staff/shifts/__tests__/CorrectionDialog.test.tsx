import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import CorrectionDialog from '../CorrectionDialog';
import { ShiftService } from '@/services/api/shift.service';
import { ApiError } from '@/services/api/apiClient';
import { assignment, attendance } from './fixtures';

const openDialog = (props: Partial<React.ComponentProps<typeof CorrectionDialog>> = {}) => {
  const onClose = vi.fn();
  const onSubmitted = vi.fn();
  render(
    <CorrectionDialog
      assignment={assignment({ attendance: attendance() })}
      onClose={onClose}
      onSubmitted={onSubmitted}
      {...props}
    />,
  );
  return { onClose, onSubmitted, dialog: screen.getByRole('dialog') };
};

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('CorrectionDialog', () => {
  it('prefills the current times in Vietnam time and shows them', () => {
    const { dialog } = openDialog();

    expect(within(dialog).getByRole('heading', { name: 'Giải trình chấm công' })).toBeInTheDocument();
    expect(within(dialog).getByText('Ca sáng · đúng ca 08:00–16:00')).toBeInTheDocument();
    expect(within(dialog).getByText('Giờ vào hiện tại: 08:12 · 03/11/2026')).toBeInTheDocument();
    expect(within(dialog).getByText('Giờ ra hiện tại: 16:00 · 03/11/2026')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/Giờ vào mong muốn/)).toHaveValue('2026-11-03T08:12');
    expect(within(dialog).getByLabelText(/Giờ ra mong muốn/)).toHaveValue('2026-11-03T16:00');
  });

  it('leaves both time fields empty and shows the placeholders when there is no attendance', () => {
    const { dialog } = openDialog({
      assignment: assignment({ attendance: null, phase: 'Absent' }),
    });
    expect(within(dialog).getByLabelText(/Giờ vào mong muốn/)).toHaveValue('');
    expect(within(dialog).getByLabelText(/Giờ ra mong muốn/)).toHaveValue('');
    expect(within(dialog).getByText('Giờ vào hiện tại: —')).toBeInTheDocument();
    expect(within(dialog).getByText('Giờ ra hiện tại: —')).toBeInTheDocument();
  });

  it('requires at least one time and a reason of 5 to 500 characters', () => {
    const { dialog } = openDialog({
      assignment: assignment({ attendance: null, phase: 'Absent' }),
    });
    const submit = within(dialog).getByRole('button', { name: 'Gửi giải trình' });
    const reason = within(dialog).getByLabelText(/Lý do/);
    const clockIn = within(dialog).getByLabelText(/Giờ vào mong muốn/);

    expect(submit).toBeDisabled();

    // Only a reason is not enough.
    fireEvent.change(reason, { target: { value: 'Quên chấm công ra' } });
    expect(submit).toBeDisabled();

    // Too short a reason keeps it disabled even with a time.
    fireEvent.change(clockIn, { target: { value: '2026-11-03T08:00' } });
    fireEvent.change(reason, { target: { value: 'abc' } });
    expect(submit).toBeDisabled();
    expect(within(dialog).getByText('3/500')).toBeInTheDocument();

    // A time without a reason is not enough either.
    fireEvent.change(reason, { target: { value: '' } });
    expect(submit).toBeDisabled();

    fireEvent.change(reason, { target: { value: 'Quên chấm công ra' } });
    expect(submit).toBeEnabled();
    expect(within(dialog).getByText('17/500')).toBeInTheDocument();
  });

  it('counts the reason without the surrounding spaces', () => {
    const { dialog } = openDialog();
    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: '  abc  ' } });
    expect(within(dialog).getByText('3/500')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Gửi giải trình' })).toBeDisabled();
  });

  it('sends only the clock-out when the clock-in field is cleared', async () => {
    const submit = vi.spyOn(ShiftService, 'submitCorrection').mockResolvedValue({ id: 'corr-1' } as never);
    const { dialog } = openDialog();

    fireEvent.change(within(dialog).getByLabelText(/Giờ vào mong muốn/), { target: { value: '' } });
    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: 'Quên giờ vào' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi giải trình' }));

    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    expect(submit).toHaveBeenCalledWith('asg-1', {
      requestedClockIn: null,
      requestedClockOut: '2026-11-03T09:00:00.000Z',
      reason: 'Quên giờ vào',
    });
  });

  it('ignores a form submit while the form is incomplete', () => {
    const submit = vi.spyOn(ShiftService, 'submitCorrection');
    const { dialog } = openDialog();
    const form = within(dialog).getByRole('button', { name: 'Gửi giải trình' }).closest('form')!;

    fireEvent.submit(form);

    expect(submit).not.toHaveBeenCalled();
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('sends the requested times as ISO UTC and reports success', async () => {
    const submit = vi.spyOn(ShiftService, 'submitCorrection').mockResolvedValue({ id: 'corr-1' } as never);
    const { dialog, onSubmitted } = openDialog();

    fireEvent.change(within(dialog).getByLabelText(/Giờ vào mong muốn/), { target: { value: '2026-11-03T08:00' } });
    fireEvent.change(within(dialog).getByLabelText(/Giờ ra mong muốn/), { target: { value: '2026-11-03T16:30' } });
    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: '  Quên chấm công ra  ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi giải trình' }));

    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    expect(submit).toHaveBeenCalledWith('asg-1', {
      requestedClockIn: '2026-11-03T01:00:00.000Z',
      requestedClockOut: '2026-11-03T09:30:00.000Z',
      reason: 'Quên chấm công ra',
    });
    expect(onSubmitted).toHaveBeenCalledWith('Đã gửi giải trình. Quản lý bãi sẽ xem xét và duyệt.');
    // The dialog keeps its sending state; the page closes it on the success message.
    expect(within(dialog).getByRole('button', { name: 'Gửi giải trình' })).toBeDisabled();
  });

  it('sends null for a cleared time so the server keeps the existing one', async () => {
    const submit = vi.spyOn(ShiftService, 'submitCorrection').mockResolvedValue({ id: 'corr-1' } as never);
    const { dialog } = openDialog();

    fireEvent.change(within(dialog).getByLabelText(/Giờ ra mong muốn/), { target: { value: '' } });
    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: 'Quên giờ ra' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi giải trình' }));

    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
    expect(submit).toHaveBeenCalledWith('asg-1', {
      requestedClockIn: '2026-11-03T01:12:00.000Z',
      requestedClockOut: null,
      reason: 'Quên giờ ra',
    });
  });

  it('tells the user when the server returns no correction', async () => {
    vi.spyOn(ShiftService, 'submitCorrection').mockResolvedValue(null);
    const { dialog, onSubmitted } = openDialog();

    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: 'Quên chấm công ra' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi giải trình' }));

    await waitFor(() => expect(onSubmitted).toHaveBeenCalledWith('Máy chủ không trả về giải trình vừa gửi.'));
  });

  it('shows the server error with its hint and lets the user try again', async () => {
    vi.spyOn(ShiftService, 'submitCorrection').mockRejectedValue(
      new ApiError('Kỳ công đã chốt.', 400, undefined, 'ATTENDANCE_PERIOD_LOCKED'),
    );
    const { dialog, onSubmitted } = openDialog();

    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: 'Quên chấm công ra' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi giải trình' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Kỳ công đã chốt.');
    expect(within(dialog).getByText(/Kỳ công của ngày này đã được quản lý chốt/)).toBeInTheDocument();
    expect(onSubmitted).not.toHaveBeenCalled();
    // The form is usable again.
    expect(within(dialog).getByRole('button', { name: 'Gửi giải trình' })).toBeEnabled();
    expect(within(dialog).getByLabelText(/Lý do/)).toBeEnabled();
  });

  it('shows a generic error for a network failure', async () => {
    vi.spyOn(ShiftService, 'submitCorrection').mockRejectedValue(new TypeError('Failed to fetch'));
    const { dialog } = openDialog();

    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: 'Quên chấm công ra' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi giải trình' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Failed to fetch');
  });

  it('rejects a time with seconds before calling the server', async () => {
    const submit = vi.spyOn(ShiftService, 'submitCorrection');
    const { dialog } = openDialog();

    // Some browsers report a datetime-local value with seconds, which the API does not accept.
    fireEvent.change(within(dialog).getByLabelText(/Giờ vào mong muốn/), {
      target: { value: '2026-11-03T08:00:30' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: 'Quên chấm công ra' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi giải trình' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Giờ nhập vào không hợp lệ.');
    expect(submit).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('button', { name: 'Gửi giải trình' })).toBeEnabled();
  });

  it('disables the form while sending and re-enables it when the request fails', async () => {
    let rejectSubmit: (reason: Error) => void = () => undefined;
    vi.spyOn(ShiftService, 'submitCorrection').mockImplementation(
      () => new Promise((_resolve, reject) => (rejectSubmit = reject)),
    );
    const { dialog, onClose } = openDialog();

    fireEvent.change(within(dialog).getByLabelText(/Lý do/), { target: { value: 'Quên chấm công ra' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi giải trình' }));

    await waitFor(() => expect(within(dialog).getByLabelText(/Lý do/)).toBeDisabled());
    expect(within(dialog).getByLabelText(/Giờ vào mong muốn/)).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Huỷ' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Đóng' })).toBeDisabled();
    // Pressing Escape does nothing while sending.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();

    rejectSubmit(new Error('Mất kết nối'));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Mất kết nối');
    expect(within(dialog).getByLabelText(/Lý do/)).toBeEnabled();
    expect(within(dialog).getByRole('button', { name: 'Huỷ' })).toBeEnabled();

    // The Escape listener is swapped in an effect after the re-render, so retry until it closes.
    await waitFor(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('closes from Huỷ, the close button, Escape and the backdrop', () => {
    const { onClose, dialog } = openDialog();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Huỷ' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    expect(onClose).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(3);

    // The backdrop is the presentation element around the form.
    const backdrop = dialog.parentElement as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(4);
  });
});
