/**
 * Ví điện tử SPACEIN PAY Zustand Store
 * Quản lý trạng thái Ví điện tử toàn cục, hỗ trợ phản ứng thời gian thực (reactive)
 * và đồng bộ đa tab (cross-tab sync).
 */

import { create } from 'zustand';
import {
  WalletInfo,
  WalletTier,
  WalletTransaction,
  TransactionQuery,
  TopupSession,
  WalletLimits,
  WalletError,
  WalletErrorCode,
  PointTransaction,
  RedeemedVoucher,
  LoyaltyVoucherTierKey,
} from '@/domain/entities/wallet.entity';
import { walletService, walletMockEnabled } from '@/services/api/wallet.service';

const WALLET_FETCH_TTL_MS = 60_000;
const VOUCHERS_FETCH_TTL_MS = import.meta.env.MODE === 'test' ? 0 : 60_000;
let walletLastFetchedAt = 0;
let vouchersLastFetchedAt = 0;
let inFlightFetchWallet: Promise<void> | null = null;
let inFlightFetchVouchers: Promise<void> | null = null;
const inFlightFetchTransactions = new Map<string, Promise<void>>();

interface WalletState {
  wallet: WalletInfo | null;
  transactions: WalletTransaction[];
  pointHistory: PointTransaction[];
  vouchers: RedeemedVoucher[];
  totalTransactionsCount: number;
  currentPage: number;
  totalPages: number;
  isLoading: boolean;
  isActionLoading: boolean;
  error: string | null;
  /** Code of the last failed lock/unlock, so the UI can offer forgot-PIN when wrong PINs locked the wallet. */
  lockErrorCode: WalletErrorCode | null;
  activeTopupSession: TopupSession | null;

  // Actions
  fetchWallet: (options?: { force?: boolean }) => Promise<void>;
  fetchTransactions: (query?: TransactionQuery) => Promise<void>;
  initiateTopup: (amount: number, method: 'vnpay' | 'vietqr' | 'bank_card', bonusAmount?: number) => Promise<TopupSession | null>;
  confirmTopup: (sessionId: string) => Promise<boolean>;
  cancelTopup: () => void;
  pay: (params: {
    amount: number;
    orderReferenceId: string;
    description: string;
    title?: string;
    lotName?: string;
    plateNumber?: string;
    pin?: string;
  }) => Promise<{ success: boolean; transaction?: WalletTransaction; error?: WalletError }>;
  withdraw: (params: {
    amount: number;
    bankCode: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    pin: string;
  }) => Promise<{ success: boolean; transaction?: WalletTransaction; error?: WalletError }>;
  transfer: (params: {
    amount: number;
    recipientPhone: string;
    recipientUserId?: string;
    recipientName?: string;
    note?: string;
    pin: string;
  }) => Promise<{ success: boolean; transaction?: WalletTransaction; error?: WalletError }>;
  refund: (txId: string, reason: string) => Promise<boolean>;
  toggleHideBalance: () => Promise<void>;
  toggleLockWallet: (locked?: boolean, pin?: string) => Promise<boolean>;
  setLowBalanceThreshold: (threshold: number) => Promise<void>;
  setLimits: (limits: WalletLimits) => Promise<void>;
  redeemPoints: (points: number) => Promise<boolean>;
  fetchPointHistory: () => Promise<void>;
  fetchVouchers: (options?: { force?: boolean }) => Promise<void>;
  redeemVoucher: (params: {
    voucherAmount: number;
    tierKey?: LoyaltyVoucherTierKey;
  }) => Promise<{ success: boolean; voucher?: RedeemedVoucher; error?: string }>;
  markVoucherUsed: (code: string, referenceId?: string) => Promise<boolean>;
  redeemReward: (reward: { id: string; title: string; points: number }) => Promise<{ success: boolean; voucherCode?: string; error?: string }>;
  adjustPoints: (delta: number) => void;
  setPoints: (points: number) => void;
  resetMock: () => Promise<void>;
  /** Drop every trace of the previous user (called on logout). */
  reset: () => void;
}

export function calculateTierFromPoints(points: number): WalletTier {
  if (points >= 2000) return 'Premium';
  if (points >= 1000) return 'Gold';
  if (points >= 500) return 'Silver';
  return 'Standard';
}

export const useWalletStore = create<WalletState>((set, get) => {
  // Lắng nghe sự kiện đồng bộ đa tab
  if (typeof window !== 'undefined') {
    window.addEventListener('spacein_wallet_sync', (event: any) => {
      if (event.detail?.wallet) {
        set({ wallet: event.detail.wallet });
      }
    });
  }

  return {
    wallet: null,
    transactions: [],
    pointHistory: [],
    vouchers: [],
    totalTransactionsCount: 0,
    currentPage: 1,
    totalPages: 1,
    isLoading: false,
    isActionLoading: false,
    error: null,
    lockErrorCode: null,
    activeTopupSession: null,

    fetchWallet: async (options) => {
      if (
        !options?.force &&
        get().wallet !== null &&
        walletLastFetchedAt > 0 &&
        Date.now() - walletLastFetchedAt < WALLET_FETCH_TTL_MS
      ) {
        return;
      }
      if (inFlightFetchWallet) return inFlightFetchWallet;
      inFlightFetchWallet = (async () => {
        set({ isLoading: true, error: null });
        try {
          const res = await walletService.getWallet();
          if (res.ok) {
            walletLastFetchedAt = Date.now();
            set({ wallet: res.data, isLoading: false });
          } else {
            set({ error: res.error.message, isLoading: false });
          }
        } catch (err: any) {
          set({ error: err.message || 'Không thể tải thông tin ví', isLoading: false });
        }
      })().finally(() => {
        inFlightFetchWallet = null;
      });
      return inFlightFetchWallet;
    },

    fetchTransactions: async (query?: TransactionQuery) => {
      const key = JSON.stringify(query ?? {});
      const existing = inFlightFetchTransactions.get(key);
      if (existing) return existing;
      const pending = (async () => {
        set({ isLoading: true, error: null });
        try {
          const res = await walletService.getTransactions(query);
          if (res.ok) {
            set({
              transactions: res.data.items,
              totalTransactionsCount: res.data.totalCount,
              currentPage: res.data.page,
              totalPages: res.data.totalPages,
              isLoading: false,
            });
          } else {
            set({ error: res.error.message, isLoading: false });
          }
        } catch (err: any) {
          set({ error: err.message || 'Không thể tải lịch sử giao dịch', isLoading: false });
        }
      })().finally(() => {
        inFlightFetchTransactions.delete(key);
      });
      inFlightFetchTransactions.set(key, pending);
      return pending;
    },

    initiateTopup: async (amount, method, bonusAmount = 0) => {
      set({ isActionLoading: true, error: null });
      try {
        const idempotencyKey = `topup-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const res = await walletService.initiateTopup({
          amount,
          method,
          bonusAmount,
          idempotencyKey,
        });

        if (res.ok) {
          set({ activeTopupSession: res.data, isActionLoading: false });
          return res.data;
        } else {
          set({ error: res.error.message, isActionLoading: false });
          return null;
        }
      } catch (err: any) {
        set({ error: err.message || 'Lỗi khởi tạo nạp tiền', isActionLoading: false });
        return null;
      }
    },

    confirmTopup: async (sessionId: string) => {
      set({ isActionLoading: true, error: null });
      try {
        const res = await walletService.completeTopup(sessionId);
        if (res.ok) {
          await Promise.all([
            get().fetchWallet({ force: true }),
            get().fetchTransactions(),
            get().fetchPointHistory(),
          ]);
          set({ activeTopupSession: null, isActionLoading: false });
          return true;
        } else {
          set({ error: res.error.message, isActionLoading: false });
          return false;
        }
      } catch (err: any) {
        set({ error: err.message || 'Lỗi hoàn tất nạp tiền', isActionLoading: false });
        return false;
      }
    },

    cancelTopup: () => {
      set({ activeTopupSession: null });
    },

    pay: async (params) => {
      set({ isActionLoading: true, error: null });
      try {
        const idempotencyKey = `pay-${params.orderReferenceId}-${Date.now()}`;
        const res = await walletService.pay({
          ...params,
          idempotencyKey,
        });

        if (res.ok) {
          await Promise.all([
            get().fetchWallet({ force: true }),
            get().fetchTransactions(),
            get().fetchPointHistory(),
          ]);
          set({ isActionLoading: false });
          return { success: true, transaction: res.data };
        } else {
          set({ error: res.error.message, isActionLoading: false });
          return { success: false, error: res.error };
        }
      } catch (err: any) {
        const error: WalletError = { code: 'UNKNOWN', message: err.message || 'Lỗi xử lý thanh toán' };
        set({ error: error.message, isActionLoading: false });
        return { success: false, error };
      }
    },

    withdraw: async (params) => {
      set({ isActionLoading: true, error: null });
      try {
        const idempotencyKey = `wd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const res = await walletService.withdraw({
          ...params,
          idempotencyKey,
        });

        if (res.ok) {
          await Promise.all([
            get().fetchWallet({ force: true }),
            get().fetchTransactions(),
            get().fetchPointHistory(),
          ]);
          set({ isActionLoading: false });
          return { success: true, transaction: res.data };
        } else {
          set({ error: res.error.message, isActionLoading: false });
          return { success: false, error: res.error };
        }
      } catch (err: any) {
        const error: WalletError = { code: 'UNKNOWN', message: err.message || 'Lỗi rút tiền' };
        set({ error: error.message, isActionLoading: false });
        return { success: false, error };
      }
    },

    transfer: async (params) => {
      set({ isActionLoading: true, error: null });
      try {
        const res = await walletService.transfer({
          ...params,
          idempotencyKey: `transfer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        });

        if (res.ok) {
          await Promise.all([
            get().fetchWallet({ force: true }),
            get().fetchTransactions(),
            get().fetchPointHistory(),
          ]);
          set({ isActionLoading: false });
          return { success: true, transaction: res.data };
        } else {
          set({ error: res.error.message, isActionLoading: false });
          return { success: false, error: res.error };
        }
      } catch (err: any) {
        const error: WalletError = { code: 'UNKNOWN', message: err.message || 'Lỗi chuyển tiền' };
        set({ error: error.message, isActionLoading: false });
        return { success: false, error };
      }
    },

    refund: async (txId: string, reason: string) => {
      set({ isActionLoading: true });
      try {
        const res = await walletService.refund(txId, reason);
        if (res.ok) {
          await Promise.all([
            get().fetchWallet({ force: true }),
            get().fetchTransactions(),
            get().fetchPointHistory(),
          ]);
          set({ isActionLoading: false });
          return true;
        }
        set({ isActionLoading: false });
        return false;
      } catch {
        set({ isActionLoading: false });
        return false;
      }
    },

    toggleHideBalance: async () => {
      const current = get().wallet?.hideBalance ?? false;
      const res = await walletService.setHideBalance(!current);
      if (res.ok) {
        set({ wallet: res.data });
      }
    },

    toggleLockWallet: async (locked?: boolean, pin?: string) => {
      set({ isActionLoading: true, error: null, lockErrorCode: null });
      const res = await walletService.toggleLock(locked, pin);
      if (res.ok) {
        set({ wallet: res.data, isActionLoading: false });
        return true;
      }
      set({ isActionLoading: false, error: res.error.message, lockErrorCode: res.error.code });
      return false;
    },

    setLowBalanceThreshold: async (threshold: number) => {
      const res = await walletService.setLowBalanceThreshold(threshold);
      if (res.ok) {
        set({ wallet: res.data });
      }
    },

    setLimits: async (limits: WalletLimits) => {
      const res = await walletService.setLimits(limits);
      if (res.ok) {
        set({ wallet: res.data });
      }
    },

    fetchPointHistory: async () => {
      const history = await walletService.getPointHistory();
      set({ pointHistory: history });
    },

    fetchVouchers: async (options) => {
      if (
        !options?.force &&
        VOUCHERS_FETCH_TTL_MS > 0 &&
        vouchersLastFetchedAt > 0 &&
        Date.now() - vouchersLastFetchedAt < VOUCHERS_FETCH_TTL_MS
      ) {
        return;
      }
      if (inFlightFetchVouchers) return inFlightFetchVouchers;
      inFlightFetchVouchers = (async () => {
        const vouchers = await walletService.getVouchers();
        vouchersLastFetchedAt = Date.now();
        set({ vouchers });
      })().finally(() => {
        inFlightFetchVouchers = null;
      });
      return inFlightFetchVouchers;
    },

    redeemVoucher: async (params) => {
      set({ isActionLoading: true, error: null });
      const res = await walletService.redeemVoucher(params);
      if (res.ok) {
        await Promise.all([
          get().fetchWallet({ force: true }),
          get().fetchPointHistory(),
          get().fetchVouchers({ force: true }),
        ]);
        set({ isActionLoading: false });
        return { success: true, voucher: res.data.voucher };
      }
      set({ isActionLoading: false, error: res.error.message });
      return { success: false, error: res.error.message };
    },

    markVoucherUsed: async (code, referenceId) => {
      const res = await walletService.markVoucherUsed(code, referenceId);
      if (res.ok) {
        await get().fetchVouchers({ force: true });
        return true;
      }
      return false;
    },

    redeemReward: async (reward) => {
      set({ isActionLoading: true });
      const res = await walletService.redeemReward(reward);
      if (res.ok) {
        await Promise.all([
          get().fetchWallet({ force: true }),
          get().fetchPointHistory(),
          get().fetchVouchers({ force: true }),
        ]);
        set({ isActionLoading: false });
        return { success: true, voucherCode: res.data.voucherCode };
      }
      set({ isActionLoading: false, error: res.error.message });
      return { success: false, error: res.error.message };
    },

    redeemPoints: async (points: number) => {
      set({ isActionLoading: true });
      const res = await walletService.redeemPoints(points);
      if (res.ok) {
        await get().fetchWallet();
        await get().fetchTransactions();
        await get().fetchPointHistory();
        set({ isActionLoading: false });
        return true;
      }
      set({ isActionLoading: false, error: res.error.message });
      return false;
    },

    adjustPoints: (delta: number) => {
      const currentWallet = get().wallet;
      if (!currentWallet) return;
      const newPoints = Math.max(0, currentWallet.points + delta);
      const newTier = calculateTierFromPoints(newPoints);
      const updatedWallet: WalletInfo = {
        ...currentWallet,
        points: newPoints,
        tier: newTier,
      };
      set({ wallet: updatedWallet });
      if (walletMockEnabled()) {
        try {
          const raw = localStorage.getItem('spacein_wallet_mock');
          if (raw) {
            const data = JSON.parse(raw);
            data.points = newPoints;
            data.tier = newTier;
            localStorage.setItem('spacein_wallet_mock', JSON.stringify(data));
          }
        } catch { }
      }
    },

    setPoints: (points: number) => {
      const currentWallet = get().wallet;
      if (!currentWallet) return;
      const newPoints = Math.max(0, points);
      const newTier = calculateTierFromPoints(newPoints);
      const updatedWallet: WalletInfo = {
        ...currentWallet,
        points: newPoints,
        tier: newTier,
      };
      set({ wallet: updatedWallet });
      if (walletMockEnabled()) {
        try {
          const raw = localStorage.getItem('spacein_wallet_mock');
          if (raw) {
            const data = JSON.parse(raw);
            data.points = newPoints;
            data.tier = newTier;
            localStorage.setItem('spacein_wallet_mock', JSON.stringify(data));
          }
        } catch { }
      }
    },

    reset: () => {
      walletLastFetchedAt = 0;
      vouchersLastFetchedAt = 0;
      walletService.clearLocalData();
      set({
        wallet: null,
        transactions: [],
        pointHistory: [],
        vouchers: [],
        totalTransactionsCount: 0,
        currentPage: 1,
        totalPages: 1,
        isLoading: false,
        isActionLoading: false,
        error: null,
        lockErrorCode: null,
        activeTopupSession: null,
      });
    },

    resetMock: async () => {
      walletLastFetchedAt = 0;
      await walletService.resetMock();
      await Promise.all([
        get().fetchWallet({ force: true }),
        get().fetchTransactions(),
        get().fetchPointHistory(),
      ]);
    },
  };
});

