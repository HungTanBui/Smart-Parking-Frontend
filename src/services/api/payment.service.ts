import { paymentApiClient, ApiResponse } from './apiClient';

/**
 * Categorizes the business purpose of the parking payment, synchronized with Backend Domain.
 */
export enum PaymentType {
  SessionFee = 1,          // Phí gửi xe theo phiên/lượt
  MonthlySubscription = 2, // Phí mua / gia hạn gói vé tháng
  BookingDeposit = 3,      // Đặt cọc giữ chỗ (Booking)
  WalletTopup = 4,         // Nạp tiền ví điện tử SpaceIn
  DebtSettlement = 5,      // Thanh toán nợ / phí gửi xe quá hạn
  Other = 99               // Khoản phí khác
}

/**
 * Specifies the payment method used for the transaction.
 */
export enum PaymentMethod {
  Vnpay = 1,  // Cổng thanh toán VNPAY (Thẻ ATM, Visa/Master, VNPAY-QR)
  Cash = 2,   // Tiền mặt tại quầy / barrier
  Wallet = 3, // Ví điện tử SpaceIn Wallet
  PayOs = 4   // Cổng thanh toán PayOS (VietQR Chuyển khoản 24/7)
}

export type PaymentStatus =
  | 'Pending'
  | 'Processing'
  | 'Completed'
  | 'Success'
  | 'Failed'
  | 'Cancelled'
  | 'Canceled'
  | 'Expired';

export interface CreatePaymentUrlRequest {
  amount: number;
  orderInfo: string;
  paymentType?: PaymentType;
  orderReferenceId?: string;
  returnUrl?: string;
}

export interface CreatePaymentUrlResponse {
  paymentId: string;
  transactionReference: string;
  paymentUrl: string;
  amount: number;
  orderInfo?: string;
}

/**
 * Request payload to generate a PayOS VietQR payment URL.
 */
export interface CreatePayosPaymentRequest {
  amount: number;
  orderInfo: string;
  paymentType?: PaymentType;
  orderReferenceId?: string;
  returnUrl?: string;
  cancelUrl?: string;
  buyerName?: string;
  buyerEmail?: string;
  buyerPhone?: string;
}

/**
 * Response payload returned after successfully generating a PayOS payment gateway URL and QR code.
 */
export interface CreatePayosPaymentUrlResponse {
  paymentId: string;
  orderCode: number;
  transactionReference: string;
  paymentUrl: string;
  qrCode: string;
  amount: number;
  orderInfo: string;
  paymentLinkId: string;
}

/**
 * Request payload to generate a debt settlement payment link.
 */
export interface CreateDebtPaymentRequest {
  sessionId: string;
  licensePlate: string;
  amount: number;
  paymentMethod?: PaymentMethod;
  orderInfo?: string;
  returnUrl?: string;
  cancelUrl?: string;
}

/**
 * Response returned after successfully generating a debt settlement payment link/QR code.
 */
export interface CreateDebtPaymentUrlResponse {
  paymentId: string;
  transactionReference: string;
  paymentUrl: string;
  qrCode?: string | null;
  orderCode?: number | null;
  amount: number;
  sessionId: string;
  paymentMethod: PaymentMethod;
}

/**
 * Unified payment transaction outcome details matching Backend PaymentTransactionDto.
 */
export interface PaymentTransactionResult {
  id: string;
  transactionReference: string;
  orderReferenceId?: string | null;
  userId?: string | null;
  amount: number;
  paymentMethod: PaymentMethod | string;
  paymentType: PaymentType | string;
  status: PaymentStatus;
  orderInfo?: string;
  vnpayTransactionNo?: string | null;
  /** Backward compatibility alias */
  gatewayTransactionNo?: string | null;
  bankCode?: string | null;
  bankTranNo?: string | null;
  cardType?: string | null;
  vnpayResponseCode?: string | null;
  payDate?: string | null;
  /** Backward compatibility alias */
  completedAt?: string | null;
  failureReason?: string | null;
  createdAt?: string;
  updatedAt?: string | null;
}

export interface PaymentHistoryParams {
  page?: number;
  pageNumber?: number;
  pageSize?: number;
  status?: PaymentStatus;
}

export interface PaginatedResult<T> {
  items: T[];
  totalCount: number;
  page?: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
}

export const VNPAY_RESPONSE_CODES: Record<string, string> = {
  '00': 'Giao dịch thành công.',
  '07': 'Trừ tiền thành công. Giao dịch bị nghi ngờ gian lận hoặc bất thường.',
  '09': 'Thẻ hoặc tài khoản của quý khách chưa đăng ký dịch vụ Internet Banking.',
  '10': 'Quý khách đã nhập sai thông tin xác thực thẻ quá 3 lần.',
  '11': 'Đã hết hạn chờ thanh toán. Vui lòng thực hiện lại giao dịch.',
  '12': 'Thẻ hoặc tài khoản của quý khách hiện đang bị tạm khóa.',
  '13': 'Quý khách đã nhập sai mật khẩu OTP. Vui lòng thử lại.',
  '24': 'Giao dịch đã được hủy theo yêu cầu của quý khách.',
  '51': 'Tài khoản của quý khách không đủ số dư để thực hiện giao dịch.',
  '65': 'Tài khoản của quý khách đã vượt quá hạn mức thanh toán trong ngày.',
  '75': 'Ngân hàng thanh toán hiện đang bảo trì. Vui lòng chọn ngân hàng khác.',
  '79': 'Quý khách đã nhập sai mật khẩu thanh toán quá số lần quy định.',
  '99': 'Lỗi không xác định từ cổng thanh toán. Vui lòng thử lại sau hoặc liên hệ hỗ trợ.'
};

export function getVnpayResponseDescription(code?: string | null): string {
  if (!code) return 'Không tìm thấy thông tin trạng thái từ cổng thanh toán.';
  return VNPAY_RESPONSE_CODES[code] || `Giao dịch không thành công (Mã phản hồi: ${code}).`;
}

/**
 * Payment API client communicating with Backend SmartParking.Payment.API service.
 */
export const paymentService = {
  /**
   * Khởi tạo giao dịch thanh toán và sinh URL chuyển hướng tới cổng VNPay Sandbox
   */
  async createVnpayPaymentUrl(data: CreatePaymentUrlRequest): Promise<ApiResponse<CreatePaymentUrlResponse>> {
    return paymentApiClient.post<CreatePaymentUrlResponse>('/payments/create-vnpay-url', data);
  },

  /**
   * Chuyển query parameters nhận được từ VNPay sau khi redirect về Backend để xác thực chữ ký HMAC-SHA512
   */
  async processVnpayReturn(queryString: string): Promise<ApiResponse<PaymentTransactionResult>> {
    const cleanQuery = queryString.startsWith('?') ? queryString.slice(1) : queryString;
    return paymentApiClient.get<PaymentTransactionResult>(`/payments/vnpay-return?${cleanQuery}`);
  },

  /**
   * Khởi tạo liên kết thanh toán PayOS và mã VietQR chuyển khoản ngân hàng 24/7 (Open Banking)
   */
  async createPayosPaymentUrl(data: CreatePayosPaymentRequest): Promise<ApiResponse<CreatePayosPaymentUrlResponse>> {
    return paymentApiClient.post<CreatePayosPaymentUrlResponse>('/payments/create-payos-url', data);
  },

  /**
   * Tra cứu trạng thái giao dịch PayOS theo orderCode (tự động đồng bộ thời gian thực từ cổng PayOS)
   */
  async getPayosPaymentStatus(orderCode: number | string): Promise<ApiResponse<PaymentTransactionResult>> {
    return paymentApiClient.get<PaymentTransactionResult>(`/payments/payos/status/${orderCode}`);
  },

  /**
   * Khởi tạo link thanh toán nợ / phí gửi xe quá hạn theo phiên
   */
  async createDebtPaymentUrl(data: CreateDebtPaymentRequest): Promise<ApiResponse<CreateDebtPaymentUrlResponse>> {
    return paymentApiClient.post<CreateDebtPaymentUrlResponse>('/payments/pay-debt', data);
  },

  /**
   * Lấy thông tin thanh toán nợ mới nhất theo mã phiên đỗ xe
   */
  async getDebtPaymentBySession(sessionId: string): Promise<ApiResponse<PaymentTransactionResult>> {
    return paymentApiClient.get<PaymentTransactionResult>(`/payments/debt/session/${encodeURIComponent(sessionId)}`);
  },

  /**
   * Tra cứu chi tiết giao dịch thanh toán theo ID
   */
  async getPaymentById(id: string): Promise<ApiResponse<PaymentTransactionResult>> {
    return paymentApiClient.get<PaymentTransactionResult>(`/payments/${id}`);
  },

  /**
   * Tra cứu chi tiết giao dịch thanh toán theo mã tham chiếu (vnp_TxnRef hoặc orderReferenceId)
   */
  async getPaymentByReference(reference: string): Promise<ApiResponse<PaymentTransactionResult>> {
    return paymentApiClient.get<PaymentTransactionResult>(`/payments/by-reference/${encodeURIComponent(reference)}`);
  },

  /**
   * Lấy lịch sử giao dịch thanh toán của người dùng hiện tại
   */
  async getPaymentHistory(
    params: PaymentHistoryParams | number = 1,
    pageSizeInput = 10
  ): Promise<ApiResponse<PaginatedResult<PaymentTransactionResult>>> {
    const page = typeof params === 'number' ? params : (params.page || params.pageNumber || 1);
    const pageSize = typeof params === 'number' ? pageSizeInput : (params.pageSize || 10);
    const status = typeof params === 'object' ? params.status : undefined;

    const query = new URLSearchParams({
      page: String(page),
      pageNumber: String(page),
      pageSize: String(pageSize),
    });
    if (status) query.set('status', status);

    const res = await paymentApiClient.get<any>(`/payments/history?${query.toString()}`);
    if (res.data) {
      // Normalize response fields between BE PagedPaymentHistoryDto and FE PaginatedResult
      const totalPages =
        res.data.totalPages ||
        (res.data.pageSize > 0 ? Math.ceil(res.data.totalCount / res.data.pageSize) : 0);
      res.data.totalPages = totalPages;
      res.data.pageNumber = res.data.page || res.data.pageNumber || page;
    }
    return res as ApiResponse<PaginatedResult<PaymentTransactionResult>>;
  }
};
