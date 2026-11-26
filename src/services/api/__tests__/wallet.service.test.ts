import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  walletService,
  MockWalletService,
  ApiWalletService,
  walletMockEnabled,
  WalletDto,
  PagedWalletTransactionsDto,
  TopupWalletResponseDto,
  WithdrawWalletResponseDto,
  PayBookingWithWalletResponseDto,
} from '../wallet.service';
import { paymentApiClient, ApiError, ApiResponse } from '../apiClient';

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

  describe('additional direct API methods & error paths', () => {
    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    });

    it('walletMockEnabled is true only when DEV and VITE_WALLET_MOCK=true', () => {
      vi.stubEnv('VITE_WALLET_MOCK', 'false');
      expect(walletMockEnabled()).toBe(false);
    });

    it('apiTransfer, apiGetWalletQr, apiLookupRecipient, apiResolveQr call expected endpoints', async () => {
      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue({
        success: true,
        message: 'OK',
        data: { transactionId: 'tr-1' },
      } as any);
      const getSpy = vi.spyOn(paymentApiClient, 'get').mockResolvedValue({
        success: true,
        message: 'OK',
        data: { walletId: 'w1' },
      } as any);

      await walletService.apiTransfer({ receiverPhone: '0901234567', amount: 20000, pin: '123456', note: 'hi' });
      expect(postSpy).toHaveBeenCalledWith('/wallet/transfer', {
        receiverPhone: '0901234567',
        amount: 20000,
        pin: '123456',
        note: 'hi',
      });

      await walletService.apiGetWalletQr();
      expect(getSpy).toHaveBeenCalledWith('/wallet/qr');

      await walletService.apiLookupRecipient('0901 234');
      expect(getSpy).toHaveBeenCalledWith('/wallet/recipient?phone=0901%20234');

      await walletService.apiResolveQr('QR_PAYLOAD');
      expect(postSpy).toHaveBeenCalledWith('/wallet/resolve-qr', { qrData: 'QR_PAYLOAD' });
    });

    it('apiToggleLock, apiUpdateSettings, apiSetPin, apiChangePin, apiForgotPin, apiResetPin handle success and errors', async () => {
      const putSpy = vi.spyOn(paymentApiClient, 'put').mockResolvedValue({ success: true, message: 'OK', data: {} } as any);
      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValue({ success: true, message: 'OK', data: {} } as any);

      await walletService.apiToggleLock({ lock: true, pin: '123456' });
      expect(putSpy).toHaveBeenCalledWith('/wallet/lock', { lock: true, pin: '123456' });

      await walletService.apiUpdateSettings({
        lowBalanceAlertThreshold: 100000,
        pinFreePaymentLimit: 500000,
        dailySpendingLimit: 3000000,
      });
      expect(putSpy).toHaveBeenCalledWith('/wallet/settings', {
        lowBalanceAlertThreshold: 100000,
        pinFreePaymentLimit: 500000,
        dailySpendingLimit: 3000000,
      });

      await walletService.apiSetPin({ pin: '123456', confirmPin: '123456' });
      expect(postSpy).toHaveBeenCalledWith('/wallet/pin', { pin: '123456', confirmPin: '123456' });

      await walletService.apiChangePin({ oldPin: '123456', newPin: '654321', confirmNewPin: '654321' });
      expect(putSpy).toHaveBeenCalledWith('/wallet/pin', { oldPin: '123456', newPin: '654321', confirmNewPin: '654321' });

      await walletService.apiForgotPin({ channel: 'email' });
      expect(postSpy).toHaveBeenCalledWith('/wallet/pin/forgot', { channel: 'email' });

      await walletService.apiResetPin({ otp: '123456', newPin: '654321', confirmNewPin: '654321' });
      expect(putSpy).toHaveBeenCalledWith('/wallet/pin/reset', { otp: '123456', newPin: '654321', confirmNewPin: '654321' });

      vi.stubEnv('VITE_WALLET_MOCK', 'false');
      postSpy.mockRejectedValueOnce(new ApiError('PIN không hợp lệ', 400));
      await expect(walletService.apiSetPin({ pin: '123456', confirmPin: '123456' })).rejects.toThrow('PIN không hợp lệ');

      putSpy.mockRejectedValueOnce(new Error('Network down'));
      await expect(walletService.apiChangePin({ oldPin: '1', newPin: '2', confirmNewPin: '2' })).rejects.toThrow('Network down');

      postSpy.mockRejectedValueOnce(new ApiError('Too many requests', 429));
      await expect(walletService.apiForgotPin({ channel: 'email' })).rejects.toThrow('Too many requests');

      putSpy.mockRejectedValueOnce(new ApiError('OTP sai', 400));
      await expect(walletService.apiResetPin({ otp: '000000', newPin: '1', confirmNewPin: '1' })).rejects.toThrow('OTP sai');
    });

    it('getWallet maps locked status, loyalty fields, and handles empty/error responses', async () => {
      vi.stubEnv('VITE_WALLET_MOCK', 'false');
      const getSpy = vi.spyOn(paymentApiClient, 'get');

      getSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          id: 'w-locked',
          balance: 100000,
          currency: 'VND',
          status: 'Locked',
          hasPin: true,
          lowBalanceAlertThreshold: 20000,
          pinFreePaymentLimit: 300000,
          dailySpendingLimit: 2000000,
          todaySpent: 0,
          isLowBalance: false,
          createdAt: '2026-11-01T00:00:00Z',
          loyaltyPoints: 1500,
          lifetimeLoyaltyPoints: 2500,
          loyaltyTier: 'Gold',
        },
      } as any);

      const lockedRes = await walletService.getWallet();
      expect(lockedRes.ok).toBe(true);
      if (lockedRes.ok) {
        expect(lockedRes.data.status).toBe('locked');
        expect(lockedRes.data.points).toBe(1500);
        expect(lockedRes.data.lifetimePoints).toBe(2500);
        expect(lockedRes.data.tier).toBe('Gold');
      }

      getSpy.mockResolvedValueOnce({ success: false, message: 'Fail', data: null } as any);
      const failRes = await walletService.getWallet();
      expect(failRes.ok).toBe(false);
      if (!failRes.ok) expect(failRes.error.code).toBe('NETWORK_ERROR');

      getSpy.mockRejectedValueOnce(new ApiError('Máy chủ bảo trì', 503));
      const apiErrRes = await walletService.getWallet();
      expect(apiErrRes.ok).toBe(false);
      if (!apiErrRes.ok) expect(apiErrRes.error.message).toBe('Máy chủ bảo trì');
    });

    it('getTransactions maps all transaction types, query filters, and handles failures', async () => {
      vi.stubEnv('VITE_WALLET_MOCK', 'false');
      const getSpy = vi.spyOn(paymentApiClient, 'get');

      getSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          items: [
            {
              id: 'tx-wd',
              transactionType: 'Withdraw',
              amount: 50000,
              balanceBefore: 200000,
              balanceAfter: 150000,
              status: 'Pending',
              description: 'Rút tiền',
              bankName: 'VCB',
              bankAccountNumber: '1234',
              referenceId: 'WAL-WD-1',
              createdAt: '2026-11-05T01:00:00Z',
            },
            {
              id: 'tx-tout',
              transactionType: 'TransferOut',
              amount: 20000,
              balanceBefore: 150000,
              balanceAfter: 130000,
              status: 'Completed',
              description: 'Chuyển tiền đến Nguyễn Văn B - cafe',
              createdAt: '2026-11-05T02:00:00Z',
            },
            {
              id: 'tx-tin',
              transactionType: 'TransferIn',
              amount: 30000,
              balanceBefore: 130000,
              balanceAfter: 160000,
              status: 'Completed',
              description: 'Nhận tiền từ Trần Văn C - trả nợ',
              createdAt: '2026-11-05T03:00:00Z',
            },
            {
              id: 'tx-ref',
              transactionType: 'Refund',
              amount: 40000,
              balanceBefore: 160000,
              balanceAfter: 200000,
              status: 'Completed',
              description: 'Hoàn tiền',
              createdAt: '2026-11-05T04:00:00Z',
            },
            {
              id: 'tx-park',
              transactionType: 'Payment',
              amount: 25000,
              balanceBefore: 200000,
              balanceAfter: 175000,
              status: 'Completed',
              description: 'Thanh toán phiên đỗ xe',
              paymentId: 'pay-99',
              createdAt: '2026-11-05T05:00:00Z',
            },
            {
              id: 'tx-other',
              transactionType: 'UnknownType',
              amount: 10000,
              balanceBefore: 175000,
              balanceAfter: 165000,
              status: 'Completed',
              description: 'Khác',
              createdAt: '2026-11-05T06:00:00Z',
            },
          ],
          totalCount: 6,
          page: 2,
          pageSize: 10,
          totalPages: 1,
        },
      } as any);

      const res = await walletService.getTransactions({ page: 2, pageSize: 10, type: 'parking_fee' });
      expect(getSpy).toHaveBeenCalledWith('/wallet/transactions?page=2&pageSize=10&type=Payment');
      expect(res.ok).toBe(true);
      if (res.ok) {
        const items = res.data.items;
        expect(items[0]).toMatchObject({ type: 'withdraw', status: 'pending', code: 'WAL-WD-1', amount: -50000, paymentMethod: 'VCB - 1234' });
        expect(items[1]).toMatchObject({ type: 'transfer', title: 'Chuyển tiền đến Nguyễn Văn B', amount: -20000 });
        expect(items[2]).toMatchObject({ type: 'transfer', title: 'Nhận tiền từ Trần Văn C', amount: 30000 });
        expect(items[3]).toMatchObject({ type: 'refund', title: 'Hoàn tiền đỗ xe', amount: 40000 });
        expect(items[4]).toMatchObject({ type: 'parking_fee', paymentId: 'pay-99', amount: -25000 });
        expect(items[5]).toMatchObject({ type: 'reservation_fee', amount: -10000 });
      }

      getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: { items: [], totalCount: 0, page: 1, pageSize: 20, totalPages: 0 } } as any);
      await walletService.getTransactions({ type: 'withdraw' });
      expect(getSpy).toHaveBeenLastCalledWith('/wallet/transactions?page=1&pageSize=20&type=Withdraw');

      getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: { items: [], totalCount: 0, page: 1, pageSize: 20, totalPages: 0 } } as any);
      await walletService.getTransactions({ type: 'refund' });
      expect(getSpy).toHaveBeenLastCalledWith('/wallet/transactions?page=1&pageSize=20&type=Refund');

      getSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));
      const errRes = await walletService.getTransactions();
      expect(errRes.ok).toBe(false);
    });

    it('initiateTopup (vietqr), getTopup, and completeTopup handle gateway QR, polling, pending, and errors', async () => {
      vi.stubEnv('VITE_WALLET_MOCK', 'false');
      const svc = new ApiWalletService(new MockWalletService());
      const postSpy = vi.spyOn(paymentApiClient, 'post').mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          transactionId: 'pay-qr-1',
          paymentMethod: 'Payos',
          amount: 100000,
          paymentUrl: 'https://pay.payos.vn/1',
          qrCode: '000201010212RAW_EMV_PAYLOAD',
          status: 'Pending',
        },
      } as any);

      const topupRes = await svc.initiateTopup({
        amount: 100000,
        method: 'vietqr',
        idempotencyKey: 'k1',
      });
      expect(postSpy).toHaveBeenCalledWith(
        '/wallet/topup',
        expect.objectContaining({ paymentMethod: 'Payos', amount: 100000 })
      );
      expect(topupRes.ok).toBe(true);
      if (topupRes.ok) {
        expect(topupRes.data.qrUrl).toBeUndefined();
        const cached = await svc.getTopup('pay-qr-1');
        expect(cached.ok).toBe(true);
      }

      postSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          transactionId: 'pay-qr-2',
          paymentMethod: 'Payos',
          amount: 100000,
          qrCode: 'data:image/png;base64,ABC',
          status: 'Pending',
        },
      } as any);
      const qrImgRes = await svc.initiateTopup({ amount: 100000, method: 'vietqr', idempotencyKey: 'k2' });
      if (qrImgRes.ok) expect(qrImgRes.data.qrUrl).toBe('data:image/png;base64,ABC');

      postSpy.mockRejectedValueOnce(new ApiError('Gateway down', 502));
      const failTopup = await svc.initiateTopup({ amount: 100000, method: 'vnpay', idempotencyKey: 'k3' });
      expect(failTopup.ok).toBe(false);

      const getSpy = vi.spyOn(paymentApiClient, 'get');
      getSpy
        .mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: { status: 'Completed', transactionReference: 'REF-100' },
        } as any)
        .mockResolvedValueOnce({
          success: true,
          message: 'OK',
          data: {
            items: [
              {
                id: 'ledger-1',
                transactionType: 'Topup',
                amount: 100000,
                balanceBefore: 0,
                balanceAfter: 100000,
                status: 'Completed',
                description: 'Nạp ví',
                referenceId: 'REF-100',
                createdAt: '2026-11-05T00:00:00Z',
              },
            ],
            totalCount: 1,
            page: 1,
            pageSize: 20,
            totalPages: 1,
          },
        } as any);

      const completed = await svc.completeTopup('pay-qr-1');
      expect(completed.ok).toBe(true);
      if (completed.ok) expect(completed.data.amount).toBe(100000);

      getSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { status: 'Pending', transactionReference: 'REF-101' },
      } as any);
      const pendingRes = await svc.completeTopup('pay-qr-2');
      expect(pendingRes.ok).toBe(false);
      if (!pendingRes.ok) expect(pendingRes.error.message).toMatch(/Chưa nhận được tiền nạp/);

      getSpy.mockRejectedValueOnce(new ApiError('Timeout', 504));
      const errComplete = await svc.completeTopup('pay-qr-2');
      expect(errComplete.ok).toBe(false);
    });

    it('pay, refund, withdraw, and transfer map backend error codes and fallback errors', async () => {
      vi.stubEnv('VITE_WALLET_MOCK', 'false');
      const guid = 'a0000000-0000-0000-0000-000000000002';
      const postSpy = vi.spyOn(paymentApiClient, 'post');

      const nonGuidPay = await walletService.pay({
        amount: 20000,
        orderReferenceId: 'NOT-A-GUID',
        description: 'test',
        idempotencyKey: 'p1',
      });
      expect(nonGuidPay.ok).toBe(false);

      postSpy.mockResolvedValueOnce({
        success: true,
        message: 'Confirming',
        data: {
          paymentId: 'p-confirm',
          bookingId: guid,
          bookingCode: 'BK-1',
          amountPaid: 20000,
          remainingBalance: 80000,
          status: 'Confirming',
          paidAt: '2026-11-05T00:00:00Z',
        },
      } as any);
      const confirmingPay = await walletService.pay({
        amount: 20000,
        orderReferenceId: guid,
        description: 'test',
        idempotencyKey: 'p2',
      });
      expect(confirmingPay.ok).toBe(true);
      if (confirmingPay.ok) expect(confirmingPay.data.status).toBe('pending');

      const errorCases: Array<[string, string, string]> = [
        ['INSUFFICIENT_WALLET_BALANCE', 'Không đủ', 'INSUFFICIENT_BALANCE'],
        ['WALLET_LOCKED', 'Ví khóa', 'WALLET_LOCKED'],
        ['PIN_REQUIRED', 'Cần PIN', 'PIN_REQUIRED'],
        ['WALLET_PIN_NOT_SET', 'Chưa cài PIN', 'PIN_REQUIRED'],
        ['INVALID_WALLET_PIN', 'Sai PIN', 'PIN_INVALID'],
        ['DAILY_SPENDING_LIMIT_EXCEEDED', 'Vượt hạn mức', 'LIMIT_EXCEEDED'],
        ['OTHER', 'Lỗi khác', 'UNKNOWN'],
      ];
      for (const [beCode, msg, expectedCode] of errorCases) {
        postSpy.mockRejectedValueOnce(new ApiError(msg, 400, undefined, beCode));
        const res = await walletService.pay({
          amount: 20000,
          orderReferenceId: guid,
          description: 'test',
          idempotencyKey: 'p-err',
        });
        expect(res.ok).toBe(false);
        if (!res.ok) expect(res.error.code).toBe(expectedCode);
      }

      const refundRes = await walletService.refund('tx-1', 'Huỷ');
      expect(refundRes.ok).toBe(false);
      if (!refundRes.ok) expect(refundRes.error.message).toMatch(/Hoàn tiền được xử lý tự động/);

      postSpy.mockRejectedValueOnce(new ApiError('Mã PIN sai', 400, undefined, 'INVALID_WALLET_PIN'));
      const wdErr = await walletService.withdraw({
        amount: 50000,
        bankCode: 'MB',
        bankName: 'MB',
        accountNumber: '123',
        accountName: 'A',
        pin: '000000',
        idempotencyKey: 'wd-e',
      });
      expect(wdErr.ok).toBe(false);
      if (!wdErr.ok) expect(wdErr.error.code).toBe('PIN_INVALID');

      postSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          transactionId: 'tr-ok-1',
          receiverUserId: 'u2',
          amount: 50000,
          remainingBalance: 150000,
          status: 'Completed',
          createdAt: '2026-11-05T00:00:00Z',
        },
      } as any);
      const trOk = await walletService.transfer({
        amount: 50000,
        recipientPhone: '0901234567',
        pin: '123456',
        idempotencyKey: 'tr-1',
      });
      expect(trOk.ok).toBe(true);
      if (trOk.ok) expect(trOk.data.amount).toBe(-50000);

      postSpy.mockRejectedValueOnce(new ApiError('Ví đã bị khóa', 403, undefined, 'WALLET_LOCKED'));
      const trErr = await walletService.transfer({
        amount: 50000,
        recipientPhone: '0901234567',
        pin: '123456',
        idempotencyKey: 'tr-2',
      });
      expect(trErr.ok).toBe(false);
      if (!trErr.ok) expect(trErr.error.code).toBe('WALLET_LOCKED');
    });

    it('toggleLock, setLimits, setLowBalanceThreshold, QR, lookup, loyalty, and helpers', async () => {
      vi.stubEnv('VITE_WALLET_MOCK', 'false');
      const putSpy = vi.spyOn(paymentApiClient, 'put');
      const getSpy = vi.spyOn(paymentApiClient, 'get');
      const postSpy = vi.spyOn(paymentApiClient, 'post');

      putSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { id: 'w1', balance: 100000, currency: 'VND', status: 'Locked', hasPin: true, lowBalanceAlertThreshold: 50000, pinFreePaymentLimit: 1000000, dailySpendingLimit: 5000000, todaySpent: 0, isLowBalance: false, createdAt: '2026-11-05T00:00:00Z' },
      } as any);
      const lockOk = await walletService.toggleLock(true, '123456');
      expect(lockOk.ok).toBe(true);

      putSpy.mockRejectedValueOnce(new ApiError('Sai PIN', 400, undefined, 'INVALID_WALLET_PIN'));
      const lockPinErr = await walletService.toggleLock(false, '000000');
      expect(lockPinErr.ok).toBe(false);
      if (!lockPinErr.ok) expect(lockPinErr.error.code).toBe('PIN_INVALID');

      putSpy.mockRejectedValueOnce(new ApiError('Khóa do nhập sai', 423, undefined, 'WALLET_LOCKED_BY_PIN_ATTEMPTS'));
      const lockMaxErr = await walletService.toggleLock(false, '000000');
      if (!lockMaxErr.ok) expect(lockMaxErr.error.code).toBe('WALLET_LOCKED');

      putSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { id: 'w1', balance: 100000, currency: 'VND', status: 'Active', hasPin: true, lowBalanceAlertThreshold: 50000, pinFreePaymentLimit: 200000, dailySpendingLimit: 2000000, todaySpent: 0, isLowBalance: false, createdAt: '2026-11-05T00:00:00Z' },
      } as any);
      const limitsOk = await walletService.setLimits({ perTransaction: 200000, perDay: 2000000 });
      expect(limitsOk.ok).toBe(true);

      putSpy.mockRejectedValueOnce(new ApiError('Bad limit', 400));
      const threshErr = await walletService.setLowBalanceThreshold(10000);
      expect(threshErr.ok).toBe(false);

      getSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: { walletId: 'w1', qrData: 'Q', qrUrl: 'U' } } as any);
      expect((await walletService.getWalletQr()).ok).toBe(true);

      getSpy.mockRejectedValueOnce(new ApiError('Không tìm thấy', 404));
      expect((await walletService.lookupRecipient('0900000000')).ok).toBe(false);

      postSpy.mockResolvedValueOnce({ success: true, message: 'OK', data: { userId: 'u2', fullName: 'B', maskedPhone: '090***', isWalletActive: true } } as any);
      expect((await walletService.resolveQr('Q')).ok).toBe(true);

      postSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: { redeemedPoints: 100, addedBonusVnd: 10000, remainingPoints: 900, lifetimePoints: 1000, tier: 'Silver', newWalletBalance: 110000 },
      } as any);
      const redeemOk = await walletService.redeemPoints(100);
      expect(redeemOk.ok).toBe(true);
      if (redeemOk.ok) expect(redeemOk.data).toEqual({ redeemedPoints: 100, addedBonus: 10000, newBalance: 110000 });

      postSpy.mockResolvedValueOnce({ success: false, message: 'Không đủ điểm' } as any);
      expect((await walletService.redeemPoints(9999)).ok).toBe(false);

      getSpy.mockResolvedValueOnce({
        success: true,
        message: 'OK',
        data: {
          items: [
            { id: '1', transactionType: 'Redeem', pointsDelta: -100, balanceAfter: 900, description: 'Đổi', createdAt: '2026-11-05T00:00:00Z' },
            { id: '2', transactionType: 'Clawback', pointsDelta: -50, balanceAfter: 850, description: 'Thu hồi', createdAt: '2026-11-05T00:00:00Z' },
            { id: '3', transactionType: 'Earn', pointsDelta: 20, balanceAfter: 870, description: 'Thưởng', createdAt: '2026-11-05T00:00:00Z' },
          ],
        },
      } as any);
      const pts = await walletService.getPointHistory();
      expect(pts).toHaveLength(3);
      expect(pts[0].type).toBe('redeem');
      expect(pts[1].title).toBe('Thu hồi điểm');
      expect(pts[2].type).toBe('earn');

      getSpy.mockRejectedValueOnce(new Error('fail'));
      expect(await walletService.getPointHistory()).toEqual([]);

      const hideRes = await walletService.setHideBalance(true);
      expect(hideRes.ok).toBe(true);
      expect((await walletService.getTopupPackages()).length).toBeGreaterThan(0);
      walletService.clearLocalData();
    });
  });

  describe('MockWalletService direct behavior', () => {
    it('supports full mock wallet lifecycle, validations, filters, PINs, and loyalty', async () => {
      const mock = new MockWalletService();
      await mock.resetMock();
      await mock.apiSetPin({ pin: '123456', confirmPin: '123456' });

      expect((await mock.initiateTopup({ amount: 5000, method: 'vietqr', idempotencyKey: 'm1' })).ok).toBe(false);
      const sess = await mock.initiateTopup({ amount: 200000, method: 'vietqr', bonusAmount: 10000, idempotencyKey: 'm2' });
      expect(sess.ok).toBe(true);
      if (!sess.ok) return;

      expect((await mock.getTopup(sess.data.id)).ok).toBe(true);
      expect((await mock.getTopup('missing')).ok).toBe(false);
      expect((await mock.completeTopup('missing')).ok).toBe(false);

      const done = await mock.completeTopup(sess.data.id);
      expect(done.ok).toBe(true);
      const doneAgain = await mock.completeTopup(sess.data.id);
      expect(doneAgain.ok).toBe(true);

      // Withdraw validations & success
      expect((await mock.withdraw({ amount: 50000, bankCode: 'MB', bankName: 'MB', accountNumber: '1', accountName: 'A', pin: '000000', idempotencyKey: 'w1' })).ok).toBe(false);
      expect((await mock.withdraw({ amount: 10000, bankCode: 'MB', bankName: 'MB', accountNumber: '1', accountName: 'A', pin: '123456', idempotencyKey: 'w2' })).ok).toBe(false);
      expect((await mock.withdraw({ amount: 500000, bankCode: 'MB', bankName: 'MB', accountNumber: '1', accountName: 'A', pin: '123456', idempotencyKey: 'w3' })).ok).toBe(false);
      expect((await mock.withdraw({ amount: 50000, bankCode: 'MB', bankName: 'MB', accountNumber: '1', accountName: 'A', pin: '123456', idempotencyKey: 'w4' })).ok).toBe(true);

      // Transfer validations & success
      expect((await mock.transfer({ amount: 5000, recipientPhone: '0901112222', pin: '123456', idempotencyKey: 't1' })).ok).toBe(false);
      expect((await mock.transfer({ amount: 20000, recipientPhone: '0901112222', pin: '123456', note: 'test', idempotencyKey: 't2' })).ok).toBe(true);

      // Pay PIN & refund
      await mock.setLimits({ perTransaction: 10000, perDay: 5000000 });
      await mock.setLowBalanceThreshold(30000);
      expect((await mock.pay({ amount: 20000, orderReferenceId: 'o1', description: 'd', idempotencyKey: 'p1' })).ok).toBe(false);
      expect((await mock.pay({ amount: 20000, orderReferenceId: 'o1', description: 'd', pin: '999999', idempotencyKey: 'p2' })).ok).toBe(false);
      const paid = await mock.pay({ amount: 20000, orderReferenceId: 'o1', description: 'd', pin: '123456', idempotencyKey: 'p3' });
      expect(paid.ok).toBe(true);
      if (paid.ok) {
        expect((await mock.getTransactionById(paid.data.id)).ok).toBe(true);
        expect((await mock.refund(paid.data.id, 'huỷ')).ok).toBe(true);
      }
      expect((await mock.getTransactionById('missing')).ok).toBe(false);
      expect((await mock.refund('missing', 'huỷ')).ok).toBe(false);

      // Transaction query filters
      const filtered = await mock.getTransactions({ type: 'topup', q: 'Nạp', from: '2020-01-01', to: '2099-12-31', page: 1, pageSize: 5 });
      expect(filtered.ok && filtered.data.items.length).toBeGreaterThan(0);

      // Loyalty
      expect((await mock.redeemPoints(0)).ok).toBe(false);
      expect((await mock.redeemPoints(100)).ok).toBe(true);
      expect((await mock.redeemReward({ id: 'v1', title: 'Voucher', points: 0 })).ok).toBe(false);
      expect((await mock.redeemReward({ id: 'v1', title: 'Voucher', points: 100 })).ok).toBe(true);
      expect((await mock.getPointHistory()).length).toBeGreaterThan(0);

      // Direct API wrappers on MockWalletService
      expect((await mock.apiGetWallet()).success).toBe(true);
      expect((await mock.apiGetTransactions()).success).toBe(true);
      expect((await mock.apiTopup({ amount: 50000, paymentMethod: 'Vnpay' })).success).toBe(true);
      expect((await mock.apiPayBooking({ bookingId: 'b1' })).success).toBe(true);
      expect((await mock.apiWithdraw({ amount: 50000, bankName: 'MB', bankAccountNumber: '1', bankAccountHolder: 'A', pin: '123456' })).success).toBe(true);
      expect((await mock.apiTransfer({ receiverPhone: '0901', amount: 10000, pin: '123456' })).success).toBe(true);
      expect((await mock.apiGetWalletQr()).success).toBe(true);
      expect((await mock.apiLookupRecipient('0901234567')).success).toBe(true);
      expect((await mock.apiResolveQr('QR')).success).toBe(true);
      expect((await mock.apiToggleLock({ lock: true })).data?.status).toBe('Locked');
      expect((await mock.apiUpdateSettings({ lowBalanceAlertThreshold: 10000, pinFreePaymentLimit: 100000, dailySpendingLimit: 1000000 })).success).toBe(true);
      expect((await mock.apiChangePin({ oldPin: '123456', newPin: '654321', confirmNewPin: '654321' })).success).toBe(true);
      expect((await mock.apiForgotPin({ channel: 'email' })).data?.devOtp).toBe('123456');
      expect((await mock.apiResetPin({ otp: '123456', newPin: '111111', confirmNewPin: '111111' })).success).toBe(true);
      await expect(mock.apiResetPin({ otp: '000000', newPin: '111111', confirmNewPin: '111111' })).rejects.toThrow();

      mock.clearLocalData();
    });
  });
});
