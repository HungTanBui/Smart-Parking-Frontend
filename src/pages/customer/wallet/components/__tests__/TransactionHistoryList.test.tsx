import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { TransactionHistoryList } from '../TransactionHistoryList';
import { WalletTransaction } from '@/domain/entities/wallet.entity';

describe('TransactionHistoryList Component with Pagination', () => {
  const mockTransactions: WalletTransaction[] = Array.from({ length: 12 }, (_, i) => ({
    id: `tx-${i + 1}`,
    code: `WAL-20261104-${String(i + 1).padStart(3, '0')}`,
    idempotencyKey: `idem-${i + 1}`,
    type: i % 2 === 0 ? 'topup' : 'parking_fee',
    status: 'completed',
    title: `Giao dịch thứ ${i + 1}`,
    description: `Mô tả giao dịch số ${i + 1}`,
    amount: i % 2 === 0 ? 50000 : -20000,
    balanceAfter: 200000 + i * 10000,
    timestamp: new Date(Date.now() - i * 3600000).toISOString(),
  }));

  it('renders paginated transactions with default page size of 5', () => {
    render(
      <TransactionHistoryList
        transactions={mockTransactions}
        onSelectTransaction={vi.fn()}
        onOpenTopup={vi.fn()}
      />
    );

    // Initial page shows 1 to 5
    expect(screen.getByText('Giao dịch thứ 1')).toBeInTheDocument();
    expect(screen.getByText('Giao dịch thứ 5')).toBeInTheDocument();
    expect(screen.queryByText('Giao dịch thứ 6')).not.toBeInTheDocument();

    // Check pagination info text
    expect(screen.getByText(/Hiển thị/)).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
  });

  it('navigates to page 2 when clicking page button', () => {
    render(
      <TransactionHistoryList
        transactions={mockTransactions}
        onSelectTransaction={vi.fn()}
        onOpenTopup={vi.fn()}
      />
    );

    // Click page 2 button
    const page2Btn = screen.getByRole('button', { name: '2' });
    fireEvent.click(page2Btn);

    // Page 2 shows items 6 to 10
    expect(screen.getByText('Giao dịch thứ 6')).toBeInTheDocument();
    expect(screen.getByText('Giao dịch thứ 10')).toBeInTheDocument();
    expect(screen.queryByText('Giao dịch thứ 1')).not.toBeInTheDocument();
  });

  it('navigates using Next (Sau) and Prev (Trước) buttons correctly', () => {
    render(
      <TransactionHistoryList
        transactions={mockTransactions}
        onSelectTransaction={vi.fn()}
        onOpenTopup={vi.fn()}
      />
    );

    const prevBtn = screen.getByRole('button', { name: /Trước/i });
    const nextBtn = screen.getByRole('button', { name: /Sau/i });

    // Page 1: Prev disabled, Next enabled
    expect(prevBtn).toBeDisabled();
    expect(nextBtn).toBeEnabled();

    // Click Next -> Page 2
    fireEvent.click(nextBtn);
    expect(screen.getByText('Giao dịch thứ 6')).toBeInTheDocument();
    expect(prevBtn).toBeEnabled();

    // Click Next -> Page 3 (items 11-12)
    fireEvent.click(nextBtn);
    expect(screen.getByText('Giao dịch thứ 11')).toBeInTheDocument();
    expect(screen.getByText('Giao dịch thứ 12')).toBeInTheDocument();
    expect(nextBtn).toBeDisabled();
  });

  it('filters adjustment transactions from the history list', () => {
    const adjustment: WalletTransaction = {
      id: 'tx-adjustment',
      code: 'WAL-ADJUSTMENT',
      idempotencyKey: 'adjustment-1',
      type: 'adjustment',
      status: 'completed',
      title: 'Điều chỉnh số dư ví',
      description: 'Điều chỉnh số dư ví theo yêu cầu người dùng',
      amount: -300000,
      balanceAfter: 0,
      timestamp: new Date().toISOString(),
    };

    render(
      <TransactionHistoryList
        transactions={[adjustment]}
        onSelectTransaction={vi.fn()}
        onOpenTopup={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Điều chỉnh' }));

    expect(screen.getByText('Điều chỉnh số dư ví')).toBeInTheDocument();
  });
});
