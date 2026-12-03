import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  paymentService,
  PaymentType,
  PaymentMethod,
  getVnpayResponseDescription,
  CreatePaymentUrlRequest,
  CreatePaymentUrlResponse,
  CreatePayosPaymentRequest,
  CreatePayosPaymentUrlResponse,
  CreateDebtPaymentRequest,
  CreateDebtPaymentUrlResponse,
  PaymentTransactionResult} from '../payment.service';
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

  describe('createPayosPaymentUrl', () => {
    it('should post to /payments/create-payos-url with PayOS data and return QR + checkout link', async () => {
      const requestData: CreatePayosPaymentRequest = {
        amount: 30000,
        orderInfo: 'Thanh toan giu cho BKG-001',
        paymentType: PaymentType.BookingDeposit,
        orderReferenceId: 'bkg-123',
        buyerName: 'Nguyen Van A'
      };

      const mockResponse: ApiResponse<CreatePayosPaymentUrlResponse> = {
        success: true,
        message: 'PayOS URL created',
        data: {
          paymentId: 'pay-001',
          orderCode: 173087654321,
          transactionReference: '173087654321',
          paymentUrl: 'https://pay.payos.vn/web/test1234',
          qrCode: '00020101021238540010A00000072701260006970422011217308765432153037045405300005802VN',
          amount: 30000,
          orderInfo: 'Thanh toan giu cho BKG-001',
          paymentLinkId: 'link-001'
        }
      };

      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue(mockResponse as any);

      const result = await paymentService.createPayosPaymentUrl(requestData);

      expect(postSpy).toHaveBeenCalledWith('/payments/create-payos-url', requestData);
      expect(result.success).toBe(true);
      expect(result.data?.orderCode).toBe(173087654321);
      expect(result.data?.qrCode).toContain('000201010212');
      expect(result.data?.paymentUrl).toBe('https://pay.payos.vn/web/test1234');
    });
  });

  describe('getPayosPaymentStatus', () => {
    it('should call get /payments/payos/status/:orderCode and return transaction details', async () => {
      const orderCode = 173087654321;
      const mockResult: ApiResponse<PaymentTransactionResult> = {
        success: true,
        message: 'Success',
        data: {
          id: 'pay-001',
          transactionReference: '173087654321',
          amount: 30000,
          paymentType: 'BookingDeposit',
          paymentMethod: 'PayOs',
          status: 'Completed',
          orderReferenceId: 'bkg-123'
        }
      };

      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue(mockResult as any);

      const result = await paymentService.getPayosPaymentStatus(orderCode);

      expect(getSpy).toHaveBeenCalledWith(`/payments/payos/status/${orderCode}`);
      expect(result.data?.status).toBe('Completed');
      expect(result.data?.paymentMethod).toBe('PayOs');
    });
  });

  describe('createDebtPaymentUrl', () => {
    it('should post to /payments/pay-debt and return debt payment details', async () => {
      const requestData: CreateDebtPaymentRequest = {
        sessionId: 'SES-001',
        licensePlate: '51H-123.45',
        amount: 25000,
        paymentMethod: PaymentMethod.PayOs
      };

      const mockResponse: ApiResponse<CreateDebtPaymentUrlResponse> = {
        success: true,
        message: 'Debt payment url created',
        data: {
          paymentId: 'debt-001',
          transactionReference: 'TXN-DEBT-001',
          paymentUrl: 'https://pay.payos.vn/web/debt-001',
          qrCode: '000201010212-DEBT-QR',
          orderCode: 987654321,
          amount: 25000,
          sessionId: 'SES-001',
          paymentMethod: PaymentMethod.PayOs
        }
      };

      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue(mockResponse as any);

      const result = await paymentService.createDebtPaymentUrl(requestData);

      expect(postSpy).toHaveBeenCalledWith('/payments/pay-debt', requestData);
      expect(result.data?.sessionId).toBe('SES-001');
      expect(result.data?.amount).toBe(25000);
    });
  });

  describe('getDebtPaymentBySession', () => {
    it('should get /payments/debt/session/:sessionId and return transaction', async () => {
      const mockResult: ApiResponse<PaymentTransactionResult> = {
        success: true,
        message: 'Success',
        data: {
          id: 'debt-001',
          transactionReference: 'TXN-DEBT-001',
          amount: 25000,
          paymentType: 'DebtSettlement',
          paymentMethod: 'PayOs',
          status: 'Completed',
          orderReferenceId: 'SES-001'
        }
      };

      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue(mockResult as any);

      const result = await paymentService.getDebtPaymentBySession('SES-001');

      expect(getSpy).toHaveBeenCalledWith('/payments/debt/session/SES-001');
      expect(result.data?.orderReferenceId).toBe('SES-001');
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
    it('should get /payments/by-reference/:ref', async () => {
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

      expect(getSpy).toHaveBeenCalledWith('/payments/by-reference/TXN123');
      expect(result.data?.transactionReference).toBe('TXN123');
    });
  });

  describe('getPaymentHistory', () => {
    it('should get /payments/history with pagination defaults and normalize totalPages', async () => {
      const mockResult: ApiResponse<any> = {
        success: true,
        message: 'History',
        data: {
          items: [],
          totalCount: 25,
          page: 2,
          pageSize: 10
        }
      };

      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue(mockResult as any);

      const result = await paymentService.getPaymentHistory(2, 10);

      expect(getSpy).toHaveBeenCalledWith('/payments/history?page=2&pageNumber=2&pageSize=10');
      expect(result.data?.totalPages).toBe(3); // 25 / 10 = 3
      expect(result.data?.pageNumber).toBe(2);
    });

    it('should accept object params with status filter', async () => {
      const mockResult: ApiResponse<any> = {
        success: true,
        message: 'History',
        data: {
          items: [],
          totalCount: 5,
          page: 1,
          pageSize: 5,
          totalPages: 1
        }
      };

      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue(mockResult as any);

      const result = await paymentService.getPaymentHistory({ page: 1, pageSize: 5, status: 'Completed' });

      expect(getSpy).toHaveBeenCalledWith('/payments/history?page=1&pageNumber=1&pageSize=5&status=Completed');
      expect(result.data?.totalPages).toBe(1);
    });

    it('should handle empty params, pageNumber fallback, zero pageSize, and null data', async () => {
      const getSpy = vi.spyOn(paymentApiClient, 'get');
      getSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { items: [], totalCount: 10, pageNumber: 3, pageSize: 0 },
      } as any);
      const r1 = await paymentService.getPaymentHistory({ pageNumber: 3 });
      expect(getSpy).toHaveBeenLastCalledWith('/payments/history?page=3&pageNumber=3&pageSize=10');
      expect(r1.data?.totalPages).toBe(0);
      expect(r1.data?.pageNumber).toBe(3);

      getSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { items: [], totalCount: 0, pageSize: 10 },
      } as any);
      const r2 = await paymentService.getPaymentHistory({});
      expect(getSpy).toHaveBeenLastCalledWith('/payments/history?page=1&pageNumber=1&pageSize=10');
      expect(r2.data?.pageNumber).toBe(1);

      getSpy.mockResolvedValueOnce({ success: false, message: 'Empty', data: null } as any);
      const r3 = await paymentService.getPaymentHistory();
      expect(r3.data).toBeNull();
    });
  });

  describe('Cash refunds and cash payments', () => {
    it('supports pending cash refunds, payout marking with/without note, and cash payment recording', async () => {
      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValueOnce({ success: true, data: [] } as any);
      await paymentService.getPendingCashRefunds('lot/1');
      expect(getSpy).toHaveBeenCalledWith('/payments/cash-refunds?lotId=lot%2F1');

      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue({ success: true, data: {} } as any);
      await paymentService.markCashRefundPaidOut('ref/1');
      expect(postSpy).toHaveBeenNthCalledWith(1, '/payments/cash-refunds/ref%2F1/paid-out', {});
      await paymentService.markCashRefundPaidOut('ref-2', 'Đã chi tiền');
      expect(postSpy).toHaveBeenNthCalledWith(2, '/payments/cash-refunds/ref-2/paid-out', { note: 'Đã chi tiền' });

      await paymentService.recordCashPayment({
        orderReferenceId: 'bk-1',
        paymentType: 'BookingDeposit',
        amount: 30000,
        lotId: 'lot-1',
      });
      expect(postSpy).toHaveBeenNthCalledWith(3, '/payments/cash', expect.objectContaining({ orderReferenceId: 'bk-1' }));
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

  describe('Receipts & VAT Invoices (CQRS & TT78)', () => {
    const paymentId = 'pay-123456';

    it('createReceipt should POST to /payments/:id/receipt', async () => {
      const mockReceipt: ApiResponse<any> = {
        success: true,
        message: 'Receipt created',
        data: {
          id: 'rec-1',
          receiptNumber: 'REC2026111000001',
          paymentId,
          amount: 50000,
          status: 'Issued'
        }
      };
      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue(mockReceipt as any);

      const result = await paymentService.createReceipt(paymentId, { payerName: 'HauNK' });

      expect(postSpy).toHaveBeenCalledWith(`/payments/${paymentId}/receipt`, { payerName: 'HauNK' });
      expect(result.data?.receiptNumber).toBe('REC2026111000001');

      await paymentService.createReceipt(paymentId);
      expect(postSpy).toHaveBeenLastCalledWith(`/payments/${paymentId}/receipt`, {});
    });

    it('cancelReceipt should POST to /payments/:id/receipt/cancel with reason', async () => {
      const mockCancelled: ApiResponse<any> = {
        success: true,
        message: 'Receipt cancelled',
        data: {
          id: 'rec-1',
          receiptNumber: 'REC2026111000001',
          status: 'Cancelled',
          cancellationReason: 'Khách hàng hoàn tiền'
        }
      };
      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue(mockCancelled as any);

      const result = await paymentService.cancelReceipt(paymentId, 'Khách hàng hoàn tiền');

      expect(postSpy).toHaveBeenCalledWith(`/payments/${paymentId}/receipt/cancel`, {
        cancellationReason: 'Khách hàng hoàn tiền'
      });
      expect(result.data?.status).toBe('Cancelled');
    });

    it('getReceipt should GET /payments/:id/receipt', async () => {
      const mockRes: ApiResponse<any> = {
        success: true,
        message: 'OK',
        data: { id: 'rec-1', receiptNumber: 'REC2026111000001', amount: 50000 }
      };
      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue(mockRes as any);

      const result = await paymentService.getReceipt(paymentId);

      expect(getSpy).toHaveBeenCalledWith(`/payments/${paymentId}/receipt`);
      expect(result.data?.id).toBe('rec-1');
    });

    it('getReceiptHtml should GET /payments/:id/receipt/html', async () => {
      const mockRes: ApiResponse<string> = {
        success: true,
        message: 'OK',
        data: '<html><body>Thermal Receipt 80mm</body></html>'
      };
      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue(mockRes as any);

      const result = await paymentService.getReceiptHtml(paymentId);

      expect(getSpy).toHaveBeenCalledWith(`/payments/${paymentId}/receipt/html`);
      expect(result.data).toContain('Thermal Receipt');
    });

    it('createVatInvoice should POST /payments/:id/vat-invoice with invoice request', async () => {
      const requestPayload = {
        invoiceType: 'Corporate' as const,
        buyerCompanyName: 'FPT Software',
        buyerTaxCode: '0101248141',
        buyerAddress: 'Khu CNC Hoa Lac, Ha Noi',
        buyerEmail: 'acc@fpt.com'
      };
      const mockRes: ApiResponse<any> = {
        success: true,
        message: 'Invoice created',
        data: {
          id: 'inv-1',
          invoiceNumber: '0000001',
          invoiceSerial: '1C26TMM',
          invoiceType: 'Corporate',
          buyerCompanyName: 'FPT Software',
          preTaxAmount: 100000,
          vatRate: 0.1,
          vatAmount: 10000,
          totalAmount: 110000,
          status: 'Issued'
        }
      };
      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue(mockRes as any);

      const result = await paymentService.createVatInvoice(paymentId, requestPayload);

      expect(postSpy).toHaveBeenCalledWith(`/payments/${paymentId}/vat-invoice`, requestPayload);
      expect(result.data?.invoiceSerial).toBe('1C26TMM');
    });

    it('createVatInvoice supports simplified Individual invoice without tax code or address', async () => {
      const requestPayload = {
        invoiceType: 'Individual' as const,
        buyerPhone: '0901234567',
        buyerEmail: 'khach@example.com',
        buyerName: 'Nguyen Van Khach',
        buyerCitizenId: '079099001234',
      };
      const mockRes: ApiResponse<any> = {
        success: true,
        message: 'Invoice created',
        data: {
          id: 'inv-ind-1',
          invoiceNumber: '0000002',
          invoiceSerial: '1C26TML',
          invoiceType: 'Individual',
          buyerPhone: '0901234567',
          buyerEmail: 'khach@example.com',
          preTaxAmount: 50000,
          vatRate: 0.1,
          vatAmount: 5000,
          totalAmount: 55000,
          status: 'Issued',
        },
      };
      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue(mockRes as any);

      const result = await paymentService.createVatInvoice(paymentId, requestPayload);

      expect(postSpy).toHaveBeenCalledWith(`/payments/${paymentId}/vat-invoice`, requestPayload);
      expect(result.data?.invoiceType).toBe('Individual');
      expect(result.data?.invoiceSerial).toBe('1C26TML');
    });

    it('getVatInvoice should GET /payments/:id/vat-invoice', async () => {
      const mockRes: ApiResponse<any> = {
        success: true,
        message: 'OK',
        data: { id: 'inv-1', invoiceNumber: '0000001' }
      };
      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue(mockRes as any);

      const result = await paymentService.getVatInvoice(paymentId);

      expect(getSpy).toHaveBeenCalledWith(`/payments/${paymentId}/vat-invoice`);
      expect(result.data?.invoiceNumber).toBe('0000001');
    });

    it('getVatInvoiceHtml should GET /payments/:id/vat-invoice/html', async () => {
      const mockRes: ApiResponse<string> = {
        success: true,
        message: 'OK',
        data: '<html><body>VAT Invoice A4</body></html>'
      };
      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue(mockRes as any);

      const result = await paymentService.getVatInvoiceHtml(paymentId);

      expect(getSpy).toHaveBeenCalledWith(`/payments/${paymentId}/vat-invoice/html`);
      expect(result.data).toContain('VAT Invoice A4');
    });

    it('resendVatInvoiceEmail should POST /payments/:id/vat-invoice/resend-email', async () => {
      const mockRes: ApiResponse<any> = {
        success: true,
        message: 'Email resent',
        data: { id: 'inv-1', invoiceNumber: '0000001', buyerEmail: 'acc@fpt.com' }
      };
      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue(mockRes as any);

      const result = await paymentService.resendVatInvoiceEmail(paymentId);

      expect(postSpy).toHaveBeenCalledWith(`/payments/${paymentId}/vat-invoice/resend-email`);
      expect(result.success).toBe(true);
      expect(result.data?.buyerEmail).toBe('acc@fpt.com');
    });

    it('getInvoiceAuditLogs should GET /payments/invoices/audit-logs with query params', async () => {
      const mockRes: ApiResponse<any> = {
        success: true,
        message: 'OK',
        data: { items: [], totalCount: 0, pageNumber: 1, pageSize: 10, totalPages: 0 }
      };
      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue(mockRes as any);

      await paymentService.getInvoiceAuditLogs({ vatInvoiceId: 'inv-1', page: 2, pageSize: 20 });

      expect(getSpy).toHaveBeenCalledWith('/payments/invoices/audit-logs?vatInvoiceId=inv-1&page=2&pageSize=20');

      await paymentService.getInvoiceAuditLogs({ paymentReceiptId: 'rec-1', action: 1 });
      expect(getSpy).toHaveBeenLastCalledWith('/payments/invoices/audit-logs?paymentReceiptId=rec-1&action=1');

      await paymentService.getInvoiceAuditLogs();
      expect(getSpy).toHaveBeenLastCalledWith('/payments/invoices/audit-logs');
    });
  });
});
