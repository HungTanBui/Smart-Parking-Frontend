import { useState, type ReactNode } from 'react';
import { Car, Check, Leaf, Plus, RefreshCw, ShieldAlert, Zap } from 'lucide-react';
import { canVehicleUseEvSlot, type Vehicle } from '@/domain/entities/vehicle.entity';

const isHybridVehicle = (v: Vehicle) => v.type === 'hybrid';

const isPureEvVehicle = (v: Vehicle) =>
  v.type === 'ev' || (v.type !== 'hybrid' && Boolean(v.model && v.model.toLowerCase().includes('vf')));

export const isEvVehicle = (v: Vehicle) => canVehicleUseEvSlot(v);

interface BookingVehiclePickerProps {
  vehicles: Vehicle[];
  selectedVehicleId: string;
  isLoadingVehicles: boolean;
  selectionDisabled?: boolean;
  onSelect: (id: string) => void;
  onAddVehicle: () => void;
  children?: ReactNode;
}

export function BookingVehiclePicker({
  vehicles, selectedVehicleId, isLoadingVehicles, selectionDisabled = false, onSelect, onAddVehicle, children,
}: BookingVehiclePickerProps) {
  const [vehicleCategoryFilter, setVehicleCategoryFilter] = useState<'all' | 'regular' | 'ev'>('all');
  const evVehicles = vehicles.filter(isEvVehicle);
  const hasEvVehicles = evVehicles.length > 0;
  const regularVehicles = vehicles.filter((vehicle) => !isPureEvVehicle(vehicle));
  const gasOnlyVehicles = vehicles.filter((vehicle) => !isEvVehicle(vehicle));

  const renderVehicleCard = (v: Vehicle) => {
    const isSelected = selectedVehicleId === v.id;
    const isHybrid = isHybridVehicle(v);
    const isEv = isPureEvVehicle(v);
    return (
      <div
        key={v.id}
        role="button"
        tabIndex={selectionDisabled ? -1 : 0}
        aria-pressed={isSelected}
        aria-disabled={selectionDisabled || undefined}
        onClick={() => { if (!selectionDisabled) onSelect(v.id); }}
        onKeyDown={(e) => {
          if (!selectionDisabled && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onSelect(v.id);
          }
        }}
        className={`p-2.5 sm:p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${isSelected
          ? 'bg-[var(--primary)]/10 border-[var(--primary)] ring-1 ring-[var(--primary)]/30 shadow-xs'
          : 'bg-[var(--bg-surface-2)]/30 border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)]'
          } ${selectionDisabled ? 'cursor-not-allowed opacity-60' : ''}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold shrink-0 ${isSelected
              ? 'bg-[var(--primary)] text-[var(--on-primary)]'
              : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)]'
              }`}
          >
            {isHybrid ? <Leaf className="size-4 text-emerald-500" /> : isEv ? <Zap className="size-4 text-blue-500" /> : <Car className="size-4" />}
          </div>
          <div className="min-w-0">
            <div className="font-sans font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
              {v.licensePlate}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] truncate">
              {v.brand} {v.model} • {v.color || 'Tiêu chuẩn'}
            </div>
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-1.5 ml-2">
          {isHybrid ? (
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold border border-emerald-500/25">
              Hybrid
            </span>
          ) : isEv ? (
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold border border-blue-500/25">
              Điện EV
            </span>
          ) : null}
          <div
            className={`w-4.5 h-4.5 rounded-full flex items-center justify-center border ${isSelected
              ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
              : 'border-[var(--border-main)] bg-[var(--bg-surface)]'
              }`}
          >
            {isSelected && <Check className="size-3" />}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-3">
      <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-main)]">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg flex items-center justify-center">
            <Car className="size-4 text-[var(--text-main)]" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
              Phương tiện đặt chỗ
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onAddVehicle()}
          className="px-2.5 py-1 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-bold text-[var(--primary)] transition-colors flex items-center gap-1 cursor-pointer"
        >
          <Plus className="size-3.5" />
          <span>Thêm xe mới</span>
        </button>
      </div>

      {/* Registered Vehicle Cards */}
      {isLoadingVehicles ? (
        <div className="p-4 text-center text-xs text-[var(--text-muted)] flex items-center justify-center gap-2">
          <RefreshCw className="size-4 animate-spin text-[var(--primary)]" />
          <span>Đang tải danh sách phương tiện...</span>
        </div>
      ) : vehicles.length === 0 ? (
        <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-3">
          <div className="flex items-start gap-3">
            <ShieldAlert className="size-5 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <h4 className="text-sm font-bold text-amber-500">
                Chưa có xe nào được đăng ký trong tài khoản
              </h4>
              <p className="text-xs text-amber-500/80 mt-1 leading-relaxed">
                Quy trình đặt trước yêu cầu người dùng phải có xe ô tô đã đăng ký để hệ thống nhận diện biển số tại barrier vào bãi. Vui lòng đăng ký phương tiện của bạn trước khi tiến hành đặt chỗ.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onAddVehicle()}
            className="w-full px-4 py-2.5 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--on-primary)] text-xs font-bold transition-all shadow-sm cursor-pointer flex items-center justify-center gap-2"
          >
            <Plus className="size-4" />
            <span>Đăng ký xe ngay</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Category Filter Tabs when user owns EV vehicles */}
          {hasEvVehicles && (
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-main)]/60 pb-3">
              <button
                type="button"
                onClick={() => setVehicleCategoryFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${vehicleCategoryFilter === 'all'
                  ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
              >
                Tất cả ({vehicles.length})
              </button>
              <button
                type="button"
                onClick={() => setVehicleCategoryFilter('regular')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${vehicleCategoryFilter === 'regular'
                  ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
              >
                <Car className="size-3.5" />
                <span>Xe tiêu chuẩn ({regularVehicles.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setVehicleCategoryFilter('ev')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${vehicleCategoryFilter === 'ev'
                  ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
              >
                <Zap className="size-3.5" />
                <span>Xe điện EV ({evVehicles.length})</span>
              </button>
            </div>
          )}

          {/* Vehicle Cards Grid */}
          {hasEvVehicles && vehicleCategoryFilter === 'all' ? (
            <div className="space-y-4">
              {evVehicles.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1.5 uppercase tracking-wide">
                    <Zap className="size-3.5 text-blue-500" />
                    <span>Xe điện (EV) &amp; Hybrid</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {evVehicles.map(renderVehicleCard)}
                  </div>
                </div>
              )}

              {gasOnlyVehicles.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[var(--text-muted)] flex items-center gap-1.5 uppercase tracking-wide">
                    <Car className="size-3.5" />
                    <span>Xe xăng (Tiêu chuẩn)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {gasOnlyVehicles.map(renderVehicleCard)}
                  </div>
                </div>
              )}
            </div>
          ) : hasEvVehicles && vehicleCategoryFilter === 'ev' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {evVehicles.map(renderVehicleCard)}
            </div>
          ) : hasEvVehicles && vehicleCategoryFilter === 'regular' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {regularVehicles.map(renderVehicleCard)}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {vehicles.map(renderVehicleCard)}
            </div>
          )}
        </div>
      )}
      {children}
    </div>
  );
}
