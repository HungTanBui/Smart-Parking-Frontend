import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Toaster, toast } from 'sonner';
import { AdjustDialog, CreatePeriodDialog, PayrollTab } from '../PayrollTab';
import { PayrollService, formatMoney } from '@/services/api/payroll.service';
import { ApiError } from '@/services/api/apiClient';
import { saveBlob } from '@/components/manager/shifts/shiftFormat';
import { grade, payslip, period, profile, row, summary } from '@/components/payroll/__tests__/payrollFixtures';

// Máy CI chạy song song nhiều file nên các lượt tải liên tiếp có thể chậm hơn mặc định 1 giây.
configure({ asyncUtilTimeout: 5000 });

vi.mock('@/components/manager/shifts/shiftFormat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/manager/shifts/shiftFormat')>()),
  saveBlob: vi.fn(),
}));

const OCT = summary();
const SEP = summary({ id: 'p-0', month: 9, status: 'Paid' });

const mockApi = () => {
  vi.spyOn(PayrollService, 'getLotPeriods').mockResolvedValue([OCT, SEP]);
  vi.spyOn(PayrollService, 'getLotPeriod').mockImplementation(async (_lot, id) =>
    id === 'p-0' ? period({ period: SEP, payslips: [row({ id: 'ps-0' })] }) : period({ missingProfiles: [{ staffUserId: 's9', fullName: null }, { staffUserId: 's3', fullName: 'Lê Chi' }] })
  );
  vi.spyOn(PayrollService, 'getLotProfiles').mockResolvedValue([
    { staffUserId: 's1', fullName: 'Nguyễn An', profile: profile() },
    { staffUserId: 's2', fullName: 'Trần Bình', profile: profile({ staffUserId: 's2', contractType: 'PartTime', hourlyRate: 30_000, dependents: 1 }) },
    { staffUserId: 's3', fullName: null, profile: null },
  ]);
  vi.spyOn(PayrollService, 'getGrades').mockResolvedValue([grade(), grade({ id: 'g-l', title: 'Trưởng ca bậc 1', category: 'ShiftLead' })]);
  vi.spyOn(PayrollService, 'getLotSetting').mockResolvedValue({ parkingLotId: 'lot-a', region: 1, weeklyRestDay: 'Sunday', isDefault: true });
};

const setup = (lotId = 'lot-a') => {
  const onChanged = vi.fn();
  const view = render(
    <>
      <Toaster />
      <PayrollTab lotId={lotId} version={0} onChanged={onChanged} />
    </>
  );
  return { onChanged, ...view };
};

const payrollTable = () => screen.findByRole('table', { name: 'Bảng lương' });

describe('PayrollTab', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    toast.dismiss();
    mockApi();
  });

  it('switches to the lot payroll settings and back, and reloads after a settings change', async () => {
    vi.spyOn(PayrollService, 'getLotHolidays').mockResolvedValue([]);
    const saveSetting = vi.spyOn(PayrollService, 'saveLotSetting').mockResolvedValue({ parkingLotId: 'lot-a', region: 1, weeklyRestDay: 'Monday', isDefault: false });
    const { onChanged } = setup();
    await payrollTable();
    expect(screen.getByRole('tab', { name: 'Bảng lương' })).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(screen.getByRole('tab', { name: 'Cài đặt lương' }));
    expect(screen.queryByRole('table', { name: 'Bảng lương' })).not.toBeInTheDocument();
    expect(await screen.findByRole('table', { name: 'Bậc lương của bãi' })).toBeInTheDocument();
    const lotsBefore = vi.mocked(PayrollService.getLotPeriods).mock.calls.length;
    fireEvent.change(screen.getByLabelText('Nghỉ hằng tuần'), { target: { value: 'Monday' } });
    fireEvent.click(within(screen.getByRole('region', { name: 'Vùng lương và ngày nghỉ tuần' })).getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã lưu vùng lương và ngày nghỉ của bãi.'));
    expect(saveSetting).toHaveBeenCalledWith('lot-a', 1, 'Monday');

    fireEvent.click(screen.getByRole('tab', { name: 'Bảng lương' }));
    expect(await payrollTable()).toBeInTheDocument();
    await waitFor(() => expect(vi.mocked(PayrollService.getLotPeriods).mock.calls.length).toBeGreaterThan(lotsBefore));
  });

  it('shows the latest period, the lot setting, missing profiles and the staff profiles', async () => {
    setup();

    const table = await payrollTable();
    expect(screen.getByRole('combobox', { name: 'Bảng lương' })).toHaveValue('p-1');
    expect(screen.getByText('Nháp')).toBeInTheDocument();
    expect(screen.getByText(/27 ngày công chuẩn · 1 phiếu/)).toBeInTheDocument();
    expect(within(table).getByText('Toàn thời gian')).toBeInTheDocument();
    expect(within(table).getByText(formatMoney(7_979_500))).toBeInTheDocument();
    expect(screen.queryByText(/mặc định; đổi trong Cài đặt lương/)).not.toBeInTheDocument();
    expect(screen.getByText(/Chưa có hồ sơ lương nên chưa tính: s9, Lê Chi/)).toBeInTheDocument();

    const profiles = await screen.findByRole('table', { name: 'Hồ sơ lương' });
    expect(within(profiles).getByText(formatMoney(7_500_000))).toBeInTheDocument();
    expect(within(profiles).getByText(`${formatMoney(30_000)}/giờ`)).toBeInTheDocument();
    expect(within(profiles).getByText('Không rõ tên')).toBeInTheDocument();
    expect(within(profiles).getAllByText('—')).toHaveLength(4);
    expect(screen.getByText('(1 người chưa có)')).toBeInTheDocument();
    await waitFor(() => expect(within(profiles).getByRole('button', { name: 'Lập hồ sơ' })).toBeEnabled());
  });

  it('locks a paid period: no recalculation, no adjustment and no more workflow step', async () => {
    setup();
    await payrollTable();

    fireEvent.change(screen.getByRole('combobox', { name: 'Bảng lương' }), { target: { value: 'p-0' } });

    expect(await screen.findByText('Đã trả lương. Sai sót thì điều chỉnh ở tháng sau.')).toBeInTheDocument();
    const steps = screen.getByRole('group', { name: 'Duyệt và trả lương' });
    expect(within(steps).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tính lại' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Điều chỉnh lương/ })).not.toBeInTheDocument();
  });

  it('lets the manager approve a draft of the lot', async () => {
    const change = vi.spyOn(PayrollService, 'changeLotPeriod').mockResolvedValue(OCT);
    const { onChanged } = setup();
    await payrollTable();

    expect(screen.queryByText(/Bản nháp/)).not.toBeInTheDocument();
    expect(PayrollService.getLotSetting).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Duyệt' }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã duyệt bảng lương: không sửa được nữa.'));
    expect(change).toHaveBeenCalledWith('lot-a', 'p-1', 'approve', undefined);
  });

  it('reopens or finalizes an approved period, and shows a refused step', async () => {
    const approved = summary({ status: 'Approved' });
    vi.spyOn(PayrollService, 'getLotPeriods').mockResolvedValue([approved]);
    vi.spyOn(PayrollService, 'getLotPeriod').mockResolvedValue(period({ period: approved }));
    const change = vi.spyOn(PayrollService, 'changeLotPeriod').mockResolvedValue(approved);
    const { onChanged } = setup();
    await payrollTable();

    expect(screen.queryByRole('button', { name: /Điều chỉnh lương/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mở lại' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã mở lại bảng lương về nháp.'));
    expect(change).toHaveBeenCalledWith('lot-a', 'p-1', 'reopen', undefined);

    fireEvent.click(screen.getByRole('button', { name: 'Chốt' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã chốt: nhân viên đã xem được phiếu lương.'));
    expect(change).toHaveBeenCalledWith('lot-a', 'p-1', 'finalize', undefined);

    const toastError = vi.spyOn(toast, 'error');
    change.mockRejectedValueOnce(new ApiError('Bảng lương không ở trạng thái cho phép thao tác này.', 400));
    fireEvent.click(screen.getByRole('button', { name: 'Chốt' }));
    expect(await screen.findByText('Bảng lương không ở trạng thái cho phép thao tác này.')).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith('Bảng lương không ở trạng thái cho phép thao tác này.');
  });

  it('records the payment date of a finalized period and keeps the dialog open on error', async () => {
    const finalized = summary({ status: 'Finalized' });
    vi.spyOn(PayrollService, 'getLotPeriods').mockResolvedValue([finalized]);
    vi.spyOn(PayrollService, 'getLotPeriod').mockResolvedValue(period({ period: finalized }));
    const change = vi
      .spyOn(PayrollService, 'changeLotPeriod')
      .mockRejectedValueOnce(new ApiError('Ngày trả không hợp lệ.', 400))
      .mockResolvedValue(summary({ status: 'Paid' }));
    const toastError = vi.spyOn(toast, 'error');
    const { onChanged } = setup();
    await payrollTable();

    fireEvent.click(screen.getByRole('button', { name: 'Đã trả lương' }));
    let dialog = screen.getByRole('dialog', { name: 'Ngày trả lương' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đã trả lương' }));
    dialog = screen.getByRole('dialog', { name: 'Ngày trả lương' });
    fireEvent.change(within(dialog).getByLabelText('Ngày trả'), { target: { value: '' } });
    expect(within(dialog).getByRole('button', { name: 'Lưu' })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Ngày trả'), { target: { value: '2026-11-05' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

    expect(await within(dialog).findByText('Ngày trả không hợp lệ.')).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith('Ngày trả không hợp lệ.');
    expect(screen.getByRole('dialog', { name: 'Ngày trả lương' })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã ghi nhận ngày trả lương.'));
    expect(change).toHaveBeenCalledWith('lot-a', 'p-1', 'mark-paid', '2026-11-05');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('recalculates a draft and shows an error toast when it fails', async () => {
    const recalc = vi.spyOn(PayrollService, 'recalculateLotPeriod').mockResolvedValueOnce(period());
    const toastError = vi.spyOn(toast, 'error');
    const { onChanged } = setup();
    await payrollTable();

    fireEvent.click(screen.getByRole('button', { name: 'Tính lại' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã tính lại bảng lương.'));
    expect(recalc).toHaveBeenCalledWith('lot-a', 'p-1');

    recalc.mockRejectedValueOnce(new ApiError('Kỳ công chưa chốt.', 400));
    fireEvent.click(screen.getByRole('button', { name: 'Tính lại' }));
    expect(await screen.findByText('Kỳ công chưa chốt.')).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith('Kỳ công chưa chốt.');
  });

  it('downloads the period as CSV and reports download failure as a toast', async () => {
    const blob = new Blob(['a']);
    const download = vi.spyOn(PayrollService, 'downloadLotPeriod').mockResolvedValueOnce({ blob, fileName: 'luong.csv' });
    const toastError = vi.spyOn(toast, 'error');
    const { onChanged } = setup();
    await payrollTable();

    fireEvent.click(screen.getByRole('button', { name: 'Tải CSV' }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã tải bảng lương.'));
    expect(saveBlob).toHaveBeenCalledWith(blob, 'luong.csv');

    download.mockRejectedValueOnce(new ApiError('Không xuất được tệp CSV.', 500));
    fireEvent.click(screen.getByRole('button', { name: 'Tải CSV' }));
    expect(await screen.findByText('Không xuất được tệp CSV.')).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith('Không xuất được tệp CSV.');
  });

  it('opens a payslip, and reports when it cannot be loaded as an error toast', async () => {
    const get = vi.spyOn(PayrollService, 'getLotPayslip').mockResolvedValueOnce(payslip());
    const toastError = vi.spyOn(toast, 'error');
    setup();
    await payrollTable();

    fireEvent.click(screen.getByRole('button', { name: 'Xem phiếu lương của Nguyễn An' }));
    const dialog = await screen.findByRole('dialog', { name: 'Phiếu lương tháng 10/2026' });
    expect(get).toHaveBeenCalledWith('lot-a', 'p-1', 'ps-1');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    get.mockRejectedValueOnce(new ApiError('Không tìm thấy phiếu.', 404));
    fireEvent.click(screen.getByRole('button', { name: 'Xem phiếu lương của Nguyễn An' }));
    expect(await screen.findByText('Không tìm thấy phiếu.')).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith('Không tìm thấy phiếu.');
  });

  it('adjusts a draft payslip', async () => {
    const adjust = vi.spyOn(PayrollService, 'adjustLotPayslip').mockResolvedValue(period());
    const { onChanged } = setup();
    await payrollTable();

    fireEvent.click(screen.getByRole('button', { name: 'Điều chỉnh lương của Nguyễn An' }));
    fireEvent.change(screen.getByLabelText(/Thưởng/), { target: { value: '200000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu và tính lại' }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã lưu điều chỉnh và tính lại.'));
    expect(adjust).toHaveBeenCalledWith('lot-a', 'p-1', 'ps-1', { bonus: 200000, advance: 0, deduction: 0, note: '' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('creates a month and switches to it', async () => {
    vi.spyOn(PayrollService, 'createLotPeriod').mockResolvedValue(period({ period: SEP }));
    const { onChanged } = setup();
    await payrollTable();

    fireEvent.click(screen.getByRole('button', { name: 'Tính lương tháng' }));
    fireEvent.change(screen.getByLabelText('Tháng'), { target: { value: '2026-09' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tính lương' }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã tính lương tháng 9/2026.'));
    expect(PayrollService.createLotPeriod).toHaveBeenCalledWith('lot-a', 2026, 9);
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Bảng lương' })).toHaveValue('p-0'));
  });

  it('edits a staff profile', async () => {
    const save = vi.spyOn(PayrollService, 'saveLotProfile').mockResolvedValue(profile());
    const { onChanged } = setup();
    const profiles = await screen.findByRole('table', { name: 'Hồ sơ lương' });
    await waitFor(() => expect(within(profiles).getByRole('button', { name: 'Lập hồ sơ' })).toBeEnabled());

    fireEvent.click(within(profiles).getByRole('button', { name: 'Lập hồ sơ' }));
    const dialog = screen.getByRole('dialog', { name: 'Hồ sơ lương – nhân viên' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

    await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã lưu hồ sơ lương.'));
    expect(save).toHaveBeenCalledWith('lot-a', 's3', expect.objectContaining({ payGradeId: 'g-1' }));

    fireEvent.click(within(profiles).getAllByRole('button', { name: 'Sửa' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows empty states and load errors, and resets the selection when the lot changes', async () => {
    vi.spyOn(PayrollService, 'getLotPeriods').mockRejectedValue(new ApiError('Lỗi bảng lương', 400));
    vi.spyOn(PayrollService, 'getLotProfiles').mockRejectedValue(new ApiError('Lỗi hồ sơ', 400));
    const { rerender } = setup();

    expect(await screen.findByText('Lỗi bảng lương')).toBeInTheDocument();
    expect(await screen.findByText('Lỗi hồ sơ')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Bảng lương' })).toBeDisabled();
    expect(screen.getByRole('option', { name: 'Chưa có bảng lương' })).toBeInTheDocument();
    expect(screen.getByText('Bãi chưa có nhân viên trực.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tải CSV' })).not.toBeInTheDocument();

    vi.spyOn(PayrollService, 'getLotPeriods').mockResolvedValue([OCT]);
    vi.spyOn(PayrollService, 'getLotPeriod').mockResolvedValue(period({ payslips: [] }));
    rerender(<PayrollTab lotId="lot-b" version={0} onChanged={vi.fn()} />);
    expect(await screen.findByText('Bảng lương chưa có phiếu nào.')).toBeInTheDocument();
    expect(PayrollService.getLotPeriod).toHaveBeenCalledWith('lot-b', 'p-1');
  });

  it('reloads on demand', async () => {
    setup();
    await payrollTable();

    fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }));

    await waitFor(() => expect(PayrollService.getLotPeriods).toHaveBeenCalledTimes(2));
  });
});

describe('CreatePeriodDialog', () => {
  afterEach(() => vi.useRealTimers());

  it('defaults to the previous month, even across a new year', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 0, 15));
    render(<CreatePeriodDialog onCreate={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getByRole('dialog', { name: 'Tính lương tháng' })).toBeInTheDocument();
    expect(screen.getByLabelText('Tháng')).toHaveValue('2025-12');
  });

  it('shows the server error via toast and inline notice, keeps the dialog open and cannot submit an empty month', async () => {
    const onClose = vi.fn();
    const onCreate = vi.fn().mockRejectedValue(new ApiError('Kỳ công tháng này chưa chốt.', 400));
    const toastError = vi.spyOn(toast, 'error');
    render(<CreatePeriodDialog onCreate={onCreate} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'Tính lương' }));
    expect(await screen.findByText('Kỳ công tháng này chưa chốt.')).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith('Kỳ công tháng này chưa chốt.');
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Tháng'), { target: { value: '' } });
    expect(screen.getByRole('button', { name: 'Tính lương' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('AdjustDialog', () => {
  it('starts from the current values, treats invalid numbers as zero and trims the note', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(<AdjustDialog row={row({ bonus: 100, advance: 200, deduction: 300 })} onSave={onSave} onClose={onClose} />);

    expect(screen.getByRole('dialog', { name: 'Điều chỉnh lương – Nguyễn An' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Thưởng/)).toHaveValue(100);
    fireEvent.change(screen.getByLabelText('Thu hồi tạm ứng'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Khấu trừ bồi thường thiệt hại'), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText('Ghi chú'), { target: { value: '  Làm vỡ barie  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu và tính lại' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith(100, 0, 50, 'Làm vỡ barie');
  });

  it('shows the error via toast and inline notice when the deduction is over the legal cap', async () => {
    const onClose = vi.fn();
    const toastError = vi.spyOn(toast, 'error');
    render(<AdjustDialog row={row()} onSave={vi.fn().mockRejectedValue(new ApiError('Khấu trừ vượt 30% lương.', 400))} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'Lưu và tính lại' }));

    expect(await screen.findByText('Khấu trừ vượt 30% lương.')).toBeInTheDocument();
    expect(toastError).toHaveBeenCalledWith('Khấu trừ vượt 30% lương.');
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(onClose).toHaveBeenCalled();
  });
});
