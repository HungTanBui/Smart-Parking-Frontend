import { describe, it, expect, afterEach, vi } from 'vitest';
import { getVnpayReturnUrl } from '../paymentReturn';

describe('paymentReturn', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses window.location.origin in the browser and falls back to localhost when window is undefined', () => {
    expect(getVnpayReturnUrl()).toBe(`${window.location.origin}/payment/vnpay-return`);

    vi.stubGlobal('window', undefined);
    expect(getVnpayReturnUrl()).toBe('http://localhost:5173/payment/vnpay-return');
  });
});
