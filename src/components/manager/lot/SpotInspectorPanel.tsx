import React from 'react';
import {
  Camera,
  Car,
  Check,
  CheckCircle2,
  Clock,
  EyeOff,
  Layers,
  MousePointerClick,
  Radio,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  Sliders,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { Card, PrimaryButton } from '@/components/admin/AdminUi';
import type { LayoutGridSpot } from '@/domain/entities';
import { resolveSpotOccupancy, resolveSpotOperationalState } from './lotSpotMapper';

export interface SpotInspectorPanelProps {
  inspectorTab: 'single' | 'batch';
  onChangeTab: (tab: 'single' | 'batch') => void;
  spots: LayoutGridSpot[];
  selectedSpot: LayoutGridSpot | null;
  activeFloorName: string;
  readOnly?: boolean;

  // Single edit
  hasUnsavedSingleChanges: boolean;
  onUpdateSelectedSpot: (updates: Partial<LayoutGridSpot>) => void;
  onUpdateLotState: (newState: 'available' | 'maintenance' | 'unavailable') => void;
  onSimulateSafetySwitchRelease: () => void;
  onRevertSingleSpot: () => void;
  onSaveSingleSpot: () => void;

  // Batch edit
  batchSelectedSpotIds: string[];
  onChangeBatchSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  batchSearchQuery: string;
  onChangeBatchSearchQuery: (q: string) => void;
  batchVehicleType: LayoutGridSpot['type'] | 'keep';
  onChangeBatchVehicleType: React.Dispatch<React.SetStateAction<LayoutGridSpot['type'] | 'keep'>>;
  batchLotState: 'available' | 'maintenance' | 'unavailable' | 'keep';
  onChangeBatchLotState: React.Dispatch<
    React.SetStateAction<'available' | 'maintenance' | 'unavailable' | 'keep'>
  >;
  batchPenaltySlot?: 'keep' | 'penalty' | 'normal';
  onChangeBatchPenaltySlot?: React.Dispatch<React.SetStateAction<'keep' | 'penalty' | 'normal'>>;
  hasUnsavedBatchChanges: boolean;
  onSelectAllFloorSpots: () => void;
  onRevertBatchChanges: () => void;
  onApplyBatchEdit: () => void;
}

const VEHICLE_TYPE_OPTIONS: Array<{
  value: LayoutGridSpot['type'];
  label: string;
  sublabel: string;
  Icon: typeof Car;
}> = [
  { value: 'car', label: 'Ô tô Tiêu chuẩn', sublabel: 'Standard', Icon: Car },
  { value: 'ev', label: 'Xe điện có trạm sạc', sublabel: 'EV Charging', Icon: Zap },
];

const inputClass =
  'w-full px-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs font-semibold ' +
  '![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] placeholder:text-[var(--text-muted)] ' +
  'focus:outline-none focus:border-[var(--primary)] disabled:opacity-60';

/** Bảng thanh tra & chỉnh sửa chi tiết ô đỗ (đơn lẻ hoặc hàng loạt) bên cạnh sơ đồ mặt bằng. */
export const SpotInspectorPanel: React.FC<SpotInspectorPanelProps> = ({
  inspectorTab,
  onChangeTab,
  spots,
  selectedSpot,
  activeFloorName,
  readOnly = false,
  hasUnsavedSingleChanges,
  onUpdateSelectedSpot,
  onUpdateLotState,
  onSimulateSafetySwitchRelease,
  onRevertSingleSpot,
  onSaveSingleSpot,
  batchSelectedSpotIds,
  onChangeBatchSelectedIds,
  batchSearchQuery,
  onChangeBatchSearchQuery,
  batchVehicleType,
  onChangeBatchVehicleType,
  batchLotState,
  onChangeBatchLotState,
  batchPenaltySlot = 'keep',
  onChangeBatchPenaltySlot,
  hasUnsavedBatchChanges,
  onSelectAllFloorSpots,
  onRevertBatchChanges,
  onApplyBatchEdit,
}) => {
  const normalizedSearchQuery = batchSearchQuery.trim().toLowerCase();
  const matchedSpots = normalizedSearchQuery
    ? spots.filter((s) => s.code.toLowerCase().includes(normalizedSearchQuery))
    : spots;

  const zoneCodes = Array.from(
    new Set(spots.map((s) => (s.zoneCode || '').trim()).filter(Boolean))
  ).sort();

  const toggleZoneSelection = (zone: string) => {
    const zoneIds = spots.filter((s) => (s.zoneCode || '').trim() === zone).map((s) => s.id);
    if (zoneIds.length === 0) return;
    const allSelected = zoneIds.every((id) => batchSelectedSpotIds.includes(id));
    onChangeBatchSelectedIds((prev) => {
      if (allSelected) {
        return prev.filter((id) => !zoneIds.includes(id));
      }
      const next = new Set(prev);
      zoneIds.forEach((id) => next.add(id));
      return Array.from(next);
    });
  };

  const singleOccupancy = selectedSpot ? resolveSpotOccupancy(selectedSpot) : 'free';
  const singleOpState = selectedSpot ? resolveSpotOperationalState(selectedSpot) : 'available';

  return (
    <Card className="p-4 sm:p-5 flex flex-col gap-4 lg:sticky lg:top-20 slot-status-palette">
      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
        <button
          type="button"
          onClick={() => onChangeTab('single')}
          className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            inspectorTab === 'single'
              ? 'bg-[var(--bg-surface)] text-[var(--primary)] shadow-xs border border-[var(--border-accent)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)] border border-transparent'
          }`}
        >
          <Sliders size={14} aria-hidden="true" />
          <span className="truncate">Chi tiết ô đỗ</span>
        </button>

        <button
          type="button"
          aria-label="Batch Edit"
          onClick={() => onChangeTab('batch')}
          className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            inspectorTab === 'batch'
              ? 'bg-[var(--bg-surface)] text-[var(--primary)] shadow-xs border border-[var(--border-accent)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)] border border-transparent'
          }`}
        >
          <Layers size={14} aria-hidden="true" />
          <span className="truncate">Chỉnh sửa nhiều ô</span>
          {batchSelectedSpotIds.length > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums bg-[var(--primary)] text-[var(--on-primary)]">
              {batchSelectedSpotIds.length}
            </span>
          )}
        </button>
      </div>

      {inspectorTab === 'batch' ? (
        /* ── BATCH EDIT MODE ── */
        <div className="space-y-4 text-xs flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center shrink-0">
                <Layers size={15} aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-[var(--text-main)]">Chỉnh sửa hàng loạt</h3>
                <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {batchSelectedSpotIds.length} vị trí trên sơ đồ
                </p>
              </div>
            </div>
          </div>

          {/* Search + Quick Zone Select */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label htmlFor="batch-spot-search" className="font-bold text-[var(--text-main)]">
                Tìm theo mã ô hoặc chọn theo khu
              </label>
              {normalizedSearchQuery && (
                <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {matchedSpots.length} ô phù hợp
                </span>
              )}
            </div>

            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                id="batch-spot-search"
                type="text"
                value={batchSearchQuery}
                onChange={(e) => onChangeBatchSearchQuery(e.target.value)}
                placeholder="Nhập mã ô để tìm (vd: G-A01, A, 01)..."
                className="w-full pl-8 pr-8 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs font-medium ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
              />
              {batchSearchQuery && (
                <button
                  type="button"
                  onClick={() => onChangeBatchSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)] p-0.5 cursor-pointer transition-colors"
                  title="Xóa từ khóa tìm kiếm"
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {zoneCodes.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {zoneCodes.map((zone) => {
                  const zoneIds = spots.filter((s) => (s.zoneCode || '').trim() === zone).map((s) => s.id);
                  const selectedInZone = zoneIds.filter((id) => batchSelectedSpotIds.includes(id)).length;
                  const allZoneSelected = zoneIds.length > 0 && selectedInZone === zoneIds.length;
                  return (
                    <button
                      key={zone}
                      type="button"
                      onClick={() => toggleZoneSelection(zone)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer tabular-nums ${
                        allZoneSelected
                          ? 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--border-accent)] font-bold'
                          : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] border-[var(--border-main)]'
                      }`}
                    >
                      Khu {zone} ({selectedInZone}/{zoneIds.length})
                    </button>
                  );
                })}
              </div>
            )}

            {normalizedSearchQuery && (
              <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-2">
                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] font-medium">
                  <span>Các mã ô khớp với &quot;{batchSearchQuery}&quot;:</span>
                  <span className="text-[11px] text-[var(--text-main)] font-semibold tabular-nums">
                    {matchedSpots.filter((s) => batchSelectedSpotIds.includes(s.id)).length}/{matchedSpots.length} đã chọn
                  </span>
                </div>

                {matchedSpots.length === 0 ? (
                  <div className="py-2.5 text-center text-[11px] text-[var(--text-muted)] italic">
                    Không tìm thấy mã ô nào khớp với &quot;{batchSearchQuery}&quot;
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1 max-h-36 overflow-y-auto p-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-main)]">
                    {matchedSpots.map((spot) => {
                      const isSelected = batchSelectedSpotIds.includes(spot.id);
                      return (
                        <button
                          key={spot.id}
                          type="button"
                          onClick={() => {
                            onChangeBatchSelectedIds((prev) =>
                              isSelected ? prev.filter((id) => id !== spot.id) : [...prev, spot.id]
                            );
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold border transition-all cursor-pointer tabular-nums ${
                            isSelected
                              ? 'bg-[var(--status-success-bg)] text-[var(--status-avail-text)] border-[var(--status-success-border)]'
                              : 'bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] border-[var(--border-main)]'
                          }`}
                          title={`Bấm để ${isSelected ? 'bỏ chọn' : 'thêm'} ô ${spot.code}`}
                        >
                          {isSelected && <Check size={11} className="shrink-0" aria-hidden="true" />}
                          <span>{spot.code}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={onSelectAllFloorSpots}
                className="flex-1 py-2 px-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold cursor-pointer transition-colors flex items-center justify-center gap-1.5 shadow-xs tabular-nums"
              >
                <Check size={13} aria-hidden="true" />
                <span>
                  {normalizedSearchQuery ? `Chọn tất cả (${matchedSpots.length})` : `Chọn tất cả (${spots.length})`}
                </span>
              </button>
              {batchSelectedSpotIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeBatchSelectedIds([])}
                  className="py-2 px-3 rounded-xl border border-[var(--status-error-border)] text-[var(--danger-text)] hover:bg-[var(--status-error-bg)] text-xs font-semibold cursor-pointer transition-colors"
                  title="Bỏ chọn tất cả ô trong danh sách"
                >
                  Bỏ chọn tất cả
                </button>
              )}
            </div>
          </div>

          {/* Selected Pool */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-bold text-[var(--text-main)] tabular-nums">
                Ô đã chọn ({batchSelectedSpotIds.length})
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">Nhấp ô trên sơ đồ để thêm/bớt</span>
            </div>

            {batchSelectedSpotIds.length === 0 ? (
              <div className="p-3 rounded-xl border border-dashed border-[var(--border-main)] text-center text-[var(--text-muted)] text-[11px]">
                Chưa chọn ô đỗ nào. Nhấp vào các ô trên sơ đồ hoặc nhấn &quot;Chọn tất cả&quot;.
              </div>
            ) : (
              <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto p-1.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
                {batchSelectedSpotIds.map((id) => {
                  const spot = spots.find((s) => s.id === id);
                  return (
                    <span
                      key={id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--bg-surface)] text-[var(--text-main)] text-[11px] font-bold border border-[var(--border-main)] tabular-nums"
                    >
                      <span>{spot?.code || id}</span>
                      <button
                        type="button"
                        aria-label={`Bỏ chọn ${spot?.code || id}`}
                        onClick={() => onChangeBatchSelectedIds((prev) => prev.filter((i) => i !== id))}
                        className="text-[var(--text-muted)] hover:text-[var(--danger-text)] cursor-pointer"
                      >
                        <X size={10} />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {/* Batch Vehicle Type */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-bold text-[var(--text-main)]">Loại phương tiện áp dụng</span>
              {batchVehicleType !== 'keep' ? (
                <button
                  type="button"
                  onClick={() => onChangeBatchVehicleType('keep')}
                  className="text-[11px] text-[var(--primary)] hover:underline font-semibold cursor-pointer"
                >
                  Giữ nguyên
                </button>
              ) : (
                <span className="text-[11px] text-[var(--text-muted)] italic">Giữ nguyên</span>
              )}
            </div>
            <div className="p-1 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] grid grid-cols-2 gap-1.5">
              {VEHICLE_TYPE_OPTIONS.map((opt) => {
                const isSelected = batchVehicleType === opt.value;
                const Icon = opt.Icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={readOnly}
                    onClick={() => onChangeBatchVehicleType((prev) => (prev === opt.value ? 'keep' : opt.value))}
                    className={`py-2 px-2.5 rounded-xl text-left transition-all flex items-center gap-2 cursor-pointer border disabled:opacity-50 ${
                      isSelected
                        ? 'bg-[var(--bg-surface)] text-[var(--primary)] shadow-xs border-[var(--border-accent)] font-bold'
                        : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]/60'
                    }`}
                  >
                    <Icon size={15} className={isSelected ? 'text-[var(--primary)] shrink-0' : 'shrink-0'} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs leading-tight truncate ${isSelected ? 'font-bold text-[var(--text-main)]' : 'font-medium'}`}>
                        {opt.label}
                      </div>
                      <div className={`text-[10px] leading-tight truncate ${isSelected ? 'text-[var(--primary)] font-semibold' : 'text-[var(--text-muted)]'}`}>
                        {opt.sublabel}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Batch Operational State */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-bold text-[var(--text-main)]">Trạng thái vận hành áp dụng</span>
              {batchLotState !== 'keep' ? (
                <button
                  type="button"
                  onClick={() => onChangeBatchLotState('keep')}
                  className="text-[11px] text-[var(--primary)] hover:underline font-semibold cursor-pointer"
                >
                  Giữ nguyên
                </button>
              ) : (
                <span className="text-[11px] text-[var(--text-muted)] italic">Giữ nguyên</span>
              )}
            </div>
            <div className="p-1 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] grid grid-cols-3 gap-1">
              <button
                type="button"
                disabled={readOnly}
                onClick={() => onChangeBatchLotState((prev) => (prev === 'available' ? 'keep' : 'available'))}
                className={`py-2 px-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  batchLotState === 'available'
                    ? 'bg-[var(--bg-surface)] text-[var(--status-avail-text)] shadow-xs border border-[var(--status-success-border)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]/50'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-[var(--status-avail)] shrink-0" />
                <span className="truncate">Sẵn sàng</span>
              </button>
              <button
                type="button"
                disabled={readOnly}
                onClick={() => onChangeBatchLotState((prev) => (prev === 'maintenance' ? 'keep' : 'maintenance'))}
                className={`py-2 px-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  batchLotState === 'maintenance'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-xs border border-[var(--border-strong)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]/50'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-[var(--status-maint)] shrink-0" />
                <span className="truncate">Bảo trì</span>
              </button>
              <button
                type="button"
                disabled={readOnly}
                onClick={() => onChangeBatchLotState((prev) => (prev === 'unavailable' ? 'keep' : 'unavailable'))}
                className={`py-2 px-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  batchLotState === 'unavailable'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-xs border border-[var(--border-strong)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]/50'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-[var(--status-unavail)] shrink-0" />
                <span className="truncate">Vô hiệu</span>
              </button>
            </div>
          </div>

          {/* Batch Penalty Slot */}
          {onChangeBatchPenaltySlot && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-bold text-[var(--text-main)]">Ô đỗ phạt áp dụng</span>
                {batchPenaltySlot !== 'keep' ? (
                  <button
                    type="button"
                    onClick={() => onChangeBatchPenaltySlot('keep')}
                    className="text-[11px] text-[var(--primary)] hover:underline font-semibold cursor-pointer"
                  >
                    Giữ nguyên
                  </button>
                ) : (
                  <span className="text-[11px] text-[var(--text-muted)] italic">Giữ nguyên</span>
                )}
              </div>
              <div className="p-1 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={readOnly}
                  onClick={() => onChangeBatchPenaltySlot((prev) => (prev === 'penalty' ? 'keep' : 'penalty'))}
                  className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer border disabled:opacity-50 ${
                    batchPenaltySlot === 'penalty'
                      ? 'bg-[var(--bg-surface)] border-[var(--status-penalty)] text-[var(--status-penalty-text)] shadow-xs'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]/50'
                  }`}
                >
                  <span className="truncate">Đặt làm ô phạt</span>
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  onClick={() => onChangeBatchPenaltySlot((prev) => (prev === 'normal' ? 'keep' : 'normal'))}
                  className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer border disabled:opacity-50 ${
                    batchPenaltySlot === 'normal'
                      ? 'bg-[var(--bg-surface)] border-[var(--primary)] text-[var(--text-main)] shadow-xs'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]/50'
                  }`}
                >
                  <span className="truncate">Bỏ ô phạt</span>
                </button>
              </div>
            </div>
          )}

          <div className="pt-3 space-y-2.5 border-t border-[var(--border-main)]">
            {hasUnsavedBatchChanges && (
              <div className="p-2.5 rounded-xl bg-[var(--warning-card-bg)] border border-[var(--warning-card-border)] text-[var(--warning-card-text)] text-xs font-semibold flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Clock size={14} className="text-[var(--warning-card-title)] shrink-0" aria-hidden="true" />
                  <span className="truncate">Có cấu hình chưa lưu ({batchSelectedSpotIds.length} ô).</span>
                </div>
                <button
                  type="button"
                  onClick={onRevertBatchChanges}
                  className="text-[11px] text-[var(--warning-card-title)] hover:underline font-bold shrink-0 cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            )}

            <PrimaryButton
              onClick={onApplyBatchEdit}
              disabled={readOnly || batchSelectedSpotIds.length === 0}
              className="w-full justify-center py-2.5 text-xs"
            >
              <Save size={14} aria-hidden="true" />
              <span>Lưu thay đổi</span>
            </PrimaryButton>
          </div>
        </div>
      ) : selectedSpot ? (
        /* ── SINGLE SPOT EDIT MODE ── */
        <div className="space-y-4 text-xs">
          {/* Header & Occupancy Summary Banner */}
          <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[var(--text-muted)]">Chi tiết vị trí</div>
              <div className="text-base font-bold text-[var(--text-main)] tabular-nums truncate mt-0.5">
                {selectedSpot.code}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">
                Phân khu {selectedSpot.zoneCode || 'A'} · {activeFloorName}
              </div>
            </div>

            <span
              id="spot-status-badge"
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1.5 shrink-0 ${
                singleOccupancy === 'free'
                  ? 'bg-[var(--status-success-bg)] text-[var(--status-avail-text)] border-[var(--status-success-border)]'
                  : singleOccupancy === 'occupied'
                  ? 'bg-[var(--status-error-bg)] text-[var(--danger-text)] border-[var(--status-error-border)]'
                  : 'bg-[var(--status-warning-bg)] text-[var(--status-res-text)] border-[var(--status-warning-border)]'
              }`}
              title="Trạng thái thực tế tự động cập nhật từ cảm biến IoT và Camera LPR"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  singleOccupancy === 'free'
                    ? 'bg-[var(--status-avail)]'
                    : singleOccupancy === 'occupied'
                    ? 'bg-[var(--status-occ)] animate-pulse'
                    : 'bg-[var(--status-res)]'
                }`}
              />
              <span>
                {singleOccupancy === 'free' ? 'Trống' : singleOccupancy === 'occupied' ? 'Có xe đỗ' : 'Đã đặt chỗ'}
              </span>
            </span>
          </div>

          {/* Spot Code & Zone */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="spot-code-input" className="font-semibold text-[var(--text-muted)] block mb-1">
                Mã vị trí (Spot Code)
              </label>
              <input
                id="spot-code-input"
                type="text"
                disabled={readOnly}
                value={selectedSpot.code}
                onChange={(e) => onUpdateSelectedSpot({ code: e.target.value })}
                className={`${inputClass} tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="spot-zone-input" className="font-semibold text-[var(--text-muted)] block mb-1">
                Phân khu
              </label>
              <input
                id="spot-zone-input"
                type="text"
                disabled={readOnly}
                value={selectedSpot.zoneCode || 'A'}
                onChange={(e) => onUpdateSelectedSpot({ zoneCode: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>

          {/* Vehicle Type */}
          <div>
            <span className="font-bold text-[var(--text-main)] block mb-1.5">Loại phương tiện</span>
            <div className="p-1 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] grid grid-cols-2 gap-1.5">
              {VEHICLE_TYPE_OPTIONS.map((opt) => {
                const isSelected = selectedSpot.type === opt.value;
                const Icon = opt.Icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={readOnly}
                    onClick={() => onUpdateSelectedSpot({ type: opt.value })}
                    className={`py-2 px-2.5 rounded-xl text-left transition-all flex items-center gap-2 cursor-pointer border disabled:opacity-50 ${
                      isSelected
                        ? 'bg-[var(--bg-surface)] text-[var(--primary)] shadow-xs border-[var(--border-accent)] font-bold'
                        : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]/60'
                    }`}
                  >
                    <Icon size={15} className={isSelected ? 'text-[var(--primary)] shrink-0' : 'shrink-0'} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs leading-tight truncate ${isSelected ? 'font-bold text-[var(--text-main)]' : 'font-medium'}`}>
                        {opt.label}
                      </div>
                      <div className={`text-[10px] leading-tight truncate ${isSelected ? 'text-[var(--primary)] font-semibold' : 'text-[var(--text-muted)]'}`}>
                        {opt.sublabel}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Penalty Slot Toggle */}
          <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] cursor-pointer select-none">
            <input
              type="checkbox"
              disabled={readOnly}
              checked={Boolean(selectedSpot.isPenaltySlot)}
              onChange={(e) => onUpdateSelectedSpot({ isPenaltySlot: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-[var(--border-main)] accent-[var(--status-penalty)] disabled:opacity-50"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-main)]">
                <span>Ô đỗ dành cho xe bị phạt (Penalty Slot)</span>
                {selectedSpot.isPenaltyZone && !selectedSpot.isPenaltySlot && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-[var(--bg-surface)] border border-[var(--status-penalty)] text-[var(--status-penalty-text)]">
                    Theo Khu phạt
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] leading-snug mt-0.5">
                Chỉ dùng chứa xe đậu sai vị trí sau khi nhân viên di dời; không cấp phát cho khách thường hoặc đặt trước.
              </div>
            </div>
          </label>

          {/* Operational Mode */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-bold text-[var(--text-main)]">Trạng thái vận hành</span>
              {selectedSpot.pendingState && (
                <span className="text-[10px] font-bold text-[var(--warning-card-title)] bg-[var(--warning-card-bg)] border border-[var(--warning-card-border)] px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                  <ShieldAlert size={11} aria-hidden="true" />
                  <span>Khóa an toàn</span>
                </span>
              )}
            </div>

            <div className="p-1 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] grid grid-cols-3 gap-1">
              <button
                type="button"
                disabled={readOnly}
                onClick={() => onUpdateLotState('available')}
                className={`py-2 px-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  singleOpState === 'available' && !selectedSpot.pendingState
                    ? 'bg-[var(--bg-surface)] text-[var(--status-avail-text)] shadow-xs border border-[var(--status-success-border)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]/50'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-[var(--status-avail)] shrink-0" />
                <span className="truncate">Sẵn sàng</span>
              </button>

              <button
                type="button"
                disabled={readOnly}
                onClick={() => onUpdateLotState('maintenance')}
                className={`py-2 px-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  singleOpState === 'maintenance' || selectedSpot.pendingState === 'maintenance'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-xs border border-[var(--border-strong)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]/50'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-[var(--status-maint)] shrink-0" />
                <span className="truncate">Bảo trì</span>
                {selectedSpot.pendingState === 'maintenance' && (
                  <Clock size={11} className="text-[var(--status-res-text)] shrink-0" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                disabled={readOnly}
                onClick={() => onUpdateLotState('unavailable')}
                className={`py-2 px-1.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                  singleOpState === 'unavailable' || selectedSpot.pendingState === 'unavailable'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-xs border border-[var(--border-strong)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]/50'
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-[var(--status-unavail)] shrink-0" />
                <span className="truncate">Vô hiệu</span>
                {selectedSpot.pendingState === 'unavailable' && (
                  <Clock size={11} className="text-[var(--status-res-text)] shrink-0" aria-hidden="true" />
                )}
              </button>
            </div>

            {selectedSpot.pendingState ? (
              <div className="mt-2 p-3 rounded-xl bg-[var(--warning-card-bg)] border border-[var(--warning-card-border)] space-y-2">
                <div className="flex items-center gap-1.5 font-bold text-xs text-[var(--warning-card-title)]">
                  <ShieldAlert size={14} className="shrink-0" aria-hidden="true" />
                  <span>Khóa an toàn đang kích hoạt (Safety Switch)</span>
                </div>
                <p className="text-[11px] leading-relaxed text-[var(--warning-card-text)]">
                  Ô đỗ hiện đang <strong>{singleOccupancy === 'occupied' ? 'Có xe đỗ' : 'Đã đặt chỗ'}</strong> nên tiếp tục phục vụ lượt hiện tại. Khi trả về <strong>Trống</strong>, hệ thống tự động chuyển sang{' '}
                  <strong>{selectedSpot.pendingState === 'maintenance' ? 'Bảo trì' : 'Vô hiệu'}</strong>.
                </p>
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--warning-card-border)]">
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={onSimulateSafetySwitchRelease}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--status-res)] text-[var(--on-primary)] font-bold text-[11px] cursor-pointer transition-opacity hover:opacity-90 inline-flex items-center gap-1 disabled:opacity-50"
                  >
                    <Check size={12} aria-hidden="true" />
                    <span>Trả về Trống &amp; Áp dụng ngay</span>
                  </button>
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => onUpdateSelectedSpot({ pendingState: null })}
                    className="text-[11px] text-[var(--warning-card-text)] hover:underline font-semibold cursor-pointer"
                  >
                    Hủy chờ
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-2 p-2.5 rounded-xl bg-[var(--bg-surface-2)]/70 border border-[var(--border-subtle)] text-[11px] leading-relaxed">
                {singleOpState === 'available' && (
                  <div className="flex items-start gap-2 text-[var(--status-avail-text)]">
                    <CheckCircle2 size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      <strong>Sẵn sàng:</strong> Ô đỗ đang mở, khách hàng có thể đặt chỗ và đỗ xe.
                    </span>
                  </div>
                )}
                {singleOpState === 'maintenance' && (
                  <div className="flex items-start gap-2 text-[var(--status-res-text)]">
                    <Wrench size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      <strong>Bảo trì:</strong> Chặn người dùng sử dụng ô đỗ này, vẫn hiển thị trên sơ đồ bãi đỗ.
                    </span>
                  </div>
                )}
                {singleOpState === 'unavailable' && (
                  <div className="flex items-start gap-2 text-[var(--text-muted)]">
                    <EyeOff size={14} className="shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                      <strong>Vô hiệu:</strong> Hiển thị màu xám trên sơ đồ quản trị và ẩn hoàn toàn trên sơ đồ của khách hàng.
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {singleOccupancy === 'occupied' && (
            <div>
              <label htmlFor="spot-plate-input" className="font-semibold text-[var(--text-muted)] block mb-1">
                Biển số xe đang đỗ
              </label>
              <input
                id="spot-plate-input"
                type="text"
                disabled={readOnly}
                placeholder="51K-889.23"
                value={selectedSpot.plateNumber || ''}
                onChange={(e) => onUpdateSelectedSpot({ plateNumber: e.target.value })}
                className={`${inputClass} tabular-nums`}
              />
            </div>
          )}

          {/* IoT Metadata */}
          <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] grid grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)]">
                <Radio size={12} className="text-[var(--primary)] shrink-0" aria-hidden="true" />
                <span>Cảm biến</span>
              </div>
              <div className="text-xs font-semibold text-[var(--text-main)] truncate mt-0.5 tabular-nums">
                {selectedSpot.sensorId || `SNS-${selectedSpot.code}`}
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)]">
                <Camera size={12} className="text-[var(--primary)] shrink-0" aria-hidden="true" />
                <span>Camera AI</span>
              </div>
              <div className="text-xs font-semibold text-[var(--status-avail-text)] truncate mt-0.5 tabular-nums">
                CAM-{activeFloorName.includes('G') ? 'G' : 'F1'}-LPR ({selectedSpot.zoneCode || 'A'})
              </div>
            </div>
          </div>

          {/* Save Footer */}
          <div className="pt-2 space-y-2 border-t border-[var(--border-main)]">
            {hasUnsavedSingleChanges && (
              <div className="p-2.5 rounded-xl bg-[var(--warning-card-bg)] border border-[var(--warning-card-border)] text-[var(--warning-card-text)] text-xs font-semibold flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Clock size={14} className="text-[var(--warning-card-title)] shrink-0" aria-hidden="true" />
                  <span className="truncate">Có thay đổi chưa lưu.</span>
                </div>
                <button
                  type="button"
                  onClick={onRevertSingleSpot}
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--warning-card-title)] hover:underline font-bold shrink-0 cursor-pointer"
                >
                  <RotateCcw size={11} aria-hidden="true" />
                  Hoàn tác
                </button>
              </div>
            )}

            <PrimaryButton
              onClick={onSaveSingleSpot}
              disabled={readOnly}
              className="w-full justify-center py-2.5 text-xs"
            >
              <Save size={14} aria-hidden="true" />
              <span>Lưu Cập Nhật Ô Đỗ</span>
            </PrimaryButton>
          </div>
        </div>
      ) : (
        <div className="py-12 flex flex-col items-center justify-center text-center px-4 text-[var(--text-muted)] space-y-2.5">
          <div className="w-11 h-11 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-center text-[var(--text-muted)]">
            <MousePointerClick size={22} aria-hidden="true" />
          </div>
          <span className="font-bold text-sm text-[var(--text-main)]">Chưa chọn ô đỗ nào</span>
          <p className="text-xs max-w-[240px]">
            Nhấp vào một vị trí trên sơ đồ bên trái để xem thông số hoặc cập nhật trạng thái ô đỗ.
          </p>
        </div>
      )}
    </Card>
  );
};

export default SpotInspectorPanel;
