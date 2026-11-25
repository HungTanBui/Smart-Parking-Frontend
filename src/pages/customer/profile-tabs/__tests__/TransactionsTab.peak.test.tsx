import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { TransactionsTab } from '../TransactionsTab';
import { profileService } from '@/services/mock/profileService';
import { bookingService } from '@/services/api/booking.service';
import { paymentService } from '@/services/api/payment.service';

vi.mock('@/services/mock/profileService', () => ({
  profileService: { getSectionData: vi.fn() },
}));

vi.mock('@/services/api/booking.service', () => ({
  bookingService: { getMyBookings: vi.fn() },
}));

vi.mock('@/services/api/payment.service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/api/payment.service')>();
  return {
    ...actual,
    paymentService: { ...actual.paymentService, getPaymentHistory: vi.fn(), getVatInvoice: vi.fn() },
  };
});

const booking = (id: string, code: string, totalFee: number, peakSurcharge?: number) => ({
  id,
  bookingCode: code,
  lotId: 'lot-1',
  lotName: 'Bãi A',
  slotCode: 'A-01',
  licensePlate: '51H-123.45',
  startDate: '2026-11-23',
  startTime: '17:00',
  endDate: '2026-11-23',
  endTime: '19:00',
  totalFee,
  peakSurcharge,
  status: 'confirmed',
  paymentStatus: 'paid',
});

describe('TransactionsTab peak surcharge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(profileService.getSectionData).mockResolvedValue({ transactions: [], debtAmount: 0 } as never);
    vi.mocked(paymentService.getPaymentHistory).mockResolvedValue({
      success: true,
      message: 'OK',
      data: { items: [], totalCount: 0, pageNumber: 1, pageSize: 50, totalPages: 0 },
    } as never);
  });

  it('notes the surcharge in a booking amount only when there is one', async () => {
    vi.mocked(bookingService.getMyBookings).mockResolvedValue({
      items: [booking('b1', 'RES-1', 48000, 8000), booking('b2', 'RES-2', 40000)],
      totalCount: 2,
      page: 1,
      pageSize: 50,
      totalPages: 1,
    } as never);

    render(<TransactionsTab isActive={true} />);

    await waitFor(() => expect(screen.getByText('RES-2')).toBeInTheDocument());
    expect(screen.getAllByTestId('transaction-peak-surcharge')).toHaveLength(1);
    expect(screen.getByTestId('transaction-peak-surcharge')).toHaveTextContent('Đã gồm phụ thu giờ cao điểm 8.000 ₫');
  });
});
