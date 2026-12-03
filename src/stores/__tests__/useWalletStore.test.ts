import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useWalletStore, calculateTierFromPoints } from '../useWalletStore';
import { walletService } from '@/services/api/wallet.service';

// These invariants are exercised on the local wallet mock, which only exists behind this dev flag.
vi.stubEnv('VITE_WALLET_MOCK', 'true');

describe('useWalletStore & Wallet Invariants', () => {
  beforeEach(async () => {
    // Keep the test offline: a backend running on this machine would answer 401 instead of falling back to the mock.
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await walletService.resetMock();
    await useWalletStore.getState().fetchWallet();
    await useWalletStore.getState().fetchTransactions();
  });

  it('initializes with clean initial wallet values', () => {
    const state = useWalletStore.getState();
    expect(state.wallet).not.toBeNull();
    expect(state.wallet?.balance).toBe(0);
    expect(state.wallet?.hasPin).toBe(false);
    expect(state.wallet?.points).toBe(1250);
    expect(state.wallet?.tier).toBe('Gold');
    expect(state.wallet?.status).toBe('active');
    expect(state.transactions.length).toBe(0);
  });

  it('completes topup correctly and updates balance invariant', async () => {
    const session = await useWalletStore.getState().initiateTopup(200000, 'vnpay', 10000);
    expect(session).not.toBeNull();
    expect(session?.amount).toBe(200000);

    const success = await useWalletStore.getState().confirmTopup(session!.id);
    expect(success).toBe(true);

    const state = useWalletStore.getState();
    // 0 + 200,000 + 10,000 = 210,000
    expect(state.wallet?.balance).toBe(210000);

    const latestTx = state.transactions[0];
    expect(latestTx.type).toBe('topup');
    expect(latestTx.amount).toBe(210000);
    expect(latestTx.balanceAfter).toBe(210000);
  });

  it('performs 1-click payment when balance is sufficient', async () => {
    // Top up first so balance is sufficient
    const session = await useWalletStore.getState().initiateTopup(250000, 'vnpay', 0);
    await useWalletStore.getState().confirmTopup(session!.id);
    await walletService.apiSetPin({ pin: '123456' } as never);

    const res = await useWalletStore.getState().pay({
      amount: 30000,
      orderReferenceId: 'ORD-TEST-001',
      description: 'Thanh toán giữ chỗ test',
      lotName: 'Bãi xe nhiều tầng A',
      plateNumber: '51K-123.45',
      pin: '123456',
    });

    expect(res.success).toBe(true);
    expect(res.transaction).toBeDefined();
    expect(res.transaction?.amount).toBe(-30000);

    const state = useWalletStore.getState();
    // 250,000 - 30,000 = 220,000
    expect(state.wallet?.balance).toBe(220000);
    // Earned points: 30000 / 20000 = 1 point
    expect(state.wallet?.points).toBe(1251);
  });

  it('rejects payment when balance is insufficient (INSUFFICIENT_BALANCE)', async () => {
    const res = await useWalletStore.getState().pay({
      amount: 500000,
      orderReferenceId: 'ORD-TEST-OVERFLOW',
      description: 'Thanh toán vượt số dư',
    });

    expect(res.success).toBe(false);
    expect(res.error?.code).toBe('INSUFFICIENT_BALANCE');

    // Balance remains unchanged
    const state = useWalletStore.getState();
    expect(state.wallet?.balance).toBe(0);
  });

  it('prevents double spending with idempotency', async () => {
    // Top up first
    const session = await useWalletStore.getState().initiateTopup(100000, 'vnpay', 0);
    await useWalletStore.getState().confirmTopup(session!.id);

    const state = useWalletStore.getState();
    const initialBalance = state.wallet!.balance;

    const payInput = {
      amount: 25000,
      orderReferenceId: 'ORD-IDEMPOTENT-001',
      description: 'Giao dịch idempotency',
      idempotencyKey: 'IDEM-KEY-UNIQUE-123',
      pin: '123456',
    };
    await walletService.apiSetPin({ pin: '123456' } as never);

    // First call directly on service
    const firstRes = await walletService.pay(payInput);
    expect(firstRes.ok).toBe(true);

    // Second call with same idempotencyKey
    const secondRes = await walletService.pay(payInput);
    expect(secondRes.ok).toBe(true);

    if (firstRes.ok && secondRes.ok) {
      expect(firstRes.data.id).toBe(secondRes.data.id);
      expect(firstRes.data.code).toBe(secondRes.data.code);
    }

    const updatedWallet = await walletService.getWallet();
    if (updatedWallet.ok) {
      // Balance only decremented once
      expect(updatedWallet.data.balance).toBe(initialBalance - 25000);
    }
  });

  it('rejects payment when wallet is locked (WALLET_LOCKED)', async () => {
    await useWalletStore.getState().toggleLockWallet(true);
    expect(useWalletStore.getState().wallet?.status).toBe('locked');

    const res = await useWalletStore.getState().pay({
      amount: 10000,
      orderReferenceId: 'ORD-LOCKED',
      description: 'Thanh toán khi ví bị khóa',
    });

    expect(res.success).toBe(false);
    expect(res.error?.code).toBe('WALLET_LOCKED');
  });

  it('toggles hideBalance', async () => {
    const initial = useWalletStore.getState().wallet?.hideBalance ?? false;
    await useWalletStore.getState().toggleHideBalance();
    expect(useWalletStore.getState().wallet?.hideBalance).toBe(!initial);
  });

  it('adjusts points and updates tier dynamically', () => {
    // Current points: 1250 (Gold)
    useWalletStore.getState().setPoints(2500);
    expect(useWalletStore.getState().wallet?.points).toBe(2500);
    expect(useWalletStore.getState().wallet?.tier).toBe('Premium');

    useWalletStore.getState().adjustPoints(-1700); // 2500 - 1700 = 800 (Silver)
    expect(useWalletStore.getState().wallet?.points).toBe(800);
    expect(useWalletStore.getState().wallet?.tier).toBe('Silver');

    useWalletStore.getState().setPoints(300); // Standard (<500)
    expect(useWalletStore.getState().wallet?.tier).toBe('Standard');
  });
});

describe('useWalletStore actions & error handling', () => {
  const sampleWallet = {
    id: 'w-1',
    userId: 'u-1',
    balance: 500000,
    withdrawableBalance: 500000,
    points: 1000,
    tier: 'Gold' as const,
    cardNumber: '8899 0000 0000 2026',
    status: 'active' as const,
    hasPin: true,
    hideBalance: false,
    lowBalanceThreshold: 50000,
    limits: { perTransaction: 1000000, perDay: 5000000 },
    createdAt: '2026-11-01T00:00:00Z',
  };

  afterEach(() => {
    vi.restoreAllMocks();
    useWalletStore.getState().reset();
  });

  it('calculateTierFromPoints maps all point thresholds accurately', () => {
    expect(calculateTierFromPoints(0)).toBe('Standard');
    expect(calculateTierFromPoints(499)).toBe('Standard');
    expect(calculateTierFromPoints(500)).toBe('Silver');
    expect(calculateTierFromPoints(999)).toBe('Silver');
    expect(calculateTierFromPoints(1000)).toBe('Gold');
    expect(calculateTierFromPoints(1999)).toBe('Gold');
    expect(calculateTierFromPoints(2000)).toBe('Premium');
  });

  it('deduplicates concurrent fetchWallet and fetchTransactions and records errors', async () => {
    const getWalletSpy = vi.spyOn(walletService, 'getWallet').mockResolvedValueOnce({
      ok: true,
      data: sampleWallet,
    });
    await Promise.all([useWalletStore.getState().fetchWallet(), useWalletStore.getState().fetchWallet()]);
    expect(getWalletSpy).toHaveBeenCalledTimes(1);
    expect(useWalletStore.getState().wallet?.id).toBe('w-1');

    // Within 60s TTL, non-forced fetchWallet uses the cached wallet
    await useWalletStore.getState().fetchWallet();
    expect(getWalletSpy).toHaveBeenCalledTimes(1);

    getWalletSpy.mockResolvedValueOnce({ ok: false, error: { code: 'NETWORK_ERROR', message: 'Lỗi ví' } });
    await useWalletStore.getState().fetchWallet({ force: true });
    expect(useWalletStore.getState().error).toBe('Lỗi ví');

    getWalletSpy.mockRejectedValueOnce(new Error('Crash ví'));
    await useWalletStore.getState().fetchWallet({ force: true });
    expect(useWalletStore.getState().error).toBe('Crash ví');

    const getTxSpy = vi.spyOn(walletService, 'getTransactions').mockResolvedValueOnce({
      ok: true,
      data: { items: [], totalCount: 0, page: 1, pageSize: 10, totalPages: 1 },
    });
    await Promise.all([
      useWalletStore.getState().fetchTransactions({ page: 1 }),
      useWalletStore.getState().fetchTransactions({ page: 1 }),
    ]);
    expect(getTxSpy).toHaveBeenCalledTimes(1);

    getTxSpy.mockResolvedValueOnce({ ok: false, error: { code: 'NETWORK_ERROR', message: 'Lỗi GD' } });
    await useWalletStore.getState().fetchTransactions({ page: 2 });
    expect(useWalletStore.getState().error).toBe('Lỗi GD');

    getTxSpy.mockRejectedValueOnce(new Error('Crash GD'));
    await useWalletStore.getState().fetchTransactions({ page: 3 });
    expect(useWalletStore.getState().error).toBe('Crash GD');
  });

  it('handles initiateTopup, confirmTopup, cancelTopup, and pay error responses', async () => {
    const initSpy = vi.spyOn(walletService, 'initiateTopup');
    initSpy.mockResolvedValueOnce({ ok: false, error: { code: 'UNKNOWN', message: 'Tạo phiên lỗi' } });
    expect(await useWalletStore.getState().initiateTopup(50000, 'vietqr')).toBeNull();
    expect(useWalletStore.getState().error).toBe('Tạo phiên lỗi');

    initSpy.mockRejectedValueOnce(new Error('Exception topup'));
    expect(await useWalletStore.getState().initiateTopup(50000, 'vietqr')).toBeNull();
    expect(useWalletStore.getState().error).toBe('Exception topup');

    useWalletStore.setState({
      activeTopupSession: {
        id: 'sess-1',
        amount: 50000,
        bonusAmount: 0,
        method: 'vietqr',
        expiresAt: '2026-11-01T00:15:00Z',
        status: 'pending',
      },
    });
    useWalletStore.getState().cancelTopup();
    expect(useWalletStore.getState().activeTopupSession).toBeNull();

    const compSpy = vi.spyOn(walletService, 'completeTopup');
    compSpy.mockResolvedValueOnce({ ok: false, error: { code: 'UNKNOWN', message: 'Chưa nhận tiền' } });
    expect(await useWalletStore.getState().confirmTopup('sess-1')).toBe(false);
    expect(useWalletStore.getState().error).toBe('Chưa nhận tiền');

    compSpy.mockRejectedValueOnce(new Error('Complete crash'));
    expect(await useWalletStore.getState().confirmTopup('sess-1')).toBe(false);
    expect(useWalletStore.getState().error).toBe('Complete crash');

    vi.spyOn(walletService, 'pay').mockRejectedValueOnce(new Error('Pay crash'));
    const payCrash = await useWalletStore.getState().pay({
      amount: 10000,
      orderReferenceId: 'ref-1',
      description: 'desc',
    });
    expect(payCrash).toEqual({ success: false, error: { code: 'UNKNOWN', message: 'Pay crash' } });
  });

  it('handles withdraw, transfer, refund, settings, lock, and loyalty actions', async () => {
    vi.spyOn(walletService, 'getWallet').mockResolvedValue({ ok: true, data: sampleWallet });
    vi.spyOn(walletService, 'getTransactions').mockResolvedValue({
      ok: true,
      data: { items: [], totalCount: 0, page: 1, pageSize: 20, totalPages: 1 },
    });
    vi.spyOn(walletService, 'getPointHistory').mockResolvedValue([
      { id: 'pt-1', type: 'earn', points: 10, title: 'Tích', description: 'D', timestamp: '2026-11-01T00:00:00Z', balanceAfter: 1010 },
    ]);

    const txMock = {
      id: 'tx-1',
      code: 'WAL-1',
      idempotencyKey: 'k1',
      type: 'withdraw' as const,
      status: 'pending' as const,
      title: 'Rút tiền',
      description: 'desc',
      amount: -50000,
      balanceAfter: 450000,
      timestamp: '2026-11-01T00:00:00Z',
    };

    const wdSpy = vi.spyOn(walletService, 'withdraw');
    wdSpy.mockResolvedValueOnce({ ok: true, data: txMock });
    const wdOk = await useWalletStore.getState().withdraw({
      amount: 50000,
      bankCode: 'MB',
      bankName: 'MB',
      accountNumber: '123',
      accountName: 'A',
      pin: '123456',
    });
    expect(wdOk.success).toBe(true);

    wdSpy.mockResolvedValueOnce({ ok: false, error: { code: 'PIN_INVALID', message: 'Sai PIN' } });
    expect((await useWalletStore.getState().withdraw({ amount: 50000, bankCode: 'MB', bankName: 'MB', accountNumber: '123', accountName: 'A', pin: '000000' })).success).toBe(false);

    wdSpy.mockRejectedValueOnce(new Error('WD crash'));
    expect((await useWalletStore.getState().withdraw({ amount: 50000, bankCode: 'MB', bankName: 'MB', accountNumber: '123', accountName: 'A', pin: '123456' })).error?.message).toBe('WD crash');

    const trSpy = vi.spyOn(walletService, 'transfer');
    trSpy.mockResolvedValueOnce({ ok: true, data: { ...txMock, type: 'transfer' } });
    expect((await useWalletStore.getState().transfer({ amount: 20000, recipientPhone: '0901234567', pin: '123456' })).success).toBe(true);

    trSpy.mockResolvedValueOnce({ ok: false, error: { code: 'INSUFFICIENT_BALANCE', message: 'Thiếu tiền' } });
    expect((await useWalletStore.getState().transfer({ amount: 20000, recipientPhone: '0901234567', pin: '123456' })).success).toBe(false);

    trSpy.mockRejectedValueOnce(new Error('TR crash'));
    expect((await useWalletStore.getState().transfer({ amount: 20000, recipientPhone: '0901234567', pin: '123456' })).error?.message).toBe('TR crash');

    const refSpy = vi.spyOn(walletService, 'refund');
    refSpy.mockResolvedValueOnce({ ok: true, data: { ...txMock, type: 'refund', amount: 50000 } });
    expect(await useWalletStore.getState().refund('tx-1', 'huỷ')).toBe(true);
    refSpy.mockResolvedValueOnce({ ok: false, error: { code: 'UNKNOWN', message: 'Fail' } });
    expect(await useWalletStore.getState().refund('tx-1', 'huỷ')).toBe(false);
    refSpy.mockRejectedValueOnce(new Error('Ref crash'));
    expect(await useWalletStore.getState().refund('tx-1', 'huỷ')).toBe(false);

    vi.spyOn(walletService, 'toggleLock').mockResolvedValueOnce({ ok: false, error: { code: 'PIN_INVALID', message: 'Sai PIN khóa' } });
    expect(await useWalletStore.getState().toggleLockWallet(false, '000000')).toBe(false);
    expect(useWalletStore.getState().lockErrorCode).toBe('PIN_INVALID');

    vi.spyOn(walletService, 'setLowBalanceThreshold').mockResolvedValueOnce({ ok: true, data: { ...sampleWallet, lowBalanceThreshold: 99000 } });
    await useWalletStore.getState().setLowBalanceThreshold(99000);
    expect(useWalletStore.getState().wallet?.lowBalanceThreshold).toBe(99000);

    vi.spyOn(walletService, 'setLimits').mockResolvedValueOnce({ ok: true, data: { ...sampleWallet, limits: { perTransaction: 200000, perDay: 1000000 } } });
    await useWalletStore.getState().setLimits({ perTransaction: 200000, perDay: 1000000 });
    expect(useWalletStore.getState().wallet?.limits.perTransaction).toBe(200000);

    await useWalletStore.getState().fetchPointHistory();
    expect(useWalletStore.getState().pointHistory).toHaveLength(1);

    const rewSpy = vi.spyOn(walletService, 'redeemReward');
    rewSpy.mockResolvedValueOnce({ ok: true, data: { voucherCode: 'SP-123', newPoints: 800 } });
    expect(await useWalletStore.getState().redeemReward({ id: 'r1', title: 'V', points: 200 })).toEqual({ success: true, voucherCode: 'SP-123' });
    rewSpy.mockResolvedValueOnce({ ok: false, error: { code: 'UNKNOWN', message: 'Không đủ điểm' } });
    expect(await useWalletStore.getState().redeemReward({ id: 'r1', title: 'V', points: 200 })).toEqual({ success: false, error: 'Không đủ điểm' });

    const ptsSpy = vi.spyOn(walletService, 'redeemPoints');
    ptsSpy.mockResolvedValueOnce({ ok: true, data: { redeemedPoints: 100, addedBonus: 10000, newBalance: 510000 } });
    expect(await useWalletStore.getState().redeemPoints(100)).toBe(true);
    ptsSpy.mockResolvedValueOnce({ ok: false, error: { code: 'UNKNOWN', message: 'Lỗi đổi điểm' } });
    expect(await useWalletStore.getState().redeemPoints(100)).toBe(false);

    // adjustPoints / setPoints persistence & cross-tab sync event
    localStorage.setItem('spacein_wallet_mock', JSON.stringify({ points: 1000, tier: 'Gold' }));
    useWalletStore.getState().adjustPoints(-5000);
    expect(useWalletStore.getState().wallet?.points).toBe(0);
    expect(JSON.parse(localStorage.getItem('spacein_wallet_mock')!).tier).toBe('Standard');

    useWalletStore.getState().setPoints(1500);
    expect(useWalletStore.getState().wallet?.points).toBe(1500);
    expect(JSON.parse(localStorage.getItem('spacein_wallet_mock')!).tier).toBe('Gold');

    // Invalid JSON in spacein_wallet_mock is ignored without throwing
    localStorage.setItem('spacein_wallet_mock', '{bad');
    expect(() => useWalletStore.getState().setPoints(200)).not.toThrow();
    expect(() => useWalletStore.getState().adjustPoints(100)).not.toThrow();

    window.dispatchEvent(new CustomEvent('spacein_wallet_sync', { detail: { wallet: { ...sampleWallet, balance: 999999 } } }));
    expect(useWalletStore.getState().wallet?.balance).toBe(999999);
    window.dispatchEvent(new CustomEvent('spacein_wallet_sync', { detail: {} }));
    expect(useWalletStore.getState().wallet?.balance).toBe(999999);

    // resetMock reloads wallet, transactions, and point history
    const resetMockSpy = vi.spyOn(walletService, 'resetMock').mockResolvedValueOnce();
    await useWalletStore.getState().resetMock();
    expect(resetMockSpy).toHaveBeenCalledTimes(1);

    // Non-ok responses on toggleHideBalance, setLowBalanceThreshold, setLimits leave wallet and error unchanged
    const walletBeforeSettings = useWalletStore.getState().wallet;
    const errorBeforeSettings = useWalletStore.getState().error;

    vi.spyOn(walletService, 'setHideBalance').mockResolvedValueOnce({ ok: false, error: { code: 'UNKNOWN', message: 'fail' } });
    await useWalletStore.getState().toggleHideBalance();
    expect(useWalletStore.getState().wallet).toEqual(walletBeforeSettings);
    expect(useWalletStore.getState().error).toBe(errorBeforeSettings);

    vi.spyOn(walletService, 'setLowBalanceThreshold').mockResolvedValueOnce({ ok: false, error: { code: 'UNKNOWN', message: 'fail' } });
    await useWalletStore.getState().setLowBalanceThreshold(1000);
    expect(useWalletStore.getState().wallet).toEqual(walletBeforeSettings);
    expect(useWalletStore.getState().error).toBe(errorBeforeSettings);

    vi.spyOn(walletService, 'setLimits').mockResolvedValueOnce({ ok: false, error: { code: 'UNKNOWN', message: 'fail' } });
    await useWalletStore.getState().setLimits({ perTransaction: 1000, perDay: 2000 });
    expect(useWalletStore.getState().wallet).toEqual(walletBeforeSettings);
    expect(useWalletStore.getState().error).toBe(errorBeforeSettings);

    vi.spyOn(walletService, 'getWallet').mockRejectedValueOnce({});
    await useWalletStore.getState().fetchWallet({ force: true });
    expect(useWalletStore.getState().error).toBe('Không thể tải thông tin ví');

    vi.spyOn(walletService, 'getTransactions').mockRejectedValueOnce({});
    await useWalletStore.getState().fetchTransactions({ page: 99 });
    expect(useWalletStore.getState().error).toBe('Không thể tải lịch sử giao dịch');

    vi.spyOn(walletService, 'initiateTopup').mockRejectedValueOnce({});
    expect(await useWalletStore.getState().initiateTopup(50000, 'vnpay')).toBeNull();
    expect(useWalletStore.getState().error).toBe('Lỗi khởi tạo nạp tiền');

    vi.spyOn(walletService, 'completeTopup').mockRejectedValueOnce({});
    expect(await useWalletStore.getState().confirmTopup('s-x')).toBe(false);
    expect(useWalletStore.getState().error).toBe('Lỗi hoàn tất nạp tiền');

    vi.spyOn(walletService, 'pay').mockRejectedValueOnce({});
    expect((await useWalletStore.getState().pay({ amount: 1000, orderReferenceId: 'o', description: 'd' })).error?.message).toBe('Lỗi xử lý thanh toán');

    wdSpy.mockRejectedValueOnce({});
    expect((await useWalletStore.getState().withdraw({ amount: 50000, bankCode: 'MB', bankName: 'MB', accountNumber: '1', accountName: 'A', pin: '123456' })).error?.message).toBe('Lỗi rút tiền');

    trSpy.mockRejectedValueOnce({});
    expect((await useWalletStore.getState().transfer({ amount: 20000, recipientPhone: '0901234567', pin: '123456' })).error?.message).toBe('Lỗi chuyển tiền');

    useWalletStore.getState().reset();
    expect(useWalletStore.getState().wallet).toBeNull();
    expect(useWalletStore.getState().error).toBeNull();

    useWalletStore.getState().adjustPoints(100);
    expect(useWalletStore.getState().wallet).toBeNull();
    expect(useWalletStore.getState().error).toBeNull();

    useWalletStore.getState().setPoints(100);
    expect(useWalletStore.getState().wallet).toBeNull();
    expect(useWalletStore.getState().error).toBeNull();
  });
});

