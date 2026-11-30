import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { BookingFeeBreakdown, buildBookingReceiptPrintHtml } from '../BookingFeeBreakdown';
import type { BookingReservation } from '@/domain/entities/booking.entity';

const sampleBooking: BookingReservation = {
  id: '11111111-2222-3333-4444-555555555555',
  bookingCode: 'RES-20261127-888888',
  lotId: 'lot-1',
  lotName: 'Bãi xe nhiều tầng A',
  slotCode: 'F01',
  licensePlate: '51H-888.88',
  bookingType: 'hourly',
  startDate: '2026-11-27',
  endDate: '2026-11-27',
  startTime: '09:00',
  endTime: '12:00',
  durationHours: 3,
  baseAmount: 80000,
  overnightAmount: 10000,
  peakSurcharge: 10000,
  peakMinutes: 60,
  originalFee: 100000,
  voucherCode: 'SPACEIN20K',
  discountAmount: 20000,
  totalFee: 80000,
  status: 'confirmed',
  paymentStatus: 'paid',
};

describe('BookingFeeBreakdown', () => {
  it('renders itemized components including base fee, surcharges, gross subtotal, voucher discount, and VAT', () => {
    render(<BookingFeeBreakdown booking={sampleBooking} />);

    expect(screen.getByText('Phí giữ chỗ (3 giờ)')).toBeInTheDocument();
    expect(screen.getByText('80.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Phụ thu qua đêm')).toBeInTheDocument();
    expect(screen.getByText('Phụ thu giờ cao điểm (60 phút)')).toBeInTheDocument();
    expect(screen.getAllByText('+10.000 ₫')).toHaveLength(2);
    expect(screen.getByText('Tạm tính (giá gốc)')).toBeInTheDocument();
    expect(screen.getByText('100.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Ưu đãi voucher (SPACEIN20K)')).toBeInTheDocument();
    expect(screen.getByText('-20.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('Tiền trước thuế (chưa VAT)')).toBeInTheDocument();
    expect(screen.getByText('Thuế GTGT (VAT 10% đã bao gồm)')).toBeInTheDocument();
  });

  it('includes full itemized breakdown in printable receipt HTML', () => {
    const html = buildBookingReceiptPrintHtml(sampleBooking, '27/11/2026 • 09:00 – 12:00');
    expect(html).toContain('Chi tiết các khoản phí');
    expect(html).toContain('Phụ thu qua đêm');
    expect(html).toContain('Phụ thu giờ cao điểm (60 phút)');
    expect(html).toContain('SPACEIN20K');
    expect(html).toContain('-20.000 ₫');
    expect(html).toContain('80.000 ₫');
  });
});
