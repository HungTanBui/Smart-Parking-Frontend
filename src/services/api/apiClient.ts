import { DEMO_SHIFT_BYPASS_HEADER, isStaffDemoBypassEnabled } from '@/utils/staffDemoBypass';

const IDENTITY_API_URL = import.meta.env.VITE_IDENTITY_API_URL || 'http://localhost:5001/api/v1';
const VEHICLE_API_URL = import.meta.env.VITE_VEHICLE_API_URL || 'http://localhost:5003/api/v1';
const PARKING_API_URL = import.meta.env.VITE_PARKING_API_URL || 'http://localhost:5002/api/v1';
export const SESSION_API_URL = import.meta.env.VITE_SESSION_API_URL || 'http://localhost:5004/api/v1';
const PAYMENT_API_URL = import.meta.env.VITE_PAYMENT_API_URL || 'http://localhost:5007/api/v1';
const BOOKING_API_URL = import.meta.env.VITE_BOOKING_API_URL || 'http://localhost:5008/api/v1';
/** Workforce service: ca trực, chấm công, khuôn mặt, lương, đơn từ (tách khỏi Parking). */
export const WORKFORCE_API_URL = import.meta.env.VITE_WORKFORCE_API_URL || 'http://localhost:5010/api/v1';

const API_BASE_URL = IDENTITY_API_URL;

export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data?: T;
  errors?: Record<string, string[]>;
  errorDetails?: string[];
  errorCode?: string | null;
}

export class ApiError extends Error {
  errors?: Record<string, string[]>;
  errorDetails?: string[];
  status?: number;
  /** errorCode from the server body, e.g. SESSION_TERMINATED */
  code?: string;
  /** `data` of an error body; set when the server explains the conflict (e.g. the booking in the way). */
  data?: unknown;

  constructor(
    message: string,
    status?: number,
    errors?: Record<string, string[]>,
    code?: string,
    errorDetails?: string[],
    data?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
    this.code = code;
    this.errorDetails = errorDetails;
    this.data = data;
  }
}

export interface RequestOptions extends RequestInit {
  baseUrl?: string;
  /** 'blob' returns the raw body as `data` (protected images), still with the 401 refresh. */
  responseType?: 'blob';
}

export type SessionEndReason = 'expired' | 'elsewhere';

/** Registered by the user store: apiClient must not import it (store → user.service → apiClient would be a cycle). */
export interface AuthHandlers {
  getRefreshToken: () => string | null;
  onRefreshed: (tokens: { accessToken: string; refreshToken: string }) => void;
  onSessionEnded: (reason: SessionEndReason) => void;
}

let authHandlers: AuthHandlers | null = null;

export function configureAuth(handlers: AuthHandlers | null) {
  authHandlers = handlers;
}

const ACCESS_TOKEN_KEY = 'spacein_access_token';
const SESSION_TERMINATED = 'SESSION_TERMINATED';

const storedAccessToken = () => (typeof window !== 'undefined' ? localStorage.getItem(ACCESS_TOKEN_KEY) : null);

// Every request that hits 401 at the same time waits for this one refresh: the refresh token is rotated,
// so a second refresh call with the old one would be refused and log the user out.
let refreshing: Promise<string | null> | null = null;

export function refreshAccessToken(): Promise<string | null> {
  refreshing ??= (async () => {
    const refreshToken = authHandlers?.getRefreshToken();
    if (!refreshToken) return null;
    try {
      const response = await fetch(`${IDENTITY_API_URL.replace(/\/+$/, '')}/auth/refresh-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      const body = await response.json().catch(() => null);
      const tokens = body?.data;
      if (!response.ok || !tokens?.accessToken || !tokens?.refreshToken) return null;
      authHandlers?.onRefreshed({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
      return tokens.accessToken as string;
    } catch {
      return null;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

const inFlightGetRequests = new Map<string, Promise<ApiResponse<any>>>();

function resolveRequestUrl(endpoint: string, targetBaseUrl: string): string {
  if (endpoint.startsWith('http')) return endpoint;
  const baseClean = targetBaseUrl.replace(/\/+$/, '');
  let cleanEndpoint = endpoint;
  if (baseClean.endsWith('/api/v1')) {
    if (cleanEndpoint.startsWith('/api/v1/')) cleanEndpoint = cleanEndpoint.slice(7);
    else if (cleanEndpoint.startsWith('api/v1/')) cleanEndpoint = cleanEndpoint.slice(6);
    else if (cleanEndpoint.startsWith('/api/')) cleanEndpoint = cleanEndpoint.slice(4);
    else if (cleanEndpoint.startsWith('api/')) cleanEndpoint = cleanEndpoint.slice(3);
  } else {
    if (cleanEndpoint.startsWith('/api/')) cleanEndpoint = cleanEndpoint.slice(4);
    else if (cleanEndpoint.startsWith('api/')) cleanEndpoint = cleanEndpoint.slice(3);
  }
  const slashEndpoint = cleanEndpoint.startsWith('/') ? cleanEndpoint : `/${cleanEndpoint}`;
  return `${baseClean}${slashEndpoint}`;
}

export async function request<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<ApiResponse<T>> {
  const token = storedAccessToken();
  const method = (options.method ?? 'GET').toUpperCase();

  if (method === 'GET' && !options.signal) {
    const targetBaseUrl = options.baseUrl || API_BASE_URL;
    const url = resolveRequestUrl(endpoint, targetBaseUrl);
    const dedupKey = `${method}:${url}:${options.responseType ?? 'json'}:${token ?? ''}:${isStaffDemoBypassEnabled() ? 'demo' : ''}`;
    const existing = inFlightGetRequests.get(dedupKey);
    if (existing) {
      return existing as Promise<ApiResponse<T>>;
    }
    const pending = send<T>(endpoint, options, token, false).finally(() => {
      inFlightGetRequests.delete(dedupKey);
    });
    inFlightGetRequests.set(dedupKey, pending);
    return pending;
  }

  return send<T>(endpoint, options, token, false);
}

async function send<T>(
  endpoint: string,
  options: RequestOptions,
  token: string | null,
  isRetry: boolean
): Promise<ApiResponse<T>> {
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(isStaffDemoBypassEnabled() ? { [DEMO_SHIFT_BYPASS_HEADER]: 'true' } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  const targetBaseUrl = options.baseUrl || API_BASE_URL;
  const url = resolveRequestUrl(endpoint, targetBaseUrl);

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (response.ok && options.responseType === 'blob') {
      return { success: true, message: 'OK', data: (await response.blob()) as unknown as T };
    }

    const contentType = typeof response?.headers?.get === 'function' ? (response.headers.get('content-type') || '') : '';
    if (response.ok && (contentType.includes('text/html') || contentType.includes('text/plain'))) {
      const text = await response.text();
      return { success: true, message: 'OK', data: text as unknown as T };
    }

    const data = await response.json().catch(() => null);

    // Signed-in request refused: refresh the token once and resend, or end the session with the reason
    if (response.status === 401 && token && authHandlers && !isRetry && !url.includes('/auth/')) {
      if (data?.errorCode === SESSION_TERMINATED) {
        authHandlers.onSessionEnded('elsewhere');
      } else {
        // Another tab (or a request that finished first) may already hold a newer token: use it before refreshing
        const latest = storedAccessToken();
        const next = latest && latest !== token ? latest : await refreshAccessToken();
        if (next) return send<T>(endpoint, options, next, true);
        authHandlers.onSessionEnded('expired');
      }
    }

    if (!response.ok) {
      let errorMessage = data?.message || `Lỗi máy chủ (${response.status})`;

      // Extract specific validation errors if present
      if (data?.errors) {
        const errorEntries = Object.values(data.errors) as string[][];
        if (errorEntries.length > 0 && errorEntries[0].length > 0) {
          errorMessage = errorEntries[0][0];
        }
      } else if (Array.isArray(data?.errorDetails) && data.errorDetails.length > 0) {
        // Backends send ErrorDetail objects ({ errorMessage, errorCode, errorField }); the top-level message is
        // the user-facing sentence, so detail objects only fill in when it is missing. Strings are older services.
        const first: unknown = data.errorDetails[0];
        const detail = typeof first === 'string' ? first : (first as { errorMessage?: string } | null)?.errorMessage;
        if (detail && (typeof first === 'string' || !data?.message)) {
          errorMessage = detail;
        }
      }

      throw new ApiError(
        errorMessage,
        response.status,
        data?.errors,
        data?.errorCode ?? undefined,
        data?.errorDetails,
        data?.data ?? undefined
      );
    }

    return data as ApiResponse<T>;
  } catch (error: any) {
    if (error instanceof ApiError) {
      throw error;
    }
    // Network or CORS connection error
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      throw new ApiError(
        `Không thể kết nối đến máy chủ Backend (${targetBaseUrl}). Vui lòng kiểm tra dịch vụ Backend đang chạy.`
      );
    }
    throw new ApiError(error.message || 'Đã xảy ra lỗi không xác định.');
  }
}

export function createApiClient(defaultBaseUrl: string) {
  return {
    get: <T>(endpoint: string, options?: RequestOptions) =>
      request<T>(endpoint, { method: 'GET', baseUrl: defaultBaseUrl, ...options }),
    post: <T>(endpoint: string, body?: any, options?: RequestOptions) => {
      const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
      return request<T>(endpoint, {
        method: 'POST',
        body: isFormData ? body : (body !== undefined ? JSON.stringify(body) : undefined),
        baseUrl: defaultBaseUrl,
        ...options,
      });
    },
    put: <T>(endpoint: string, body?: any, options?: RequestOptions) => {
      const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
      return request<T>(endpoint, {
        method: 'PUT',
        body: isFormData ? body : (body !== undefined ? JSON.stringify(body) : undefined),
        baseUrl: defaultBaseUrl,
        ...options,
      });
    },
    patch: <T>(endpoint: string, body?: any, options?: RequestOptions) => {
      const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
      return request<T>(endpoint, {
        method: 'PATCH',
        body: isFormData ? body : (body !== undefined ? JSON.stringify(body) : undefined),
        baseUrl: defaultBaseUrl,
        ...options,
      });
    },
    delete: <T>(endpoint: string, options?: RequestOptions) =>
      request<T>(endpoint, { method: 'DELETE', baseUrl: defaultBaseUrl, ...options }),
  };
}

export const apiClient = createApiClient(IDENTITY_API_URL);
export const vehicleApiClient = createApiClient(VEHICLE_API_URL);
export const parkingApiClient = createApiClient(PARKING_API_URL);
export const sessionApiClient = createApiClient(SESSION_API_URL);
export const paymentApiClient = createApiClient(PAYMENT_API_URL);
export const bookingApiClient = createApiClient(BOOKING_API_URL);
export const workforceApiClient = createApiClient(WORKFORCE_API_URL);
