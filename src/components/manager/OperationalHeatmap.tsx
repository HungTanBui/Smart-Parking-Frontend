import React, { useMemo, useState } from 'react';
import { Flame, Grid3X3, Layers, Zap, ArrowUpDown } from 'lucide-react';
import { Card } from '@/components/admin/AdminUi';
import type { LotDashboard, SlotHeatmapItem, WeekdayHeatmapRow } from '@/domain/entities/lot-dashboard.entity';
import {
  WEEKDAY_FULL_LABELS,
  WEEKDAY_SHORT_LABELS,
  formatHourRange,
  formatNumber,
  formatPercent,
  heatLevel,
  topHeatmapPeaks,
} from '@/components/manager/dashboardData';
import type { VizColors } from '@/components/manager/vizColors';

type HeatmapTab = 'time' | 'spatial';
type SpatialMode = 'live' | 'activity';

interface OperationalHeatmapProps {
  dashboard: LotDashboard;
  colors: VizColors;
  loading?: boolean;
}

const SLOT_STATUS_LABELS: Record<string, string> = {
  Occupied: 'Đang đỗ',
  Reserved: 'Đặt trước',
  Available: 'Trống',
  Maintenance: 'Bảo trì',
  Unavailable: 'Tạm khóa',
};

const slotStatusColor = (status: string, colors: VizColors): string => {
  switch (status) {
    case 'Occupied':
      return colors.occupied;
    case 'Reserved':
      return colors.reserved;
    case 'Available':
      return colors.available;
    case 'Maintenance':
      return colors.maintenance;
    default:
      return colors.unavailable;
  }
};

const HEAT_LABELS = ['0', 'Thấp', 'Trung bình', 'Cao', 'Rất nóng'] as const;

const HeatScaleLegend: React.FC<{ colors: VizColors }> = ({ colors }) => (
  <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]" aria-label="Thang mật độ nhiệt">
    <span>Ít</span>
    <div className="flex items-center gap-1">
      {colors.heatScale.map((bg, idx) => (
        <span
          key={HEAT_LABELS[idx]}
          title={HEAT_LABELS[idx]}
          className="w-3.5 h-3.5 rounded-sm border border-[var(--border-main)]"
          style={{ backgroundColor: bg }}
        />
      ))}
    </div>
    <span>Nóng</span>
  </div>
);

/**
 * Bản đồ nhiệt vận hành bãi đỗ với 2 góc nhìn:
 * 1) Thời gian (Thứ × 24 khung giờ VN, fallback sang dải 24h nếu chưa có ma trận tuần)
 * 2) Không gian (Khu vực & lưới Ô đỗ theo tầng ở chế độ Live hoặc Tần suất trong kỳ).
 */
export const OperationalHeatmap: React.FC<OperationalHeatmapProps> = ({ dashboard, colors, loading = false }) => {
  const [tab, setTab] = useState<HeatmapTab>('time');
  const [spatialMode, setSpatialMode] = useState<SpatialMode>('live');
  const [selectedFloorId, setSelectedFloorId] = useState<string>('');
  const [hoveredTime, setHoveredTime] = useState<{ dayLabel: string; hour: number; value: number } | null>(null);
  const [hoveredSlot, setHoveredSlot] = useState<SlotHeatmapItem | null>(null);

  const heatmap = dashboard.heatmap ?? null;
  const weekdayRows: WeekdayHeatmapRow[] = useMemo(() => heatmap?.weekdayHourly ?? [], [heatmap]);
  const hasWeekdayMatrix = weekdayRows.length > 0;

  const maxTimeCheckIns = useMemo(() => {
    if (hasWeekdayMatrix) {
      return weekdayRows.reduce((m, row) => Math.max(m, ...row.hourlyCheckIns), 0);
    }
    return dashboard.hourly.reduce((m, h) => Math.max(m, h.checkIns), 0);
  }, [dashboard.hourly, hasWeekdayMatrix, weekdayRows]);

  const topPeaks = useMemo(() => (hasWeekdayMatrix ? topHeatmapPeaks(weekdayRows, 3) : []), [hasWeekdayMatrix, weekdayRows]);

  const activeFloor = useMemo(() => {
    if (dashboard.floors.length === 0) return null;
    return dashboard.floors.find((f) => f.floorId === selectedFloorId) ?? dashboard.floors[0];
  }, [dashboard.floors, selectedFloorId]);

  const floorZones = useMemo(() => {
    if (!heatmap || !activeFloor) return [];
    return heatmap.zones.filter((z) => z.floorId === activeFloor.floorId);
  }, [activeFloor, heatmap]);

  const floorSlots = useMemo(() => {
    if (!heatmap || !activeFloor) return [];
    return heatmap.slots.filter((s) => s.floorId === activeFloor.floorId);
  }, [activeFloor, heatmap]);

  const maxZoneCheckIns = useMemo(() => floorZones.reduce((m, z) => Math.max(m, z.checkIns), 0), [floorZones]);
  const maxSlotCheckIns = useMemo(() => floorSlots.reduce((m, s) => Math.max(m, s.checkIns), 0), [floorSlots]);

  return (
    <Card className="p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--border-main)]">
        <div className="flex items-center gap-2.5">
          <span
            className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <Flame size={17} />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-bold">Bản đồ nhiệt vận hành</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Nhận diện khung giờ cao điểm theo tuần và điểm nóng sử dụng theo khu vực / ô đỗ.
            </p>
          </div>
        </div>

        <div
          className="inline-flex p-0.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-main)] self-start sm:self-auto"
          role="tablist"
          aria-label="Chế độ bản đồ nhiệt"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'time'}
            onClick={() => setTab('time')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
              tab === 'time'
                ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-2xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            <Flame size={13} aria-hidden="true" />
            Khung giờ × Thứ
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'spatial'}
            onClick={() => setTab('spatial')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
              tab === 'spatial'
                ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-2xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            <Grid3X3 size={13} aria-hidden="true" />
            Khu vực & Ô đỗ
          </button>
        </div>
      </div>

      <div className={`${loading ? 'opacity-65' : 'opacity-100'} transition-opacity`}>
        {tab === 'time' ? (
          <div className="flex flex-col gap-3" role="tabpanel" aria-label="Bản đồ nhiệt Khung giờ theo Thứ">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[var(--text-muted)]">
                {hoveredTime ? (
                  <span>
                    <strong className="text-[var(--text-main)]">{hoveredTime.dayLabel}</strong> ·{' '}
                    {formatHourRange(hoveredTime.hour)}:{' '}
                    <strong className="text-[var(--primary)] tabular-nums">
                      {formatNumber(hoveredTime.value)} lượt vào
                    </strong>{' '}
                    ({maxTimeCheckIns > 0 ? Math.round((hoveredTime.value / maxTimeCheckIns) * 100) : 0}% so với đỉnh)
                  </span>
                ) : maxTimeCheckIns === 0 ? (
                  <span>Chưa có lượt xe vào nào được ghi nhận trong kỳ thống kê này.</span>
                ) : (
                  <span>Di chuột hoặc chọn vào từng ô để xem mật độ xe vào theo giờ Việt Nam (UTC+7).</span>
                )}
              </div>
              <HeatScaleLegend colors={colors} />
            </div>

            {hasWeekdayMatrix ? (
              <div className="overflow-x-auto pb-1">
                <div className="min-w-[640px] flex flex-col gap-1" role="img" aria-label="Bản đồ nhiệt lượt xe vào theo Thứ và Giờ">
                  <div className="grid grid-cols-[44px_repeat(24,minmax(0,1fr))] gap-1 text-[10px] text-[var(--text-muted)] tabular-nums mb-0.5">
                    <span />
                    {Array.from({ length: 24 }, (_, hour) => (
                      <span key={hour} className="text-center font-medium">
                        {hour % 2 === 0 ? String(hour).padStart(2, '0') : ''}
                      </span>
                    ))}
                  </div>
                  {weekdayRows.map((row) => {
                    const shortLabel = WEEKDAY_SHORT_LABELS[row.dayOfWeek] ?? `T${row.dayOfWeek + 2}`;
                    const fullLabel = WEEKDAY_FULL_LABELS[row.dayOfWeek] ?? shortLabel;
                    return (
                      <div key={row.dayOfWeek} className="grid grid-cols-[44px_repeat(24,minmax(0,1fr))] gap-1 items-center">
                        <span className="text-xs font-semibold text-[var(--text-muted)] pr-1">{shortLabel}</span>
                        {Array.from({ length: 24 }, (_, hour) => {
                          const val = row.hourlyCheckIns[hour] ?? 0;
                          const lvl = heatLevel(val, maxTimeCheckIns);
                          return (
                            <button
                              key={hour}
                              type="button"
                              aria-label={`${fullLabel} ${formatHourRange(hour)}: ${formatNumber(val)} lượt vào`}
                              title={`${fullLabel} ${formatHourRange(hour)} · ${formatNumber(val)} lượt vào`}
                              onMouseEnter={() => setHoveredTime({ dayLabel: fullLabel, hour, value: val })}
                              onFocus={() => setHoveredTime({ dayLabel: fullLabel, hour, value: val })}
                              onMouseLeave={() => setHoveredTime(null)}
                              onBlur={() => setHoveredTime(null)}
                              className="h-6 rounded-sm border border-[var(--border-main)]/60 transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-[var(--primary)] cursor-pointer text-[10px] font-semibold tabular-nums flex items-center justify-center"
                              style={{
                                backgroundColor: colors.heatScale[lvl],
                                color: lvl >= 3 ? '#ffffff' : 'var(--text-muted)',
                              }}
                            >
                              {val > 0 ? val : ''}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="overflow-x-auto pb-1">
                <div className="min-w-[560px] grid grid-cols-12 sm:grid-cols-24 gap-1" role="img" aria-label="Bản đồ nhiệt 24 giờ theo lượt vào">
                  {dashboard.hourly.map((h) => {
                    const lvl = heatLevel(h.checkIns, maxTimeCheckIns);
                    return (
                      <button
                        key={h.hour}
                        type="button"
                        aria-label={`Khung ${formatHourRange(h.hour)}: ${formatNumber(h.checkIns)} lượt vào`}
                        onMouseEnter={() => setHoveredTime({ dayLabel: 'Cả kỳ', hour: h.hour, value: h.checkIns })}
                        onFocus={() => setHoveredTime({ dayLabel: 'Cả kỳ', hour: h.hour, value: h.checkIns })}
                        onMouseLeave={() => setHoveredTime(null)}
                        className="h-9 rounded-md border border-[var(--border-main)] flex flex-col items-center justify-center text-[10px] font-semibold tabular-nums cursor-pointer"
                        style={{
                          backgroundColor: colors.heatScale[lvl],
                          color: lvl >= 3 ? '#ffffff' : 'var(--text-main)',
                        }}
                      >
                        <span>{String(h.hour).padStart(2, '0')}h</span>
                        <span className="opacity-80">{h.checkIns}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {topPeaks.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span className="text-[var(--text-muted)] font-medium">Khung giờ nóng nhất:</span>
                {topPeaks.map((p) => (
                  <span
                    key={`${p.dayOfWeek}-${p.hour}`}
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] font-semibold tabular-nums"
                  >
                    {p.dayLabel} {String(p.hour).padStart(2, '0')}h ({formatNumber(p.checkIns)} lượt)
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-4" role="tabpanel" aria-label="Bản đồ nhiệt Khu vực và Ô đỗ">
            {dashboard.floors.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">Bãi đỗ chưa có tầng hoặc ô đỗ nào.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Chọn tầng xem bản đồ nhiệt">
                    <Layers size={14} className="text-[var(--text-muted)] mr-1" aria-hidden="true" />
                    {dashboard.floors.map((floor) => {
                      const isActive = activeFloor?.floorId === floor.floorId;
                      return (
                        <button
                          key={floor.floorId}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => {
                            setSelectedFloorId(floor.floorId);
                            setHoveredSlot(null);
                          }}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-[var(--primary)] text-[var(--on-primary)] border-[var(--primary)]'
                              : 'bg-[var(--bg-surface-2)] text-[var(--text-main)] border-[var(--border-main)] hover:border-[var(--primary)]/50'
                          }`}
                        >
                          {floor.name} ({formatNumber(floor.total)} ô)
                        </button>
                      );
                    })}
                  </div>

                  <div className="inline-flex p-0.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-main)]" role="group" aria-label="Chế độ màu không gian">
                    <button
                      type="button"
                      aria-pressed={spatialMode === 'live'}
                      onClick={() => setSpatialMode('live')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                        spatialMode === 'live'
                          ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-2xs'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      Tức thời (Live)
                    </button>
                    <button
                      type="button"
                      aria-pressed={spatialMode === 'activity'}
                      onClick={() => setSpatialMode('activity')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                        spatialMode === 'activity'
                          ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-2xs'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                    >
                      Tần suất trong kỳ
                    </button>
                  </div>
                </div>

                {!heatmap || floorSlots.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-[var(--border-main)] text-center text-xs text-[var(--text-muted)]">
                    {activeFloor
                      ? `${activeFloor.name} hiện đạt ${formatPercent(activeFloor.occupancyRate)} lấp đầy (${formatNumber(activeFloor.occupied + activeFloor.reserved)}/${formatNumber(activeFloor.total)} ô). Chưa có chi tiết ô đỗ từ máy chủ.`
                      : 'Chưa có dữ liệu vị trí chi tiết.'}
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {floorZones.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        {floorZones.map((zone) => {
                          const lvl =
                            spatialMode === 'live'
                              ? heatLevel(zone.occupancyRate, 100)
                              : heatLevel(zone.checkIns, maxZoneCheckIns);
                          return (
                            <div
                              key={zone.zoneId}
                              className="p-3 rounded-xl border border-[var(--border-main)] flex items-center justify-between gap-2"
                              style={{ backgroundColor: colors.heatScale[lvl] }}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold truncate" style={{ color: lvl >= 3 ? '#ffffff' : 'var(--text-main)' }}>
                                  {zone.zoneName} ({zone.zoneCode})
                                </div>
                                <div className="text-[11px] tabular-nums" style={{ color: lvl >= 3 ? 'rgba(255,255,255,0.88)' : 'var(--text-muted)' }}>
                                  {formatNumber(zone.occupied + zone.reserved)}/{formatNumber(zone.total)} đang dùng · {formatNumber(zone.checkIns)} lượt
                                </div>
                              </div>
                              <span
                                className="text-sm font-bold tabular-nums shrink-0"
                                style={{ color: lvl >= 3 ? '#ffffff' : 'var(--text-main)' }}
                              >
                                {spatialMode === 'live' ? formatPercent(zone.occupancyRate) : `${formatNumber(zone.checkIns)} lượt`}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                      <div>
                        {hoveredSlot ? (
                          <span>
                            Ô <strong className="text-[var(--text-main)]">{hoveredSlot.slotCode}</strong> ·{' '}
                            <strong>{SLOT_STATUS_LABELS[hoveredSlot.status] ?? hoveredSlot.status}</strong> ·{' '}
                            <strong className="text-[var(--primary)] tabular-nums">{formatNumber(hoveredSlot.checkIns)} lượt vào</strong>
                            {hoveredSlot.slotType === 'EV' ? ' · Sạc điện EV' : ''}
                            {hoveredSlot.isNearElevator ? ' · Gần thang máy' : ''}
                          </span>
                        ) : (
                          <span>Lưới nhiệt từng ô đỗ trên {activeFloor?.name} (di chuột để xem chi tiết).</span>
                        )}
                      </div>
                      {spatialMode === 'activity' && <HeatScaleLegend colors={colors} />}
                    </div>

                    <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2" role="img" aria-label={`Bản đồ nhiệt ô đỗ ${activeFloor?.name ?? ''}`}>
                      {floorSlots.map((slot) => {
                        const lvl = heatLevel(slot.checkIns, maxSlotCheckIns);
                        const bgColor = spatialMode === 'live' ? slotStatusColor(slot.status, colors) : colors.heatScale[lvl];
                        const useLightText = spatialMode === 'live' || lvl >= 3;
                        return (
                          <button
                            key={slot.slotId}
                            type="button"
                            onMouseEnter={() => setHoveredSlot(slot)}
                            onFocus={() => setHoveredSlot(slot)}
                            onMouseLeave={() => setHoveredSlot(null)}
                            aria-label={`Ô ${slot.slotCode}, ${SLOT_STATUS_LABELS[slot.status] ?? slot.status}, ${formatNumber(slot.checkIns)} lượt vào`}
                            className="p-2 rounded-lg border border-[var(--border-main)]/70 flex flex-col items-start justify-between gap-1 text-left cursor-pointer transition-transform hover:scale-[1.03] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                            style={{
                              backgroundColor: bgColor,
                              color: useLightText ? '#ffffff' : 'var(--text-main)',
                            }}
                          >
                            <div className="w-full flex items-center justify-between gap-1">
                              <span className="text-[11px] font-bold truncate">{slot.slotCode}</span>
                              <span className="inline-flex items-center gap-0.5 shrink-0">
                                {slot.slotType === 'EV' && <Zap size={10} aria-label="EV" />}
                                {slot.isNearElevator && <ArrowUpDown size={10} aria-label="Gần thang máy" />}
                              </span>
                            </div>
                            <span className="text-[10px] opacity-90 tabular-nums">
                              {spatialMode === 'live' ? (SLOT_STATUS_LABELS[slot.status] ?? slot.status) : `${formatNumber(slot.checkIns)} lượt`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </Card>
  );
};

export default OperationalHeatmap;
