import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  CalendarRange,
  Clock,
  CreditCard,
  FileSpreadsheet,
  LayoutDashboard,
  Tag,
  Timer,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import { Card, Notice, Pagination, SecondaryButton, Spinner } from '@/components/admin/AdminUi';
import { ManagerEmptyLotState, ManagerLotBadge, ManagerPageHeader } from '@/components/manager/ManagerPageHeader';
import { toApiErrorInfo, useApiQuery } from '@/components/admin/adminHelpers';
import {
  DonutChart,
  HorizontalBarChart,
  Legend,
  Meter,
  PairedBarChart,
  PairedLineChart,
  PieChart,
  RevenueTrendChart,
  StackedBar,
  type Segment,
} from '@/components/manager/DashboardCharts';
import DashboardExportDialog, { type DashboardExportSelection } from '@/components/manager/DashboardExportDialog';
import DashboardTransactionTable from '@/components/manager/DashboardTransactionTable';
import DatePickerButton from '@/components/manager/DatePickerButton';
import MonthPickerButton from '@/components/manager/MonthPickerButton';
import QuarterPickerButton from '@/components/manager/QuarterPickerButton';
import YearPickerButton from '@/components/manager/YearPickerButton';
import OperationalHeatmap from '@/components/manager/OperationalHeatmap';
import { useVizColors, type VizColors } from '@/components/manager/vizColors';
import {
  aggregateRevenueByMonth,
  aggregateTrafficByMonth,
  computeCapacityMetrics,
  currentMonthVn,
  currentQuarterVn,
  currentYearVn,
  dashboardExcelFileName,
  filterPaymentsInRange,
  formatFullDate,
  formatHourRange,
  formatMinutes,
  formatNumber,
  formatPercent,
  formatShortDate,
  formatVnd,
  lastDaysRange,
  monthRange,
  paymentMethodLabel,
  quarterRange,
  resolveDailyRevenue,
  resolveRevenueByMethodInRange,
  resolveRevenueByType,
  slotTypeLabel,
  todayVn,
  transactionTypeLabel,
  yearRange,
} from '@/components/manager/dashboardData';
import type { LotDashboard } from '@/domain/entities/lot-dashboard.entity';
import type { LotSlotCounts } from '@/domain/entities/parking-lot.entity';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { useUserStore, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';

const fetchMyLots = () => ParkingLotService.getMyLots();
const fetchDashboard = (lotId: string, from: string, to: string) => ParkingLotService.getDashboard(lotId, from, to);

type DashboardFilterMode = 'day' | '7d' | '30d' | 'month' | 'quarter' | 'year';

interface PeriodFilterProps {
  filterMode: DashboardFilterMode;
  selectedDate: string;
  selectedMonth: string;
  selectedQuarter: string;
  selectedYear: number;
  selectableYears: number[];
  loading: boolean;
  error?: string;
  onSelectMode: (mode: DashboardFilterMode) => void;
  onChangeDate: (date: string) => void;
  onChangeMonth: (month: string) => void;
  onChangeQuarter: (quarter: string) => void;
  onChangeYear: (year: number) => void;
}

/** Cập nhật toàn bộ số liệu theo kỳ (Lưu lượng, Doanh thu theo kỳ, Phương thức, Giao dịch, Bản đồ nhiệt) mà không ghi đè KPI tổng/bảng giá. */
const mergePeriodSnapshot = (prev: LotDashboard, next: LotDashboard): LotDashboard => ({
  ...prev,
  fromDate: next.fromDate,
  toDate: next.toDate,
  checkIns: next.checkIns,
  checkOuts: next.checkOuts,
  peakHour: next.peakHour,
  peakHourCheckIns: next.peakHourCheckIns,
  averageParkingMinutes: next.averageParkingMinutes,
  hourly: next.hourly,
  daily: next.daily,
  heatmap: next.heatmap ?? prev.heatmap,
  revenue:
    prev.revenue && next.revenue
      ? {
          ...prev.revenue,
          rangeRevenue: next.revenue.rangeRevenue,
          dailyBreakdown: next.revenue.dailyBreakdown,
          byPaymentType: next.revenue.byPaymentType,
          byMethod: next.revenue.byMethod,
          recentPayments: next.revenue.recentPayments,
        }
      : prev.revenue,
});

/** Hợp nhất dữ liệu realtime từ SignalR cho toàn bộ dashboard, trừ bảng giá hiện tại (`pricing`). */
const mergeRealtimeSnapshot = (prev: LotDashboard, next: LotDashboard, includePeriod: boolean): LotDashboard => {
  const mergedHeatmap =
    next.heatmap != null
      ? includePeriod || !prev.heatmap
        ? next.heatmap
        : {
            ...next.heatmap,
            weekdayHourly: prev.heatmap.weekdayHourly,
          }
      : prev.heatmap;

  const updated: LotDashboard = {
    ...prev,
    lotName: next.lotName,
    lotStatus: next.lotStatus,
    occupancy: next.occupancy,
    floors: next.floors,
    slotTypes: next.slotTypes,
    revenue: next.revenue,
    revenueNote: next.revenueNote,
    heatmap: mergedHeatmap,
    pricing: prev.pricing,
  };
  return includePeriod ? mergePeriodSnapshot(updated, next) : updated;
};

/** Tạo danh sách phân đoạn màu trạng thái chỗ đỗ cho DonutChart và StackedBar. */
const occupancySegments = (
  o: Pick<LotSlotCounts, 'occupied' | 'reserved' | 'available' | 'maintenance' | 'unavailable'>,
  c: VizColors
): Segment[] => [
    { key: 'occupied', label: 'Đang đỗ', value: o.occupied, color: c.occupied },
    { key: 'reserved', label: 'Đặt trước', value: o.reserved, color: c.reserved },
    { key: 'available', label: 'Trống', value: o.available, color: c.available },
    { key: 'maintenance', label: 'Bảo trì', value: o.maintenance, color: c.maintenance },
    { key: 'unavailable', label: 'Tạm khóa', value: o.unavailable ?? 0, color: c.unavailable },
  ];

/** Khung Card chuẩn có tiêu đề và vùng thao tác góc phải cho từng khối trên dashboard. */
const Panel: React.FC<{ title: string; right?: React.ReactNode; className?: string; children: React.ReactNode }> = ({
  title,
  right,
  className = '',
  children,
}) => (
  <Card className={`p-4 sm:p-5 ${className}`}>
    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
      <h2 className="text-sm font-bold">{title}</h2>
      {right}
    </div>
    {children}
  </Card>
);

/** Thẻ chỉ số thu gọn (Giờ cao điểm / Đỗ trung bình) đặt inline trong header khối Lưu lượng vào / ra. */
const InlineStatBox: React.FC<{ icon: React.ReactNode; label: string; value: string; sub?: string }> = ({
  icon,
  label,
  value,
  sub,
}) => (
  <div className="px-3.5 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] flex items-center gap-2.5 min-w-[165px]">
    <span
      className="w-8 h-8 rounded-lg bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center shrink-0"
      aria-hidden="true"
    >
      {icon}
    </span>
    <div className="min-w-0">
      <div className="text-[11px] font-medium text-[var(--text-muted)]">{label}</div>
      <div className="text-base sm:text-lg font-bold leading-tight tabular-nums">{value}</div>
      {sub && <div className="text-[11px] text-[var(--text-muted)] truncate">{sub}</div>}
    </div>
  </div>
);

const TRANSACTIONS_PAGE_SIZE = 7;

/** Trả về màu thanh tiến độ tương ứng từng phương thức thanh toán. */
const methodBarColor = (method: string, c: VizColors): string => {
  switch (method) {
    case 'Wallet':
      return c.primary;
    case 'PayOs':
      return c.s2;
    case 'Vnpay':
      return 'var(--tertiary, var(--status-info))';
    case 'Cash':
      return c.reserved;
    default:
      return c.primary;
  }
};

/** Trạng thái và callback điều khiển phân trang Lịch sử giao dịch ngay trong card. */
interface TransactionHistoryControlsProps {
  /** Trang hiện tại của bảng giao dịch (bắt đầu từ 1). */
  page: number;
  /** Chuyển sang số trang mới trong bảng phân trang. */
  onChangePage: (page: number) => void;
}

/** Tạo danh sách nhãn mô tả ngắn cho kỳ thống kê đang chọn. */
const resolvePeriodLabel = (filter: PeriodFilterProps): string => {
  switch (filter.filterMode) {
    case 'day':
      return `Ngày ${formatFullDate(filter.selectedDate)}`;
    case '7d':
      return '7 ngày qua';
    case '30d':
      return '30 ngày qua';
    case 'month':
      return `Tháng ${filter.selectedMonth.slice(5, 7)}/${filter.selectedMonth.slice(0, 4)}`;
    case 'quarter':
      return `Quý ${filter.selectedQuarter.slice(6)}/${filter.selectedQuarter.slice(0, 4)}`;
    case 'year':
      return `Năm ${filter.selectedYear}`;
  }
};

/** Tiêu đề động cho thẻ Doanh thu theo kỳ trên dải KPI đầu trang. */
const resolvePeriodRevenueTitle = (filter: PeriodFilterProps, todayStr: string): string => {
  switch (filter.filterMode) {
    case 'day':
      return filter.selectedDate === todayStr ? 'Doanh thu hôm nay' : 'Doanh thu theo ngày';
    case '7d':
      return 'Doanh thu 7 ngày';
    case '30d':
      return 'Doanh thu 30 ngày';
    case 'month':
      return 'Doanh thu theo tháng';
    case 'quarter':
      return 'Doanh thu theo quý';
    case 'year':
      return 'Doanh thu theo năm';
  }
};

/** Nội dung chính của Manager Dashboard: thanh lọc toàn trang (ngày / 7 ngày / 30 ngày / tháng / quý / năm) + KPI + biểu đồ & giao dịch đồng bộ theo kỳ. */
const DashboardBody: React.FC<{
  d: LotDashboard;
  periodFilter: PeriodFilterProps;
  txControls: TransactionHistoryControlsProps;
}> = ({ d, periodFilter, txControls }) => {
  const c = useVizColors();
  const o = d.occupancy;
  const inOut: [string, string] = [c.s1, c.s2];
  const names: [string, string] = ['Vào', 'Ra'];
  const isYearMode = periodFilter.filterMode === 'year';

  const hourly = useMemo(
    () =>
      d.hourly.map((h) => ({
        label: String(h.hour).padStart(2, '0'),
        title: formatHourRange(h.hour),
        a: h.checkIns,
        b: h.checkOuts,
      })),
    [d.hourly]
  );
  const daily = useMemo(
    () =>
      d.daily.map((x) => ({
        label: formatShortDate(x.date),
        title: formatFullDate(x.date),
        a: x.checkIns,
        b: x.checkOuts,
      })),
    [d.daily]
  );
  const monthlyTraffic = useMemo(
    () => (isYearMode ? aggregateTrafficByMonth(d.daily, periodFilter.selectedYear) : []),
    [d.daily, isYearMode, periodFilter.selectedYear]
  );

  const slotTypes = d.slotTypes.filter((s) => s.total > 0);
  const hasUnavailable = d.floors.some((f) => f.unavailable > 0);
  const rev = d.revenue;
  const periodPayments = useMemo(
    () => (rev ? filterPaymentsInRange(rev.recentPayments, d.fromDate, d.toDate) : []),
    [rev, d.fromDate, d.toDate]
  );
  const periodByMethod = useMemo(
    () =>
      rev
        ? resolveRevenueByMethodInRange(rev.recentPayments, d.fromDate, d.toDate, rev.byMethod, rev.rangeRevenue)
        : [],
    [rev, d.fromDate, d.toDate]
  );
  const totalMethodAmount = periodByMethod.reduce((sum, m) => sum + Math.max(0, m.amount), 0);
  const capacity = computeCapacityMetrics(d);
  const dailyRevenueRaw = useMemo(() => resolveDailyRevenue(d), [d]);
  const dailyRevenuePoints = useMemo(
    () =>
      dailyRevenueRaw.map((pt) => ({
        label: formatShortDate(pt.date),
        title: formatFullDate(pt.date),
        netRevenue: pt.netRevenue,
        refundedAmount: pt.refundedAmount,
        transactionCount: pt.transactionCount,
      })),
    [dailyRevenueRaw]
  );
  const monthlyRevenuePoints = useMemo(
    () => (isYearMode ? aggregateRevenueByMonth(dailyRevenueRaw, periodFilter.selectedYear) : []),
    [dailyRevenueRaw, isYearMode, periodFilter.selectedYear]
  );
  const periodTxCount = useMemo(() => {
    if (!rev) return 0;
    if (rev.dailyBreakdown && rev.dailyBreakdown.length > 0) {
      return rev.dailyBreakdown.reduce((sum, pt) => sum + pt.transactionCount, 0);
    }
    return periodPayments.length;
  }, [rev, periodPayments]);
  const periodAvgRevenuePerTx = rev && periodTxCount > 0 ? Math.round(rev.rangeRevenue / periodTxCount) : 0;

  const revenueByTypeItems = useMemo(
    () =>
      resolveRevenueByType(d).map((item, idx) => ({
        key: item.paymentType,
        label: transactionTypeLabel(item.paymentType, item.paymentType),
        value: item.amount,
        subLabel: `(${formatNumber(item.count)} GD)`,
        color: idx === 0 ? c.primary : idx === 1 ? c.s2 : idx === 2 ? c.revenue : c.reserved,
      })),
    [d, c.primary, c.s2, c.revenue, c.reserved]
  );
  const floorCapacityItems = useMemo(
    () =>
      d.floors.map((f) => ({
        key: f.floorId,
        label: `${f.name} · ${formatNumber(f.total)} ô`,
        value: f.occupied + f.reserved,
        maxValue: Math.max(f.total, 1),
        subLabel: `(${formatPercent(f.occupancyRate)})`,
        color: f.occupancyRate >= 85 ? c.occupied : f.occupancyRate >= 60 ? c.reserved : c.primary,
        badge: f.occupancyRate >= 85 ? 'Cao tải' : undefined,
      })),
    [d.floors, c.occupied, c.reserved, c.primary]
  );

  const todayStr = todayVn();
  const currentMonthBounds = monthRange(currentMonthVn());
  const monthStartDisplay = formatFullDate(currentMonthBounds.from);
  const monthEndDisplay = formatFullDate(currentMonthBounds.to);
  const periodLabel = resolvePeriodLabel(periodFilter);
  const periodRevenueTitle = resolvePeriodRevenueTitle(periodFilter, todayStr);
  const rangeDisplayText =
    d.fromDate === d.toDate
      ? `Ngày ${formatFullDate(d.fromDate)}`
      : `${formatFullDate(d.fromDate)} – ${formatFullDate(d.toDate)}`;

  const expandedTotalCount = periodPayments.length;
  const expandedTotalPages = Math.max(1, Math.ceil(expandedTotalCount / TRANSACTIONS_PAGE_SIZE));
  const safeTxPage = Math.min(Math.max(1, txControls.page), expandedTotalPages);
  const pagedPayments = periodPayments.slice(
    (safeTxPage - 1) * TRANSACTIONS_PAGE_SIZE,
    safeTxPage * TRANSACTIONS_PAGE_SIZE
  );

  return (
    <>
      {/* Thanh lọc thời gian dùng chung cho toàn bộ dashboard */}
      <section
        aria-label="Bộ lọc thời gian toàn dashboard"
        className="flex flex-col gap-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] px-4 py-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-main)] mr-0.5">
              <CalendarRange size={15} className="text-[var(--primary)] shrink-0" aria-hidden="true" />
              <span>Kỳ thống kê</span>
            </span>

            <div
              className="flex flex-wrap p-0.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]"
              role="group"
              aria-label="Khoảng thời gian"
            >
              {(
                [
                  { mode: 'day', label: 'Chọn ngày' },
                  { mode: '7d', label: '7 ngày' },
                  { mode: '30d', label: '30 ngày' },
                  { mode: 'month', label: 'Theo tháng' },
                  { mode: 'quarter', label: 'Theo quý' },
                  { mode: 'year', label: 'Theo năm' },
                ] as const
              ).map((item) => (
                <button
                  key={item.mode}
                  type="button"
                  aria-pressed={periodFilter.filterMode === item.mode}
                  onClick={() => periodFilter.onSelectMode(item.mode)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    periodFilter.filterMode === item.mode
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-2xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {periodFilter.filterMode === 'day' && (
              <DatePickerButton
                variant="toolbar"
                align="left"
                value={periodFilter.selectedDate}
                maxDate={todayStr}
                label="Ngày thống kê"
                dialogAriaLabel="Lịch chọn ngày thống kê"
                buttonText={`Ngày ${formatFullDate(periodFilter.selectedDate)}`}
                onChange={periodFilter.onChangeDate}
              />
            )}

            {periodFilter.filterMode === 'month' && (
              <MonthPickerButton
                value={periodFilter.selectedMonth}
                maxMonth={currentMonthVn()}
                onChange={periodFilter.onChangeMonth}
              />
            )}

            {periodFilter.filterMode === 'quarter' && (
              <QuarterPickerButton
                value={periodFilter.selectedQuarter}
                maxQuarter={currentQuarterVn()}
                onChange={periodFilter.onChangeQuarter}
              />
            )}

            {periodFilter.filterMode === 'year' && (
              <YearPickerButton
                value={periodFilter.selectedYear}
                availableYears={periodFilter.selectableYears}
                label="Năm thống kê"
                dialogTitle="Chọn năm thống kê"
                dialogAriaLabel="Danh sách năm thống kê"
                onChange={periodFilter.onChangeYear}
              />
            )}
          </div>

          <div className="flex items-center gap-2">
            {periodFilter.loading && (
              <span className="text-xs font-medium text-[var(--text-muted)] animate-pulse">Đang cập nhật...</span>
            )}
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-muted)] tabular-nums">
              {rangeDisplayText}
            </span>
          </div>
        </div>

        {periodFilter.error && <Notice type="error" text={periodFilter.error} />}
      </section>

      {/* Dải chỉ số vận hành & doanh thu theo kỳ */}
      <section aria-label="Tổng quan vận hành hôm nay" className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="p-3.5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
          <div className="text-xs text-[var(--text-muted)] font-medium">Lấp đầy hiện tại</div>
          <div className="text-lg sm:text-xl font-bold text-[var(--text-main)] mt-1 tabular-nums">
            {formatPercent(o.occupancyRate)}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
            {formatNumber(o.occupied)} đỗ · {formatNumber(o.reserved)} đặt trước
          </div>
        </div>
        <div className="p-3.5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
          <div className="text-xs text-[var(--text-muted)] font-medium">Chỗ trống khả dụng</div>
          <div className="text-lg sm:text-xl font-bold text-[var(--primary)] mt-1 tabular-nums">
            {formatNumber(o.available)}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
            Trên tổng {formatNumber(o.total)} ô đỗ
          </div>
        </div>
        <div className="p-3.5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
          <div className="text-xs text-[var(--text-muted)] font-medium">Lưu lượng trong kỳ</div>
          <div className="text-lg sm:text-xl font-bold text-[var(--text-main)] mt-1 tabular-nums">
            {formatNumber(d.checkIns)} / {formatNumber(d.checkOuts)}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate tabular-nums">
            Lượt vào / ra · {periodLabel}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
          <div className="text-xs text-[var(--text-muted)] font-medium truncate">{periodRevenueTitle}</div>
          <div
            className={`text-lg sm:text-xl font-bold text-[var(--text-main)] mt-1 tabular-nums ${
              periodFilter.loading ? 'opacity-60' : ''
            }`}
          >
            {!rev ? '–' : formatVnd(rev.rangeRevenue)}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate tabular-nums">
            {rev ? `${periodLabel} · ${formatNumber(periodTxCount)} GD` : 'Chờ dữ liệu'}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
          <div className="text-xs text-[var(--text-muted)] font-medium">Doanh thu tháng này</div>
          <div className="text-lg sm:text-xl font-bold text-[var(--status-info)] mt-1 tabular-nums">
            {rev ? formatVnd(rev.monthlyRevenue) : '–'}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
            Từ {monthStartDisplay} đến {monthEndDisplay}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
          <div className="text-xs text-[var(--text-muted)] font-medium">Tổng doanh thu</div>
          <div className="text-lg sm:text-xl font-bold text-[var(--status-res-text)] mt-1 tabular-nums">
            {rev ? formatVnd(rev.totalRevenue) : '–'}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
            {rev
              ? rev.totalRefunded > 0
                ? `Đã hoàn ${formatVnd(rev.totalRefunded)}`
                : `${formatNumber(rev.totalTransactions)} giao dịch hoàn tất`
              : 'Chờ dữ liệu'}
          </div>
        </div>
      </section>

      {/* Hàng 1: Lưu lượng vào / ra theo kỳ đã chọn */}
      <Card className="p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3.5 pb-4 border-b border-[var(--border-main)]">
          <div className="flex items-start sm:items-center gap-3">
            <span
              className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <Activity size={17} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold">Lưu lượng vào / ra</h2>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-muted)] tabular-nums">
                  {rangeDisplayText}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                {formatNumber(d.checkIns)} lượt vào · {formatNumber(d.checkOuts)} lượt ra trong kỳ thống kê
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-stretch gap-2.5">
            <InlineStatBox
              icon={<Clock size={15} />}
              label="Giờ cao điểm"
              value={d.peakHour === null ? '–' : `${String(d.peakHour).padStart(2, '0')}h`}
              sub={d.peakHour === null ? 'Chưa có lượt vào' : `${formatNumber(d.peakHourCheckIns)} lượt vào`}
            />
            <InlineStatBox
              icon={<Timer size={15} />}
              label="Đỗ trung bình"
              value={formatMinutes(d.averageParkingMinutes)}
              sub={d.averageParkingMinutes === null ? 'Chưa đủ dữ liệu' : 'Thời gian mỗi lượt'}
            />
          </div>
        </div>

        <div className={`${periodFilter.loading ? 'opacity-65' : 'opacity-100'} transition-opacity grid grid-cols-1 lg:grid-cols-2 gap-4`}>
          <div className="rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/35 p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-xs sm:text-sm font-bold">Lượt vào / ra theo giờ</h3>
              <Legend items={[{ label: 'Vào', color: c.s1 }, { label: 'Ra', color: c.s2 }]} />
            </div>
            <PairedBarChart data={hourly} colors={inOut} names={names} ariaLabel="Lượt vào và ra theo giờ trong ngày" />
          </div>

          <div className="rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/35 p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-xs sm:text-sm font-bold">
                {isYearMode ? 'Lượt vào / ra theo tháng' : 'Lượt vào / ra theo ngày'}
              </h3>
              <Legend line items={[{ label: 'Vào', color: c.s1 }, { label: 'Ra', color: c.s2 }]} />
            </div>
            <PairedLineChart
              data={isYearMode ? monthlyTraffic : daily}
              colors={inOut}
              names={names}
              ariaLabel={isYearMode ? 'Lượt vào và ra theo tháng' : 'Lượt vào và ra theo ngày'}
              surface={c.surface}
            />
          </div>
        </div>
      </Card>

      {/* Hàng 2: Tình trạng chỗ đỗ + Theo tầng + Theo loại ô đồng bộ bảng màu .slot-status-palette */}
      <div className="slot-status-palette grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Panel title="Tình trạng chỗ đỗ" className="xl:col-span-3">
          <DonutChart
            compact
            segments={occupancySegments(o, c)}
            centerValue={formatPercent(o.occupancyRate)}
            centerLabel="lấp đầy"
            surface={c.surface}
          />
          <div className="mt-4 pt-3 border-t border-[var(--border-main)] grid grid-cols-2 gap-2 text-xs">
            <div className="p-2 rounded-lg bg-[var(--bg-surface-2)]">
              <div className="text-[11px] text-[var(--text-muted)]">Khả dụng thực</div>
              <div className="font-bold tabular-nums mt-0.5">
                {formatPercent(capacity.availabilityRate)}{' '}
                <span className="font-normal text-[var(--text-muted)]">({formatNumber(capacity.usableSlots)})</span>
              </div>
            </div>
            <div className="p-2 rounded-lg bg-[var(--bg-surface-2)]">
              <div className="text-[11px] text-[var(--text-muted)]">Vòng quay / ngày</div>
              <div className="font-bold tabular-nums mt-0.5">{capacity.turnoverRate.toLocaleString('vi-VN')} lượt/ô</div>
            </div>
          </div>
        </Panel>

        <Panel
          title="Theo tầng"
          className="xl:col-span-6"
          right={<Legend items={occupancySegments(o, c).map((s) => ({ label: s.label, color: s.color }))} />}
        >
          {d.floors.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">Chưa có tầng.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[var(--text-muted)] border-b border-[var(--border-main)]">
                    <th className="py-2 pr-3 font-semibold">Tầng</th>
                    <th className="py-2 pr-3 font-semibold min-w-[130px]">Phân bổ</th>
                    <th className="py-2 px-2 font-semibold text-right">Tổng</th>
                    <th className="py-2 px-2 font-semibold text-right">Đỗ</th>
                    <th className="py-2 px-2 font-semibold text-right">Đặt</th>
                    <th className="py-2 px-2 font-semibold text-right">Trống</th>
                    <th className="py-2 px-2 font-semibold text-right">Bảo trì</th>
                    {hasUnavailable && <th className="py-2 px-2 font-semibold text-right">Khóa</th>}
                    <th className="py-2 pl-2 font-semibold text-right">Lấp đầy</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {d.floors.map((f) => (
                    <tr key={f.floorId} className="border-b border-[var(--border-main)] last:border-0">
                      <td className="py-2.5 pr-3 font-semibold whitespace-nowrap">
                        {f.name}
                        {f.status === 'Maintenance' && (
                          <span className="ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded-full border border-[var(--border-main)] text-[var(--text-muted)]">
                            Bảo trì
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <StackedBar segments={occupancySegments(f, c)} label={`Phân bổ chỗ ${f.name}`} />
                      </td>
                      <td className="py-2.5 px-2 text-right">{formatNumber(f.total)}</td>
                      <td className="py-2.5 px-2 text-right">{formatNumber(f.occupied)}</td>
                      <td className="py-2.5 px-2 text-right">{formatNumber(f.reserved)}</td>
                      <td className="py-2.5 px-2 text-right">{formatNumber(f.available)}</td>
                      <td className="py-2.5 px-2 text-right">{formatNumber(f.maintenance)}</td>
                      {hasUnavailable && <td className="py-2.5 px-2 text-right">{formatNumber(f.unavailable)}</td>}
                      <td className="py-2.5 pl-2 text-right font-semibold">{formatPercent(f.occupancyRate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Theo loại ô (đang dùng / tổng)" className="xl:col-span-3">
          {slotTypes.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">Chưa có ô đỗ.</p>
          ) : (
            <ul className="space-y-4">
              {slotTypes.map((s) => (
                <li key={s.slotType}>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <span className="text-[var(--text-muted)]">{slotTypeLabel(s.slotType)}</span>
                    <span className="font-semibold tabular-nums">
                      {formatNumber(s.inUse)} / {formatNumber(s.total)}
                    </span>
                  </div>
                  <Meter
                    value={s.inUse}
                    total={s.total}
                    color={s.slotType === 'EV' ? c.s2 : c.primary}
                    label={`${slotTypeLabel(s.slotType)}: ${s.inUse} / ${s.total} đang dùng`}
                  />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Hàng 2.5: Biểu đồ doanh thu theo ngày/tháng, cơ cấu dịch vụ & so sánh công suất */}
      <div className={`${periodFilter.loading ? 'opacity-65' : 'opacity-100'} transition-opacity grid grid-cols-1 xl:grid-cols-12 gap-4`}>
        <Panel
          title={isYearMode ? 'Biểu đồ doanh thu theo tháng' : 'Biểu đồ doanh thu theo ngày'}
          className="xl:col-span-8"
          right={
            rev && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] text-[var(--status-res-text)] tabular-nums">
                  <TrendingUp size={13} aria-hidden="true" />
                  Trong kỳ: {formatVnd(rev.rangeRevenue)}
                </span>
                {periodAvgRevenuePerTx > 0 && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full font-medium bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-muted)] tabular-nums">
                    TB/GD: {formatVnd(periodAvgRevenuePerTx)}
                  </span>
                )}
              </div>
            )
          }
        >
          {rev ? (
            <div className="flex flex-col gap-3">
              <div className="rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/35 p-3 sm:p-4">
                <RevenueTrendChart
                  data={isYearMode ? monthlyRevenuePoints : dailyRevenuePoints}
                  color={c.revenue}
                  surface={c.surface}
                  ariaLabel={isYearMode ? 'Biểu đồ doanh thu thuần theo tháng' : 'Biểu đồ doanh thu thuần theo ngày'}
                />
              </div>
              {(!rev.dailyBreakdown || rev.dailyBreakdown.length === 0) && rev.totalTransactions > rev.recentPayments.length && (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Đang tổng hợp tạm từ {formatNumber(rev.recentPayments.length)} giao dịch gần nhất trong tổng {formatNumber(rev.totalTransactions)} giao dịch.
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">{d.revenueNote}</p>
          )}
        </Panel>

        <div className="xl:col-span-4 flex flex-col gap-4">
          <Panel title="Doanh thu theo loại dịch vụ">
            {rev ? (
              <HorizontalBarChart
                items={revenueByTypeItems}
                valueFormatter={formatVnd}
                ariaLabel="Cơ cấu doanh thu theo loại dịch vụ"
                emptyText="Chưa phát sinh doanh thu trong kỳ."
              />
            ) : (
              <p className="text-xs text-[var(--text-muted)]">{d.revenueNote}</p>
            )}
          </Panel>

          <Panel title="Công suất sử dụng theo tầng">
            <HorizontalBarChart
              items={floorCapacityItems}
              valueFormatter={(v) => `${formatNumber(v)} ô`}
              ariaLabel="So sánh công suất sử dụng theo tầng"
              emptyText="Chưa có dữ liệu tầng."
            />
          </Panel>
        </div>
      </div>

      {/* Hàng 2.8: Bản đồ nhiệt vận hành (Thời gian 7x24 & Không gian Khu/Ô) */}
      <OperationalHeatmap dashboard={d} colors={c} loading={periodFilter.loading} />

      {/* Hàng 3: Phương thức thanh toán + Bảng giá hiện tại cân đối 2 cột */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Panel
          title="Phương thức thanh toán"
          className={`xl:col-span-7 ${periodFilter.loading ? 'opacity-65' : 'opacity-100'} transition-opacity`}
          right={<CreditCard size={15} className="text-[var(--text-muted)]" aria-hidden="true" />}
        >
          {rev ? (
            <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] items-center gap-5">
              <PieChart
                ariaLabel={`Phương thức thanh toán tổng thu ${formatVnd(totalMethodAmount)}`}
                segments={periodByMethod.map((m) => ({
                  key: m.method,
                  label: paymentMethodLabel(m.method),
                  value: Math.max(0, m.amount),
                  color: methodBarColor(m.method, c),
                }))}
                valueFormatter={formatVnd}
                surface={c.surface}
              />
              <ul className="space-y-3">
                {periodByMethod.map((m) => {
                  const pct = totalMethodAmount > 0 ? Math.round((Math.max(0, m.amount) / totalMethodAmount) * 100) : 0;
                  const barColor = methodBarColor(m.method, c);
                  return (
                    <li key={m.method}>
                      <div className="flex items-center justify-between gap-2 text-xs mb-1">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-main)]">
                          <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: barColor }} aria-hidden="true" />
                          <span>{paymentMethodLabel(m.method)}</span>
                          <span className="text-[11px] font-normal text-[var(--text-muted)] tabular-nums">
                            ({formatNumber(m.count)} GD · {pct}%)
                          </span>
                        </span>
                        <span className="font-bold tabular-nums">{formatVnd(m.amount)}</span>
                      </div>
                      <Meter
                        value={Math.max(0, m.amount)}
                        total={totalMethodAmount}
                        color={barColor}
                        label={`${paymentMethodLabel(m.method)}: ${formatVnd(m.amount)}`}
                      />
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">{d.revenueNote}</p>
          )}
        </Panel>

        <Panel
          title="Bảng giá hiện tại"
          className="xl:col-span-5"
          right={
            d.pricing ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)]">
                <Tag size={11} aria-hidden="true" />
                v{d.pricing.version}
              </span>
            ) : undefined
          }
        >
          {d.pricing ? (
            <div className="flex flex-col justify-between gap-3">
              <dl className="divide-y divide-[var(--border-main)] text-xs sm:text-sm">
                <div className="py-2 flex items-center justify-between gap-3">
                  <dt className="text-[var(--text-muted)]">{d.pricing.firstBlockMinutes} phút đầu</dt>
                  <dd className="font-bold tabular-nums">{formatVnd(d.pricing.firstBlockPrice)}</dd>
                </div>
                <div className="py-2 flex items-center justify-between gap-3">
                  <dt className="text-[var(--text-muted)]">Mỗi giờ tiếp</dt>
                  <dd className="font-bold tabular-nums">{formatVnd(d.pricing.hourlyPrice)}</dd>
                </div>
                <div className="py-2 flex items-center justify-between gap-3">
                  <dt className="text-[var(--text-muted)]">Qua đêm</dt>
                  <dd className="font-bold tabular-nums">{formatVnd(d.pricing.overnightFee)}</dd>
                </div>
                <div className="py-2 flex items-center justify-between gap-3">
                  <dt className="text-[var(--text-muted)]">Vé tháng</dt>
                  <dd className="font-bold tabular-nums">{formatVnd(d.pricing.monthlyFee)}</dd>
                </div>
              </dl>
              <div className="text-xs pt-1">
                <Link
                  to={`/manager/pricing?lotId=${d.lotId}`}
                  className="text-[var(--primary)] hover:underline underline-offset-2 font-semibold"
                >
                  Xem / sửa bảng giá →
                </Link>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">Bãi chưa thiết lập bảng giá.</p>
          )}
        </Panel>
      </div>

      {/* Hàng 4: Lịch sử giao dịch toàn chiều rộng, lọc theo kỳ đã chọn */}
      <Panel
        title="Lịch sử giao dịch"
        className={`${periodFilter.loading ? 'opacity-65' : 'opacity-100'} transition-opacity`}
        right={
          rev && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] tabular-nums">
              {formatNumber(periodPayments.length)} giao dịch
            </span>
          )
        }
      >
        {rev ? (
          pagedPayments.length === 0 ? (
            <div className="p-8 rounded-xl border border-dashed border-[var(--border-main)] text-center text-xs text-[var(--text-muted)]">
              Chưa có giao dịch thanh toán nào trong kỳ đã chọn.
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--border-main)] overflow-hidden">
              <DashboardTransactionTable payments={pagedPayments} variant="expanded" embedded />
              <Pagination
                page={safeTxPage}
                totalPages={expandedTotalPages}
                totalCount={expandedTotalCount}
                pageSize={TRANSACTIONS_PAGE_SIZE}
                unitLabel="giao dịch"
                onChange={txControls.onChangePage}
              />
            </div>
          )
        ) : (
          <div className="flex flex-col items-center justify-center text-center gap-2.5 py-8">
            <span
              className="w-12 h-12 rounded-2xl bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center"
              aria-hidden="true"
            >
              <Wallet size={24} />
            </span>
            <div className="text-base font-bold text-[var(--text-main)]">Chờ dữ liệu thanh toán</div>
            <p className="text-xs text-[var(--text-muted)] max-w-[300px]">{d.revenueNote}</p>
          </div>
        )}
      </Panel>
    </>
  );
};

/** Dashboard của chủ bãi (Manager): chọn bãi, bộ lọc kỳ toàn trang (ngày / 7 ngày / 30 ngày / tháng / quý / năm), cập nhật realtime SignalR (trừ bảng giá). */
export const ManagerDashboardPage: React.FC = () => {
  const { isLoggedIn, role: storeRole, accessToken } = useUserStore();
  const effectiveRole = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : storeRole;
  const isUnauthorizedLoggedIn = isLoggedIn && effectiveRole !== 'manager';

  const [searchParams] = useSearchParams();
  const lotsQuery = useApiQuery(isUnauthorizedLoggedIn ? null : [], fetchMyLots, 0, 'Không tải được danh sách bãi.');
  const lots = useMemo(() => lotsQuery.data?.items ?? [], [lotsQuery.data]);

  const lotParam = searchParams.get('lotId');
  const activeLot = lots.find((l) => l.id === lotParam) ?? lots[0] ?? null;
  const lotId = activeLot?.id ?? null;

  const [filterMode, setFilterMode] = useState<DashboardFilterMode>('7d');
  const [selectedDate, setSelectedDate] = useState(() => todayVn());
  const [selectedMonth, setSelectedMonth] = useState(() => currentMonthVn());
  const [selectedQuarter, setSelectedQuarter] = useState(() => currentQuarterVn());
  const [selectedYear, setSelectedYear] = useState(() => currentYearVn());
  const [range, setRange] = useState(() => lastDaysRange(7));
  const [txPage, setTxPage] = useState(1);

  const [dashboard, setDashboard] = useState<LotDashboard | null>(null);
  const [fullLoading, setFullLoading] = useState(false);
  const [periodLoading, setPeriodLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | undefined>();
  const [periodError, setPeriodError] = useState<string | undefined>();
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | undefined>();
  const [exportOptions, setExportOptions] = useState<{
    lotId: string;
    availableYears: number[];
    availableMonths: string[];
  } | null>(null);
  const [exportOptionsLoading, setExportOptionsLoading] = useState(false);

  const rangeRef = useRef(range);
  const lotIdRef = useRef(lotId);
  const floorIdsRef = useRef<Set<string>>(new Set());
  const lastCommittedRef = useRef<{ lotId: string; from: string; to: string } | null>(null);
  const realtimeTimerRef = useRef<number | undefined>(undefined);
  const rangeCacheRef = useRef(new Map<string, LotDashboard>());

  const clearLotCaches = useCallback((targetLotId: string) => {
    const prefix = `${targetLotId}:`;
    for (const key of Array.from(rangeCacheRef.current.keys())) {
      if (key.startsWith(prefix)) rangeCacheRef.current.delete(key);
    }
  }, []);

  useEffect(() => {
    rangeRef.current = range;
    lotIdRef.current = lotId;
  }, [range, lotId]);

  useEffect(() => {
    floorIdsRef.current = new Set((dashboard?.floors ?? []).map((f) => f.floorId));
  }, [dashboard?.floors]);

  // Tải đầy đủ (lần đầu hoặc khi chọn bãi) hoặc cập nhật đồng bộ các khối theo kỳ khi đổi bộ lọc toàn trang.
  useEffect(() => {
    if (isUnauthorizedLoggedIn || !lotId) return;

    const committed = lastCommittedRef.current;
    const isPeriodSwitch = committed !== null && committed.lotId === lotId;
    const cacheKey = `${lotId}:${range.from}:${range.to}`;
    let cancelled = false;

    if (isPeriodSwitch) {
      const cached = rangeCacheRef.current.get(cacheKey);
      if (cached) {
        lastCommittedRef.current = { lotId, from: range.from, to: range.to };
        setPeriodError(undefined);
        setPeriodLoading(false);
        setDashboard((prev) => (prev && prev.lotId === lotId ? mergePeriodSnapshot(prev, cached) : cached));
        return () => {
          cancelled = true;
        };
      }

      setPeriodLoading(true);
      setPeriodError(undefined);
      fetchDashboard(lotId, range.from, range.to)
        .then((next) => {
          if (cancelled || !next) {
            if (!cancelled) setPeriodLoading(false);
            return;
          }
          rangeCacheRef.current.set(cacheKey, next);
          lastCommittedRef.current = { lotId, from: range.from, to: range.to };
          setDashboard((prev) => (prev && prev.lotId === lotId ? mergePeriodSnapshot(prev, next) : next));
          setPeriodLoading(false);
        })
        .catch((error) => {
          if (cancelled) return;
          setPeriodError(toApiErrorInfo(error, 'Không tải được dữ liệu kỳ thống kê.').message);
          setPeriodLoading(false);
        });
    } else {
      setFullLoading(true);
      setDashboardError(undefined);
      setPeriodError(undefined);
      fetchDashboard(lotId, range.from, range.to)
        .then((next) => {
          if (cancelled) return;
          if (next) {
            rangeCacheRef.current.set(cacheKey, next);
            lastCommittedRef.current = { lotId, from: range.from, to: range.to };
          }
          setDashboard(next);
          setFullLoading(false);
        })
        .catch((error) => {
          if (cancelled) return;
          setDashboardError(toApiErrorInfo(error, 'Không tải được số liệu dashboard.').message);
          setFullLoading(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [isUnauthorizedLoggedIn, lotId, range.from, range.to]);

  // Lắng nghe SignalR theo bãi để cập nhật live toàn bộ biểu đồ & số liệu (ngoại trừ bảng giá) + dự phòng mỗi 60s.
  const runRealtimeRefresh = useCallback((targetLotId: string) => {
    const reqRange = rangeRef.current;
    fetchDashboard(targetLotId, reqRange.from, reqRange.to)
      .then((next) => {
        if (!next || lotIdRef.current !== targetLotId) return;
        clearLotCaches(targetLotId);
        rangeCacheRef.current.set(`${targetLotId}:${reqRange.from}:${reqRange.to}`, next);

        const sameRange = rangeRef.current.from === reqRange.from && rangeRef.current.to === reqRange.to;
        setDashboard((prev) => {
          if (!prev || prev.lotId !== targetLotId) return prev;
          return mergeRealtimeSnapshot(prev, next, sameRange);
        });
      })
      .catch(() => {
        // Bỏ qua lỗi tạm thời trong lúc đồng bộ nền qua SignalR để không làm mất dữ liệu đang xem.
      });
  }, [clearLotCaches]);

  useEffect(() => {
    if (isUnauthorizedLoggedIn || !lotId) {
      return;
    }

    let active = true;
    const normalizedLotId = lotId.toLowerCase();

    const scheduleRealtimeRefresh = () => {
      if (!active) return;
      if (realtimeTimerRef.current !== undefined) {
        window.clearTimeout(realtimeTimerRef.current);
      }
      realtimeTimerRef.current = window.setTimeout(() => {
        realtimeTimerRef.current = undefined;
        if (active) runRealtimeRefresh(lotId);
      }, 350);
    };

    const unsubSlot = SignalRService.onSlotStatusChanged((slot) => {
      const eventLotId = (slot.parkingLotId ?? slot.lotId)?.toLowerCase();
      if (eventLotId === normalizedLotId || (!eventLotId && floorIdsRef.current.has(slot.floorId))) {
        scheduleRealtimeRefresh();
      }
    });

    const unsubBatch = SignalRService.onSlotsBatchUpdated((eventLotId) => {
      if (eventLotId.toLowerCase() === normalizedLotId) {
        scheduleRealtimeRefresh();
      }
    });

    const unsubCap = SignalRService.onFloorCapacityChanged((floorId) => {
      if (floorIdsRef.current.has(floorId)) {
        scheduleRealtimeRefresh();
      }
    });

    const unsubLayout = SignalRService.onFloorLayoutUpdated((eventLotId) => {
      if (eventLotId.toLowerCase() === normalizedLotId) {
        scheduleRealtimeRefresh();
      }
    });

    const unsubDashboard = SignalRService.onDashboardUpdated((eventLotId) => {
      if (eventLotId.toLowerCase() === normalizedLotId) {
        scheduleRealtimeRefresh();
      }
    });

    const unsubReconnect = SignalRService.onReconnected(() => {
      if (!active) return;
      void SignalRService.joinLotGroup(lotId);
      scheduleRealtimeRefresh();
    });

    void SignalRService.startConnection().then((conn) => {
      if (!active || !conn) return;
      void SignalRService.joinLotGroup(lotId);
    });

    const pollTimer = window.setInterval(() => {
      if (active && !document.hidden) runRealtimeRefresh(lotId);
    }, 60_000);

    return () => {
      active = false;
      if (realtimeTimerRef.current !== undefined) {
        window.clearTimeout(realtimeTimerRef.current);
        realtimeTimerRef.current = undefined;
      }
      window.clearInterval(pollTimer);
      unsubSlot();
      unsubBatch();
      unsubCap();
      unsubLayout();
      unsubDashboard();
      unsubReconnect();
      void SignalRService.leaveLotGroup(lotId);
    };
  }, [isUnauthorizedLoggedIn, lotId, runRealtimeRefresh]);

  /** Tải danh sách năm/tháng khả dụng mỗi khi mở hộp thoại Xuất Báo Cáo Doanh Thu. */
  useEffect(() => {
    if (!exportDialogOpen || !lotId) return;
    let cancelled = false;
    ParkingLotService.getDashboardExportOptions(lotId)
      .then((opts) => {
        if (cancelled) return;
        setExportOptions({ lotId, ...opts });
        setExportOptionsLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setExportOptionsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [exportDialogOpen, lotId]);

  const activeDashboard = dashboard && dashboard.lotId === lotId ? dashboard : null;

  const selectableYears = useMemo(() => {
    const curYear = currentYearVn();
    const fallbackYears = [curYear, curYear - 1, curYear - 2, curYear - 3, curYear - 4];
    const reported = activeDashboard?.availableReportYears ?? activeDashboard?.revenue?.availableYears ?? [];
    return Array.from(new Set([...fallbackYears, ...reported])).sort((a, b) => b - a);
  }, [activeDashboard]);

  if (isUnauthorizedLoggedIn) {
    return <Navigate to={homePathForRole(effectiveRole)} replace />;
  }

  /** Đổi chế độ lọc kỳ cho toàn bộ dashboard (`day`, `7d`, `30d`, `month`, `quarter`, `year`). */
  const handleSelectMode = (mode: DashboardFilterMode) => {
    setFilterMode(mode);
    setTxPage(1);
    switch (mode) {
      case 'day':
        setRange({ from: selectedDate, to: selectedDate });
        break;
      case '7d':
        setRange(lastDaysRange(7));
        break;
      case '30d':
        setRange(lastDaysRange(30));
        break;
      case 'month':
        setRange(monthRange(selectedMonth));
        break;
      case 'quarter':
        setRange(quarterRange(selectedQuarter));
        break;
      case 'year':
        setRange(yearRange(selectedYear));
        break;
    }
  };

  /** Áp dụng ngày mới từ DatePickerButton cho toàn bộ dashboard. */
  const handleChangeDate = (date: string) => {
    setFilterMode('day');
    setSelectedDate(date);
    setTxPage(1);
    setRange({ from: date, to: date });
  };

  /** Áp dụng tháng mới từ MonthPickerButton cho toàn bộ dashboard. */
  const handleChangeMonth = (month: string) => {
    setFilterMode('month');
    setSelectedMonth(month);
    setTxPage(1);
    setRange(monthRange(month));
  };

  /** Áp dụng quý mới từ QuarterPickerButton cho toàn bộ dashboard. */
  const handleChangeQuarter = (quarter: string) => {
    setFilterMode('quarter');
    setSelectedQuarter(quarter);
    setTxPage(1);
    setRange(quarterRange(quarter));
  };

  /** Áp dụng năm mới từ YearPickerButton cho toàn bộ dashboard. */
  const handleChangeYear = (year: number) => {
    setFilterMode('year');
    setSelectedYear(year);
    setTxPage(1);
    setRange(yearRange(year));
  };

  /** Tải tệp Excel (.xlsx) Báo Cáo Doanh Thu theo lựa chọn từ hộp thoại. */
  const handleExportExcel = async (selection: DashboardExportSelection) => {
    if (!activeDashboard || exporting) return;
    setExporting(true);
    setExportError(undefined);
    try {
      const blob = await ParkingLotService.exportDashboardExcel(activeDashboard.lotId, selection);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = dashboardExcelFileName(activeDashboard, selection.scope, selection.year, selection.month);
      a.click();
      URL.revokeObjectURL(url);
      setExportDialogOpen(false);
    } catch (error) {
      setExportError(toApiErrorInfo(error, 'Không thể xuất báo cáo Excel.').message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] flex flex-col transition-colors">
      <AdminHeader activeTab="overview" />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-5">
        <ManagerPageHeader
          icon={<LayoutDashboard size={20} />}
          title="Tổng quan"
          subtitle="Theo dõi lưu lượng vào ra, tình trạng chỗ đỗ và doanh thu của bãi xe."
          actions={
            <>
              {(activeLot?.name || activeDashboard?.lotName) && (
                <ManagerLotBadge name={activeLot?.name ?? activeDashboard?.lotName ?? ''} isActive={activeLot?.isActive} />
              )}
              <SecondaryButton
                onClick={() => {
                  setExportError(undefined);
                  setExportOptionsLoading(true);
                  setExportDialogOpen(true);
                }}
                disabled={!activeDashboard}
              >
                <FileSpreadsheet size={15} />
                Xuất Báo Cáo Doanh Thu
              </SecondaryButton>
            </>
          }
        />

        {lotsQuery.error && <Notice type="error" text={lotsQuery.error} />}
        {dashboardError && <Notice type="error" text={dashboardError} />}

        {!lotsQuery.data && !lotsQuery.error ? (
          <Spinner />
        ) : lotsQuery.data && lots.length === 0 ? (
          <ManagerEmptyLotState />
        ) : activeDashboard ? (
          <div className={`${fullLoading ? 'opacity-65' : 'opacity-100'} transition-opacity flex flex-col gap-5`}>
            <DashboardBody
              d={activeDashboard}
              periodFilter={{
                filterMode,
                selectedDate,
                selectedMonth,
                selectedQuarter,
                selectedYear,
                selectableYears,
                loading: periodLoading,
                error: periodError,
                onSelectMode: handleSelectMode,
                onChangeDate: handleChangeDate,
                onChangeMonth: handleChangeMonth,
                onChangeQuarter: handleChangeQuarter,
                onChangeYear: handleChangeYear,
              }}
              txControls={{
                page: txPage,
                onChangePage: setTxPage,
              }}
            />
          </div>
        ) : (
          !dashboardError && <Spinner />
        )}

        {lots.length > 0 && lotId && (
          <div className="text-xs text-[var(--text-muted)]">
            <Link to={`/manager/lots?lotId=${lotId}`} className="hover:text-[var(--text-main)] underline-offset-2 hover:underline">
              Quản lý bãi đỗ →
            </Link>
          </div>
        )}
      </main>

      {exportDialogOpen && activeDashboard && (
        <DashboardExportDialog
          lotName={activeDashboard.lotName}
          availableYears={
            exportOptions && exportOptions.lotId === activeDashboard.lotId
              ? exportOptions.availableYears
              : (activeDashboard.availableReportYears ?? activeDashboard.revenue?.availableYears ?? [])
          }
          availableMonths={
            exportOptions && exportOptions.lotId === activeDashboard.lotId
              ? exportOptions.availableMonths
              : []
          }
          optionsLoading={exportOptionsLoading}
          exporting={exporting}
          error={exportError}
          onClose={() => setExportDialogOpen(false)}
          onExport={handleExportExcel}
        />
      )}
    </div>
  );
};

export default ManagerDashboardPage;
