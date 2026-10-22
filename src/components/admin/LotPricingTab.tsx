import React, { useState } from 'react';
import {
  formatMinutes,
  formatVnd,
  formatVnDateTime,
  type LotPricing,
  type PricingFormValues,
} from '@/domain/entities/parking-lot-management.entity';
import { parkingLotAdminService } from '@/services/api/parking-lot.service';
import { Card, Notice, PrimaryButton, Spinner } from './AdminUi';
import { useApiQuery } from './adminHelpers';
import PricingFormModal from './PricingFormModal';

const fetchPricing = (lotId: string) => parkingLotAdminService.getPricing(lotId);
const fetchHistory = (lotId: string) => parkingLotAdminService.getPricingHistory(lotId);

const multiplier = (value: number) => `×${value.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}`;

const VersionBadge: React.FC<{ p: LotPricing }> = ({ p }) =>
  p.isCurrent ? (
    <span className="px-2 py-0.5 rounded-full text-xs font-bold border bg-emerald-500/10 text-emerald-500 border-emerald-500/30">Đang áp dụng</span>
  ) : p.isScheduled ? (
    <span className="px-2 py-0.5 rounded-full text-xs font-bold border bg-sky-500/10 text-sky-500 border-sky-500/30">Hẹn giờ</span>
  ) : (
    <span className="px-2 py-0.5 rounded-full text-xs font-bold border bg-slate-500/10 text-slate-400 border-slate-500/30">Hết hiệu lực</span>
  );

const PriceRow: React.FC<{ label: string; value: string; note?: string }> = ({ label, value, note }) => (
  <div className="flex items-start justify-between gap-4 py-2.5 border-b border-[var(--border-main)] last:border-b-0">
    <div>
      <div className="text-sm">{label}</div>
      {note && <div className="text-[11px] text-[var(--text-muted)]">{note}</div>}
    </div>
    <div className="text-sm font-bold whitespace-nowrap">{value}</div>
  </div>
);

interface LotPricingTabProps {
  lotId: string;
  canManage: boolean;
}

/** Tab "Bảng giá": bảng giá đang áp dụng, đổi giá (Admin), lịch sử phiên bản (Admin). */
export const LotPricingTab: React.FC<LotPricingTabProps> = ({ lotId, canManage }) => {
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const current = useApiQuery([lotId], fetchPricing, version, 'Không tải được bảng giá.');
  // Lịch sử chỉ Admin xem được (backend trả 403 với Manager)
  const history = useApiQuery(canManage ? [lotId] : null, fetchHistory, version, 'Không tải được lịch sử bảng giá.');

  const p = current.data;

  const handleSubmit = async (values: PricingFormValues) => {
    const created = await parkingLotAdminService.updatePricing(lotId, values);
    setEditing(false);
    setNotice(
      created.isScheduled
        ? `Đã tạo phiên bản ${created.version}, áp dụng từ ${formatVnDateTime(created.effectiveFrom)}.`
        : `Đã tạo phiên bản ${created.version}, áp dụng ngay.`
    );
    setVersion((v) => v + 1);
  };

  if (current.loading && !p) return <Spinner />;

  return (
    <div className="flex flex-col gap-4">
      {notice && <Notice type="success" text={notice} onClose={() => setNotice(null)} />}
      {current.error && <Notice type="error" text={current.error} />}

      {p && (
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
            <div>
              <h3 className="font-bold flex items-center gap-2">
                Bảng giá đang áp dụng <span className="text-xs font-semibold text-[var(--text-muted)]">· phiên bản {p.version}</span>
              </h3>
              <p className="text-xs text-[var(--text-muted)]">Áp dụng từ {formatVnDateTime(p.effectiveFrom)} (giờ Việt Nam)</p>
            </div>
            {canManage && (
              <PrimaryButton onClick={() => setEditing(true)}>
                <span className="material-symbols-outlined text-[18px]">price_change</span>Đổi giá
              </PrimaryButton>
            )}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-10" data-testid="current-pricing">
            <div>
              <PriceRow label="Thời gian miễn phí" value={formatMinutes(p.graceMinutes)} note="Đỗ ngắn hơn thì không tính tiền" />
              <PriceRow label={`Block đầu (${formatMinutes(p.firstBlockMinutes)})`} value={formatVnd(p.firstBlockPrice)} />
              <PriceRow label="Mỗi giờ tiếp theo" value={formatVnd(p.hourlyPrice)} note={`Làm tròn theo ${formatMinutes(p.roundingMinutes)}`} />
              <PriceRow label="Đỗ quá 24 giờ" value={`${formatVnd(p.extendedBlockPrice)} / ${formatMinutes(p.extendedBlockMinutes)}`} />
            </div>
            <div>
              <PriceRow label="Phí qua đêm" value={formatVnd(p.overnightFee)} note={`${p.overnightStart} – ${p.overnightEnd} (giờ Việt Nam)`} />
              <PriceRow label="Vé tháng" value={formatVnd(p.monthlyFee)} />
              <PriceRow label="Hệ số giá động tối đa" value={multiplier(p.maxDynamicMultiplier)} note="Theo BR-PAY-05, không vượt ×1,5" />
            </div>
          </div>
        </Card>
      )}

      {canManage && (
        <Card className="overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--border-main)]">
            <h3 className="font-bold">Lịch sử phiên bản</h3>
            <p className="text-xs text-[var(--text-muted)]">Mới nhất trước. Phiên bản cũ không bị sửa hay xóa.</p>
          </div>
          {history.error && <div className="p-4"><Notice type="error" text={history.error} /></div>}
          {history.loading && !history.data && <Spinner />}
          {history.data && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm" aria-label="Lịch sử bảng giá">
                <thead className="bg-[var(--bg-surface-2)] text-xs text-[var(--text-muted)] uppercase">
                  <tr>
                    <th className="text-left px-4 py-3">Phiên bản</th>
                    <th className="text-left px-4 py-3">Áp dụng từ</th>
                    <th className="text-left px-4 py-3">Trạng thái</th>
                    <th className="text-right px-4 py-3">Block đầu</th>
                    <th className="text-right px-4 py-3">Mỗi giờ</th>
                    <th className="text-right px-4 py-3">Qua đêm</th>
                    <th className="text-right px-4 py-3">Vé tháng</th>
                    <th className="text-left px-4 py-3">Tạo lúc</th>
                  </tr>
                </thead>
                <tbody>
                  {history.data.map((v) => (
                    <tr key={v.id} className="border-t border-[var(--border-main)]" data-testid={`pricing-version-${v.version}`}>
                      <td className="px-4 py-3 font-bold">v{v.version}</td>
                      <td className="px-4 py-3">{formatVnDateTime(v.effectiveFrom)}</td>
                      <td className="px-4 py-3"><VersionBadge p={v} /></td>
                      <td className="px-4 py-3 text-right">{formatVnd(v.firstBlockPrice)}</td>
                      <td className="px-4 py-3 text-right">{formatVnd(v.hourlyPrice)}</td>
                      <td className="px-4 py-3 text-right">{formatVnd(v.overnightFee)}</td>
                      <td className="px-4 py-3 text-right">{formatVnd(v.monthlyFee)}</td>
                      <td className="px-4 py-3">{formatVnDateTime(v.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {editing && <PricingFormModal current={p} onClose={() => setEditing(false)} onSubmit={handleSubmit} />}
    </div>
  );
};

export default LotPricingTab;
