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
  // Đăng ký theme hiện tại để component re-render khi đổi Light / Dark mode.
  useThemeStore((s) => s.theme);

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
  };
};
