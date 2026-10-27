import type { LotDashboard } from '@/domain/entities/lot-dashboard.entity';
import { SLOT_TYPE_LABELS, type SlotTypeName } from '@/domain/entities/parking-lot-management.entity';

// Hàm thuần cho trang dashboard chủ bãi: khoảng ngày (giờ VN), định dạng số, xuất CSV.

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Ngày hôm nay theo giờ Việt Nam, dạng 'yyyy-MM-dd'. */
export const todayVn = (now: Date = new Date()): string => new Date(now.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);

/** Cộng / trừ ngày cho chuỗi 'yyyy-MM-dd'. */
export const addDays = (date: string, days: number): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** N ngày gần nhất tính cả hôm nay. */
export const lastDaysRange = (days: number, now: Date = new Date()): { from: string; to: string } => {
  const to = todayVn(now);
  return { from: addDays(to, -(days - 1)), to };
};

const numberFormat = new Intl.NumberFormat('vi-VN');
export const formatNumber = (value: number): string => numberFormat.format(value);
export const formatVnd = (value: number): string => `${numberFormat.format(value)}đ`;
export const formatPercent = (value: number): string => `${Math.round(value)}%`;

/** 95 → "1g 35p"; 40 → "40p"; null → "–". */
export const formatMinutes = (minutes: number | null): string => {
  if (minutes === null || Number.isNaN(minutes)) return '–';
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}p`;
  return m === 0 ? `${h}g` : `${h}g ${m}p`;
};

/** 8 → "08:00–09:00". */
export const formatHourRange = (hour: number | null): string =>
  hour === null ? '–' : `${String(hour).padStart(2, '0')}:00–${String((hour + 1) % 24).padStart(2, '0')}:00`;

/** '2026-10-27' → '27/10'. */
export const formatShortDate = (date: string): string => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

export const slotTypeLabel = (type: string): string => SLOT_TYPE_LABELS[type as SlotTypeName] ?? type;

const csvCell = (value: string | number | null | undefined): string => {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** Dashboard → CSV (nhiều bảng nối nhau, cách 1 dòng trống). Có BOM để Excel đọc đúng tiếng Việt. */
export const dashboardToCsv = (d: LotDashboard): string => {
  const rows: (string | number | null)[][] = [
    ['Bãi', d.lotName],
    ['Từ ngày', d.fromDate],
    ['Đến ngày', d.toDate],
    [],
    ['Chỉ số', 'Giá trị'],
    ['Tổng chỗ', d.occupancy.total],
    ['Trống', d.occupancy.available],
    ['Đang đỗ', d.occupancy.occupied],
    ['Đặt trước', d.occupancy.reserved],
    ['Bảo trì', d.occupancy.maintenance],
    ['Tạm khóa', d.occupancy.unavailable ?? 0],
    ['Lấp đầy (%)', Math.round(d.occupancy.occupancyRate)],
    ['Lượt vào', d.checkIns],
    ['Lượt ra', d.checkOuts],
    ['Giờ cao điểm', formatHourRange(d.peakHour)],
    ['Thời gian đỗ TB (phút)', d.averageParkingMinutes === null ? null : Math.round(d.averageParkingMinutes)],
    ['Doanh thu', d.revenue === null ? 'Chờ module thanh toán' : String(d.revenue)],
    [],
    ['Giờ', 'Lượt vào', 'Lượt ra'],
    ...d.hourly.map((h) => [formatHourRange(h.hour), h.checkIns, h.checkOuts]),
    [],
    ['Ngày', 'Lượt vào', 'Lượt ra'],
    ...d.daily.map((x) => [x.date, x.checkIns, x.checkOuts]),
    [],
    ['Tầng', 'Tổng', 'Trống', 'Đang đỗ', 'Đặt trước', 'Bảo trì', 'Tạm khóa', 'Lấp đầy (%)'],
    ...d.floors.map((f) => [f.name, f.total, f.available, f.occupied, f.reserved, f.maintenance, f.unavailable, Math.round(f.occupancyRate)]),
    [],
    ['Loại ô', 'Tổng', 'Đang dùng'],
    ...d.slotTypes.map((s) => [slotTypeLabel(s.slotType), s.total, s.inUse]),
  ];
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
};

/** Tên file: dashboard-<mã bãi rút gọn>-<từ>-<đến>.csv */
export const dashboardCsvFileName = (d: LotDashboard): string => {
  const slug = d.lotName
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  return `dashboard-${slug || 'bai-do'}-${d.fromDate}-${d.toDate}.csv`;
};
