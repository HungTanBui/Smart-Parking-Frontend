import { describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { toast } from 'sonner';
import { Empty, PayslipDialog, ReviewDialog, SalaryProfileDialog, StatusBadge, TableCard, YearStepper, orderDaysOff, pendingFirst, vnDate, vnTime, vnToday } from '../PayrollUi';
import { ApiError } from '@/services/api/apiClient';
import { formatMoney } from '@/services/api/payroll.service';
import { grade, payslip, profile, row } from './payrollFixtures';

// Máy CI chạy song song nhiều file nên các lượt tải liên tiếp có thể chậm hơn mặc định 1 giây.
configure({ asyncUtilTimeout: 5000 });

describe('PayrollUi', () => {
  it('TableCard renders a labelled, scrollable table and Empty renders its text', () => {
    render(
      <>
        <TableCard label="Bảng thử">
          <tbody>
            <tr>
              <td>ô</td>
            </tr>
          </tbody>
        </TableCard>
        <Empty text="Chưa có gì." />
      </>
    );

    expect(screen.getByRole('region', { name: 'Bảng thử' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Bảng thử' })).toBeInTheDocument();
    expect(screen.getByText('Chưa có gì.')).toBeInTheDocument();
  });

  it('StatusBadge shows request labels by default and period labels on request', () => {
    render(
      <>
        <StatusBadge status="Accepted" />
        <StatusBadge status="Paid" kind="period" />
      </>
    );

    expect(screen.getByText('Đồng nghiệp đã nhận')).toBeInTheDocument();
    expect(screen.getByText('Đã trả')).toBeInTheDocument();
  });

  it('formats Vietnamese dates and times', () => {
    expect(vnDate('2026-11-05')).toBe('05/11/2026');
    expect(vnTime('2026-11-05T01:30:00Z')).toBe('08:30');
  });

  describe('PayslipDialog', () => {
    it('lists every group with quantities, rates and the take-home pay', () => {
      const onClose = vi.fn();
      render(<PayslipDialog payslip={payslip({ adjustmentNote: 'Thưởng Tết' })} onClose={onClose} />);

      const dialog = screen.getByRole('dialog', { name: 'Phiếu lương tháng 10/2026' });
      expect(within(dialog).getByText('Nguyễn An')).toBeInTheDocument();
      expect(within(dialog).getByText(/Nhân viên bậc 3 · Toàn thời gian/)).toBeInTheDocument();
      expect(within(dialog).getByText('26 / 27')).toBeInTheDocument();
      expect(within(dialog).getByText('Thu nhập')).toBeInTheDocument();
      expect(within(dialog).getByText('Khấu trừ')).toBeInTheDocument();
      expect(within(dialog).getByText(/Doanh nghiệp đóng thêm/)).toBeInTheDocument();
      // ngày công × đơn giá, khoản % × mức đóng, khoản cố định chỉ hiện số tiền
      expect(within(dialog).getByText(`26 × ${formatMoney(277_778)}`)).toBeInTheDocument();
      expect(within(dialog).getByText(`${formatMoney(7_500_000)} × 8%`)).toBeInTheDocument();
      expect(within(dialog).getByText(`${formatMoney(7_500_000)} × 17,5%`)).toBeInTheDocument();
      expect(within(dialog).getAllByText(formatMoney(500_000))).toHaveLength(2);
      expect(within(dialog).getByText('Ghi chú: Thưởng Tết')).toBeInTheDocument();
      expect(within(dialog).getByText(formatMoney(7_979_500))).toBeInTheDocument();

      fireEvent.click(within(dialog).getByRole('button', { name: 'Đóng' }));
      expect(onClose).toHaveBeenCalled();
    });

    it('skips empty groups and the note when there is none', () => {
      render(
        <PayslipDialog
          payslip={payslip({ row: row({ contractType: 'PartTime' }), lines: [{ code: 'BASE', label: 'Lương giờ', group: 'Earning', quantity: 1.5, rate: 0.5, amount: 1 }] })}
          onClose={vi.fn()}
        />
      );

      expect(screen.queryByText('Khấu trừ')).not.toBeInTheDocument();
      expect(screen.queryByText(/Ghi chú/)).not.toBeInTheDocument();
      // Earning có rate < 1 vẫn là số lượng × đơn giá
      expect(screen.getByText(`1,5 × ${formatMoney(0.5)}`)).toBeInTheDocument();
    });
  });

  describe('SalaryProfileDialog', () => {
    const grades = [grade(), grade({ id: 'g-2', title: 'Trưởng ca bậc 1', monthlySalary: 9_000_000 })];

    it('starts a new profile from the first grade and saves it without an hourly rate for full-time work', async () => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      const onClose = vi.fn();
      render(<SalaryProfileDialog name="Nguyễn An" profile={null} grades={grades} onSave={onSave} onClose={onClose} />);

      expect(screen.getByRole('dialog', { name: 'Hồ sơ lương – Nguyễn An' })).toBeInTheDocument();
      expect(screen.queryByLabelText(/Đơn giá giờ/)).not.toBeInTheDocument();
      fireEvent.change(screen.getByLabelText('Bậc lương *'), { target: { value: 'g-2' } });
      fireEvent.change(screen.getByLabelText('Phụ cấp trách nhiệm/tháng'), { target: { value: '500000' } });
      fireEvent.change(screen.getByLabelText('Tiền ăn ca/tháng'), { target: { value: '' } });
      fireEvent.change(screen.getByLabelText('Người phụ thuộc'), { target: { value: '2' } });
      fireEvent.change(screen.getByLabelText('Ngày bắt đầu làm'), { target: { value: '2024-03-01' } });
      fireEvent.click(screen.getByLabelText(/Hợp đồng từ 3 tháng trở lên/));
      fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(onSave).toHaveBeenCalledWith({
        contractType: 'FullTime',
        payGradeId: 'g-2',
        hourlyRate: 0,
        responsibilityAllowance: 500000,
        mealAllowance: 0,
        dependents: 2,
        longTermContract: false,
        employmentStartDate: '2024-03-01',
      });
    });

    it('asks for an hourly rate on part-time work and locks the long-term box for seasonal work', async () => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      render(<SalaryProfileDialog name="An" profile={profile({ contractType: 'PartTime', hourlyRate: 30_000 })} grades={grades} onSave={onSave} onClose={vi.fn()} />);

      expect(screen.getByLabelText(/Đơn giá giờ/)).toHaveValue(30000);
      fireEvent.change(screen.getByLabelText(/Đơn giá giờ/), { target: { value: '32000' } });
      fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
      await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ contractType: 'PartTime', hourlyRate: 32000 })));

      fireEvent.change(screen.getByLabelText('Loại hợp đồng *'), { target: { value: 'Seasonal' } });
      expect(screen.getByLabelText(/Hợp đồng từ 3 tháng trở lên/)).toBeDisabled();
    });

    it('drops the hourly rate when switching an hourly profile to a monthly contract', async () => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      render(<SalaryProfileDialog name="An" profile={profile({ contractType: 'Seasonal', hourlyRate: 30_000 })} grades={grades} onSave={onSave} onClose={vi.fn()} />);

      fireEvent.change(screen.getByLabelText('Loại hợp đồng *'), { target: { value: 'Probation' } });
      fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

      await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ contractType: 'Probation', hourlyRate: 0 })));
    });

    it('cannot be saved without a grade and shows the server error via toast and inline notice on failure', async () => {
      const onClose = vi.fn();
      const { unmount } = render(<SalaryProfileDialog name="An" profile={null} grades={[]} onSave={vi.fn()} onClose={onClose} />);
      expect(screen.getByRole('button', { name: 'Lưu' })).toBeDisabled();
      fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
      expect(onClose).toHaveBeenCalled();
      unmount();

      const onSave = vi.fn().mockRejectedValue(new ApiError('Đơn giá thấp hơn lương tối thiểu.', 400));
      const toastError = vi.spyOn(toast, 'error');
      render(<SalaryProfileDialog name="An" profile={profile()} grades={grades} onSave={onSave} onClose={onClose} />);
      fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

      expect(await screen.findByText('Đơn giá thấp hơn lương tối thiểu.')).toBeInTheDocument();
      expect(toastError).toHaveBeenCalledWith('Đơn giá thấp hơn lương tối thiểu.');
      expect(screen.getByRole('button', { name: 'Lưu' })).toBeEnabled();
      toastError.mockRestore();
    });
  });

  describe('ReviewDialog', () => {
    it('approves with a trimmed note and a custom label', async () => {
      const onReview = vi.fn().mockResolvedValue(undefined);
      const onClose = vi.fn();
      render(<ReviewDialog title="Đơn nghỉ" summary={<p>Tóm tắt</p>} approveLabel="Đồng ý" onReview={onReview} onClose={onClose} />);

      expect(screen.getByText('Tóm tắt')).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText(/Ghi chú/), { target: { value: '  ok  ' } });
      fireEvent.click(screen.getByRole('button', { name: 'Đồng ý' }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(onReview).toHaveBeenCalledWith(true, 'ok');
    });

    it('keeps reject validation inline without a toast and shows the server error via toast and inline notice when it fails', async () => {
      const onReview = vi.fn().mockRejectedValue(new Error(''));
      const onClose = vi.fn();
      const toastError = vi.spyOn(toast, 'error');
      render(<ReviewDialog title="Đơn" summary="x" onReview={onReview} onClose={onClose} />);

      fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }));
      expect(screen.getByText('Vui lòng nhập lý do từ chối.')).toBeInTheDocument();
      expect(toastError).not.toHaveBeenCalled();
      expect(onReview).not.toHaveBeenCalled();

      fireEvent.change(screen.getByLabelText(/Ghi chú/), { target: { value: 'Thiếu người' } });
      fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }));

      expect(await screen.findByText('Không xử lý được đơn.')).toBeInTheDocument();
      expect(toastError).toHaveBeenCalledWith('Không xử lý được đơn.');
      expect(onReview).toHaveBeenCalledWith(false, 'Thiếu người');
      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Duyệt' })).toBeEnabled();
      toastError.mockRestore();
    });
  });

  it('puts the requests waiting for action first, soonest first, then the handled ones newest first', () => {
    const items = [
      { id: 'a', status: 'Approved', date: '2026-09-17' },
      { id: 'b', status: 'Pending', date: '2026-11-25' },
      { id: 'c', status: 'Rejected', date: '2026-11-19' },
      { id: 'd', status: 'Pending', date: '2026-11-20' },
      { id: 'e', status: 'Approved', date: '2026-10-15' },
    ];
    const sorted = pendingFirst(items, (i) => i.status === 'Pending', (i) => i.date);
    expect(sorted.map((i) => i.id)).toEqual(['d', 'b', 'c', 'e', 'a']);
    expect(items[0].id).toBe('a');
  });

  describe('days off order and year box', () => {
    const day = (date: string) => ({ id: date, date, name: date });

    it('puts the coming days first by date and the past days after, marking the first past day', () => {
      const ordered = orderDaysOff([day('2026-01-01'), day('2026-12-24'), day('2026-11-19'), day('2026-04-30')], '2026-11-19');
      expect(ordered.map((o) => o.day.date)).toEqual(['2026-11-19', '2026-12-24', '2026-01-01', '2026-04-30']);
      expect(ordered.map((o) => o.past)).toEqual([false, false, true, true]);
      expect(ordered.map((o) => o.firstPast)).toEqual([false, false, true, false]);
    });

    it('needs no divider when the whole year is past or still to come', () => {
      expect(orderDaysOff([day('2025-01-01'), day('2025-05-01')], '2026-11-19').some((o) => o.firstPast)).toBe(false);
      expect(orderDaysOff([day('2027-01-01')], '2026-11-19')).toEqual([{ day: day('2027-01-01'), past: false, firstPast: false }]);
      expect(vnToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('changes the year with the arrows or by typing four digits, and keeps it within 2000-2100', () => {
      const onChange = vi.fn();
      const { rerender } = render(<YearStepper year={2026} onChange={onChange} label="ngày nghỉ" />);
      const box = screen.getByLabelText('Năm đang xem');
      expect(box).toHaveValue('2026');

      fireEvent.click(screen.getByRole('button', { name: 'Năm sau' }));
      expect(onChange).toHaveBeenLastCalledWith(2027);
      fireEvent.change(box, { target: { value: '20' } });
      expect(onChange).toHaveBeenCalledTimes(1);
      fireEvent.change(box, { target: { value: '20a31' } });
      expect(onChange).toHaveBeenLastCalledWith(2031);
      fireEvent.change(box, { target: { value: '1999' } });
      expect(onChange).toHaveBeenCalledTimes(2);
      fireEvent.blur(box);
      expect(box).toHaveValue('2026');

      rerender(<YearStepper year={2100} onChange={onChange} label="ngày nghỉ" />);
      expect(screen.getByLabelText('Năm đang xem')).toHaveValue('2100');
      expect(screen.getByRole('button', { name: 'Năm sau' })).toBeDisabled();
      rerender(<YearStepper year={2000} onChange={onChange} label="ngày nghỉ" />);
      expect(screen.getByRole('button', { name: 'Năm trước' })).toBeDisabled();
    });
  });
});
