import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AdminPayrollPage from '../AdminPayrollPage';
import { PayrollService, formatMoney } from '@/services/api/payroll.service';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ApiError } from '@/services/api/apiClient';
import { saveBlob } from '@/components/manager/shifts/shiftFormat';
import { grade, payslip, period, ruleSet, summary } from '@/components/payroll/__tests__/payrollFixtures';

// Máy CI chạy song song nhiều file nên các lượt tải liên tiếp có thể chậm hơn mặc định 1 giây.
configure({ asyncUtilTimeout: 5000 });

vi.mock('@/components/admin/AdminHeader', () => ({ default: () => <header>Admin header</header> }));
vi.mock('@/components/manager/shifts/shiftFormat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/manager/shifts/shiftFormat')>()),
  saveBlob: vi.fn(),
}));

const DRAFT = summary({ id: 'p-draft', parkingLotId: 'lot-a' });
const APPROVED = summary({ id: 'p-appr', parkingLotId: 'lot-gone', month: 9, status: 'Approved' });
const FINAL = summary({ id: 'p-fin', parkingLotId: 'lot-b', month: 8, status: 'Finalized' });
const PAID = summary({ id: 'p-paid', parkingLotId: 'lot-b', month: 7, status: 'Paid', paidOn: '2026-08-05' });

const lots = (items: { id: string; name: string }[]) => ({ items, page: 1, pageSize: 50, totalCount: items.length, totalPages: 1 }) as never;

const mockApi = () => {
  vi.spyOn(PayrollService, 'getPeriods').mockResolvedValue([DRAFT, APPROVED, FINAL, PAID]);
  vi.spyOn(PayrollService, 'getPeriod').mockResolvedValue(period({ period: DRAFT, totalNet: 1_234_000 }));
  vi.spyOn(ParkingLotService, 'getParkingLots').mockResolvedValue(
    lots([
      { id: 'lot-a', name: 'Bãi xe nhiều tầng A' },
      { id: 'lot-b', name: 'Bãi xe ngoài trời B' },
    ])
  );
  vi.spyOn(PayrollService, 'getAllGrades').mockResolvedValue([
    grade(),
    grade({ id: 'g-l', code: 'LEAD-1', title: 'Trưởng ca bậc 1', category: 'ShiftLead', monthlySalary: 9_000_000 }),
    grade({ id: 'g-old', code: 'LEAD-0', title: 'Trưởng ca cũ', category: 'ShiftLead', isActive: false }),
  ]);
  vi.spyOn(PayrollService, 'getHolidays').mockResolvedValue([{ id: 'h-1', date: '2026-09-02', name: 'Quốc khánh' }]);
  vi.spyOn(PayrollService, 'getRuleSets').mockResolvedValue([ruleSet({ effectiveFrom: '2026-07-01', referenceWage: 2_530_000 }, 'r-2'), ruleSet()]);
  vi.spyOn(PayrollService, 'getAdminLotSetting').mockResolvedValue({ parkingLotId: 'lot-a', region: 1, weeklyRestDay: 'Sunday', isDefault: true });
};

const openTab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const periodRow = async (month: string) => {
  const table = await screen.findByRole('table', { name: 'Bảng lương' });
  return within(table).getByRole('rowheader', { name: month }).closest('tr') as HTMLElement;
};

describe('AdminPayrollPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockApi();
  });

  it('asks Parking for at most 50 lots, the most it accepts per page', async () => {
    render(<AdminPayrollPage />);
    await screen.findByRole('table', { name: 'Bảng lương' });

    expect(ParkingLotService.getParkingLots).toHaveBeenCalledWith({ pageSize: 50 });
  });

  it('sets the page title, starts on the lots payroll tab, has no managers pay tab and restores the title on leave', async () => {
    document.title = 'Trước';
    const { unmount } = render(<AdminPayrollPage />);

    expect(document.title).toBe('Lương – SPACEIN');
    expect(screen.getByRole('tab', { name: 'Bảng lương các bãi' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('tab', { name: 'Lương quản lý' })).not.toBeInTheDocument();
    expect(await screen.findByRole('table', { name: 'Bảng lương' })).toBeInTheDocument();

    unmount();
    expect(document.title).toBe('Trước');
  });

  describe('periods (read only)', () => {
    it('lists every lot period by lot name, state and pay date, with no workflow button', async () => {
      render(<AdminPayrollPage />);

      expect(screen.getByText(/Mỗi bãi do quản lý bãi đó tự lập, duyệt, chốt và trả lương/)).toBeInTheDocument();
      const draft = await periodRow('10/2026');
      await waitFor(() => expect(within(draft).getByText('Bãi xe nhiều tầng A')).toBeInTheDocument());
      const approved = await periodRow('9/2026');
      expect(within(approved).getByText('Bãi không còn trong hệ thống')).toBeInTheDocument();
      const finalized = await periodRow('8/2026');
      expect(within(finalized).getByText('Bãi xe ngoài trời B')).toBeInTheDocument();
      const paid = await periodRow('7/2026');
      expect(within(paid).getByText('05/08/2026')).toBeInTheDocument();

      const table = await screen.findByRole('table', { name: 'Bảng lương' });
      expect(within(table).queryByRole('button', { name: /Duyệt|Mở lại|Chốt|Đã trả/ })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Tính lương quản lý' })).not.toBeInTheDocument();
    });

    it('shows a lot load error and falls back to a neutral lot name', async () => {
      vi.spyOn(ParkingLotService, 'getParkingLots').mockRejectedValue(new ApiError('Số bản ghi mỗi trang phải từ 1 đến 50.', 400));
      render(<AdminPayrollPage />);

      expect(await screen.findByText('Số bản ghi mỗi trang phải từ 1 đến 50.')).toBeInTheDocument();
      expect(within(await periodRow('10/2026')).getByText('Bãi không còn trong hệ thống')).toBeInTheDocument();
    });

    it('filters by state and shows empty and error states', async () => {
      render(<AdminPayrollPage />);
      await screen.findByRole('table', { name: 'Bảng lương' });

      vi.spyOn(PayrollService, 'getPeriods').mockRejectedValueOnce(new ApiError('Lỗi bảng lương', 400));
      fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'Paid' } });

      expect(await screen.findByText('Lỗi bảng lương')).toBeInTheDocument();
      expect(PayrollService.getPeriods).toHaveBeenLastCalledWith({ status: 'Paid' });
      expect(PayrollService.getPeriods).toHaveBeenCalledWith({ status: undefined });

      vi.spyOn(PayrollService, 'getPeriods').mockResolvedValueOnce([]);
      fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'Draft' } });
      expect(await screen.findByText('Chưa có bảng lương nào.')).toBeInTheDocument();
    });

    it('downloads a period as CSV and reports a failed download', async () => {
      const blob = new Blob(['x']);
      const download = vi.spyOn(PayrollService, 'downloadPeriod').mockResolvedValueOnce({ blob, fileName: 'bang-luong.csv' });
      render(<AdminPayrollPage />);

      fireEvent.click(within(await periodRow('10/2026')).getByRole('button', { name: 'CSV' }));
      await waitFor(() => expect(saveBlob).toHaveBeenCalledWith(blob, 'bang-luong.csv'));

      download.mockRejectedValueOnce(new ApiError('Không tìm thấy bảng lương.', 404));
      fireEvent.click(within(await periodRow('10/2026')).getByRole('button', { name: 'CSV' }));
      expect(await screen.findByText('Không tìm thấy bảng lương.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
      expect(screen.queryByText('Không tìm thấy bảng lương.')).not.toBeInTheDocument();
    });

    it('opens a lot period read-only, views a payslip and closes the period again', async () => {
      const get = vi.spyOn(PayrollService, 'getPayslip').mockResolvedValueOnce(payslip());
      render(<AdminPayrollPage />);

      fireEvent.click(within(await periodRow('10/2026')).getByRole('button', { name: 'Xem' }));
      const slips = await screen.findByRole('table', { name: 'Phiếu lương của bảng' });
      expect(await screen.findByText(/Bãi xe nhiều tầng A · tháng 10\/2026 · tổng thực nhận/)).toBeInTheDocument();
      expect(screen.getByText(formatMoney(1_234_000))).toBeInTheDocument();
      expect(within(slips).queryByRole('button', { name: 'Điều chỉnh' })).not.toBeInTheDocument();

      fireEvent.click(within(slips).getByRole('button', { name: 'Phiếu' }));
      const dialog = await screen.findByRole('dialog', { name: 'Phiếu lương tháng 10/2026' });
      expect(get).toHaveBeenCalledWith('p-draft', 'ps-1');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }));

      get.mockRejectedValueOnce(new ApiError('Không tìm thấy phiếu.', 404));
      fireEvent.click(within(slips).getByRole('button', { name: 'Phiếu' }));
      expect(await screen.findByText('Không tìm thấy phiếu.')).toBeInTheDocument();

      fireEvent.click(within(await periodRow('10/2026')).getByRole('button', { name: 'Đóng' }));
      expect(screen.queryByRole('table', { name: 'Phiếu lương của bảng' })).not.toBeInTheDocument();
    });
  });

  describe('grades', () => {
    it('lists grades, adds a new one and edits an existing one', async () => {
      const save = vi.spyOn(PayrollService, 'saveGrade').mockResolvedValue(grade());
      render(<AdminPayrollPage />);
      openTab('Bậc lương');

      const table = await screen.findByRole('table', { name: 'Bậc lương' });
      expect(await within(table).findByText('LEAD-0')).toBeInTheDocument();
      expect(within(table).getAllByText('Trưởng ca')).toHaveLength(2);
      expect(within(table).getByText('Không')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Thêm bậc lương' }));
      const dialog = screen.getByRole('dialog', { name: 'Thêm bậc lương' });
      fireEvent.change(within(dialog).getByLabelText('Mã *'), { target: { value: 'LEAD-3' } });
      fireEvent.change(within(dialog).getByLabelText('Nhóm'), { target: { value: 'ShiftLead' } });
      fireEvent.change(within(dialog).getByLabelText('Tên *'), { target: { value: 'Trưởng ca bậc 3' } });
      fireEvent.change(within(dialog).getByLabelText('Bậc'), { target: { value: '3' } });
      fireEvent.change(within(dialog).getByLabelText('Lương tháng'), { target: { value: '9500000' } });
      fireEvent.change(within(dialog).getByLabelText('Phụ cấp chức vụ'), { target: { value: '500000' } });
      fireEvent.click(within(dialog).getByLabelText('Đang dùng'));
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

      expect(await screen.findByText('Đã lưu bậc lương.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
      expect(screen.queryByText('Đã lưu bậc lương.')).not.toBeInTheDocument();
      expect(save).toHaveBeenCalledWith(
        { code: 'LEAD-3', title: 'Trưởng ca bậc 3', category: 'ShiftLead', level: 3, monthlySalary: 9500000, positionAllowance: 500000, isActive: false },
        undefined
      );

      fireEvent.click(within(table).getAllByRole('button', { name: 'Sửa' })[0]);
      fireEvent.click(within(screen.getByRole('dialog', { name: 'Sửa bậc STAFF-3' })).getByRole('button', { name: 'Lưu' }));
      await waitFor(() => expect(save).toHaveBeenLastCalledWith(expect.objectContaining({ code: 'STAFF-3' }), 'g-1'));
    });

    it('keeps the dialog open with the server error, and shows a load error', async () => {
      vi.spyOn(PayrollService, 'saveGrade').mockRejectedValue(new ApiError('Mã bậc đã tồn tại.', 400));
      vi.spyOn(PayrollService, 'getAllGrades').mockRejectedValue(new ApiError('Lỗi bậc lương', 400));
      render(<AdminPayrollPage />);
      openTab('Bậc lương');

      expect(await screen.findByText('Lỗi bậc lương')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Thêm bậc lương' }));
      const dialog = screen.getByRole('dialog', { name: 'Thêm bậc lương' });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

      expect(await within(dialog).findByText('Mã bậc đã tồn tại.')).toBeInTheDocument();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('holidays', () => {
    it('lists the holidays of a year, adds one and deletes one', async () => {
      const add = vi.spyOn(PayrollService, 'addHoliday').mockResolvedValue({ id: 'h-2', date: '2026-12-31', name: 'Nghỉ bù' });
      const remove = vi.spyOn(PayrollService, 'deleteHoliday').mockResolvedValueOnce(undefined);
      render(<AdminPayrollPage />);
      openTab('Ngày lễ');

      expect(await screen.findByText('02/09/2026')).toBeInTheDocument();
      expect(PayrollService.getHolidays).toHaveBeenCalledWith(new Date().getFullYear());

      const addButton = screen.getByRole('button', { name: 'Thêm' });
      expect(addButton).toBeDisabled();
      fireEvent.change(screen.getByLabelText('Ngày'), { target: { value: '2026-12-31' } });
      fireEvent.change(screen.getByLabelText('Tên ngày lễ / nghỉ bù'), { target: { value: '   ' } });
      expect(addButton).toBeDisabled();
      fireEvent.change(screen.getByLabelText('Tên ngày lễ / nghỉ bù'), { target: { value: ' Nghỉ bù ' } });
      fireEvent.click(addButton);

      expect(await screen.findByText('Đã thêm ngày lễ.')).toBeInTheDocument();
      expect(add).toHaveBeenCalledWith('2026-12-31', 'Nghỉ bù');
      expect(screen.getByLabelText('Ngày')).toHaveValue('');
      expect(screen.getByLabelText('Tên ngày lễ / nghỉ bù')).toHaveValue('');

      fireEvent.click(screen.getByRole('button', { name: 'Xoá' }));
      expect(await screen.findByText('Đã xoá ngày lễ.')).toBeInTheDocument();
      expect(remove).toHaveBeenCalledWith('h-1');

      remove.mockRejectedValueOnce(new ApiError('Ngày lễ đã dùng trong bảng lương đã chốt.', 400));
      fireEvent.click(screen.getByRole('button', { name: 'Xoá' }));
      expect(await screen.findByText('Ngày lễ đã dùng trong bảng lương đã chốt.')).toBeInTheDocument();
      const closeButtons = screen.getAllByRole('button', { name: 'Đóng thông báo' });
      fireEvent.click(closeButtons[closeButtons.length - 1]);
      expect(screen.queryByText('Ngày lễ đã dùng trong bảng lương đã chốt.')).not.toBeInTheDocument();
    });

    it('switches year and shows an empty year', async () => {
      render(<AdminPayrollPage />);
      openTab('Ngày lễ');
      await screen.findByText('02/09/2026');

      vi.spyOn(PayrollService, 'getHolidays').mockResolvedValueOnce([]);
      fireEvent.change(screen.getByLabelText('Năm'), { target: { value: '2030' } });

      expect(await screen.findByText('Năm này chưa có ngày lễ.')).toBeInTheDocument();
      expect(PayrollService.getHolidays).toHaveBeenLastCalledWith(2030);
    });
  });

  describe('rules', () => {
    it('lists rule sets and adds a new one based on the latest', async () => {
      const add = vi.spyOn(PayrollService, 'addRuleSet').mockResolvedValueOnce(ruleSet());
      render(<AdminPayrollPage />);
      openTab('Tham số luật');

      const table = await screen.findByRole('table', { name: 'Tham số luật' });
      expect(await within(table).findByText('01/07/2026')).toBeInTheDocument();
      expect(within(table).getAllByText('10,5% / 21,5%')).toHaveLength(2);
      expect(within(table).getByText(formatMoney(2_530_000))).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Thêm bộ tham số mới' }));
      const dialog = screen.getByRole('dialog', { name: 'Bộ tham số luật mới' });
      const save = within(dialog).getByRole('button', { name: 'Lưu' });
      expect(save).toBeDisabled();
      expect(within(dialog).getByLabelText('Mức tham chiếu (trần BHXH = 20 lần)')).toHaveValue(2530000);
      fireEvent.change(within(dialog).getByLabelText('Hiệu lực từ *'), { target: { value: '2027-01-01' } });
      fireEvent.change(within(dialog).getByLabelText('Căn cứ pháp lý'), { target: { value: 'NĐ mới' } });
      fireEvent.change(within(dialog).getByLabelText('Lương tối thiểu vùng I'), { target: { value: '5600000' } });
      fireEvent.click(save);

      expect(await screen.findByText('Đã thêm bộ tham số luật.')).toBeInTheDocument();
      expect(add).toHaveBeenCalledWith(expect.objectContaining({ effectiveFrom: '2027-01-01', note: 'NĐ mới', minimumWageRegion1: 5600000, referenceWage: 2530000 }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('keeps the draft open on a server error and can be cancelled', async () => {
      vi.spyOn(PayrollService, 'addRuleSet').mockRejectedValue(new ApiError('Đã có bộ tham số cùng ngày hiệu lực.', 400));
      render(<AdminPayrollPage />);
      openTab('Tham số luật');
      await screen.findByText('01/07/2026');

      fireEvent.click(screen.getByRole('button', { name: 'Thêm bộ tham số mới' }));
      const dialog = screen.getByRole('dialog', { name: 'Bộ tham số luật mới' });
      fireEvent.change(within(dialog).getByLabelText('Hiệu lực từ *'), { target: { value: '2026-07-01' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

      expect(await within(dialog).findByText('Đã có bộ tham số cùng ngày hiệu lực.')).toBeInTheDocument();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Thêm bộ tham số mới' }));
      fireEvent.click(within(screen.getByRole('dialog', { name: 'Bộ tham số luật mới' })).getByRole('button', { name: 'Đóng' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('cannot add a rule set before any is loaded', async () => {
      vi.spyOn(PayrollService, 'getRuleSets').mockRejectedValue(new ApiError('Lỗi tham số', 400));
      render(<AdminPayrollPage />);
      openTab('Tham số luật');

      expect(await screen.findByText('Lỗi tham số')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Thêm bộ tham số mới' })).toBeDisabled();
    });
  });

  describe('lot settings', () => {
    beforeEach(() => {
      vi.spyOn(ParkingLotService, 'getParkingLots').mockResolvedValue(lots([{ id: 'lot-a', name: 'Bãi A' }]));
    });

    it('shows each lot with its region and rest day and saves a change', async () => {
      const save = vi.spyOn(PayrollService, 'saveLotSetting').mockResolvedValueOnce({ parkingLotId: 'lot-a', region: 2, weeklyRestDay: 'Monday', isDefault: false });
      render(<AdminPayrollPage />);
      openTab('Vùng lương của bãi');

      expect(await screen.findByText('Bãi A')).toBeInTheDocument();
      expect(await screen.findByText('Đang dùng mặc định')).toBeInTheDocument();
      expect(screen.getByLabelText('Nghỉ hằng tuần')).toHaveValue('Sunday');
      expect(screen.getByRole('option', { name: 'Thứ Hai' })).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Vùng'), { target: { value: '2' } });
      fireEvent.change(screen.getByLabelText('Nghỉ hằng tuần'), { target: { value: 'Monday' } });
      fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

      expect(await screen.findByText('Đã lưu thiết lập lương của Bãi A.')).toBeInTheDocument();
      expect(save).toHaveBeenCalledWith('lot-a', 2, 'Monday');

      save.mockRejectedValueOnce(new ApiError('Vùng không hợp lệ.', 400));
      fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
      expect(await screen.findByText('Vùng không hợp lệ.')).toBeInTheDocument();
    });

    it('falls back to region I and Sunday while a lot setting is unavailable, and shows a lot load error', async () => {
      vi.spyOn(PayrollService, 'getAdminLotSetting').mockRejectedValue(new Error(''));
      const save = vi.spyOn(PayrollService, 'saveLotSetting').mockResolvedValue({ parkingLotId: 'lot-a', region: 1, weeklyRestDay: 'Sunday', isDefault: false });
      const { unmount } = render(<AdminPayrollPage />);
      openTab('Vùng lương của bãi');

      await screen.findByText('Bãi A');
      expect(screen.queryByText('Đang dùng mặc định')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
      await waitFor(() => expect(save).toHaveBeenCalledWith('lot-a', 1, 'Sunday'));
      unmount();

      vi.spyOn(ParkingLotService, 'getParkingLots').mockRejectedValue(new ApiError('Lỗi danh sách bãi', 400));
      render(<AdminPayrollPage />);
      openTab('Vùng lương của bãi');
      expect(await screen.findByText('Lỗi danh sách bãi')).toBeInTheDocument();
    });
  });
});
