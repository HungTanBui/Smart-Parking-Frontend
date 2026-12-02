import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  walletService,
  MockWalletService,
  ApiWalletService,
  walletMockEnabled,
  WalletDto,
  PagedWalletTransactionsDto,
  TopupWalletResponseDto,
  WithdrawWalletResponseDto,
  PayBookingWithWalletResponseDto,
} from '../wallet.service';
import { paymentApiClient, ApiError, ApiResponse } from '../apiClient';

describe('wallet service response handling', () => {
  let mock: MockWalletService;
  let service: ApiWalletService;
  const payInput = { pin: '123456', amount: 20000, orderReferenceId: 'a0000000-0000-0000-0000-000000000001', description: 'Parking', idempotencyKey: 'pay' };
  const withdrawInput = { amount: 50000, bankCode: 'MB', bankName: 'MB', accountNumber: '123', accountName: 'Owner', pin: '123456', idempotencyKey: 'withdraw' };
  const transferInput = { amount: 20000, recipientPhone: '0901234567', pin: '123456', idempotencyKey: 'transfer' };

  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_WALLET_MOCK', 'false');
    mock = new MockWalletService();
    service = new ApiWalletService(mock);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    window.history.replaceState({}, '', '/');
    localStorage.clear();
  });

  it('enables the local wallet only in development with an explicit opt in', () => {
    vi.stubEnv('VITE_WALLET_MOCK', 'true');
    expect(walletMockEnabled()).toBe(true);
    vi.stubEnv('DEV', false);
    expect(walletMockEnabled()).toBe(false);
  });

  it('keeps a zero low-balance alert when only the spending limits change', async () => {
    vi.spyOn(service, 'getWallet').mockResolvedValue({ ok: true, data: { ...mock.wallet, lowBalanceThreshold: 0 } } as any);
    const update = vi.spyOn(service, 'apiUpdateSettings').mockRejectedValue(new ApiError('Bad limit', 400));
    await service.setLimits({ perTransaction: 10000, perDay: 50000 });
    expect(update).toHaveBeenCalledWith({ lowBalanceAlertThreshold: 0, pinFreePaymentLimit: 10000, dailySpendingLimit: 50000 });
  });

  const operations = [
    { name: 'wallet retrieval', call: (s: ApiWalletService) => s.getWallet() },
    { name: 'transaction retrieval', call: (s: ApiWalletService) => s.getTransactions() },
    { name: 'topup creation', call: (s: ApiWalletService) => s.initiateTopup({ amount: 50000, method: 'vietqr', idempotencyKey: 'topup' }) },
    { name: 'booking payment', call: (s: ApiWalletService) => s.pay(payInput) },
    { name: 'withdrawal', call: (s: ApiWalletService) => s.withdraw(withdrawInput) },
    { name: 'transfer', call: (s: ApiWalletService) => s.transfer(transferInput) },
    { name: 'wallet locking', call: (s: ApiWalletService) => s.toggleLock(true) },
    { name: 'limit updates', call: (s: ApiWalletService) => s.setLimits({ perTransaction: 10000, perDay: 50000 }) },
    { name: 'alert updates', call: (s: ApiWalletService) => s.setLowBalanceThreshold(10000) },
    { name: 'wallet QR retrieval', call: (s: ApiWalletService) => s.getWalletQr() },
    { name: 'recipient lookup', call: (s: ApiWalletService) => s.lookupRecipient('0901234567') },
    { name: 'QR resolution', call: (s: ApiWalletService) => s.resolveQr('QR') },
  ];

  describe.each(operations)('$name', ({ name, call }) => {
    it.each([
      { success: false, data: null },
      { success: true, data: null },
    ])('reports an unavailable wallet for an unusable response %j', async (response) => {
      vi.spyOn(paymentApiClient, 'get').mockResolvedValue(response as any);
      vi.spyOn(paymentApiClient, 'post').mockResolvedValue(response as any);
      vi.spyOn(paymentApiClient, 'put').mockResolvedValue(response as any);
      expect(await call(service)).toEqual({ ok: false, error: { code: 'NETWORK_ERROR', message: expect.any(String) } });
      expect(mock.wallet.balance).toBe(0);
      expect(mock.transactions).toEqual([]);
    });

    it.each(name === 'booking payment' ? [new Error('offline')] : [new Error('offline'), new ApiError('', 0)])('reports an unavailable wallet when the request fails with %s', async (error) => {
      vi.spyOn(paymentApiClient, 'get').mockRejectedValue(error);
      vi.spyOn(paymentApiClient, 'post').mockRejectedValue(error);
      vi.spyOn(paymentApiClient, 'put').mockRejectedValue(error);
      expect(await call(service)).toEqual({ ok: false, error: { code: 'NETWORK_ERROR', message: expect.any(String) } });
    });

    it.each(['response', 'network'] as const)('uses the development wallet after a failed %s', async (failure) => {
      vi.useFakeTimers();
      vi.stubEnv('VITE_WALLET_MOCK', 'true');
      mock.wallet.balance = 200000;
      mock.wallet.withdrawableBalance = 200000;
      mock.mockPin = '123456';
      for (const method of ['get', 'post', 'put'] as const) {
        const spy = vi.spyOn(paymentApiClient, method);
        if (failure === 'response') spy.mockResolvedValue({ success: false } as any);
        else spy.mockRejectedValue(new Error('offline'));
      }
      const resultPromise = call(service);
      await vi.runAllTimersAsync();
      const result = await resultPromise;
      expect(result).toMatchObject({ ok: true, data: expect.any(Object) });
      if (result.ok && 'balance' in result.data) expect(result.data.balance).toBe(mock.wallet.balance);
      if (result.ok && 'balanceAfter' in result.data) {
        expect(result.data.balanceAfter).toBe(mock.wallet.balance);
        expect(mock.transactions).toContainEqual(result.data);
      }
      if (name === 'transaction retrieval') expect(result).toMatchObject({ data: { items: [], totalCount: 0 } });
      if (name === 'topup creation') expect(result).toMatchObject({ data: { amount: 50000, method: 'vietqr', status: 'pending' } });
      if (name === 'wallet QR retrieval') expect(result).toMatchObject({ data: { walletId: mock.wallet.id, cardNumber: mock.wallet.cardNumber } });
      if (name === 'recipient lookup') expect(result).toMatchObject({ data: { userId: 'usr-recipient-01', maskedPhone: '090****567' } });
      if (name === 'QR resolution') expect(result).toMatchObject({ data: { userId: 'usr-recipient-qr', maskedPhone: '090****888' } });
    });
  });

  it.each([
    ['toggleLock', () => service.toggleLock()],
    ['setLimits', () => service.setLimits({ perTransaction: 1, perDay: 2 })],
    ['setLowBalanceThreshold', () => service.setLowBalanceThreshold(1)],
    ['getWalletQr', () => service.getWalletQr()],
    ['lookupRecipient', () => service.lookupRecipient('0901')],
    ['resolveQr', () => service.resolveQr('QR')],
  ] as const)('preserves server errors from %s', async (_name, call) => {
    for (const method of ['get', 'post', 'put'] as const) vi.spyOn(paymentApiClient, method).mockRejectedValue(new ApiError('Denied', 403));
    expect(await call()).toEqual({ ok: false, error: { code: 'UNKNOWN', message: 'Denied' } });
  });

  it('maps missing wallet fields and preserves explicit zero settings', async () => {
    delete (mock.wallet as Partial<typeof mock.wallet>).hideBalance;
    const get = vi.spyOn(paymentApiClient, 'get').mockResolvedValueOnce({ success: true, data: { id: 'w-1', balance: '12', createdAt: '2026-01-01' } } as any);
    expect(await service.getWallet()).toMatchObject({ ok: true, data: {
      balance: 12, withdrawableBalance: 12, points: 0, lifetimePoints: 0, tier: 'Standard', status: 'active', hasPin: false,
      hideBalance: false, lowBalanceThreshold: 50000, limits: { perTransaction: 1000000, perDay: 5000000 },
    } });
    get.mockResolvedValueOnce({ success: true, data: { id: 'w-2', balance: 0, loyaltyPoints: 7, hasPin: false, lowBalanceAlertThreshold: 0, pinFreePaymentLimit: 0, dailySpendingLimit: 0 } } as any);
    expect(await service.getWallet()).toMatchObject({ ok: true, data: { lifetimePoints: 7, lowBalanceThreshold: 0, limits: { perTransaction: 0, perDay: 0 } } });
  });

  it.each([
    ['topup', 'Topup'], ['withdraw', 'Withdraw'], ['parking_fee', 'Payment'], ['reservation_fee', 'Payment'],
    ['subscription_fee', 'Payment'], ['refund', 'Refund'], ['all', undefined], ['transfer', undefined],
  ] as const)('sends the backend transaction filter for %s', async (type, expected) => {
    const get = vi.spyOn(paymentApiClient, 'get').mockResolvedValue({ success: true, data: { items: [], totalCount: 0, page: 2, pageSize: 3, totalPages: 0 } } as any);
    expect(await service.getTransactions({ type, page: 2, pageSize: 3 })).toEqual({ ok: true, data: { items: [], totalCount: 0, page: 2, pageSize: 3, totalPages: 0 } });
    expect(get).toHaveBeenCalledWith(`/wallet/transactions?page=2&pageSize=3${expected ? `&type=${expected}` : ''}`);
  });

  it.each([{}, { items: {} }])('rejects a transaction page with invalid items %j', async (data) => {
    vi.spyOn(paymentApiClient, 'get').mockResolvedValue({ success: true, data } as any);
    expect(await service.getTransactions()).toMatchObject({ ok: false, error: { code: 'NETWORK_ERROR' } });
  });

  it('maps transaction defaults and optional descriptions without losing payment references', async () => {
    const rows = [
      { transactionType: 'Withdraw', title: 'Rút tiền về tài khoản ngân hàng', amount: -10 },
      { transactionType: 'TransferOut', title: 'Chuyển tiền ví SPACEIN', amount: -10 },
      { transactionType: 'TransferIn', title: 'Nhận tiền ví SPACEIN', amount: 10 },
      { transactionType: 'Payment', title: 'Thanh toán đỗ xe', amount: -10 },
      { transactionType: 'Payment', description: 'đặt trước', title: 'Thanh toán giữ chỗ', amount: -10 },
      { transactionType: 'Adjustment', title: 'Điều chỉnh số dư ví', amount: 10 },
      { title: 'Thanh toán đỗ xe', amount: -10 },
    ];
    vi.spyOn(paymentApiClient, 'get').mockResolvedValue({ success: true, data: { items: rows.map((r, i) => ({
      id: `tx-${i}`, transactionType: r.transactionType, description: r.description, amount: 10, balanceBefore: 0, balanceAfter: 10, paymentId: 'payment', referenceId: 'REF',
    })) } } as any);
    const result = await service.getTransactions();
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('Expected transactions');
    expect(result.data.items.map(t => ({ title: t.title, amount: t.amount, status: t.status, paymentId: t.paymentId }))).toEqual(rows.map(r => ({ title: r.title, amount: r.amount, status: 'pending', paymentId: 'payment' })));
  });

  it.each([undefined, '', '000201EMV', 'https://gateway/qr', 'data:image/png;base64,a'])('uses only displayable gateway QR data %s', async (qrCode) => {
    vi.spyOn(Date, 'now').mockReturnValue(1000);
    vi.spyOn(paymentApiClient, 'post').mockResolvedValue({ success: true, data: { qrCode } } as any);
    const result = await service.initiateTopup({ amount: 50000, method: 'vietqr', bonusAmount: 1000, idempotencyKey: 'topup' });
    expect(result).toMatchObject({ ok: true, data: { id: 'topup-sess-1000', bonusAmount: 1000, paymentUrl: undefined, qrUrl: qrCode?.startsWith('https://') || qrCode?.startsWith('data:image/') ? qrCode : undefined } });
    expect(await service.getTopup('topup-sess-1000')).toEqual(result);
  });

  it('uses the local return origin when creating a QR topup without a browser window', async () => {
    vi.stubGlobal('window', undefined);
    const post = vi.spyOn(paymentApiClient, 'post').mockResolvedValue({ success: true, data: { transactionId: 'server-topup' } } as any);
    expect(await service.initiateTopup({ amount: 50000, method: 'vietqr', idempotencyKey: '' })).toMatchObject({ ok: true, data: { id: 'server-topup', amount: 50000 } });
    expect(post).toHaveBeenCalledWith('/wallet/topup', expect.objectContaining({ returnUrl: 'http://localhost:5173/payment/payos-return', cancelUrl: 'http://localhost:5173/payment/payos-return?status=CANCELLED' }));
  });

  it.each([undefined, 'pending', 'success', 2])('waits for a completed ledger entry when the gateway status is %s', async (status) => {
    const get = vi.spyOn(paymentApiClient, 'get').mockResolvedValueOnce({ data: status === undefined ? undefined : { status } } as any);
    if (status === 'success' || status === 2) get.mockResolvedValueOnce({ data: { items: [{ id: 'session', status: undefined }] } } as any);
    expect(await service.completeTopup('session')).toMatchObject({ ok: false, error: { code: 'UNKNOWN', message: expect.stringContaining('Chưa nhận được') } });
    expect(get).toHaveBeenCalledTimes(status === 'success' || status === 2 ? 2 : 1);
  });

  it.each([{}, { data: {} }, { data: { items: [] } }])('waits when the completed payment has no ledger row %j', async (page) => {
    vi.spyOn(paymentApiClient, 'get').mockResolvedValueOnce({ data: { status: 'Completed' } } as any).mockResolvedValueOnce(page as any);
    expect(await service.completeTopup('missing')).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } });
  });

  it('uses a generated booking code and supplied title when the payment response omits them', async () => {
    vi.spyOn(paymentApiClient, 'post').mockResolvedValue({ success: true, data: { paymentId: 'ab-cd', amountPaid: 20, remainingBalance: 30 } } as any);
    expect(await service.pay({ ...payInput, title: 'Reservation' })).toMatchObject({ ok: true, data: { code: 'WAL-PAY-abcd', title: 'Reservation', status: 'completed', amount: -20, balanceAfter: 30 } });
    expect(mock.wallet.balance).toBe(0);
  });

  it.each([
    ['số dư thấp', 'INSUFFICIENT_BALANCE'], ['không đủ', 'INSUFFICIENT_BALANCE'], ['đã khóa', 'WALLET_LOCKED'], ['', 'UNKNOWN'],
  ])('classifies booking errors from the message %s', async (message, code) => {
    vi.spyOn(paymentApiClient, 'post').mockRejectedValue(new ApiError(message, 400));
    expect(await service.pay(payInput)).toEqual({ ok: false, error: { code, message } });
  });

  describe.each(['withdraw', 'transfer'] as const)('%s errors', (method) => {
    it.each([
      ['số dư thấp', undefined, 'INSUFFICIENT_BALANCE'], ['không đủ', undefined, 'INSUFFICIENT_BALANCE'],
      ['Denied', 'WALLET_LOCKED', 'WALLET_LOCKED'], ['đã khóa', undefined, 'WALLET_LOCKED'],
      ['Denied', 'INVALID_WALLET_PIN', 'PIN_INVALID'], ['pin sai', undefined, 'PIN_INVALID'], ['', undefined, 'UNKNOWN'],
    ])('classifies the server message %s and code %s', async (message, backendCode, code) => {
      vi.spyOn(paymentApiClient, 'post').mockRejectedValue(new ApiError(message, 400, undefined, backendCode));
      const result = method === 'withdraw' ? await service.withdraw(withdrawInput) : await service.transfer(transferInput);
      expect(result).toEqual({ ok: false, error: { code, message } });
      expect(mock.transactions).toEqual([]);
    });
  });

  it('uses the transfer note as the transaction description', async () => {
    vi.spyOn(paymentApiClient, 'post').mockResolvedValue({ success: true, data: { transactionId: 'transfer-1', amount: 20, remainingBalance: 30 } } as any);
    expect(await service.transfer({ ...transferInput, note: 'Lunch' })).toMatchObject({ ok: true, data: { description: 'Lunch', amount: -20 } });
  });

  it('maps an alert update and uses default limits when local settings are absent', async () => {
    delete (mock.wallet as Partial<typeof mock.wallet>).limits;
    const put = vi.spyOn(paymentApiClient, 'put').mockResolvedValue({ success: true, data: { id: 'w', balance: 0, lowBalanceAlertThreshold: 12 } } as any);
    expect(await service.setLowBalanceThreshold(12)).toMatchObject({ ok: true, data: { lowBalanceThreshold: 12 } });
    expect(put).toHaveBeenCalledWith('/wallet/settings', { lowBalanceAlertThreshold: 12, pinFreePaymentLimit: 1000000, dailySpendingLimit: 5000000 });
  });

  it('returns the recipient data supplied by the backend', async () => {
    const data = { userId: 'user', fullName: 'Owner', maskedPhone: '090****567', isWalletActive: false };
    vi.spyOn(paymentApiClient, 'get').mockResolvedValue({ success: true, data } as any);
    expect(await service.lookupRecipient('0901234567')).toEqual({ ok: true, data });
  });

  it.each([{ success: false }, { success: true }, { success: true, data: {} }, { success: true, data: { items: [] } }])('returns no point history for an empty response %j', async (response) => {
    vi.spyOn(paymentApiClient, 'get').mockResolvedValue(response as any);
    expect(await service.getPointHistory()).toEqual([]);
  });

  it('retains the reference on a point transaction', async () => {
    vi.spyOn(paymentApiClient, 'get').mockResolvedValue({ success: true, data: { items: [{ id: 'point', transactionType: 'Earn', pointsDelta: 1, balanceAfter: 2, referenceId: 'booking' }] } } as any);
    expect(await service.getPointHistory()).toEqual([expect.objectContaining({ id: 'point', referenceId: 'booking', points: 1, balanceAfter: 2 })]);
  });

  it('reports redemption failure when its response omits data or the request fails', async () => {
    const post = vi.spyOn(paymentApiClient, 'post').mockResolvedValueOnce({ success: true } as any);
    expect(await service.redeemPoints(1)).toEqual({ ok: false, error: { code: 'UNKNOWN', message: 'Quy đổi điểm thất bại.' } });
    post.mockRejectedValueOnce(new ApiError('offline', 503));
    expect(await service.redeemPoints(1)).toEqual({ ok: false, error: { code: 'NETWORK_ERROR', message: 'offline' } });
  });

  it('uses local loyalty data and clears pending sessions on reset', async () => {
    vi.useFakeTimers();
    vi.stubEnv('VITE_WALLET_MOCK', 'true');
    const history = service.getPointHistory();
    await vi.runAllTimersAsync();
    expect(await history).toEqual(mock.pointHistory);
    const redeem = service.redeemPoints(100);
    await vi.runAllTimersAsync();
    expect(await redeem).toMatchObject({ ok: true, data: { redeemedPoints: 100, addedBonus: 10000, newBalance: 10000 } });
    const reward = service.redeemReward({ id: 'park', title: 'Parking', points: 10 });
    await vi.runAllTimersAsync();
    expect(await reward).toMatchObject({ ok: true, data: { newPoints: 1140, voucherCode: expect.stringMatching(/^SP-PARK-/) } });
    vi.spyOn(paymentApiClient, 'post').mockResolvedValue({ success: true, data: { transactionId: 'pending' } } as any);
    expect((await service.initiateTopup({ amount: 50000, method: 'vietqr', idempotencyKey: 'new' })).ok).toBe(true);
    await service.resetMock();
    const session = service.getTopup('pending');
    await vi.runAllTimersAsync();
    expect(await session).toMatchObject({ ok: false });
    expect(mock.transactions).toEqual([]);
  });
});

describe('local wallet persistence and validation', () => {
  let mock: MockWalletService;
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers();
    localStorage.clear();
    mock = new MockWalletService();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.useRealTimers();
    window.history.replaceState({}, '', '/');
    localStorage.clear();
  });
  async function finish<T>(promise: Promise<T>): Promise<T> {
    await vi.runAllTimersAsync();
    return promise;
  }

  it('loads saved wallet data, transactions, history, and idempotent payments', () => {
    mock.wallet.balance = 42;
    mock.pointHistory = [];
    mock.idempotencyStore.set('payment', { id: 'paid' });
    mock.saveToStorage();
    const restored = new MockWalletService();
    expect(restored.wallet.balance).toBe(42);
    expect(restored.transactions).toEqual([]);
    expect(restored.pointHistory).toEqual([]);
    expect(restored.idempotencyStore.get('payment')).toEqual({ id: 'paid' });
  });

  it.each(['{', '{}', '{"wallet":{},"transactions":{}}'])('ignores invalid persisted wallet data %s', (saved) => {
    localStorage.setItem('spacein_wallet_storage_v4', saved);
    const restored = new MockWalletService();
    expect(restored.wallet.balance).toBe(0);
    expect(restored.transactions).toEqual([]);
  });

  it('retains initial point history when older saved data omits it', () => {
    localStorage.setItem('spacein_wallet_storage_v4', JSON.stringify({ wallet: mock.wallet, transactions: [] }));
    expect(new MockWalletService().pointHistory).toEqual(mock.pointHistory);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    expect(() => mock.saveToStorage()).not.toThrow();
    expect(mock.wallet.balance).toBe(0);
  });

  it('works without browser storage or a browser window', async () => {
    vi.stubGlobal('window', undefined);
    const serverMock = new MockWalletService();
    expect(() => serverMock.saveToStorage()).not.toThrow();
    const payment = await finish(serverMock.pay({ amount: 0, description: '', orderReferenceId: '', idempotencyKey: '' }));
    expect(payment).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } });
    await serverMock.resetMock();
    serverMock.clearLocalData();
    expect(serverMock.transactions).toEqual([]);
    expect(serverMock.mockPin).toBeNull();
  });

  it('rejects withdrawals and PIN changes when the PIN is missing or incorrect', async () => {
    const input = { amount: 1, bankName: 'MB', bankAccountNumber: '1', bankAccountHolder: 'A', pin: '123456' };
    await expect(mock.apiWithdraw(input)).rejects.toThrow('Mã PIN');
    await expect(mock.apiChangePin({ oldPin: '1', newPin: '2', confirmNewPin: '2' })).rejects.toThrow('Mã PIN cũ');
    mock.mockPin = '123456';
    await expect(mock.apiWithdraw({ ...input, pin: 'bad' })).rejects.toThrow('Mã PIN');
    await expect(mock.apiWithdraw(input)).rejects.toThrow('Số dư');
    await expect(mock.apiChangePin({ oldPin: 'bad', newPin: '2', confirmNewPin: '2' })).rejects.toThrow('Mã PIN cũ');
    expect(mock.wallet.balance).toBe(0);
  });

  it('rejects locked payments, withdrawals, and transfers without changing the balance', async () => {
    mock.wallet.status = 'locked';
    const input = { amount: 50000, pin: '123456', idempotencyKey: '', description: '', orderReferenceId: '', bankCode: 'MB', bankName: 'MB', accountNumber: '1', accountName: 'A', recipientPhone: '0901' };
    for (const method of ['pay', 'withdraw', 'transfer'] as const) {
      expect(await finish(mock[method](input))).toMatchObject({ ok: false, error: { code: 'WALLET_LOCKED' } });
    }
    expect(mock.wallet.balance).toBe(0);
    expect(await mock.apiGetWallet()).toMatchObject({ data: { status: 'Locked' } });
    expect(await mock.apiUpdateSettings({ lowBalanceAlertThreshold: 1, pinFreePaymentLimit: 2, dailySpendingLimit: 3 })).toMatchObject({ data: { status: 'Locked' } });
  });

  it('rejects transfers with missing PINs, wrong PINs, and insufficient funds', async () => {
    const input = { amount: 10000, recipientPhone: '0901', pin: '123456', idempotencyKey: '' };
    expect(await finish(mock.transfer(input))).toMatchObject({ ok: false, error: { code: 'PIN_INVALID' } });
    mock.mockPin = 'other';
    expect(await finish(mock.transfer(input))).toMatchObject({ ok: false, error: { code: 'PIN_INVALID' } });
    mock.mockPin = '123456';
    expect(await finish(mock.transfer(input))).toMatchObject({ ok: false, error: { code: 'INSUFFICIENT_BALANCE' } });
    const failed = mock.apiTransfer({ amount: 10000, pin: 'bad' });
    const assertion = expect(failed).rejects.toThrow('Mã PIN');
    await vi.runAllTimersAsync();
    await assertion;
    expect(mock.wallet.balance).toBe(0);
  });

  it('uses the default transfer phone and the requested receiver identifier', async () => {
    mock.mockPin = '123456';
    mock.wallet.balance = 100000;
    const result = await finish(mock.apiTransfer({ amount: 10000, receiverUserId: 'receiver', pin: '123456' }));
    expect(result.data).toMatchObject({ receiverUserId: 'receiver', amount: 10000, remainingBalance: 90000 });
    expect(mock.transactions[0].title).toBe('Chuyển tiền đến 0900000000');
    const named = await finish(mock.transfer({ amount: 10000, recipientPhone: '0901', recipientName: 'An', pin: '123456', idempotencyKey: '' }));
    expect(named).toMatchObject({ ok: true, data: { title: 'Chuyển tiền đến An', description: 'Chuyển tiền đến An (0901)' } });
  });

  it('rejects invalid amounts and returns the original payment for a repeated key', async () => {
    const input = { amount: 0, orderReferenceId: 'booking', description: 'Parking', idempotencyKey: 'same' };
    expect(await finish(mock.pay(input))).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } });
    expect(await finish(mock.pay({ ...input, amount: 1 }))).toMatchObject({ ok: false, error: { code: 'INSUFFICIENT_BALANCE', details: { required: 1, available: 0, missing: 1 } } });
    mock.wallet.balance = 100;
    expect(await finish(mock.pay({ ...input, amount: 10 }))).toMatchObject({ ok: false, error: { code: 'PIN_REQUIRED' } });
    await mock.apiSetPin({ pin: '012345', confirmPin: '012345' });
    const first = await finish(mock.pay({ ...input, amount: 10, pin: '012345', title: 'Parking fee' }));
    expect(await finish(mock.pay({ ...input, amount: 10 }))).toEqual(first);
    expect(mock.wallet.balance).toBe(90);
    expect(mock.transactions).toHaveLength(1);
    expect(await finish(mock.getTransactionById(mock.transactions[0].code))).toEqual(first);
    expect(await finish(mock.refund(mock.transactions[0].code, 'Cancelled'))).toMatchObject({ ok: true, data: { amount: 10, balanceAfter: 100 } });
  });

  it.each(['topup', 'pay'] as const)('reports the requested simulated %s failure', async (method) => {
    window.history.replaceState({}, '', `/?mockFail=${method}`);
    const result = method === 'topup'
      ? await finish(mock.initiateTopup({ amount: 10000, method: 'vietqr', idempotencyKey: '' }))
      : await finish(mock.pay({ amount: 1, orderReferenceId: '', description: '', idempotencyKey: '' }));
    expect(result).toMatchObject({ ok: false, error: { code: 'NETWORK_ERROR', message: expect.stringContaining('mô phỏng') } });
    expect(mock.sessions.size).toBe(0);
    expect(mock.transactions).toEqual([]);
  });

  it.each([
    ['vnpay', 'VNPAY', 'Cổng thanh toán VNPay'], ['bank_card', 'Thẻ ngân hàng', 'Thẻ ghi nợ'],
  ] as const)('credits a %s topup once and returns its stored transaction', async (method, label, paymentMethod) => {
    const session = await finish(mock.initiateTopup({ amount: 10000, method, idempotencyKey: '' }));
    expect(session.ok).toBe(true);
    if (!session.ok) throw new Error('Expected a session');
    const first = await finish(mock.completeTopup(session.data.id));
    expect(first).toMatchObject({ ok: true, data: { amount: 10000, description: `Nạp tiền từ ngân hàng qua ${label}`, paymentMethod } });
    expect(await finish(mock.completeTopup(session.data.id))).toEqual(first);
    expect(mock.wallet.balance).toBe(10000);
    expect(mock.transactions).toHaveLength(1);
  });

  it('toggles a wallet in both directions and honors explicit unlock requests', async () => {
    expect(await finish(mock.apiToggleLock())).toMatchObject({ data: { status: 'Locked' } });
    expect(await finish(mock.apiToggleLock())).toMatchObject({ data: { status: 'Active' } });
    expect(await finish(mock.apiToggleLock({ lock: false }))).toMatchObject({ data: { status: 'Active' } });
    expect(await mock.apiUpdateSettings({ lowBalanceAlertThreshold: 1, pinFreePaymentLimit: 2, dailySpendingLimit: 3 })).toMatchObject({ data: { status: 'Active' } });
  });

  it('rejects point and reward redemptions above the available points', async () => {
    expect(await finish(mock.redeemPoints(mock.wallet.points + 1))).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } });
    expect(await finish(mock.redeemReward({ id: 'park', title: 'Parking', points: mock.wallet.points + 1 }))).toMatchObject({ ok: false, error: { code: 'UNKNOWN' } });
    expect(mock.wallet.points).toBe(1250);
  });

  it('searches every displayed transaction field and applies dates, types, and pagination', async () => {
    const tx = { id: 'id', code: 'code', type: 'topup' as const, status: 'completed' as const, idempotencyKey: '', title: 'title', description: 'description', amount: 1, balanceAfter: 1, timestamp: '2026-01-02T00:00:00Z' };
    mock.transactions = [tx, { ...tx, id: 'older', timestamp: '2025-01-01T00:00:00Z', type: 'withdraw' }, { ...tx, id: 'newer', timestamp: '2027-01-01T00:00:00Z', lotName: 'Lot', plateNumber: '51H12345' }];
    for (const q of ['code', 'title', 'description', 'Lot', '51H12345', 'missing', ' ']) {
      const result = await finish(mock.getTransactions({ q }));
      const ids = q === 'missing' ? [] : q === 'Lot' || q === '51H12345' ? ['newer'] : ['newer', 'id', 'older'];
      expect(result).toMatchObject({ ok: true, data: { items: ids.map(id => expect.objectContaining({ id })), page: 1, pageSize: 10 } });
    }
    expect(await finish(mock.getTransactions({ type: 'all', from: '2026-01-01', to: '2026-12-31', page: 0, pageSize: 0 }))).toMatchObject({ ok: true, data: { items: [tx], totalCount: 1 } });
    expect(await finish(mock.getTransactions({ type: 'withdraw', page: 1, pageSize: 1 }))).toMatchObject({ ok: true, data: { items: [expect.objectContaining({ id: 'older' })] } });
  });

  it.each(['apiSetPin', 'apiChangePin', 'apiForgotPin', 'apiResetPin'] as const)('falls back to the local PIN operation %s only for transport failures', async (method) => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_WALLET_MOCK', 'true');
    mock.mockPin = 'old';
    const service = new ApiWalletService(mock);
    const call = () => {
      if (method === 'apiSetPin') return service.apiSetPin({ pin: 'new', confirmPin: 'new' });
      if (method === 'apiChangePin') return service.apiChangePin({ oldPin: 'old', newPin: 'new', confirmNewPin: 'new' });
      if (method === 'apiForgotPin') return service.apiForgotPin({ channel: 'sms' });
      return service.apiResetPin({ otp: '123456', newPin: 'new', confirmNewPin: 'new' });
    };
    const post = vi.spyOn(paymentApiClient, 'post').mockRejectedValue(new ApiError('offline', 0));
    const put = vi.spyOn(paymentApiClient, 'put').mockRejectedValue(new ApiError('offline', 0));
    expect(await call()).toMatchObject({ success: true });
    if (method !== 'apiForgotPin') expect(mock.mockPin).toBe('new');
    else expect(await call()).toMatchObject({ data: { channel: 'sms', expiresInSeconds: 300 } });
    vi.stubEnv('VITE_WALLET_MOCK', 'false');
    await expect(call()).rejects.toThrow('offline');
    post.mockRejectedValue(new ApiError('Denied', 403));
    put.mockRejectedValue(new ApiError('Denied', 403));
    await expect(call()).rejects.toThrow('Denied');
  });

  it('completes a development topup and delegates local transaction lookup and refunds', async () => {
    vi.stubEnv('DEV', true);
    vi.stubEnv('VITE_WALLET_MOCK', 'true');
    const service = new ApiWalletService(mock);
    const session = await finish(mock.initiateTopup({ amount: 50000, method: 'vietqr', idempotencyKey: '' }));
    if (!session.ok) throw new Error('Expected session');
    const result = await finish(service.completeTopup(session.data.id));
    expect(result).toMatchObject({ ok: true, data: { amount: 50000, balanceAfter: 50000 } });
    expect(await finish(service.getTopup(session.data.id))).toMatchObject({ ok: true, data: { status: 'completed' } });
    expect(await finish(service.getTransactionById(mock.transactions[0].id))).toEqual(result);
    expect(await finish(service.refund(mock.transactions[0].id, 'cancel'))).toMatchObject({ ok: true, data: { type: 'refund', amount: 50000 } });
  });
});

describe('wallet.service API integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('apiGetWallet', () => {
    it('should call paymentApiClient.get with /wallet', async () => {
      const mockDto: WalletDto = {
        id: 'wal-123',
        balance: 500000,
        currency: 'VND',
        status: 'Active',
        hasPin: true,
        lowBalanceAlertThreshold: 50000,
        pinFreePaymentLimit: 1000000,
        dailySpendingLimit: 5000000,
        todaySpent: 0,
        isLowBalance: false,
        createdAt: '2026-11-05T00:00:00Z',
      };
      const mockResponse: ApiResponse<WalletDto> = {
        success: true,
        message: 'Lấy thông tin ví thành công.',
        data: mockDto,
      };

      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue(mockResponse as any);

      const res = await walletService.apiGetWallet();

      expect(getSpy).toHaveBeenCalledWith('/wallet');
      expect(res.success).toBe(true);
      expect(res.data?.balance).toBe(500000);
      expect(res.data?.currency).toBe('VND');
    });
  });

  describe('apiGetTransactions', () => {
    it('should call paymentApiClient.get with query parameters', async () => {
      const mockPaged: PagedWalletTransactionsDto = {
        items: [
          {
            id: 'tx-1',
            transactionType: 'Topup',
            amount: 200000,
            balanceBefore: 0,
            balanceAfter: 200000,
            status: 'Completed',
            description: 'Nạp tiền VNPay',
            createdAt: '2026-11-05T01:00:00Z',
          },
        ],
        totalCount: 1,
        page: 1,
        pageSize: 10,
        totalPages: 1,
      };

      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: mockPaged,
      } as any);

      const res = await walletService.apiGetTransactions(1, 10, 'Topup');

      expect(getSpy).toHaveBeenCalledWith('/wallet/transactions?page=1&pageSize=10&type=Topup');
      expect(res.data?.items.length).toBe(1);
    });
  });

  describe('apiTopup', () => {
    it('should call paymentApiClient.post with /wallet/topup', async () => {
      const mockResponse: ApiResponse<TopupWalletResponseDto> = {
        success: true,
        message: 'Nạp tiền thành công.',
        data: {
          transactionId: 'topup-tx-123',
          paymentMethod: 'Vnpay',
          amount: 200000,
          paymentUrl: 'https://sandbox.vnpayment.vn/test',
          status: 'Pending',
        },
      };

      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue(mockResponse as any);

      const res = await walletService.apiTopup({
        amount: 200000,
        paymentMethod: 'Vnpay',
        description: 'Nạp ví',
      });

      expect(postSpy).toHaveBeenCalledWith('/wallet/topup', {
        amount: 200000,
        paymentMethod: 'Vnpay',
        description: 'Nạp ví',
      });
      expect(res.data?.paymentUrl).toBe('https://sandbox.vnpayment.vn/test');
    });
  });

  describe('apiWithdraw', () => {
    it('should call paymentApiClient.post with /wallet/withdraw', async () => {
      const mockResponse: ApiResponse<WithdrawWalletResponseDto> = {
        success: true,
        message: 'Rút tiền thành công.',
        data: {
          transactionId: 'wd-tx-999',
          amount: 100000,
          remainingBalance: 400000,
          bankName: 'MBBank',
          bankAccountNumber: '0987654321',
          bankAccountHolder: 'NGUYEN VAN A',
          status: 'Completed',
          createdAt: '2026-11-05T02:00:00Z',
        },
      };

      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue(mockResponse as any);

      const res = await walletService.apiWithdraw({
        amount: 100000,
        bankName: 'MBBank',
        bankAccountNumber: '0987654321',
        bankAccountHolder: 'NGUYEN VAN A',
        pin: '123456',
      });

      expect(postSpy).toHaveBeenCalledWith('/wallet/withdraw', {
        amount: 100000,
        bankName: 'MBBank',
        bankAccountNumber: '0987654321',
        bankAccountHolder: 'NGUYEN VAN A',
        pin: '123456',
      });
      expect(res.data?.remainingBalance).toBe(400000);
    });
  });

  describe('apiPayBooking', () => {
    it('should call paymentApiClient.post with /wallet/pay-booking', async () => {
      const mockResponse: ApiResponse<PayBookingWithWalletResponseDto> = {
        success: true,
        message: 'Thanh toán thành công.',
        data: {
          paymentId: 'pay-uuid-1',
          bookingId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
          bookingCode: 'BOOK-A12',
          amountPaid: 30000,
          remainingBalance: 470000,
          status: 'Completed',
          paidAt: '2026-11-05T03:00:00Z',
        },
      };

      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue(mockResponse as any);

      const res = await walletService.apiPayBooking({
        bookingId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        note: 'Giữ chỗ ô A12',
      });

      expect(postSpy).toHaveBeenCalledWith('/wallet/pay-booking', {
        bookingId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        note: 'Giữ chỗ ô A12',
      });
      expect(res.data?.bookingCode).toBe('BOOK-A12');
    });
  });

  describe('Domain Methods integration with Backend mapping', () => {
    it('getWallet maps Backend WalletDto to domain WalletInfo', async () => {
      vi.spyOn(paymentApiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: {
          id: 'wal-be-777',
          balance: 350000,
          currency: 'VND',
          status: 'Active',
          createdAt: '2026-11-05T04:00:00Z',
        },
      } as any);

      const res = await walletService.getWallet();

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data.id).toBe('wal-be-777');
        expect(res.data.balance).toBe(350000);
        expect(res.data.status).toBe('active');
        expect(res.data.cardNumber).toContain('8899');
      }
    });

    it('getTransactions maps Backend PagedWalletTransactionsDto correctly', async () => {
      vi.spyOn(paymentApiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: {
          items: [
            {
              id: 'tx-topup-1',
              transactionType: 'Topup',
              amount: 200000,
              balanceBefore: 150000,
              balanceAfter: 350000,
              status: 'Completed',
              description: 'Nạp tiền vào ví',
              createdAt: '2026-11-05T05:00:00Z',
            },
            {
              id: 'tx-pay-2',
              transactionType: 'Payment',
              amount: 50000,
              balanceBefore: 350000,
              balanceAfter: 300000,
              status: 'Completed',
              description: 'Thanh toán giữ chỗ',
              createdAt: '2026-11-05T05:30:00Z',
            },
            {
              id: 'tx-adjustment-3',
              transactionType: 'Adjustment',
              amount: 300000,
              balanceBefore: 300000,
              balanceAfter: 0,
              status: 'Completed',
              description: 'Điều chỉnh số dư ví theo yêu cầu người dùng',
              createdAt: '2026-11-05T06:00:00Z',
            },
          ],
          totalCount: 3,
          page: 1,
          pageSize: 20,
          totalPages: 1,
        },
      } as any);

      const res = await walletService.getTransactions();

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data.items.length).toBe(3);
        // Topup amount is positive
        expect(res.data.items[0].type).toBe('topup');
        expect(res.data.items[0].amount).toBe(200000);
        // Payment amount is negative
        expect(res.data.items[1].type).toBe('reservation_fee');
        expect(res.data.items[1].amount).toBe(-50000);
        expect(res.data.items[2].type).toBe('adjustment');
        expect(res.data.items[2].title).toBe('Điều chỉnh số dư ví');
        expect(res.data.items[2].amount).toBe(-300000);
      }
    });

    it('initiateTopup creates session with paymentUrl returned from Backend', async () => {
      vi.spyOn(paymentApiClient, 'post').mockResolvedValue({
        success: true,
        message: 'OK',
        data: {
          transactionId: 'topup-sess-99',
          paymentMethod: 'Vnpay',
          amount: 200000,
          paymentUrl: 'https://sandbox.vnpayment.vn/redirect-test',
          status: 'Pending',
        },
      } as any);

      const res = await walletService.initiateTopup({
        amount: 200000,
        method: 'vnpay',
        idempotencyKey: 'idem-1',
      });

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data.id).toBe('topup-sess-99');
        expect(res.data.paymentUrl).toBe('https://sandbox.vnpayment.vn/redirect-test');
      }
    });

    it('pay with Guid booking ID calls backend pay-booking and updates balance', async () => {
      const bookingGuid = 'a0000000-0000-0000-0000-000000000001';
      vi.spyOn(paymentApiClient, 'post').mockResolvedValue({
        success: true,
        message: 'OK',
        data: {
          paymentId: 'pay-res-1',
          bookingId: bookingGuid,
          bookingCode: 'RES-A1-001',
          amountPaid: 30000,
          remainingBalance: 270000,
          status: 'Completed',
          paidAt: '2026-11-05T06:00:00Z',
        },
      } as any);

      const res = await walletService.pay({
        amount: 30000,
        orderReferenceId: bookingGuid,
        description: 'Thanh toán đặt chỗ A1',
        idempotencyKey: 'pay-idem-1',
      });

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data.balanceAfter).toBe(270000);
        expect(res.data.amount).toBe(-30000);
      }
    });

    it('withdraw calls backend withdraw and returns transaction', async () => {
      vi.spyOn(paymentApiClient, 'post').mockResolvedValue({
        success: true,
        message: 'OK',
        data: {
          transactionId: 'wd-res-1',
          amount: 50000,
          remainingBalance: 220000,
          bankName: 'MBBank',
          bankAccountNumber: '0987654321',
          bankAccountHolder: 'NGUYEN VAN A',
          status: 'Completed',
          createdAt: '2026-11-05T06:30:00Z',
        },
      } as any);

      const res = await walletService.withdraw({
        amount: 50000,
        bankCode: 'MB',
        bankName: 'MBBank',
        accountNumber: '0987654321',
        accountName: 'NGUYEN VAN A',
        pin: '123456',
        idempotencyKey: 'wd-idem-1',
      });

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data.amount).toBe(-50000);
        expect(res.data.balanceAfter).toBe(220000);
      }
    });
  });

  describe('additional direct API methods & error paths', () => {
    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    });

    it('apiTransfer, apiGetWalletQr, apiLookupRecipient, apiResolveQr call expected endpoints', async () => {
      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue({
        success: true,
        message: 'OK',
        data: { transactionId: 'tr-1' },
      } as any);
      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: { walletId: 'w1' },
      } as any);

      await walletService.apiTransfer({ receiverPhone: '0901234567', amount: 20000, pin: '123456', note: 'hi' });
      expect(postSpy).toHaveBeenCalledWith('/wallet/transfer', {
        receiverPhone: '0901234567',
        amount: 20000,
        pin: '123456',
        note: 'hi',
      });

      await walletService.apiGetWalletQr();
      expect(getSpy).toHaveBeenCalledWith('/wallet/qr');

      await walletService.apiLookupRecipient('0901 234');
      expect(getSpy).toHaveBeenCalledWith('/wallet/recipient?phone=0901%20234');

      await walletService.apiResolveQr('QR_PAYLOAD');
      expect(postSpy).toHaveBeenCalledWith('/wallet/resolve-qr', { qrData: 'QR_PAYLOAD' });
    });

    it('apiToggleLock, apiUpdateSettings, apiSetPin, apiChangePin, apiForgotPin, apiResetPin handle success and errors', async () => {
      const putSpy = vi.spyOn(paymentApiClient, 'put').mockResolvedValue({ success: true, message: 'OK', data: {} } as any);
      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue({ success: true, message: 'OK', data: {} } as any);

      await walletService.apiToggleLock({ lock: true, pin: '123456' });
      expect(putSpy).toHaveBeenCalledWith('/wallet/lock', { lock: true, pin: '123456' });

      await walletService.apiUpdateSettings({
        lowBalanceAlertThreshold: 100000,
        pinFreePaymentLimit: 500000,
        dailySpendingLimit: 3000000,
      });
      expect(putSpy).toHaveBeenCalledWith('/wallet/settings', {
        lowBalanceAlertThreshold: 100000,
        pinFreePaymentLimit: 500000,
        dailySpendingLimit: 3000000,
      });

      await walletService.apiSetPin({ pin: '123456', confirmPin: '123456' });
      expect(postSpy).toHaveBeenCalledWith('/wallet/pin', { pin: '123456', confirmPin: '123456' });

      await walletService.apiChangePin({ oldPin: '123456', newPin: '654321', confirmNewPin: '654321' });
      expect(putSpy).toHaveBeenCalledWith('/wallet/pin', { oldPin: '123456', newPin: '654321', confirmNewPin: '654321' });

      await walletService.apiForgotPin({ channel: 'email' });
      expect(postSpy).toHaveBeenCalledWith('/wallet/pin/forgot', { channel: 'email' });

      await walletService.apiResetPin({ otp: '123456', newPin: '654321', confirmNewPin: '654321' });
      expect(putSpy).toHaveBeenCalledWith('/wallet/pin/reset', { otp: '123456', newPin: '654321', confirmNewPin: '654321' });

      vi.stubEnv('VITE_WALLET_MOCK', 'false');
      postSpy.mockRejectedValueOnce(new ApiError('PIN không hợp lệ', 400));
      await expect(walletService.apiSetPin({ pin: '123456', confirmPin: '123456' })).rejects.toThrow('PIN không hợp lệ');

      putSpy.mockRejectedValueOnce(new Error('Network down'));
      await expect(walletService.apiChangePin({ oldPin: '1', newPin: '2', confirmNewPin: '2' })).rejects.toThrow('Network down');

      postSpy.mockRejectedValueOnce(new ApiError('Too many requests', 429));
      await expect(walletService.apiForgotPin({ channel: 'email' })).rejects.toThrow('Too many requests');

      putSpy.mockRejectedValueOnce(new ApiError('OTP sai', 400));
      await expect(walletService.apiResetPin({ otp: '000000', newPin: '1', confirmNewPin: '1' })).rejects.toThrow('OTP sai');
    });

    it('getWallet maps locked status, loyalty fields, and handles empty/error responses', async () => {
      vi.stubEnv('VITE_WALLET_MOCK', 'false');
      const getSpy = vi.spyOn(paymentApiClient, 'get');

      getSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          id: 'w-locked',
          balance: 100000,
          currency: 'VND',
          status: 'Locked',
          hasPin: true,
          lowBalanceAlertThreshold: 20000,
          pinFreePaymentLimit: 300000,
          dailySpendingLimit: 2000000,
          todaySpent: 0,
          isLowBalance: false,
          createdAt: '2026-11-01T00:00:00Z',
          loyaltyPoints: 1500,
          lifetimeLoyaltyPoints: 2500,
          loyaltyTier: 'Gold',
        },
      } as any);

      const lockedRes = await walletService.getWallet();
      expect(lockedRes.ok).toBe(true);
      if (lockedRes.ok) {
        expect(lockedRes.data.status).toBe('locked');
        expect(lockedRes.data.points).toBe(1500);
        expect(lockedRes.data.lifetimePoints).toBe(2500);
        expect(lockedRes.data.tier).toBe('Gold');
      }

      getSpy.mockResolvedValueOnce({ success: false, message: 'Fail', data: null } as any);
      const failRes = await walletService.getWallet();
      expect(failRes.ok).toBe(false);
      if (!failRes.ok) expect(failRes.error.code).toBe('NETWORK_ERROR');

      getSpy.mockRejectedValueOnce(new ApiError('Máy chủ bảo trì', 503));
      const apiErrRes = await walletService.getWallet();
      expect(apiErrRes.ok).toBe(false);
      if (!apiErrRes.ok) expect(apiErrRes.error.message).toBe('Máy chủ bảo trì');
    });

    it('getTransactions maps all transaction types, query filters, and handles failures', async () => {
      vi.stubEnv('VITE_WALLET_MOCK', 'false');
      const getSpy = vi.spyOn(paymentApiClient, 'get');

      getSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          items: [
            {
              id: 'tx-wd',
              transactionType: 'Withdraw',
              amount: 50000,
              balanceBefore: 200000,
              balanceAfter: 150000,
              status: 'Pending',
              description: 'Rút tiền',
              bankName: 'VCB',
              bankAccountNumber: '1234',
              referenceId: 'WAL-WD-1',
              createdAt: '2026-11-05T01:00:00Z',
            },
            {
              id: 'tx-tout',
              transactionType: 'TransferOut',
              amount: 20000,
              balanceBefore: 150000,
              balanceAfter: 130000,
              status: 'Completed',
              description: 'Chuyển tiền đến Nguyễn Văn B - cafe',
              createdAt: '2026-11-05T02:00:00Z',
            },
            {
              id: 'tx-tin',
              transactionType: 'TransferIn',
              amount: 30000,
              balanceBefore: 130000,
              balanceAfter: 160000,
              status: 'Completed',
              description: 'Nhận tiền từ Trần Văn C - trả nợ',
              createdAt: '2026-11-05T03:00:00Z',
            },
            {
              id: 'tx-ref',
              transactionType: 'Refund',
              amount: 40000,
              balanceBefore: 160000,
              balanceAfter: 200000,
              status: 'Completed',
              description: 'Hoàn tiền',
              createdAt: '2026-11-05T04:00:00Z',
            },
            {
              id: 'tx-park',
              transactionType: 'Payment',
              amount: 25000,
              balanceBefore: 200000,
              balanceAfter: 175000,
              status: 'Completed',
              description: 'Thanh toán phiên đỗ xe',
              paymentId: 'pay-99',
              createdAt: '2026-11-05T05:00:00Z',
            },
            {
              id: 'tx-other',
              transactionType: 'UnknownType',
              amount: 10000,
              balanceBefore: 175000,
              balanceAfter: 165000,
              status: 'Completed',
              description: 'Khác',
              createdAt: '2026-11-05T06:00:00Z',
            },
          ],
          totalCount: 6,
          page: 2,
          pageSize: 10,
          totalPages: 1,
        },
      } as any);

      const res = await walletService.getTransactions({ page: 2, pageSize: 10, type: 'parking_fee' });
      expect(getSpy).toHaveBeenCalledWith('/wallet/transactions?page=2&pageSize=10&type=Payment');
      expect(res.ok).toBe(true);
      if (res.ok) {
        const items = res.data.items;
        expect(items[0]).toMatchObject({ type: 'withdraw', status: 'pending', code: 'WAL-WD-1', amount: -50000, paymentMethod: 'VCB - 1234' });
        expect(items[1]).toMatchObject({ type: 'transfer', title: 'Chuyển tiền đến Nguyễn Văn B', amount: -20000 });
        expect(items[2]).toMatchObject({ type: 'transfer', title: 'Nhận tiền từ Trần Văn C', amount: 30000 });
        expect(items[3]).toMatchObject({ type: 'refund', title: 'Hoàn tiền đỗ xe', amount: 40000 });
        expect(items[4]).toMatchObject({ type: 'parking_fee', paymentId: 'pay-99', amount: -25000 });
        expect(items[5]).toMatchObject({ type: 'reservation_fee', amount: -10000 });
      }

      getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: { items: [], totalCount: 0, page: 1, pageSize: 20, totalPages: 0 } } as any);
      await walletService.getTransactions({ type: 'withdraw' });
      expect(getSpy).toHaveBeenLastCalledWith('/wallet/transactions?page=1&pageSize=20&type=Withdraw');

      getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: { items: [], totalCount: 0, page: 1, pageSize: 20, totalPages: 0 } } as any);
      await walletService.getTransactions({ type: 'refund' });
      expect(getSpy).toHaveBeenLastCalledWith('/wallet/transactions?page=1&pageSize=20&type=Refund');

      getSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));
      const errRes = await walletService.getTransactions();
      expect(errRes.ok).toBe(false);
    });

    it('initiateTopup (vietqr), getTopup, and completeTopup handle gateway QR, polling, pending, and errors', async () => {
      vi.stubEnv('VITE_WALLET_MOCK', 'false');
      const svc = new ApiWalletService(new MockWalletService());
      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          transactionId: 'pay-qr-1',
          paymentMethod: 'Payos',
          amount: 100000,
          paymentUrl: 'https://pay.payos.vn/1',
          qrCode: '000201010212RAW_EMV_PAYLOAD',
          status: 'Pending',
        },
      } as any);

      const topupRes = await svc.initiateTopup({
        amount: 100000,
        method: 'vietqr',
        idempotencyKey: 'k1',
      });
      expect(postSpy).toHaveBeenCalledWith(
        '/wallet/topup',
        expect.objectContaining({ paymentMethod: 'Payos', amount: 100000 })
      );
      expect(topupRes.ok).toBe(true);
      if (topupRes.ok) {
        expect(topupRes.data.qrUrl).toBeUndefined();
        const cached = await svc.getTopup('pay-qr-1');
        expect(cached.ok).toBe(true);
      }

      postSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          transactionId: 'pay-qr-2',
          paymentMethod: 'Payos',
          amount: 100000,
          qrCode: 'data:image/png;base64,ABC',
          status: 'Pending',
        },
      } as any);
      const qrImgRes = await svc.initiateTopup({ amount: 100000, method: 'vietqr', idempotencyKey: 'k2' });
      if (qrImgRes.ok) expect(qrImgRes.data.qrUrl).toBe('data:image/png;base64,ABC');

      postSpy.mockRejectedValueOnce(new ApiError('Gateway down', 502));
      const failTopup = await svc.initiateTopup({ amount: 100000, method: 'vnpay', idempotencyKey: 'k3' });
      expect(failTopup.ok).toBe(false);

      const getSpy = vi.spyOn(paymentApiClient, 'get');
      getSpy
        .mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: { status: 'Completed', transactionReference: 'REF-100' },
        } as any)
        .mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: {
            items: [
              {
                id: 'ledger-1',
                transactionType: 'Topup',
                amount: 100000,
                balanceBefore: 0,
                balanceAfter: 100000,
                status: 'Completed',
                description: 'Nạp ví',
                referenceId: 'REF-100',
                createdAt: '2026-11-05T00:00:00Z',
              },
            ],
            totalCount: 1,
            page: 1,
            pageSize: 20,
            totalPages: 1,
          },
        } as any);

      const completed = await svc.completeTopup('pay-qr-1');
      expect(completed.ok).toBe(true);
      if (completed.ok) expect(completed.data.amount).toBe(100000);

      getSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { status: 'Pending', transactionReference: 'REF-101' },
      } as any);
      const pendingRes = await svc.completeTopup('pay-qr-2');
      expect(pendingRes.ok).toBe(false);
      if (!pendingRes.ok) expect(pendingRes.error.message).toMatch(/Chưa nhận được tiền nạp/);

      getSpy.mockRejectedValueOnce(new ApiError('Timeout', 504));
      const errComplete = await svc.completeTopup('pay-qr-2');
      expect(errComplete.ok).toBe(false);
    });

    it('pay, refund, withdraw, and transfer map backend error codes and fallback errors', async () => {
      vi.stubEnv('VITE_WALLET_MOCK', 'false');
      const guid = 'a0000000-0000-0000-0000-000000000002';
      const postSpy = vi.spyOn(paymentApiClient, 'post');

      const nonGuidPay = await walletService.pay({
        amount: 20000,
        orderReferenceId: 'NOT-A-GUID',
        description: 'test',
        idempotencyKey: 'p1',
      });
      expect(nonGuidPay.ok).toBe(false);

      postSpy.mockResolvedValueOnce({
        success: true,
        message: 'Confirming',
        data: {
          paymentId: 'p-confirm',
          bookingId: guid,
          bookingCode: 'BK-1',
          amountPaid: 20000,
          remainingBalance: 80000,
          status: 'Confirming',
          paidAt: '2026-11-05T00:00:00Z',
        },
      } as any);
      const confirmingPay = await walletService.pay({
        amount: 20000,
        orderReferenceId: guid,
        description: 'test',
        idempotencyKey: 'p2',
      });
      expect(confirmingPay.ok).toBe(true);
      if (confirmingPay.ok) expect(confirmingPay.data.status).toBe('pending');

      const errorCases: Array<[string, string, string]> = [
        ['INSUFFICIENT_WALLET_BALANCE', 'Không đủ', 'INSUFFICIENT_BALANCE'],
        ['WALLET_LOCKED', 'Ví khóa', 'WALLET_LOCKED'],
        ['PIN_REQUIRED', 'Cần PIN', 'PIN_REQUIRED'],
        ['WALLET_PIN_NOT_SET', 'Chưa cài PIN', 'PIN_REQUIRED'],
        ['INVALID_WALLET_PIN', 'Sai PIN', 'PIN_INVALID'],
        ['DAILY_SPENDING_LIMIT_EXCEEDED', 'Vượt hạn mức', 'LIMIT_EXCEEDED'],
        ['OTHER', 'Lỗi khác', 'UNKNOWN'],
      ];
      for (const [beCode, msg, expectedCode] of errorCases) {
        postSpy.mockRejectedValueOnce(new ApiError(msg, 400, undefined, beCode));
        const res = await walletService.pay({
          amount: 20000,
          orderReferenceId: guid,
          description: 'test',
          idempotencyKey: 'p-err',
        });
        expect(res.ok).toBe(false);
        if (!res.ok) expect(res.error.code).toBe(expectedCode);
      }

      const refundRes = await walletService.refund('tx-1', 'Huỷ');
      expect(refundRes.ok).toBe(false);
      if (!refundRes.ok) expect(refundRes.error.message).toMatch(/Hoàn tiền được xử lý tự động/);

      postSpy.mockRejectedValueOnce(new ApiError('Mã PIN sai', 400, undefined, 'INVALID_WALLET_PIN'));
      const wdErr = await walletService.withdraw({
        amount: 50000,
        bankCode: 'MB',
        bankName: 'MB',
        accountNumber: '123',
        accountName: 'A',
        pin: '000000',
        idempotencyKey: 'wd-e',
      });
      expect(wdErr.ok).toBe(false);
      if (!wdErr.ok) expect(wdErr.error.code).toBe('PIN_INVALID');

      postSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          transactionId: 'tr-ok-1',
          receiverUserId: 'u2',
          amount: 50000,
          remainingBalance: 150000,
          status: 'Completed',
          createdAt: '2026-11-05T00:00:00Z',
        },
      } as any);
      const trOk = await walletService.transfer({
        amount: 50000,
        recipientPhone: '0901234567',
        pin: '123456',
        idempotencyKey: 'tr-1',
      });
      expect(trOk.ok).toBe(true);
      if (trOk.ok) expect(trOk.data.amount).toBe(-50000);

      postSpy.mockRejectedValueOnce(new ApiError('Ví đã bị khóa', 403, undefined, 'WALLET_LOCKED'));
      const trErr = await walletService.transfer({
        amount: 50000,
        recipientPhone: '0901234567',
        pin: '123456',
        idempotencyKey: 'tr-2',
      });
      expect(trErr.ok).toBe(false);
      if (!trErr.ok) expect(trErr.error.code).toBe('WALLET_LOCKED');
    });

    it('toggleLock, setLimits, setLowBalanceThreshold, QR, lookup, loyalty, and helpers', async () => {
      vi.stubEnv('VITE_WALLET_MOCK', 'false');
      const putSpy = vi.spyOn(paymentApiClient, 'put');
      const getSpy = vi.spyOn(paymentApiClient, 'get');
      const postSpy = vi.spyOn(paymentApiClient, 'post');

      putSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { id: 'w1', balance: 100000, currency: 'VND', status: 'Locked', hasPin: true, lowBalanceAlertThreshold: 50000, pinFreePaymentLimit: 1000000, dailySpendingLimit: 5000000, todaySpent: 0, isLowBalance: false, createdAt: '2026-11-05T00:00:00Z' },
      } as any);
      const lockOk = await walletService.toggleLock(true, '123456');
      expect(lockOk.ok).toBe(true);

      putSpy.mockRejectedValueOnce(new ApiError('Sai PIN', 400, undefined, 'INVALID_WALLET_PIN'));
      const lockPinErr = await walletService.toggleLock(false, '000000');
      expect(lockPinErr.ok).toBe(false);
      if (!lockPinErr.ok) expect(lockPinErr.error.code).toBe('PIN_INVALID');

      putSpy.mockRejectedValueOnce(new ApiError('Khóa do nhập sai', 423, undefined, 'WALLET_LOCKED_BY_PIN_ATTEMPTS'));
      const lockMaxErr = await walletService.toggleLock(false, '000000');
      if (!lockMaxErr.ok) expect(lockMaxErr.error.code).toBe('WALLET_LOCKED');

      putSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { id: 'w1', balance: 100000, currency: 'VND', status: 'Active', hasPin: true, lowBalanceAlertThreshold: 50000, pinFreePaymentLimit: 200000, dailySpendingLimit: 2000000, todaySpent: 0, isLowBalance: false, createdAt: '2026-11-05T00:00:00Z' },
      } as any);
      const limitsOk = await walletService.setLimits({ perTransaction: 200000, perDay: 2000000 });
      expect(limitsOk.ok).toBe(true);

      putSpy.mockRejectedValueOnce(new ApiError('Bad limit', 400));
      const threshErr = await walletService.setLowBalanceThreshold(10000);
      expect(threshErr.ok).toBe(false);

      getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: { walletId: 'w1', qrData: 'Q', qrUrl: 'U' } } as any);
      expect((await walletService.getWalletQr()).ok).toBe(true);

      getSpy.mockRejectedValueOnce(new ApiError('Không tìm thấy', 404));
      expect((await walletService.lookupRecipient('0900000000')).ok).toBe(false);

      postSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: { userId: 'u2', fullName: 'B', maskedPhone: '090***', isWalletActive: true } } as any);
      expect((await walletService.resolveQr('Q')).ok).toBe(true);

      postSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { redeemedPoints: 100, addedBonusVnd: 10000, remainingPoints: 900, lifetimePoints: 1000, tier: 'Silver', newWalletBalance: 110000 },
      } as any);
      const redeemOk = await walletService.redeemPoints(100);
      expect(redeemOk.ok).toBe(true);
      if (redeemOk.ok) expect(redeemOk.data).toEqual({ redeemedPoints: 100, addedBonus: 10000, newBalance: 110000 });

      postSpy.mockResolvedValueOnce({ success: false, message: 'Không đủ điểm' } as any);
      expect((await walletService.redeemPoints(9999)).ok).toBe(false);

      getSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          items: [
            { id: '1', transactionType: 'Redeem', pointsDelta: -100, balanceAfter: 900, description: 'Đổi', createdAt: '2026-11-05T00:00:00Z' },
            { id: '2', transactionType: 'Clawback', pointsDelta: -50, balanceAfter: 850, description: 'Thu hồi', createdAt: '2026-11-05T00:00:00Z' },
            { id: '3', transactionType: 'Earn', pointsDelta: 20, balanceAfter: 870, description: 'Thưởng', createdAt: '2026-11-05T00:00:00Z' },
          ],
        },
      } as any);
      const pts = await walletService.getPointHistory();
      expect(pts).toHaveLength(3);
      expect(pts[0].type).toBe('redeem');
      expect(pts[1].title).toBe('Thu hồi điểm');
      expect(pts[2].type).toBe('earn');

      getSpy.mockRejectedValueOnce(new Error('fail'));
      expect(await walletService.getPointHistory()).toEqual([]);

      const hideRes = await walletService.setHideBalance(true);
      expect(hideRes.ok).toBe(true);
      expect((await walletService.getTopupPackages()).length).toBeGreaterThan(0);
      walletService.clearLocalData();
    });
  });

  describe('MockWalletService direct behavior', () => {
    it('supports full mock wallet lifecycle, validations, filters, PINs, and loyalty', async () => {
      const mock = new MockWalletService();
      await mock.resetMock();
      await mock.apiSetPin({ pin: '123456', confirmPin: '123456' });

      expect((await mock.initiateTopup({ amount: 5000, method: 'vietqr', idempotencyKey: 'm1' })).ok).toBe(false);
      const sess = await mock.initiateTopup({ amount: 200000, method: 'vietqr', bonusAmount: 10000, idempotencyKey: 'm2' });
      expect(sess.ok).toBe(true);
      if (!sess.ok) return;

      expect((await mock.getTopup(sess.data.id)).ok).toBe(true);
      expect((await mock.getTopup('missing')).ok).toBe(false);
      expect((await mock.completeTopup('missing')).ok).toBe(false);

      const done = await mock.completeTopup(sess.data.id);
      expect(done.ok).toBe(true);
      const doneAgain = await mock.completeTopup(sess.data.id);
      expect(doneAgain.ok).toBe(true);

      // Withdraw validations & success
      expect((await mock.withdraw({ amount: 50000, bankCode: 'MB', bankName: 'MB', accountNumber: '1', accountName: 'A', pin: '000000', idempotencyKey: 'w1' })).ok).toBe(false);
      expect((await mock.withdraw({ amount: 10000, bankCode: 'MB', bankName: 'MB', accountNumber: '1', accountName: 'A', pin: '123456', idempotencyKey: 'w2' })).ok).toBe(false);
      expect((await mock.withdraw({ amount: 500000, bankCode: 'MB', bankName: 'MB', accountNumber: '1', accountName: 'A', pin: '123456', idempotencyKey: 'w3' })).ok).toBe(false);
      expect((await mock.withdraw({ amount: 50000, bankCode: 'MB', bankName: 'MB', accountNumber: '1', accountName: 'A', pin: '123456', idempotencyKey: 'w4' })).ok).toBe(true);

      // Transfer validations & success
      expect((await mock.transfer({ amount: 5000, recipientPhone: '0901112222', pin: '123456', idempotencyKey: 't1' })).ok).toBe(false);
      expect((await mock.transfer({ amount: 20000, recipientPhone: '0901112222', pin: '123456', note: 'test', idempotencyKey: 't2' })).ok).toBe(true);

      // Pay PIN & refund
      await mock.setLimits({ perTransaction: 10000, perDay: 5000000 });
      await mock.setLowBalanceThreshold(30000);
      expect((await mock.pay({ amount: 20000, orderReferenceId: 'o1', description: 'd', idempotencyKey: 'p1' })).ok).toBe(false);
      expect((await mock.pay({ amount: 20000, orderReferenceId: 'o1', description: 'd', pin: '999999', idempotencyKey: 'p2' })).ok).toBe(false);
      const paid = await mock.pay({ amount: 20000, orderReferenceId: 'o1', description: 'd', pin: '123456', idempotencyKey: 'p3' });
      expect(paid.ok).toBe(true);
      if (paid.ok) {
        expect((await mock.getTransactionById(paid.data.id)).ok).toBe(true);
        expect((await mock.refund(paid.data.id, 'huỷ')).ok).toBe(true);
      }
      expect((await mock.getTransactionById('missing')).ok).toBe(false);
      expect((await mock.refund('missing', 'huỷ')).ok).toBe(false);

      // Transaction query filters
      const filtered = await mock.getTransactions({ type: 'topup', q: 'Nạp', from: '2020-01-01', to: '2099-12-31', page: 1, pageSize: 5 });
      expect(filtered.ok && filtered.data.items.length).toBeGreaterThan(0);

      // Loyalty
      expect((await mock.redeemPoints(0)).ok).toBe(false);
      expect((await mock.redeemPoints(100)).ok).toBe(true);
      expect((await mock.redeemReward({ id: 'v1', title: 'Voucher', points: 0 })).ok).toBe(false);
      expect((await mock.redeemReward({ id: 'v1', title: 'Voucher', points: 100 })).ok).toBe(true);
      expect((await mock.getPointHistory()).length).toBeGreaterThan(0);

      // Direct API wrappers on MockWalletService
      expect((await mock.apiGetWallet()).success).toBe(true);
      expect((await mock.apiGetTransactions()).success).toBe(true);
      expect((await mock.apiTopup({ amount: 50000, paymentMethod: 'Vnpay' })).success).toBe(true);
      expect((await mock.apiPayBooking({ bookingId: 'b1', pin: '123456' })).success).toBe(true);
      expect((await mock.apiWithdraw({ amount: 50000, bankName: 'MB', bankAccountNumber: '1', bankAccountHolder: 'A', pin: '123456' })).success).toBe(true);
      expect((await mock.apiTransfer({ receiverPhone: '0901', amount: 10000, pin: '123456' })).success).toBe(true);
      expect((await mock.apiGetWalletQr()).success).toBe(true);
      expect((await mock.apiLookupRecipient('0901234567')).success).toBe(true);
      expect((await mock.apiResolveQr('QR')).success).toBe(true);
      expect((await mock.apiToggleLock({ lock: true })).data?.status).toBe('Locked');
      expect((await mock.apiUpdateSettings({ lowBalanceAlertThreshold: 10000, pinFreePaymentLimit: 100000, dailySpendingLimit: 1000000 })).success).toBe(true);
      expect((await mock.apiChangePin({ oldPin: '123456', newPin: '654321', confirmNewPin: '654321' })).success).toBe(true);
      expect((await mock.apiForgotPin({ channel: 'email' })).data?.devOtp).toBe('123456');
      expect((await mock.apiResetPin({ otp: '123456', newPin: '111111', confirmNewPin: '111111' })).success).toBe(true);
      await expect(mock.apiResetPin({ otp: '000000', newPin: '111111', confirmNewPin: '111111' })).rejects.toThrow();

      mock.clearLocalData();
    });
  });
});
