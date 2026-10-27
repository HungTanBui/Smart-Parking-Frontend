import React, { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Search,
  Grid3X3,
  CheckCircle2,
  MapPin,
  Layers,
  Trash2,
  ChevronDown,
  Check,
  RefreshCw,
  ArrowRightLeft,
} from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import StaffTransferModal from '@/components/admin/StaffTransferModal';
import { AdminParkingLot } from '@/domain/entities';
import { ParkingLotService } from '@/services/api/parking-lot.service';

// Component: Redesigned Status Dropdown (Mở cửa, Đóng cửa, Bảo trì)
interface LotStatusDropdownProps {
  status: AdminParkingLot['status'];
  onChange: (newStatus: 'active' | 'closed' | 'maintenance') => void;
}

const LotStatusDropdown: React.FC<LotStatusDropdownProps> = ({ status, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const normalizedStatus: 'active' | 'closed' | 'maintenance' =
    status === 'closed' ? 'closed' : status === 'maintenance' ? 'maintenance' : 'active';

  const configs = {
    active: {
      label: 'Mở cửa',
      pill: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 hover:border-emerald-500/60 hover:bg-emerald-500/15',
      dot: 'bg-emerald-500 shadow-xs shadow-emerald-500/40',
    },
    closed: {
      label: 'Đóng cửa',
      pill: 'bg-rose-500/10 text-rose-500 border-rose-500/30 hover:border-rose-500/60 hover:bg-rose-500/15',
      dot: 'bg-rose-500 shadow-xs shadow-rose-500/40',
    },
    maintenance: {
      label: 'Bảo trì',
      pill: 'bg-amber-500/10 text-amber-500 border-amber-500/30 hover:border-amber-500/60 hover:bg-amber-500/15',
      dot: 'bg-amber-500 shadow-xs shadow-amber-500/40',
    },
  };

  const current = configs[normalizedStatus];

  const options: Array<{
    id: 'active' | 'closed' | 'maintenance';
    label: string;
    sublabel: string;
    dot: string;
    textColor: string;
  }> = [
    {
      id: 'active',
      label: 'Mở cửa',
      sublabel: 'Bãi đỗ sẵn sàng đón xe vào/ra',
      dot: 'bg-emerald-500',
      textColor: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      id: 'closed',
      label: 'Đóng cửa',
      sublabel: 'Tạm ngưng đón thêm lượt xe mới',
      dot: 'bg-rose-500',
      textColor: 'text-rose-500',
    },
    {
      id: 'maintenance',
      label: 'Bảo trì',
      sublabel: 'Bảo dưỡng hoặc sửa chữa hệ thống',
      dot: 'bg-amber-500',
      textColor: 'text-amber-500',
    },
  ];

  return (
    <div className="relative inline-block text-left" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer shadow-xs ${current.pill}`}
        title="Bấm để chuyển đổi trạng thái bãi đỗ"
      >
        <span
          className={`w-2 h-2 rounded-full ${current.dot} ${
            normalizedStatus === 'active' ? 'animate-pulse' : ''
          }`}
        />
        <span>{current.label}</span>
        <ChevronDown
          size={12}
          className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-1.5 z-50 w-64 p-1.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl animate-in fade-in zoom-in-95 duration-150">
          <div className="px-3 py-1.5 text-[10px] font-bold text-[var(--text-muted)] uppercase tracking-wider border-b border-[var(--border-main)] mb-1">
            Chuyển đổi trạng thái bãi đỗ
          </div>
          <div className="space-y-1">
            {options.map((opt) => {
              const isSelected = normalizedStatus === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChange(opt.id);
                    setIsOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--bg-surface-2)] font-bold'
                      : 'hover:bg-[var(--bg-surface-2)] text-[var(--text-main)]'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${opt.dot}`} />
                    <div>
                      <div className={`font-bold ${opt.textColor}`}>{opt.label}</div>
                      <div className="text-[10px] text-[var(--text-muted)] leading-tight">
                        {opt.sublabel}
                      </div>
                    </div>
                  </div>
                  {isSelected && <Check size={14} className={opt.textColor} />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const LotManagementPage: React.FC = () => {
  const [lots, setLots] = useState<AdminParkingLot[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'maintenance' | 'closed' | 'inactive'>('all');
  const [districtFilter, setDistrictFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);

  const [statusFeedback, setStatusFeedback] = useState<{ lotId: string; message: string } | null>(null);

  const showStatusFeedback = (lotId: string, msg: string) => {
    setStatusFeedback({ lotId, message: msg });
    setTimeout(() => {
      setStatusFeedback((curr) => (curr?.lotId === lotId ? null : curr));
    }, 3500);
  };

  // Tải danh sách bãi đỗ xe từ Backend API khi trang được tải
  useEffect(() => {
    let isMounted = true;
    ParkingLotService.getParkingLots({ includeInactive: true })
      .then(async (res) => {
        if (!isMounted) return;
        if (res.items && res.items.length > 0) {
          const backendLots: AdminParkingLot[] = await Promise.all(
            res.items.map(async (item) => {
              const rawStatus = String(item.status || 'Open').toLowerCase();
              const normalizedStatus: AdminParkingLot['status'] =
                item.isActive === false || rawStatus === 'inactive'
                  ? 'inactive'
                  : rawStatus === 'closed'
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
                // Keep default pricing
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
          if (isMounted) setLots(backendLots);
        } else {
          if (isMounted) setLots([]);
        }
      })
      .catch((err) => {
        console.warn('[LotManagementPage] Không thể kết nối tới máy chủ:', err);
        if (isMounted) setLots([]);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // Filter lots
  const filteredLots = lots.filter((lot) => {
    const matchesSearch =
      lot.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lot.address.toLowerCase().includes(searchQuery.toLowerCase()) ||
      lot.code.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus =
      statusFilter === 'all'
        ? true
        : statusFilter === 'active'
        ? lot.status === 'active' || lot.status === 'busy'
        : lot.status === statusFilter;
    const matchesDistrict = districtFilter === 'all' || lot.district === districtFilter;
    return matchesSearch && matchesStatus && matchesDistrict;
  });

  // Handle Status Change (Mở cửa, Đóng cửa, Bảo trì)
  const handleToggleStatus = async (lotId: string, newStatus: 'active' | 'closed' | 'maintenance') => {
    setLots((prev) =>
      prev.map((l) =>
        l.id === lotId ? { ...l, status: newStatus, lastUpdated: 'Vừa xong' } : l
      )
    );

    const statusText =
      newStatus === 'active' ? 'Mở cửa' : newStatus === 'closed' ? 'Đóng cửa' : 'Bảo trì';
    showStatusFeedback(lotId, `Đã cập nhật trạng thái bãi đỗ thành "${statusText}".`);

    try {
      const backendStatus = newStatus === 'active' ? 'Open' : newStatus === 'closed' ? 'Closed' : 'Maintenance';
      await ParkingLotService.changeLotStatus(lotId, backendStatus);
    } catch (err) {
      console.warn('[LotManagementPage] Không thể đồng bộ trạng thái lên Backend:', err);
    }
  };

  // Handle Deactivate Lot
  const handleDeleteLot = async (lotId: string) => {
    const lotToDelete = lots.find((l) => l.id === lotId);
    if (confirm(`Bạn có chắc chắn muốn ngưng vận hành bãi đỗ "${lotToDelete?.name || ''}"?`)) {
      setLots((prev) =>
        prev.map((l) => (l.id === lotId ? { ...l, status: 'inactive', lastUpdated: 'Vừa xong' } : l))
      );

      try {
        await ParkingLotService.deactivateLot(lotId);
      } catch (err) {
        console.warn('[LotManagementPage] Không thể ngưng hoạt động trên Backend:', err);
      }
    }
  };

  // Handle Reactivate Lot
  const handleReactivateLot = async (lotId: string) => {
    const lotToReactivate = lots.find((l) => l.id === lotId);
    setLots((prev) =>
      prev.map((l) => (l.id === lotId ? { ...l, status: 'active', lastUpdated: 'Vừa xong' } : l))
    );
    showStatusFeedback(lotId, `Đã kích hoạt lại bãi đỗ "${lotToReactivate?.name || ''}".`);

    try {
      await ParkingLotService.activateLot(lotId);
    } catch (err) {
      console.warn('[LotManagementPage] Không thể kích hoạt lại trên Backend:', err);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] flex flex-col transition-colors">
      <AdminHeader activeTab="lots" />

      {/* Main Container */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 sm:p-6 lg:p-8 flex flex-col gap-6">
        {/* Top Header Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[var(--border-main)]">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-main)]">
              Quản Lý Cơ Sở Bãi Đỗ Xe
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
              Cập nhật trạng thái vận hành trực tiếp, xem phân bổ sức chứa và chuyển tới trang Xem &amp; Chỉnh sửa sơ đồ.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsTransferModalOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 text-xs font-bold transition-all shadow-xs cursor-pointer self-start md:self-auto"
            title="Điều chuyển và phân công nhân viên trực ca"
          >
            <ArrowRightLeft size={14} />
            <span>Điều chuyển nhân sự</span>
          </button>
        </div>

        {/* Search, Filter & View Controls */}
        <div className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="text"
              placeholder="Tìm theo tên bãi đỗ, địa chỉ hoặc mã bãi..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs sm:text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)] font-medium"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Status Filter */}
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="appearance-none pl-3 pr-8 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:border-[var(--primary)]/50 focus:border-[var(--primary)] text-xs font-semibold text-[var(--text-main)] focus:outline-none cursor-pointer transition-colors shadow-xs"
              >
                <option value="all">Tất cả trạng thái</option>
                <option value="active">Mở cửa (Hoạt động)</option>
                <option value="closed">Đóng cửa</option>
                <option value="maintenance">Bảo trì</option>
                <option value="inactive">Ngưng hoạt động</option>
              </select>
              <ChevronDown
                size={13}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[var(--text-muted)]"
              />
            </div>

            {/* District Filter */}
            <div className="relative">
              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                className="appearance-none pl-3 pr-8 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:border-[var(--primary)]/50 focus:border-[var(--primary)] text-xs font-semibold text-[var(--text-main)] focus:outline-none cursor-pointer transition-colors shadow-xs"
              >
                <option value="all">Tất cả quận</option>
                <option value="Quận 1">Quận 1</option>
                <option value="Bình Thạnh">Bình Thạnh</option>
                <option value="TP. Thủ Đức">TP. Thủ Đức</option>
              </select>
              <ChevronDown
                size={13}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[var(--text-muted)]"
              />
            </div>

            {/* View Mode Toggle */}
            <div className="flex items-center border border-[var(--border-main)] rounded-xl p-0.5 bg-[var(--bg-surface-2)]">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
                title="Dạng lưới thẻ"
              >
                <Grid3X3 size={15} />
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
                title="Dạng bảng chi tiết"
              >
                <Layers size={15} />
              </button>
            </div>
          </div>
        </div>

        {/* LOTS DISPLAY: GRID OR TABLE */}
        {filteredLots.length === 0 ? (
          <div className="p-10 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-muted)]">
            Chưa có cơ sở bãi đỗ xe nào.
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-2 gap-6">
            {filteredLots.map((lot) => {
              const isDeactivated = lot.status === 'inactive';
              const percent = lot.totalCapacity > 0 ? Math.round((lot.occupiedSlots / lot.totalCapacity) * 100) : 0;

              if (isDeactivated) {
                return (
                  <div
                    key={lot.id}
                    className="p-5 sm:p-6 rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)]/70 opacity-85 transition-all shadow-xs flex flex-col justify-between gap-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-11 h-11 rounded-xl bg-slate-500/10 text-slate-400 flex items-center justify-center shrink-0 border border-slate-500/20">
                          <Building2 size={22} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="text-base sm:text-lg font-bold text-[var(--text-muted)] line-through">
                              {lot.name}
                            </h2>
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-[var(--bg-surface-2)] text-[var(--text-muted)] border border-[var(--border-main)]">
                              {lot.code}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-muted)] mt-1 flex items-center gap-1">
                            <MapPin size={12} className="text-[var(--text-muted)] shrink-0" />
                            <span>{lot.address}</span>
                          </p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-500/15 text-slate-500 border border-slate-500/30">
                        Ngưng hoạt động
                      </span>
                    </div>
                    <div className="flex items-center justify-end pt-3 border-t border-[var(--border-main)]">
                      <button
                        onClick={() => handleReactivateLot(lot.id)}
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-500 text-white hover:bg-emerald-600 flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                      >
                        <RefreshCw size={13} />
                        <span>Kích hoạt lại</span>
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={lot.id}
                  className="p-5 sm:p-6 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:border-[var(--border-accent)] transition-all shadow-xs flex flex-col justify-between gap-4"
                >
                  {/* Card Header with Redesigned Status Dropdown */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0 border border-emerald-500/20">
                        <Building2 size={22} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-base sm:text-lg font-bold text-[var(--text-main)]">
                            {lot.name}
                          </h2>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-[var(--bg-surface-2)] text-[var(--text-muted)] border border-[var(--border-main)]">
                            {lot.code}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)] mt-1 flex items-center gap-1">
                          <MapPin size={12} className="text-[var(--primary)] shrink-0" />
                          <span>{lot.address}</span>
                        </p>
                      </div>
                    </div>

                    {/* Redesigned Status Dropdown (Mở cửa, Đóng cửa, Bảo trì) */}
                    <div className="flex flex-col items-end gap-1">
                      <LotStatusDropdown
                        status={lot.status}
                        onChange={(newStatus) => handleToggleStatus(lot.id, newStatus)}
                      />
                      {statusFeedback && statusFeedback.lotId === lot.id && (
                        <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 animate-in fade-in duration-200">
                          <CheckCircle2 size={11} />
                          <span>{statusFeedback.message}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Capacity Bar & Numbers */}
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-[var(--text-muted)]">
                        Sức chứa lấp đầy: <strong className="text-[var(--text-main)]">{lot.occupiedSlots}</strong> /{' '}
                        {lot.totalCapacity} chỗ
                      </span>
                      <span className="font-bold text-emerald-500">{percent}%</span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[var(--bg-surface-2)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-linear-to-r from-emerald-500 to-amber-500 transition-all duration-300"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>

                  {/* Two-Row Stats Breakdown */}
                  <div className="space-y-2 pt-2 border-t border-[var(--border-main)] text-xs">
                    {/* First row: reserved slot, maintenance slot, unavailable slot */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2 rounded-xl bg-[var(--bg-surface-2)]">
                        <span className="text-[10px] text-[var(--text-muted)] block">Đặt trước</span>
                        <strong className="text-blue-500 font-bold">{lot.reservedSlots} chỗ</strong>
                      </div>
                      <div className="p-2 rounded-xl bg-[var(--bg-surface-2)]">
                        <span className="text-[10px] text-[var(--text-muted)] block">Bảo trì</span>
                        <strong className="text-slate-500 dark:text-slate-400 font-bold">{lot.maintenanceSlots} chỗ</strong>
                      </div>
                      <div className="p-2 rounded-xl bg-[var(--bg-surface-2)]">
                        <span className="text-[10px] text-[var(--text-muted)] block">Tạm khóa</span>
                        <strong className="text-rose-500 font-bold">{lot.unavailableSlots ?? 0} chỗ</strong>
                      </div>
                    </div>

                    {/* Second row: total floors, pricing, income */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2 rounded-xl bg-[var(--bg-surface-2)]">
                        <span className="text-[10px] text-[var(--text-muted)] block">Tầng hầm / Khu</span>
                        <strong className="text-[var(--text-main)] font-bold">{lot.floorsCount} tầng</strong>
                      </div>
                      <div className="p-2 rounded-xl bg-[var(--bg-surface-2)]">
                        <span className="text-[10px] text-[var(--text-muted)] block">Giá ô tô</span>
                        <strong className="text-[var(--text-main)] font-bold">
                          {(lot.pricing.hourlyCar / 1000).toFixed(0)}k/h
                        </strong>
                      </div>
                      <div className="p-2 rounded-xl bg-[var(--bg-surface-2)]">
                        <span className="text-[10px] text-[var(--text-muted)] block">Doanh thu ngày</span>
                        <strong className="text-amber-500 font-bold">
                          {(lot.todayRevenue / 1000000).toFixed(1)}M ₫
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Actions Bar */}
                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-main)]">
                    <Link
                      to={`/admin/layout-editor?lotId=${lot.id}`}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--primary)] text-[var(--on-primary)] hover:brightness-110 flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                      title="Chuyển đến trang xem và chỉnh sửa sơ đồ bãi đỗ"
                    >
                      <Grid3X3 size={14} />
                      <span>Xem &amp; Chỉnh sửa</span>
                    </Link>
                    <button
                      onClick={() => handleDeleteLot(lot.id)}
                      className="p-2 rounded-xl border border-[var(--border-main)] hover:border-rose-500/40 text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Ngưng vận hành bãi đỗ"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* TABLE VIEW */
          <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-bold uppercase tracking-wider">
                    <th className="py-3 px-4">Bãi đỗ</th>
                    <th className="py-3 px-4">Khu vực</th>
                    <th className="py-3 px-4 text-center">Tầng</th>
                    <th className="py-3 px-4">Sức chứa</th>
                    <th className="py-3 px-4">Giá cơ bản</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-main)]">
                  {filteredLots.map((lot) => (
                    <tr key={lot.id} className="hover:bg-[var(--bg-surface-hover)] transition-colors">
                      <td className="py-3 px-4">
                        <div className={`font-bold text-sm ${lot.status === 'inactive' ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-main)]'}`}>
                          {lot.name}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] font-mono">{lot.code}</div>
                        {lot.status === 'inactive' && lot.address && (
                          <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{lot.address}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[var(--text-muted)]">
                        {lot.district ? `${lot.district}, ${lot.city}` : '--'}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-[var(--text-main)]">
                        {lot.status === 'inactive' ? '--' : lot.floorsCount}
                      </td>
                      <td className="py-3 px-4">
                        {lot.status === 'inactive' ? (
                          <span className="text-[var(--text-muted)]">--</span>
                        ) : (
                          <>
                            <span className="font-bold text-[var(--text-main)]">{lot.totalCapacity} chỗ</span>
                            <div className="text-[10px] text-emerald-500">
                              {lot.availableSlots} chỗ trống
                            </div>
                          </>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[var(--text-main)]">
                        {lot.status === 'inactive' ? (
                          <span className="text-[var(--text-muted)]">--</span>
                        ) : (
                          <>
                            <div>Ô tô: {(lot.pricing.hourlyCar / 1000).toFixed(0)}k/h</div>
                            <div className="text-[10px] text-[var(--text-muted)]">
                              Đêm: {(lot.pricing.overnightCar / 1000).toFixed(0)}k
                            </div>
                          </>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-col items-start gap-1">
                          {lot.status === 'inactive' ? (
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-500/15 text-slate-500 border border-slate-500/30">
                              Ngưng hoạt động
                            </span>
                          ) : (
                            <LotStatusDropdown
                              status={lot.status}
                              onChange={(newStatus) => handleToggleStatus(lot.id, newStatus)}
                            />
                          )}
                          {statusFeedback && statusFeedback.lotId === lot.id && (
                            <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 animate-in fade-in duration-200">
                              <CheckCircle2 size={11} />
                              <span>{statusFeedback.message}</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {lot.status === 'inactive' ? (
                            <button
                              onClick={() => handleReactivateLot(lot.id)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-500 text-white font-bold hover:bg-emerald-600 text-xs inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                            >
                              <RefreshCw size={13} />
                              <span>Kích hoạt lại</span>
                            </button>
                          ) : (
                            <>
                              <Link
                                to={`/admin/layout-editor?lotId=${lot.id}`}
                                className="px-3 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-bold hover:brightness-110 text-xs inline-flex items-center gap-1.5 shadow-xs"
                              >
                                <Grid3X3 size={13} />
                                <span>Xem &amp; Chỉnh sửa</span>
                              </Link>
                              <button
                                onClick={() => handleDeleteLot(lot.id)}
                                className="p-1.5 rounded-xl border border-[var(--border-main)] text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                title="Ngưng vận hành bãi đỗ"
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      <StaffTransferModal
        isOpen={isTransferModalOpen}
        onClose={() => setIsTransferModalOpen(false)}
        lots={lots.map((l) => ({ id: l.id, name: l.name, code: l.code }))}
      />
    </div>
  );
};

export default LotManagementPage;
