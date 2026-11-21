import { useThemeStore } from '@/stores/useThemeStore';

// Màu biểu đồ đồng bộ với token trạng thái SPACEIN (light / dark).

/** Đọc giá trị CSS custom property từ `:root`, dùng fallback nếu biến chưa sẵn sàng (SSR/test). */
const readCssVar = (name: string, fallback: string): string => {
  if (typeof window === 'undefined' || !window.getComputedStyle) return fallback;
  const val = window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
};

/** Bảng màu ngữ nghĩa dùng cho biểu đồ lưu lượng, tình trạng ô đỗ và phân bổ phương thức. */
export interface VizColors {
  s1: string;
  s2: string;
  surface: string;
  primary: string;
  occupied: string;
  reserved: string;
  available: string;
  maintenance: string;
  unavailable: string;
}

/** Hook trả về bảng màu biểu đồ thích ứng theo theme Sáng / Tối hiện tại. */
export const useVizColors = (): VizColors => {
  const isDark = useThemeStore((s) => s.theme) === 'dark';

  const primary = readCssVar('--primary', isDark ? '#10b981' : '#059669');
  const occupied = readCssVar('--status-occ', isDark ? '#3b82f6' : '#2563eb');
  const reserved = readCssVar('--status-res-text', isDark ? '#fbbf24' : '#d97706');
  const available = readCssVar('--status-avail-text', isDark ? '#34d399' : '#059669');
  const maintenance = readCssVar('--status-maint', isDark ? '#fb923c' : '#f97316');
  const unavailable = readCssVar('--status-unavail', isDark ? '#94a3b8' : '#64748b');
  const outflow = readCssVar('--status-info', isDark ? '#38bdf8' : '#0284c7');

  return {
    s1: primary,
    s2: outflow,
    surface: 'var(--bg-surface)',
    primary,
    occupied,
    reserved,
    available,
    maintenance,
    unavailable,
  };
};
