import type {
  DailyRevenuePoint,
  DailyTraffic,
  DashboardPaymentItem,
  LotDashboard,
  RevenueByMethod,
  RevenueByTypeItem,
  WeekdayHeatmapRow,
} from '@/domain/entities/lot-dashboard.entity';
import { SLOT_TYPE_LABELS, type SlotTypeName } from '@/domain/entities/parking-lot-management.entity';

// Hàm thuần cho trang dashboard chủ bãi: khoảng ngày (giờ VN), định dạng số, tính chỉ số công suất/heatmap, tên tệp xuất Excel.

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Nhãn viết tắt và đầy đủ cho 7 ngày trong tuần (0 = Thứ 2 .. 6 = Chủ nhật). */
export const WEEKDAY_SHORT_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;
export const WEEKDAY_FULL_LABELS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'] as const;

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

/** Quý hiện tại theo giờ Việt Nam, dạng 'yyyy-Q1'..'yyyy-Q4'. */
export const currentQuarterVn = (now: Date = new Date()): string => {
  const ym = currentMonthVn(now);
  const year = ym.slice(0, 4);
  const month = Number(ym.slice(5, 7));
  const quarter = Math.floor((month - 1) / 3) + 1;
  return `${year}-Q${quarter}`;
};

/** Khoảng ngày trọn một quý dương lịch từ chuỗi 'yyyy-Qn' (rơi về quý hiện tại VN nếu không hợp lệ). */
export const quarterRange = (yearQuarter: string, now: Date = new Date()): { from: string; to: string } => {
  const match = /^(\d{4})-Q([1-4])$/.exec(yearQuarter.trim());
  if (!match) {
    return quarterRange(currentQuarterVn(now), now);
  }
  const year = Number(match[1]);
  const quarter = Number(match[2]);
  const startMonth = (quarter - 1) * 3 + 1;
  const endMonth = quarter * 3;
  const lastDay = String(new Date(Date.UTC(year, endMonth, 0)).getUTCDate()).padStart(2, '0');
  return {
    from: `${year}-${String(startMonth).padStart(2, '0')}-01`,
    to: `${year}-${String(endMonth).padStart(2, '0')}-${lastDay}`,
  };
};

/** Năm hiện tại theo giờ Việt Nam. */
export const currentYearVn = (now: Date = new Date()): number => Number(todayVn(now).slice(0, 4));

/** Khoảng ngày trọn một năm dương lịch ('yyyy-01-01' đến 'yyyy-12-31'). */
export const yearRange = (year: number, now: Date = new Date()): { from: string; to: string } => {
  const safeYear = Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : currentYearVn(now);
  return { from: `${safeYear}-01-01`, to: `${safeYear}-12-31` };
};

const numberFormat = new Intl.NumberFormat('vi-VN');
/** Định dạng số nguyên theo chuẩn vi-VN (ví dụ: 1200 -> "1.200"). */
export const formatNumber = (value: number): string => numberFormat.format(value);
/** Định dạng số tiền VND (ví dụ: 20000 -> "20.000đ"). */
export const formatVnd = (value: number): string => `${numberFormat.format(value)}đ`;
/** Định dạng tiền VND rút gọn cho trục biểu đồ (ví dụ: 1500000 -> "1,5tr", 250000 -> "250k"). */
export const formatVndCompact = (value: number): string => {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}tỷ`;
  }
  if (abs >= 1_000_000) {
    return `${(value / 1_000_000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}tr`;
  }
  if (abs >= 1_000) {
    return `${Math.round(value / 1_000).toLocaleString('vi-VN')}k`;
  }
  return `${Math.round(value)}đ`;
};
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

/** '2026-10-27' → '27/10/2026'. */
export const formatFullDate = (date: string): string => date.split('-').reverse().join('/');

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

/** Lấy chuỗi doanh thu theo ngày (ưu tiên dữ liệu tổng hợp từ BE, fallback từ recentPayments theo ngày trong kỳ). */
export const resolveDailyRevenue = (d: LotDashboard): DailyRevenuePoint[] => {
  if (!d.revenue) return [];
  if (d.revenue.dailyBreakdown && d.revenue.dailyBreakdown.length > 0) {
    return d.revenue.dailyBreakdown;
  }

  const byDate = new Map<string, DailyRevenuePoint>();
  for (const day of d.daily) {
    byDate.set(day.date, { date: day.date, netRevenue: 0, refundedAmount: 0, transactionCount: 0 });
  }

  for (const p of d.revenue.recentPayments) {
    const parsed = new Date(p.paidAtUtc);
    if (Number.isNaN(parsed.getTime())) continue;
    const vnDate = new Date(parsed.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
    if (vnDate < d.fromDate || vnDate > d.toDate) continue;
    const prev = byDate.get(vnDate) ?? { date: vnDate, netRevenue: 0, refundedAmount: 0, transactionCount: 0 };
    const net = Math.max(0, p.amount - Math.max(0, p.refundedAmount));
    byDate.set(vnDate, {
      date: vnDate,
      netRevenue: prev.netRevenue + net,
      refundedAmount: prev.refundedAmount + Math.max(0, p.refundedAmount),
      transactionCount: prev.transactionCount + 1,
    });
  }

  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
};

/** Lấy phân bổ doanh thu theo loại dịch vụ (ưu tiên dữ liệu BE, fallback từ recentPayments). */
export const resolveRevenueByType = (d: LotDashboard): RevenueByTypeItem[] => {
  if (!d.revenue) return [];
  if (d.revenue.byPaymentType && d.revenue.byPaymentType.length > 0) {
    return d.revenue.byPaymentType;
  }

  const byType = new Map<string, RevenueByTypeItem>();
  for (const p of d.revenue.recentPayments) {
    const key = p.transactionType?.trim() || p.paymentType;
    if (!key) continue;
    const prev = byType.get(key) ?? { paymentType: key, amount: 0, count: 0 };
    const net = Math.max(0, p.amount - Math.max(0, p.refundedAmount));
    byType.set(key, {
      paymentType: key,
      amount: prev.amount + net,
      count: prev.count + 1,
    });
  }

  return Array.from(byType.values()).sort((a, b) => b.amount - a.amount || b.count - a.count);
};

const CANONICAL_PAYMENT_METHODS = ['Wallet', 'PayOs', 'Vnpay', 'Cash'] as const;

/** Lọc danh sách giao dịch nằm trong khoảng ngày [fromDate, toDate] theo giờ Việt Nam (UTC+7). */
export const filterPaymentsInRange = (
  payments: DashboardPaymentItem[],
  fromDate: string,
  toDate: string
): DashboardPaymentItem[] =>
  payments.filter((p) => {
    const parsed = new Date(p.paidAtUtc);
    if (Number.isNaN(parsed.getTime())) return false;
    const vnDate = new Date(parsed.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
    return vnDate >= fromDate && vnDate <= toDate;
  });

/** Tổng hợp doanh thu theo phương thức thanh toán trong kỳ đang chọn (fallback sang dữ liệu tổng từ BE nếu danh sách GD rỗng). */
export const resolveRevenueByMethodInRange = (
  payments: DashboardPaymentItem[],
  fromDate: string,
  toDate: string,
  fallbackByMethod: RevenueByMethod[],
  rangeRevenue?: number
): RevenueByMethod[] => {
  if (payments.length === 0 && (rangeRevenue ?? 0) > 0) {
    return fallbackByMethod;
  }

  const scoped = filterPaymentsInRange(payments, fromDate, toDate);
  const stats = new Map<string, { amount: number; count: number }>();
  for (const method of CANONICAL_PAYMENT_METHODS) {
    stats.set(method, { amount: 0, count: 0 });
  }

  for (const p of scoped) {
    const method = p.paymentMethod?.trim();
    if (!method) continue;
    const net = Math.max(0, p.amount - Math.max(0, p.refundedAmount));
    const prev = stats.get(method) ?? { amount: 0, count: 0 };
    stats.set(method, { amount: prev.amount + net, count: prev.count + 1 });
  }

  const canonicalSet = new Set<string>(CANONICAL_PAYMENT_METHODS);
  const canonicalRows = CANONICAL_PAYMENT_METHODS.map((method) => {
    const entry = stats.get(method) ?? { amount: 0, count: 0 };
    return { method, amount: entry.amount, count: entry.count };
  });
  const extraRows = Array.from(stats.entries())
    .filter(([method, entry]) => !canonicalSet.has(method) && entry.count > 0)
    .map(([method, entry]) => ({ method, amount: entry.amount, count: entry.count }));

  return [...canonicalRows, ...extraRows];
};

/** Gom lưu lượng vào / ra theo 12 tháng của năm đã chọn cho biểu đồ chế độ Theo năm. */
export const aggregateTrafficByMonth = (
  daily: DailyTraffic[],
  year: number
): Array<{ label: string; title: string; a: number; b: number }> => {
  const yearPrefix = `${year}-`;
  const byMonth = Array.from({ length: 12 }, (_, idx) => ({
    label: `Thg ${idx + 1}`,
    title: `Tháng ${String(idx + 1).padStart(2, '0')}/${year}`,
    a: 0,
    b: 0,
  }));

  for (const item of daily) {
    if (!item.date.startsWith(yearPrefix)) continue;
    const monthIdx = Number(item.date.slice(5, 7)) - 1;
    if (monthIdx < 0 || monthIdx > 11) continue;
    byMonth[monthIdx].a += item.checkIns;
    byMonth[monthIdx].b += item.checkOuts;
  }

  return byMonth;
};

/** Gom doanh thu thuần theo 12 tháng của năm đã chọn cho biểu đồ chế độ Theo năm. */
export const aggregateRevenueByMonth = (
  dailyBreakdown: DailyRevenuePoint[],
  year: number
): Array<{ label: string; title: string; netRevenue: number; refundedAmount: number; transactionCount: number }> => {
  const yearPrefix = `${year}-`;
  const byMonth = Array.from({ length: 12 }, (_, idx) => ({
    label: `Thg ${idx + 1}`,
    title: `Tháng ${String(idx + 1).padStart(2, '0')}/${year}`,
    netRevenue: 0,
    refundedAmount: 0,
    transactionCount: 0,
  }));

  for (const pt of dailyBreakdown) {
    if (!pt.date.startsWith(yearPrefix)) continue;
    const monthIdx = Number(pt.date.slice(5, 7)) - 1;
    if (monthIdx < 0 || monthIdx > 11) continue;
    byMonth[monthIdx].netRevenue += pt.netRevenue;
    byMonth[monthIdx].refundedAmount += pt.refundedAmount;
    byMonth[monthIdx].transactionCount += pt.transactionCount;
  }

  return byMonth;
};

/** Chỉ số hiệu suất công suất vận hành (số ô khả dụng thực, % khả dụng, vòng quay ô/ngày, TB doanh thu/giao dịch). */
export const computeCapacityMetrics = (d: LotDashboard) => {
  const usableSlots = Math.max(0, d.occupancy.total - d.occupancy.maintenance - (d.occupancy.unavailable ?? 0));
  const availabilityRate = d.occupancy.total > 0 ? Math.round((usableSlots / d.occupancy.total) * 1000) / 10 : 0;
  const daysCount = Math.max(1, d.daily.length);
  const averageDailyCheckIns = Math.round((d.checkIns / daysCount) * 10) / 10;
  const turnoverRate = usableSlots > 0 ? Math.round((d.checkIns / usableSlots / daysCount) * 100) / 100 : 0;
  const avgRevenuePerTx =
    d.revenue && d.revenue.totalTransactions > 0 ? Math.round(d.revenue.totalRevenue / d.revenue.totalTransactions) : 0;
  const peakDay = d.daily.reduce<DailyTraffic | null>((best, cur) => (!best || cur.checkIns > best.checkIns ? cur : best), null);

  return {
    usableSlots,
    availabilityRate,
    averageDailyCheckIns,
    turnoverRate,
    avgRevenuePerTx,
    peakDay,
  };
};

/** Nội suy giá trị thành 5 bậc thang nhiệt (0 = trống, 1..4 = tăng dần theo ngưỡng tối đa). */
export const heatLevel = (value: number, max: number): 0 | 1 | 2 | 3 | 4 => {
  if (value <= 0 || max <= 0) return 0;
  const ratio = value / max;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
};

/** Trả về danh sách top N khung giờ nóng nhất trong ma trận Thứ × Giờ. */
export const topHeatmapPeaks = (rows: WeekdayHeatmapRow[], limit = 3) => {
  const entries: { dayOfWeek: number; dayLabel: string; hour: number; checkIns: number }[] = [];
  for (const row of rows) {
    const dayLabel = WEEKDAY_FULL_LABELS[row.dayOfWeek] ?? `Thứ ${row.dayOfWeek + 2}`;
    for (let h = 0; h < row.hourlyCheckIns.length; h++) {
      const checkIns = row.hourlyCheckIns[h] ?? 0;
      if (checkIns > 0) {
        entries.push({ dayOfWeek: row.dayOfWeek, dayLabel, hour: h, checkIns });
      }
    }
  }
  return entries.sort((a, b) => b.checkIns - a.checkIns || a.dayOfWeek - b.dayOfWeek || a.hour - b.hour).slice(0, limit);
};

/** Chuẩn hóa tên bãi thành slug ASCII an toàn cho tên tệp tải xuống. */
const slugifyLotName = (lotName: string): string => {
  const slug = lotName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  return slug || 'bai-do';
};

/** Tạo tên tệp Excel theo phạm vi xuất: toàn thời gian, theo năm hoặc theo tháng. */
export const dashboardExcelFileName = (
  d: Pick<LotDashboard, 'lotName'>,
  scope: 'all' | 'year' | 'month',
  year?: number,
  month?: number
): string => {
  const slug = slugifyLotName(d.lotName);
  if (scope === 'year' && year) {
    return `bao-cao-${slug}-${year}.xlsx`;
  }
  if (scope === 'month' && year && month) {
    return `bao-cao-${slug}-${year}-${String(month).padStart(2, '0')}.xlsx`;
  }
  return `bao-cao-${slug}-toan-thoi-gian.xlsx`;
};
