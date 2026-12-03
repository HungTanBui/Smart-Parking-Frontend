import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { request, configureAuth, ApiError, type AuthHandlers } from '../apiClient';

const json = (status: number, body: unknown) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const ok = (data: unknown = { id: 1 }) => json(200, { success: true, message: 'OK', data });
const unauthorized = (errorCode: string | null = null) => json(401, { success: false, message: 'Unauthorized', errorCode });
const refreshed = (accessToken = 'new-access', refreshToken = 'new-refresh') =>
  json(200, { success: true, message: 'Token refreshed successfully.', data: { accessToken, refreshToken } });

const isRefreshCall = (url: string) => url.endsWith('/auth/refresh-token');
const authHeader = (init: RequestInit | undefined) => (init?.headers as Record<string, string>)?.Authorization;

describe('apiClient session refresh', () => {
  const handlers = {
    getRefreshToken: () => localStorage.getItem('spacein_refresh_token'),
    // Like the user store: the new pair lands in localStorage right away
    onRefreshed: vi.fn<AuthHandlers['onRefreshed']>(({ accessToken, refreshToken }) => {
      localStorage.setItem('spacein_access_token', accessToken);
      localStorage.setItem('spacein_refresh_token', refreshToken);
    }),
    onSessionEnded: vi.fn<AuthHandlers['onSessionEnded']>(),
  };

  beforeEach(() => {
    localStorage.clear();
    handlers.onRefreshed.mockClear();
    handlers.onSessionEnded.mockClear();
    localStorage.setItem('spacein_access_token', 'old-access');
    localStorage.setItem('spacein_refresh_token', 'old-refresh');
    configureAuth(handlers);
  });

  afterEach(() => configureAuth(null));

  it('refreshes an expired access token and resends the request with the new one', async () => {
    // Arrange
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (isRefreshCall(url)) return refreshed();
      return authHeader(init) === 'Bearer new-access' ? ok({ name: 'Khôi' }) : unauthorized();
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    // Act
    const result = await request('/user/profile');

    // Assert
    expect(result.data).toEqual({ name: 'Khôi' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const refreshBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(refreshBody).toEqual({ refreshToken: 'old-refresh' });
    expect(handlers.onRefreshed).toHaveBeenCalledWith({ accessToken: 'new-access', refreshToken: 'new-refresh' });
    expect(handlers.onSessionEnded).not.toHaveBeenCalled();
  });

  it('returns a blob for responseType blob, refreshing an expired token first', async () => {
    // Arrange: protected session image, first try with the expired token
    const image = new Blob(['img']);
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (isRefreshCall(url)) return refreshed();
      return authHeader(init) === 'Bearer new-access'
        ? { ok: true, status: 200, blob: async () => image, json: async (): Promise<unknown> => null }
        : unauthorized();
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    // Act
    const result = await request<Blob>('http://h/api/v1/sessions/s1/images/entry-full', { responseType: 'blob' });

    // Assert
    expect(result.data).toBe(image);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('refreshes only once when several requests fail together', async () => {
    // Arrange: the first refresh rotates the refresh token, a second one would be refused
    let refreshCalls = 0;
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (isRefreshCall(url)) {
        refreshCalls++;
        await new Promise((resolve) => setTimeout(resolve, 10));
        return refreshCalls === 1 ? refreshed() : unauthorized();
      }
      return authHeader(init) === 'Bearer new-access' ? ok() : unauthorized();
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    // Act
    const results = await Promise.all([request('/a'), request('/b'), request('/c')]);

    // Assert
    expect(results.every((r) => r.success)).toBe(true);
    expect(refreshCalls).toBe(1);
    expect(handlers.onSessionEnded).not.toHaveBeenCalled();
  });

  it('uses a newer token another tab already stored instead of refreshing again', async () => {
    // Arrange: the request went out with old-access; meanwhile another tab refreshed
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (isRefreshCall(url)) throw new Error('must not refresh');
      if (authHeader(init) === 'Bearer old-access') {
        localStorage.setItem('spacein_access_token', 'tab-access');
        return unauthorized();
      }
      return authHeader(init) === 'Bearer tab-access' ? ok() : unauthorized();
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    // Act
    const result = await request('/vehicles');

    // Assert
    expect(result.success).toBe(true);
    expect(fetchMock.mock.calls.some(([url]) => isRefreshCall(url))).toBe(false);
  });

  it('ends the session as expired when the refresh is refused', async () => {
    // Arrange
    const fetchMock = vi.fn(async (url: string) => (isRefreshCall(url) ? json(400, { success: false }) : unauthorized()));
    global.fetch = fetchMock as unknown as typeof fetch;

    // Act
    const call = request('/user/profile');

    // Assert
    await expect(call).rejects.toMatchObject({ status: 401 });
    expect(handlers.onSessionEnded).toHaveBeenCalledWith('expired');
    expect(handlers.onRefreshed).not.toHaveBeenCalled();
  });

  it('ends the session as expired when the refresh call itself fails', async () => {
    // Arrange: network error on the refresh call
    const fetchMock = vi.fn(async (url: string) => {
      if (isRefreshCall(url)) throw new TypeError('Failed to fetch');
      return unauthorized();
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    // Act & Assert
    await expect(request('/user/profile')).rejects.toBeInstanceOf(ApiError);
    expect(handlers.onSessionEnded).toHaveBeenCalledWith('expired');
  });

  it('ends the session as expired when there is no refresh token', async () => {
    // Arrange
    localStorage.removeItem('spacein_refresh_token');
    const fetchMock = vi.fn(async () => unauthorized());
    global.fetch = fetchMock as unknown as typeof fetch;

    // Act & Assert
    await expect(request('/user/profile')).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(handlers.onSessionEnded).toHaveBeenCalledWith('expired');
  });

  it('ends the session as "elsewhere" without refreshing when the account logged in on another device', async () => {
    // Arrange
    const fetchMock = vi.fn(async () => unauthorized('SESSION_TERMINATED'));
    global.fetch = fetchMock as unknown as typeof fetch;

    // Act
    const call = request('/vehicles');

    // Assert
    await expect(call).rejects.toMatchObject({ status: 401, code: 'SESSION_TERMINATED' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(handlers.onSessionEnded).toHaveBeenCalledWith('elsewhere');
  });

  it('does not refresh for auth endpoints such as a wrong password at login', async () => {
    // Arrange
    const fetchMock = vi.fn(async () => unauthorized());
    global.fetch = fetchMock as unknown as typeof fetch;

    // Act & Assert
    await expect(request('/auth/login', { method: 'POST', body: '{}' })).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(handlers.onSessionEnded).not.toHaveBeenCalled();
  });

  it('does not refresh a guest request (no access token)', async () => {
    // Arrange
    localStorage.removeItem('spacein_access_token');
    const fetchMock = vi.fn(async () => unauthorized());
    global.fetch = fetchMock as unknown as typeof fetch;

    // Act & Assert
    await expect(request('/user/profile')).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(handlers.onSessionEnded).not.toHaveBeenCalled();
  });

  it('retries only once: a second 401 after the refresh is returned, not looped', async () => {
    // Arrange: the refresh works but the server still refuses the new token
    const fetchMock = vi.fn(async (url: string) => (isRefreshCall(url) ? refreshed() : unauthorized()));
    global.fetch = fetchMock as unknown as typeof fetch;

    // Act & Assert
    await expect(request('/user/profile')).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('keeps the server errorCode on ApiError', async () => {
    // Arrange
    configureAuth(null);
    global.fetch = vi.fn(async () => json(400, { success: false, message: 'Bad', errorCode: 'EMPTY_MESSAGE' })) as unknown as typeof fetch;

    // Act & Assert
    await expect(request('/assistant/chat')).rejects.toMatchObject({ status: 400, code: 'EMPTY_MESSAGE' });
  });
});

describe('apiClient URL building for an /api/v1 base (Parking service)', () => {
  beforeEach(() => {
    configureAuth(null);
    global.fetch = vi.fn(async () => ok()) as unknown as typeof fetch;
  });

  it.each([
    ['/api/v1/slots', 'http://parking.test/api/v1/slots'],
    ['api/v1/slots', 'http://parking.test/api/v1/slots'],
    ['/api/slots', 'http://parking.test/api/v1/slots'],
    ['api/slots', 'http://parking.test/api/v1/slots'],
    ['slots', 'http://parking.test/api/v1/slots'],
  ])('does not repeat the base path: %s', async (endpoint, expected) => {
    // Act
    await request(endpoint, { baseUrl: 'http://parking.test/api/v1/' });

    // Assert
    expect((global.fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe(expected);
  });
});
