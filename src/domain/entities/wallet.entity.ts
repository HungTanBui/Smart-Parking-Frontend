/**
 * Ví điện tử SPACEIN PAY Domain Entities & Types (v2)
 * Đặc tả toàn bộ kiểu dữ liệu, thực thể và hợp đồng cho SPACEIN PAY.
 */

export type WalletTier = 'Standard' | 'Silver' | 'Gold' | 'Platinum' | 'Premium';

export type WalletTransactionType =
  | 'topup'              // Nạp tiền vào ví
  | 'withdraw'           // Rút tiền về tài khoản ngân hàng
  | 'transfer'           // Chuyển tiền tới ví khác
  | 'parking_fee'        // Thanh toán phí đỗ xe theo lượt
  | 'reservation_fee'    // Thanh toán phí đặt trước chỗ đỗ
  | 'subscription_fee'   // Thanh toán vé tháng / gói hội viên
  | 'refund'             // Hoàn tiền đặt chỗ hoặc sự cố
  | 'cashback'           // Khuyến mãi / hoàn tiền tích luỹ
  | 'adjustment'         // Điều chỉnh số dư hệ thống
  | 'penalty';           // Phạt quá giờ / vi phạm nội quy

export type WalletTransactionStatus =
  | 'pending'            // Đang xử lý
  | 'completed'          // Hoàn thành
  | 'failed'             // Thất bại
  | 'cancelled';         // Đã huỷ

export interface VatInvoiceInfo {
  rate: number;          // Tỉ lệ VAT (ví dụ: 0.08 hoặc 0.1)
  amount: number;        // Tiền thuế VAT
  invoiceNo: string;     // Số hóa đơn điện tử
}

/**
 * Giao dịch ví điện tử.
 * Số tiền luôn là số nguyên VNĐ. amount > 0 là cộng, < 0 là trừ.
 */
export interface WalletTransaction {
  id: string;
  code: string;                          // Ví dụ: WAL-20261104-001
  idempotencyKey: string;                // Khóa chống trùng giao dịch
  type: WalletTransactionType;
  status: WalletTransactionStatus;
  title: string;
  description: string;
  amount: number;                        // Số tiền biến động
  bonusPortion?: number;                 // Phần tiền bonus không được rút
  balanceAfter: number;                  // Số dư sau khi giao dịch completed
  timestamp: string;                     // ISO string
  relatedTransactionId?: string;         // Refund trỏ về giao dịch gốc
  referenceCode?: string;                // Mã đơn hàng / mã giữ chỗ
  paymentId?: string;                    // PaymentTransaction GUID để tra cứu biên lai / xuất VAT
  lotName?: string;                      // Tên bãi đỗ xe liên quan
  plateNumber?: string;                  // Biển số xe áp dụng
  paymentMethod?: string;                // Kênh nạp / thanh toán
  vat?: VatInvoiceInfo;
}

export interface WalletLimits {
  perTransaction: number;                // Hạn mức tối đa mỗi giao dịch không cần PIN
  perDay: number;                        // Hạn mức tổng chi tiêu tối đa trong 1 ngày
}


export interface WalletInfo {
  id: string;
  userId: string;
  balance: number;                       // Số dư khả dụng (VNĐ)
  withdrawableBalance: number;           // Số dư được phép rút (balance - bonus)
  points: number;                        // Điểm thưởng SPACEIN Points
  lifetimePoints?: number;               // Tổng điểm tích lũy xét hạng
  tier: WalletTier;
  cardNumber: string;                    // 16 chữ số hiển thị thẻ ví (VD: 8899 •••• •••• 2026)
  status: 'active' | 'locked';
  hasPin: boolean;
  hideBalance: boolean;                  // Nhớ tùy chọn ẩn/hiện số dư
  lowBalanceThreshold: number;           // Ngưỡng cảnh báo số dư thấp
  limits: WalletLimits;
  createdAt: string;
}

export interface TopupPackage {
  id: string;
  amount: number;
  bonusAmount: number;
  popular?: boolean;
}

export type WalletErrorCode =
  | 'INSUFFICIENT_BALANCE'
  | 'LIMIT_EXCEEDED'
  | 'PIN_REQUIRED'
  | 'PIN_INVALID'
  | 'WALLET_LOCKED'
  | 'DUPLICATE_REQUEST'
  | 'TOPUP_EXPIRED'
  | 'NETWORK_ERROR'
  | 'UNKNOWN';

export interface WalletError {
  code: WalletErrorCode;
  message: string;
  details?: Record<string, unknown>;
}

export type WalletResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: WalletError };

export interface TransactionQuery {
  page?: number;
  pageSize?: number;
  type?: WalletTransactionType | 'all';
  from?: string;                         // YYYY-MM-DD
  to?: string;                           // YYYY-MM-DD
  q?: string;                            // Từ khóa tìm kiếm
}

export interface Page<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface TopupInput {
  amount: number;
  method: 'vnpay' | 'vietqr' | 'bank_card';
  idempotencyKey: string;
  bonusAmount?: number;
}

export interface TopupSession {
  id: string;
  amount: number;
  bonusAmount: number;
  method: 'vnpay' | 'vietqr' | 'bank_card';
  qrUrl?: string;
  qrPayload?: string;
  paymentUrl?: string;
  accountNumber?: string;
  accountName?: string;
  bankName?: string;
  transferContent?: string;
  expiresAt: string;
  status: WalletTransactionStatus;
}

export interface PayInput {
  amount: number;
  orderReferenceId: string;
  title?: string;
  description: string;
  lotName?: string;
  plateNumber?: string;
  idempotencyKey: string;
  pin?: string;
}

export interface WithdrawInput {
  amount: number;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  pin: string;
  idempotencyKey: string;
}

export interface TransferInput {
  amount: number;
  recipientPhone: string;
  recipientUserId?: string;
  recipientName?: string;
  note?: string;
  pin: string;
  idempotencyKey: string;
}

export type PointTransactionType = 'earn' | 'redeem' | 'bonus' | 'expire';

export interface PointTransaction {
  id: string;
  type: PointTransactionType;
  points: number; // Dương là cộng điểm, âm là trừ điểm
  title: string;
  description: string;
  timestamp: string;
  balanceAfter: number;
}

export type LoyaltyVoucherTierKey = 'VOUCHER_5K' | 'VOUCHER_10K' | 'VOUCHER_20K';
export type LoyaltyVoucherStatus = 'available' | 'used' | 'expired';

export interface RedeemedVoucher {
  id: string;
  code: string;
  title: string;
  description: string;
  discountAmount: number;
  minOrderAmount: number;
  pointsCost: number;
  status: LoyaltyVoucherStatus;
  expiresAt: string;
  usedAt?: string | null;
  createdAt: string;
}

export interface LoyaltyVoucherPackage {
  tierKey: LoyaltyVoucherTierKey;
  codePrefix: string;
  pointsCost: number;
  discountAmount: number;
  minOrderAmount: number;
  validityDays: number;
  title: string;
  description: string;
  valueText: string;
  minOrderText: string;
  badge: string;
}


