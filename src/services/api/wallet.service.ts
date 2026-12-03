/**
 * Ví điện tử SPACEIN PAY Service Layer
 * Kết nối API Backend (SmartParking.Payment.API / WalletController) và hỗ trợ lưu trữ cục bộ.
 */

import {
  WalletInfo,
  WalletTransaction,
  WalletResult,
  TransactionQuery,
  Page,
  TopupInput,
  TopupSession,
  PayInput,
  WithdrawInput,
  TransferInput,
  WalletLimits,
  TopupPackage,
  PointTransaction,
  RedeemedVoucher,
  LoyaltyVoucherTierKey,
  WalletErrorCode,
  WalletTier,
} from '@/domain/entities/wallet.entity';
import { LOYALTY_VOUCHER_PACKAGES } from '@/pages/customer/wallet/mockParkingVouchers';
import { paymentApiClient, ApiResponse, ApiError } from './apiClient';
import { getVnpayReturnUrl } from './paymentReturn';
import { todayVnDate } from '@/utils/dateTime';

/** The local wallet mock is a dev-only aid: it must never answer for the real backend in a production build. */
export const walletMockEnabled = (): boolean =>
  import.meta.env.DEV === true && import.meta.env.VITE_WALLET_MOCK === 'true';

const walletUnavailable = <T>(err?: unknown): WalletResult<T> => ({
  ok: false,
  error: {
    code: 'NETWORK_ERROR',
    message:
      err instanceof ApiError && err.message
        ? err.message
        : 'Không kết nối được Ví SPACEIN. Vui lòng kiểm tra mạng và thử lại.',
  },
});

// Gateway QR data may be an EMV payload string; only render values the browser can show as an image.
const isImageSource = (value?: string | null): value is string =>
  Boolean(value && (value.startsWith('data:image/') || value.startsWith('https://')));

// ============================================================================
// BACKEND API DTOs (SmartParking.Payment.Application.DTOs)
// ============================================================================

export interface WalletDto {
  id: string;
  balance: number;
  currency: string;
  status: string;
  hasPin: boolean;
  lowBalanceAlertThreshold: number;
  pinFreePaymentLimit: number;
  dailySpendingLimit: number;
  todaySpent: number;
  isLowBalance: boolean;
  createdAt: string;
  loyaltyPoints?: number;
  lifetimeLoyaltyPoints?: number;
  loyaltyTier?: string;
}

export interface WalletTransactionDto {
  id: string;
  transactionType: 'Topup' | 'Withdraw' | 'Payment' | 'Refund' | 'Adjustment' | string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  status: string;
  description: string;
  referenceId?: string | null;
  paymentId?: string | null;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  bankAccountHolder?: string | null;
  createdAt: string;
}

export interface PagedWalletTransactionsDto {
  items: WalletTransactionDto[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface TopupWalletRequest {
  amount: number;
  paymentMethod: 'Vnpay' | 'Payos';
  description?: string;
  returnUrl?: string;
  cancelUrl?: string;
}

export interface TopupWalletResponseDto {
  transactionId?: string | null;
  paymentMethod: string;
  amount: number;
  currentBalance?: number | null;
  paymentUrl?: string | null;
  /** Present when the gateway returns a ready-to-show QR image. */
  qrCode?: string | null;
  status: string;
}

export interface WithdrawWalletRequest {
  amount: number;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  pin: string;
  note?: string;
}

export interface WithdrawWalletResponseDto {
  transactionId: string;
  amount: number;
  remainingBalance: number;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  status: string;
  createdAt: string;
}

export interface PayBookingWithWalletRequest {
  bookingId: string;
  pin?: string;
  note?: string;
}

export interface PayBookingWithWalletResponseDto {
  paymentId: string;
  bookingId: string;
  bookingCode: string;
  amountPaid: number;
  remainingBalance: number;
  status: string;
  paidAt: string;
  isLowBalance?: boolean;
  lowBalanceAlert?: string | null;
}

export interface TransferWalletRequest {
  receiverUserId?: string;
  receiverPhone?: string;
  amount: number;
  pin: string;
  note?: string;
}

export interface TransferWalletResponseDto {
  transactionId: string;
  receiverUserId: string;
  amount: number;
  remainingBalance: number;
  status: string;
  createdAt: string;
  isLowBalance?: boolean;
  lowBalanceAlert?: string | null;
}

export interface WalletQrDto {
  walletId: string;
  userId: string;
  userName: string;
  cardNumber: string;
  qrData: string;
  qrUrl: string;
}

export interface WalletRecipientDto {
  userId: string;
  fullName: string;
  maskedPhone: string;
  isWalletActive: boolean;
}

export interface UpdateWalletSettingsRequest {
  lowBalanceAlertThreshold: number;
  pinFreePaymentLimit: number;
  dailySpendingLimit: number;
}

export interface ToggleWalletLockRequest {
  lock?: boolean;
  reason?: string;
  /** Required to unlock; a wallet locked by too many wrong PINs must use forgot-PIN instead. */
  pin?: string;
}

export interface SetWalletPinRequest {
  pin: string;
  confirmPin: string;
}

export interface ChangeWalletPinRequest {
  oldPin: string;
  newPin: string;
  confirmNewPin: string;
}

export interface ForgotWalletPinRequest {
  channel: string;
}

export interface ForgotWalletPinResponseDto {
  channel: string;
  sentTo: string;
  expiresInSeconds: number;
  devOtp?: string | null;
}

export interface ResetWalletPinRequest {
  otp: string;
  newPin: string;
  confirmNewPin: string;
}

// ============================================================================
// WALLET SERVICE INTERFACE
// ============================================================================

export interface WalletService {
  // Backend API Direct Calls
  apiGetWallet(): Promise<ApiResponse<WalletDto>>;
  apiGetTransactions(page?: number, pageSize?: number, type?: string): Promise<ApiResponse<PagedWalletTransactionsDto>>;
  apiTopup(data: TopupWalletRequest): Promise<ApiResponse<TopupWalletResponseDto>>;
  apiWithdraw(data: WithdrawWalletRequest): Promise<ApiResponse<WithdrawWalletResponseDto>>;
  apiPayBooking(data: PayBookingWithWalletRequest): Promise<ApiResponse<PayBookingWithWalletResponseDto>>;
  apiTransfer(data: TransferWalletRequest): Promise<ApiResponse<TransferWalletResponseDto>>;
  apiGetWalletQr(): Promise<ApiResponse<WalletQrDto>>;
  apiLookupRecipient(phone: string): Promise<ApiResponse<WalletRecipientDto>>;
  apiResolveQr(qrData: string): Promise<ApiResponse<WalletRecipientDto>>;
  apiToggleLock(data?: ToggleWalletLockRequest): Promise<ApiResponse<WalletDto>>;
  apiUpdateSettings(data: UpdateWalletSettingsRequest): Promise<ApiResponse<WalletDto>>;
  apiSetPin(data: SetWalletPinRequest): Promise<ApiResponse<object | null>>;
  apiChangePin(data: ChangeWalletPinRequest): Promise<ApiResponse<object | null>>;
  apiForgotPin(data: ForgotWalletPinRequest): Promise<ApiResponse<ForgotWalletPinResponseDto>>;
  apiResetPin(data: ResetWalletPinRequest): Promise<ApiResponse<object | null>>;

  // High-level Domain Methods
  getWallet(): Promise<WalletResult<WalletInfo>>;
  getTransactions(q?: TransactionQuery): Promise<WalletResult<Page<WalletTransaction>>>;
  getTransactionById(id: string): Promise<WalletResult<WalletTransaction>>;
  initiateTopup(input: TopupInput): Promise<WalletResult<TopupSession>>;
  getTopup(sessionId: string): Promise<WalletResult<TopupSession>>;
  completeTopup(sessionId: string): Promise<WalletResult<WalletTransaction>>;
  pay(input: PayInput): Promise<WalletResult<WalletTransaction>>;
  refund(txId: string, reason: string): Promise<WalletResult<WalletTransaction>>;
  withdraw(input: WithdrawInput): Promise<WalletResult<WalletTransaction>>;
  transfer(input: TransferInput): Promise<WalletResult<WalletTransaction>>;
  toggleLock(locked?: boolean, pin?: string): Promise<WalletResult<WalletInfo>>;
  setLimits(limits: WalletLimits): Promise<WalletResult<WalletInfo>>;
  setLowBalanceThreshold(threshold: number): Promise<WalletResult<WalletInfo>>;
  setHideBalance(hide: boolean): Promise<WalletResult<WalletInfo>>;
  getWalletQr(): Promise<WalletResult<WalletQrDto>>;
  lookupRecipient(phone: string): Promise<WalletResult<WalletRecipientDto>>;
  resolveQr(qrData: string): Promise<WalletResult<WalletRecipientDto>>;
  redeemPoints(points: number): Promise<WalletResult<{ redeemedPoints: number; addedBonus: number; newBalance: number }>>;
  getPointHistory(): Promise<PointTransaction[]>;
  getVouchers(): Promise<RedeemedVoucher[]>;
  redeemVoucher(params: {
    voucherAmount: number;
    tierKey?: LoyaltyVoucherTierKey;
  }): Promise<WalletResult<{ voucher: RedeemedVoucher; redeemedPoints: number; remainingPoints: number }>>;
  markVoucherUsed(code: string, referenceId?: string): Promise<WalletResult<RedeemedVoucher>>;
  redeemReward(reward: { id: string; title: string; points: number }): Promise<WalletResult<{ voucherCode: string; newPoints: number }>>;
  getTopupPackages(): Promise<TopupPackage[]>;
  resetMock(): Promise<void>;
  /** Forget everything stored for the signed-in user (called on logout). */
  clearLocalData(): void;
}

const STORAGE_KEY = 'spacein_wallet_storage_v4';
const IDEMPOTENCY_KEY = 'spacein_wallet_idempotency_v4';

const DEFAULT_PACKAGES: TopupPackage[] = [
  { id: 'pkg-50k', amount: 50000, bonusAmount: 0 },
  { id: 'pkg-100k', amount: 100000, bonusAmount: 0 },
  { id: 'pkg-200k', amount: 200000, bonusAmount: 0, popular: true },
  { id: 'pkg-500k', amount: 500000, bonusAmount: 0 },
  { id: 'pkg-1m', amount: 1000000, bonusAmount: 0 },
];

const INITIAL_WALLET: WalletInfo = {
  id: '',
  userId: '',
  balance: 0,
  withdrawableBalance: 0,
  points: 1250,
  tier: 'Gold',
  cardNumber: '8899 0000 0000 2026',
  status: 'active',
  hasPin: false,
  hideBalance: false,
  lowBalanceThreshold: 50000,
  limits: {
    perTransaction: 1000000,
    perDay: 5000000,
  },
  createdAt: new Date().toISOString(),
};

const INITIAL_TRANSACTIONS: WalletTransaction[] = [];

const INITIAL_POINT_HISTORY: PointTransaction[] = [
  {
    id: 'pt-001',
    type: 'earn',
    points: 50,
    title: 'Tích điểm đỗ xe',
    description: 'Bãi xe ngầm C - 30.000 đ',
    timestamp: '2026-11-04T10:15:00.000Z',
    balanceAfter: 1250,
  },
  {
    id: 'pt-002',
    type: 'redeem',
    points: -200,
    title: 'Đổi voucher đỗ xe',
    description: 'Voucher giảm 20.000 đ (Mã: SP-PARK-20K)',
    timestamp: '2026-11-03T16:20:00.000Z',
    balanceAfter: 1200,
  },
  {
    id: 'pt-003',
    type: 'earn',
    points: 100,
    title: 'Thưởng nạp ví',
    description: 'Thưởng nạp gói 200.000 đ qua VietQR',
    timestamp: '2026-11-02T09:40:00.000Z',
    balanceAfter: 1400,
  },
  {
    id: 'pt-004',
    type: 'earn',
    points: 35,
    title: 'Tích điểm đỗ xe',
    description: 'Bãi xe nhiều tầng A - 25.000 đ',
    timestamp: '2026-11-01T14:10:00.000Z',
    balanceAfter: 1300,
  },
  {
    id: 'pt-005',
    type: 'bonus',
    points: 200,
    title: 'Thưởng chào mừng',
    description: 'Tặng điểm kích hoạt ví SPACEIN PAY',
    timestamp: '2026-10-25T08:00:00.000Z',
    balanceAfter: 1265,
  },
];

const delay = (ms = 100) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Cài đặt Mock dùng cho fallback khi mất kết nối mạng hoặc môi trường thử nghiệm
 */
export class MockWalletService implements WalletService {
  public wallet: WalletInfo;
  public transactions: WalletTransaction[];
  public pointHistory: PointTransaction[] = [...INITIAL_POINT_HISTORY];
  public vouchers: RedeemedVoucher[] = [];
  public sessions: Map<string, TopupSession> = new Map();
  public idempotencyStore: Map<string, any> = new Map();
  public mockPin: string | null = null;

  constructor() {
    this.wallet = { ...INITIAL_WALLET };
    this.transactions = [...INITIAL_TRANSACTIONS];
    this.loadFromStorage();
  }

  // Direct BE API signatures (mock implementation)
  public async apiGetWallet(): Promise<ApiResponse<WalletDto>> {
    return {
      success: true,
      message: 'OK',
      data: {
        id: this.wallet.id,
        balance: this.wallet.balance,
        currency: 'VND',
        status: this.wallet.status === 'locked' ? 'Locked' : 'Active',
        hasPin: this.wallet.hasPin,
        lowBalanceAlertThreshold: this.wallet.lowBalanceThreshold,
        pinFreePaymentLimit: this.wallet.limits.perTransaction,
        dailySpendingLimit: this.wallet.limits.perDay,
        todaySpent: 0,
        isLowBalance: this.wallet.balance < this.wallet.lowBalanceThreshold,
        createdAt: this.wallet.createdAt,
      },
    };
  }

  public async apiGetTransactions(page = 1, pageSize = 20, _type?: string): Promise<ApiResponse<PagedWalletTransactionsDto>> {
    const res = await this.getTransactions({ page, pageSize });
    const items: WalletTransactionDto[] = (res.ok ? res.data.items : []).map((t) => ({
      id: t.id,
      transactionType: t.type === 'topup' ? 'Topup' : t.type === 'withdraw' ? 'Withdraw' : t.type === 'refund' ? 'Refund' : 'Payment',
      amount: Math.abs(t.amount),
      balanceBefore: t.balanceAfter - t.amount,
      balanceAfter: t.balanceAfter,
      status: t.status === 'completed' ? 'Completed' : 'Pending',
      description: t.description,
      referenceId: t.referenceCode,
      bankName: t.paymentMethod?.split(' - ')[0],
      bankAccountNumber: t.paymentMethod?.split(' - ')[1],
      createdAt: t.timestamp,
    }));
    return {
      success: true,
      message: 'OK',
      data: {
        items,
        totalCount: res.ok ? res.data.totalCount : 0,
        page,
        pageSize,
        totalPages: res.ok ? res.data.totalPages : 1,
      },
    };
  }

  public async apiTopup(data: TopupWalletRequest): Promise<ApiResponse<TopupWalletResponseDto>> {
    this.wallet.balance += data.amount;
    this.wallet.withdrawableBalance += data.amount;
    this.saveToStorage();
    return {
      success: true,
      message: 'Nạp tiền vào ví thành công.',
      data: {
        transactionId: `tx-${Date.now()}`,
        paymentMethod: data.paymentMethod,
        amount: data.amount,
        currentBalance: this.wallet.balance,
        paymentUrl: null,
        status: 'Completed',
      },
    };
  }

  public async apiWithdraw(data: WithdrawWalletRequest): Promise<ApiResponse<WithdrawWalletResponseDto>> {
    if (!this.mockPin || data.pin !== this.mockPin) {
      throw new ApiError('Mã PIN không chính xác hoặc ví chưa thiết lập mã PIN.', 400);
    }
    if (this.wallet.balance < data.amount) {
      throw new ApiError('Số dư ví không đủ để rút.', 400);
    }
    this.wallet.balance -= data.amount;
    this.wallet.withdrawableBalance -= data.amount;
    this.saveToStorage();
    return {
      success: true,
      message: 'Rút tiền thành công.',
      data: {
        transactionId: `tx-wd-${Date.now()}`,
        amount: data.amount,
        remainingBalance: this.wallet.balance,
        bankName: data.bankName,
        bankAccountNumber: data.bankAccountNumber,
        bankAccountHolder: data.bankAccountHolder,
        status: 'Completed',
        createdAt: new Date().toISOString(),
      },
    };
  }

  public async apiPayBooking(data: PayBookingWithWalletRequest): Promise<ApiResponse<PayBookingWithWalletResponseDto>> {
    if (!this.mockPin || data.pin !== this.mockPin) {
      throw new ApiError('Vui lòng nhập đúng mã PIN ví để xác nhận thanh toán.', 400);
    }
    return {
      success: true,
      message: 'Thanh toán thành công.',
      data: {
        paymentId: `pay-${Date.now()}`,
        bookingId: data.bookingId,
        bookingCode: `BOOK-${Date.now().toString().slice(-6)}`,
        amountPaid: 30000,
        remainingBalance: this.wallet.balance,
        status: 'Completed',
        paidAt: new Date().toISOString(),
      },
    };
  }

  public async apiTransfer(data: TransferWalletRequest): Promise<ApiResponse<TransferWalletResponseDto>> {
    const res = await this.transfer({
      amount: data.amount,
      recipientPhone: data.receiverPhone || '0900000000',
      pin: data.pin,
      note: data.note,
      idempotencyKey: `transfer-${Date.now()}`,
    });
    if (!res.ok) {
      throw new ApiError(res.error.message, 400);
    }
    return {
      success: true,
      message: 'Chuyển tiền ví thành công.',
      data: {
        transactionId: res.data.id,
        receiverUserId: data.receiverUserId || 'usr-mock-receiver',
        amount: data.amount,
        remainingBalance: res.data.balanceAfter,
        status: 'Completed',
        createdAt: res.data.timestamp,
      },
    };
  }

  public async apiGetWalletQr(): Promise<ApiResponse<WalletQrDto>> {
    const qrRes = await this.getWalletQr();
    return {
      success: true,
      message: 'Lấy mã QR ví thành công.',
      data: qrRes.ok ? qrRes.data : {
        walletId: this.wallet.id,
        userId: this.wallet.userId,
        userName: 'Hội viên SPACEIN',
        cardNumber: this.wallet.cardNumber,
        qrData: `SPACEIN_WALLET:v1:${this.wallet.id}`,
        qrUrl: `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=SPACEIN_WALLET:v1:${this.wallet.id}`,
      },
    };
  }

  public async apiLookupRecipient(phone: string): Promise<ApiResponse<WalletRecipientDto>> {
    const res = await this.lookupRecipient(phone);
    if (!res.ok) throw new ApiError(res.error.message, 404);
    return { success: true, message: 'Tìm thấy người nhận.', data: res.data };
  }

  public async apiResolveQr(qrData: string): Promise<ApiResponse<WalletRecipientDto>> {
    const res = await this.resolveQr(qrData);
    if (!res.ok) throw new ApiError(res.error.message, 400);
    return { success: true, message: 'Giải mã QR thành công.', data: res.data };
  }

  public async apiToggleLock(data?: ToggleWalletLockRequest): Promise<ApiResponse<WalletDto>> {
    const res = await this.toggleLock(data?.lock);
    const w = res.ok ? res.data : this.wallet;
    return {
      success: true,
      message: 'Cập nhật trạng thái khóa ví thành công.',
      data: {
        id: w.id,
        balance: w.balance,
        currency: 'VND',
        status: w.status === 'locked' ? 'Locked' : 'Active',
        hasPin: w.hasPin,
        lowBalanceAlertThreshold: w.lowBalanceThreshold,
        pinFreePaymentLimit: w.limits.perTransaction,
        dailySpendingLimit: w.limits.perDay,
        todaySpent: 0,
        isLowBalance: w.balance < w.lowBalanceThreshold,
        createdAt: w.createdAt,
      },
    };
  }

  public async apiUpdateSettings(data: UpdateWalletSettingsRequest): Promise<ApiResponse<WalletDto>> {
    this.wallet.lowBalanceThreshold = data.lowBalanceAlertThreshold;
    this.wallet.limits = {
      perTransaction: data.pinFreePaymentLimit,
      perDay: data.dailySpendingLimit,
    };
    this.saveToStorage();
    return {
      success: true,
      message: 'Cập nhật hạn mức ví thành công.',
      data: {
        id: this.wallet.id,
        balance: this.wallet.balance,
        currency: 'VND',
        status: this.wallet.status === 'locked' ? 'Locked' : 'Active',
        hasPin: this.wallet.hasPin,
        lowBalanceAlertThreshold: this.wallet.lowBalanceThreshold,
        pinFreePaymentLimit: this.wallet.limits.perTransaction,
        dailySpendingLimit: this.wallet.limits.perDay,
        todaySpent: 0,
        isLowBalance: this.wallet.balance < this.wallet.lowBalanceThreshold,
        createdAt: this.wallet.createdAt,
      },
    };
  }

  public async apiSetPin(data: SetWalletPinRequest): Promise<ApiResponse<object | null>> {
    this.mockPin = data.pin;
    this.wallet.hasPin = true;
    this.saveToStorage();
    return { success: true, message: 'Thiết lập mã PIN ví thành công.', data: null };
  }

  public async apiChangePin(data: ChangeWalletPinRequest): Promise<ApiResponse<object | null>> {
    if (!this.mockPin || data.oldPin !== this.mockPin) throw new ApiError('Mã PIN cũ không chính xác.', 400);
    this.mockPin = data.newPin;
    return { success: true, message: 'Đổi mã PIN thành công.', data: null };
  }

  public async apiForgotPin(data: ForgotWalletPinRequest): Promise<ApiResponse<ForgotWalletPinResponseDto>> {
    return {
      success: true,
      message: 'Đã gửi mã OTP xác nhận.',
      data: {
        channel: data.channel,
        sentTo: 'user@example.com',
        expiresInSeconds: 300,
        devOtp: '123456',
      },
    };
  }

  public async apiResetPin(data: ResetWalletPinRequest): Promise<ApiResponse<object | null>> {
    if (data.otp !== '123456') throw new ApiError('Mã OTP không chính xác.', 400);
    this.mockPin = data.newPin;
    return { success: true, message: 'Đặt lại mã PIN thành công.', data: null };
  }

  public async getWalletQr(): Promise<WalletResult<WalletQrDto>> {
    const qrData = `SPACEIN_WALLET:v1:${this.wallet.id}:0901234567:MOCK_HMAC`;
    return {
      ok: true,
      data: {
        walletId: this.wallet.id,
        userId: this.wallet.userId,
        userName: 'Hội viên SPACEIN',
        cardNumber: this.wallet.cardNumber,
        qrData,
        qrUrl: `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(qrData)}`,
      },
    };
  }

  public async lookupRecipient(phone: string): Promise<WalletResult<WalletRecipientDto>> {
    return {
      ok: true,
      data: {
        userId: 'usr-recipient-01',
        fullName: 'Nguyễn Văn Nhận',
        maskedPhone: phone.slice(0, 3) + '****' + phone.slice(-3),
        isWalletActive: true,
      },
    };
  }

  public async resolveQr(_qrData: string): Promise<WalletResult<WalletRecipientDto>> {
    return {
      ok: true,
      data: {
        userId: 'usr-recipient-qr',
        fullName: 'Chủ Ví Nhận Tiền',
        maskedPhone: '090****888',
        isWalletActive: true,
      },
    };
  }

  public loadFromStorage() {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.wallet && Array.isArray(parsed.transactions)) {
          this.wallet = parsed.wallet;
          this.transactions = parsed.transactions;
          if (Array.isArray(parsed.pointHistory)) {
            this.pointHistory = parsed.pointHistory;
          }
          if (Array.isArray(parsed.vouchers)) {
            this.vouchers = parsed.vouchers;
          }
        }
      }
      const savedIdem = localStorage.getItem(IDEMPOTENCY_KEY);
      if (savedIdem) {
        const parsedIdem = JSON.parse(savedIdem);
        Object.entries(parsedIdem).forEach(([k, v]) => this.idempotencyStore.set(k, v));
      }
    } catch {
      // ignore
    }
  }

  public saveToStorage() {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          wallet: this.wallet,
          transactions: this.transactions,
          pointHistory: this.pointHistory,
          vouchers: this.vouchers,
        })
      );
      const idemObj: Record<string, any> = {};
      this.idempotencyStore.forEach((v, k) => {
        idemObj[k] = v;
      });
      localStorage.setItem(IDEMPOTENCY_KEY, JSON.stringify(idemObj));
      window.dispatchEvent(
        new CustomEvent('spacein_wallet_sync', {
          detail: { balance: this.wallet.balance, wallet: this.wallet },
        })
      );
    } catch {
      // ignore
    }
  }

  private checkMockError(): string | null {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('mockFail');
  }

  public async getWallet(): Promise<WalletResult<WalletInfo>> {
    await delay(50);
    return { ok: true, data: { ...this.wallet } };
  }

  public async getTransactions(query?: TransactionQuery): Promise<WalletResult<Page<WalletTransaction>>> {
    await delay(50);
    let filtered = [...this.transactions];

    if (query?.type && query.type !== 'all') {
      filtered = filtered.filter((t) => t.type === query.type);
    }

    if (query?.from) {
      const fromTime = new Date(query.from).getTime();
      filtered = filtered.filter((t) => new Date(t.timestamp).getTime() >= fromTime);
    }

    if (query?.to) {
      const toTime = new Date(`${query.to}T23:59:59.999Z`).getTime();
      filtered = filtered.filter((t) => new Date(t.timestamp).getTime() <= toTime);
    }

    if (query?.q && query.q.trim()) {
      const qLower = query.q.trim().toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.code.toLowerCase().includes(qLower) ||
          t.title.toLowerCase().includes(qLower) ||
          t.description.toLowerCase().includes(qLower) ||
          (t.lotName && t.lotName.toLowerCase().includes(qLower)) ||
          (t.plateNumber && t.plateNumber.toLowerCase().includes(qLower))
      );
    }

    filtered.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const page = Math.max(1, query?.page || 1);
    const pageSize = Math.max(1, query?.pageSize || 10);
    const totalCount = filtered.length;
    const totalPages = Math.ceil(totalCount / pageSize);
    const startIndex = (page - 1) * pageSize;
    const items = filtered.slice(startIndex, startIndex + pageSize);

    return {
      ok: true,
      data: {
        items,
        totalCount,
        page,
        pageSize,
        totalPages,
      },
    };
  }

  public async getTransactionById(id: string): Promise<WalletResult<WalletTransaction>> {
    await delay(50);
    const found = this.transactions.find((t) => t.id === id || t.code === id);
    if (!found) {
      return { ok: false, error: { code: 'UNKNOWN', message: 'Không tìm thấy giao dịch này' } };
    }
    return { ok: true, data: found };
  }

  public async initiateTopup(input: TopupInput): Promise<WalletResult<TopupSession>> {
    await delay(50);
    if (this.checkMockError() === 'topup') {
      return { ok: false, error: { code: 'NETWORK_ERROR', message: 'Lỗi mô phỏng cổng nạp tiền thất bại' } };
    }

    if (input.amount < 10000) {
      return { ok: false, error: { code: 'UNKNOWN', message: 'Số tiền nạp tối thiểu là 10.000 đ' } };
    }

    const sessionId = `topup-sess-${Date.now()}`;
    const bonus = input.bonusAmount || 0;
    const transferCode = `SPACEIN NAP ${this.wallet.cardNumber.replace(/\s+/g, '').slice(-6)}`;

    const session: TopupSession = {
      id: sessionId,
      amount: input.amount,
      bonusAmount: bonus,
      method: input.method,
      qrUrl: `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=00020101021238580010A00000072701240006970422011003456789010208QRIBFTTA520460115303704540${input.amount}5802VN5914SPACEIN VIETNAM6008TP HCM62280824${encodeURIComponent(transferCode)}6304E8A9`,
      accountNumber: '9920268888',
      accountName: 'CONG TY CP CONG NGHE SPACEIN',
      bankName: 'Ngân hàng Quân Đội (MBBank)',
      transferContent: transferCode,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      status: 'pending',
    };

    this.sessions.set(sessionId, session);
    return { ok: true, data: session };
  }

  public async getTopup(sessionId: string): Promise<WalletResult<TopupSession>> {
    await delay(50);
    const session = this.sessions.get(sessionId);
    if (!session) {
      return { ok: false, error: { code: 'UNKNOWN', message: 'Phiên nạp tiền không tồn tại hoặc đã hết hạn' } };
    }
    return { ok: true, data: session };
  }

  public async completeTopup(sessionId: string): Promise<WalletResult<WalletTransaction>> {
    await delay(50);
    const session = this.sessions.get(sessionId);
    if (!session) {
      return { ok: false, error: { code: 'UNKNOWN', message: 'Phiên nạp tiền không hợp lệ' } };
    }

    if (session.status === 'completed') {
      const existing = this.transactions.find((t) => t.referenceCode === sessionId);
      if (existing) return { ok: true, data: existing };
    }

    const totalCredit = session.amount + session.bonusAmount;
    this.wallet.balance += totalCredit;
    this.wallet.withdrawableBalance += session.amount;

    session.status = 'completed';

    const txCode = `WAL-${todayVnDate().replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const tx: WalletTransaction = {
      id: `tx-${Date.now()}`,
      code: txCode,
      idempotencyKey: `topup-${sessionId}`,
      type: 'topup',
      status: 'completed',
      title: 'Nạp tiền từ ngân hàng',
      description: `Nạp tiền từ ngân hàng qua ${session.method === 'vnpay' ? 'VNPAY' : session.method === 'vietqr' ? 'VietQR' : 'Thẻ ngân hàng'}`,
      amount: totalCredit,
      bonusPortion: session.bonusAmount,
      balanceAfter: this.wallet.balance,
      timestamp: new Date().toISOString(),
      referenceCode: sessionId,
      paymentMethod: session.method === 'vnpay' ? 'Cổng thanh toán VNPay' : session.method === 'vietqr' ? 'VietQR MBBank' : 'Thẻ ghi nợ',
    };

    this.transactions.unshift(tx);
    this.saveToStorage();

    return { ok: true, data: tx };
  }

  public async pay(input: PayInput): Promise<WalletResult<WalletTransaction>> {
    await delay(50);

    if (input.idempotencyKey && this.idempotencyStore.has(input.idempotencyKey)) {
      return { ok: true, data: this.idempotencyStore.get(input.idempotencyKey) };
    }

    if (this.checkMockError() === 'pay') {
      return { ok: false, error: { code: 'NETWORK_ERROR', message: 'Lỗi mô phỏng thanh toán thất bại' } };
    }

    if (this.wallet.status === 'locked') {
      return { ok: false, error: { code: 'WALLET_LOCKED', message: 'SPACEIN PAY của bạn đang bị khóa tạm thời. Vui lòng mở khóa để tiếp tục.' } };
    }

    if (input.amount <= 0) {
      return { ok: false, error: { code: 'UNKNOWN', message: 'Số tiền thanh toán không hợp lệ' } };
    }

    if (this.wallet.balance < input.amount) {
      return {
        ok: false,
        error: {
          code: 'INSUFFICIENT_BALANCE',
          message: `Số dư ví không đủ. Cần thanh toán ${input.amount.toLocaleString('vi-VN')} đ nhưng ví chỉ còn ${this.wallet.balance.toLocaleString('vi-VN')} đ.`,
          details: {
            required: input.amount,
            available: this.wallet.balance,
            missing: input.amount - this.wallet.balance,
          },
        },
      };
    }

    if (!input.pin) {
      return {
        ok: false,
        error: {
          code: 'PIN_REQUIRED',
          message: 'Vui lòng nhập mã PIN ví để xác nhận thanh toán.',
        },
      };
    }

    if (!this.mockPin || input.pin !== this.mockPin) {
      return {
        ok: false,
        error: {
          code: 'PIN_INVALID',
          message: 'Mã PIN ví không chính xác.',
        },
      };
    }

    this.wallet.balance -= input.amount;
    this.wallet.withdrawableBalance = Math.min(this.wallet.withdrawableBalance, this.wallet.balance);

    const earnedPoints = Math.max(1, Math.floor(input.amount / 20000));
    this.wallet.points += earnedPoints;

    const txCode = `WAL-${todayVnDate().replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const tx: WalletTransaction = {
      id: `tx-${Date.now()}`,
      code: txCode,
      idempotencyKey: input.idempotencyKey,
      type: 'parking_fee',
      status: 'completed',
      title: input.title || 'Thanh toán đỗ xe',
      description: input.description,
      amount: -input.amount,
      balanceAfter: this.wallet.balance,
      timestamp: new Date().toISOString(),
      referenceCode: input.orderReferenceId,
      lotName: input.lotName,
      plateNumber: input.plateNumber,
      paymentMethod: 'Ví SPACEIN',
      vat: {
        rate: 0.08,
        amount: Math.round((input.amount * 0.08) / 1.08),
        invoiceNo: `INV-${Date.now().toString().slice(-8)}`,
      },
    };

    this.transactions.unshift(tx);
    if (input.idempotencyKey) {
      this.idempotencyStore.set(input.idempotencyKey, tx);
    }
    this.saveToStorage();

    return { ok: true, data: tx };
  }

  public async refund(txId: string, reason: string): Promise<WalletResult<WalletTransaction>> {
    await delay(50);
    const original = this.transactions.find((t) => t.id === txId || t.code === txId);
    if (!original) {
      return { ok: false, error: { code: 'UNKNOWN', message: 'Không tìm thấy giao dịch gốc để hoàn tiền' } };
    }

    const refundAmount = Math.abs(original.amount);
    this.wallet.balance += refundAmount;
    this.wallet.withdrawableBalance += refundAmount;

    const txCode = `WAL-REF-${todayVnDate().replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const tx: WalletTransaction = {
      id: `tx-ref-${Date.now()}`,
      code: txCode,
      idempotencyKey: `refund-${txId}`,
      type: 'refund',
      status: 'completed',
      title: 'Hoàn tiền vào ví',
      description: `Hoàn tiền: ${reason} (Cho giao dịch ${original.code})`,
      amount: refundAmount,
      balanceAfter: this.wallet.balance,
      timestamp: new Date().toISOString(),
      relatedTransactionId: original.id,
      referenceCode: original.referenceCode,
      lotName: original.lotName,
      paymentMethod: 'Hoàn về Ví SPACEIN',
    };

    this.transactions.unshift(tx);
    this.saveToStorage();

    return { ok: true, data: tx };
  }

  public async withdraw(input: WithdrawInput): Promise<WalletResult<WalletTransaction>> {
    await delay(50);

    if (this.wallet.status === 'locked') {
      return { ok: false, error: { code: 'WALLET_LOCKED', message: 'Ví của bạn đang bị khóa.' } };
    }

    if (!this.mockPin || input.pin !== this.mockPin) {
      return { ok: false, error: { code: 'PIN_INVALID', message: 'Mã PIN ví không chính xác hoặc chưa thiết lập mã PIN.' } };
    }

    if (input.amount < 50000) {
      return { ok: false, error: { code: 'UNKNOWN', message: 'Số tiền rút tối thiểu là 50.000 đ' } };
    }

    if (input.amount > this.wallet.withdrawableBalance) {
      return {
        ok: false,
        error: {
          code: 'INSUFFICIENT_BALANCE',
          message: `Số tiền rút vượt quá số dư khả dụng được phép rút (${this.wallet.withdrawableBalance.toLocaleString('vi-VN')} đ).`,
        },
      };
    }

    this.wallet.balance -= input.amount;
    this.wallet.withdrawableBalance -= input.amount;

    const txCode = `WAL-WD-${todayVnDate().replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const tx: WalletTransaction = {
      id: `tx-wd-${Date.now()}`,
      code: txCode,
      idempotencyKey: input.idempotencyKey,
      type: 'withdraw',
      status: 'pending',
      title: 'Rút tiền về tài khoản ngân hàng',
      description: `Rút tiền về tài khoản ${input.accountNumber} - ${input.accountName} (${input.bankName})`,
      amount: -input.amount,
      balanceAfter: this.wallet.balance,
      timestamp: new Date().toISOString(),
      paymentMethod: `${input.bankName} - ${input.accountNumber}`,
    };

    this.transactions.unshift(tx);
    this.saveToStorage();

    return { ok: true, data: tx };
  }

  public async transfer(input: TransferInput): Promise<WalletResult<WalletTransaction>> {
    await delay(50);

    if (this.wallet.status === 'locked') {
      return { ok: false, error: { code: 'WALLET_LOCKED', message: 'Ví của bạn đang bị khóa.' } };
    }

    if (!this.mockPin || input.pin !== this.mockPin) {
      return { ok: false, error: { code: 'PIN_INVALID', message: 'Mã PIN ví không chính xác hoặc chưa thiết lập mã PIN.' } };
    }

    if (input.amount < 10000) {
      return { ok: false, error: { code: 'UNKNOWN', message: 'Số tiền chuyển tối thiểu là 10.000 đ' } };
    }

    if (input.amount > this.wallet.balance) {
      return {
        ok: false,
        error: {
          code: 'INSUFFICIENT_BALANCE',
          message: `Số dư ví không đủ để thực hiện chuyển tiền (${this.wallet.balance.toLocaleString('vi-VN')} đ).`,
        },
      };
    }

    this.wallet.balance -= input.amount;
    this.wallet.withdrawableBalance = Math.max(0, this.wallet.withdrawableBalance - input.amount);

    const txCode = `WAL-TF-${todayVnDate().replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const tx: WalletTransaction = {
      id: `tx-tf-${Date.now()}`,
      code: txCode,
      idempotencyKey: input.idempotencyKey,
      type: 'transfer',
      status: 'completed',
      title: `Chuyển tiền đến ${input.recipientName || input.recipientPhone}`,
      description: `Chuyển tiền đến ${input.recipientName || 'Người nhận'} (${input.recipientPhone})${input.note ? ` - ${input.note}` : ''}`,
      amount: -input.amount,
      balanceAfter: this.wallet.balance,
      timestamp: new Date().toISOString(),
      paymentMethod: 'Ví SPACEIN',
    };

    this.transactions.unshift(tx);
    this.saveToStorage();

    return { ok: true, data: tx };
  }

  public async toggleLock(locked?: boolean, _pin?: string): Promise<WalletResult<WalletInfo>> {
    await delay(50);
    const nextStatus = locked !== undefined ? (locked ? 'locked' : 'active') : this.wallet.status === 'active' ? 'locked' : 'active';
    this.wallet.status = nextStatus;
    this.saveToStorage();
    return { ok: true, data: { ...this.wallet } };
  }

  public async setLimits(limits: WalletLimits): Promise<WalletResult<WalletInfo>> {
    await delay(50);
    this.wallet.limits = { ...limits };
    this.saveToStorage();
    return { ok: true, data: { ...this.wallet } };
  }

  public async setLowBalanceThreshold(threshold: number): Promise<WalletResult<WalletInfo>> {
    await delay(50);
    this.wallet.lowBalanceThreshold = threshold;
    this.saveToStorage();
    return { ok: true, data: { ...this.wallet } };
  }

  public async setHideBalance(hide: boolean): Promise<WalletResult<WalletInfo>> {
    this.wallet.hideBalance = hide;
    this.saveToStorage();
    return { ok: true, data: { ...this.wallet } };
  }

  public async redeemPoints(points: number): Promise<WalletResult<{ redeemedPoints: number; addedBonus: number; newBalance: number }>> {
    await delay(50);
    if (points <= 0 || points > this.wallet.points) {
      return { ok: false, error: { code: 'UNKNOWN', message: 'Số điểm đổi không hợp lệ' } };
    }
    const addedBonus = Math.floor((points / 100) * 10000);
    this.wallet.points -= points;
    this.wallet.balance += addedBonus;

    const txCode = `WAL-REW-${todayVnDate().replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const tx: WalletTransaction = {
      id: `tx-rew-${Date.now()}`,
      code: txCode,
      idempotencyKey: `redeem-${Date.now()}`,
      type: 'cashback',
      status: 'completed',
      title: 'Đổi điểm thưởng SPACEIN Points',
      description: `Đổi ${points} điểm thành ${addedBonus.toLocaleString('vi-VN')} đ vào số dư ví`,
      amount: addedBonus,
      bonusPortion: addedBonus,
      balanceAfter: this.wallet.balance,
      timestamp: new Date().toISOString(),
      paymentMethod: 'SPACEIN Points Reward',
    };

    const pt: PointTransaction = {
      id: `pt-${Date.now()}`,
      type: 'redeem',
      points: -points,
      title: 'Quy đổi điểm thưởng',
      description: `Đổi ${points} điểm nhận ${addedBonus.toLocaleString('vi-VN')} đ vào ví`,
      timestamp: new Date().toISOString(),
      balanceAfter: this.wallet.points,
    };
    this.pointHistory.unshift(pt);
    this.transactions.unshift(tx);
    this.saveToStorage();

    return {
      ok: true,
      data: {
        redeemedPoints: points,
        addedBonus,
        newBalance: this.wallet.balance,
      },
    };
  }

  public async getPointHistory(): Promise<PointTransaction[]> {
    await delay(50);
    return [...this.pointHistory];
  }

  public async getVouchers(): Promise<RedeemedVoucher[]> {
    await delay(50);
    const now = Date.now();
    return this.vouchers.map((v) => ({
      ...v,
      status:
        v.status === 'available' && new Date(v.expiresAt).getTime() <= now
          ? 'expired'
          : v.status,
    }));
  }

  public async redeemVoucher(params: {
    voucherAmount: number;
    tierKey?: LoyaltyVoucherTierKey;
  }): Promise<WalletResult<{ voucher: RedeemedVoucher; redeemedPoints: number; remainingPoints: number }>> {
    await delay(50);
    const pkg = LOYALTY_VOUCHER_PACKAGES.find(
      (p) =>
        (params.tierKey && p.tierKey === params.tierKey) ||
        p.discountAmount === params.voucherAmount
    );
    if (!pkg) {
      return { ok: false, error: { code: 'UNKNOWN', message: 'Gói voucher không hợp lệ.' } };
    }
    if (this.wallet.points < pkg.pointsCost) {
      return {
        ok: false,
        error: {
          code: 'UNKNOWN',
          message: `Số điểm khả dụng không đủ (cần ${pkg.pointsCost} điểm).`,
        },
      };
    }

    this.wallet.points -= pkg.pointsCost;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + pkg.validityDays * 24 * 60 * 60 * 1000);
    const code = `${pkg.codePrefix}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const voucher: RedeemedVoucher = {
      id: `vch-${Date.now()}`,
      code,
      title: pkg.title,
      description: pkg.description,
      discountAmount: pkg.discountAmount,
      minOrderAmount: pkg.minOrderAmount,
      pointsCost: pkg.pointsCost,
      status: 'available',
      expiresAt: expiresAt.toISOString(),
      usedAt: null,
      createdAt: now.toISOString(),
    };
    this.vouchers.unshift(voucher);

    const pt: PointTransaction = {
      id: `pt-${Date.now()}`,
      type: 'redeem',
      points: -pkg.pointsCost,
      title: `Đổi ${pkg.title}`,
      description: `Đổi ${pkg.pointsCost} điểm lấy ${pkg.title} (Mã: ${code})`,
      timestamp: now.toISOString(),
      balanceAfter: this.wallet.points,
    };
    this.pointHistory.unshift(pt);
    this.saveToStorage();

    return {
      ok: true,
      data: {
        voucher,
        redeemedPoints: pkg.pointsCost,
        remainingPoints: this.wallet.points,
      },
    };
  }

  public async markVoucherUsed(code: string): Promise<WalletResult<RedeemedVoucher>> {
    await delay(30);
    const target = this.vouchers.find((v) => v.code.toUpperCase() === code.trim().toUpperCase());
    if (!target) {
      return { ok: false, error: { code: 'UNKNOWN', message: 'Không tìm thấy voucher.' } };
    }
    target.status = 'used';
    target.usedAt = new Date().toISOString();
    this.saveToStorage();
    return { ok: true, data: { ...target } };
  }

  public async redeemReward(reward: { id: string; title: string; points: number }): Promise<WalletResult<{ voucherCode: string; newPoints: number }>> {
    await delay(50);
    if (reward.points <= 0 || reward.points > this.wallet.points) {
      return { ok: false, error: { code: 'UNKNOWN', message: 'Số điểm không đủ để đổi ưu đãi này' } };
    }

    this.wallet.points -= reward.points;
    const voucherCode = `SP-${reward.id.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const pt: PointTransaction = {
      id: `pt-${Date.now()}`,
      type: 'redeem',
      points: -reward.points,
      title: `Đổi ${reward.title}`,
      description: `Mã ưu đãi: ${voucherCode}`,
      timestamp: new Date().toISOString(),
      balanceAfter: this.wallet.points,
    };
    this.pointHistory.unshift(pt);
    this.saveToStorage();

    return {
      ok: true,
      data: {
        voucherCode,
        newPoints: this.wallet.points,
      },
    };
  }

  public async getTopupPackages(): Promise<TopupPackage[]> {
    return DEFAULT_PACKAGES;
  }

  public async resetMock(): Promise<void> {
    this.wallet = { ...INITIAL_WALLET };
    this.transactions = [...INITIAL_TRANSACTIONS];
    this.idempotencyStore.clear();
    this.sessions.clear();
    this.pointHistory = [...INITIAL_POINT_HISTORY];
    this.vouchers = [];
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(IDEMPOTENCY_KEY);
    }
    this.saveToStorage();
  }

  public clearLocalData(): void {
    this.wallet = { ...INITIAL_WALLET };
    this.transactions = [...INITIAL_TRANSACTIONS];
    this.idempotencyStore.clear();
    this.sessions.clear();
    this.pointHistory = [...INITIAL_POINT_HISTORY];
    this.vouchers = [];
    this.mockPin = null;
    if (typeof window !== 'undefined') {
      [STORAGE_KEY, IDEMPOTENCY_KEY, 'spacein_wallet_mock'].forEach((k) => localStorage.removeItem(k));
    }
  }
}

const HIDE_BALANCE_STORAGE_KEY = 'spacein_wallet_hide_balance';

const readHideBalancePref = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(HIDE_BALANCE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

const writeHideBalancePref = (hide: boolean): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(HIDE_BALANCE_STORAGE_KEY, hide ? 'true' : 'false');
  } catch {
    // Ignore storage access errors
  }
};

/**
 * Cài đặt ApiWalletService kết nối trực tiếp các endpoint Backend của SmartParking.Payment.API
 * Chỉ dùng MockWalletService khi `walletMockEnabled()` bật (dev mode).
 */
export class ApiWalletService implements WalletService {
  private mockService: MockWalletService;
  private pendingSessions: Map<string, TopupSession> = new Map();
  private lastWalletInfo: WalletInfo | null = null;

  constructor(mockService?: MockWalletService) {
    this.mockService = mockService || new MockWalletService();
  }

  // ==========================================================================
  // Direct Backend REST API Calls (matching WalletController.cs)
  // ==========================================================================

  public async apiGetWallet(): Promise<ApiResponse<WalletDto>> {
    return paymentApiClient.get<WalletDto>('/wallet');
  }

  public async apiGetTransactions(
    page = 1,
    pageSize = 20,
    type?: string
  ): Promise<ApiResponse<PagedWalletTransactionsDto>> {
    const params = new URLSearchParams();
    params.append('page', page.toString());
    params.append('pageSize', pageSize.toString());
    if (type) params.append('type', type);
    return paymentApiClient.get<PagedWalletTransactionsDto>(`/wallet/transactions?${params.toString()}`);
  }

  public async apiTopup(data: TopupWalletRequest): Promise<ApiResponse<TopupWalletResponseDto>> {
    return paymentApiClient.post<TopupWalletResponseDto>('/wallet/topup', data);
  }

  public async apiWithdraw(data: WithdrawWalletRequest): Promise<ApiResponse<WithdrawWalletResponseDto>> {
    return paymentApiClient.post<WithdrawWalletResponseDto>('/wallet/withdraw', data);
  }

  public async apiPayBooking(data: PayBookingWithWalletRequest): Promise<ApiResponse<PayBookingWithWalletResponseDto>> {
    return paymentApiClient.post<PayBookingWithWalletResponseDto>('/wallet/pay-booking', data);
  }

  public async apiTransfer(data: TransferWalletRequest): Promise<ApiResponse<TransferWalletResponseDto>> {
    return paymentApiClient.post<TransferWalletResponseDto>('/wallet/transfer', data);
  }

  public async apiGetWalletQr(): Promise<ApiResponse<WalletQrDto>> {
    return paymentApiClient.get<WalletQrDto>('/wallet/qr');
  }

  public async apiLookupRecipient(phone: string): Promise<ApiResponse<WalletRecipientDto>> {
    return paymentApiClient.get<WalletRecipientDto>(`/wallet/recipient?phone=${encodeURIComponent(phone)}`);
  }

  public async apiResolveQr(qrData: string): Promise<ApiResponse<WalletRecipientDto>> {
    return paymentApiClient.post<WalletRecipientDto>('/wallet/resolve-qr', { qrData });
  }

  public async apiToggleLock(data?: ToggleWalletLockRequest): Promise<ApiResponse<WalletDto>> {
    return paymentApiClient.put<WalletDto>('/wallet/lock', data);
  }

  public async apiUpdateSettings(data: UpdateWalletSettingsRequest): Promise<ApiResponse<WalletDto>> {
    return paymentApiClient.put<WalletDto>('/wallet/settings', data);
  }

  public async apiSetPin(data: SetWalletPinRequest): Promise<ApiResponse<object | null>> {
    try {
      const res = await paymentApiClient.post<object | null>('/wallet/pin', data);
      if (this.lastWalletInfo) {
        this.lastWalletInfo = { ...this.lastWalletInfo, hasPin: true };
      }
      if (walletMockEnabled()) {
        this.mockService.wallet.hasPin = true;
        this.mockService.saveToStorage();
      }
      return res;
    } catch (err: any) {
      if (err instanceof ApiError && err.status) {
        throw err;
      }
      if (!walletMockEnabled()) throw err;
      return this.mockService.apiSetPin(data);
    }
  }

  public async apiChangePin(data: ChangeWalletPinRequest): Promise<ApiResponse<object | null>> {
    try {
      return await paymentApiClient.put<object | null>('/wallet/pin', data);
    } catch (err: any) {
      if (err instanceof ApiError && err.status) {
        throw err;
      }
      if (!walletMockEnabled()) throw err;
      return this.mockService.apiChangePin(data);
    }
  }

  public async apiForgotPin(data: ForgotWalletPinRequest): Promise<ApiResponse<ForgotWalletPinResponseDto>> {
    try {
      return await paymentApiClient.post<ForgotWalletPinResponseDto>('/wallet/pin/forgot', data);
    } catch (err: any) {
      if (err instanceof ApiError && err.status) {
        throw err;
      }
      if (!walletMockEnabled()) throw err;
      return this.mockService.apiForgotPin(data);
    }
  }

  public async apiResetPin(data: ResetWalletPinRequest): Promise<ApiResponse<object | null>> {
    try {
      return await paymentApiClient.put<object | null>('/wallet/pin/reset', data);
    } catch (err: any) {
      if (err instanceof ApiError && err.status) {
        throw err;
      }
      if (!walletMockEnabled()) throw err;
      return this.mockService.apiResetPin(data);
    }
  }

  // ==========================================================================
  // High-Level Domain Methods
  // ==========================================================================

  public async getWallet(): Promise<WalletResult<WalletInfo>> {
    try {
      const res = await this.apiGetWallet();
      if (res.success && res.data) {
        const walletInfo = this.mapWalletDtoToInfo(res.data);
        return { ok: true, data: walletInfo };
      }
    } catch (err) {
      if (!walletMockEnabled()) return walletUnavailable(err);
    }
    return walletMockEnabled() ? this.mockService.getWallet() : walletUnavailable();
  }

  public async getTransactions(query?: TransactionQuery): Promise<WalletResult<Page<WalletTransaction>>> {
    try {
      let beType: string | undefined;
      if (query?.type && query.type !== 'all') {
        if (query.type === 'topup') beType = 'Topup';
        else if (query.type === 'withdraw') beType = 'Withdraw';
        else if (query.type === 'parking_fee' || query.type === 'reservation_fee' || query.type === 'subscription_fee') beType = 'Payment';
        else if (query.type === 'refund') beType = 'Refund';
      }

      const res = await this.apiGetTransactions(query?.page || 1, query?.pageSize || 20, beType);
      if (res.success && res.data && Array.isArray(res.data.items)) {
        const paged = res.data;
        const items = paged.items.map((dto) => this.mapTransactionDto(dto));
        return {
          ok: true,
          data: {
            items,
            totalCount: paged.totalCount,
            page: paged.page,
            pageSize: paged.pageSize,
            totalPages: paged.totalPages,
          },
        };
      }
    } catch (err) {
      if (!walletMockEnabled()) return walletUnavailable(err);
    }
    return walletMockEnabled() ? this.mockService.getTransactions(query) : walletUnavailable();
  }

  public async getTransactionById(id: string): Promise<WalletResult<WalletTransaction>> {
    if (walletMockEnabled()) {
      return this.mockService.getTransactionById(id);
    }
    return {
      ok: false,
      error: { code: 'UNKNOWN', message: 'Không tìm thấy chi tiết giao dịch.' },
    };
  }

  public async initiateTopup(input: TopupInput): Promise<WalletResult<TopupSession>> {
    try {
      // Direct (credit without paying) is refused by the backend for users; cards go through the VNPay gateway.
      const isPayos = input.method === 'vietqr';
      const beMethod = isPayos ? 'Payos' : 'Vnpay';
      const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';

      const res = await this.apiTopup({
        amount: input.amount,
        paymentMethod: beMethod,
        description: `Nạp ${input.amount.toLocaleString('vi-VN')} đ vào ví SPACEIN`,
        returnUrl: isPayos ? `${origin}/payment/payos-return` : getVnpayReturnUrl(),
        cancelUrl: isPayos ? `${origin}/payment/payos-return?status=CANCELLED` : `${origin}/wallet`,
      });

      if (res.success && res.data) {
        const data = res.data;
        const sessionId = data.transactionId || `topup-sess-${Date.now()}`;

        // Only what the gateway returned: no bank account or QR is invented on the client.
        const session: TopupSession = {
          id: sessionId,
          amount: input.amount,
          bonusAmount: input.bonusAmount || 0,
          method: input.method,
          paymentUrl: data.paymentUrl || undefined,
          qrUrl: isImageSource(data.qrCode) ? data.qrCode : undefined,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          status: 'pending',
        };

        this.pendingSessions.set(sessionId, session);
        return { ok: true, data: session };
      }
      if (!walletMockEnabled()) return walletUnavailable();
    } catch (err) {
      if (!walletMockEnabled()) return walletUnavailable(err);
    }
    return walletMockEnabled() ? this.mockService.initiateTopup(input) : walletUnavailable();
  }

  public async getTopup(sessionId: string): Promise<WalletResult<TopupSession>> {
    const session = this.pendingSessions.get(sessionId);
    if (session) return { ok: true, data: session };
    return walletMockEnabled() ? this.mockService.getTopup(sessionId) : walletUnavailable();
  }

  /**
   * Never credits money: it only re-reads the transaction the gateway callback settles on the backend.
   */
  public async completeTopup(sessionId: string): Promise<WalletResult<WalletTransaction>> {
    if (walletMockEnabled() && !this.pendingSessions.has(sessionId) && this.mockService.sessions.has(sessionId)) {
      return this.mockService.completeTopup(sessionId);
    }
    try {
      // The topup response carries the gateway PaymentTransaction id, not the wallet ledger row id,
      // so check the payment first and then find its ledger row by the shared transaction reference.
      const payment = await paymentApiClient.get<{ status: string | number; transactionReference: string }>(
        `/payments/${encodeURIComponent(sessionId)}`,
      );
      const paymentStatus = String(payment.data?.status ?? '').toLowerCase();
      const paymentCompleted = paymentStatus === 'completed' || paymentStatus === 'success' || paymentStatus === '2';
      const res = paymentCompleted ? await this.apiGetTransactions(1, 20, 'Topup') : undefined;
      const dto = res?.data?.items?.find(
        (t) => t.id === sessionId || (!!payment.data?.transactionReference && t.referenceId === payment.data.transactionReference),
      );
      if (dto && (dto.status || '').toLowerCase() === 'completed') {
        this.pendingSessions.delete(sessionId);
        return { ok: true, data: this.mapTransactionDto(dto) };
      }
      return {
        ok: false,
        error: {
          code: 'UNKNOWN',
          message: 'Chưa nhận được tiền nạp. Nếu bạn đã thanh toán, vui lòng đợi ít phút rồi bấm kiểm tra lại.',
        },
      };
    } catch (err) {
      return walletUnavailable(err);
    }
  }

  public async pay(input: PayInput): Promise<WalletResult<WalletTransaction>> {
    const isGuid = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(input.orderReferenceId);
    if (isGuid) {
      try {
        const res = await this.apiPayBooking({
          bookingId: input.orderReferenceId,
          pin: input.pin,
          note: input.description,
        });

        if (res.success && res.data) {
          const data = res.data;
          const isConfirming = String(data.status || '').toLowerCase() === 'confirming';
          const tx: WalletTransaction = {
            id: data.paymentId,
            code: data.bookingCode || `WAL-PAY-${data.paymentId.replace(/-/g, '').slice(0, 8)}`,
            idempotencyKey: input.idempotencyKey,
            type: 'reservation_fee',
            status: isConfirming ? 'pending' : 'completed',
            title: input.title || 'Thanh toán phí giữ chỗ',
            description: input.description,
            amount: -Number(data.amountPaid),
            balanceAfter: Number(data.remainingBalance),
            timestamp: data.paidAt,
            referenceCode: data.bookingCode,
            lotName: input.lotName,
            plateNumber: input.plateNumber,
            paymentMethod: 'Ví SPACEIN',
          };
          if (walletMockEnabled()) {
            this.mockService.wallet.balance = tx.balanceAfter;
            this.mockService.transactions.unshift(tx);
            this.mockService.saveToStorage();
          }
          return { ok: true, data: tx };
        }
      } catch (err: any) {
        if (err instanceof ApiError) {
          let code: WalletErrorCode = 'UNKNOWN';
          const msgLower = (err.message || '').toLowerCase();
          if (err.code === 'INSUFFICIENT_WALLET_BALANCE' || msgLower.includes('số dư') || msgLower.includes('không đủ')) code = 'INSUFFICIENT_BALANCE';
          else if (err.code === 'WALLET_LOCKED' || msgLower.includes('khóa')) code = 'WALLET_LOCKED';
          else if (err.code === 'PIN_REQUIRED' || err.code === 'WALLET_PIN_NOT_SET') code = 'PIN_REQUIRED';
          else if (err.code === 'INVALID_WALLET_PIN') code = 'PIN_INVALID';
          else if (err.code === 'DAILY_SPENDING_LIMIT_EXCEEDED') code = 'LIMIT_EXCEEDED';
          return { ok: false, error: { code, message: err.message } };
        }
      }
    }
    return walletMockEnabled() ? this.mockService.pay(input) : walletUnavailable();
  }

  public async refund(txId: string, reason: string): Promise<WalletResult<WalletTransaction>> {
    return walletMockEnabled()
      ? this.mockService.refund(txId, reason)
      : {
          ok: false,
          error: {
            code: 'UNKNOWN',
            message: 'Hoàn tiền được xử lý tự động qua hệ thống khi huỷ đặt chỗ.',
          },
        };
  }

  public async withdraw(input: WithdrawInput): Promise<WalletResult<WalletTransaction>> {
    try {
      const res = await this.apiWithdraw({
        amount: input.amount,
        bankName: input.bankName,
        bankAccountNumber: input.accountNumber,
        bankAccountHolder: input.accountName,
        pin: input.pin,
        note: `Rút tiền về tài khoản ${input.bankName} (${input.accountNumber})`,
      });

      if (res.success && res.data) {
        const data = res.data;
        const tx: WalletTransaction = {
          id: data.transactionId,
          code: `WAL-WD-${data.transactionId.replace(/-/g, '').slice(0, 8).toUpperCase()}`,
          idempotencyKey: input.idempotencyKey,
          type: 'withdraw',
          status: 'pending',
          title: 'Rút tiền về tài khoản ngân hàng',
          description: `Rút tiền về tài khoản ${data.bankAccountNumber} - ${data.bankAccountHolder} (${data.bankName})`,
          amount: -Number(data.amount),
          balanceAfter: Number(data.remainingBalance),
          timestamp: data.createdAt,
          paymentMethod: `${data.bankName} - ${data.bankAccountNumber}`,
        };
        if (walletMockEnabled()) {
          this.mockService.wallet.balance = tx.balanceAfter;
          this.mockService.transactions.unshift(tx);
          this.mockService.saveToStorage();
        }
        return { ok: true, data: tx };
      }
    } catch (err: any) {
      if (err instanceof ApiError && err.status) {
        let code: WalletErrorCode = 'UNKNOWN';
        const msgLower = (err.message || '').toLowerCase();
        if (msgLower.includes('số dư') || msgLower.includes('không đủ')) code = 'INSUFFICIENT_BALANCE';
        else if (err.code === 'WALLET_LOCKED' || msgLower.includes('khóa')) code = 'WALLET_LOCKED';
        else if (err.code === 'INVALID_WALLET_PIN' || msgLower.includes('pin')) code = 'PIN_INVALID';
        return { ok: false, error: { code, message: err.message } };
      }
    }
    return walletMockEnabled() ? this.mockService.withdraw(input) : walletUnavailable();
  }

  public async transfer(input: TransferInput): Promise<WalletResult<WalletTransaction>> {
    try {
      const res = await this.apiTransfer({
        receiverPhone: input.recipientPhone,
        ...(input.recipientUserId ? { receiverUserId: input.recipientUserId } : {}),
        amount: input.amount,
        pin: input.pin,
        note: input.note,
      });

      if (res.success && res.data) {
        const data = res.data;
        const tx: WalletTransaction = {
          id: data.transactionId,
          code: `WAL-TR-${data.transactionId.replace(/-/g, '').slice(0, 8).toUpperCase()}`,
          idempotencyKey: input.idempotencyKey,
          type: 'transfer',
          status: 'completed',
          title: 'Chuyển tiền ví SPACEIN',
          description: input.note || `Chuyển tiền đến số điện thoại ${input.recipientPhone}`,
          amount: -Number(data.amount),
          balanceAfter: Number(data.remainingBalance),
          timestamp: data.createdAt,
          paymentMethod: 'Ví SPACEIN',
        };
        if (walletMockEnabled()) {
          this.mockService.wallet.balance = tx.balanceAfter;
          this.mockService.transactions.unshift(tx);
          this.mockService.saveToStorage();
        }
        return { ok: true, data: tx };
      }
    } catch (err: any) {
      if (err instanceof ApiError && err.status) {
        let code: WalletErrorCode = 'UNKNOWN';
        const msgLower = (err.message || '').toLowerCase();
        if (msgLower.includes('số dư') || msgLower.includes('không đủ')) code = 'INSUFFICIENT_BALANCE';
        else if (err.code === 'WALLET_LOCKED' || msgLower.includes('khóa')) code = 'WALLET_LOCKED';
        else if (err.code === 'INVALID_WALLET_PIN' || msgLower.includes('pin')) code = 'PIN_INVALID';
        return { ok: false, error: { code, message: err.message } };
      }
    }
    return walletMockEnabled() ? this.mockService.transfer(input) : walletUnavailable();
  }

  public async toggleLock(locked?: boolean, pin?: string): Promise<WalletResult<WalletInfo>> {
    try {
      const res = await this.apiToggleLock({ lock: locked, pin });
      if (res.success && res.data) {
        const updated = this.mapWalletDtoToInfo(res.data);
        return { ok: true, data: updated };
      }
    } catch (err: any) {
      if (err instanceof ApiError && err.status) {
        return {
          ok: false,
          error: {
            code:
              err.code === 'INVALID_WALLET_PIN'
                ? 'PIN_INVALID'
                : err.code === 'WALLET_LOCKED_BY_PIN_ATTEMPTS'
                  ? 'WALLET_LOCKED'
                  : 'UNKNOWN',
            message: err.message,
          },
        };
      }
    }
    return walletMockEnabled() ? this.mockService.toggleLock(locked, pin) : walletUnavailable();
  }

  public async setLimits(limits: WalletLimits): Promise<WalletResult<WalletInfo>> {
    try {
      let currentThreshold = this.lastWalletInfo?.lowBalanceThreshold;
      if (currentThreshold === undefined && !walletMockEnabled()) {
        const current = await this.getWallet();
        if (current.ok) currentThreshold = current.data.lowBalanceThreshold;
      }
      if (currentThreshold === undefined && walletMockEnabled()) {
        currentThreshold = this.mockService.wallet.lowBalanceThreshold;
      }
      const res = await this.apiUpdateSettings({
        lowBalanceAlertThreshold: currentThreshold ?? 50000,
        pinFreePaymentLimit: limits.perTransaction,
        dailySpendingLimit: limits.perDay,
      });
      if (res.success && res.data) {
        const updated = this.mapWalletDtoToInfo(res.data);
        return { ok: true, data: updated };
      }
    } catch (err: any) {
      if (err instanceof ApiError && err.status) {
        return { ok: false, error: { code: 'UNKNOWN', message: err.message } };
      }
    }
    return walletMockEnabled() ? this.mockService.setLimits(limits) : walletUnavailable();
  }

  public async setLowBalanceThreshold(threshold: number): Promise<WalletResult<WalletInfo>> {
    try {
      let currentLimits = this.lastWalletInfo?.limits;
      if (!currentLimits && !walletMockEnabled()) {
        const current = await this.getWallet();
        if (current.ok) currentLimits = current.data.limits;
      }
      if (!currentLimits && walletMockEnabled()) {
        currentLimits = this.mockService.wallet.limits;
      }
      const resolvedLimits = currentLimits || { perTransaction: 1000000, perDay: 5000000 };
      const res = await this.apiUpdateSettings({
        lowBalanceAlertThreshold: threshold,
        pinFreePaymentLimit: resolvedLimits.perTransaction,
        dailySpendingLimit: resolvedLimits.perDay,
      });
      if (res.success && res.data) {
        const updated = this.mapWalletDtoToInfo(res.data);
        return { ok: true, data: updated };
      }
    } catch (err: any) {
      if (err instanceof ApiError && err.status) {
        return { ok: false, error: { code: 'UNKNOWN', message: err.message } };
      }
    }
    return walletMockEnabled() ? this.mockService.setLowBalanceThreshold(threshold) : walletUnavailable();
  }

  public async getWalletQr(): Promise<WalletResult<WalletQrDto>> {
    try {
      const res = await this.apiGetWalletQr();
      if (res.success && res.data) {
        return { ok: true, data: res.data };
      }
    } catch (err: any) {
      if (err instanceof ApiError && err.status) {
        return { ok: false, error: { code: 'UNKNOWN', message: err.message } };
      }
    }
    return walletMockEnabled() ? this.mockService.getWalletQr() : walletUnavailable();
  }

  public async lookupRecipient(phone: string): Promise<WalletResult<WalletRecipientDto>> {
    try {
      const res = await this.apiLookupRecipient(phone);
      if (res.success && res.data) {
        return { ok: true, data: res.data };
      }
    } catch (err: any) {
      if (err instanceof ApiError && err.status) {
        return { ok: false, error: { code: 'UNKNOWN', message: err.message } };
      }
    }
    return walletMockEnabled() ? this.mockService.lookupRecipient(phone) : walletUnavailable();
  }

  public async resolveQr(qrData: string): Promise<WalletResult<WalletRecipientDto>> {
    try {
      const res = await this.apiResolveQr(qrData);
      if (res.success && res.data) {
        return { ok: true, data: res.data };
      }
    } catch (err: any) {
      if (err instanceof ApiError && err.status) {
        return { ok: false, error: { code: 'UNKNOWN', message: err.message } };
      }
    }
    return walletMockEnabled() ? this.mockService.resolveQr(qrData) : walletUnavailable();
  }

  public async setHideBalance(hide: boolean): Promise<WalletResult<WalletInfo>> {
    if (walletMockEnabled()) {
      return this.mockService.setHideBalance(hide);
    }
    writeHideBalancePref(hide);
    if (!this.lastWalletInfo) {
      const cur = await this.getWallet();
      if (!cur.ok) return cur;
    }
    this.lastWalletInfo = { ...this.lastWalletInfo!, hideBalance: hide };
    return { ok: true, data: this.lastWalletInfo };
  }

  public async redeemPoints(points: number): Promise<WalletResult<{ redeemedPoints: number; addedBonus: number; newBalance: number }>> {
    if (walletMockEnabled()) {
      return this.mockService.redeemPoints(points);
    }
    try {
      const res = await paymentApiClient.post<{
        redeemedPoints: number;
        addedBonusVnd: number;
        remainingPoints: number;
        lifetimePoints: number;
        tier: string;
        newWalletBalance: number;
      }>('/wallet/loyalty/redeem', { points });

      if (!res.success || !res.data) {
        return {
          ok: false,
          error: { code: 'UNKNOWN', message: res.message || 'Quy đổi điểm thất bại.' },
        };
      }

      return {
        ok: true,
        data: {
          redeemedPoints: res.data.redeemedPoints,
          addedBonus: Number(res.data.addedBonusVnd),
          newBalance: Number(res.data.newWalletBalance),
        },
      };
    } catch (err) {
      return walletUnavailable(err);
    }
  }

  public async getPointHistory(): Promise<PointTransaction[]> {
    if (walletMockEnabled()) {
      return this.mockService.getPointHistory();
    }
    try {
      const res = await paymentApiClient.get<{
        items: Array<{
          id: string;
          transactionType: string;
          pointsDelta: number;
          balanceAfter: number;
          description: string;
          referenceId?: string | null;
          createdAt: string;
        }>;
      }>('/wallet/loyalty/history?page=1&pageSize=30');

      if (!res.success || !res.data?.items) {
        return [];
      }

      return res.data.items.map((item) => ({
        id: item.id,
        type: item.transactionType.toLowerCase() === 'redeem' ? 'redeem' : 'earn',
        points: item.pointsDelta,
        title: item.transactionType === 'Redeem' ? 'Đổi điểm thưởng' : item.transactionType === 'Clawback' ? 'Thu hồi điểm' : 'Tích điểm đỗ xe',
        description: item.description,
        balanceAfter: item.balanceAfter,
        timestamp: item.createdAt,
        referenceId: item.referenceId ?? undefined,
      }));
    } catch {
      return [];
    }
  }

  public async getVouchers(): Promise<RedeemedVoucher[]> {
    if (walletMockEnabled()) {
      return this.mockService.getVouchers();
    }
    try {
      const res = await paymentApiClient.get<
        Array<{
          id: string;
          code: string;
          title: string;
          description: string;
          discountAmount: number;
          minOrderAmount: number;
          pointsCost: number;
          status: string;
          expiresAt: string;
          usedAt?: string | null;
          createdAt: string;
        }>
      >('/wallet/loyalty/vouchers');

      if (!res.success || !Array.isArray(res.data)) {
        return [];
      }

      return res.data.map((item) => ({
        id: item.id,
        code: item.code,
        title: item.title,
        description: item.description,
        discountAmount: Number(item.discountAmount),
        minOrderAmount: Number(item.minOrderAmount),
        pointsCost: Number(item.pointsCost),
        status:
          item.status === 'used'
            ? 'used'
            : item.status === 'expired'
              ? 'expired'
              : 'available',
        expiresAt: item.expiresAt,
        usedAt: item.usedAt ?? null,
        createdAt: item.createdAt,
      }));
    } catch {
      return [];
    }
  }

  public async redeemVoucher(params: {
    voucherAmount: number;
    tierKey?: LoyaltyVoucherTierKey;
  }): Promise<WalletResult<{ voucher: RedeemedVoucher; redeemedPoints: number; remainingPoints: number }>> {
    if (walletMockEnabled()) {
      return this.mockService.redeemVoucher(params);
    }
    try {
      const res = await paymentApiClient.post<{
        voucher: {
          id: string;
          code: string;
          title: string;
          description: string;
          discountAmount: number;
          minOrderAmount: number;
          pointsCost: number;
          status: string;
          expiresAt: string;
          usedAt?: string | null;
          createdAt: string;
        };
        redeemedPoints: number;
        remainingPoints: number;
        lifetimePoints: number;
        tier: string;
      }>('/wallet/loyalty/redeem-voucher', {
        voucherAmount: params.voucherAmount,
        tierKey: params.tierKey,
      });

      if (!res.success || !res.data?.voucher) {
        return {
          ok: false,
          error: { code: 'UNKNOWN', message: res.message || 'Đổi voucher thất bại.' },
        };
      }

      const v = res.data.voucher;
      return {
        ok: true,
        data: {
          voucher: {
            id: v.id,
            code: v.code,
            title: v.title,
            description: v.description,
            discountAmount: Number(v.discountAmount),
            minOrderAmount: Number(v.minOrderAmount),
            pointsCost: Number(v.pointsCost),
            status: v.status === 'used' ? 'used' : v.status === 'expired' ? 'expired' : 'available',
            expiresAt: v.expiresAt,
            usedAt: v.usedAt ?? null,
            createdAt: v.createdAt,
          },
          redeemedPoints: res.data.redeemedPoints,
          remainingPoints: res.data.remainingPoints,
        },
      };
    } catch (err) {
      return walletUnavailable(err);
    }
  }

  public async markVoucherUsed(code: string, referenceId?: string): Promise<WalletResult<RedeemedVoucher>> {
    if (walletMockEnabled()) {
      return this.mockService.markVoucherUsed(code);
    }
    try {
      const res = await paymentApiClient.post<{
        id: string;
        code: string;
        title: string;
        description: string;
        discountAmount: number;
        minOrderAmount: number;
        pointsCost: number;
        status: string;
        expiresAt: string;
        usedAt?: string | null;
        createdAt: string;
      }>(`/wallet/loyalty/vouchers/${encodeURIComponent(code)}/use`, { referenceId });

      if (!res.success || !res.data) {
        return {
          ok: false,
          error: { code: 'UNKNOWN', message: res.message || 'Không thể cập nhật trạng thái voucher.' },
        };
      }

      const v = res.data;
      return {
        ok: true,
        data: {
          id: v.id,
          code: v.code,
          title: v.title,
          description: v.description,
          discountAmount: Number(v.discountAmount),
          minOrderAmount: Number(v.minOrderAmount),
          pointsCost: Number(v.pointsCost),
          status: v.status === 'used' ? 'used' : v.status === 'expired' ? 'expired' : 'available',
          expiresAt: v.expiresAt,
          usedAt: v.usedAt ?? null,
          createdAt: v.createdAt,
        },
      };
    } catch (err) {
      return walletUnavailable(err);
    }
  }

  public async redeemReward(reward: { id: string; title: string; points: number }): Promise<WalletResult<{ voucherCode: string; newPoints: number }>> {
    if (walletMockEnabled()) {
      return this.mockService.redeemReward(reward);
    }
    const discountAmount = reward.points >= 200 ? 20000 : reward.points >= 100 ? 10000 : 5000;
    const res = await this.redeemVoucher({ voucherAmount: discountAmount });
    if (res.ok) {
      return {
        ok: true,
        data: {
          voucherCode: res.data.voucher.code,
          newPoints: res.data.remainingPoints,
        },
      };
    }
    return res;
  }

  public async getTopupPackages(): Promise<TopupPackage[]> {
    return walletMockEnabled() ? this.mockService.getTopupPackages() : DEFAULT_PACKAGES;
  }

  public async resetMock(): Promise<void> {
    this.pendingSessions.clear();
    this.lastWalletInfo = null;
    await this.mockService.resetMock();
  }

  public clearLocalData(): void {
    this.pendingSessions.clear();
    this.lastWalletInfo = null;
    if (typeof window !== 'undefined') {
      localStorage.removeItem(HIDE_BALANCE_STORAGE_KEY);
    }
    this.mockService.clearLocalData();
  }

  private mapWalletDtoToInfo(dto: WalletDto): WalletInfo {
    const balanceNum = Number(dto.balance);
    const hideBalance = walletMockEnabled()
      ? (this.mockService.wallet.hideBalance ?? false)
      : readHideBalancePref();
    const walletInfo: WalletInfo = {
      id: dto.id,
      userId: dto.id,
      balance: balanceNum,
      withdrawableBalance: balanceNum,
      points: dto.loyaltyPoints ?? 0,
      lifetimePoints: dto.lifetimeLoyaltyPoints ?? dto.loyaltyPoints ?? 0,
      tier: (dto.loyaltyTier as WalletTier) || 'Standard',
      cardNumber: this.formatCardNumber(dto.id),
      status: dto.status?.toLowerCase() === 'locked' ? 'locked' : 'active',
      hasPin: dto.hasPin ?? false,
      hideBalance,
      lowBalanceThreshold: Number(dto.lowBalanceAlertThreshold ?? 50000),
      limits: {
        perTransaction: Number(dto.pinFreePaymentLimit ?? 1000000),
        perDay: Number(dto.dailySpendingLimit ?? 5000000),
      },
      createdAt: dto.createdAt,
    };
    this.lastWalletInfo = walletInfo;
    if (walletMockEnabled()) {
      this.mockService.wallet = { ...walletInfo };
      this.mockService.saveToStorage();
    }
    return walletInfo;
  }

  private formatCardNumber(id: string): string {
    const clean = id.replace(/[^0-9a-zA-Z]/g, '').padEnd(16, '8');
    return `8899 ${clean.slice(0, 4).toUpperCase()} ${clean.slice(4, 8).toUpperCase()} 2026`;
  }

  private mapTransactionDto(dto: WalletTransactionDto): WalletTransaction {
    const typeUpper = (dto.transactionType || '').toUpperCase();
    let type: WalletTransaction['type'] = 'parking_fee';
    let title = dto.description || 'Giao dịch ví SPACEIN';
    let isDeduction = true;

    if (typeUpper === 'TOPUP') {
      type = 'topup';
      title = 'Nạp tiền từ ngân hàng';
      isDeduction = false;
    } else if (typeUpper === 'WITHDRAW') {
      type = 'withdraw';
      title = dto.bankName ? `Rút tiền về ${dto.bankName}` : 'Rút tiền về tài khoản ngân hàng';
      isDeduction = true;
    } else if (typeUpper === 'TRANSFEROUT') {
      type = 'transfer';
      title = dto.description?.startsWith('Chuyển tiền đến')
        ? dto.description.split(' - ')[0].trim()
        : 'Chuyển tiền ví SPACEIN';
      isDeduction = true;
    } else if (typeUpper === 'TRANSFERIN') {
      type = 'transfer';
      title = dto.description?.startsWith('Nhận tiền từ')
        ? dto.description.split(' - ')[0].trim()
        : 'Nhận tiền ví SPACEIN';
      isDeduction = false;
    } else if (typeUpper === 'REFUND') {
      type = 'refund';
      title = 'Hoàn tiền đỗ xe';
      isDeduction = false;
    } else if (typeUpper === 'PAYMENT') {
      const isReservation = dto.description?.toLowerCase().includes('giữ chỗ') || dto.description?.toLowerCase().includes('đặt trước');
      type = isReservation ? 'reservation_fee' : 'parking_fee';
      title = isReservation ? 'Thanh toán giữ chỗ' : 'Thanh toán đỗ xe';
      isDeduction = true;
    } else if (typeUpper === 'ADJUSTMENT') {
      type = 'adjustment';
      title = 'Điều chỉnh số dư ví';
      isDeduction = Number(dto.balanceAfter) < Number(dto.balanceBefore);
    } else {
      type = 'reservation_fee';
      title = 'Thanh toán đỗ xe';
      isDeduction = true;
    }

    const amt = Math.abs(Number(dto.amount));
    const finalAmount = isDeduction ? -amt : amt;

    return {
      id: dto.id,
      code: dto.referenceId?.startsWith('WAL-') ? dto.referenceId : `WAL-${dto.id.replace(/-/g, '').slice(0, 8).toUpperCase()}`,
      idempotencyKey: dto.id,
      type,
      status: (dto.status || '').toLowerCase() === 'completed' ? 'completed' : 'pending',
      title,
      description: dto.description,
      amount: finalAmount,
      balanceAfter: Number(dto.balanceAfter),
      timestamp: dto.createdAt,
      referenceCode: dto.referenceId || undefined,
      paymentId: dto.paymentId || undefined,
      paymentMethod: dto.bankName ? `${dto.bankName} - ${dto.bankAccountNumber}` : (type === 'topup' ? 'Cổng thanh toán / Ngân hàng' : 'Ví SPACEIN'),
    };
  }
}

export const walletService: WalletService = new ApiWalletService();
