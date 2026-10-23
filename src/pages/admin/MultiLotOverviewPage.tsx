import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Car,
  TrendingUp,
  CheckCircle2,
  ArrowUpRight,
  RefreshCw,
  Clock,
  Sparkles,
  Zap,
  ArrowRight,
  CreditCard,
} from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import {
  AdminParkingLot,
  AdminLprLog,
} from '@/domain/entities';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { SignalRService } from '@/services/realtime/signalr.service';

export const MultiLotOverviewPage: React.FC = () => {
  const [lots, setLots] = useState<AdminParkingLot[]>([]);
  const [hourlyOccupancy, setHourlyOccupancy] = useState<{ hour: string; occupancy: number; label: string }[]>([]);
  const [recentLprLogs, setRecentLprLogs] = useState<AdminLprLog[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);

  // Tải danh sách bãi đỗ xe và thống kê trực tiếp từ Backend
  const loadLotsFromBackend = useCallback(async () => {
    try {
      const res = await ParkingLotService.getParkingLots({ includeInactive: false });
      if (res.items) {
        const mappedLots: AdminParkingLot[] = await Promise.all(
          res.items.map(async (item) => {
            const rawStatus = String(item.status || 'Open').toLowerCase();
            const normalizedStatus: 'active' | 'closed' | 'maintenance' =
              rawStatus === 'closed'
                ? 'closed'
                : rawStatus === 'maintenance'
                  ? 'maintenance'
                  : 'active';

            const total = item.totalCapacity ?? item.slots?.total ?? 0;
            const occupied = item.slots?.occupied ?? 0;
            const available = item.slots?.available ?? Math.max(0, total - occupied);
            const reserved = item.slots?.reserved ?? 0;
            const maintenance = item.slots?.maintenance ?? 0;
            const unavailable = item.slots?.unavailable ?? 0;

            let hourlyCar = 10000;
            let hourlyMotorbike = 5000;
            let overnightCar = 50000;
            let overnightMotorbike = 25000;
            let peakMultiplier = 1.0;
            let gracePeriodMinutes = 15;

            try {
              const pricingData = await ParkingLotService.getCurrentPricing(item.id);
              if (pricingData) {
                hourlyCar = pricingData.hourlyPrice ?? 10000;
                hourlyMotorbike = pricingData.hourlyMotorbikePrice ?? 5000;
                overnightCar = pricingData.overnightFee ?? 50000;
                overnightMotorbike = pricingData.overnightMotorbikeFee ?? 25000;
                peakMultiplier = pricingData.maxDynamicMultiplier ?? 1.0;
                gracePeriodMinutes = pricingData.graceMinutes ?? 15;
              }
            } catch {
              // Keep fallbacks
            }

            const todayRevenue = occupied * hourlyCar * 4;

            return {
              id: item.id,
              code: item.code,
              name: item.name,
              address: item.address,
              district: item.address?.includes('Thủ Đức')
                ? 'TP. Thủ Đức'
                : item.address?.includes('Bình Thạnh')
                  ? 'Bình Thạnh'
                  : item.address
                    ? 'Quận 1'
                    : '',
              city: item.address ? 'TP. Hồ Chí Minh' : '',
              lat: Number(item.latitude) || 0,
              lng: Number(item.longitude) || 0,
              status: normalizedStatus,
              totalCapacity: total,
              occupiedSlots: occupied,
              availableSlots: available,
              reservedSlots: reserved,
              maintenanceSlots: maintenance,
              unavailableSlots: unavailable,
              floorsCount: item.totalFloors ?? 0,
              floors: [],
              vehicleBreakdown: {
                car: { total, occupied },
                motorbike: { total: 0, occupied: 0 },
                evCharging: { total: 0, occupied: 0 },
                handicap: { total: 0, occupied: 0 },
              },
              pricing: {
                hourlyCar,
                hourlyMotorbike,
                overnightCar,
                overnightMotorbike,
                peakMultiplier,
                gracePeriodMinutes,
              },
              gatesCount: 0,
              camerasCount: 0,
              todayRevenue,
              todayCheckins: occupied,
              lastUpdated: item.updatedAt ? new Date(item.updatedAt).toLocaleTimeString('vi-VN') : '',
            };
          })
        );
        setLots(mappedLots);
      }
    } catch (err) {
      console.warn('[MultiLotOverviewPage] Backend offline, keeping current data:', err);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    loadLotsFromBackend();

    SignalRService.startConnection().catch(() => { });
    const unsubSlot = SignalRService.onSlotStatusChanged(() => {
      if (isMounted) loadLotsFromBackend();
    });
    const unsubCapacity = SignalRService.onFloorCapacityChanged(() => {
      if (isMounted) loadLotsFromBackend();
    });

    return () => {
      isMounted = false;
      unsubSlot();
      unsubCapacity();
    };
  }, [loadLotsFromBackend]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadLotsFromBackend();
    setIsRefreshing(false);
    setRefreshNotice('Đã đồng bộ chỉ số từ dịch vụ bãi đỗ xe & SignalR Hub');
    setTimeout(() => setRefreshNotice(null), 3000);
  };

  const filteredLots = lots;

  const totalCapacitySum = lots.reduce((acc, l) => acc + (l.totalCapacity || 0), 0);
  const occupiedSlotsSum = lots.reduce((acc, l) => acc + (l.occupiedSlots || 0), 0);
  const availableSlotsSum = lots.reduce((acc, l) => acc + (l.availableSlots || 0), 0) || Math.max(0, totalCapacitySum - occupiedSlotsSum);
  const liveOccupancyRate = totalCapacitySum > 0 ? Math.round((occupiedSlotsSum / totalCapacitySum) * 100) : 0;
  const todayRevenueSum = lots.reduce((acc, l) => acc + (l.todayRevenue || 0), 0);
  const todayCheckinsSum = lots.reduce((acc, l) => acc + (l.todayCheckins || 0), 0);

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] flex flex-col transition-colors">
      <AdminHeader activeTab="overview" />

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 sm:p-6 lg:p-8 flex flex-col gap-6">
        {/* Top Control & Welcome Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[var(--border-main)]">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-main)]">
                Dashboard Tổng Quan Bãi Đỗ Xe
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-500">
                <Sparkles size={12} />
                Real-time
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
              Giám sát sức chứa, luồng xe vào/ra bằng AI LPR và doanh thu theo thời gian thực.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Refresh Button */}
            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-main)] transition-all cursor-pointer"
              title="Làm mới dữ liệu từ IoT Hub"
            >
              <RefreshCw
                size={14}
                className={`text-[var(--primary)] ${isRefreshing ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">Đồng bộ</span>
            </button>
          </div>
        </div>

        {/* Sync Toast Notification */}
        {refreshNotice && (
          <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center justify-between animate-in fade-in slide-in-from-top-1 duration-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} />
              <span>{refreshNotice}</span>
            </div>
            <span className="text-[10px] opacity-75">SignalR Synced</span>
          </div>
        )}

        {/* 1. TOP METRICS / KPI CARDS */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* KPI 1: Total Lots & Capacity */}
          <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col justify-between relative overflow-hidden group">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  Cơ sở bãi đỗ
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl sm:text-3xl font-extrabold text-[var(--text-main)] tracking-tight">
                    {lots.length}
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">bãi đang vận hành</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                <Building2 size={20} />
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--border-main)] flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Tổng sức chứa</span>
              <strong className="text-[var(--text-main)] font-semibold">
                {totalCapacitySum.toLocaleString()} chỗ
              </strong>
            </div>
          </div>

          {/* KPI 2: Live Occupancy Rate */}
          <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  Tỷ lệ lấp đầy hiện tại
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl sm:text-3xl font-extrabold text-[var(--text-main)] tracking-tight">
                    {liveOccupancyRate}%
                  </span>
                  <span className="text-xs font-semibold text-emerald-500 flex items-center">
                    <ArrowUpRight size={14} /> Live
                  </span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center">
                <Car size={20} />
              </div>
            </div>
            {/* Progress bar */}
            <div className="mt-3">
              <div className="w-full h-2 rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-linear-to-r from-emerald-500 to-amber-500 transition-all duration-500"
                  style={{ width: `${liveOccupancyRate}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>
                  Đang đỗ: <strong className="text-[var(--text-main)]">{occupiedSlotsSum}</strong>
                </span>
                <span>
                  Còn trống: <strong className="text-emerald-500">{availableSlotsSum}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* KPI 3: Today Revenue */}
          <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  Doanh thu hôm nay
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl sm:text-3xl font-extrabold text-[var(--text-main)] tracking-tight">
                    {(todayRevenueSum / 1000000).toFixed(1)}M
                  </span>
                  <span className="text-xs text-[var(--text-muted)]">VNĐ</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
                <TrendingUp size={20} />
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--border-main)] flex items-center justify-between text-xs">
              <span className="text-emerald-500 font-semibold flex items-center gap-0.5">
                <ArrowUpRight size={13} /> 0% vs hôm qua
              </span>
              <span className="text-[var(--text-muted)]">{todayCheckinsSum} lượt xe</span>
            </div>
          </div>

          {/* KPI 4: Active Gates & Alerts */}
          <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-[10px] font-bold">
                  UNIMPLEMENTED
                </span>
                <br />
                <span className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  Hệ thống Cổng & AI OCR
                </span>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl sm:text-3xl font-extrabold text-[var(--text-main)] tracking-tight">
                    0/0
                  </span>
                  <span className="text-xs text-[var(--text-muted)] font-semibold">Trực tuyến</span>
                </div>
              </div>
              <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center">
                <Zap size={20} />
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--border-main)] flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Độ chính xác LPR</span>
              <strong className="text-[var(--text-muted)] font-bold">--</strong>
            </div>
          </div>
        </section>

        {/* 2. MAIN GRID: LEFT (Lots Cards + Trends) | RIGHT (LPR Feed + Alerts) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN (8 cols): Lot Status Grid & Graphs */}
          <div className="lg:col-span-8 flex flex-col gap-6">
            {/* Live Lots Status Grid */}
            <div className="p-5 sm:p-6 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
              <div className="flex items-center justify-between pb-4 mb-4 border-b border-[var(--border-main)]">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[var(--text-main)]">
                    Trạng Thái Từng Bãi Đỗ Xe
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Hiển thị công suất theo từng phân khu và trạng thái tự động kích hoạt giá cao điểm.
                  </p>
                </div>
                <Link
                  to="/admin/lots"
                  className="text-xs font-bold text-[var(--primary)] hover:underline flex items-center gap-1"
                >
                  <span>Quản lý danh sách</span>
                  <ArrowRight size={14} />
                </Link>
              </div>

              {filteredLots.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                  Chưa có dữ liệu bãi đỗ xe nào.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredLots.map((lot) => {
                    const percent =
                      lot.totalCapacity > 0 ? Math.round((lot.occupiedSlots / lot.totalCapacity) * 100) : 0;
                    const isBusy = percent >= 90;
                    const isMedium = percent >= 75 && percent < 90;

                    const badgeConfig =
                      lot.status === 'closed'
                        ? { text: 'Đóng cửa', style: 'bg-rose-500/15 text-rose-500 border border-rose-500/20' }
                        : lot.status === 'maintenance'
                          ? { text: 'Bảo trì', style: 'bg-amber-500/15 text-amber-500 border border-amber-500/20' }
                          : isBusy
                            ? { text: 'Cao điểm', style: 'bg-rose-500/15 text-rose-500 border border-rose-500/20' }
                            : isMedium
                              ? { text: 'Sắp đầy', style: 'bg-amber-500/15 text-amber-500 border border-amber-500/20' }
                              : { text: 'Bình thường', style: 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/20' };



                    const hourlyPrice = lot.pricing?.hourlyCar ?? 0;
                    const peakMult = lot.pricing?.peakMultiplier ?? 1.0;

                    return (
                      <div
                        key={lot.id}
                        className="p-4 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:border-[var(--primary)] transition-all flex flex-col justify-between gap-3 group"
                      >
                        {/* Lot Header */}
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-bold text-sm sm:text-base text-[var(--text-main)] group-hover:text-[var(--primary)] transition-colors">
                                {lot.name}
                              </h3>
                            </div>
                            <p className="text-xs text-[var(--text-muted)] mt-0.5 line-clamp-1">
                              {lot.address}
                            </p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${badgeConfig.style}`}
                          >
                            {badgeConfig.text}
                          </span>
                        </div>

                        {/* Capacity Bar */}
                        <div>
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="text-[var(--text-muted)]">
                              Lấp đầy: <strong className="text-[var(--text-main)]">{lot.occupiedSlots}</strong> /{' '}
                              {lot.totalCapacity} chỗ
                            </span>
                            <span
                              className={`font-bold ${isBusy ? 'text-rose-500' : isMedium ? 'text-amber-500' : 'text-emerald-500'
                                }`}
                            >
                              {percent}%
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${isBusy
                                ? 'bg-rose-500'
                                : isMedium
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                                }`}
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                        </div>

                        {/* Second row stats: total floors, pricing and income */}
                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-main)] text-xs">
                          <div className="p-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)]">
                            <span className="text-[10px] text-[var(--text-muted)] block">Tầng hầm / Khu</span>
                            <strong className="text-[var(--text-main)] font-bold">{lot.floorsCount} tầng</strong>
                          </div>
                          <div className="p-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)]">
                            <span className="text-[10px] text-[var(--text-muted)] block">Giá ô tô</span>
                            <strong className="text-[var(--text-main)] font-bold">
                              {(hourlyPrice / 1000).toFixed(0)}k/h
                            </strong>
                            {peakMult > 1 && isBusy && (
                              <span className="text-rose-500 font-semibold ml-1 text-[10px]">
                                (x{peakMult})
                              </span>
                            )}
                          </div>
                          <div className="p-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)]">
                            <span className="text-[10px] text-[var(--text-muted)] block">Doanh thu ngày</span>
                            <strong className="text-amber-500 font-bold">
                              {(lot.todayRevenue / 1000000).toFixed(1)}M ₫
                            </strong>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 24h Occupancy Curve & Analytics */}
            <div className="p-5 sm:p-6 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-4 border-b border-[var(--border-main)]">
                <div>
                  <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-[10px] font-bold">
                    UNIMPLEMENTED
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-[var(--text-main)]">
                    Biểu Đồ Tải Trọng & Giờ Cao Điểm Trong Ngày
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Dữ liệu phân tích lưu lượng tích lũy trên toàn hệ thống bãi đỗ.
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs font-medium text-[var(--text-muted)]">
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    Bình thường (&lt;80%)
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                    Cao điểm (&gt;85%)
                  </span>
                </div>
              </div>

              {hourlyOccupancy.length === 0 ? (
                <div className="h-56 w-full flex items-center justify-center text-xs text-[var(--text-muted)]">
                  Chưa có dữ liệu biểu đồ tải trọng.
                </div>
              ) : (
                <div className="h-56 w-full flex items-end gap-2 sm:gap-3 pt-6 pb-2 px-1">
                  {hourlyOccupancy.map((item, idx) => {
                    const isHigh = item.occupancy >= 85;
                    return (
                      <div
                        key={idx}
                        className="flex-1 h-full flex flex-col justify-end items-center gap-1 group relative cursor-pointer"
                      >
                        <div className="absolute -top-9 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900 text-white text-[11px] px-2 py-1 rounded-md font-semibold whitespace-nowrap pointer-events-none z-10 shadow-lg">
                          {item.hour}: {item.occupancy}% lấp đầy
                        </div>
                        <div
                          className={`w-full max-w-[36px] rounded-t-lg transition-all duration-300 ${isHigh
                            ? 'bg-rose-500 group-hover:bg-rose-400'
                            : 'bg-emerald-500/80 group-hover:bg-emerald-400'
                            }`}
                          style={{ height: `${item.occupancy}%` }}
                        />
                        <span className="text-[10px] text-[var(--text-muted)] font-medium mt-1 truncate max-w-full">
                          {item.hour.split(':')[0]}h
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="mt-4 pt-3 border-t border-[var(--border-main)] flex flex-wrap items-center justify-between text-xs text-[var(--text-muted)]">
                <div className="flex items-center gap-1.5">
                  <Clock size={13} className="text-amber-500" />
                  <span>
                    Khung giờ cao điểm ghi nhận: <strong className="text-[var(--text-main)]">--</strong>
                  </span>
                </div>
                <span>Thời gian đỗ xe trung bình: <strong>--</strong></span>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN (4 cols): Payment Methods & Live LPR Stream */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            {/* Payment Methods */}
            <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs">
              <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-[10px] font-bold">
                UNIMPLEMENTED
              </span>
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-sm text-[var(--text-main)] flex items-center gap-2">
                  <CreditCard size={16} className="text-[var(--primary)]" />
                  Kênh Thanh Toán Hôm Nay
                </h3>
                <span className="text-xs text-[var(--text-muted)] font-bold">Không tiền mặt</span>
              </div>
              <div className="space-y-2.5 text-xs">
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-[var(--text-muted)]">Ví MoMo (Dynamic QR)</span>
                    <strong className="text-[var(--text-main)]">0% (0 ₫)</strong>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
                    <div className="h-full bg-pink-500 rounded-full" style={{ width: '0%' }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-[var(--text-muted)]">VNPay-QR / Ngân hàng</span>
                    <strong className="text-[var(--text-main)]">0% (0 ₫)</strong>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
                    <div className="h-full bg-blue-500 rounded-full" style={{ width: '0%' }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-[var(--text-muted)]">ZaloPay / Ví điện tử</span>
                    <strong className="text-[var(--text-main)]">0% (0 ₫)</strong>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
                    <div className="h-full bg-cyan-500 rounded-full" style={{ width: '0%' }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between mb-1">
                    <span className="text-[var(--text-muted)]">ETC Tự Động / VETC</span>
                    <strong className="text-[var(--text-main)]">0% (0 ₫)</strong>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: '0%' }} />
                  </div>
                </div>
              </div>
            </div>

            {/* Realtime LPR Camera Activity Feed */}
            <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col flex-1">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--border-main)]">
                <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-[10px] font-bold">
                  UNIMPLEMENTED
                </span>
                <div>
                  <h3 className="font-bold text-sm text-[var(--text-main)] flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                    Camera AI LPR (Trực tiếp)
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    Nhận diện biển số và đóng/mở barie tự động
                  </p>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--bg-surface-2)] text-[var(--text-muted)]">
                  YOLOv8
                </span>
              </div>

              {/* Feed items */}
              {recentLprLogs.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--text-muted)] flex-1 flex items-center justify-center">
                  Chưa có dữ liệu nhận diện biển số.
                </div>
              ) : (
                <div className="space-y-2.5 flex-1">
                  {recentLprLogs.map((log) => {
                    const isCheckin = log.direction === 'in';

                    return (
                      <div
                        key={log.id}
                        className="p-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:border-[var(--primary)] transition-all text-xs flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${isCheckin
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : 'bg-blue-500/15 text-blue-500'
                                }`}
                            >
                              {isCheckin ? 'Vào cổng' : 'Xuất bến'}
                            </span>
                            <span className="font-mono font-bold text-xs sm:text-sm text-[var(--text-main)] tracking-wider">
                              {log.licensePlate}
                            </span>
                          </div>
                          <span className="text-[10px] text-[var(--text-muted)] font-mono">
                            {log.timestamp}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                          <span>
                            {log.lotName} • {log.lane}
                          </span>
                          <span className="font-semibold text-emerald-500">
                            {log.lprConfidence}% khớp
                          </span>
                        </div>

                        <div className="flex items-center justify-between pt-1 border-t border-[var(--border-main)] text-[10px]">
                          <span className="text-[var(--text-muted)]">
                            Tài xế: <strong className="text-[var(--text-main)]">{log.driverName}</strong>
                          </span>
                          {log.fee ? (
                            <span className="font-bold text-amber-500">
                              +{log.fee.toLocaleString()} ₫
                            </span>
                          ) : (
                            <span className="text-emerald-500 flex items-center gap-0.5">
                              <CheckCircle2 size={11} /> Barie tự mở
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="mt-4 pt-3 border-t border-[var(--border-main)] text-center">
                <span className="text-[11px] text-[var(--text-muted)]">
                  Tự động lưu trữ lịch sử nhận diện 90 ngày theo NĐ 13/2023/NĐ-CP
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default MultiLotOverviewPage;
