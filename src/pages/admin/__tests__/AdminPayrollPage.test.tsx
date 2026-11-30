import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Toaster, toast } from 'sonner';
import AdminPayrollPage from '../AdminPayrollPage';
import { addedHolidayMessage } from '@/components/payroll/dayOffMessages';
import { PayrollService, formatMoney } from '@/services/api/payroll.service';
import { ApiError } from '@/services/api/apiClient';
import { ruleSet } from '@/components/payroll/__tests__/payrollFixtures';

// Máy CI chạy song song nhiều file nên các lượt tải liên tiếp có thể chậm hơn mặc định 1 giây.
configure({ asyncUtilTimeout: 5000 });

vi.mock('@/components/admin/AdminHeader', () => ({ default: () => <header>Admin header</header> }));

const mockApi = () => {
  vi.spyOn(PayrollService, 'getHolidays').mockResolvedValue([{ id: 'h-1', date: '2026-09-02', name: 'Quốc khánh' }]);
  vi.spyOn(PayrollService, 'getRuleSets').mockResolvedValue([
    ruleSet({ effectiveFrom: '2026-07-01', referenceWage: 2_530_000, note: 'NĐ 161/2026' }, 'r-2'),
    ruleSet({ note: '' }),
  ]);
};

const renderPage = () =>
  render(
    <>
      <Toaster />
      <AdminPayrollPage />
    </>
  );

const openTab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));

describe('AdminPayrollPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    toast.dismiss();
    mockApi();
  });

  it('sets the page title, keeps only the system tabs and restores the title on leave', async () => {
    document.title = 'Trước';
    const { unmount } = renderPage();

    expect(document.title).toBe('Lương – SPACEIN');
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Tham số luật', 'Ngày lễ quốc gia']);
    expect(screen.getByRole('tab', { name: 'Tham số luật' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText(/do quản lý từng bãi tự làm/)).not.toBeInTheDocument();
    expect(await screen.findByRole('table', { name: 'Tham số luật' })).toBeInTheDocument();

    unmount();
    expect(document.title).toBe('Trước');
  });

  describe('rules', () => {
    it('lists rule sets by date and basis only, newest first', async () => {
      renderPage();

      const table = await screen.findByRole('table', { name: 'Tham số luật' });
      expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Hiệu lực từ', 'Căn cứ', 'Thao tác']);
      const rows = within(table).getAllByRole('row').slice(1);
      expect(within(rows[0]).getByText('01/07/2026')).toBeInTheDocument();
      expect(within(rows[0]).getByText('Mới nhất')).toBeInTheDocument();
      expect(within(rows[0]).getByText('NĐ 161/2026')).toBeInTheDocument();
      expect(within(rows[1]).getByText('—')).toBeInTheDocument();
      expect(within(rows[1]).queryByText('Mới nhất')).not.toBeInTheDocument();
    });

    it('shows every figure of a rule set in the details, by group', async () => {
      renderPage();

      fireEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết bộ tham số hiệu lực từ 01/07/2026' }));
      const dialog = screen.getByRole('dialog', { name: 'Tham số luật hiệu lực từ 01/07/2026' });

      expect(within(dialog).getByText('Căn cứ: NĐ 161/2026')).toBeInTheDocument();
      const regions = within(dialog).getByRole('region', { name: 'Lương tối thiểu vùng' });
      expect(within(regions).getAllByRole('term').map((t) => t.textContent)).toEqual(['Vùng I', 'Vùng II', 'Vùng III', 'Vùng IV']);
      expect(within(regions).getByText(new RegExp(formatMoney(5_310_000)))).toBeInTheDocument();
      const insurance = within(dialog).getByRole('region', { name: 'Bảo hiểm' });
      expect(within(insurance).getByText(formatMoney(2_530_000))).toBeInTheDocument();
      expect(within(insurance).getByText('8% + 1,5% + 1% = 10,5%')).toBeInTheDocument();
      const tax = within(dialog).getByRole('region', { name: 'Thuế thu nhập cá nhân' });
      expect(within(tax).getAllByText(/^Bậc \d/)).toHaveLength(5);
      expect(within(tax).getByText(/^Bậc 1: Đến/)).toBeInTheDocument();
      expect(within(tax).getByText(/^Bậc 5: Trên/)).toBeInTheDocument();
      const overtime = within(dialog).getByRole('region', { name: 'Làm thêm giờ và làm đêm' });
      expect(within(overtime).getByText('150%')).toBeInTheDocument();
      expect(within(overtime).getByText('85%')).toBeInTheDocument();

      // The footer button (the header also has a close icon with the same name)
      fireEvent.click(within(dialog).getAllByRole('button', { name: 'Đóng' }).at(-1)!);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('shows a rule set without a basis without the basis line', async () => {
      renderPage();

      const buttons = await screen.findAllByRole('button', { name: /Xem chi tiết bộ tham số/ });
      fireEvent.click(buttons[1]);

      expect(within(screen.getByRole('dialog')).queryByText(/^Căn cứ:/)).not.toBeInTheDocument();
    });

    it('adds a new rule set based on the latest and shows a success toast', async () => {
      const add = vi.spyOn(PayrollService, 'addRuleSet').mockResolvedValueOnce(ruleSet());
      const toastSuccess = vi.spyOn(toast, 'success');
      renderPage();
      await screen.findByRole('table', { name: 'Tham số luật' });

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
      expect(toastSuccess).toHaveBeenCalledWith('Đã thêm bộ tham số luật.');
      expect(add).toHaveBeenCalledWith(expect.objectContaining({ effectiveFrom: '2027-01-01', note: 'NĐ mới', minimumWageRegion1: 5600000, referenceWage: 2530000 }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('keeps the draft open with an error toast and inline notice on a server error, and can be cancelled', async () => {
      vi.spyOn(PayrollService, 'addRuleSet').mockRejectedValue(new ApiError('Đã có bộ tham số cùng ngày hiệu lực.', 400));
      const toastError = vi.spyOn(toast, 'error');
      renderPage();
      await screen.findByText('01/07/2026');

      fireEvent.click(screen.getByRole('button', { name: 'Thêm bộ tham số mới' }));
      const dialog = screen.getByRole('dialog', { name: 'Bộ tham số luật mới' });
      fireEvent.change(within(dialog).getByLabelText('Hiệu lực từ *'), { target: { value: '2026-07-01' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

      expect(await within(dialog).findByText('Đã có bộ tham số cùng ngày hiệu lực.')).toBeInTheDocument();
      expect(toastError).toHaveBeenCalledWith('Đã có bộ tham số cùng ngày hiệu lực.');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Thêm bộ tham số mới' }));
      fireEvent.click(within(screen.getByRole('dialog', { name: 'Bộ tham số luật mới' })).getByRole('button', { name: 'Đóng' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('cannot add a rule set before any is loaded', async () => {
      vi.spyOn(PayrollService, 'getRuleSets').mockRejectedValue(new ApiError('Lỗi tham số', 400));
      renderPage();

      expect(await screen.findByText('Lỗi tham số')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Thêm bộ tham số mới' })).toBeDisabled();
    });
  });

  describe('holidays', () => {
    it('lists the public holidays of a year, adds one, deletes one and reports errors as toasts', async () => {
      const add = vi.spyOn(PayrollService, 'addHoliday').mockResolvedValue({ id: 'h-2', date: '2026-12-31', name: 'Nghỉ bù' });
      const remove = vi.spyOn(PayrollService, 'deleteHoliday').mockResolvedValueOnce(undefined);
      const toastSuccess = vi.spyOn(toast, 'success');
      const toastError = vi.spyOn(toast, 'error');
      renderPage();
      openTab('Ngày lễ quốc gia');

      expect(await screen.findByText('02/09/2026')).toBeInTheDocument();
      expect(PayrollService.getHolidays).toHaveBeenCalledWith(new Date().getFullYear());
      expect(screen.queryByText(/Quản lý bãi không xoá được ngày lễ quốc gia/)).not.toBeInTheDocument();
      expect(screen.getByText(`Ngày lễ năm ${new Date().getFullYear()}`)).toBeInTheDocument();

      const addButton = screen.getByRole('button', { name: 'Thêm' });
      expect(addButton).toBeDisabled();
      fireEvent.change(screen.getByLabelText('Ngày'), { target: { value: '2026-12-31' } });
      fireEvent.change(screen.getByLabelText('Tên ngày lễ / nghỉ bù'), { target: { value: '   ' } });
      expect(addButton).toBeDisabled();
      fireEvent.change(screen.getByLabelText('Tên ngày lễ / nghỉ bù'), { target: { value: ' Nghỉ bù ' } });
      fireEvent.click(addButton);

      expect(await screen.findByText('Đã thêm ngày lễ 31/12/2026 – Nghỉ bù.')).toBeInTheDocument();
      expect(toastSuccess).toHaveBeenCalledWith('Đã thêm ngày lễ 31/12/2026 – Nghỉ bù.');
      expect(add).toHaveBeenCalledWith('2026-12-31', 'Nghỉ bù', false);
      expect(screen.getByLabelText('Ngày')).toHaveValue('');
      expect(screen.getByLabelText('Tên ngày lễ / nghỉ bù')).toHaveValue('');

      fireEvent.click(screen.getByRole('button', { name: 'Xoá' }));
      expect(await screen.findByText('Đã xoá ngày lễ.')).toBeInTheDocument();
      expect(toastSuccess).toHaveBeenCalledWith('Đã xoá ngày lễ.');
      expect(remove).toHaveBeenCalledWith('h-1');

      remove.mockRejectedValueOnce(new ApiError('Ngày lễ đã dùng trong bảng lương đã chốt.', 400));
      fireEvent.click(screen.getByRole('button', { name: 'Xoá' }));
      expect(await screen.findByText('Ngày lễ đã dùng trong bảng lương đã chốt.')).toBeInTheDocument();
      expect(toastError).toHaveBeenCalledWith('Ngày lễ đã dùng trong bảng lương đã chốt.');
    });

    it('adds a yearly public holiday, tags it with its first year and announces yearly deletion via toast', async () => {
      const add = vi.spyOn(PayrollService, 'addHoliday').mockResolvedValue({ id: 'h-3', date: '2026-04-30', name: 'Giải phóng miền Nam', repeatsYearly: true, firstYear: 2026 });
      vi.spyOn(PayrollService, 'getHolidays').mockResolvedValue([{ id: 'h-4', date: '2026-05-01', name: 'Quốc tế Lao động', repeatsYearly: true, firstYear: 2025 }]);
      vi.spyOn(PayrollService, 'deleteHoliday').mockResolvedValueOnce(undefined);
      const toastSuccess = vi.spyOn(toast, 'success');
      renderPage();
      openTab('Ngày lễ quốc gia');
      expect(await screen.findByText('Hằng năm từ 2025')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Ngày'), { target: { value: '2026-04-30' } });
      fireEvent.change(screen.getByLabelText('Tên ngày lễ / nghỉ bù'), { target: { value: 'Giải phóng miền Nam' } });
      fireEvent.click(screen.getByLabelText('Lặp lại hằng năm'));
      fireEvent.click(screen.getByRole('button', { name: 'Thêm' }));

      await waitFor(() => expect(add).toHaveBeenCalledWith('2026-04-30', 'Giải phóng miền Nam', true));
      expect(await screen.findByText('Đã thêm ngày lễ 30/04/2026 – Giải phóng miền Nam.')).toBeInTheDocument();
      expect(toastSuccess).toHaveBeenCalledWith('Đã thêm ngày lễ 30/04/2026 – Giải phóng miền Nam.');

      fireEvent.click(screen.getByRole('button', { name: 'Xoá' }));
      expect(await screen.findByText('Đã xoá ngày lễ ở mọi năm.')).toBeInTheDocument();
      expect(toastSuccess).toHaveBeenCalledWith('Đã xoá ngày lễ ở mọi năm.');
    });

    it('shows the API message as an error toast when the holiday cannot be added', async () => {
      vi.spyOn(PayrollService, 'addHoliday').mockRejectedValue(new ApiError('Ngày lễ 02/09/2026 đã có trong năm.', 400));
      const toastError = vi.spyOn(toast, 'error');
      const toastSuccess = vi.spyOn(toast, 'success');
      renderPage();
      openTab('Ngày lễ quốc gia');
      await screen.findByText('02/09/2026');

      fireEvent.change(screen.getByLabelText('Ngày'), { target: { value: '2026-09-02' } });
      fireEvent.change(screen.getByLabelText('Tên ngày lễ / nghỉ bù'), { target: { value: 'Quốc khánh' } });
      fireEvent.click(screen.getByRole('button', { name: 'Thêm' }));

      expect(await screen.findByText('Ngày lễ 02/09/2026 đã có trong năm.')).toBeInTheDocument();
      expect(toastError).toHaveBeenCalledWith('Ngày lễ 02/09/2026 đã có trong năm.');
      expect(toastSuccess).not.toHaveBeenCalled();
    });

    it('names the date and holiday in the success message and drops the dash without a name', () => {
      expect(addedHolidayMessage('2026-09-02', ' Quốc khánh ')).toBe('Đã thêm ngày lễ 02/09/2026 – Quốc khánh.');
      expect(addedHolidayMessage('2026-09-02', '   ')).toBe('Đã thêm ngày lễ 02/09/2026.');
    });

    it('switches year with the stepper and shows an empty year', async () => {
      const year = new Date().getFullYear();
      renderPage();
      openTab('Ngày lễ quốc gia');
      await screen.findByText('02/09/2026');
      expect(screen.queryByLabelText('Năm')).not.toBeInTheDocument();

      vi.spyOn(PayrollService, 'getHolidays').mockResolvedValueOnce([]);
      fireEvent.click(screen.getByRole('button', { name: 'Năm sau' }));

      expect(await screen.findByText('Năm này chưa có ngày lễ.')).toBeInTheDocument();
      await waitFor(() => expect(PayrollService.getHolidays).toHaveBeenLastCalledWith(year + 1));
    });
  });
});
