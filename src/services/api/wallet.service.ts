/**
 * Ví điện tử SPACEIN Service Layer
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
  WalletErrorCode,
} from '@/domain/entities/wallet.entity';
import { paymentApiClient, ApiResponse, ApiError } from './apiClient';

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
}

export interface WalletTransactionDto {
  id: string;
  transactionType: 'Topup' | 'Withdraw' | 'Payment' | 'Refund' | string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  status: string;
  description: string;
  referenceId?: string | null;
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
  paymentMethod: 'Direct' | 'Vnpay' | 'Payos' | string;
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
  phoneNumber: string;
  isWalletActive: boolean;
}

export interface ResolveQrRequest {
  qrData: string;
}

export interface UpdateWalletSettingsRequest {
  lowBalanceAlertThreshold: number;
  pinFreePaymentLimit: number;
  dailySpendingLimit: number;
}

export interface ToggleWalletLockRequest {
  lock?: boolean;
  reason?: string;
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
  destination?: string;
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
  toggleLock(locked?: boolean): Promise<WalletResult<WalletInfo>>;
  setLimits(limits: WalletLimits): Promise<WalletResult<WalletInfo>>;
  setLowBalanceThreshold(threshold: number): Promise<WalletResult<WalletInfo>>;
  setHideBalance(hide: boolean): Promise<WalletResult<WalletInfo>>;
  getWalletQr(): Promise<WalletResult<WalletQrDto>>;
  lookupRecipient(phone: string): Promise<WalletResult<WalletRecipientDto>>;
  resolveQr(qrData: string): Promise<WalletResult<WalletRecipientDto>>;
  redeemPoints(points: number): Promise<WalletResult<{ redeemedPoints: number; addedBonus: number; newBalance: number }>>;
  getPointHistory(): Promise<PointTransaction[]>;
  redeemReward(reward: { id: string; title: string; points: number }): Promise<WalletResult<{ voucherCode: string; newPoints: number }>>;
  getTopupPackages(): Promise<TopupPackage[]>;
  resetMock(): Promise<void>;
}

const STORAGE_KEY = 'spacein_wallet_storage_v3';
const IDEMPOTENCY_KEY = 'spacein_wallet_idempotency_v3';

const DEFAULT_PACKAGES: TopupPackage[] = [
  { id: 'pkg-50k', amount: 50000, bonusAmount: 0 },
  { id: 'pkg-100k', amount: 100000, bonusAmount: 0 },
  { id: 'pkg-200k', amount: 200000, bonusAmount: 10000, popular: true },
  { id: 'pkg-500k', amount: 500000, bonusAmount: 30000 },
  { id: 'pkg-1m', amount: 1000000, bonusAmount: 80000 },
];

const INITIAL_WALLET: WalletInfo = {
  id: 'wal-usr-001',
  userId: 'usr-customer-01',
  balance: 250000,
  withdrawableBalance: 240000,
  points: 1250,
  tier: 'Gold',
  cardNumber: '8899 4520 8912 2026',
  status: 'active',
  hasPin: true,
  hideBalance: false,
  lowBalanceThreshold: 50000,
  limits: {
    perTransaction: 1000000,
    perDay: 5000000,
  },
  createdAt: '2026-01-15T08:00:00.000Z',
};

const INITIAL_TRANSACTIONS: WalletTransaction[] = [
  {
    id: 'tx-000-gift',
    code: 'WAL-20261104-REW',
    idempotencyKey: 'init-000-gift',
    type: 'cashback',
    status: 'completed',
    title: 'Đổi điểm thưởng SPACEIN Points',
    description: 'Quy đổi 500 điểm thưởng sang 50.000 đ vào số dư ví',
    amount: 50000,
    bonusPortion: 50000,
    balanceAfter: 250000,
    timestamp: '2026-11-04T12:00:00.000Z',
    referenceCode: 'PTS-REWARD-500',
    paymentMethod: 'Điểm thưởng SPACEIN',
  },
  {
    id: 'tx-000-wd',
    code: 'WAL-20261103-WD',
    idempotencyKey: 'init-000-wd',
    type: 'withdraw',
    status: 'completed',
    title: 'Rút tiền về tài khoản ngân hàng',
    description: 'Rút về tài khoản MBBank (STK: 098****888)',
    amount: -50000,
    balanceAfter: 200000,
    timestamp: '2026-11-03T15:30:00.000Z',
    referenceCode: 'WD-MB-9901',
    paymentMethod: 'MBBank - 098****888',
  },
  {
    id: 'tx-001',
    code: 'WAL-20261104-001',
    idempotencyKey: 'init-001',
    type: 'topup',
    status: 'completed',
    title: 'Nạp tiền vào ví',
    description: 'Nạp tiền qua Cổng thanh toán VNPay Sandbox',
    amount: 200000,
    bonusPortion: 10000,
    balanceAfter: 250000,
    timestamp: '2026-11-01T08:30:00.000Z',
    referenceCode: 'VNPAY-882319',
    paymentMethod: 'Cổng thanh toán VNPay',
  },
  {
    id: 'tx-002',
    code: 'WAL-20261103-002',
    idempotencyKey: 'init-002',
    type: 'reservation_fee',
    status: 'completed',
    title: 'Đặt trước chỗ đỗ xe',
    description: 'Thanh toán phí giữ chỗ trước tại Bãi xe nhiều tầng A (Vị trí 1-A01)',
    amount: -30000,
    balanceAfter: 50000,
    timestamp: '2026-10-31T14:15:00.000Z',
    referenceCode: 'RES-LOT-A-9921',
    lotName: 'Bãi xe nhiều tầng A',
    plateNumber: '51K-889.92',
    paymentMethod: 'Ví SPACEIN',
    vat: { rate: 0.08, amount: 2400, invoiceNo: 'INV-20261103-01' },
  },
  {
    id: 'tx-003',
    code: 'WAL-20261102-003',
    idempotencyKey: 'init-003',
    type: 'parking_fee',
    status: 'completed',
    title: 'Thanh toán phí gửi xe',
    description: 'Phí gửi xe theo lượt tại Bãi xe ngoài trời B (Thời lượng 2 giờ 15 phút)',
    amount: -25000,
    balanceAfter: 80000,
    timestamp: '2026-10-30T10:45:00.000Z',
    referenceCode: 'SES-OUTDOOR-4412',
    lotName: 'Bãi xe ngoài trời B',
    plateNumber: '51K-889.92',
    paymentMethod: 'Ví SPACEIN',
    vat: { rate: 0.08, amount: 2000, invoiceNo: 'INV-20261102-05' },
  },
  {
    id: 'tx-004',
    code: 'WAL-20261028-004',
    idempotencyKey: 'init-004',
    type: 'refund',
    status: 'completed',
    title: 'Hoàn tiền đặt chỗ',
    description: 'Hoàn tiền huỷ đặt chỗ trước hạn tại Bãi xe ngầm C (Lê Duẩn)',
    amount: 30000,
    balanceAfter: 105000,
    timestamp: '2026-10-28T16:20:00.000Z',
    relatedTransactionId: 'tx-prior-000',
    referenceCode: 'REFUND-C-1102',
    lotName: 'Bãi xe ngầm C',
    paymentMethod: 'Hoàn về Ví SPACEIN',
  },
  {
    id: 'tx-005',
    code: 'WAL-20261020-005',
    idempotencyKey: 'init-005',
    type: 'topup',
    status: 'completed',
    title: 'Nạp tiền vào ví',
    description: 'Nạp tiền qua Chuyển khoản VietQR nhanh',
    amount: 100000,
    balanceAfter: 75000,
    timestamp: '2026-10-20T09:00:00.000Z',
    referenceCode: 'VIETQR-90128',
    paymentMethod: 'VietQR Ngân hàng MBBank',
  },
];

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
  public sessions: Map<string, TopupSession> = new Map();
  public idempotencyStore: Map<string, any> = new Map();
  public mockPin = '123456';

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

  public async apiGetTransactions(page = 1, pageSize = 20, type?: string): Promise<ApiResponse<PagedWalletTransactionsDto>> {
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
    if (data.oldPin !== this.mockPin) throw new ApiError('Mã PIN cũ không chính xác.', 400);
    this.mockPin = data.newPin;
    return { success: true, message: 'Đổi mã PIN thành công.', data: null };
  }

  public async apiForgotPin(data: ForgotWalletPinRequest): Promise<ApiResponse<ForgotWalletPinResponseDto>> {
    return {
      success: true,
      message: 'Đã gửi mã OTP xác nhận.',
      data: {
        channel: data.channel,
        sentTo: data.destination || 'user@example.com',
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
        phoneNumber: phone,
        isWalletActive: true,
      },
    };
  }

  public async resolveQr(qrData: string): Promise<WalletResult<WalletRecipientDto>> {
    return {
      ok: true,
      data: {
        userId: 'usr-recipient-qr',
        fullName: 'Chủ Ví Nhận Tiền',
        maskedPhone: '090****888',
        phoneNumber: '0901234888',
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

    const txCode = `WAL-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const tx: WalletTransaction = {
      id: `tx-${Date.now()}`,
      code: txCode,
      idempotencyKey: `topup-${sessionId}`,
      type: 'topup',
      status: 'completed',
      title: 'Nạp tiền vào ví',
      description: `Nạp ${session.amount.toLocaleString('vi-VN')} đ ${session.bonusAmount > 0 ? `(+ thưởng ${session.bonusAmount.toLocaleString('vi-VN')} đ)` : ''} qua ${session.method === 'vnpay' ? 'VNPay' : session.method === 'vietqr' ? 'VietQR' : 'Thẻ ngân hàng'}`,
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

    if (input.amount > this.wallet.limits.perTransaction && !input.pin) {
      return {
        ok: false,
        error: {
          code: 'PIN_REQUIRED',
          message: `Giao dịch vượt quá hạn mức ${this.wallet.limits.perTransaction.toLocaleString('vi-VN')} đ, vui lòng nhập mã PIN ví để xác thực.`,
        },
      };
    }

    if (input.pin && input.pin !== this.mockPin) {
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

    const txCode = `WAL-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const tx: WalletTransaction = {
      id: `tx-${Date.now()}`,
      code: txCode,
      idempotencyKey: input.idempotencyKey,
      type: 'reservation_fee',
      status: 'completed',
      title: input.title || 'Thanh toán phí giữ chỗ',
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

    const txCode = `WAL-REF-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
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

    if (input.pin !== this.mockPin) {
      return { ok: false, error: { code: 'PIN_INVALID', message: 'Mã PIN ví không chính xác.' } };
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

    const txCode = `WAL-WD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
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

    if (input.pin !== this.mockPin) {
      return { ok: false, error: { code: 'PIN_INVALID', message: 'Mã PIN ví không chính xác.' } };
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

    const txCode = `WAL-TF-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
    const tx: WalletTransaction = {
      id: `tx-tf-${Date.now()}`,
      code: txCode,
      idempotencyKey: input.idempotencyKey,
      type: 'transfer',
      status: 'completed',
      title: 'Chuyển tiền ví SPACEIN',
      description: `Chuyển tới ${input.recipientName || 'Người nhận'} (${input.recipientPhone})${input.note ? ` - "${input.note}"` : ''}`,
      amount: -input.amount,
      balanceAfter: this.wallet.balance,
      timestamp: new Date().toISOString(),
      paymentMethod: 'Ví SPACEIN',
    };

    this.transactions.unshift(tx);
    this.saveToStorage();

    return { ok: true, data: tx };
  }

  public async toggleLock(locked?: boolean): Promise<WalletResult<WalletInfo>> {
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

    const txCode = `WAL-REW-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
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
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(IDEMPOTENCY_KEY);
    }
    this.saveToStorage();
  }
}

/**
 * Cài đặt ApiWalletService kết nối trực tiếp các endpoint Backend của SmartParking.Payment.API
 * Fallback thông minh sang MockWalletService khi không có kết nối hoặc trong môi trường test độc lập.
 */
export class ApiWalletService implements WalletService {
  private mockService: MockWalletService;
  private pendingSessions: Map<string, TopupSession> = new Map();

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
      this.mockService.wallet.hasPin = true;
      this.mockService.saveToStorage();
      return res;
    } catch (err: any) {
      if (err instanceof ApiError && err.status) {
        throw err;
      }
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
    } catch {
      // Backend not reached or unauthenticated - fall back smoothly
    }
    return this.mockService.getWallet();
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
    } catch {
      // Fall back smoothly
    }
    return this.mockService.getTransactions(query);
  }

  public async getTransactionById(id: string): Promise<WalletResult<WalletTransaction>> {
    return this.mockService.getTransactionById(id);
  }

  public async initiateTopup(input: TopupInput): Promise<WalletResult<TopupSession>> {
    try {
      let beMethod = 'Direct';
      if (input.method === 'vnpay') beMethod = 'Vnpay';
      else if (input.method === 'vietqr') beMethod = 'Payos';

      const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
      const returnUrl = `${origin}/payments/vnpay-return`;
      const cancelUrl = `${origin}/wallet`;

      const res = await this.apiTopup({
        amount: input.amount,
        paymentMethod: beMethod,
        description: `Nạp ${input.amount.toLocaleString('vi-VN')} đ vào ví SPACEIN`,
        returnUrl,
        cancelUrl,
      });

      if (res.success && res.data) {
        const data = res.data;
        const sessionId = data.transactionId || `topup-sess-${Date.now()}`;
        const transferCode = `SPACEIN NAP ${sessionId.slice(-6).toUpperCase()}`;

        const session: TopupSession = {
          id: sessionId,
          amount: input.amount,
          bonusAmount: input.bonusAmount || 0,
          method: input.method,
          paymentUrl: data.paymentUrl || undefined,
          qrUrl: `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=00020101021238580010A00000072701240006970422011003456789010208QRIBFTTA520460115303704540${input.amount}5802VN5914SPACEIN VIETNAM6008TP HCM62280824${encodeURIComponent(transferCode)}6304E8A9`,
          accountNumber: '9920268888',
          accountName: 'CONG TY CP CONG NGHE SPACEIN',
          bankName: 'Ngân hàng Quân Đội (MBBank)',
          transferContent: transferCode,
          expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          status: 'pending',
        };

        this.pendingSessions.set(sessionId, session);
        this.mockService.sessions.set(sessionId, session);
        return { ok: true, data: session };
      }
    } catch {
      // Fallback
    }
    return this.mockService.initiateTopup(input);
  }

  public async getTopup(sessionId: string): Promise<WalletResult<TopupSession>> {
    const session = this.pendingSessions.get(sessionId);
    if (session) return { ok: true, data: session };
    return this.mockService.getTopup(sessionId);
  }

  public async completeTopup(sessionId: string): Promise<WalletResult<WalletTransaction>> {
    const session = this.pendingSessions.get(sessionId) || this.mockService.sessions.get(sessionId);
    if (session) {
      try {
        const res = await this.apiTopup({
          amount: session.amount,
          paymentMethod: 'Direct',
          description: `Nạp tiền vào ví qua ${session.method === 'vnpay' ? 'VNPay' : session.method === 'vietqr' ? 'VietQR' : 'Thẻ ngân hàng'}`,
        });
        if (res.success && res.data) {
          return this.mockService.completeTopup(sessionId);
        }
      } catch {
        // Fallback
      }
    }
    return this.mockService.completeTopup(sessionId);
  }

  public async pay(input: PayInput): Promise<WalletResult<WalletTransaction>> {
    const isGuid = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(input.orderReferenceId);
    if (isGuid) {
      try {
        const res = await this.apiPayBooking({
          bookingId: input.orderReferenceId,
          note: input.description,
        });

        if (res.success && res.data) {
          const data = res.data;
          const tx: WalletTransaction = {
            id: data.paymentId,
            code: data.bookingCode || `WAL-PAY-${data.paymentId.replace(/-/g, '').slice(0, 8)}`,
            idempotencyKey: input.idempotencyKey,
            type: 'reservation_fee',
            status: 'completed',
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
          this.mockService.wallet.balance = tx.balanceAfter;
          this.mockService.transactions.unshift(tx);
          this.mockService.saveToStorage();
          return { ok: true, data: tx };
        }
      } catch (err: any) {
        if (err instanceof ApiError) {
          let code: WalletErrorCode = 'UNKNOWN';
          const msgLower = (err.message || '').toLowerCase();
          if (msgLower.includes('số dư') || msgLower.includes('không đủ')) code = 'INSUFFICIENT_BALANCE';
          else if (err.code === 'WALLET_LOCKED' || msgLower.includes('khóa')) code = 'WALLET_LOCKED';
          return { ok: false, error: { code, message: err.message } };
        }
      }
    }
    return this.mockService.pay(input);
  }

  public async refund(txId: string, reason: string): Promise<WalletResult<WalletTransaction>> {
    return this.mockService.refund(txId, reason);
  }

  public async withdraw(input: WithdrawInput): Promise<WalletResult<WalletTransaction>> {
    try {
      const res = await this.apiWithdraw({
        amount: input.amount,
        bankName: input.bankName,
        bankAccountNumber: input.accountNumber,
        bankAccountHolder: input.accountName,
        pin: input.pin || '123456',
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
        this.mockService.wallet.balance = tx.balanceAfter;
        this.mockService.transactions.unshift(tx);
        this.mockService.saveToStorage();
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
    return this.mockService.withdraw(input);
  }

  public async transfer(input: TransferInput): Promise<WalletResult<WalletTransaction>> {
    try {
      const res = await this.apiTransfer({
        receiverPhone: input.recipientPhone,
        amount: input.amount,
        pin: input.pin || '123456',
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
        this.mockService.wallet.balance = tx.balanceAfter;
        this.mockService.transactions.unshift(tx);
        this.mockService.saveToStorage();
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
    return this.mockService.transfer(input);
  }

  public async toggleLock(locked?: boolean): Promise<WalletResult<WalletInfo>> {
    try {
      const res = await this.apiToggleLock({ lock: locked });
      if (res.success && res.data) {
        const updated = this.mapWalletDtoToInfo(res.data);
        return { ok: true, data: updated };
      }
    } catch (err: any) {
      if (err instanceof ApiError && err.status) {
        return { ok: false, error: { code: 'UNKNOWN', message: err.message } };
      }
    }
    return this.mockService.toggleLock(locked);
  }

  public async setLimits(limits: WalletLimits): Promise<WalletResult<WalletInfo>> {
    try {
      const currentThreshold = this.mockService.wallet.lowBalanceThreshold || 50000;
      const res = await this.apiUpdateSettings({
        lowBalanceAlertThreshold: currentThreshold,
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
    return this.mockService.setLimits(limits);
  }

  public async setLowBalanceThreshold(threshold: number): Promise<WalletResult<WalletInfo>> {
    try {
      const currentLimits = this.mockService.wallet.limits || { perTransaction: 1000000, perDay: 5000000 };
      const res = await this.apiUpdateSettings({
        lowBalanceAlertThreshold: threshold,
        pinFreePaymentLimit: currentLimits.perTransaction,
        dailySpendingLimit: currentLimits.perDay,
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
    return this.mockService.setLowBalanceThreshold(threshold);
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
    return this.mockService.getWalletQr();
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
    return this.mockService.lookupRecipient(phone);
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
    return this.mockService.resolveQr(qrData);
  }

  public async setHideBalance(hide: boolean): Promise<WalletResult<WalletInfo>> {
    return this.mockService.setHideBalance(hide);
  }

  public async redeemPoints(points: number): Promise<WalletResult<{ redeemedPoints: number; addedBonus: number; newBalance: number }>> {
    return this.mockService.redeemPoints(points);
  }

  public async getPointHistory(): Promise<PointTransaction[]> {
    return this.mockService.getPointHistory();
  }

  public async redeemReward(reward: { id: string; title: string; points: number }): Promise<WalletResult<{ voucherCode: string; newPoints: number }>> {
    return this.mockService.redeemReward(reward);
  }

  public async getTopupPackages(): Promise<TopupPackage[]> {
    return this.mockService.getTopupPackages();
  }

  public async resetMock(): Promise<void> {
    this.pendingSessions.clear();
    await this.mockService.resetMock();
  }

  private mapWalletDtoToInfo(dto: WalletDto): WalletInfo {
    const currentMock = this.mockService.wallet;
    const balanceNum = Number(dto.balance);
    const walletInfo: WalletInfo = {
      id: dto.id,
      userId: dto.id,
      balance: balanceNum,
      withdrawableBalance: balanceNum,
      points: currentMock.points || 1250,
      tier: currentMock.tier || 'Gold',
      cardNumber: this.formatCardNumber(dto.id),
      status: dto.status?.toLowerCase() === 'locked' ? 'locked' : 'active',
      hasPin: dto.hasPin ?? true,
      hideBalance: currentMock.hideBalance ?? false,
      lowBalanceThreshold: Number(dto.lowBalanceAlertThreshold ?? 50000),
      limits: {
        perTransaction: Number(dto.pinFreePaymentLimit ?? 1000000),
        perDay: Number(dto.dailySpendingLimit ?? 5000000),
      },
      createdAt: dto.createdAt,
    };
    this.mockService.wallet = { ...walletInfo };
    this.mockService.saveToStorage();
    return walletInfo;
  }

  private formatCardNumber(id: string): string {
    const clean = id.replace(/[^0-9a-zA-Z]/g, '').padEnd(16, '8');
    return `8899 ${clean.slice(0, 4).toUpperCase()} ${clean.slice(4, 8).toUpperCase()} 2026`;
  }

  private mapTransactionDto(dto: WalletTransactionDto): WalletTransaction {
    const typeUpper = (dto.transactionType || '').toUpperCase();
    let type: WalletTransaction['type'] = 'reservation_fee';
    let title = dto.description || 'Giao dịch ví SPACEIN';
    let isDeduction = true;

    if (typeUpper === 'TOPUP') {
      type = 'topup';
      title = 'Nạp tiền vào ví';
      isDeduction = false;
    } else if (typeUpper === 'WITHDRAW') {
      type = 'withdraw';
      title = 'Rút tiền về tài khoản ngân hàng';
      isDeduction = true;
    } else if (typeUpper === 'REFUND') {
      type = 'refund';
      title = 'Hoàn tiền dịch vụ';
      isDeduction = false;
    } else {
      type = 'reservation_fee';
      title = 'Thanh toán phí đỗ xe / giữ chỗ';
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
      paymentMethod: dto.bankName ? `${dto.bankName} - ${dto.bankAccountNumber}` : (type === 'topup' ? 'Cổng thanh toán' : 'Ví SPACEIN'),
    };
  }
}

export const walletService: WalletService = new ApiWalletService();
