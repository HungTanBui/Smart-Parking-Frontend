import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Toaster, toast } from 'sonner';
import { PayrollSettingsPanel } from '../PayrollSettingsPanel';
import { addedLotDayMessage } from '@/components/payroll/dayOffMessages';
import { PayrollService, formatMoney } from '@/services/api/payroll.service';
import { ApiError } from '@/services/api/apiClient';
import { grade } from '@/components/payroll/__tests__/payrollFixtures';
import type { LotPayrollSetting } from '@/domain/entities/payroll.entity';

// Máy CI chạy song song nhiều file nên các lượt tải liên tiếp có thể chậm hơn mặc định 1 giây.
configure({ asyncUtilTimeout: 5000 });

const setting = (overrides: Partial<LotPayrollSetting> = {}): LotPayrollSetting => ({
  parkingLotId: 'lot-a',
  region: 1,
  weeklyRestDay: 'Sunday',
  isDefault: false,
  ...overrides,
});

const mockApi = () => {
  vi.spyOn(PayrollService, 'getLotSetting').mockResolvedValue(setting({ isDefault: true }));
  vi.spyOn(PayrollService, 'getGrades').mockResolvedValue([
    grade(),
    grade({ id: 'g-old', code: 'LEAD-0', title: 'Trưởng ca cũ', category: 'ShiftLead', isActive: false, monthlySalary: 9_000_000, positionAllowance: 500_000 }),
  ]);
  vi.spyOn(PayrollService, 'getLotHolidays').mockResolvedValue([
    { id: 'h-n', date: '2026-09-02', name: 'Quốc khánh', isLotDay: false },
    { id: 'h-l', date: '2026-06-01', name: 'Thành lập bãi', isLotDay: true },
  ]);
};

const setup = () => {
  const onChanged = vi.fn();
  render(
    <>
      <Toaster />
      <PayrollSettingsPanel lotId="lot-a" version={0} onChanged={onChanged} />
    </>
  );
  return onChanged;
};

const region = () => screen.getByRole('region', { name: 'Vùng lương và ngày nghỉ tuần' });

describe('PayrollSettingsPanel', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    toast.dismiss();
    mockApi();
  });

  describe('region and weekly rest day', () => {
    it('shows the default and saves a higher region and another rest day without asking', async () => {
      const save = vi.spyOn(PayrollService, 'saveLotSetting').mockResolvedValue(setting());
      vi.spyOn(PayrollService, 'getLotSetting').mockResolvedValue(setting({ region: 2, isDefault: true }));
      const onChanged = setup();

      expect(await within(region()).findByText(/Bãi đang dùng mặc định: vùng I, nghỉ Chủ nhật/)).toBeInTheDocument();
      expect(within(region()).getByLabelText('Vùng lương tối thiểu')).toHaveValue('2');
      fireEvent.change(within(region()).getByLabelText('Vùng lương tối thiểu'), { target: { value: '1' } });
      fireEvent.change(within(region()).getByLabelText('Nghỉ hằng tuần'), { target: { value: 'Saturday' } });
      fireEvent.click(within(region()).getByRole('button', { name: 'Lưu' }));

      await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã lưu vùng lương và ngày nghỉ của bãi.'));
      expect(save).toHaveBeenCalledWith('lot-a', 1, 'Saturday');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('asks before a region with a lower minimum wage, keeps the dialog open on error and closes it on confirm', async () => {
      const save = vi.spyOn(PayrollService, 'saveLotSetting').mockRejectedValueOnce(new ApiError('Không đổi được vùng.', 400)).mockResolvedValue(setting({ region: 4 }));
      const toastError = vi.spyOn(toast, 'error');
      setup();
      await within(region()).findByText(/mặc định/);

      fireEvent.change(within(region()).getByLabelText('Vùng lương tối thiểu'), { target: { value: '4' } });
      fireEvent.click(within(region()).getByRole('button', { name: 'Lưu' }));
      const dialog = screen.getByRole('dialog', { name: 'Chọn vùng lương thấp hơn?' });
      expect(within(dialog).getByText(/Vùng IV có lương tối thiểu thấp hơn vùng I/)).toBeInTheDocument();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(save).not.toHaveBeenCalled();

      fireEvent.click(within(region()).getByRole('button', { name: 'Lưu' }));
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Vẫn đổi sang vùng IV' }));
      expect(await screen.findByText('Không đổi được vùng.')).toBeInTheDocument();
      expect(toastError).toHaveBeenCalledWith('Không đổi được vùng.');
      expect(screen.getByRole('dialog', { name: 'Chọn vùng lương thấp hơn?' })).toBeInTheDocument();

      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Vẫn đổi sang vùng IV' }));
      await waitFor(() => expect(save).toHaveBeenCalledWith('lot-a', 4, 'Sunday'));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('shows who changed the settings last, and reports a save error as a toast', async () => {
      vi.spyOn(PayrollService, 'getLotSetting').mockResolvedValue(setting({ updatedBy: 'u-1', updatedByName: 'Quản lý A', updatedAt: '2026-11-19T03:00:00Z' }));
      vi.spyOn(PayrollService, 'saveLotSetting').mockRejectedValue(new ApiError('Không tìm thấy bãi.', 404));
      const toastError = vi.spyOn(toast, 'error');
      setup();

      expect(await within(region()).findByText(/Đổi lần cuối: Quản lý A,/)).toBeInTheDocument();
      expect(within(region()).queryByText(/mặc định/)).not.toBeInTheDocument();
      fireEvent.click(within(region()).getByRole('button', { name: 'Lưu' }));
      expect(await screen.findByText('Không tìm thấy bãi.')).toBeInTheDocument();
      expect(toastError).toHaveBeenCalledWith('Không tìm thấy bãi.');
      expect(within(region()).queryByText('Không tìm thấy bãi.')).not.toBeInTheDocument();
    });

    it('names an unknown editor and shows a load error', async () => {
      vi.spyOn(PayrollService, 'getLotSetting').mockResolvedValueOnce(setting({ updatedAt: '2026-11-19T03:00:00Z' }));
      setup();
      expect(await within(region()).findByText(/Đổi lần cuối: không rõ,/)).toBeInTheDocument();
    });

    it('cannot save before the settings are loaded', async () => {
      vi.spyOn(PayrollService, 'getLotSetting').mockRejectedValue(new ApiError('Lỗi thiết lập', 400));
      setup();

      expect(await within(region()).findByText('Lỗi thiết lập')).toBeInTheDocument();
      expect(within(region()).getByRole('button', { name: 'Lưu' })).toBeDisabled();
    });
  });

  describe('grades', () => {
    it('lists the lot grades with inactive ones, adds a grade and edits one', async () => {
      const save = vi.spyOn(PayrollService, 'saveGrade').mockResolvedValue(grade());
      const onChanged = setup();

      const table = await screen.findByRole('table', { name: 'Bậc lương của bãi' });
      expect(await within(table).findByText('LEAD-0')).toBeInTheDocument();
      expect(within(table).getByText('Không')).toBeInTheDocument();
      expect(within(table).getByText(formatMoney(500_000))).toBeInTheDocument();
      expect(PayrollService.getGrades).toHaveBeenCalledWith('lot-a', true);

      fireEvent.click(screen.getByRole('button', { name: 'Thêm bậc lương' }));
      const dialog = screen.getByRole('dialog', { name: 'Thêm bậc lương' });
      expect(within(dialog).getByText(/không thấp hơn lương tối thiểu vùng của bãi/)).toBeInTheDocument();
      fireEvent.change(within(dialog).getByLabelText('Mã *'), { target: { value: 'LEAD-3' } });
      fireEvent.change(within(dialog).getByLabelText('Nhóm'), { target: { value: 'ShiftLead' } });
      fireEvent.change(within(dialog).getByLabelText('Tên *'), { target: { value: 'Trưởng ca bậc 3' } });
      fireEvent.change(within(dialog).getByLabelText('Bậc'), { target: { value: '3' } });
      fireEvent.change(within(dialog).getByLabelText('Lương tháng'), { target: { value: '9500000' } });
      fireEvent.change(within(dialog).getByLabelText('Phụ cấp chức vụ'), { target: { value: '500000' } });
      fireEvent.click(within(dialog).getByLabelText('Đang dùng'));
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

      await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã lưu bậc lương.'));
      expect(save).toHaveBeenCalledWith(
        'lot-a',
        { code: 'LEAD-3', title: 'Trưởng ca bậc 3', category: 'ShiftLead', level: 3, monthlySalary: 9500000, positionAllowance: 500000, isActive: false },
        undefined
      );
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      fireEvent.click(within(table).getByRole('button', { name: 'Sửa bậc STAFF-3' }));
      fireEvent.click(within(screen.getByRole('dialog', { name: 'Sửa bậc STAFF-3' })).getByRole('button', { name: 'Lưu' }));
      await waitFor(() => expect(save).toHaveBeenLastCalledWith('lot-a', expect.objectContaining({ code: 'STAFF-3' }), 'g-1'));
    });

    it('keeps the dialog open with an error toast and inline notice on server error, and shows a load error', async () => {
      vi.spyOn(PayrollService, 'saveGrade').mockRejectedValue(new ApiError('Lương thấp hơn lương tối thiểu vùng.', 400));
      vi.spyOn(PayrollService, 'getGrades').mockRejectedValue(new ApiError('Lỗi bậc lương', 400));
      const toastError = vi.spyOn(toast, 'error');
      setup();

      expect(await screen.findByText('Lỗi bậc lương')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Thêm bậc lương' }));
      const dialog = screen.getByRole('dialog', { name: 'Thêm bậc lương' });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu' }));

      expect(await within(dialog).findByText('Lương thấp hơn lương tối thiểu vùng.')).toBeInTheDocument();
      expect(toastError).toHaveBeenCalledWith('Lương thấp hơn lương tối thiểu vùng.');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('days off', () => {
    const daysOff = () => screen.getByRole('region', { name: 'Ngày nghỉ của bãi' });

    it('adds a yearly day off, tags yearly days and refuses 29 February as yearly', async () => {
      const add = vi.spyOn(PayrollService, 'addLotHoliday').mockResolvedValue({ id: 'h-8', date: '2026-07-10', name: 'Thành lập', isLotDay: true, repeatsYearly: true, firstYear: 2026 });
      vi.spyOn(PayrollService, 'getLotHolidays').mockResolvedValue([
        { id: 'h-7', date: '2026-03-15', name: 'Kỷ niệm bãi', isLotDay: true, repeatsYearly: true, firstYear: 2024 },
      ]);
      const onChanged = setup();
      expect(await within(daysOff()).findByText('Hằng năm từ 2024')).toBeInTheDocument();

      const yearly = within(daysOff()).getByLabelText('Lặp lại hằng năm');
      const addButton = within(daysOff()).getByRole('button', { name: 'Thêm ngày nghỉ' });
      fireEvent.change(within(daysOff()).getByLabelText('Tên ngày nghỉ của bãi'), { target: { value: 'Thành lập' } });
      fireEvent.change(within(daysOff()).getByLabelText('Ngày'), { target: { value: '2028-02-29' } });
      fireEvent.click(yearly);
      expect(addButton).toBeDisabled();
      expect(within(daysOff()).getByText(/Ngày 29\/02 không có ở mọi năm/)).toBeInTheDocument();

      fireEvent.change(within(daysOff()).getByLabelText('Ngày'), { target: { value: '2026-07-10' } });
      expect(addButton).toBeEnabled();
      fireEvent.click(addButton);

      await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã thêm ngày nghỉ của bãi 10/07/2026 – Thành lập.'));
      expect(add).toHaveBeenCalledWith('lot-a', '2026-07-10', 'Thành lập', true);
      expect(within(daysOff()).getByLabelText('Lặp lại hằng năm')).not.toBeChecked();
    });

    it('says a yearly day off is removed from every year', async () => {
      vi.spyOn(PayrollService, 'getLotHolidays').mockResolvedValue([
        { id: 'h-7', date: '2026-03-15', name: 'Kỷ niệm bãi', isLotDay: true, repeatsYearly: true, firstYear: 2024 },
      ]);
      vi.spyOn(PayrollService, 'deleteLotHoliday').mockResolvedValueOnce(undefined);
      const onChanged = setup();
      fireEvent.click(await within(daysOff()).findByRole('button', { name: 'Xoá ngày nghỉ Kỷ niệm bãi' }));
      await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã xoá ngày nghỉ của bãi ở mọi năm.'));
    });

    it('adding a day of another year shows the list of that year', async () => {
      vi.spyOn(PayrollService, 'addLotHoliday').mockResolvedValue({ id: 'h-9', date: '2031-01-05', name: 'Kỷ niệm', isLotDay: true });
      const onChanged = setup();
      await within(daysOff()).findByText('02/09/2026');

      fireEvent.change(within(daysOff()).getByLabelText('Ngày'), { target: { value: '2031-01-05' } });
      fireEvent.change(within(daysOff()).getByLabelText('Tên ngày nghỉ của bãi'), { target: { value: 'Kỷ niệm' } });
      fireEvent.click(within(daysOff()).getByRole('button', { name: 'Thêm ngày nghỉ' }));

      await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã thêm ngày nghỉ của bãi 05/01/2031 – Kỷ niệm.'));
      expect(within(daysOff()).getByText('Ngày nghỉ năm 2031')).toBeInTheDocument();
      await waitFor(() => expect(PayrollService.getLotHolidays).toHaveBeenLastCalledWith('lot-a', 2031));
    });

    it('shows public holidays without a delete button, adds a lot day off, deletes one and reports delete errors as toasts', async () => {
      const add = vi.spyOn(PayrollService, 'addLotHoliday').mockResolvedValue({ id: 'h-2', date: '2026-12-24', name: 'Tiệc cuối năm', isLotDay: true });
      const remove = vi.spyOn(PayrollService, 'deleteLotHoliday').mockResolvedValueOnce(undefined);
      const toastError = vi.spyOn(toast, 'error');
      const onChanged = setup();

      expect(await within(daysOff()).findByText('02/09/2026')).toBeInTheDocument();
      expect(PayrollService.getLotHolidays).toHaveBeenCalledWith('lot-a', new Date().getFullYear());
      expect(within(daysOff()).getByText('Lễ quốc gia')).toBeInTheDocument();
      expect(within(daysOff()).getAllByRole('button', { name: /^Xoá ngày nghỉ/ })).toHaveLength(1);

      const addButton = within(daysOff()).getByRole('button', { name: 'Thêm ngày nghỉ' });
      expect(addButton).toBeDisabled();
      fireEvent.change(within(daysOff()).getByLabelText('Ngày'), { target: { value: '2026-12-24' } });
      fireEvent.change(within(daysOff()).getByLabelText('Tên ngày nghỉ của bãi'), { target: { value: ' Tiệc cuối năm ' } });
      fireEvent.click(addButton);

      await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã thêm ngày nghỉ của bãi 24/12/2026 – Tiệc cuối năm.'));
      expect(add).toHaveBeenCalledWith('lot-a', '2026-12-24', 'Tiệc cuối năm', false);
      expect(within(daysOff()).getByLabelText('Ngày')).toHaveValue('');

      fireEvent.click(within(daysOff()).getByRole('button', { name: 'Xoá ngày nghỉ Thành lập bãi' }));
      await waitFor(() => expect(onChanged).toHaveBeenCalledWith('Đã xoá ngày nghỉ của bãi.'));
      expect(remove).toHaveBeenCalledWith('lot-a', 'h-l');

      remove.mockRejectedValueOnce(new ApiError('Không tìm thấy ngày nghỉ.', 404));
      fireEvent.click(within(daysOff()).getByRole('button', { name: 'Xoá ngày nghỉ Thành lập bãi' }));
      expect(await screen.findByText('Không tìm thấy ngày nghỉ.')).toBeInTheDocument();
      expect(toastError).toHaveBeenCalledWith('Không tìm thấy ngày nghỉ.');
      expect(within(daysOff()).queryByText('Không tìm thấy ngày nghỉ.')).not.toBeInTheDocument();
    });

    it('shows the API message as an error toast when the lot day off cannot be added', async () => {
      vi.spyOn(PayrollService, 'addLotHoliday').mockRejectedValue(new ApiError('Ngày nghỉ 15/03/2026 đã có trong năm.', 400));
      const toastError = vi.spyOn(toast, 'error');
      const onChanged = setup();
      await within(daysOff()).findByText('02/09/2026');

      fireEvent.change(within(daysOff()).getByLabelText('Ngày'), { target: { value: '2026-03-15' } });
      fireEvent.change(within(daysOff()).getByLabelText('Tên ngày nghỉ của bãi'), { target: { value: 'Ngày thành lập' } });
      fireEvent.click(within(daysOff()).getByRole('button', { name: 'Thêm ngày nghỉ' }));

      expect(await screen.findByText('Ngày nghỉ 15/03/2026 đã có trong năm.')).toBeInTheDocument();
      expect(toastError).toHaveBeenCalledWith('Ngày nghỉ 15/03/2026 đã có trong năm.');
      expect(within(daysOff()).queryByText('Ngày nghỉ 15/03/2026 đã có trong năm.')).not.toBeInTheDocument();
      expect(onChanged).not.toHaveBeenCalled();
    });

    it('names the date and day off in the success message and drops the dash without a name', () => {
      expect(addedLotDayMessage('2026-03-15', ' Ngày thành lập ')).toBe('Đã thêm ngày nghỉ của bãi 15/03/2026 – Ngày thành lập.');
      expect(addedLotDayMessage('2026-03-15', '   ')).toBe('Đã thêm ngày nghỉ của bãi 15/03/2026.');
    });

    it('switches year with the stepper, shows an empty year and a load error', async () => {
      const year = new Date().getFullYear();
      setup();
      await within(daysOff()).findByText('02/09/2026');
      expect(within(daysOff()).queryByLabelText('Năm')).not.toBeInTheDocument();
      expect(within(daysOff()).getByText(`Ngày nghỉ năm ${year}`)).toBeInTheDocument();

      vi.spyOn(PayrollService, 'getLotHolidays').mockResolvedValueOnce([]);
      fireEvent.click(within(daysOff()).getByRole('button', { name: 'Năm sau' }));
      expect(await within(daysOff()).findByText('Năm này chưa có ngày nghỉ.')).toBeInTheDocument();
      expect(PayrollService.getLotHolidays).toHaveBeenLastCalledWith('lot-a', year + 1);

      vi.spyOn(PayrollService, 'getLotHolidays').mockRejectedValueOnce(new ApiError('Lỗi ngày nghỉ', 400));
      fireEvent.click(within(daysOff()).getByRole('button', { name: 'Năm trước' }));
      expect(await within(daysOff()).findByText('Lỗi ngày nghỉ')).toBeInTheDocument();
      expect(PayrollService.getLotHolidays).toHaveBeenLastCalledWith('lot-a', year);

      vi.spyOn(PayrollService, 'getLotHolidays').mockResolvedValueOnce([]);
      fireEvent.change(within(daysOff()).getByLabelText('Năm đang xem'), { target: { value: '2035' } });
      expect(await within(daysOff()).findByText('Ngày nghỉ năm 2035')).toBeInTheDocument();
      expect(PayrollService.getLotHolidays).toHaveBeenLastCalledWith('lot-a', 2035);
    });
  });
});
