import { paymentApiClient, ApiResponse } from './apiClient';

export enum PaymentType {
  SessionFee = 1,          // Phí gửi xe theo phiên
  MonthlySubscription = 2, // Phí mua / gia hạn gói vé tháng
  WalletTopup = 3          // Nạp tiền ví điện tử
}

export enum PaymentMethod {
  Vnpay = 1,
  PayOs = 4
}

export type PaymentStatus = 'Pending' | 'Completed' | 'Failed' | 'Cancelled';

export interface CreatePaymentUrlRequest {
  amount: number;
  orderInfo: string;
  paymentType: PaymentType;
  orderReferenceId: string;
  returnUrl?: string;
}

export interface CreatePaymentUrlResponse {
  paymentId: string;
  transactionReference: string;
  paymentUrl: string;
  amount: number;
}

export interface PaymentTransactionResult {
  id: string;
  transactionReference: string;
  amount: number;
  paymentType: string;
  paymentMethod: string;
  status: PaymentStatus;
  orderReferenceId: string;
  gatewayTransactionNo?: string;
  bankCode?: string;
  cardType?: string;
  completedAt?: string;
  failureReason?: string;
  createdAt?: string;
}

export interface PaginatedResult<T> {
  items: T[];
  totalCount: number;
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
   * Tra cứu chi tiết giao dịch thanh toán theo ID
   */
  async getPaymentById(id: string): Promise<ApiResponse<PaymentTransactionResult>> {
    return paymentApiClient.get<PaymentTransactionResult>(`/payments/${id}`);
  },

  /**
   * Tra cứu chi tiết giao dịch thanh toán theo mã tham chiếu (vnp_TxnRef)
   */
  async getPaymentByReference(reference: string): Promise<ApiResponse<PaymentTransactionResult>> {
    return paymentApiClient.get<PaymentTransactionResult>(`/payments/reference/${reference}`);
  },

  /**
   * Lấy lịch sử giao dịch thanh toán của người dùng hiện tại
   */
  async getPaymentHistory(
    pageNumber = 1,
    pageSize = 10
  ): Promise<ApiResponse<PaginatedResult<PaymentTransactionResult>>> {
    return paymentApiClient.get<PaginatedResult<PaymentTransactionResult>>(
      `/payments/history?pageNumber=${pageNumber}&pageSize=${pageSize}`
    );
  }
};

