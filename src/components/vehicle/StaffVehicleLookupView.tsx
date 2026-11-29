import React, { useState } from 'react';
import { Search, Radio } from 'lucide-react';

export const StaffVehicleLookupView: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLot, setSelectedLot] = useState('all');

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

      {/* Search & Filter Bar */}
      <div className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 w-full">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            placeholder="Nhập biển số xe cần tra cứu..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-main)] font-bold focus:outline-none focus:border-[var(--primary)]"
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
      <div className="p-8 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-muted)]">
        Chưa có dữ liệu phương tiện nào trong bãi.
      </div>
    </div>
  );
};

export default StaffVehicleLookupView;
