import React, { useState } from 'react';
import { Search, Car, AlertTriangle, CheckCircle2, ShieldAlert, Radio } from 'lucide-react';
import { StaffLotVehicle } from '@/domain/entities';

export const StaffVehicleLookupView: React.FC = () => {
  const [vehicles] = useState<StaffLotVehicle[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLot, setSelectedLot] = useState('all');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const filteredVehicles = vehicles.filter((v) => {
    const matchPlate = v.licensePlate.toLowerCase().includes(searchQuery.toLowerCase());
    const matchLot = selectedLot === 'all' || v.lotName.includes(selectedLot);
    return matchPlate && matchLot;
  });

  const handleManualBarrierOpen = (vehicle: StaffLotVehicle) => {
    if (confirm(`Xác nhận cưỡng chế mở barie thủ công cho xe ${vehicle.licensePlate}? Thao tác sẽ được ghi log bảo mật.`)) {
      showToast(`Đã gửi lệnh mở barie cho xe ${vehicle.licensePlate}!`);
    }
  };

  const handleReportOverstay = (vehicle: StaffLotVehicle) => {
    showToast(`Đã lập biên bản xe đỗ quá hạn đối với biển số ${vehicle.licensePlate}.`);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Top Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-blue-500/10 border border-blue-500/30 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-500 text-white flex items-center justify-center font-bold shrink-0">
            <Radio size={18} className="animate-pulse" />
          </div>
          <div>
            <h2 className="font-bold text-sm sm:text-base text-[var(--text-main)]">
              Chế Độ Nhân Viên Vận Hành: Tra Cứu &amp; Kiểm Soát Xe Tại Bãi
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Giám sát xe đang đỗ thực tế, tra cứu vị trí theo biển số và xử lý ngoại lệ barie.
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-500 text-xs font-bold shrink-0 self-start sm:self-center">
          Nhân viên Trực bãi
        </span>
      </div>

      {/* Toast Alert */}
      {toastMessage && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-2 animate-in fade-in slide-in-from-top-1 duration-150">
          <CheckCircle2 size={16} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 w-full">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            placeholder="Nhập biển số xe cần tra cứu..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-main)] font-mono font-bold focus:outline-none focus:border-[var(--primary)]"
          />
        </div>

        <select
          value={selectedLot}
          onChange={(e) => setSelectedLot(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs font-semibold text-[var(--text-main)] focus:outline-none w-full sm:w-auto"
        >
          <option value="all">Tất cả bãi đỗ</option>
        </select>
      </div>

      {/* Vehicle In-Lot List */}
      {filteredVehicles.length === 0 ? (
        <div className="p-8 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-muted)]">
          Chưa có dữ liệu phương tiện nào trong bãi.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredVehicles.map((v) => (
            <div
              key={v.id}
              className={`p-4 rounded-2xl border transition-all flex flex-col justify-between gap-3 shadow-xs ${
                v.isOverstayed
                  ? 'bg-rose-500/5 border-rose-500/40'
                  : 'bg-[var(--bg-surface)] border-[var(--border-main)] hover:border-[var(--primary)]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-center font-bold text-xs text-[var(--primary)]">
                    <Car size={18} />
                  </div>
                  <div>
                    <span className="font-mono font-extrabold text-base text-[var(--text-main)] tracking-wider">
                      {v.licensePlate}
                    </span>
                    <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 mt-0.5">
                      <span>{v.vehicleType}</span>
                      <span>•</span>
                      <span className="text-emerald-500 font-semibold">{v.lotName}</span>
                    </div>
                  </div>
                </div>

                {v.isOverstayed ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-500/15 text-rose-500 border border-rose-500/30 flex items-center gap-1">
                    <AlertTriangle size={11} /> Quá 24h
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                    Đang đỗ
                  </span>
                )}
              </div>

              {/* In-lot details */}
              <div className="grid grid-cols-3 gap-2 py-2 px-3 rounded-xl bg-[var(--bg-surface-2)] text-xs border border-[var(--border-main)]">
                <div>
                  <span className="text-[10px] text-[var(--text-muted)] block">Vị trí đỗ</span>
                  <strong className="text-[var(--text-main)] font-mono">{v.spotCode}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-[var(--text-muted)] block">Thời gian vào</span>
                  <span className="text-[var(--text-main)] font-semibold">{v.checkinTime}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[var(--text-muted)] block">Phí tạm tính</span>
                  <strong className="text-amber-500">{v.currentFee.toLocaleString('vi-VN')} ₫</strong>
                </div>
              </div>

              {/* Staff Actions */}
              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-main)] text-xs">
                <span className="text-[11px] text-[var(--text-muted)]">
                  AI LPR: <strong className="text-emerald-500">{v.lprConfidence}%</strong>
                </span>

                <div className="flex items-center gap-2">
                  {v.isOverstayed && (
                    <button
                      onClick={() => handleReportOverstay(v)}
                      className="px-2.5 py-1.5 rounded-xl border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 font-semibold transition-colors cursor-pointer"
                    >
                      Lập biên bản
                    </button>
                  )}
                  <button
                    onClick={() => handleManualBarrierOpen(v)}
                    className="px-3 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-bold hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-1"
                  >
                    <ShieldAlert size={13} />
                    <span>Mở barie</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default StaffVehicleLookupView;
