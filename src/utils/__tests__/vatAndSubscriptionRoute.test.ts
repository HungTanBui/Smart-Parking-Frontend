import { describe, it, expect } from 'vitest';
import { monthlySubscriptionRoute } from '../monthlySubscriptionRoute';
import { calculateInclusiveVat, isWalletTopupPaymentType, STANDARD_VAT_RATE } from '../vat';
import { PaymentType } from '@/services/api/payment.service';

describe('monthlySubscriptionRoute', () => {
  it('builds subscription route with optional lotId and slotId', () => {
    expect(monthlySubscriptionRoute()).toBe('/subscriptions?tab=register');
    expect(monthlySubscriptionRoute(undefined, 'slot-ignored')).toBe('/subscriptions?tab=register');
    expect(monthlySubscriptionRoute('lot-1')).toBe('/subscriptions?tab=register&lotId=lot-1');
    expect(monthlySubscriptionRoute('lot-1', 'slot-2')).toBe(
      '/subscriptions?tab=register&lotId=lot-1&slotId=slot-2'
    );
  });
});

describe('vat utilities', () => {
  it('calculateInclusiveVat splits tax-inclusive VND amounts and handles zero/non-positive rates', () => {
    expect(STANDARD_VAT_RATE).toBe(0.1);

    const breakdown = calculateInclusiveVat(110000);
    expect(breakdown).toEqual({
      preTaxAmount: 100000,
      vatRate: 0.1,
      vatAmount: 10000,
      totalAmount: 110000,
    });

    const negativeInput = calculateInclusiveVat(-55000);
    expect(negativeInput.preTaxAmount + negativeInput.vatAmount).toBe(55000);

    expect(calculateInclusiveVat(0)).toEqual({
      preTaxAmount: 0,
      vatRate: 0,
      vatAmount: 0,
      totalAmount: 0,
    });

    expect(calculateInclusiveVat(50000, 0)).toEqual({
      preTaxAmount: 50000,
      vatRate: 0,
      vatAmount: 0,
      totalAmount: 50000,
    });
  });

  it('isWalletTopupPaymentType detects numeric and string wallet top-up types', () => {
    expect(isWalletTopupPaymentType(undefined)).toBe(false);
    expect(isWalletTopupPaymentType(null)).toBe(false);
    expect(isWalletTopupPaymentType(PaymentType.WalletTopup)).toBe(true);
    expect(isWalletTopupPaymentType(String(PaymentType.WalletTopup))).toBe(true);
    expect(isWalletTopupPaymentType('  WalletTopup  ')).toBe(true);
    expect(isWalletTopupPaymentType('BookingPayment')).toBe(false);
  });
});
