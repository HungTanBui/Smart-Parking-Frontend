import React, { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Download, RefreshCw } from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import { Card, Notice, SecondaryButton, SelectInput, Spinner, TextInput } from '@/components/admin/AdminUi';
import { useApiQuery } from '@/components/admin/adminHelpers';
import {
  DonutChart,
  Legend,
  Meter,
  PairedBarChart,
  PairedLineChart,
  StackedBar,
  type Segment,
} from '@/components/manager/DashboardCharts';
import { useVizColors, type VizColors } from '@/components/manager/vizColors';
import {
  dashboardCsvFileName,
  dashboardToCsv,
  formatHourRange,
  formatMinutes,
  formatNumber,
  formatPercent,
  formatShortDate,
  formatVnd,
  lastDaysRange,
  slotTypeLabel,
} from '@/components/manager/dashboardData';
import type { LotDashboard } from '@/domain/entities/lot-dashboard.entity';
import type { LotSlotCounts } from '@/domain/entities/parking-lot.entity';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { useUserStore, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';

const fetchMyLots = () => ParkingLotService.getMyLots();
const fetchDashboard = (lotId: string, from: string, to: string) => ParkingLotService.getDashboard(lotId, from, to);

const PRESETS = [
  { days: 1, label: 'Hôm nay' },
  { days: 7, label: '7 ngày' },
  { days: 30, label: '30 ngày' },
];

const occupancySegments = (o: Pick<LotSlotCounts, 'occupied' | 'reserved' | 'available' | 'maintenance' | 'unavailable'>, c: VizColors): Segment[] => [
  { key: 'occupied', label: 'Đang đỗ', value: o.occupied, color: c.s1 },
  { key: 'reserved', label: 'Đặt trước', value: o.reserved, color: c.s2 },
  { key: 'available', label: 'Trống', value: o.available, color: c.s3 },
  { key: 'maintenance', label: 'Bảo trì', value: o.maintenance, color: c.s4 },
  { key: 'unavailable', label: 'Tạm khóa', value: o.unavailable ?? 0, color: c.neutral },
];

const Kpi: React.FC<{ label: string; value: string; sub?: string; accent?: boolean }> = ({ label, value, sub, accent }) => (
  <Card className="p-4">
    <div className="text-xs text-[var(--text-muted)]">{label}</div>
    <div className={`text-2xl sm:text-3xl font-bold mt-1 tabular-nums ${accent ? 'text-[var(--primary)]' : ''}`}>{value}</div>
    {sub && <div className="text-xs text-[var(--text-muted)] mt-1">{sub}</div>}
  </Card>
);

const Panel: React.FC<{ title: string; right?: React.ReactNode; className?: string; children: React.ReactNode }> = ({ title, right, className = '', children }) => (
  <Card className={`p-4 sm:p-5 ${className}`}>
    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
      <h2 className="text-sm font-bold">{title}</h2>
      {right}
    </div>
    {children}
  </Card>
);

const downloadCsv = (dashboard: LotDashboard) => {
  const blob = new Blob([dashboardToCsv(dashboard)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = dashboardCsvFileName(dashboard);
  a.click();
  URL.revokeObjectURL(url);
};

const DashboardBody: React.FC<{ d: LotDashboard }> = ({ d }) => {
  const c = useVizColors();
  const o = d.occupancy;
  const inOut: [string, string] = [c.s1, c.s2];
  const names: [string, string] = ['Vào', 'Ra'];
  const hourly = d.hourly.map((h) => ({ label: String(h.hour).padStart(2, '0'), title: formatHourRange(h.hour), a: h.checkIns, b: h.checkOuts }));
  const daily = d.daily.map((x) => ({ label: formatShortDate(x.date), title: x.date.split('-').reverse().join('/'), a: x.checkIns, b: x.checkOuts }));
  const slotTypes = d.slotTypes.filter((s) => s.total > 0);

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
        <Kpi label="Tổng chỗ" value={formatNumber(o.total)} />
        <Kpi label="Đang đỗ" value={formatNumber(o.occupied)} />
        <Kpi label="Trống" value={formatNumber(o.available)} />
        <Kpi label="Lấp đầy" value={formatPercent(o.occupancyRate)} accent />
        <Kpi label="Lượt vào" value={formatNumber(d.checkIns)} />
        <Kpi label="Lượt ra" value={formatNumber(d.checkOuts)} />
        <Kpi label="Giờ cao điểm" value={d.peakHour === null ? '–' : `${String(d.peakHour).padStart(2, '0')}h`} sub={d.peakHour === null ? undefined : `${formatNumber(d.peakHourCheckIns)} lượt vào`} />
        <Kpi label="Đỗ trung bình" value={formatMinutes(d.averageParkingMinutes)} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Panel title="Tình trạng chỗ đỗ">
          <DonutChart segments={occupancySegments(o, c)} centerValue={formatPercent(o.occupancyRate)} centerLabel="lấp đầy" surface={c.surface} />
        </Panel>

        <Panel title="Lượt vào / ra theo giờ" className="xl:col-span-2" right={<Legend items={[{ label: 'Vào', color: c.s1 }, { label: 'Ra', color: c.s2 }]} />}>
          <PairedBarChart data={hourly} colors={inOut} names={names} ariaLabel="Lượt vào và ra theo giờ trong ngày" />
        </Panel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Panel title="Lượt vào / ra theo ngày" className="xl:col-span-2" right={<Legend line items={[{ label: 'Vào', color: c.s1 }, { label: 'Ra', color: c.s2 }]} />}>
          <PairedLineChart data={daily} colors={inOut} names={names} ariaLabel="Lượt vào và ra theo ngày" surface={c.surface} />
        </Panel>

        <Panel title="Doanh thu">
          <div className="flex flex-col items-center justify-center text-center gap-2 py-6">
            <span className="material-symbols-outlined text-[36px] text-[var(--text-muted)]">payments</span>
            <div className="text-2xl font-bold text-[var(--text-muted)]">Chờ thanh toán</div>
            <p className="text-xs text-[var(--text-muted)] max-w-[260px]">{d.revenueNote}</p>
          </div>
          {d.pricing && (
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs border-t border-[var(--border-main)] pt-3">
              <dt className="text-[var(--text-muted)]">{d.pricing.firstBlockMinutes} phút đầu</dt>
              <dd className="text-right font-semibold tabular-nums">{formatVnd(d.pricing.firstBlockPrice)}</dd>
              <dt className="text-[var(--text-muted)]">Mỗi giờ tiếp</dt>
              <dd className="text-right font-semibold tabular-nums">{formatVnd(d.pricing.hourlyPrice)}</dd>
              <dt className="text-[var(--text-muted)]">Qua đêm</dt>
              <dd className="text-right font-semibold tabular-nums">{formatVnd(d.pricing.overnightFee)}</dd>
              <dt className="text-[var(--text-muted)]">Vé tháng</dt>
              <dd className="text-right font-semibold tabular-nums">{formatVnd(d.pricing.monthlyFee)}</dd>
            </dl>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Panel title="Theo tầng" className="xl:col-span-2" right={<Legend items={occupancySegments(o, c).map((s) => ({ label: s.label, color: s.color }))} />}>
          {d.floors.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">Chưa có tầng.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[var(--text-muted)] border-b border-[var(--border-main)]">
                    <th className="py-2 pr-3 font-semibold">Tầng</th>
                    <th className="py-2 pr-3 font-semibold min-w-[160px]">Phân bổ</th>
                    <th className="py-2 px-2 font-semibold text-right">Tổng</th>
                    <th className="py-2 px-2 font-semibold text-right">Đỗ</th>
                    <th className="py-2 px-2 font-semibold text-right">Đặt</th>
                    <th className="py-2 px-2 font-semibold text-right">Trống</th>
                    <th className="py-2 px-2 font-semibold text-right">Bảo trì</th>
                    <th className="py-2 pl-2 font-semibold text-right">Lấp đầy</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {d.floors.map((f) => (
                    <tr key={f.floorId} className="border-b border-[var(--border-main)] last:border-0">
                      <td className="py-2.5 pr-3 font-semibold whitespace-nowrap">
                        {f.name}
                        {f.status === 'Maintenance' && <span className="ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded-full border border-[var(--border-main)] text-[var(--text-muted)]">Bảo trì</span>}
                      </td>
                      <td className="py-2.5 pr-3">
                        <StackedBar segments={occupancySegments(f, c)} label={`Phân bổ chỗ ${f.name}`} />
                      </td>
                      <td className="py-2.5 px-2 text-right">{formatNumber(f.total)}</td>
                      <td className="py-2.5 px-2 text-right">{formatNumber(f.occupied)}</td>
                      <td className="py-2.5 px-2 text-right">{formatNumber(f.reserved)}</td>
                      <td className="py-2.5 px-2 text-right">{formatNumber(f.available)}</td>
                      <td className="py-2.5 px-2 text-right">{formatNumber(f.maintenance)}</td>
                      <td className="py-2.5 pl-2 text-right font-semibold">{formatPercent(f.occupancyRate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Theo loại ô (đang dùng / tổng)">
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
                  <Meter value={s.inUse} total={s.total} color={c.s1} label={`${slotTypeLabel(s.slotType)}: ${s.inUse} / ${s.total} đang dùng`} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
};

/** Dashboard của chủ bãi (Manager): chọn bãi + khoảng ngày, thẻ số, biểu đồ, bảng theo tầng, xuất CSV. */
export const ManagerDashboardPage: React.FC = () => {
  const { isLoggedIn, role: storeRole, accessToken } = useUserStore();
  const effectiveRole = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : storeRole;
  const isUnauthorizedLoggedIn = isLoggedIn && effectiveRole !== 'manager';

  const [searchParams, setSearchParams] = useSearchParams();
  const lotsQuery = useApiQuery(isUnauthorizedLoggedIn ? null : [], fetchMyLots, 0, 'Không tải được danh sách bãi.');
  const lots = useMemo(() => lotsQuery.data?.items ?? [], [lotsQuery.data]);

  const lotParam = searchParams.get('lotId');
  const lotId = lots.some((l) => l.id === lotParam) ? lotParam : lots[0]?.id ?? null;

  const [range, setRange] = useState(() => lastDaysRange(7));
  const [preset, setPreset] = useState<number | null>(7);
  const [version, setVersion] = useState(0);

  const dashboardQuery = useApiQuery(
    !isUnauthorizedLoggedIn && lotId ? [lotId, range.from, range.to] : null,
    fetchDashboard,
    version,
    'Không tải được số liệu dashboard.'
  );
  const dashboard = dashboardQuery.data && dashboardQuery.data.lotId === lotId ? dashboardQuery.data : null;

  // Tự làm mới mỗi 60 giây để số chỗ đang đỗ luôn mới
  useEffect(() => {
    const timer = window.setInterval(() => setVersion((v) => v + 1), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  if (isUnauthorizedLoggedIn) {
    return <Navigate to={homePathForRole(effectiveRole)} replace />;
  }

  const choosePreset = (days: number) => {
    setPreset(days);
    setRange(lastDaysRange(days));
  };

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] flex flex-col">
      <AdminHeader activeTab="overview" />

      <main className="flex-1 max-w-[1560px] w-full mx-auto p-4 sm:p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold mr-2">Tổng quan</h1>
            {lots.length > 0 && (
              <SelectInput
                aria-label="Chọn bãi"
                value={lotId ?? ''}
                onChange={(e) => setSearchParams({ lotId: e.target.value }, { replace: true })}
                className="max-w-[280px]"
              >
                {lots.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                    {l.isActive ? '' : ' (ngừng hoạt động)'}
                  </option>
                ))}
              </SelectInput>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)]" role="group" aria-label="Khoảng thời gian">
              {PRESETS.map((p) => (
                <button
                  key={p.days}
                  type="button"
                  aria-pressed={preset === p.days}
                  onClick={() => choosePreset(p.days)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    preset === p.days ? 'bg-[var(--primary)] text-[var(--on-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <TextInput
                type="date"
                aria-label="Từ ngày"
                value={range.from}
                max={range.to}
                onChange={(e) => {
                  if (!e.target.value) return;
                  setPreset(null);
                  setRange((r) => ({ ...r, from: e.target.value }));
                }}
                className="max-w-[150px]"
              />
              <span className="text-[var(--text-muted)]">–</span>
              <TextInput
                type="date"
                aria-label="Đến ngày"
                value={range.to}
                min={range.from}
                onChange={(e) => {
                  if (!e.target.value) return;
                  setPreset(null);
                  setRange((r) => ({ ...r, to: e.target.value }));
                }}
                className="max-w-[150px]"
              />
            </div>
            <SecondaryButton onClick={() => setVersion((v) => v + 1)} aria-label="Tải lại" title="Tải lại">
              <RefreshCw size={15} className={dashboardQuery.loading ? 'animate-spin' : ''} />
            </SecondaryButton>
            <SecondaryButton onClick={() => dashboard && downloadCsv(dashboard)} disabled={!dashboard}>
              <Download size={15} />
              CSV
            </SecondaryButton>
          </div>
        </div>

        {lotsQuery.error && <Notice type="error" text={lotsQuery.error} />}
        {dashboardQuery.error && <Notice type="error" text={dashboardQuery.error} />}

        {!lotsQuery.data && !lotsQuery.error ? (
          <Spinner />
        ) : lotsQuery.data && lots.length === 0 ? (
          <Card className="p-10 text-center text-sm text-[var(--text-muted)]">
            Bạn chưa được giao bãi đỗ nào. Liên hệ Admin để được giao bãi.
          </Card>
        ) : dashboard ? (
          <DashboardBody d={dashboard} />
        ) : (
          !dashboardQuery.error && <Spinner />
        )}

        {lots.length > 0 && lotId && (
          <div className="text-xs text-[var(--text-muted)]">
            <Link to={`/manager/layout-editor?lotId=${lotId}`} className="hover:text-[var(--text-main)] underline-offset-2 hover:underline">
              Sửa sơ đồ và thông tin bãi →
            </Link>
          </div>
        )}
      </main>
    </div>
  );
};

export default ManagerDashboardPage;
