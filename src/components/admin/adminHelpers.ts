import { useEffect, useState } from 'react';
import { useUserStore } from '@/stores/useUserStore';
import { ApiError } from '@/services/api/apiClient';

/** Chỉ chủ bãi (Manager) được sửa bãi của mình; vai trò khác chỉ xem. */
export const useCanManageLots = (): boolean => useUserStore((s) => s.role === 'manager');

export interface ApiErrorInfo {
  message: string;
  fieldErrors: Record<string, string>;
}

/** ApiError → thông báo chung + lỗi theo từng trường (khóa camelCase như backend trả). */
export const toApiErrorInfo = (error: unknown, fallback = 'Đã xảy ra lỗi. Vui lòng thử lại.'): ApiErrorInfo => {
  if (error instanceof ApiError) {
    const fieldErrors: Record<string, string> = {};
    Object.entries(error.errors ?? {}).forEach(([key, messages]) => {
      if (messages?.length) fieldErrors[key.charAt(0).toLowerCase() + key.slice(1)] = messages[0];
    });
    return { message: error.message || fallback, fieldErrors };
  }
  return { message: error instanceof Error && error.message ? error.message : fallback, fieldErrors: {} };
};

/** "12,5" / "12.5" → 12.5; rỗng → null; không hợp lệ → NaN. */
export const parseNumberInput = (value: string): number | null => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  return Number(trimmed.replace(',', '.'));
};

export interface ApiData<T> {
  data: T | undefined;
  error: string | undefined;
  /** Đang tải lần đầu hoặc đang tải lại (dữ liệu cũ vẫn giữ để hiển thị). */
  loading: boolean;
}

/**
 * Gọi `fetcher(...args)` mỗi khi `args` hoặc `version` đổi (tăng version = tải lại).
 * `fetcher` phải là hàm cố định (khai báo ngoài component); args = null → không tải.
 * Dữ liệu của lần tải trước được giữ trong lúc tải lại.
 */
export function useApiQuery<A extends (string | number | boolean | null)[], T>(
  args: A | null,
  fetcher: (...args: A) => Promise<T>,
  version = 0,
  fallbackError = 'Không tải được dữ liệu.'
): ApiData<T> {
  const key = args === null ? null : `${JSON.stringify(args)}#${version}`;
  const [state, setState] = useState<{ key: string | null; data?: T; error?: string }>({ key: null });

  useEffect(() => {
    if (key === null) return;
    const parsedArgs = JSON.parse(key.slice(0, key.lastIndexOf('#'))) as A;
    let cancelled = false;
    fetcher(...parsedArgs)
      .then((data) => {
        if (!cancelled) setState({ key, data });
      })
      .catch((error) => {
        if (!cancelled) setState((prev) => ({ key, data: prev.data, error: toApiErrorInfo(error, fallbackError).message }));
      });
    return () => {
      cancelled = true;
    };
  }, [key, fetcher, fallbackError]);

  return { data: state.data, error: state.error, loading: key !== null && state.key !== key };
}
