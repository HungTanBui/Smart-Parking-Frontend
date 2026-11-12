/** Path VNPay sends the browser back to; the backend only accepts a returnUrl on the app's own origin. */
export const VNPAY_RETURN_PATH = '/payment/vnpay-return';

export const getVnpayReturnUrl = (): string => {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  return `${origin}${VNPAY_RETURN_PATH}`;
};
