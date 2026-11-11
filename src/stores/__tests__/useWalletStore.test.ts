import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useWalletStore } from '../useWalletStore';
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

    const res = await useWalletStore.getState().pay({
      amount: 30000,
      orderReferenceId: 'ORD-TEST-001',
      description: 'Thanh toán giữ chỗ test',
      lotName: 'Bãi xe nhiều tầng A',
      plateNumber: '51K-123.45',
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
    };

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

