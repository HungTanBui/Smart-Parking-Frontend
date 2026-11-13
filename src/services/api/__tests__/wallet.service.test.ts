import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  walletService,
  WalletDto,
  PagedWalletTransactionsDto,
  TopupWalletResponseDto,
  WithdrawWalletResponseDto,
  PayBookingWithWalletResponseDto,
} from '../wallet.service';
import { paymentApiClient, ApiResponse } from '../apiClient';

describe('wallet.service API integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('apiGetWallet', () => {
    it('should call paymentApiClient.get with /wallet', async () => {
      const mockDto: WalletDto = {
        id: 'wal-123',
        balance: 500000,
        currency: 'VND',
        status: 'Active',
        hasPin: true,
        lowBalanceAlertThreshold: 50000,
        pinFreePaymentLimit: 1000000,
        dailySpendingLimit: 5000000,
        todaySpent: 0,
        isLowBalance: false,
        createdAt: '2026-11-05T00:00:00Z',
      };
      const mockResponse: ApiResponse<WalletDto> = {
        success: true,
        message: 'Lấy thông tin ví thành công.',
        data: mockDto,
      };

      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue(mockResponse as any);

      const res = await walletService.apiGetWallet();

      expect(getSpy).toHaveBeenCalledWith('/wallet');
      expect(res.success).toBe(true);
      expect(res.data?.balance).toBe(500000);
      expect(res.data?.currency).toBe('VND');
    });
  });

  describe('apiGetTransactions', () => {
    it('should call paymentApiClient.get with query parameters', async () => {
      const mockPaged: PagedWalletTransactionsDto = {
        items: [
          {
            id: 'tx-1',
            transactionType: 'Topup',
            amount: 200000,
            balanceBefore: 0,
            balanceAfter: 200000,
            status: 'Completed',
            description: 'Nạp tiền VNPay',
            createdAt: '2026-11-05T01:00:00Z',
          },
        ],
        totalCount: 1,
        page: 1,
        pageSize: 10,
        totalPages: 1,
      };

      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: mockPaged,
      } as any);

      const res = await walletService.apiGetTransactions(1, 10, 'Topup');

      expect(getSpy).toHaveBeenCalledWith('/wallet/transactions?page=1&pageSize=10&type=Topup');
      expect(res.data?.items.length).toBe(1);
    });
  });

  describe('apiTopup', () => {
    it('should call paymentApiClient.post with /wallet/topup', async () => {
      const mockResponse: ApiResponse<TopupWalletResponseDto> = {
        success: true,
        message: 'Nạp tiền thành công.',
        data: {
          transactionId: 'topup-tx-123',
          paymentMethod: 'Vnpay',
          amount: 200000,
          paymentUrl: 'https://sandbox.vnpayment.vn/test',
          status: 'Pending',
        },
      };

      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue(mockResponse as any);

      const res = await walletService.apiTopup({
        amount: 200000,
        paymentMethod: 'Vnpay',
        description: 'Nạp ví',
      });

      expect(postSpy).toHaveBeenCalledWith('/wallet/topup', {
        amount: 200000,
        paymentMethod: 'Vnpay',
        description: 'Nạp ví',
      });
      expect(res.data?.paymentUrl).toBe('https://sandbox.vnpayment.vn/test');
    });
  });

  describe('apiWithdraw', () => {
    it('should call paymentApiClient.post with /wallet/withdraw', async () => {
      const mockResponse: ApiResponse<WithdrawWalletResponseDto> = {
        success: true,
        message: 'Rút tiền thành công.',
        data: {
          transactionId: 'wd-tx-999',
          amount: 100000,
          remainingBalance: 400000,
          bankName: 'MBBank',
          bankAccountNumber: '0987654321',
          bankAccountHolder: 'NGUYEN VAN A',
          status: 'Completed',
          createdAt: '2026-11-05T02:00:00Z',
        },
      };

      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue(mockResponse as any);

      const res = await walletService.apiWithdraw({
        amount: 100000,
        bankName: 'MBBank',
        bankAccountNumber: '0987654321',
        bankAccountHolder: 'NGUYEN VAN A',
        pin: '123456',
      });

      expect(postSpy).toHaveBeenCalledWith('/wallet/withdraw', {
        amount: 100000,
        bankName: 'MBBank',
        bankAccountNumber: '0987654321',
        bankAccountHolder: 'NGUYEN VAN A',
        pin: '123456',
      });
      expect(res.data?.remainingBalance).toBe(400000);
    });
  });

  describe('apiPayBooking', () => {
    it('should call paymentApiClient.post with /wallet/pay-booking', async () => {
      const mockResponse: ApiResponse<PayBookingWithWalletResponseDto> = {
        success: true,
        message: 'Thanh toán thành công.',
        data: {
          paymentId: 'pay-uuid-1',
          bookingId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
          bookingCode: 'BOOK-A12',
          amountPaid: 30000,
          remainingBalance: 470000,
          status: 'Completed',
          paidAt: '2026-11-05T03:00:00Z',
        },
      };

      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue(mockResponse as any);

      const res = await walletService.apiPayBooking({
        bookingId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        note: 'Giữ chỗ ô A12',
      });

      expect(postSpy).toHaveBeenCalledWith('/wallet/pay-booking', {
        bookingId: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        note: 'Giữ chỗ ô A12',
      });
      expect(res.data?.bookingCode).toBe('BOOK-A12');
    });
  });

  describe('Domain Methods integration with Backend mapping', () => {
    it('getWallet maps Backend WalletDto to domain WalletInfo', async () => {
      vi.spyOn(paymentApiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: {
          id: 'wal-be-777',
          balance: 350000,
          currency: 'VND',
          status: 'Active',
          createdAt: '2026-11-05T04:00:00Z',
        },
      } as any);

      const res = await walletService.getWallet();

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data.id).toBe('wal-be-777');
        expect(res.data.balance).toBe(350000);
        expect(res.data.status).toBe('active');
        expect(res.data.cardNumber).toContain('8899');
      }
    });

    it('getTransactions maps Backend PagedWalletTransactionsDto correctly', async () => {
      vi.spyOn(paymentApiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: {
          items: [
            {
              id: 'tx-topup-1',
              transactionType: 'Topup',
              amount: 200000,
              balanceBefore: 150000,
              balanceAfter: 350000,
              status: 'Completed',
              description: 'Nạp tiền vào ví',
              createdAt: '2026-11-05T05:00:00Z',
            },
            {
              id: 'tx-pay-2',
              transactionType: 'Payment',
              amount: 50000,
              balanceBefore: 350000,
              balanceAfter: 300000,
              status: 'Completed',
              description: 'Thanh toán giữ chỗ',
              createdAt: '2026-11-05T05:30:00Z',
            },
            {
              id: 'tx-adjustment-3',
              transactionType: 'Adjustment',
              amount: 300000,
              balanceBefore: 300000,
              balanceAfter: 0,
              status: 'Completed',
              description: 'Điều chỉnh số dư ví theo yêu cầu người dùng',
              createdAt: '2026-11-05T06:00:00Z',
            },
          ],
          totalCount: 3,
          page: 1,
          pageSize: 20,
          totalPages: 1,
        },
      } as any);

      const res = await walletService.getTransactions();

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data.items.length).toBe(3);
        // Topup amount is positive
        expect(res.data.items[0].type).toBe('topup');
        expect(res.data.items[0].amount).toBe(200000);
        // Payment amount is negative
        expect(res.data.items[1].type).toBe('reservation_fee');
        expect(res.data.items[1].amount).toBe(-50000);
        expect(res.data.items[2].type).toBe('adjustment');
        expect(res.data.items[2].title).toBe('Điều chỉnh số dư ví');
        expect(res.data.items[2].amount).toBe(-300000);
      }
    });

    it('initiateTopup creates session with paymentUrl returned from Backend', async () => {
      vi.spyOn(paymentApiClient, 'post').mockResolvedValue({
        success: true,
        message: 'OK',
        data: {
          transactionId: 'topup-sess-99',
          paymentMethod: 'Vnpay',
          amount: 200000,
          paymentUrl: 'https://sandbox.vnpayment.vn/redirect-test',
          status: 'Pending',
        },
      } as any);

      const res = await walletService.initiateTopup({
        amount: 200000,
        method: 'vnpay',
        idempotencyKey: 'idem-1',
      });

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data.id).toBe('topup-sess-99');
        expect(res.data.paymentUrl).toBe('https://sandbox.vnpayment.vn/redirect-test');
      }
    });

    it('pay with Guid booking ID calls backend pay-booking and updates balance', async () => {
      const bookingGuid = 'a0000000-0000-0000-0000-000000000001';
      vi.spyOn(paymentApiClient, 'post').mockResolvedValue({
        success: true,
        message: 'OK',
        data: {
          paymentId: 'pay-res-1',
          bookingId: bookingGuid,
          bookingCode: 'RES-A1-001',
          amountPaid: 30000,
          remainingBalance: 270000,
          status: 'Completed',
          paidAt: '2026-11-05T06:00:00Z',
        },
      } as any);

      const res = await walletService.pay({
        amount: 30000,
        orderReferenceId: bookingGuid,
        description: 'Thanh toán đặt chỗ A1',
        idempotencyKey: 'pay-idem-1',
      });

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data.balanceAfter).toBe(270000);
        expect(res.data.amount).toBe(-30000);
      }
    });

    it('withdraw calls backend withdraw and returns transaction', async () => {
      vi.spyOn(paymentApiClient, 'post').mockResolvedValue({
        success: true,
        message: 'OK',
        data: {
          transactionId: 'wd-res-1',
          amount: 50000,
          remainingBalance: 220000,
          bankName: 'MBBank',
          bankAccountNumber: '0987654321',
          bankAccountHolder: 'NGUYEN VAN A',
          status: 'Completed',
          createdAt: '2026-11-05T06:30:00Z',
        },
      } as any);

      const res = await walletService.withdraw({
        amount: 50000,
        bankCode: 'MB',
        bankName: 'MBBank',
        accountNumber: '0987654321',
        accountName: 'NGUYEN VAN A',
        pin: '123456',
        idempotencyKey: 'wd-idem-1',
      });

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.data.amount).toBe(-50000);
        expect(res.data.balanceAfter).toBe(220000);
      }
    });
  });
});
