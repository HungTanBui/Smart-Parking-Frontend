import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import {
  MonthlyCheckoutSummary,
  MonthlyCheckoutMobileBar,
  formatCheckoutAmount,
} from '../MonthlyCheckoutSummary';

describe('MonthlyCheckoutSummary & MonthlyCheckoutMobileBar', () => {
  it('formats checkout amounts in Vietnamese currency format', () => {
    expect(formatCheckoutAmount(1_500_000)).toBe('1.500.000 VND');
  });

  it('renders fallback placeholders when optional summary fields are omitted', () => {
    render(<MonthlyCheckoutSummary />);

    expect(screen.getByText('Thông tin vé tháng')).toBeInTheDocument();
    expect(screen.getByText('Chọn bãi đỗ xe')).toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(screen.queryByText(/Mã vé/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Phương tiện/)).not.toBeInTheDocument();
  });

  it('renders full payment summary details and mobile checkout bar states', () => {
    const { rerender } = render(
      <>
        <MonthlyCheckoutSummary
          payment={true}
          orderCode="SUB-2026-01"
          lotName="Bãi Trung Tâm Q1"
          lotAddress="123 Lê Lợi, Quận 1"
          planLabel="Gói cố định vị trí A01"
          plateNumber="51H-888.88"
          startDate="01/12/2026"
          endDate="01/03/2027"
          months={3}
        />
        <MonthlyCheckoutMobileBar
          total="4.500.000 VND"
          action="Thanh toán QR"
          disabled={false}
          payment={true}
        />
      </>
    );

    expect(screen.getByText('Tóm tắt đơn vé tháng')).toBeInTheDocument();
    expect(screen.getByText('SUB-2026-01')).toBeInTheDocument();
    expect(screen.getByText('Bãi Trung Tâm Q1')).toBeInTheDocument();
    expect(screen.getByText('Gói cố định vị trí A01')).toBeInTheDocument();
    expect(screen.getByText('3 tháng')).toBeInTheDocument();
    expect(screen.getByText('01/12/2026')).toBeInTheDocument();
    expect(screen.getByText('01/03/2027')).toBeInTheDocument();
    expect(screen.getByText('51H-888.88')).toBeInTheDocument();
    expect(screen.getByText('123 Lê Lợi, Quận 1')).toBeInTheDocument();

    const payBtn = screen.getByRole('button', { name: 'Xác nhận thanh toán (di động)' });
    expect(payBtn).toHaveTextContent('Thanh toán QR');
    expect(payBtn).toBeEnabled();

    rerender(
      <MonthlyCheckoutMobileBar
        total="1.500.000 VND"
        action="Tiếp tục"
        disabled={true}
      />
    );
    const nextBtn = screen.getByRole('button', { name: 'Tiếp tục thanh toán (di động)' });
    expect(nextBtn).toBeDisabled();
  });
});
