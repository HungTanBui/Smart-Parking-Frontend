import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { walletService } from '../wallet.service';
import { ApiError, paymentApiClient } from '../apiClient';

// Behaviour when the local wallet mock is NOT enabled (the default, and the only mode in production).
describe('wallet.service without the dev mock', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubEnv('VITE_WALLET_MOCK', 'false');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns an error (not a fake wallet) when the backend is unreachable', async () => {
    vi.spyOn(paymentApiClient, 'get').mockRejectedValue(new ApiError('Không thể kết nối đến máy chủ Backend'));
    const res = await walletService.getWallet();
    expect(res.ok).toBe(false);
  });

  it('does not answer pay/transfer/withdraw from the local mock on network failure', async () => {
    vi.spyOn(paymentApiClient, 'post').mockRejectedValue(new Error('offline'));
    const pay = await walletService.pay({
      amount: 1000,
      orderReferenceId: 'not-a-guid',
      description: 'x',
      idempotencyKey: 'k1',
    });
    const transfer = await walletService.transfer({
      amount: 1000,
      recipientPhone: '0901234567',
      pin: '123456',
      idempotencyKey: 'k2',
    });
    expect(pay.ok).toBe(false);
    expect(transfer.ok).toBe(false);
  });

  it('tops up through VNPay or PayOS only and never sends Direct', async () => {
    const post = vi.spyOn(paymentApiClient, 'post').mockResolvedValue({
      success: true,
      message: 'ok',
      data: { transactionId: 'tx-1', paymentMethod: 'Vnpay', amount: 50000, paymentUrl: 'https://pay.example/x', status: 'Pending' },
    } as never);

    for (const method of ['vnpay', 'vietqr', 'bank_card'] as const) {
      const res = await walletService.initiateTopup({ amount: 50000, method, bonusAmount: 0, idempotencyKey: `k-${method}` });
      expect(res.ok).toBe(true);
    }
    const sent = post.mock.calls.map((c) => (c[1] as { paymentMethod: string }).paymentMethod);
    expect(sent).toEqual(['Vnpay', 'Payos', 'Vnpay']);
    expect(sent).not.toContain('Direct');
    const requests = post.mock.calls.map((call) => call[1] as { returnUrl: string; cancelUrl?: string });
    expect(requests[0].returnUrl).toBe(`${window.location.origin}/payment/vnpay-return`);
    expect(requests[1]).toMatchObject({
      returnUrl: `${window.location.origin}/payment/payos-return`,
      cancelUrl: `${window.location.origin}/payment/payos-return?status=CANCELLED`,
    });
    expect(requests[2].returnUrl).toBe(`${window.location.origin}/payment/vnpay-return`);
  });

  it('shows no invented bank account or QR for a topup session', async () => {
    vi.spyOn(paymentApiClient, 'post').mockResolvedValue({
      success: true,
      message: 'ok',
      data: { transactionId: 'tx-2', paymentMethod: 'Payos', amount: 50000, paymentUrl: 'https://pay.example/y', status: 'Pending' },
    } as never);
    const res = await walletService.initiateTopup({ amount: 50000, method: 'vietqr', bonusAmount: 0, idempotencyKey: 'k' });
    expect(res.ok && res.data.qrUrl).toBeFalsy();
    expect(res.ok && res.data.accountNumber).toBeFalsy();
    expect(res.ok && res.data.paymentUrl).toBe('https://pay.example/y');
  });

  it('completeTopup only re-reads the transaction and never posts a topup', async () => {
    const post = vi.spyOn(paymentApiClient, 'post');
    vi.spyOn(paymentApiClient, 'get').mockResolvedValue({
      success: true,
      message: 'ok',
      data: {
        items: [
          {
            id: 'tx-3',
            transactionType: 'Topup',
            amount: 50000,
            balanceBefore: 0,
            balanceAfter: 50000,
            status: 'Pending',
            description: 'Nạp',
            createdAt: '2026-11-11T00:00:00Z',
          },
        ],
        totalCount: 1,
        page: 1,
        pageSize: 20,
        totalPages: 1,
      },
    } as never);

    const pending = await walletService.completeTopup('tx-3');
    expect(pending.ok).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });

  it('sends the PIN when unlocking the wallet', async () => {
    const put = vi.spyOn(paymentApiClient, 'put').mockRejectedValue(new ApiError('PIN sai', 400, undefined, 'INVALID_WALLET_PIN'));
    const res = await walletService.toggleLock(false, '123456');
    expect(put).toHaveBeenCalledWith('/wallet/lock', { lock: false, pin: '123456' });
    expect(res.ok).toBe(false);
    expect(!res.ok && res.error.code).toBe('PIN_INVALID');
  });

  it('maps backend Confirming wallet payment status to pending rather than completed', async () => {
    vi.spyOn(paymentApiClient, 'post').mockResolvedValue({
      success: true,
      message: 'Đang xác nhận',
      data: {
        paymentId: 'pay-confirming-1',
        bookingId: '11111111-2222-3333-4444-555555555555',
        bookingCode: 'RES-20261123-000001',
        amountPaid: 50000,
        remainingBalance: 150000,
        status: 'Confirming',
        paidAt: '2026-11-23T03:00:00Z',
      },
    } as never);

    const res = await walletService.pay({
      amount: 50000,
      orderReferenceId: '11111111-2222-3333-4444-555555555555',
      description: 'Giữ chỗ A-01',
      idempotencyKey: 'idem-confirming',
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.status).toBe('pending');
      expect(res.data.id).toBe('pay-confirming-1');
    }
  });
});
