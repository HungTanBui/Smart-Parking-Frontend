import { describe, it, expect, vi, beforeEach } from 'vitest';
import { apiClient, request, ApiError } from '../apiClient';

describe('apiClient and request utility', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  describe('ApiError', () => {
    it('should construct ApiError with status and errors correctly', () => {
      // Arrange
      const message = 'Validation failed';
      const status = 400;
      const errors = { Email: ['Invalid email format'] };

      // Act
      const error = new ApiError(message, status, errors);

      // Assert
      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe('ApiError');
      expect(error.message).toBe(message);
      expect(error.status).toBe(status);
      expect(error.errors).toEqual(errors);
    });
  });

  describe('request function', () => {
    it('preserves conflict data and errorCode on ApiError for a 409 response', async () => {
      const data = { reservationId: 'old-booking-1', canCancel: true };
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({ message: 'Booking conflict', errorCode: 'PLATE_TIME_CONFLICT', data }),
      });

      await expect(request('/reservations/pending')).rejects.toMatchObject({
        name: 'ApiError',
        status: 409,
        code: 'PLATE_TIME_CONFLICT',
        data,
      });
    });

    it('should send GET request with authorization token and return data on success', () => {
      // Arrange
      localStorage.setItem('spacein_access_token', 'mock-token-123');
      const mockResponseData = { success: true, message: 'OK', data: { id: 1 } };
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockResponseData,
      });
      global.fetch = mockFetch;

      // Act
      return request('/test-endpoint').then((result) => {
        // Assert
        expect(mockFetch).toHaveBeenCalledTimes(1);
        const [url, init] = mockFetch.mock.calls[0];
        expect(url).toContain('/test-endpoint');
        expect(init.headers['Authorization']).toBe('Bearer mock-token-123');
        expect(init.headers['Content-Type']).toBe('application/json');
        expect(result).toEqual(mockResponseData);
      });
    });

    it('should support full absolute HTTP URLs', async () => {
      // Arrange
      const absoluteUrl = 'https://custom-api.com/v1/health';
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, message: 'Healthy' }),
      });
      global.fetch = mockFetch;

      // Act
      const result = await request(absoluteUrl);

      // Assert
      expect(mockFetch).toHaveBeenCalledWith(
        absoluteUrl,
        expect.objectContaining({ headers: expect.any(Object) })
      );
      expect(result.success).toBe(true);
    });

    it('should omit Content-Type when sending FormData body', async () => {
      // Arrange
      const formData = new FormData();
      formData.append('key', 'value');
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, message: 'Uploaded' }),
      });
      global.fetch = mockFetch;

      // Act
      await request('/upload', { method: 'POST', body: formData });

      // Assert
      const [, init] = mockFetch.mock.calls[0];
      expect(init.headers['Content-Type']).toBeUndefined();
    });

    it('should extract the first validation error message when response has errors dict', async () => {
      // Arrange
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({
          success: false,
          message: 'Dữ liệu không hợp lệ',
          errors: {
            Password: ['Mật khẩu phải chứa ít nhất 8 ký tự', 'Phải có số'],
          },
        }),
      });
      global.fetch = mockFetch;

      // Act & Assert
      await expect(request('/auth/register')).rejects.toThrow('Mật khẩu phải chứa ít nhất 8 ký tự');
    });

    it('should extract the first validation error message from errorDetails array when errors dict is absent', async () => {
      // Arrange
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({
          success: false,
          message: 'Validation failed.',
          errorCode: 'VALIDATION_FAILED',
          errorDetails: ['Email domain not supported.', 'Password too short.'],
        }),
      });
      global.fetch = mockFetch;

      // Act & Assert
      try {
        await request('/auth/register');
        expect.fail('should have thrown ApiError');
      } catch (err: any) {
        expect(err.message).toBe('Email domain not supported.');
        expect(err.code).toBe('VALIDATION_FAILED');
        expect(err.errorDetails).toEqual(['Email domain not supported.', 'Password too short.']);
      }
    });

    it('should show the top-level message for ErrorDetail objects, never [object Object]', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({
          success: false,
          message: 'Đã có lỗi xảy ra. Vui lòng thử lại sau.',
          errorCode: 'UNEXPECTED_ERROR',
          errorDetails: [{ errorMessage: 'Object reference not set', errorCode: 'InternalServerError', errorField: 'Api' }],
          errors: null,
        }),
      });
      global.fetch = mockFetch;

      await expect(request('/slots')).rejects.toThrow('Đã có lỗi xảy ra. Vui lòng thử lại sau.');
    });

    it('should use ErrorDetail.errorMessage when the top-level message is missing', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({
          success: false,
          errorCode: 'CONFLICT',
          errorDetails: [{ errorMessage: 'Email này đã được sử dụng.', errorCode: 'CONFLICT', errorField: '' }],
        }),
      });
      global.fetch = mockFetch;

      await expect(request('/auth/register')).rejects.toThrow('Email này đã được sử dụng.');
    });

    it('should fallback to status code message when response is not ok and body is empty', async () => {
      // Arrange
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => {
          throw new Error('Invalid JSON');
        },
      });
      global.fetch = mockFetch;

      // Act & Assert
      await expect(request('/crash')).rejects.toThrow('Lỗi máy chủ (500)');
    });

    it('should throw friendly backend connection error when fetch fails with network TypeError', async () => {
      // Arrange
      const typeError = new TypeError('Failed to fetch');
      global.fetch = vi.fn().mockRejectedValue(typeError);

      // Act & Assert
      await expect(request('/ping')).rejects.toThrow(
        'Không thể kết nối đến máy chủ Backend'
      );
    });

    it('should throw generic error message when unknown error occurs', async () => {
      // Arrange
      const customError = new Error('Custom exception');
      global.fetch = vi.fn().mockRejectedValue(customError);

      // Act & Assert
      await expect(request('/unknown-fail')).rejects.toThrow('Custom exception');
    });

    it('should deduplicate concurrent identical GET requests and still execute sequential calls', async () => {
      // Arrange
      let resolvePending!: (val: unknown) => void;
      const firstResponsePromise = new Promise((resolve) => {
        resolvePending = resolve;
      });
      const mockFetch = vi
        .fn()
        .mockReturnValueOnce(firstResponsePromise)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ success: true, message: 'OK', data: { seq: 2 } }),
        });
      global.fetch = mockFetch as unknown as typeof fetch;

      // Act: concurrent identical GET calls
      const reqA = request('/dedup-check');
      const reqB = request('/dedup-check');
      resolvePending({
        ok: true,
        json: async () => ({ success: true, message: 'OK', data: { seq: 1 } }),
      });
      const [resA, resB] = await Promise.all([reqA, reqB]);

      // Sequential call after settlement should issue a fresh fetch
      const resC = await request('/dedup-check');

      // Assert
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(resA.data).toEqual({ seq: 1 });
      expect(resB.data).toEqual({ seq: 1 });
      expect(resC.data).toEqual({ seq: 2 });
    });
  });

  describe('apiClient HTTP helper methods', () => {
    it('apiClient.get should call request with GET method', async () => {
      // Arrange
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, message: 'Got' }),
      });
      global.fetch = mockFetch;

      // Act
      const res = await apiClient.get('/items');

      // Assert
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/items'),
        expect.objectContaining({ method: 'GET' })
      );
      expect(res.message).toBe('Got');
    });

    it('apiClient.post should serialize JSON and pass custom options', async () => {
      // Arrange
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, message: 'Created' }),
      });
      global.fetch = mockFetch;
      const body = { name: 'SpaceIn' };

      // Act
      await apiClient.post('/items', body);

      // Assert
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/items'),
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify(body),
        })
      );
    });

    it('apiClient.post should pass raw body if FormData', async () => {
      // Arrange
      const formData = new FormData();
      formData.append('file', 'data');
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, message: 'Created' }),
      });
      global.fetch = mockFetch;

      // Act
      await apiClient.post('/items/upload', formData);

      // Assert
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/items/upload'),
        expect.objectContaining({
          method: 'POST',
          body: formData,
        })
      );
    });

    it('apiClient.put should serialize JSON or pass undefined body', async () => {
      // Arrange
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, message: 'Updated' }),
      });
      global.fetch = mockFetch;

      // Act
      await apiClient.put('/items/1', { title: 'New' });
      await apiClient.put('/items/1/empty');

      // Assert
      expect(mockFetch).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining('/items/1'),
        expect.objectContaining({ method: 'PUT', body: JSON.stringify({ title: 'New' }) })
      );
      expect(mockFetch).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining('/items/1/empty'),
        expect.objectContaining({ method: 'PUT', body: undefined })
      );
    });

    it('apiClient.patch should handle both FormData and JSON body', async () => {
      // Arrange
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, message: 'Patched' }),
      });
      global.fetch = mockFetch;
      const formData = new FormData();

      // Act
      await apiClient.patch('/items/1', { active: true });
      await apiClient.patch('/items/1/form', formData);

      // Assert
      expect(mockFetch).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining('/items/1'),
        expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ active: true }) })
      );
      expect(mockFetch).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining('/items/1/form'),
        expect.objectContaining({ method: 'PATCH', body: formData })
      );
    });

    it('apiClient.post and patch should support undefined body parameter', async () => {
      // Arrange
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true }),
      });
      global.fetch = mockFetch;

      // Act
      await apiClient.post('/empty-post');
      await apiClient.patch('/empty-patch');

      // Assert
      expect(mockFetch).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining('/empty-post'),
        expect.objectContaining({ method: 'POST', body: undefined })
      );
      expect(mockFetch).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining('/empty-patch'),
        expect.objectContaining({ method: 'PATCH', body: undefined })
      );
    });

    it('apiClient should fallback to message when errors field is empty array', async () => {
      // Arrange
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({
          success: false,
          message: 'Lỗi chung',
          errors: { field: [] },
        }),
      });

      // Act & Assert
      await expect(apiClient.get('/empty-error-field')).rejects.toThrow('Lỗi chung');
    });

    it('apiClient.delete should call request with DELETE method', async () => {
      // Arrange
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, message: 'Deleted' }),
      });
      global.fetch = mockFetch;

      // Act
      await apiClient.delete('/items/1');

      // Assert
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('/items/1'),
        expect.objectContaining({ method: 'DELETE' })
      );
    });
  });
});
