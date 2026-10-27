import { useThemeStore } from '@/stores/useThemeStore';

// Màu biểu đồ: thứ tự cố định của bảng màu phân loại, mỗi chế độ sáng / tối một bộ (không tự đảo màu).

const LIGHT = { s1: '#2a78d6', s2: '#eb6834', s3: '#1baf7a', s4: '#eda100', neutral: '#b5b3ab', surface: 'var(--bg-surface)' };
const DARK = { s1: '#3987e5', s2: '#d95926', s3: '#199e70', s4: '#c98500', neutral: '#5c5b57', surface: 'var(--bg-surface)' };

export type VizColors = typeof LIGHT;

export const useVizColors = (): VizColors => (useThemeStore((s) => s.theme) === 'dark' ? DARK : LIGHT);
