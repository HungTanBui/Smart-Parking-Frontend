import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AdminPayrollPage from '../AdminPayrollPage';
import { PayrollService, formatMoney } from '@/services/api/payroll.service';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { UserManagementService } from '@/services/api/user-management.service';
import { ApiError } from '@/services/api/apiClient';
import { saveBlob } from '@/components/manager/shifts/shiftFormat';
import { grade, payslip, period, profile, row, ruleSet, summary } from '@/components/payroll/__tests__/payrollFixtures';

// Máy CI chạy song song nhiều file nên các lượt tải liên tiếp có thể chậm hơn mặc định 1 giây.
configure({ asyncUtilTimeout: 5000 });

vi.mock('@/components/admin/AdminHeader', () => ({ default: () => <header>Admin header</header> }));
vi.mock('@/components/manager/shifts/shiftFormat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/manager/shifts/shiftFormat')>()),
  saveBlob: vi.fn(),
}));

const DRAFT = summary({ id: 'p-draft', parkingLotId: 'lot-a' });
const APPROVED = summary({ id: 'p-appr', parkingLotId: 'lot-gone', month: 9, status: 'Approved' });
const FINAL = summary({ id: 'p-fin', parkingLotId: null, month: 8, status: 'Finalized' });
const PAID = summary({ id: 'p-paid', parkingLotId: null, month: 7, status: 'Paid', paidOn: '2026-08-05' });
const MANAGER_DRAFT = summary({ id: 'p-mgr', parkingLotId: null, month: 6 });

const lots = (items: { id: string; name: string }[]) => ({ items, page: 1, pageSize: 100, totalCount: items.length, totalPages: 1 }) as never;

const mockApi = () => {
  vi.spyOn(PayrollService, 'getPeriods').mockResolvedValue([DRAFT, APPROVED, FINAL, PAID, MANAGER_DRAFT]);
  vi.spyOn(PayrollService, 'getPeriod').mockImplementation(async (id) =>
    id === 'p-mgr'
      ? period({ period: MANAGER_DRAFT, payslips: [row({ id: 'ps-m', staffName: 'Phạm Quản Lý' })] })
      : period({ period: DRAFT, totalNet: 1_234_000 })
  );
  vi.spyOn(ParkingLotService, 'getParkingLots').mockResolvedValue(lots([{ id: 'lot-a', name: 'Bãi A' }]));
  vi.spyOn(PayrollService, 'getManagerProfiles').mockResolvedValue([profile({ staffUserId: 'm-1', gradeTitle: 'Quản lý bậc 2', monthlySalary: 18_000_000, dependents: 1 })]);
  vi.spyOn(UserManagementService, 'getUsers').mockResolvedValue({
    items: [
      { id: 'm-1', fullName: 'Phạm Quản Lý', email: 'ql1@example.test' },
      { id: 'm-2', fullName: 'Võ Quản Lý', email: 'ql2@example.test' },
    ],
    page: 1,
    pageSize: 100,
    totalCount: 2,
    totalPages: 1,
  } as never);
  vi.spyOn(PayrollService, 'getAllGrades').mockResolvedValue([
    grade(),
    grade({ id: 'g-m', code: 'MGR-2', title: 'Quản lý bậc 2', category: 'Manager', monthlySalary: 18_000_000 }),
    grade({ id: 'g-old', code: 'MGR-0', title: 'Quản lý cũ', category: 'Manager', isActive: false }),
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

  it('asks Parking and Identity for at most 50 lots and managers, the most they accept per page', async () => {
    render(<AdminPayrollPage />);
    await screen.findByRole('table', { name: 'Bảng lương' });
    openTab('Lương quản lý');
    await screen.findAllByText('Phạm Quản Lý');

    expect(ParkingLotService.getParkingLots).toHaveBeenCalledWith({ pageSize: 50 });
    expect(UserManagementService.getUsers).toHaveBeenCalledWith({ role: 'Manager', pageSize: 50 });
  });

  it('sets the page title, starts on the approval tab and restores the title on leave', async () => {
    document.title = 'Trước';
    const { unmount } = render(<AdminPayrollPage />);

    expect(document.title).toBe('Lương – SPACEIN');
    expect(screen.getByRole('tab', { name: 'Duyệt bảng lương' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('table', { name: 'Bảng lương' })).toBeInTheDocument();

    unmount();
    expect(document.title).toBe('Trước');
  });

  describe('periods', () => {
    it('lists every period with its lot, state, pay date and the next steps', async () => {
      render(<AdminPayrollPage />);

      const draft = await periodRow('10/2026');
      await waitFor(() => expect(within(draft).getByText('Bãi A')).toBeInTheDocument());
      expect(within(draft).getByRole('button', { name: 'Duyệt' })).toBeInTheDocument();
      const approved = await periodRow('9/2026');
      expect(within(approved).getByText('Bãi')).toBeInTheDocument();
      expect(within(approved).getByRole('button', { name: 'Mở lại' })).toBeInTheDocument();
      expect(within(approved).getByRole('button', { name: 'Chốt' })).toBeInTheDocument();
      const finalized = await periodRow('8/2026');
      expect(within(finalized).getByText('Quản lý bãi (toàn hệ thống)')).toBeInTheDocument();
      expect(within(finalized).getByRole('button', { name: 'Đã trả' })).toBeInTheDocument();
      const paid = await periodRow('7/2026');
      expect(within(paid).getByText('05/08/2026')).toBeInTheDocument();
      expect(within(paid).queryByRole('button', { name: /Duyệt|Chốt|Đã trả/ })).not.toBeInTheDocument();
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

    it('approves, reopens and finalizes, and shows a closable error when a step fails', async () => {
      const change = vi.spyOn(PayrollService, 'changePeriod').mockResolvedValue(DRAFT);
      render(<AdminPayrollPage />);

      fireEvent.click(within(await periodRow('10/2026')).getByRole('button', { name: 'Duyệt' }));
      expect(await screen.findByText('Đã duyệt bảng lương.')).toBeInTheDocument();
      expect(change).toHaveBeenLastCalledWith('p-draft', 'approve', undefined);

      fireEvent.click(within(await periodRow('9/2026')).getByRole('button', { name: 'Mở lại' }));
      expect(await screen.findByText('Đã trả bảng lương về nháp.')).toBeInTheDocument();
      fireEvent.click(within(await periodRow('9/2026')).getByRole('button', { name: 'Chốt' }));
      expect(await screen.findByText('Đã chốt: nhân viên đã xem được phiếu lương.')).toBeInTheDocument();
      expect(change).toHaveBeenLastCalledWith('p-appr', 'finalize', undefined);
      fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
      expect(screen.queryByText('Đã chốt: nhân viên đã xem được phiếu lương.')).not.toBeInTheDocument();

      change.mockRejectedValueOnce(new ApiError('Còn phiếu chưa tính.', 400));
      fireEvent.click(within(await periodRow('10/2026')).getByRole('button', { name: 'Duyệt' }));
      expect(await screen.findByText('Còn phiếu chưa tính.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
      expect(screen.queryByText('Còn phiếu chưa tính.')).not.toBeInTheDocument();
    });

    it('records the pay date of a finalized period', async () => {
      const change = vi.spyOn(PayrollService, 'changePeriod').mockResolvedValue(PAID);
      render(<AdminPayrollPage />);

      fireEvent.click(within(await periodRow('8/2026')).getByRole('button', { name: 'Đã trả' }));
      let dialog = screen.getByRole('dialog', { name: 'Ngày trả lương' });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      fireEvent.click(within(await periodRow('8/2026')).getByRole('button', { name: 'Đã trả' }));
      dialog = screen.getByRole('dialog', { name: 'Ngày trả lương' });
      const date = within(dialog).getByLabelText('Ngày trả');
      fireEvent.change(date, { target: { value: '' } });
      expect(within(dialog).getByRole('button', { name: 'Lưu' })).toBeDisabled();
      fireEvent.change(date, { target: { value: '2026-09-05' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

      expect(await screen.findByText('Đã ghi nhận ngày trả lương.')).toBeInTheDocument();
      expect(change).toHaveBeenCalledWith('p-fin', 'mark-paid', '2026-09-05');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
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
    });

    it('opens a lot period read-only, views a payslip and closes the period again', async () => {
      const get = vi.spyOn(PayrollService, 'getPayslip').mockResolvedValueOnce(payslip());
      render(<AdminPayrollPage />);

      fireEvent.click(within(await periodRow('10/2026')).getByRole('button', { name: 'Xem' }));
      const slips = await screen.findByRole('table', { name: 'Phiếu lương của bảng' });
      expect(screen.getByText(/Bãi A · tháng 10\/2026 · tổng thực nhận/)).toBeInTheDocument();
      expect(screen.getByText(formatMoney(1_234_000))).toBeInTheDocument();
      // bảng của bãi do chủ bãi điều chỉnh, Admin chỉ xem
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

    it('adjusts a draft manager payslip', async () => {
      const adjust = vi.spyOn(PayrollService, 'adjustPayslip').mockResolvedValue(period());
      render(<AdminPayrollPage />);

      fireEvent.click(within(await periodRow('6/2026')).getByRole('button', { name: 'Xem' }));
      const slips = await screen.findByRole('table', { name: 'Phiếu lương của bảng' });
      fireEvent.click(within(slips).getByRole('button', { name: 'Điều chỉnh' }));
      fireEvent.change(screen.getByLabelText(/Thưởng/), { target: { value: '1000000' } });
      fireEvent.click(screen.getByRole('button', { name: 'Lưu và tính lại' }));

      expect(await screen.findByText('Đã lưu điều chỉnh.')).toBeInTheDocument();
      expect(adjust).toHaveBeenCalledWith('p-mgr', 'ps-m', { bonus: 1000000, advance: 0, deduction: 0, note: '' });
    });

    it('creates a manager period and opens it', async () => {
      vi.spyOn(PayrollService, 'createManagerPeriod').mockResolvedValue(period({ period: MANAGER_DRAFT }));
      render(<AdminPayrollPage />);
      await screen.findByRole('table', { name: 'Bảng lương' });

      fireEvent.click(screen.getByRole('button', { name: 'Tính lương quản lý' }));
      const dialog = screen.getByRole('dialog', { name: 'Tính lương quản lý' });
      fireEvent.change(within(dialog).getByLabelText('Tháng'), { target: { value: '2026-06' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Tính lương' }));

      expect(await screen.findByText('Đã tính lương quản lý tháng 6/2026.')).toBeInTheDocument();
      expect(PayrollService.createManagerPeriod).toHaveBeenCalledWith(2026, 6);
      expect(await screen.findByRole('table', { name: 'Phiếu lương của bảng' })).toBeInTheDocument();
      expect(PayrollService.getPeriod).toHaveBeenCalledWith('p-mgr');
    });
  });

  describe('managers', () => {
    it('lists managers with or without a profile and edits one with active manager grades only', async () => {
      const save = vi.spyOn(PayrollService, 'saveProfile').mockResolvedValue(profile());
      render(<AdminPayrollPage />);
      openTab('Lương quản lý');

      const table = await screen.findByRole('table', { name: 'Hồ sơ lương quản lý' });
      expect(await within(table).findByText(formatMoney(18_000_000))).toBeInTheDocument();
      expect(within(table).getByText('ql2@example.test')).toBeInTheDocument();
      expect(within(table).getAllByText('—')).toHaveLength(3);
      await waitFor(() => expect(within(table).getByRole('button', { name: 'Lập hồ sơ' })).toBeEnabled());

      fireEvent.click(within(table).getByRole('button', { name: 'Sửa' }));
      let dialog = screen.getByRole('dialog', { name: 'Hồ sơ lương – Phạm Quản Lý' });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));

      fireEvent.click(within(table).getByRole('button', { name: 'Lập hồ sơ' }));
      dialog = screen.getByRole('dialog', { name: 'Hồ sơ lương – Võ Quản Lý' });
      const grades = within(within(dialog).getByLabelText('Bậc lương *')).getAllByRole('option');
      expect(grades.map((o) => o.textContent)).toEqual([`Quản lý bậc 2 – ${formatMoney(18_000_000)}`]);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

      expect(await screen.findByText('Đã lưu hồ sơ lương quản lý.')).toBeInTheDocument();
      expect(save).toHaveBeenCalledWith('m-2', expect.objectContaining({ payGradeId: 'g-m' }));
    });

    it('shows the first load error and the empty state', async () => {
      vi.spyOn(UserManagementService, 'getUsers').mockRejectedValue(new ApiError('Lỗi quản lý', 400));
      vi.spyOn(PayrollService, 'getManagerProfiles').mockRejectedValue(new ApiError('Lỗi hồ sơ', 400));
      const { unmount } = render(<AdminPayrollPage />);
      openTab('Lương quản lý');

      expect(await screen.findByText('Lỗi quản lý')).toBeInTheDocument();
      expect(screen.getByText('Chưa có tài khoản quản lý.')).toBeInTheDocument();
      unmount();

      vi.spyOn(UserManagementService, 'getUsers').mockResolvedValue({
        items: [{ id: 'm-1', fullName: 'Phạm Quản Lý', email: 'ql1@example.test' }],
        page: 1,
        pageSize: 100,
        totalCount: 1,
        totalPages: 1,
      } as never);
      render(<AdminPayrollPage />);
      openTab('Lương quản lý');
      expect(await screen.findByText('Lỗi hồ sơ')).toBeInTheDocument();
      // hồ sơ không tải được thì quản lý hiện như chưa có hồ sơ
      expect(await screen.findByRole('button', { name: 'Lập hồ sơ' })).toBeInTheDocument();
    });
  });

  describe('grades', () => {
    it('lists grades, adds a new one and edits an existing one', async () => {
      const save = vi.spyOn(PayrollService, 'saveGrade').mockResolvedValue(grade());
      render(<AdminPayrollPage />);
      openTab('Bậc lương');

      const table = await screen.findByRole('table', { name: 'Bậc lương' });
      expect(await within(table).findByText('MGR-0')).toBeInTheDocument();
      expect(within(table).getAllByText('Quản lý')).toHaveLength(2);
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
