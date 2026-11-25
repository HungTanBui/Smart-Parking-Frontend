import { PaymentType } from '@/services/api/payment.service';

/** Standard VAT rate applied to parking and booking service payments (10%). */
export const STANDARD_VAT_RATE = 0.1;

/** Breakdown of a tax-inclusive VND amount. */
export interface VatBreakdown {
  preTaxAmount: number;
  vatRate: number;
  vatAmount: number;
  totalAmount: number;
}

/**
 * Computes tax-inclusive 10% VAT split rounded to integer VND so that
 * `preTaxAmount + vatAmount === totalAmount`.
 */
export function calculateInclusiveVat(
  totalAmount: number,
  vatRate: number = STANDARD_VAT_RATE
): VatBreakdown {
  const absTotal = Math.round(Math.abs(totalAmount));
  if (absTotal <= 0 || vatRate <= 0) {
    return {
      preTaxAmount: absTotal,
      vatRate: 0,
      vatAmount: 0,
      totalAmount: absTotal,
    };
  }

  const preTaxAmount = Math.round(absTotal / (1 + vatRate));
  return {
    preTaxAmount,
    vatRate,
    vatAmount: absTotal - preTaxAmount,
    totalAmount: absTotal,
  };
}

/**
 * Returns true when the given payment type represents a wallet top-up transaction
 * (which carries 0% VAT and does not support VAT invoice issuance).
 */
export function isWalletTopupPaymentType(
  paymentType?: PaymentType | string | number | null
): boolean {
  if (paymentType === undefined || paymentType === null) return false;
  if (paymentType === PaymentType.WalletTopup) return true;
  const normalized = String(paymentType).trim().toLowerCase();
  return normalized === 'wallettopup' || normalized === String(PaymentType.WalletTopup);
}
