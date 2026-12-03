import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from 'sonner';
import { RequestsTab } from '../RequestsTab';
import { PayrollService } from '@/services/api/payroll.service';
import { ShiftService } from '@/services/api/shift.service';
import { ApiError } from '@/services/api/apiClient';
import { leave, overtime, swap } from '@/components/payroll/__tests__/payrollFixtures';

// Máy CI chạy song song nhiều file nên các lượt tải liên tiếp có thể chậm hơn mặc định 1 giây.
configure({ asyncUtilTimeout: 5000 });

const setup = () => {
  const onChanged = vi.fn();
  render(<RequestsTab lotId="lot-a" version={0} onChanged={onChanged} />);
  return { onChanged };
};

describe('RequestsTab', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(PayrollService, 'getLotOvertime').mockResolvedValue([
      overtime(),
      overtime({ id: 'o-2', staffName: null, status: 'Rejected', reviewNote: 'Đủ người', minutes: 90 }),
    ]);
    vi.spyOn(PayrollService, 'getLotLeave').mockResolvedValue([
      leave(),
      leave({ id: 'l-2', staffName: null, type: 'Sick', isPaid: false, status: 'Approved', reviewNote: 'OK' }),
    ]);
    vi.spyOn(PayrollService, 'getLeaveImpact').mockResolvedValue([]);
    vi.spyOn(PayrollService, 'getLotSwaps').mockResolvedValue([
      swap(),
      swap({ id: 'w-2', requesterName: null, colleagueName: null, requesterShift: null, colleagueShift: null, status: 'Pending' }),
    ]);
  });

  it('lists overtime, leave and swap requests with their states', async () => {
    setup();

    const ot = await screen.findByRole('table', { name: 'Đơn làm thêm giờ' });
    expect(within(ot).getByText(/\(2 giờ\)/)).toBeInTheDocument();
    expect(within(ot).getByText(/\(1,5 giờ\)/)).toBeInTheDocument();
    expect(within(ot).getByText('Đủ người')).toBeInTheDocument();
    expect(within(ot).getAllByText('Không rõ tên')).toHaveLength(1);

    const lv = screen.getByRole('table', { name: 'Đơn nghỉ' });
    expect(within(lv).getByText('Phép năm')).toBeInTheDocument();
    expect(within(lv).getByText('Có lương')).toBeInTheDocument();
    expect(within(lv).getByText('Không lương')).toBeInTheDocument();
    expect(within(lv).getAllByText('20/11/2026 – 21/11/2026')).toHaveLength(2);

    const sw = screen.getByRole('table', { name: 'Yêu cầu đổi ca' });
    expect(within(sw).getByText('Ca sáng 20/11/2026 (06:00–14:00)')).toBeInTheDocument();
    expect(within(sw).getByText('Ca chiều 20/11/2026 (14:00–22:00)')).toBeInTheDocument();
    expect(within(sw).getByText('Ca đã bị xoá')).toBeInTheDocument();
    expect(within(sw).getByText('Nhường ca')).toBeInTheDocument();
    expect(within(sw).getAllByText('Không rõ tên')).toHaveLength(2);

    // chỉ đơn đang chờ (hoặc đổi ca đồng nghiệp đã nhận) mới có nút xử lý
    expect(screen.getAllByRole('button', { name: /^Xử lý/ })).toHaveLength(3);
  });

  it('lists the requests waiting for the manager first, then the handled ones newest first', async () => {
    vi.spyOn(PayrollService, 'getLotOvertime').mockResolvedValue([
      overtime({ id: 'o-old', staffName: 'Cũ', status: 'Approved', workDate: '2026-09-17' }),
      overtime({ id: 'o-new', staffName: 'Mới duyệt', status: 'Rejected', workDate: '2026-11-19' }),
      overtime({ id: 'o-wait', staffName: 'Đang chờ', status: 'Pending', workDate: '2026-11-20' }),
    ]);
    vi.spyOn(PayrollService, 'getLotSwaps').mockResolvedValue([
      swap({ id: 'w-done', requesterName: 'Xong', status: 'Approved' }),
      swap({ id: 'w-open', requesterName: 'Chờ duyệt', status: 'Accepted' }),
    ]);
    setup();

    const ot = await screen.findByRole('table', { name: 'Đơn làm thêm giờ' });
    const names = within(ot).getAllByRole('rowheader').map((r) => r.textContent);
    expect(names).toEqual(['Đang chờ', 'Mới duyệt', 'Cũ']);
    const sw = screen.getByRole('table', { name: 'Yêu cầu đổi ca' });
    expect(within(sw).getAllByRole('rowheader').map((r) => r.textContent)).toEqual(['Chờ duyệt', 'Xong']);
  });

  it('shows empty states and load errors', async () => {
    vi.spyOn(PayrollService, 'getLotOvertime').mockRejectedValue(new ApiError('Lỗi OT', 400));
    vi.spyOn(PayrollService, 'getLotLeave').mockRejectedValue(new Error(''));
    vi.spyOn(PayrollService, 'getLotSwaps').mockRejectedValue(new Error(''));
    setup();

    expect(await screen.findByText('Lỗi OT')).toBeInTheDocument();
    expect(await screen.findByText('Không tải được đơn nghỉ.')).toBeInTheDocument();
    expect(await screen.findByText('Không tải được yêu cầu đổi ca.')).toBeInTheDocument();
    expect(screen.getByText('Chưa có đơn làm thêm giờ.')).toBeInTheDocument();
    expect(screen.getByText('Chưa có đơn nghỉ.')).toBeInTheDocument();
    expect(screen.getByText('Chưa có yêu cầu đổi ca.')).toBeInTheDocument();
  });

  it('approves an overtime request and reloads the lists', async () => {
    const review = vi.spyOn(PayrollService, 'reviewOvertime').mockResolvedValue(overtime({ status: 'Approved' }));
    const { onChanged } = setup();

    fireEvent.click(await screen.findByRole('button', { name: 'Xử lý đơn làm thêm của Nguyễn An' }));
    const dialog = screen.getByRole('dialog', { name: 'Đơn làm thêm giờ' });
    expect(within(dialog).getByText(/xin làm thêm 2 giờ ngày 16\/11\/2026: Đông khách/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Duyệt' }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã duyệt đơn.'));
    expect(review).toHaveBeenCalledWith('lot-a', 'o-1', true, '');
    await waitFor(() => expect(PayrollService.getLotOvertime).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('rejects a leave request with a reason', async () => {
    const review = vi.spyOn(PayrollService, 'reviewLeave').mockResolvedValue(leave({ status: 'Rejected' }));
    const { onChanged } = setup();

    fireEvent.click(await screen.findByRole('button', { name: 'Xử lý đơn nghỉ của Nguyễn An' }));
    const dialog = screen.getByRole('dialog', { name: 'Đơn nghỉ' });
    expect(within(dialog).getByText(/xin nghỉ phép năm 2 ngày làm việc/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/Ghi chú/), { target: { value: 'Thiếu người' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Từ chối' }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã từ chối đơn.'));
    expect(review).toHaveBeenCalledWith('lot-a', 'l-1', false, 'Thiếu người');
  });

  it('approves an accepted swap, and a give-away swap reads without a shift in return', async () => {
    const review = vi.spyOn(PayrollService, 'reviewSwap').mockResolvedValue(swap({ status: 'Approved' }));
    vi.spyOn(PayrollService, 'getLotSwaps').mockResolvedValue([swap(), swap({ id: 'w-3', requesterName: 'Lê Chi', colleagueShift: null })]);
    const { onChanged } = setup();

    fireEvent.click(await screen.findByRole('button', { name: 'Xử lý đổi ca của Nguyễn An' }));
    let dialog = screen.getByRole('dialog', { name: 'Đổi ca' });
    expect(within(dialog).getByText(/nhường Ca sáng 20\/11\/2026 \(06:00–14:00\) cho Trần Bình và nhận Ca chiều/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Duyệt' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã duyệt đơn.'));
    expect(review).toHaveBeenCalledWith('lot-a', 'w-1', true, '');

    fireEvent.click(await screen.findByRole('button', { name: 'Xử lý đổi ca của Lê Chi' }));
    dialog = screen.getByRole('dialog', { name: 'Đổi ca' });
    expect(within(dialog).getByText(/cho Trần Bình\.$/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('reloads on demand', async () => {
    setup();
    await screen.findByRole('table', { name: 'Đơn nghỉ' });

    fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }));

    await waitFor(() => expect(PayrollService.getLotLeave).toHaveBeenCalledTimes(2));
    expect(PayrollService.getLotSwaps).toHaveBeenCalledTimes(2);
  });

  it('shows impacted shifts in leave review dialog and sends chosen replacements on approve', async () => {
    vi.spyOn(PayrollService, 'getLeaveImpact').mockResolvedValue([
      {
        assignmentId: 'a-1',
        shiftId: 's-1',
        shiftName: 'Sáng',
        workDate: '2026-11-25',
        startsAt: '2026-11-24T23:00:00Z',
        endsAt: '2026-11-25T07:00:00Z',
        positionName: 'Cổng vào',
      },
      {
        assignmentId: 'a-2',
        shiftId: 's-2',
        shiftName: 'Chiều',
        workDate: '2026-11-26',
        startsAt: '2026-11-26T07:00:00Z',
        endsAt: '2026-11-26T15:00:00Z',
        positionName: 'Làn B',
      },
    ]);
    vi.spyOn(ShiftService, 'getReplacements')
      .mockResolvedValueOnce([
        { staffUserId: 'u-2', fullName: 'Trần Bình', available: true, reason: null },
        { staffUserId: 'u-3', fullName: 'Lê Chi', available: false, reason: 'Trùng ca' },
      ])
      .mockResolvedValueOnce([{ staffUserId: 'u-4', fullName: 'Phạm Dũng', available: true, reason: null }]);
    const review = vi.spyOn(PayrollService, 'reviewLeave').mockResolvedValue(leave({ status: 'Approved' }));
    const { onChanged } = setup();

    fireEvent.click(await screen.findByRole('button', { name: 'Xử lý đơn nghỉ của Nguyễn An' }));
    const dialog = screen.getByRole('dialog', { name: 'Đơn nghỉ' });

    expect(await within(dialog).findByText('Đơn này làm trống 2 ca: Sáng 25/11, Chiều 26/11')).toBeInTheDocument();
    expect(within(dialog).getByText('Ca không chọn người thay sẽ hiện là ca thiếu người trên lịch.')).toBeInTheDocument();

    const selects = await within(dialog).findAllByLabelText('Người thay (không bắt buộc)');
    expect(selects).toHaveLength(2);
    expect(within(selects[0]).getByRole('option', { name: 'Để trống ca' })).toBeInTheDocument();
    expect(within(selects[0]).getByRole('option', { name: 'Trần Bình' })).toBeInTheDocument();
    expect(within(selects[0]).queryByRole('option', { name: 'Lê Chi' })).not.toBeInTheDocument();

    // Chỉ chọn người thay cho ca 1, ca 2 để trống
    fireEvent.change(selects[0], { target: { value: 'u-2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Duyệt' }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã duyệt đơn.'));
    expect(review).toHaveBeenCalledWith('lot-a', 'l-1', true, '', [{ assignmentId: 'a-1', staffUserId: 'u-2' }]);
  });

  it('shows nothing extra when leave impact is empty and keeps dialog open with error toast on 400 error', async () => {
    vi.spyOn(PayrollService, 'getLeaveImpact').mockResolvedValue([]);
    vi.spyOn(PayrollService, 'reviewLeave').mockRejectedValue(new ApiError('Không đủ điều kiện duyệt đơn.', 400));
    const toastError = vi.spyOn(toast, 'error');
    setup();

    fireEvent.click(await screen.findByRole('button', { name: 'Xử lý đơn nghỉ của Nguyễn An' }));
    const dialog = screen.getByRole('dialog', { name: 'Đơn nghỉ' });

    await waitFor(() => expect(PayrollService.getLeaveImpact).toHaveBeenCalledWith('lot-a', 'l-1'));
    expect(within(dialog).queryByText(/Đơn này làm trống/)).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Duyệt' }));
    expect(await within(dialog).findByText('Không đủ điều kiện duyệt đơn.')).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith('Không đủ điều kiện duyệt đơn.');
    expect(screen.getByRole('dialog', { name: 'Đơn nghỉ' })).toBeInTheDocument();
  });

  it('validates empty reject note inline without a toast, handles getLeaveImpact failure and unknown candidate name, and closes dialog', async () => {
    vi.spyOn(PayrollService, 'getLeaveImpact').mockRejectedValueOnce(new Error('network'));
    const toastError = vi.spyOn(toast, 'error');
    setup();

    fireEvent.click(await screen.findByRole('button', { name: 'Xử lý đơn nghỉ của Nguyễn An' }));
    const dialog = screen.getByRole('dialog', { name: 'Đơn nghỉ' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Từ chối' }));
    expect(await within(dialog).findByText('Vui lòng nhập lý do từ chối.')).toBeInTheDocument();
    expect(toastError).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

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
    vi.spyOn(ShiftService, 'getReplacements').mockResolvedValueOnce([
      { staffUserId: 'u-x', fullName: null as any, available: true, reason: null },
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Xử lý đơn nghỉ của Nguyễn An' }));
    const dialog2 = screen.getByRole('dialog', { name: 'Đơn nghỉ' });
    expect(await within(dialog2).findByRole('option', { name: 'Không rõ tên' })).toBeInTheDocument();
    fireEvent.click(within(dialog2).getByRole('button', { name: 'Đóng' }));
  });
});
