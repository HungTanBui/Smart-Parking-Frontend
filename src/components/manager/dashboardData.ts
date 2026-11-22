import type { DashboardPaymentItem, LotDashboard } from '@/domain/entities/lot-dashboard.entity';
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

/** Tháng hiện tại theo giờ Việt Nam, dạng 'yyyy-MM'. */
export const currentMonthVn = (now: Date = new Date()): string => todayVn(now).slice(0, 7);

/** Khoảng ngày trọn một tháng dương lịch từ chuỗi 'yyyy-MM' (rơi về tháng hiện tại VN nếu không hợp lệ). */
export const monthRange = (yearMonth: string, now: Date = new Date()): { from: string; to: string } => {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(yearMonth.trim());
  if (!match) {
    return monthRange(currentMonthVn(now), now);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const lastDay = String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, '0');
  return { from: `${match[1]}-${match[2]}-01`, to: `${match[1]}-${match[2]}-${lastDay}` };
};

const numberFormat = new Intl.NumberFormat('vi-VN');
/** Định dạng số nguyên theo chuẩn vi-VN (ví dụ: 1200 -> "1.200"). */
export const formatNumber = (value: number): string => numberFormat.format(value);
/** Định dạng số tiền VND (ví dụ: 20000 -> "20.000đ"). */
export const formatVnd = (value: number): string => `${numberFormat.format(value)}đ`;
/** Định dạng phần trăm làm tròn (ví dụ: 40.6 -> "41%"). */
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

/** Chuyển mã loại ô đỗ (Standard, EV, ...) sang nhãn tiếng Việt. */
export const slotTypeLabel = (type: string): string => SLOT_TYPE_LABELS[type as SlotTypeName] ?? type;

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  Wallet: 'Ví SPACEIN',
  PayOs: 'PayOS',
  Vnpay: 'VNPay',
  Cash: 'Tiền mặt',
};

const PAYMENT_TYPE_LABELS: Record<string, string> = {
  BookingDeposit: 'Đặt chỗ',
  SessionFee: 'Phí gửi xe',
  MonthlySubscription: 'Vé tháng',
  DebtSettlement: 'Thanh toán nợ',
};

const TRANSACTION_TYPE_LABELS: Record<string, string> = {
  HourlyBooking: 'Đặt chỗ theo giờ',
  MonthlyBooking: 'Đặt chỗ tháng',
  MonthlySubscription: 'Vé tháng',
  MonthlyRenewal: 'Gia hạn vé tháng',
  HourlySession: 'Gửi theo giờ',
  ManualHourly: 'Theo giờ (NV nhập)',
  OvernightSession: 'Gửi qua đêm',
  DebtSettlement: 'Thanh toán nợ',
};

const VEHICLE_TYPE_LABELS: Record<string, string> = {
  ev: 'Ô tô · Điện',
  electric: 'Ô tô · Điện',
  hybrid: 'Ô tô · Hybrid',
  'gas/oil': 'Ô tô · Xăng',
  gas: 'Ô tô · Xăng',
  petrol: 'Ô tô · Xăng',
  gasoline: 'Ô tô · Xăng',
  car4: 'Ô tô 4 chỗ',
  car7: 'Ô tô 7 chỗ',
  suv: 'Ô tô SUV',
  sedan: 'Ô tô Sedan',
  hatchback: 'Ô tô Hatchback',
  mpv: 'Ô tô MPV',
  pickup: 'Ô tô bán tải',
  car: 'Ô tô',
  oto: 'Ô tô',
  'ô tô': 'Ô tô',
  motorbike: 'Xe máy',
  motorcycle: 'Xe máy',
  moto: 'Xe máy',
};

const VIETNAMESE_PLATE_REGEX = /\b\d{2}(?:[A-Z]{1,2}-|-[A-Z]{1,2}\d\s)(?:\d{3}\.\d{2}|\d{4,5})\b/i;

/** Nhãn tiếng Việt thân thiện cho phương thức thanh toán. */
export const paymentMethodLabel = (method: string): string => PAYMENT_METHOD_LABELS[method] ?? method;

/** Nhãn tiếng Việt thân thiện cho loại thanh toán. */
export const paymentTypeLabel = (type: string): string => PAYMENT_TYPE_LABELS[type] ?? type;

/** Nhãn phân loại giao dịch chi tiết (đặt chỗ theo giờ/tháng, vé tháng, gửi theo giờ/qua đêm, nhân viên nhập tay). */
export const transactionTypeLabel = (transactionType?: string | null, paymentType?: string | null): string => {
  const normalizedTx = transactionType?.trim();
  if (normalizedTx) {
    return TRANSACTION_TYPE_LABELS[normalizedTx] ?? PAYMENT_TYPE_LABELS[normalizedTx] ?? normalizedTx;
  }
  const normalizedPay = paymentType?.trim();
  if (normalizedPay) {
    return PAYMENT_TYPE_LABELS[normalizedPay] ?? normalizedPay;
  }
  return '–';
};

/** Nhãn tiếng Việt thân thiện cho loại phương tiện / động cơ từ Booking hoặc Session. */
export const vehicleTypeLabel = (vehicleType?: string | null): string => {
  const normalized = vehicleType?.trim().toLowerCase();
  if (!normalized) return '';
  return VEHICLE_TYPE_LABELS[normalized] ?? vehicleType!.trim();
};

/** Lấy biển số hiển thị cho dòng giao dịch (ưu tiên trường riêng, fallback trích từ orderInfo). */
export const resolvePaymentPlate = (payment: Pick<DashboardPaymentItem, 'vehiclePlate' | 'orderInfo'>): string => {
  const direct = payment.vehiclePlate?.trim();
  if (direct) return direct;

  if (payment.orderInfo) {
    const matched = VIETNAMESE_PLATE_REGEX.exec(payment.orderInfo);
    if (matched) return matched[0].toUpperCase();
  }

  return '–';
};

/** Chuyển chuỗi ISO UTC sang giờ Việt Nam (UTC+7) ngắn gọn: '20/11 14:30'. */
export const formatVnDateTimeShort = (isoUtc: string): string => {
  const parsed = new Date(isoUtc);
  if (Number.isNaN(parsed.getTime())) return '–';
  const vn = new Date(parsed.getTime() + VN_OFFSET_MS);
  const dd = String(vn.getUTCDate()).padStart(2, '0');
  const mm = String(vn.getUTCMonth() + 1).padStart(2, '0');
  const hh = String(vn.getUTCHours()).padStart(2, '0');
  const min = String(vn.getUTCMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${min}`;
};

/** Escape một ô CSV theo RFC 4180 (bọc ngoặc kép nếu chứa dấu phẩy, xuống dòng hoặc ngoặc kép). */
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
    ...(d.revenue === null
      ? [['Doanh thu', 'Chờ module thanh toán']]
      : [
          ['Tổng doanh thu (VND)', d.revenue.totalRevenue],
          ['Doanh thu tháng (VND)', d.revenue.monthlyRevenue],
          ['Doanh thu hôm nay (VND)', d.revenue.dailyRevenue],
          ['Doanh thu theo kỳ (VND)', d.revenue.rangeRevenue],
        ]),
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
    ...(d.revenue
      ? [
          [],
          ['Phương thức', 'Doanh thu (VND)', 'Số giao dịch'],
          ...d.revenue.byMethod.map((m) => [paymentMethodLabel(m.method), m.amount, m.count]),
          [],
          ['Mã giao dịch', 'Phương thức', 'Loại', 'Số tiền (VND)', 'Hoàn tiền (VND)', 'Thời gian (VN)'],
          ...d.revenue.recentPayments.map((p) => [
            p.transactionReference,
            paymentMethodLabel(p.paymentMethod),
            paymentTypeLabel(p.paymentType),
            p.amount,
            p.refundedAmount,
            formatVnDateTimeShort(p.paidAtUtc),
          ]),
        ]
      : []),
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
