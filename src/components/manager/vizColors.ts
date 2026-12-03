import { useThemeStore } from '@/stores/useThemeStore';

// Màu biểu đồ đồng bộ 1:1 với hệ thống token trạng thái ô đỗ (`.slot-status-palette` trong index.css).

/** Token màu chuẩn cho 5 trạng thái chỗ đỗ trên toàn hệ thống SPACEIN. */
export const SLOT_STATUS_VIZ_COLORS = {
  available: 'var(--status-avail, #10B981)',
  occupied: 'var(--status-occ, #F43F5E)',
  reserved: 'var(--status-res, #F59E0B)',
  maintenance: 'var(--status-maint, #94A3B8)',
  unavailable: 'var(--status-unavail, #475569)',
} as const;

/** Bảng màu ngữ nghĩa dùng cho biểu đồ lưu lượng, tình trạng ô đỗ, doanh thu và bản đồ nhiệt. */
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
  revenue: string;
  heatScale: readonly [string, string, string, string, string];
}

/** Hook trả về bảng màu biểu đồ thích ứng theo theme Sáng / Tối hiện tại. */
export const useVizColors = (): VizColors => {
  // Đăng ký theme hiện tại để component re-render khi đổi Light / Dark mode.
  const theme = useThemeStore((s) => s.theme);
  const isDark = theme === 'dark';

  return {
    s1: 'var(--primary, #059669)',
    s2: 'var(--status-info, #0284c7)',
    surface: 'var(--bg-surface)',
    primary: 'var(--primary, #059669)',
    occupied: SLOT_STATUS_VIZ_COLORS.occupied,
    reserved: SLOT_STATUS_VIZ_COLORS.reserved,
    available: SLOT_STATUS_VIZ_COLORS.available,
    maintenance: SLOT_STATUS_VIZ_COLORS.maintenance,
    unavailable: SLOT_STATUS_VIZ_COLORS.unavailable,
    revenue: 'var(--status-res, #F59E0B)',
    heatScale: isDark
      ? [
          'var(--bg-surface-2, #1e293b)',
          'rgba(16, 185, 129, 0.28)',
          'rgba(14, 165, 233, 0.45)',
          'rgba(245, 158, 11, 0.68)',
          'rgba(244, 63, 94, 0.88)',
        ]
      : [
          'var(--bg-surface-2, #f1f5f9)',
          'rgba(16, 185, 129, 0.25)',
          'rgba(14, 165, 233, 0.42)',
          'rgba(245, 158, 11, 0.65)',
          'rgba(244, 63, 94, 0.85)',
        ],
  };
};
