import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

interface FitOptions {
  /** Phần tử một dòng bên trong khung, dùng để đo chiều cao dòng. */
  rowSelector?: string;
  /** Chiều cao dòng khi chưa có dòng nào để đo (px). */
  fallbackRow?: number;
  /** Chừa phía dưới khung cho thanh phân trang, chú thích, lề trang (px). */
  reserve?: number;
  /** Số dòng tối thiểu mỗi trang. */
  min?: number;
  /** Số mục trên một hàng (lưới thẻ nhiều cột). */
  perRow?: number;
}

/**
 * Số dòng vừa khít phần còn lại của màn hình, để trang không phải cuộn dọc.
 * Gắn `ref` vào khung chứa bảng (có thead/tbody); tính lại khi đổi kích thước cửa sổ.
 */
export function useFitRows<T extends HTMLElement = HTMLDivElement>({
  rowSelector = 'tbody tr',
  fallbackRow = 56,
  reserve = 96,
  min = 3,
  perRow = 1,
}: FitOptions = {}) {
  const ref = useRef<T>(null);
  const [count, setCount] = useState(10 * perRow);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const head = el.querySelector<HTMLElement>('thead')?.offsetHeight ?? 0;
    const row = el.querySelector<HTMLElement>(rowSelector)?.offsetHeight || fallbackRow;
    const rows = Math.max(min, Math.floor((window.innerHeight - top - head - reserve) / row));
    const next = rows * perRow;
    setCount((current) => (current === next ? current : next));
  }, [rowSelector, fallbackRow, reserve, min, perRow]);

  // Đo lại sau mỗi lần vẽ (dữ liệu mới, dòng cao hơn…); chỉ cập nhật khi số dòng đổi.
  useLayoutEffect(() => {
    measure();
  });

  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  return { ref, count };
}

/** Chiều cao còn lại từ đầu khung tới đáy màn hình, trừ `reserve` (tối thiểu `min`). */
export function useAvailableHeight<T extends HTMLElement = HTMLDivElement>(reserve = 96, min = 240) {
  const ref = useRef<T>(null);
  const [height, setHeight] = useState<number | undefined>(undefined);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const next = Math.max(min, Math.floor(window.innerHeight - top - reserve));
    setHeight((current) => (current === next ? current : next));
  }, [reserve, min]);

  useLayoutEffect(() => {
    measure();
  });

  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  return { ref, height };
}

/** Cắt danh sách theo trang (trang từ 1); trang vượt quá thì lấy trang cuối. */
export const pageOf = <T,>(items: T[], page: number, size: number) => {
  const totalPages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), totalPages);
  return {
    items: items.slice((current - 1) * size, current * size),
    page: current,
    totalPages,
    totalCount: items.length,
  };
};
