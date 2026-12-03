import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Toaster, toast } from 'sonner';
import { LeaveDialog, OvertimeDialog, StaffPayrollSection, SwapDialog } from '../StaffPayrollSection';
import { PayrollService, formatMoney } from '@/services/api/payroll.service';
import { ApiError } from '@/services/api/apiClient';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';
import { leave, overtime, payslip, row, swap, swapShift } from '@/components/payroll/__tests__/payrollFixtures';

// Máy CI chạy song song nhiều file nên các lượt tải liên tiếp có thể chậm hơn mặc định 1 giây.
configure({ asyncUtilTimeout: 5000 });

const assignment = (overrides: Partial<ShiftAssignment> = {}): ShiftAssignment => ({
  id: 'a-1',
  shiftId: 'shift-1',
  shiftName: 'Ca sáng',
  staffUserId: 's2',
  workDate: '2099-11-20',
  positionId: 'pos-1',
  position: 'Cổng vào',
  note: null,
  startsAt: '2099-11-19T23:00:00Z',
  endsAt: '2099-11-20T07:00:00Z',
  breakMinutes: 30,
  breakStartsAt: null,
  breakEndsAt: null,
  lotId: 'lot-a',
  lotName: null,
  attendance: null,
  phase: 'Upcoming',
  isLate: false,
  lateMinutes: 0,
  isEarlyLeave: false,
  earlyLeaveMinutes: 0,
  ...overrides,
});

const UPCOMING = assignment();
const PAST = assignment({ id: 'a-0', shiftName: 'Ca đêm', workDate: '2026-11-01', startsAt: '2026-11-01T15:00:00Z', endsAt: '2026-11-01T23:00:00Z' });

/** Đăng nhập giả bằng token có claim sub. */
const signIn = (userId: string) => localStorage.setItem('spacein_access_token', `h.${btoa(JSON.stringify({ sub: userId }))}.s`);

const openTab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));

const renderSection = (shifts: ShiftAssignment[]) =>
  render(
    <>
      <Toaster />
      <StaffPayrollSection shifts={shifts} />
    </>
  );

describe('StaffPayrollSection', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    toast.dismiss();
    signIn('s2');
    vi.spyOn(PayrollService, 'getMyPayslips').mockResolvedValue([
      payslip(),
      payslip({ row: row({ id: 'ps-2', net: 7_000_000 }), month: 9, status: 'Finalized' }),
    ]);
    vi.spyOn(PayrollService, 'getMyOvertime').mockResolvedValue([overtime(), overtime({ id: 'o-2', status: 'Rejected', reviewNote: 'Đủ người' })]);
    vi.spyOn(PayrollService, 'getMyLeave').mockResolvedValue({
      year: 2026,
      entitlement: 12,
      used: 3,
      pending: 2,
      remaining: 7,
      requests: [leave(), leave({ id: 'l-2', type: 'Sick', status: 'Approved', reviewNote: 'Chúc mau khoẻ' })],
    });
    vi.spyOn(PayrollService, 'getMySwaps').mockResolvedValue([]);
    vi.spyOn(PayrollService, 'getSwapCandidates').mockResolvedValue([]);
  });

  it('lists finalized payslips and expands one at a time', async () => {
    render(<StaffPayrollSection shifts={[UPCOMING]} />);

    const october = await screen.findByRole('button', { name: /Tháng 10\/2026/ });
    expect(screen.getByText(formatMoney(7_000_000))).toBeInTheDocument();
    expect(october).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(october);
    expect(october).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Phiếu lương tháng 10/2026')).toBeInTheDocument();

    fireEvent.click(october);
    expect(screen.queryByLabelText('Phiếu lương tháng 10/2026')).not.toBeInTheDocument();
  });

  it('shows an empty or failed payslip list', async () => {
    vi.spyOn(PayrollService, 'getMyPayslips').mockResolvedValueOnce([]);
    const { unmount } = render(<StaffPayrollSection shifts={[]} />);
    expect(await screen.findByText('Chưa có phiếu lương nào được chốt.')).toBeInTheDocument();
    unmount();

    vi.spyOn(PayrollService, 'getMyPayslips').mockRejectedValueOnce(new Error(''));
    render(<StaffPayrollSection shifts={[]} />);
    expect(await screen.findByText('Không tải được phiếu lương.')).toBeInTheDocument();
  });

  it('lists overtime requests and sends a new one for a chosen shift with a success toast', async () => {
    const submit = vi.spyOn(PayrollService, 'submitOvertime').mockResolvedValue(overtime());
    const toastSuccess = vi.spyOn(toast, 'success');
    renderSection([UPCOMING, PAST]);

    openTab('Làm thêm giờ');
    expect(screen.getByRole('tab', { name: 'Làm thêm giờ' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Đông khách')).toBeInTheDocument();
    expect(screen.getByText('Đủ người')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xin làm thêm' }));
    fireEvent.change(screen.getByLabelText('Ca *'), { target: { value: 'a-0' } });
    fireEvent.change(screen.getByLabelText('Từ *'), { target: { value: '06:00' } });
    fireEvent.change(screen.getByLabelText('Đến *'), { target: { value: '08:00' } });
    fireEvent.change(screen.getByLabelText('Lý do *'), { target: { value: '  Đông khách  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi' }));

    expect(await screen.findByText('Đã gửi đơn làm thêm giờ.')).toBeInTheDocument();
    expect(toastSuccess).toHaveBeenCalledWith('Đã gửi đơn làm thêm giờ.');
    expect(submit).toHaveBeenCalledWith('a-0', '2026-10-31T23:00:00.000Z', '2026-11-01T01:00:00.000Z', 'Đông khách');
    await waitFor(() => expect(PayrollService.getMyOvertime).toHaveBeenCalledTimes(2));
  });

  it('cannot ask for overtime without shifts and shows load errors', async () => {
    vi.spyOn(PayrollService, 'getMyOvertime').mockRejectedValue(new ApiError('Lỗi OT', 400));
    renderSection([]);

    openTab('Làm thêm giờ');

    expect(await screen.findByText('Lỗi OT')).toBeInTheDocument();
    expect(screen.getByText('Chưa có đơn làm thêm giờ.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xin làm thêm' })).toBeDisabled();
  });

  it('shows the annual leave balance, cancels a pending request, sends a new one and reports results as toasts', async () => {
    const cancel = vi.spyOn(PayrollService, 'cancelLeave').mockResolvedValueOnce(leave({ status: 'Cancelled' }));
    const submit = vi.spyOn(PayrollService, 'submitLeave').mockResolvedValue(leave());
    const toastSuccess = vi.spyOn(toast, 'success');
    const toastError = vi.spyOn(toast, 'error');
    renderSection([]);

    openTab('Nghỉ phép');
    const balance = await screen.findByLabelText('Phép năm');
    expect(within(balance).getByText('Phép năm 2026')).toBeInTheDocument();
    expect(within(balance).getByText('12')).toBeInTheDocument();
    expect(within(balance).getByText('3 / 2')).toBeInTheDocument();
    expect(within(balance).getByText('7')).toBeInTheDocument();
    expect(screen.getByText(/Phép năm · 20\/11\/2026 – 21\/11\/2026 \(2 ngày\)/)).toBeInTheDocument();
    expect(screen.getByText('Chúc mau khoẻ')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Rút' }));
    expect(await screen.findByText('Đã rút đơn nghỉ.')).toBeInTheDocument();
    expect(toastSuccess).toHaveBeenCalledWith('Đã rút đơn nghỉ.');
    expect(cancel).toHaveBeenCalledWith('l-1');

    cancel.mockRejectedValueOnce(new ApiError('Đơn đã được duyệt.', 400));
    fireEvent.click(screen.getByRole('button', { name: 'Rút' }));
    expect(await screen.findByText('Đơn đã được duyệt.')).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith('Đơn đã được duyệt.');

    fireEvent.click(screen.getByRole('button', { name: 'Xin nghỉ' }));
    fireEvent.change(screen.getByLabelText('Loại nghỉ *'), { target: { value: 'Marriage' } });
    fireEvent.change(screen.getByLabelText('Từ ngày *'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Đến ngày *'), { target: { value: '2026-12-03' } });
    fireEvent.change(screen.getByLabelText('Lý do *'), { target: { value: 'Đám cưới' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi' }));

    expect(await screen.findByText('Đã gửi đơn nghỉ.')).toBeInTheDocument();
    expect(toastSuccess).toHaveBeenCalledWith('Đã gửi đơn nghỉ.');
    expect(submit).toHaveBeenCalledWith('Marriage', '2026-12-01', '2026-12-03', 'Đám cưới');
  });

  it('shows an empty or failed leave list', async () => {
    vi.spyOn(PayrollService, 'getMyLeave').mockRejectedValue(new Error(''));
    renderSection([]);

    openTab('Nghỉ phép');

    expect(await screen.findByText('Không tải được ngày phép.')).toBeInTheDocument();
    expect(screen.getByText('Chưa có đơn nghỉ.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Phép năm')).not.toBeInTheDocument();
  });

  it('lets the colleague accept or decline and the requester withdraw a swap with toasts', async () => {
    vi.spyOn(PayrollService, 'getMySwaps').mockResolvedValue([
      swap({ id: 'in', requesterId: 's1', colleagueId: 's2', status: 'Pending' }),
      swap({ id: 'out', requesterId: 's2', requesterName: 'Tôi', colleagueId: 's3', colleagueName: 'Lê Chi', colleagueShift: null, message: '', status: 'Accepted' }),
      swap({ id: 'old', requesterId: 's2', requesterShift: null, status: 'Approved' }),
    ]);
    const respond = vi.spyOn(PayrollService, 'respondSwap').mockResolvedValue(swap());
    const toastSuccess = vi.spyOn(toast, 'success');
    const toastError = vi.spyOn(toast, 'error');
    renderSection([]);

    openTab('Đổi ca');
    expect(await screen.findAllByText('“Đổi giúp mình”')).toHaveLength(2);
    expect(screen.getByText(/Tôi nhường Ca sáng 20\/11\/2026 \(06:00–14:00\) cho Lê Chi/)).toBeInTheDocument();
    expect(screen.getByText(/nhường Ca đã bị xoá/)).toBeInTheDocument();
    expect(screen.getAllByText(/· nhận Ca chiều/)).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Nhận' }));
    expect(await screen.findByText('Đã nhận đổi ca, chờ quản lý duyệt.')).toBeInTheDocument();
    expect(toastSuccess).toHaveBeenCalledWith('Đã nhận đổi ca, chờ quản lý duyệt.');
    expect(respond).toHaveBeenLastCalledWith('in', 'accept');

    fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }));
    expect(await screen.findByText('Đã từ chối đổi ca.')).toBeInTheDocument();
    expect(toastSuccess).toHaveBeenCalledWith('Đã từ chối đổi ca.');
    expect(respond).toHaveBeenLastCalledWith('in', 'decline');

    // chỉ yêu cầu đang chờ / đã nhận của mình mới rút được
    fireEvent.click(screen.getByRole('button', { name: 'Rút' }));
    expect(await screen.findByText('Đã rút yêu cầu đổi ca.')).toBeInTheDocument();
    expect(toastSuccess).toHaveBeenCalledWith('Đã rút yêu cầu đổi ca.');
    expect(respond).toHaveBeenLastCalledWith('out', 'cancel');

    respond.mockRejectedValueOnce(new ApiError('Yêu cầu đã hết hạn.', 400));
    fireEvent.click(screen.getByRole('button', { name: 'Rút' }));
    expect(await screen.findByText('Yêu cầu đã hết hạn.')).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith('Yêu cầu đã hết hạn.');
  });

  it('shows an empty or failed swap list and only offers upcoming shifts to swap', async () => {
    vi.spyOn(PayrollService, 'getMySwaps').mockRejectedValue(new Error(''));
    renderSection([UPCOMING, PAST]);

    openTab('Đổi ca');
    expect(await screen.findByText('Không tải được yêu cầu đổi ca.')).toBeInTheDocument();
    expect(screen.getByText('Chưa có yêu cầu đổi ca.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đổi ca' }));
    const dialog = screen.getByRole('dialog', { name: 'Đổi ca' });
    const mine = within(dialog).getByLabelText('Ca của bạn *');
    expect(within(mine).getAllByRole('option')).toHaveLength(1);
    expect(within(mine).getByRole('option', { name: /Ca sáng 20\/11\/2099/ })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('sends a swap from the section and confirms it with a toast', async () => {
    vi.spyOn(PayrollService, 'getSwapCandidates').mockResolvedValue([{ staffUserId: 's3', fullName: 'Lê Chi', shifts: [] }]);
    vi.spyOn(PayrollService, 'createSwap').mockResolvedValue(swap());
    const toastSuccess = vi.spyOn(toast, 'success');
    renderSection([UPCOMING]);

    openTab('Đổi ca');
    fireEvent.click(screen.getByRole('button', { name: 'Đổi ca' }));
    await screen.findByRole('option', { name: 'Lê Chi' });
    fireEvent.change(screen.getByLabelText('Đồng nghiệp *'), { target: { value: 's3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi' }));

    expect(await screen.findByText('Đã gửi yêu cầu đổi ca.')).toBeInTheDocument();
    expect(toastSuccess).toHaveBeenCalledWith('Đã gửi yêu cầu đổi ca.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('request dialogs', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('OvertimeDialog needs times and a reason of at least 5 characters, and shows the server error via toast and inline notice', async () => {
    vi.spyOn(PayrollService, 'submitOvertime').mockRejectedValue(new ApiError('Vượt 40 giờ làm thêm trong tháng.', 400));
    const toastError = vi.spyOn(toast, 'error');
    const onDone = vi.fn();
    const onClose = vi.fn();
    render(<OvertimeDialog shifts={[UPCOMING]} onDone={onDone} onClose={onClose} />);

    const send = screen.getByRole('button', { name: 'Gửi' });
    fireEvent.change(screen.getByLabelText('Từ *'), { target: { value: '14:00' } });
    fireEvent.change(screen.getByLabelText('Đến *'), { target: { value: '16:00' } });
    fireEvent.change(screen.getByLabelText('Lý do *'), { target: { value: 'abc ' } });
    expect(send).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Lý do *'), { target: { value: 'Thiếu người' } });
    fireEvent.click(send);

    expect(await screen.findByText('Vượt 40 giờ làm thêm trong tháng.')).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith('Vượt 40 giờ làm thêm trong tháng.');
    expect(onDone).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(send).toBeEnabled();
  });

  it('OvertimeDialog cannot be sent when there is no shift', () => {
    render(<OvertimeDialog shifts={[]} onDone={vi.fn()} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Từ *'), { target: { value: '14:00' } });
    fireEvent.change(screen.getByLabelText('Đến *'), { target: { value: '16:00' } });
    fireEvent.change(screen.getByLabelText('Lý do *'), { target: { value: 'Thiếu người' } });

    expect(screen.getByRole('button', { name: 'Gửi' })).toBeDisabled();
  });

  it('LeaveDialog needs both dates and a reason', () => {
    render(<LeaveDialog onDone={vi.fn()} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Từ ngày *'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Lý do *'), { target: { value: 'Về quê ăn cưới' } });

    expect(screen.getByRole('button', { name: 'Gửi' })).toBeDisabled();
  });

  it('SwapDialog offers a colleague’s shifts in return, resets them when the colleague changes, and sends the swap', async () => {
    vi.spyOn(PayrollService, 'getSwapCandidates').mockResolvedValue([
      { staffUserId: 's3', fullName: 'Lê Chi', shifts: [swapShift({ assignmentId: 'c-1', shiftName: 'Ca chiều' })] },
      { staffUserId: 's4', fullName: null, shifts: [] },
    ]);
    const create = vi.spyOn(PayrollService, 'createSwap').mockResolvedValue(swap());
    const onDone = vi.fn();
    const onClose = vi.fn();
    render(<SwapDialog shifts={[UPCOMING, assignment({ id: 'a-9', workDate: '2099-11-21' })]} onDone={onDone} onClose={onClose} />);

    fireEvent.change(screen.getByLabelText('Ca của bạn *'), { target: { value: 'a-9' } });
    fireEvent.change(screen.getByLabelText('Ca của bạn *'), { target: { value: 'a-1' } });
    const theirs = screen.getByLabelText('Nhận lại ca của đồng nghiệp');
    expect(theirs).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Gửi' })).toBeDisabled();
    expect(await screen.findByRole('option', { name: 'Không rõ tên' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Đồng nghiệp *'), { target: { value: 's3' } });
    expect(theirs).toBeEnabled();
    fireEvent.change(theirs, { target: { value: 'c-1' } });
    fireEvent.change(screen.getByLabelText('Đồng nghiệp *'), { target: { value: 's4' } });
    expect(theirs).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Đồng nghiệp *'), { target: { value: 's3' } });
    fireEvent.change(theirs, { target: { value: 'c-1' } });
    fireEvent.change(screen.getByLabelText('Lời nhắn'), { target: { value: ' Nhờ bạn nhé ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onDone).toHaveBeenCalled();
    expect(create).toHaveBeenCalledWith('a-1', 's3', 'c-1', 'Nhờ bạn nhé');
  });

  it('SwapDialog gives a shift away, and shows when there is nothing to swap or colleagues fail to load', async () => {
    vi.spyOn(PayrollService, 'getSwapCandidates').mockRejectedValueOnce(new Error(''));
    const { unmount } = render(<SwapDialog shifts={[]} onDone={vi.fn()} onClose={vi.fn()} />);
    expect(await screen.findByText('Không tải được danh sách đồng nghiệp.')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Không có ca sắp tới' })).toBeInTheDocument();
    unmount();

    vi.spyOn(PayrollService, 'getSwapCandidates').mockResolvedValue([{ staffUserId: 's3', fullName: 'Lê Chi', shifts: [] }]);
    const create = vi.spyOn(PayrollService, 'createSwap').mockResolvedValue(swap());
    render(<SwapDialog shifts={[UPCOMING]} onDone={vi.fn()} onClose={vi.fn()} />);
    await screen.findByRole('option', { name: 'Lê Chi' });
    fireEvent.change(screen.getByLabelText('Đồng nghiệp *'), { target: { value: 's3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi' }));

    await waitFor(() => expect(create).toHaveBeenCalledWith('a-1', 's3', null, ''));
  });
});
