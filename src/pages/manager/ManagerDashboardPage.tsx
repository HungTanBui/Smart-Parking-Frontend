import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  Building2,
  Clock,
  CreditCard,
  FileSpreadsheet,
  Tag,
  Timer,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import { Card, Notice, Pagination, SecondaryButton, Spinner } from '@/components/admin/AdminUi';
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
import MonthPickerButton from '@/components/manager/MonthPickerButton';
import OperationalHeatmap from '@/components/manager/OperationalHeatmap';
import { useVizColors, type VizColors } from '@/components/manager/vizColors';
import {
  computeCapacityMetrics,
  currentMonthVn,
  dashboardExcelFileName,
  formatHourRange,
  formatMinutes,
  formatNumber,
  formatPercent,
  formatShortDate,
  formatVnd,
  lastDaysRange,
  monthRange,
  paymentMethodLabel,
  resolveDailyRevenue,
  resolveRevenueByType,
  slotTypeLabel,
  todayVn,
  transactionTypeLabel,
} from '@/components/manager/dashboardData';
import type { LotDashboard } from '@/domain/entities/lot-dashboard.entity';
import type { LotSlotCounts } from '@/domain/entities/parking-lot.entity';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { useUserStore, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';

const fetchMyLots = () => ParkingLotService.getMyLots();
const fetchDashboard = (lotId: string, from: string, to: string) => ParkingLotService.getDashboard(lotId, from, to);

type TrafficFilterMode = '7d' | '30d' | 'month';

interface TrafficFilterProps {
  filterMode: TrafficFilterMode;
  selectedMonth: string;
  loading: boolean;
  error?: string;
  onSelectMode: (mode: TrafficFilterMode) => void;
  onChangeMonth: (month: string) => void;
}

/** Cập nhật riêng nhóm số liệu theo kỳ (Lưu lượng, Doanh thu theo kỳ, Bản đồ nhiệt) mà không làm thay đổi KPI tức thời/bảng giá. */
const mergeTrafficSnapshot = (prev: LotDashboard, next: LotDashboard): LotDashboard => ({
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
        }
      : prev.revenue,
});

/** Hợp nhất dữ liệu realtime từ SignalR cho toàn bộ dashboard, trừ bảng giá hiện tại (`pricing`). */
const mergeRealtimeSnapshot = (prev: LotDashboard, next: LotDashboard, includeTraffic: boolean): LotDashboard => {
  const mergedHeatmap =
    next.heatmap != null
      ? includeTraffic || !prev.heatmap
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
  return includeTraffic ? mergeTrafficSnapshot(updated, next) : updated;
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

/** Nội dung chính của Manager Dashboard: lưu lượng inline (có bộ lọc ngày riêng) + tình trạng 3 cột + doanh thu & bảng giá thu gọn. */
const DashboardBody: React.FC<{
  d: LotDashboard;
  trafficFilter: TrafficFilterProps;
  txControls: TransactionHistoryControlsProps;
}> = ({ d, trafficFilter, txControls }) => {
  const c = useVizColors();
  const o = d.occupancy;
  const inOut: [string, string] = [c.s1, c.s2];
  const names: [string, string] = ['Vào', 'Ra'];
  const hourly = d.hourly.map((h) => ({
    label: String(h.hour).padStart(2, '0'),
    title: formatHourRange(h.hour),
    a: h.checkIns,
    b: h.checkOuts,
  }));
  const daily = d.daily.map((x) => ({
    label: formatShortDate(x.date),
    title: x.date.split('-').reverse().join('/'),
    a: x.checkIns,
    b: x.checkOuts,
  }));
  const slotTypes = d.slotTypes.filter((s) => s.total > 0);
  const hasUnavailable = d.floors.some((f) => f.unavailable > 0);
  const rev = d.revenue;
  const totalMethodAmount = rev ? rev.byMethod.reduce((sum, m) => sum + Math.max(0, m.amount), 0) : 0;
  const capacity = computeCapacityMetrics(d);
  const dailyRevenuePoints = resolveDailyRevenue(d).map((pt) => ({
    label: formatShortDate(pt.date),
    title: pt.date.split('-').reverse().join('/'),
    netRevenue: pt.netRevenue,
    refundedAmount: pt.refundedAmount,
    transactionCount: pt.transactionCount,
  }));
  const revenueByTypeItems = resolveRevenueByType(d).map((item, idx) => ({
    key: item.paymentType,
    label: transactionTypeLabel(item.paymentType, item.paymentType),
    value: item.amount,
    subLabel: `(${formatNumber(item.count)} GD)`,
    color: idx === 0 ? c.primary : idx === 1 ? c.s2 : idx === 2 ? c.revenue : c.reserved,
  }));
  const floorCapacityItems = d.floors.map((f) => ({
    key: f.floorId,
    label: `${f.name} · ${formatNumber(f.total)} ô`,
    value: f.occupied + f.reserved,
    maxValue: Math.max(f.total, 1),
    subLabel: `(${formatPercent(f.occupancyRate)})`,
    color: f.occupancyRate >= 85 ? c.occupied : f.occupancyRate >= 60 ? c.reserved : c.primary,
    badge: f.occupancyRate >= 85 ? 'Cao tải' : undefined,
  }));
  const todayStr = todayVn();
  const todayDisplay = todayStr.split('-').reverse().join('/');
  const monthStartDisplay = `01/${todayStr.slice(5, 7)}/${todayStr.slice(0, 4)}`;
  const expandedTotalCount = rev ? rev.recentPayments.length : 0;
  const expandedTotalPages = Math.max(1, Math.ceil(expandedTotalCount / TRANSACTIONS_PAGE_SIZE));
  const safeTxPage = Math.min(Math.max(1, txControls.page), expandedTotalPages);
  const pagedPayments = rev
    ? rev.recentPayments.slice((safeTxPage - 1) * TRANSACTIONS_PAGE_SIZE, safeTxPage * TRANSACTIONS_PAGE_SIZE)
    : [];

  return (
    <>
      {/* Dải chỉ số vận hành & doanh thu trực tiếp ở trên cùng */}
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
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
            Lượt vào / lượt ra
          </div>
        </div>
        <div className="p-3.5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
          <div className="text-xs text-[var(--text-muted)] font-medium">Tổng doanh thu</div>
          <div className="text-lg sm:text-xl font-bold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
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
        <div className="p-3.5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
          <div className="text-xs text-[var(--text-muted)] font-medium">Doanh thu tháng này</div>
          <div className="text-lg sm:text-xl font-bold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
            {rev ? formatVnd(rev.monthlyRevenue) : '–'}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
            Từ {monthStartDisplay} đến {todayDisplay}
          </div>
        </div>
        <div className="p-3.5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
          <div className="text-xs text-[var(--text-muted)] font-medium">Doanh thu hôm nay</div>
          <div className="text-lg sm:text-xl font-bold text-black dark:text-white mt-1 tabular-nums">
            {rev ? formatVnd(rev.dailyRevenue) : '–'}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
            Ngày {todayDisplay}
          </div>
        </div>
      </section>

      {/* Hàng 1: Lưu lượng vào / ra + header thiết kế lại + bộ lọc ngày tích hợp + 2 thẻ chỉ số inline */}
      <Card className="p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-col gap-3.5 pb-4 border-b border-[var(--border-main)]">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3.5">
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
                    {d.fromDate.split('-').reverse().join('/')} – {d.toDate.split('-').reverse().join('/')}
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

          {/* Bộ lọc chuyển chế độ: 7 ngày / 30 ngày không kèm input ngày; Chọn tháng mở lịch tùy biến bằng full-button */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-[var(--bg-surface-2)]/55 border border-[var(--border-main)]">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex p-0.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-main)]" role="group" aria-label="Khoảng thời gian">
                {(
                  [
                    { mode: '7d', label: '7 ngày' },
                    { mode: '30d', label: '30 ngày' },
                    { mode: 'month', label: 'Chọn tháng' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.mode}
                    type="button"
                    aria-pressed={trafficFilter.filterMode === item.mode}
                    onClick={() => trafficFilter.onSelectMode(item.mode)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${trafficFilter.filterMode === item.mode
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-2xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {trafficFilter.filterMode === 'month' && (
                <MonthPickerButton
                  value={trafficFilter.selectedMonth}
                  maxMonth={currentMonthVn()}
                  onChange={trafficFilter.onChangeMonth}
                />
              )}
            </div>

            {trafficFilter.loading && (
              <span className="text-xs font-medium text-[var(--text-muted)] animate-pulse">Đang cập nhật...</span>
            )}
          </div>
        </div>

        {trafficFilter.error && <Notice type="error" text={trafficFilter.error} />}

        <div className={`${trafficFilter.loading ? 'opacity-65' : 'opacity-100'} transition-opacity grid grid-cols-1 lg:grid-cols-2 gap-4`}>
          <div className="rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/35 p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-xs sm:text-sm font-bold">Lượt vào / ra theo giờ</h3>
              <Legend items={[{ label: 'Vào', color: c.s1 }, { label: 'Ra', color: c.s2 }]} />
            </div>
            <PairedBarChart data={hourly} colors={inOut} names={names} ariaLabel="Lượt vào và ra theo giờ trong ngày" />
          </div>

          <div className="rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/35 p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-xs sm:text-sm font-bold">Lượt vào / ra theo ngày</h3>
              <Legend line items={[{ label: 'Vào', color: c.s1 }, { label: 'Ra', color: c.s2 }]} />
            </div>
            <PairedLineChart data={daily} colors={inOut} names={names} ariaLabel="Lượt vào và ra theo ngày" surface={c.surface} />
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

      {/* Hàng 2.5: Biểu đồ doanh thu theo ngày, cơ cấu dịch vụ & so sánh công suất */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Panel
          title="Biểu đồ doanh thu theo ngày"
          className="xl:col-span-8"
          right={
            rev && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 tabular-nums">
                  <TrendingUp size={13} aria-hidden="true" />
                  Trong kỳ: {formatVnd(rev.rangeRevenue)}
                </span>
                {capacity.avgRevenuePerTx > 0 && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full font-medium bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-muted)] tabular-nums">
                    TB/GD: {formatVnd(capacity.avgRevenuePerTx)}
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
                  data={dailyRevenuePoints}
                  color={c.revenue}
                  surface={c.surface}
                  ariaLabel="Biểu đồ doanh thu thuần theo ngày"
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
      <OperationalHeatmap dashboard={d} colors={c} loading={trafficFilter.loading} />

      {/* Hàng 3: Lịch sử giao dịch + Phương thức thanh toán + Bảng giá thu gọn */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Panel
          title="Lịch sử giao dịch"
          className="xl:col-span-8"
          right={
            rev && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] tabular-nums">
                {formatNumber(rev.totalTransactions)} giao dịch
              </span>
            )
          }
        >
          {rev ? (
            <div className="flex flex-col gap-4">
              {pagedPayments.length === 0 ? (
                <div className="p-8 rounded-xl border border-dashed border-[var(--border-main)] text-center text-xs text-[var(--text-muted)]">
                  Chưa có giao dịch thanh toán nào được ghi nhận tại bãi này.
                </div>
              ) : (
                <div className="flex flex-col">
                  <DashboardTransactionTable payments={pagedPayments} variant="expanded" />
                  <div className="mt-3 rounded-xl border border-[var(--border-main)] overflow-hidden">
                    <Pagination
                      page={safeTxPage}
                      totalPages={expandedTotalPages}
                      totalCount={expandedTotalCount}
                      pageSize={TRANSACTIONS_PAGE_SIZE}
                      unitLabel="giao dịch"
                      onChange={txControls.onChangePage}
                    />
                  </div>
                </div>
              )}
            </div>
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

        <div className="xl:col-span-4 flex flex-col gap-4">
          <Panel
            title="Phương thức thanh toán"
            right={<CreditCard size={15} className="text-[var(--text-muted)]" aria-hidden="true" />}
          >
            {rev ? (
              <div className="space-y-4">
                <PieChart
                  ariaLabel={`Phương thức thanh toán tổng thu ${formatVnd(totalMethodAmount)}`}
                  segments={rev.byMethod.map((m) => ({
                    key: m.method,
                    label: paymentMethodLabel(m.method),
                    value: Math.max(0, m.amount),
                    color: methodBarColor(m.method, c),
                  }))}
                  valueFormatter={formatVnd}
                  surface={c.surface}
                />
                <ul className="space-y-3">
                  {rev.byMethod.map((m) => {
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
              <div className="flex flex-col gap-3">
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
                <div className="text-xs">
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
      </div>
    </>
  );
};

/** Dashboard của chủ bãi (Manager): chọn bãi, lưu lượng vào/ra có bộ lọc ngày riêng, cập nhật realtime SignalR (trừ bảng giá). */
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

  const [filterMode, setFilterMode] = useState<TrafficFilterMode>('7d');
  const [selectedMonth, setSelectedMonth] = useState(() => currentMonthVn());
  const [range, setRange] = useState(() => lastDaysRange(7));
  const [txPage, setTxPage] = useState(1);

  const [dashboard, setDashboard] = useState<LotDashboard | null>(null);
  const [fullLoading, setFullLoading] = useState(false);
  const [trafficLoading, setTrafficLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | undefined>();
  const [trafficError, setTrafficError] = useState<string | undefined>();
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

  useEffect(() => {
    rangeRef.current = range;
    lotIdRef.current = lotId;
  }, [range, lotId]);

  useEffect(() => {
    floorIdsRef.current = new Set((dashboard?.floors ?? []).map((f) => f.floorId));
  }, [dashboard?.floors]);

  // Tải đầy đủ (lần đầu hoặc khi chọn bãi) hoặc chỉ tải lại Lưu lượng vào / ra khi đổi bộ lọc ngày.
  useEffect(() => {
    if (isUnauthorizedLoggedIn || !lotId) return;

    const committed = lastCommittedRef.current;
    const isTrafficOnly = committed !== null && committed.lotId === lotId;
    let cancelled = false;

    if (isTrafficOnly) {
      setTrafficLoading(true);
      setTrafficError(undefined);
      fetchDashboard(lotId, range.from, range.to)
        .then((next) => {
          if (cancelled || !next) {
            if (!cancelled) setTrafficLoading(false);
            return;
          }
          lastCommittedRef.current = { lotId, from: range.from, to: range.to };
          setDashboard((prev) => (prev && prev.lotId === lotId ? mergeTrafficSnapshot(prev, next) : next));
          setTrafficLoading(false);
        })
        .catch((error) => {
          if (cancelled) return;
          setTrafficError(toApiErrorInfo(error, 'Không tải được lưu lượng vào / ra.').message);
          setTrafficLoading(false);
        });
    } else {
      setFullLoading(true);
      setDashboardError(undefined);
      setTrafficError(undefined);
      fetchDashboard(lotId, range.from, range.to)
        .then((next) => {
          if (cancelled) return;
          if (next) {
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
        const sameRange = rangeRef.current.from === reqRange.from && rangeRef.current.to === reqRange.to;
        setDashboard((prev) => {
          if (!prev || prev.lotId !== targetLotId) return prev;
          return mergeRealtimeSnapshot(prev, next, sameRange);
        });
      })
      .catch(() => {
        // Bỏ qua lỗi tạm thời trong lúc đồng bộ nền qua SignalR để không làm mất dữ liệu đang xem.
      });
  }, []);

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

  if (isUnauthorizedLoggedIn) {
    return <Navigate to={homePathForRole(effectiveRole)} replace />;
  }

  const activeDashboard = dashboard && dashboard.lotId === lotId ? dashboard : null;

  /** Đổi chế độ lọc ngày của biểu đồ Lưu lượng vào / ra (`7d`, `30d` hoặc `month`). */
  const handleSelectMode = (mode: TrafficFilterMode) => {
    setFilterMode(mode);
    if (mode === '7d') {
      setRange(lastDaysRange(7));
    } else if (mode === '30d') {
      setRange(lastDaysRange(30));
    } else {
      setRange(monthRange(selectedMonth));
    }
  };

  /** Áp dụng tháng mới từ hộp lịch MonthPickerButton cho riêng biểu đồ Lưu lượng vào / ra. */
  const handleChangeMonth = (month: string) => {
    setFilterMode('month');
    setSelectedMonth(month);
    setRange(monthRange(month));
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
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] flex flex-col">
      <AdminHeader activeTab="overview" />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border-main)]">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Tổng quan</h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
              Theo dõi lưu lượng vào ra, tình trạng chỗ đỗ và doanh thu của bãi xe.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {(activeLot?.name || activeDashboard?.lotName) && (
              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs sm:text-sm font-semibold text-[var(--text-main)] shadow-2xs">
                <Building2 size={15} className="text-[var(--primary)] shrink-0" aria-hidden="true" />
                <span>{activeLot?.name ?? activeDashboard?.lotName}</span>
              </div>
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
          </div>
        </div>

        {lotsQuery.error && <Notice type="error" text={lotsQuery.error} />}
        {dashboardError && <Notice type="error" text={dashboardError} />}

        {!lotsQuery.data && !lotsQuery.error ? (
          <Spinner />
        ) : lotsQuery.data && lots.length === 0 ? (
          <Card className="p-10 text-center text-sm text-[var(--text-muted)]">
            Bạn chưa được giao bãi đỗ nào. Liên hệ Admin để được giao bãi.
          </Card>
        ) : activeDashboard ? (
          <div className={`${fullLoading ? 'opacity-65' : 'opacity-100'} transition-opacity flex flex-col gap-5`}>
            <DashboardBody
              d={activeDashboard}
              trafficFilter={{
                filterMode,
                selectedMonth,
                loading: trafficLoading,
                error: trafficError,
                onSelectMode: handleSelectMode,
                onChangeMonth: handleChangeMonth,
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
            <Link to={`/manager/layout-editor?lotId=${lotId}`} className="hover:text-[var(--text-main)] underline-offset-2 hover:underline">
              Sửa sơ đồ và thông tin bãi →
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
