import React from 'react';
import { Clock, Layers, Tag } from 'lucide-react';
import { Card } from '@/components/admin/AdminUi';
import { formatPenaltySlotSummary } from '@/components/admin/PenaltyAreaWarningBanner';
import { formatNumber, formatVnd } from '@/components/manager/dashboardData';
import type { AdminParkingLot } from '@/domain/entities';

export interface LotOverviewStripProps {
  lot: AdminParkingLot;
  hourlyPrice: number | null;
  operatingHoursLabel?: string | null;
}

/** Thanh tổng quan sức chứa, phân bổ trạng thái chỗ đỗ và thông số nhanh của bãi đỗ duy nhất của Manager. */
export const LotOverviewStrip: React.FC<LotOverviewStripProps> = ({
  lot,
  hourlyPrice,
  operatingHoursLabel,
}) => {
  const unavailable = lot.unavailableSlots ?? 0;
  const total = Math.max(
    lot.totalCapacity,
    lot.availableSlots + lot.occupiedSlots + lot.reservedSlots + lot.maintenanceSlots + unavailable
  );
  const used = lot.occupiedSlots + lot.reservedSlots;
  const fillPercent = total > 0 ? Math.round((used / total) * 100) : 0;
  const penaltySummary = formatPenaltySlotSummary(lot.penaltySlotCount, lot.availablePenaltySlotCount);

  const segments = [
    { key: 'occupied', label: 'Đang đỗ', value: lot.occupiedSlots, bgClass: 'bg-[var(--status-occ)]', textClass: 'text-[var(--danger-text)]' },
    { key: 'reserved', label: 'Đặt trước', value: lot.reservedSlots, bgClass: 'bg-[var(--status-res)]', textClass: 'text-[var(--status-res-text)]' },
    { key: 'available', label: 'Trống', value: lot.availableSlots, bgClass: 'bg-[var(--status-avail)]', textClass: 'text-[var(--status-avail-text)]' },
    { key: 'maintenance', label: 'Bảo trì', value: lot.maintenanceSlots, bgClass: 'bg-[var(--status-maint)]', textClass: 'text-[var(--text-muted)]' },
    { key: 'unavailable', label: 'Tạm khóa', value: unavailable, bgClass: 'bg-[var(--status-unavail)]', textClass: 'text-[var(--text-muted)]' },
  ];

  const statTiles = [
    { key: 'available', label: 'Trống', value: lot.availableSlots, dotClass: 'bg-[var(--status-avail)]', textClass: 'text-[var(--status-avail-text)]' },
    { key: 'occupied', label: 'Đang đỗ', value: lot.occupiedSlots, dotClass: 'bg-[var(--status-occ)]', textClass: 'text-[var(--danger-text)]' },
    { key: 'reserved', label: 'Đặt trước', value: lot.reservedSlots, dotClass: 'bg-[var(--status-res)]', textClass: 'text-[var(--status-res-text)]' },
    { key: 'maintenance', label: 'Bảo trì', value: lot.maintenanceSlots, dotClass: 'bg-[var(--status-maint)]', textClass: 'text-[var(--text-main)]' },
    { key: 'unavailable', label: 'Tạm khóa', value: unavailable, dotClass: 'bg-[var(--status-unavail)]', textClass: 'text-[var(--text-muted)]' },
  ];

  return (
    <Card className="p-4 sm:p-5 flex flex-col gap-4 slot-status-palette">
      {/* Top Row: Capacity headline + Metadata badges */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-sm font-bold text-[var(--text-main)]">Tình trạng sức chứa toàn bãi</span>
          <span className="text-xs text-[var(--text-muted)] tabular-nums">
            <strong className="text-sm font-bold text-[var(--text-main)]">{formatNumber(used)}</strong> /{' '}
            {formatNumber(total)} chỗ đang sử dụng hoặc đặt trước
          </span>
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] tabular-nums">
            {fillPercent}% lấp đầy
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] font-semibold tabular-nums">
            <Layers size={13} className="text-[var(--primary)]" aria-hidden="true" />
            <span>{lot.floorsCount > 0 ? `${lot.floorsCount} tầng` : '1 mặt bằng'}</span>
          </span>
          {hourlyPrice !== null && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] font-semibold tabular-nums">
              <Tag size={13} className="text-[var(--primary)]" aria-hidden="true" />
              <span>{formatVnd(hourlyPrice)}/giờ</span>
            </span>
          )}
          {operatingHoursLabel && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] font-semibold tabular-nums">
              <Clock size={13} className="text-[var(--primary)]" aria-hidden="true" />
              <span>{operatingHoursLabel}</span>
            </span>
          )}
          {penaltySummary && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--status-penalty)] text-[var(--status-penalty-text)] font-semibold tabular-nums">
              <span className="w-2 h-2 rounded-full bg-[var(--status-penalty)]" aria-hidden="true" />
              <span>{penaltySummary}</span>
            </span>
          )}
        </div>
      </div>

      {/* Segmented Capacity Bar */}
      <div
        className="w-full h-2.5 rounded-full bg-[var(--bg-surface-2)] overflow-hidden flex"
        role="img"
        aria-label={`Tỉ lệ lấp đầy ${fillPercent}%, ${lot.availableSlots} chỗ trống`}
      >
        {total > 0 &&
          segments.map((seg) =>
            seg.value > 0 ? (
              <div
                key={seg.key}
                className={`${seg.bgClass} h-full transition-all duration-300`}
                style={{ width: `${(seg.value / total) * 100}%` }}
                title={`${seg.label}: ${seg.value} chỗ`}
              />
            ) : null
          )}
      </div>

      {/* 5-Column Status Breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {statTiles.map((tile) => (
          <div
            key={tile.key}
            className="px-3 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${tile.dotClass}`} />
              <span className="text-xs font-medium text-[var(--text-muted)] truncate">{tile.label}</span>
            </div>
            <strong className={`text-sm font-bold tabular-nums shrink-0 ${tile.textClass}`}>
              {formatNumber(tile.value)}
            </strong>
          </div>
        ))}
      </div>
    </Card>
  );
};

export default LotOverviewStrip;
