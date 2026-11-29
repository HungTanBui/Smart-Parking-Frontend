import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import DashboardTransactionTable from '../DashboardTransactionTable';
import type { DashboardPaymentItem } from '@/domain/entities/lot-dashboard.entity';

const PAYMENTS: DashboardPaymentItem[] = [
  {
    id: 'p1',
    transactionReference: 'TXN-001',
    amount: 120000,
    refundedAmount: 20000,
    paymentMethod: 'Wallet',
    paymentType: 'BookingDeposit',
    orderReferenceId: 'ORD-1',
    paidAtUtc: '2026-11-20T03:30:00Z',
    orderInfo: 'Đặt chỗ A01',
    vehiclePlate: '51A-842.19',
    vehicleType: 'ev',
    transactionType: 'HourlyBooking',
  },
  {
    id: 'p2',
    transactionReference: 'TXN-002',
    amount: 50000,
    refundedAmount: 80000,
    paymentMethod: 'UnknownGateway',
    paymentType: 'SessionFee',
    orderReferenceId: 'ORD-2',
    paidAtUtc: '2026-11-20T05:00:00Z',
    orderInfo: null as unknown as string,
    vehiclePlate: null as unknown as string,
    vehicleType: null as unknown as string,
    transactionType: null as unknown as string,
  },
];

describe('DashboardTransactionTable', () => {
  it('renders compact 4-column table by default with net amount and refund badge', () => {
    render(<DashboardTransactionTable payments={PAYMENTS} />);

    expect(screen.getByText('Mã giao dịch')).toBeInTheDocument();
    expect(screen.queryByText('Biển số & loại xe')).not.toBeInTheDocument();
    expect(screen.queryByText('Loại giao dịch')).not.toBeInTheDocument();

    expect(screen.getByText('TXN-001')).toHaveAttribute('title', 'TXN-001 — Đặt chỗ A01');
    expect(screen.getByText('TXN-002')).toHaveAttribute('title', 'TXN-002');
    expect(screen.getByText('Ví SPACEIN')).toBeInTheDocument();
    expect(screen.getByText('UnknownGateway')).toBeInTheDocument();
    expect(screen.getByText('100.000đ')).toBeInTheDocument();
    expect(screen.getByText('Hoàn 20.000đ')).toBeInTheDocument();
    expect(screen.getByText('0đ')).toBeInTheDocument();
  });

  it('renders expanded 6-column table with order info, plate, vehicle kind, and transaction type', () => {
    const paymentsWithNoRefund: DashboardPaymentItem[] = [
      PAYMENTS[0],
      { ...PAYMENTS[1], refundedAmount: 0, paymentMethod: 'Vnpay' },
    ];
    render(<DashboardTransactionTable payments={paymentsWithNoRefund} variant="expanded" />);

    expect(screen.getByText('Biển số & loại xe')).toBeInTheDocument();
    expect(screen.getByText('Loại giao dịch')).toBeInTheDocument();
    expect(screen.getByText('Đặt chỗ A01')).toBeInTheDocument();
    expect(screen.getByText('51A-842.19')).toBeInTheDocument();
    expect(screen.getByText('Ô tô · Điện')).toBeInTheDocument();
    expect(screen.getByText('Đặt chỗ theo giờ')).toBeInTheDocument();
    expect(screen.getByText('Phí gửi xe')).toBeInTheDocument();
    expect(screen.getByText('VNPay')).toBeInTheDocument();
  });
});
