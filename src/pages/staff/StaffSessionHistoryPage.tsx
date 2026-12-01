import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  RefreshCw,
  X,
  ChevronLeft,
  ChevronRight,
  Car,
  ShieldAlert,
} from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import SessionDetailModal from '@/components/checkin/SessionDetailModal';
import {
  checkinService,
  SessionHistoryItem,
  peakSurchargeNote,
} from '@/services/api/checkin.service';
import { useUserStore } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';

type StatusFilter = 'All' | 'Active' | 'Completed' | 'LostTicket';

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
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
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
  const loadHistory = async () => {
    const reqId = ++historyRequestSeqRef.current;
    if (isStaffWithoutLot) {
      setItems([]);
      setTotalCount(0);
      setTotalPages(1);
      setLoadError(null);
      return;
    }
    setIsLoading(true);
    setLoadError(null);
    try {
      const res = await checkinService.getSessionHistory({
        search: debouncedSearch,
        status: statusFilter,
        lotId: effectiveLotId,
        page,
        pageSize,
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
      setLoadError(err?.message || 'Không thể tải lịch sử gửi xe từ máy chủ.');
    } finally {
      if (reqId === historyRequestSeqRef.current) {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    loadHistory();
  }, [debouncedSearch, statusFilter, page, effectiveLotId]);

  return (
    <div className="min-h-screen w-full flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] transition-colors">
      {/* Header SPACEIN chung của hệ thống với tab Lịch sử active */}
      <LotDetailHeader activeTab="history" />

      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-24 md:pb-6 flex flex-col gap-4">
        {isStaffWithoutLot ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 sm:p-12 text-center bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl my-6 shadow-sm animate-in fade-in duration-200">
            <div className="w-16 h-16 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 mb-4 shadow-xs">
              <ShieldAlert className="size-8" />
            </div>
            <h2 className="text-xl font-bold text-[var(--text-main)] mb-2">Chưa Được Phân Công Bãi Trực</h2>
            <p className="text-sm text-[var(--text-muted)] max-w-md mb-6 leading-relaxed">
              Tài khoản nhân viên của bạn hiện tại chưa được gán vào bất kỳ bãi đỗ xe nào trong hệ thống. Vui lòng liên hệ Quản trị viên (Admin) hoặc Trưởng ca để được phân công trước khi xem lịch sử hoạt động xe vào/ra.
            </p>
          </div>
        ) : (
          <>
        {/* Thanh tiêu đề và công cụ lọc (Monochrome / Tối giản) */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-[var(--text-main)]">
              Lịch sử hoạt động bãi xe
            </h1>

            {currentLot ? (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-[var(--text-muted)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-main)]">
                <span>{currentLot.name}</span>
              </div>
            ) : isStaff && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs font-semibold text-amber-500">
                <span>Chưa phân công bãi trực</span>
              </div>
            )}
          </div>

          {/* Bộ lọc trạng thái (All | Đang đỗ | Đã ra | Mất vé) */}
          <div className="flex items-center gap-1 p-1 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface-2)] shrink-0 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setStatusFilter('All');
                setPage(1);
              }}
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${statusFilter === 'All'
                ? 'bg-[var(--primary)] text-[var(--bg-surface)]'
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
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${statusFilter === 'Active'
                ? 'bg-blue-600 text-white'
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
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${statusFilter === 'Completed'
                ? 'bg-[var(--primary)] text-white'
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
              className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${statusFilter === 'LostTicket'
                ? 'bg-[var(--status-occ)] text-white'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
            >
              Mất vé
            </button>
          </div>
        </div>

        {/* Thanh Search tìm kiếm biển số / mã phiên + nút làm mới */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[var(--text-muted)] pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm theo biển số vào, ra, ô đỗ hoặc số vé (6 ký tự cuối)..."
              className="w-full h-9.5 pl-9 pr-9 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs sm:text-sm font-medium text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--text-main)] transition-colors"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                aria-label="Xóa tìm kiếm"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={loadHistory}
            disabled={isLoading}
            aria-label="Làm mới danh sách"
            className="h-9.5 px-3 sm:px-4 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--border-main)]/20 text-xs sm:text-sm font-semibold text-[var(--text-main)] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`size-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Làm mới</span>
          </button>
        </div>

        {/* Bảng danh sách tối giản (Monochrome Table) */}
        <div className="w-full rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-semibold text-[11px] sm:text-xs uppercase tracking-wider select-none">
                  <th className="py-2.5 px-3 sm:px-4">Số vé</th>
                  <th className="py-2.5 px-3 sm:px-4">Biển số vào</th>
                  <th className="py-2.5 px-3 sm:px-4">Biển số ra</th>
                  <th className="py-2.5 px-3 sm:px-4">Ô đỗ</th>
                  <th className="py-2.5 px-3 sm:px-4">Thời gian vào</th>
                  <th className="py-2.5 px-3 sm:px-4">Thời gian ra</th>
                  <th className="py-2.5 px-3 sm:px-4">Thời lượng</th>
                  <th className="py-2.5 px-3 sm:px-4">Phí gửi</th>
                  <th className="py-2.5 px-3 sm:px-4 text-center">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-main)]/60">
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
                            <button
                              type="button"
                              onClick={() => void loadHistory()}
                              className="mt-1 px-3 py-1.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-xs font-semibold text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            >
                              Thử lại
                            </button>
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
                        <td className="py-2.5 px-3 sm:px-4 whitespace-nowrap">
                          <span className="font-medium text-[var(--text-main)]">
                            {item.checkInTime}
                          </span>
                          <span className="text-[var(--text-muted)] ml-1 text-xs">
                            {item.checkInDate}
                          </span>
                        </td>

                        {/* Thời gian ra */}
                        <td className="py-2.5 px-3 sm:px-4 whitespace-nowrap">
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
                        <td className="py-2.5 px-3 sm:px-4 whitespace-nowrap font-medium text-[var(--text-main)]">
                          {item.totalDuration || '--'}
                        </td>

                        {/* Phí gửi xe */}
                        <td className="py-2.5 px-3 sm:px-4 whitespace-nowrap font-semibold text-[var(--text-main)]">
                          {item.totalFee > 0 ? `${item.totalFee.toLocaleString('vi-VN')} ₫` : '0 ₫'}
                          {peakSurchargeNote({ ...item, fee: item.totalFee }) === 'included' && (
                            <span data-testid="history-peak-surcharge" className="ml-1 text-xs font-normal text-[var(--text-muted)]">
                              (gồm phụ thu {(item.peakSurchargeVnd ?? 0).toLocaleString('vi-VN')} ₫)
                            </span>
                          )}
                        </td>

                        {/* Trạng thái */}
                        <td className="py-2.5 px-3 sm:px-4 whitespace-nowrap text-center">
                          <div className="inline-flex items-center justify-center gap-1.5">
                            <span
                              className={`inline-block px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${isActive
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-[var(--primary)] bg-[var(--primary)] text-white'
                                }`}
                            >
                              {isActive ? 'Đang đỗ' : 'Đã ra bãi'}
                            </span>
                            {item.hasLostTicket && (
                              <span className="inline-block px-2.5 py-0.5 rounded-md text-[11px] font-semibold border border-[var(--status-occ)] bg-[var(--status-occ)] text-white">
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
            <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-muted)]">
              <div>
                Trang <span className="font-semibold text-[var(--text-main)]">{page}</span> /{' '}
                <span>{totalPages}</span> ({totalCount} kết quả)
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1 || isLoading}
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                  className="px-2.5 py-1 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--border-main)]/20 disabled:opacity-40 transition-colors cursor-pointer inline-flex items-center gap-1"
                >
                  <ChevronLeft className="size-3.5" />
                  <span>Trước</span>
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages || isLoading}
                  onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
                  className="px-2.5 py-1 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--border-main)]/20 disabled:opacity-40 transition-colors cursor-pointer inline-flex items-center gap-1"
                >
                  <span>Sau</span>
                  <ChevronRight className="size-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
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
