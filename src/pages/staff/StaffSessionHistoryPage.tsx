import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Search,
  RefreshCw,
  X,
  ChevronLeft,
  ChevronRight,
  Car,
  FlaskConical,
  History,
  ScanFace,
  ShieldAlert,
  SkipForward,
} from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import { Card, SecondaryButton } from '@/components/admin/AdminUi';
import { ManagerLotBadge, ManagerPageHeader } from '@/components/manager/ManagerPageHeader';
import SessionDetailModal from '@/components/checkin/SessionDetailModal';
import { ApiError } from '@/services/api/apiClient';
import {
  checkinService,
  SessionHistoryItem,
  peakSurchargeNote,
} from '@/services/api/checkin.service';
import { formatPenaltySurchargeLabel } from '@/services/api/pricing.types';
import { useUserStore } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import { isStaffDemoBypassEnabled, setStaffDemoBypassEnabled } from '@/utils/staffDemoBypass';

type StatusFilter = 'All' | 'Active' | 'Completed' | 'LostTicket';
type SortField = 'default' | 'entryTime' | 'exitTime' | 'duration' | 'fee';
type SortDir = 'asc' | 'desc';

type SortableColumn = Exclude<SortField, 'default'>;

const SORT_OPTIONS: { value: `${SortField}:${SortDir}`; label: string }[] = [
  { value: 'default:desc', label: 'Sắp xếp: Mới nhất' },
  { value: 'entryTime:desc', label: 'Thời gian vào (Mới nhất)' },
  { value: 'entryTime:asc', label: 'Thời gian vào (Cũ nhất)' },
  { value: 'exitTime:desc', label: 'Thời gian ra (Mới nhất)' },
  { value: 'exitTime:asc', label: 'Thời gian ra (Cũ nhất)' },
  { value: 'duration:desc', label: 'Thời lượng (Dài nhất)' },
  { value: 'duration:asc', label: 'Thời lượng (Ngắn nhất)' },
  { value: 'fee:desc', label: 'Phí gửi (Cao nhất)' },
  { value: 'fee:asc', label: 'Phí gửi (Thấp nhất)' },
];

export const StaffSessionHistoryPage: React.FC = () => {
  const { role, assignedLots } = useUserStore();
  const { activeLotId } = useParkingLotStore();

  const isStaff = role === 'staff';
  const effectiveLotId = (isStaff ? (activeLotId || assignedLots[0]?.id) : activeLotId) || undefined;
  const currentLot = assignedLots?.find((l) => l.id === effectiveLotId) || assignedLots?.[0];
  const isStaffWithoutLot = isStaff && (!assignedLots || assignedLots.length === 0 || !effectiveLotId);
  const [items, setItems] = useState<SessionHistoryItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(15);
  const [totalPages, setTotalPages] = useState(1);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [sortBy, setSortBy] = useState<SortField>('default');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadErrorStatus, setLoadErrorStatus] = useState<number | null>(null);
  const [demoBypassed, setDemoBypassed] = useState<boolean>(() => isStaffDemoBypassEnabled());
  const [selectedSession, setSelectedSession] = useState<SessionHistoryItem | null>(null);
  const historyRequestSeqRef = useRef(0);

  // Debounce search input (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setPage(1); // Reset to page 1 on new search
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Load history from Backend API
  const loadHistory = useCallback(async () => {
    const reqId = ++historyRequestSeqRef.current;
    if (isStaffWithoutLot) {
      setItems([]);
      setTotalCount(0);
      setTotalPages(1);
      setLoadError(null);
      setLoadErrorStatus(null);
      return;
    }
    setIsLoading(true);
    setLoadError(null);
    setLoadErrorStatus(null);
    try {
      const res = await checkinService.getSessionHistory({
        search: debouncedSearch,
        status: statusFilter,
        lotId: effectiveLotId,
        page,
        pageSize,
        ...(sortBy !== 'default' ? { sortBy, sortDir } : {}),
      });
      if (reqId !== historyRequestSeqRef.current) return;
      setItems(res.items || []);
      setTotalCount(res.totalCount || 0);
      setTotalPages(res.totalPages || 1);
    } catch (err: any) {
      if (reqId !== historyRequestSeqRef.current) return;
      setItems([]);
      setTotalCount(0);
      setTotalPages(1);
      setLoadErrorStatus(err instanceof ApiError ? (err.status ?? null) : null);
      setLoadError(err?.message || 'Không thể tải lịch sử gửi xe từ máy chủ.');
    } finally {
      if (reqId === historyRequestSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [isStaffWithoutLot, debouncedSearch, statusFilter, effectiveLotId, page, pageSize, sortBy, sortDir]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory, demoBypassed]);

  const toggleSortColumn = (column: SortableColumn) => {
    if (sortBy === column) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(column);
      setSortDir('desc');
    }
    setPage(1);
  };

  const renderSortIcon = (column: SortableColumn) => {
    if (sortBy !== column) {
      return <ArrowUpDown className="size-3.5 text-[var(--text-dim)]" aria-hidden="true" />;
    }
    return sortDir === 'asc'
      ? <ArrowUp className="size-3.5 text-[var(--primary)]" aria-hidden="true" />
      : <ArrowDown className="size-3.5 text-[var(--primary)]" aria-hidden="true" />;
  };

  const columnAriaSort = (column: SortableColumn): 'ascending' | 'descending' | 'none' =>
    sortBy !== column ? 'none' : sortDir === 'asc' ? 'ascending' : 'descending';

  const handleEnableDemoBypass = () => {
    setStaffDemoBypassEnabled(true);
    setDemoBypassed(true);
  };

  const handleDisableDemoBypass = () => {
    setStaffDemoBypassEnabled(false);
    setDemoBypassed(false);
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] transition-colors">
      {/* Header SPACEIN chung của hệ thống với tab Lịch sử active */}
      <LotDetailHeader activeTab="history" />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-6 flex flex-col gap-5">
        {isStaffWithoutLot ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 sm:p-12 text-center bg-[var(--bg-surface)] border border-dashed border-[var(--border-main)] rounded-2xl my-4 shadow-xs animate-in fade-in duration-200">
            <div className="w-16 h-16 rounded-2xl bg-[var(--status-warning-bg)] border border-[var(--status-warning-border)] flex items-center justify-center text-[var(--status-res-text)] mb-4 shadow-xs">
              <ShieldAlert className="size-8" />
            </div>
            <h2 className="text-xl font-bold text-[var(--text-main)] mb-2">Chưa Được Phân Công Bãi Trực</h2>
            <p className="text-sm text-[var(--text-muted)] max-w-md mb-6 leading-relaxed">
              Tài khoản nhân viên của bạn hiện tại chưa được gán vào bất kỳ bãi đỗ xe nào trong hệ thống. Vui lòng liên hệ Quản trị viên (Admin) hoặc Trưởng ca để được phân công trước khi xem lịch sử hoạt động xe vào/ra.
            </p>
          </div>
        ) : (
          <>
            <ManagerPageHeader
              icon={<History size={20} />}
              title="Lịch sử hoạt động bãi xe"
              subtitle="Theo dõi các phiên gửi xe vào ra, thời lượng đỗ và phí thu tại bãi."
              actions={
                currentLot ? (
                  <ManagerLotBadge name={currentLot.name} />
                ) : isStaff ? (
                  <span className="inline-flex items-center px-3 py-1.5 rounded-xl border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-xs font-semibold text-[var(--status-res-text)]">
                    Chưa phân công bãi trực
                  </span>
                ) : undefined
              }
            />

            {isStaff && demoBypassed && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-4 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2 text-[var(--text-main)]">
                  <span className="inline-flex items-center gap-1 rounded-md border border-[var(--status-warning-border)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--status-res-text)]">
                    <FlaskConical className="size-3" aria-hidden="true" />
                    DEMO
                  </span>
                  <span>
                    Đang xem lịch sử ở chế độ Demo (bỏ qua kiểm tra ca làm).
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleDisableDemoBypass}
                  className="cursor-pointer rounded-xl border border-[var(--status-warning-border)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--status-res-text)] transition-colors hover:bg-[var(--bg-surface-2)]"
                >
                  Bật lại kiểm tra ca
                </button>
              </div>
            )}

            {/* Thanh công cụ tìm kiếm & bộ lọc trạng thái */}
            <Card className="p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--text-muted)] pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Tìm theo biển số vào, ra, ô đỗ hoặc số vé (6 ký tự cuối)..."
                  className="w-full h-10 pl-10 pr-9 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs sm:text-sm font-medium ![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)] transition-colors"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                    aria-label="Xóa tìm kiếm"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              {/* Bộ sắp xếp & Bộ lọc trạng thái (All | Đang đỗ | Đã ra | Mất vé) */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="relative flex items-center">
                  <ArrowUpDown
                    className="size-3.5 text-[var(--text-muted)] pointer-events-none absolute left-3"
                    aria-hidden="true"
                  />
                  <select
                    aria-label="Sắp xếp lịch sử"
                    value={`${sortBy}:${sortDir}`}
                    onChange={(e) => {
                      const [nextField, nextDir] = e.target.value.split(':') as [SortField, SortDir];
                      setSortBy(nextField);
                      setSortDir(nextDir);
                      setPage(1);
                    }}
                    className="h-10 pl-8 pr-3 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs font-semibold text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] cursor-pointer transition-colors"
                  >
                    {SORT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1 p-1 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] shrink-0 text-xs font-semibold overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('All');
                      setPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      statusFilter === 'All'
                        ? 'bg-[var(--primary)] text-[var(--on-primary)] font-bold shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    Tất cả
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('Active');
                      setPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      statusFilter === 'Active'
                        ? 'bg-[var(--status-info)] text-[var(--on-primary)] font-bold shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    Đang đỗ
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('Completed');
                      setPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      statusFilter === 'Completed'
                        ? 'bg-[var(--primary)] text-[var(--on-primary)] font-bold shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    Đã ra bãi
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('LostTicket');
                      setPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      statusFilter === 'LostTicket'
                        ? 'bg-[var(--status-error)] text-[var(--on-primary)] font-bold shadow-xs'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    Mất vé
                  </button>
                </div>

                <SecondaryButton
                  onClick={loadHistory}
                  disabled={isLoading}
                  aria-label="Làm mới danh sách"
                  title="Làm mới"
                  className="h-10 w-10 !px-0 justify-center shrink-0"
                >
                  <RefreshCw className={`size-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                </SecondaryButton>
              </div>
            </Card>

            {/* Bảng danh sách */}
            <Card className="w-full overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-bold text-[11px] uppercase tracking-wider select-none">
                      <th className="py-3.5 px-4">Số vé</th>
                      <th className="py-3.5 px-4">Biển số vào</th>
                      <th className="py-3.5 px-4">Biển số ra</th>
                      <th className="py-3.5 px-4">Ô đỗ</th>
                      <th className="py-3.5 px-4" aria-sort={columnAriaSort('entryTime')}>
                        <button
                          type="button"
                          onClick={() => toggleSortColumn('entryTime')}
                          className="inline-flex items-center gap-1.5 hover:text-[var(--text-main)] cursor-pointer transition-colors uppercase tracking-wider"
                        >
                          <span>Thời gian vào</span>
                          {renderSortIcon('entryTime')}
                        </button>
                      </th>
                      <th className="py-3.5 px-4" aria-sort={columnAriaSort('exitTime')}>
                        <button
                          type="button"
                          onClick={() => toggleSortColumn('exitTime')}
                          className="inline-flex items-center gap-1.5 hover:text-[var(--text-main)] cursor-pointer transition-colors uppercase tracking-wider"
                        >
                          <span>Thời gian ra</span>
                          {renderSortIcon('exitTime')}
                        </button>
                      </th>
                      <th className="py-3.5 px-4" aria-sort={columnAriaSort('duration')}>
                        <button
                          type="button"
                          onClick={() => toggleSortColumn('duration')}
                          className="inline-flex items-center gap-1.5 hover:text-[var(--text-main)] cursor-pointer transition-colors uppercase tracking-wider"
                        >
                          <span>Thời lượng</span>
                          {renderSortIcon('duration')}
                        </button>
                      </th>
                      <th className="py-3.5 px-4" aria-sort={columnAriaSort('fee')}>
                        <button
                          type="button"
                          onClick={() => toggleSortColumn('fee')}
                          className="inline-flex items-center gap-1.5 hover:text-[var(--text-main)] cursor-pointer transition-colors uppercase tracking-wider"
                        >
                          <span>Phí gửi</span>
                          {renderSortIcon('fee')}
                        </button>
                      </th>
                      <th className="py-3.5 px-4 text-center">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-main)]">
                {isLoading && items.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-[var(--text-muted)]">
                      <div className="inline-flex items-center gap-2">
                        <RefreshCw className="size-4 animate-spin" />
                        <span>Đang tải danh sách lịch sử...</span>
                      </div>
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-[var(--text-muted)]">
                      <div className="flex flex-col items-center justify-center gap-1.5">
                        <Car className="size-8 stroke-1 text-[var(--text-muted)]" />
                        {loadError ? (
                          <>
                            <span role="alert" className="font-semibold text-xs sm:text-sm text-[var(--danger-text)]">
                              {loadError}
                            </span>
                            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => void loadHistory()}
                                className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                              >
                                Thử lại
                              </button>
                              {isStaff && !demoBypassed && loadErrorStatus === 403 && (
                                <>
                                  <Link
                                    to="/staff/shifts"
                                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3 py-1.5 text-xs font-bold text-[var(--on-primary)] transition-colors hover:bg-[var(--primary-hover)] shadow-xs"
                                  >
                                    <ScanFace className="size-3.5" aria-hidden="true" />
                                    Check-in
                                  </Link>
                                  <button
                                    type="button"
                                    onClick={handleEnableDemoBypass}
                                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-3 py-1.5 text-xs font-bold text-[var(--status-res-text)] transition-colors hover:brightness-95"
                                  >
                                    <SkipForward className="size-3.5" aria-hidden="true" />
                                    Bỏ qua (Demo)
                                  </button>
                                </>
                              )}
                            </div>
                          </>
                        ) : (
                          <>
                            <span className="font-semibold text-xs sm:text-sm text-[var(--text-main)]">
                              Không tìm thấy phiên gửi xe nào
                            </span>
                            <span className="text-xs text-[var(--text-muted)]">
                              {debouncedSearch
                                ? `Không có kết quả khớp với "${debouncedSearch}".`
                                : 'Chưa có dữ liệu phiên xe vào ra trong bãi.'}
                            </span>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  items.map((item) => {
                    const isActive = item.status.toLowerCase() === 'active';
                    return (
                      <tr
                        key={item.id}
                        onClick={() => setSelectedSession(item)}
                        className="hover:bg-[var(--border-main)]/20 transition-colors cursor-pointer group"
                      >
                        {/* Số vé (US-5.5): 6 ký tự cuối in to trên vé, mã đầy đủ khi rê chuột */}
                        <td className="py-2.5 px-3 sm:px-4 whitespace-nowrap tabular-nums font-semibold tracking-wider text-[var(--text-main)]" title={item.sessionCode}>
                          {item.sessionCode ? item.sessionCode.slice(-6) : <span className="text-[var(--text-muted)]">--</span>}
                        </td>

                        {/* Biển số vào */}
                        <td className="py-2.5 px-3 sm:px-4 font-semibold text-[var(--text-main)] whitespace-nowrap">
                          {item.entryLicensePlate}
                        </td>

                        {/* Biển số ra */}
                        <td className="py-2.5 px-3 sm:px-4 whitespace-nowrap font-medium text-[var(--text-main)]">
                          {item.exitLicensePlate || (
                            <span className="text-[var(--text-muted)]">--</span>
                          )}
                        </td>

                        {/* Ô đỗ */}
                        <td className="py-2.5 px-3 sm:px-4 font-medium text-[var(--text-main)] whitespace-nowrap">
                          {item.slotCode}
                        </td>

                        {/* Thời gian vào */}
                        <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                          <span className="font-medium text-[var(--text-main)]">
                            {item.checkInTime}
                          </span>
                          <span className="text-[var(--text-muted)] ml-1 text-xs">
                            {item.checkInDate}
                          </span>
                        </td>

                        {/* Thời gian ra */}
                        <td className="py-3 px-4 whitespace-nowrap tabular-nums">
                          {item.checkOutTime && item.checkOutDate ? (
                            <>
                              <span className="font-medium text-[var(--text-main)]">
                                {item.checkOutTime}
                              </span>
                              <span className="text-[var(--text-muted)] ml-1 text-xs">
                                {item.checkOutDate}
                              </span>
                            </>
                          ) : (
                            <span className="text-[var(--text-muted)]">--</span>
                          )}
                        </td>

                        {/* Thời lượng */}
                        <td className="py-3 px-4 whitespace-nowrap tabular-nums font-medium text-[var(--text-main)]">
                          {item.totalDuration || '--'}
                        </td>

                        {/* Phí gửi xe */}
                        <td className="py-3 px-4 whitespace-nowrap tabular-nums font-semibold text-[var(--text-main)]">
                          {item.totalFee > 0 ? `${item.totalFee.toLocaleString('vi-VN')} ₫` : '0 ₫'}
                          {peakSurchargeNote({ ...item, fee: item.totalFee }) === 'included' && (
                            <span data-testid="history-peak-surcharge" className="ml-1 text-xs font-normal text-[var(--text-muted)]">
                              (gồm phụ thu {(item.peakSurchargeVnd ?? 0).toLocaleString('vi-VN')} ₫)
                            </span>
                          )}
                          {!isActive && (item.penaltySurchargeVnd ?? 0) > 0 && (
                            <span data-testid="history-penalty-surcharge" className="ml-1 text-xs font-normal text-[var(--danger-text)]">
                              ({formatPenaltySurchargeLabel(item.penaltyStartUtc)}: {(item.penaltySurchargeVnd ?? 0).toLocaleString('vi-VN')} ₫)
                            </span>
                          )}
                        </td>

                        {/* Trạng thái */}
                        <td className="py-3 px-4 whitespace-nowrap text-center">
                          <div className="inline-flex items-center justify-center gap-1.5">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                isActive
                                  ? 'bg-[var(--status-info-bg)] text-[var(--status-info)] border-[var(--status-info-border)]'
                                  : 'bg-[var(--status-success-bg)] text-[var(--status-avail-text)] border-[var(--status-success-border)]'
                              }`}
                            >
                              {isActive ? 'Đang đỗ' : 'Đã ra bãi'}
                            </span>
                            {item.hasLostTicket && (
                              <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-[var(--status-error-bg)] text-[var(--danger-text)] border-[var(--status-error-border)]">
                                Mất vé
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Phân trang */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)]/30 text-xs text-[var(--text-muted)] tabular-nums">
              <div>
                Trang <span className="font-semibold text-[var(--text-main)]">{page}</span> /{' '}
                <span>{totalPages}</span> ({totalCount} kết quả)
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1 || isLoading}
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                  className="px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 transition-colors cursor-pointer inline-flex items-center gap-1 font-semibold text-[var(--text-main)]"
                >
                  <ChevronLeft className="size-3.5" />
                  <span>Trước</span>
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages || isLoading}
                  onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                  className="px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 transition-colors cursor-pointer inline-flex items-center gap-1 font-semibold text-[var(--text-main)]"
                >
                  <span>Sau</span>
                  <ChevronRight className="size-3.5" />
                </button>
              </div>
            </div>
          )}
        </Card>
          </>
        )}
      </main>

      {/* Modal Chi Tiết Phiên Gửi Xe */}
      {selectedSession && (
        <SessionDetailModal
          session={selectedSession}
          onClose={() => setSelectedSession(null)}
        />
      )}
    </div>
  );
};

export default StaffSessionHistoryPage;
