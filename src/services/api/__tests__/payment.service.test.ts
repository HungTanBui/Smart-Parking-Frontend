import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  paymentService,
  PaymentType,
  getVnpayResponseDescription,
  CreatePaymentUrlRequest,
  CreatePaymentUrlResponse,
  PaymentTransactionResult,
  PaginatedResult
} from '../payment.service';
import { paymentApiClient, ApiResponse } from '../apiClient';

describe('paymentService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('createVnpayPaymentUrl', () => {
    it('should post to /payments/create-vnpay-url with request data', async () => {
      const requestData: CreatePaymentUrlRequest = {
        amount: 50000,
        orderInfo: 'Thanh toan phi do xe #123',
        paymentType: PaymentType.SessionFee,
        orderReferenceId: 'session-123'
      };

      const mockResponse: ApiResponse<CreatePaymentUrlResponse> = {
        success: true,
        message: 'Payment URL created',
        data: {
          paymentId: 'p123',
          transactionReference: 'TXN123',
          paymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?test=1',
          amount: 50000
        }
      };

      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue(mockResponse as any);

      const result = await paymentService.createVnpayPaymentUrl(requestData);

      expect(postSpy).toHaveBeenCalledWith('/payments/create-vnpay-url', requestData);
      expect(result.success).toBe(true);
      expect(result.data?.paymentUrl).toBe('https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?test=1');
    });
  });

  describe('processVnpayReturn', () => {
    it('should call get with /payments/vnpay-return and query parameters', async () => {
      const query = '?vnp_Amount=5000000&vnp_ResponseCode=00&vnp_TxnRef=TXN123';
      const mockResult: ApiResponse<PaymentTransactionResult> = {
        success: true,
        message: 'Success',
        data: {
          id: 'p1',
          transactionReference: 'TXN123',
          amount: 50000,
          paymentType: 'SessionFee',
          paymentMethod: 'Vnpay',
          status: 'Completed',
          orderReferenceId: 'session-123',
          gatewayTransactionNo: '145678',
          bankCode: 'NCB',
          cardType: 'ATM',
          completedAt: '2026-11-03T10:00:00Z'
        }
      };

      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue(mockResult as any);

      const result = await paymentService.processVnpayReturn(query);

      expect(getSpy).toHaveBeenCalledWith('/payments/vnpay-return?vnp_Amount=5000000&vnp_ResponseCode=00&vnp_TxnRef=TXN123');
      expect(result.data?.status).toBe('Completed');
    });

    it('should strip leading question mark if already present', async () => {
      const query = 'vnp_Amount=10000&vnp_ResponseCode=24';
      const mockResult: ApiResponse<PaymentTransactionResult> = {
        success: true,
        message: 'Failed',
        data: {
          id: 'p2',
          transactionReference: 'TXN124',
          amount: 10000,
          paymentType: 'SessionFee',
          paymentMethod: 'Vnpay',
          status: 'Failed',
          orderReferenceId: 'session-124',
          failureReason: 'Customer cancelled'
        }
      };

      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue(mockResult as any);

      await paymentService.processVnpayReturn(query);

      expect(getSpy).toHaveBeenCalledWith('/payments/vnpay-return?vnp_Amount=10000&vnp_ResponseCode=24');
    });
  });

  describe('getPaymentById', () => {
    it('should get /payments/:id', async () => {
      const mockResult: ApiResponse<PaymentTransactionResult> = {
        success: true,
        message: 'Found',
        data: {
          id: 'p123',
          transactionReference: 'TXN123',
          amount: 50000,
          paymentType: 'SessionFee',
          paymentMethod: 'Vnpay',
          status: 'Completed',
          orderReferenceId: 'session-123'
        }
      };

      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue(mockResult as any);

      const result = await paymentService.getPaymentById('p123');

      expect(getSpy).toHaveBeenCalledWith('/payments/p123');
      expect(result.data?.id).toBe('p123');
    });
  });

  describe('getPaymentByReference', () => {
    it('should get /payments/reference/:ref', async () => {
      const mockResult: ApiResponse<PaymentTransactionResult> = {
        success: true,
        message: 'Found',
        data: {
          id: 'p123',
          transactionReference: 'TXN123',
          amount: 50000,
          paymentType: 'SessionFee',
          paymentMethod: 'Vnpay',
          status: 'Completed',
          orderReferenceId: 'session-123'
        }
      };

      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue(mockResult as any);

      const result = await paymentService.getPaymentByReference('TXN123');

      expect(getSpy).toHaveBeenCalledWith('/payments/reference/TXN123');
      expect(result.data?.transactionReference).toBe('TXN123');
    });
  });

  describe('getPaymentHistory', () => {
    it('should get /payments/history with pagination defaults', async () => {
      const mockResult: ApiResponse<PaginatedResult<PaymentTransactionResult>> = {
        success: true,
        message: 'History',
        data: {
          items: [],
          totalCount: 0,
          pageNumber: 1,
          pageSize: 10,
          totalPages: 0
        }
      };

      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue(mockResult as any);

      const result = await paymentService.getPaymentHistory(2, 20);

      expect(getSpy).toHaveBeenCalledWith('/payments/history?pageNumber=2&pageSize=20');
      expect(result.data?.pageNumber).toBe(1); // from mock
    });
  });

  describe('getVnpayResponseDescription', () => {
    it('should return success message for code 00', () => {
      expect(getVnpayResponseDescription('00')).toBe('Giao dịch thành công.');
    });

    it('should return cancellation message for code 24', () => {
      expect(getVnpayResponseDescription('24')).toBe('Giao dịch đã được hủy theo yêu cầu của quý khách.');
    });

    it('should return insufficient balance message for code 51', () => {
      expect(getVnpayResponseDescription('51')).toBe('Tài khoản của quý khách không đủ số dư để thực hiện giao dịch.');
    });

    it('should return default fallback message for unknown code', () => {
      expect(getVnpayResponseDescription('88')).toBe('Giao dịch không thành công (Mã phản hồi: 88).');
    });

    it('should return not found message for null/undefined/empty code', () => {
      expect(getVnpayResponseDescription(null)).toBe('Không tìm thấy thông tin trạng thái từ cổng thanh toán.');
      expect(getVnpayResponseDescription(undefined)).toBe('Không tìm thấy thông tin trạng thái từ cổng thanh toán.');
      expect(getVnpayResponseDescription('')).toBe('Không tìm thấy thông tin trạng thái từ cổng thanh toán.');
    });
  });
});

