export const IDENTITY_API_URL = import.meta.env.VITE_IDENTITY_API_URL || 'http://localhost:5001/api';
export const VEHICLE_API_URL = import.meta.env.VITE_VEHICLE_API_URL || 'http://localhost:5003/api';
export const PARKING_API_URL = import.meta.env.VITE_PARKING_API_URL || 'http://localhost:5002/api/v1';
export const SESSION_API_URL = import.meta.env.VITE_SESSION_API_URL || 'http://localhost:5004/api/v1';

const API_BASE_URL = IDENTITY_API_URL;

export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data?: T;
  errors?: Record<string, string[]>;
  errorCode?: string | null;
}

export class ApiError extends Error {
  errors?: Record<string, string[]>;
  status?: number;

  constructor(message: string, status?: number, errors?: Record<string, string[]>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

export interface RequestOptions extends RequestInit {
  baseUrl?: string;
}

export async function request<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<ApiResponse<T>> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('spacein_access_token') : null;
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  const targetBaseUrl = options.baseUrl || API_BASE_URL;
  let url = endpoint;
  if (!endpoint.startsWith('http')) {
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
    url = `${baseClean}${slashEndpoint}`;
  }

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      let errorMessage = data?.message || `Lỗi máy chủ (${response.status})`;

      // Extract specific validation errors if present
      if (data?.errors) {
        const errorEntries = Object.values(data.errors) as string[][];
        if (errorEntries.length > 0 && errorEntries[0].length > 0) {
          errorMessage = errorEntries[0][0];
        }
      }

      throw new ApiError(errorMessage, response.status, data?.errors);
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
