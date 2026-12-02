import React from 'react';
import {
  AMENITY_LABELS,
  formatOpeningHours,
  formatPercent,
  formatVnDateTime,
  type ManagedParkingLot,
} from '@/domain/entities/parking-lot-management.entity';
import { ActiveBadge, Card, LotStatusBadge } from './AdminUi';
import { formatPenaltySlotSummary } from './PenaltyAreaWarningBanner';

const StatCard: React.FC<{ label: string; value: React.ReactNode; color?: string }> = ({ label, value, color }) => (
  <Card className="p-4 flex flex-col gap-1">
    <span className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
      {color && <span className="w-2.5 h-2.5 rounded-full" style={{ background: color }} />}
      {label}
    </span>
    <span className="text-2xl font-bold">{value}</span>
  </Card>
);

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-4 py-2.5 border-b border-[var(--border-main)] last:border-b-0">
    <dt className="sm:w-48 shrink-0 text-xs font-semibold text-[var(--text-muted)]">{label}</dt>
    <dd className="text-sm text-[var(--text-main)] break-words">{children}</dd>
  </div>
);

const coordinates = (lat: number | null, lng: number | null) =>
  lat == null || lng == null ? (
    '—'
  ) : (
    <a
      href={`https://www.google.com/maps?q=${lat},${lng}`}
      target="_blank"
      rel="noreferrer"
      className="text-[var(--primary)] hover:underline"
    >
      {lat}, {lng}
    </a>
  );

/** Tab "Thông tin": thông tin bãi + thống kê chỗ (tính từ các ô đỗ). */
export const LotInfoTab: React.FC<{ lot: ManagedParkingLot }> = ({ lot }) => {
  const { slots } = lot;
  const penaltySummary = formatPenaltySlotSummary(lot.penaltySlotCount, lot.availablePenaltySlotCount);

  return (
    <div className="slot-status-palette flex flex-col gap-5">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard label="Tổng chỗ" value={slots.total} />
        <StatCard label="Còn trống" value={slots.available} color="var(--status-avail)" />
        <StatCard label="Đã đặt trước" value={slots.reserved} color="var(--status-res)" />
        <StatCard label="Đang đỗ" value={slots.occupied} color="var(--status-occ)" />
        <StatCard label="Bảo trì" value={slots.maintenance} color="var(--status-maint)" />
        <StatCard
          label="Tỷ lệ lấp đầy"
          value={
            <div className="flex flex-col gap-1.5">
              <span>{formatPercent(slots.occupancyRate)}</span>
              <div className="h-1.5 rounded-full bg-[var(--bg-surface-2)] overflow-hidden" aria-hidden>
                <div className="h-full bg-[var(--primary)]" style={{ width: `${Math.min(100, slots.occupancyRate)}%` }} />
              </div>
            </div>
          }
        />
      </div>

      <Card className="p-5">
        <dl>
          <Row label="Trạng thái">
            <div className="flex flex-wrap items-center gap-2">
              <LotStatusBadge status={lot.status} />
              <ActiveBadge isActive={lot.isActive} />
              {lot.statusReason && <span className="text-xs text-[var(--text-muted)]">Lý do: {lot.statusReason}</span>}
            </div>
          </Row>
          <Row label="Địa chỉ">{lot.address}</Row>
          <Row label="Mô tả">{lot.description || '—'}</Row>
          <Row label="Tọa độ">{coordinates(lot.latitude, lot.longitude)}</Row>
          <Row label="Cổng vào">{coordinates(lot.entranceLatitude, lot.entranceLongitude)}</Row>
          <Row label="Giờ hoạt động">{formatOpeningHours(lot)}</Row>
          <Row label="Điện thoại">{lot.contactPhone || '—'}</Row>
          <Row label="Số tầng">{lot.totalFloors}</Row>
          {penaltySummary && (
            <Row label="Khu vực phạt">
              <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--status-penalty)]" aria-hidden="true" />
                <span>{penaltySummary}</span>
              </span>
            </Row>
          )}
          <Row label="Giới hạn chiều cao">{lot.heightLimitMeters != null ? `${lot.heightLimitMeters.toLocaleString('vi-VN')} m` : '—'}</Row>
          <Row label="Mái che">{lot.isCovered ? 'Có' : 'Không'}</Row>
          <Row label="Tiện ích">{lot.amenities.length ? lot.amenities.map((a) => AMENITY_LABELS[a] ?? a).join(', ') : '—'}</Row>
          <Row label="Bán kính tìm kiếm">{lot.searchRadiusMeters.toLocaleString('vi-VN')} m</Row>
          <Row label="Loại xe">{lot.supportedVehicleTypes.includes('Car') ? 'Ô tô' : lot.supportedVehicleTypes.join(', ')}</Row>
          <Row label="Ngày tạo">{formatVnDateTime(lot.createdAt)}</Row>
          <Row label="Cập nhật lần cuối">{formatVnDateTime(lot.updatedAt)}</Row>
        </dl>
      </Card>
    </div>
  );
};

export default LotInfoTab;
