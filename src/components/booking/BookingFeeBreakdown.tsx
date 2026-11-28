import React from 'react';
import { BookingReservation } from '@/domain/entities/booking.entity';
import { calculateInclusiveVat, STANDARD_VAT_RATE } from '@/utils/vat';

export interface ComputedBookingBreakdown {
  baseAmount: number;
  overnightAmount: number;
  peakAmount: number;
  peakMinutes: number;
  grossAmount: number;
  discountAmount: number;
  voucherCode?: string;
  payableAmount: number;
  preTaxAmount: number;
  vatAmount: number;
  isMonthly: boolean;
  durationLabel: string;
}

/** Computes itemized fee lines (base, overnight, peak, voucher discount, VAT, total) for a booking. */
export function computeBookingFeeBreakdown(booking: BookingReservation): ComputedBookingBreakdown {
  const payableAmount = Math.max(0, Number.isFinite(booking.totalFee) ? booking.totalFee : 0);
  const discountAmount = Math.max(
    0,
    typeof booking.discountAmount === 'number' && Number.isFinite(booking.discountAmount)
      ? booking.discountAmount
      : typeof booking.originalFee === 'number' && Number.isFinite(booking.originalFee)
        ? Math.max(0, booking.originalFee - payableAmount)
        : 0
  );
  const grossAmount = Math.max(
    payableAmount,
    typeof booking.originalFee === 'number' && Number.isFinite(booking.originalFee)
      ? booking.originalFee
      : payableAmount + discountAmount
  );
  const peakAmount = Math.max(0, booking.peakSurcharge ?? 0);
  const peakMinutes = Math.max(0, booking.peakMinutes ?? 0);
  const overnightAmount = Math.max(0, booking.overnightAmount ?? 0);
  const baseAmount =
    typeof booking.baseAmount === 'number' && Number.isFinite(booking.baseAmount)
      ? Math.max(0, booking.baseAmount)
      : Math.max(0, grossAmount - peakAmount - overnightAmount);

  const isMonthly = Boolean(booking.bookingType === 'monthly' || (booking.durationHours ?? 0) >= 720);
  const durationLabel = isMonthly
    ? '1 tháng'
    : booking.durationHours && booking.durationHours > 0
      ? `${booking.durationHours} giờ`
      : 'theo giờ';

  const vat = calculateInclusiveVat(payableAmount, STANDARD_VAT_RATE);

  return {
    baseAmount,
    overnightAmount,
    peakAmount,
    peakMinutes,
    grossAmount,
    discountAmount,
    voucherCode: booking.voucherCode || undefined,
    payableAmount,
    preTaxAmount: vat.preTaxAmount,
    vatAmount: vat.vatAmount,
    isMonthly,
    durationLabel,
  };
}

interface BookingFeeBreakdownProps {
  booking: BookingReservation;
  showVatLines?: boolean;
}

/** Displays itemized fee components that add up to a reservation's total fee. */
export const BookingFeeBreakdown: React.FC<BookingFeeBreakdownProps> = ({
  booking,
  showVatLines = true,
}) => {
  const b = computeBookingFeeBreakdown(booking);
  const hasAdjustments = b.overnightAmount > 0 || b.peakAmount > 0 || b.discountAmount > 0;

  return (
    <div className="space-y-1.5 text-xs" data-testid="booking-invoice-breakdown">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[var(--text-muted)]">
          {b.isMonthly ? 'Gói vé tháng cố định' : `Phí giữ chỗ (${b.durationLabel})`}
        </span>
        <span className="font-medium text-[var(--text-main)] tabular-nums">
          {b.baseAmount.toLocaleString('vi-VN')} ₫
        </span>
      </div>

      {b.overnightAmount > 0 && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-[var(--text-muted)]">Phụ thu qua đêm</span>
          <span className="font-medium text-[var(--text-main)] tabular-nums">
            +{b.overnightAmount.toLocaleString('vi-VN')} ₫
          </span>
        </div>
      )}

      {b.peakAmount > 0 && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-[var(--text-muted)]">
            Phụ thu giờ cao điểm{b.peakMinutes > 0 ? ` (${b.peakMinutes} phút)` : ''}
          </span>
          <span className="font-medium text-amber-600 dark:text-amber-400 tabular-nums">
            +{b.peakAmount.toLocaleString('vi-VN')} ₫
          </span>
        </div>
      )}

      {hasAdjustments && (
        <div className="flex items-center justify-between gap-3 pt-1 border-t border-dashed border-[var(--border-main)]">
          <span className="text-[var(--text-muted)]">Tạm tính (giá gốc)</span>
          <span className="font-medium text-[var(--text-main)] tabular-nums">
            {b.grossAmount.toLocaleString('vi-VN')} ₫
          </span>
        </div>
      )}

      {b.discountAmount > 0 && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-emerald-600 dark:text-emerald-400">
            Ưu đãi voucher{b.voucherCode ? ` (${b.voucherCode})` : ''}
          </span>
          <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
            -{b.discountAmount.toLocaleString('vi-VN')} ₫
          </span>
        </div>
      )}

      {showVatLines && (
        <div className="pt-1.5 border-t border-dashed border-[var(--border-main)] space-y-1 text-[11px] text-[var(--text-muted)]">
          <div className="flex items-center justify-between gap-3">
            <span>Tiền trước thuế (chưa VAT)</span>
            <span className="tabular-nums">{b.preTaxAmount.toLocaleString('vi-VN')} ₫</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span>Thuế GTGT (VAT 10% đã bao gồm)</span>
            <span className="tabular-nums">{b.vatAmount.toLocaleString('vi-VN')} ₫</span>
          </div>
        </div>
      )}
    </div>
  );
};

const escapeHtml = (value?: string | null): string =>
  (value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Generates a clean printable 80mm/A5 receipt document with itemized fee breakdown. */
export function buildBookingReceiptPrintHtml(booking: BookingReservation, dateRangeText: string): string {
  const b = computeBookingFeeBreakdown(booking);
  const vnd = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;
  const hasAdjustments = b.overnightAmount > 0 || b.peakAmount > 0 || b.discountAmount > 0;

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Biên lai đặt chỗ ${escapeHtml(booking.bookingCode)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, sans-serif; color: #0f172a; padding: 20px; background: #fff; }
    .box { max-width: 460px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; }
    .brand { text-align: center; border-bottom: 1px dashed #cbd5e1; padding-bottom: 12px; margin-bottom: 14px; }
    .brand small { font-size: 11px; color: #059669; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
    .brand h1 { font-size: 18px; margin-top: 4px; }
    .hero-amt { font-size: 24px; font-weight: 800; color: #059669; margin-top: 6px; font-variant-numeric: tabular-nums; }
    .sec { border-top: 1px dashed #e2e8f0; padding-top: 10px; margin-top: 10px; font-size: 12px; }
    .sec-title { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; margin-bottom: 6px; }
    .row { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; font-variant-numeric: tabular-nums; }
    .muted { color: #64748b; }
    .disc { color: #059669; font-weight: 600; }
    .total { border-top: 1px solid #cbd5e1; margin-top: 8px; padding-top: 8px; font-weight: 700; font-size: 14px; }
    @media print { body { padding: 0; } .box { border: none; } }
  </style>
</head>
<body>
  <div class="box">
    <div class="brand">
      <small>SPACEIN SMART PARKING</small>
      <h1>BIÊN LAI THANH TOÁN</h1>
      <div class="hero-amt">${vnd(b.payableAmount)}</div>
    </div>
    <div class="row"><span class="muted">Mã đơn đặt chỗ</span><strong>${escapeHtml(booking.bookingCode)}</strong></div>
    <div class="row"><span class="muted">Bãi đỗ xe</span><span>${escapeHtml(booking.lotName || 'Bãi đỗ xe')}</span></div>
    <div class="row"><span class="muted">Vị trí đỗ</span><span>${escapeHtml(booking.slotCode)}${booking.floorName ? ` (${escapeHtml(booking.floorName)})` : ''}</span></div>
    <div class="row"><span class="muted">Biển số xe</span><strong>${escapeHtml(booking.licensePlate)}</strong></div>
    <div class="row"><span class="muted">Thời gian</span><span>${escapeHtml(dateRangeText)}</span></div>
    <div class="sec">
      <div class="sec-title">Chi tiết các khoản phí</div>
      <div class="row"><span class="muted">${b.isMonthly ? 'Gói vé tháng cố định' : `Phí giữ chỗ (${escapeHtml(b.durationLabel)})`}</span><span>${vnd(b.baseAmount)}</span></div>
      ${b.overnightAmount > 0 ? `<div class="row"><span class="muted">Phụ thu qua đêm</span><span>+${vnd(b.overnightAmount)}</span></div>` : ''}
      ${b.peakAmount > 0 ? `<div class="row"><span class="muted">Phụ thu giờ cao điểm${b.peakMinutes > 0 ? ` (${b.peakMinutes} phút)` : ''}</span><span>+${vnd(b.peakAmount)}</span></div>` : ''}
      ${hasAdjustments ? `<div class="row"><span class="muted">Tạm tính (giá gốc)</span><span>${vnd(b.grossAmount)}</span></div>` : ''}
      ${b.discountAmount > 0 ? `<div class="row disc"><span>Ưu đãi voucher${b.voucherCode ? ` (${escapeHtml(b.voucherCode)})` : ''}</span><span>-${vnd(b.discountAmount)}</span></div>` : ''}
      <div class="sec">
        <div class="row"><span class="muted">Tiền trước thuế (chưa VAT)</span><span>${vnd(b.preTaxAmount)}</span></div>
        <div class="row"><span class="muted">Thuế GTGT (VAT 10% đã bao gồm)</span><span>${vnd(b.vatAmount)}</span></div>
      </div>
      <div class="row total"><span>Tổng cộng đã thanh toán</span><span>${vnd(b.payableAmount)}</span></div>
    </div>
  </div>
</body>
</html>`;
}
