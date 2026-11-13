import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  ArrowDownLeft,
  Send,
  Landmark,
  Banknote,
  MapPin,
  Car,
  RotateCcw,
  Gift,
  Receipt,
  Clock,
  Calendar,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { WalletTransaction, WalletTransactionType } from '@/domain/entities/wallet.entity';

interface TransactionHistoryListProps {
  transactions: WalletTransaction[];
  isLoading?: boolean;
  onSelectTransaction: (tx: WalletTransaction) => void;
  onOpenTopup: () => void;
}

const PAGE_SIZE = 5;

export const TransactionHistoryList: React.FC<TransactionHistoryListProps> = ({
  transactions,
  isLoading = false,
  onSelectTransaction,
  onOpenTopup,
}) => {
  const [filterType, setFilterType] = useState<string>('all');
  const [filterPeriod, setFilterPeriod] = useState<'all' | 'today' | '7days' | '30days'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);

  const filteredTransactions = useMemo(() => {
    let result = [...transactions];

    // Filter by type
    if (filterType !== 'all') {
      if (filterType === 'payment') {
        result = result.filter(
          (t) => t.type === 'parking_fee' || t.type === 'reservation_fee' || t.type === 'subscription_fee'
        );
      } else if (filterType === 'transfer') {
        result = result.filter((t) => t.type === 'transfer');
      } else {
        result = result.filter((t) => t.type === filterType);
      }
    }

    // Filter by period
    if (filterPeriod !== 'all') {
      const now = Date.now();
      const oneDay = 24 * 60 * 60 * 1000;
      result = result.filter((t) => {
        const txTime = new Date(t.timestamp).getTime();
        const diff = now - txTime;
        if (filterPeriod === 'today') return diff <= oneDay;
        if (filterPeriod === '7days') return diff <= 7 * oneDay;
        if (filterPeriod === '30days') return diff <= 30 * oneDay;
        return true;
      });
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (t) =>
          t.code.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          (t.lotName && t.lotName.toLowerCase().includes(q)) ||
          (t.plateNumber && t.plateNumber.toLowerCase().includes(q))
      );
    }

    return result;
  }, [transactions, filterType, filterPeriod, searchQuery]);

  // Reset page whenever filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [filterType, filterPeriod, searchQuery]);

  // Calculations for pagination
  const totalPages = Math.max(1, Math.ceil(filteredTransactions.length / PAGE_SIZE));
  const paginatedTransactions = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredTransactions.slice(start, start + PAGE_SIZE);
  }, [filteredTransactions, currentPage]);

  const getTxIcon = (type: WalletTransactionType, title?: string) => {
    // Đổi điểm thưởng thì dùng icon hộp quà màu hồng
    if (
      type === 'cashback' ||
      title?.toLowerCase().includes('đổi điểm') ||
      title?.toLowerCase().includes('điểm thưởng')
    ) {
      return <Gift size={18} className="text-pink-500" />;
    }

    // Đặt trước chỗ đỗ xe thì dùng icon Point (MapPin)
    if (type === 'reservation_fee' || title?.toLowerCase().includes('đặt trước')) {
      return <MapPin size={18} className="text-sky-500" />;
    }

    // Chuyển / Nhận tiền ví
    if (type === 'transfer') {
      if (title?.toLowerCase().includes('nhận tiền')) {
        return <ArrowDownLeft size={18} className="text-emerald-500" />;
      }
      return <Send size={18} className="text-blue-500" />;
    }

    // Thanh toán phí đỗ xe / gửi xe thì là icon ô tô
    if (
      type === 'parking_fee' ||
      type === 'subscription_fee' ||
      title?.toLowerCase().includes('thanh toán đỗ xe') ||
      title?.toLowerCase().includes('phí gửi xe')
    ) {
      return <Car size={18} className="text-zinc-900 dark:text-zinc-100" />;
    }

    switch (type) {
      case 'topup':
        return <Banknote size={18} className="text-emerald-500" />;
      case 'withdraw':
        return <Landmark size={18} className="text-amber-500" />;
      case 'refund':
        return <RotateCcw size={18} className="text-purple-500" />;
      case 'adjustment':
        return <Receipt size={18} className="text-amber-500" />;
      default:
        return <Receipt size={18} className="text-[var(--text-muted)]" />;
    }
  };

  const filterTabs = [
    { id: 'all', label: 'Tất cả' },
    { id: 'topup', label: 'Nạp tiền (+)' },
    { id: 'payment', label: 'Thanh toán (-)' },
    { id: 'transfer', label: 'Chuyển / Nhận' },
    { id: 'withdraw', label: 'Rút tiền' },
    { id: 'refund', label: 'Hoàn tiền' },
    { id: 'adjustment', label: 'Điều chỉnh' },
  ];

  return (
    <div className="w-full rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-sm p-5 sm:p-6 space-y-5">
      {/* Header & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-base text-[var(--text-main)] flex items-center gap-2">
            <Clock size={18} className="text-[var(--primary)]" />
            <span>Lịch sử biến động số dư</span>
          </h3>

        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-64">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm mã đơn, bãi xe, biển số..."
            className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] focus:border-[var(--primary)] text-xs text-[var(--text-main)] focus:outline-none"
          />
        </div>
      </div>

      {/* Filter Row: Type Pills & Period Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[var(--border-main)]">
        {/* Type Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full">
          {filterTabs.map((tab) => {
            const isActive = filterType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${isActive
                  ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                  : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                  }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Period Selector */}
        <div className="flex items-center gap-2">
          <select
            aria-label="Khoảng thời gian"
            value={filterPeriod}
            onChange={(e) => setFilterPeriod(e.target.value as any)}
            className="px-2.5 py-1 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-xs font-medium text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] cursor-pointer"
          >
            <option value="all">Toàn bộ thời gian</option>
            <option value="today">Hôm nay</option>
            <option value="7days">7 ngày qua</option>
            <option value="30days">Tháng này</option>
          </select>
        </div>
      </div>

      {/* Transaction List Body */}
      {isLoading ? (
        <div className="space-y-3 py-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 rounded-2xl bg-[var(--bg-surface-2)] animate-pulse"></div>
          ))}
        </div>
      ) : filteredTransactions.length === 0 ? (
        /* Empty State */
        <div className="py-12 flex flex-col items-center justify-center text-center p-4">
          <div className="w-16 h-16 rounded-3xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-center text-[var(--text-muted)] mb-3">
            <Receipt size={28} className="opacity-60" />
          </div>
          <div className="font-bold text-sm text-[var(--text-main)] mb-1">Không tìm thấy giao dịch nào</div>
          <p className="text-xs text-[var(--text-muted)] max-w-xs mb-4">
            {transactions.length === 0
              ? 'Ví của bạn chưa phát sinh giao dịch nào. Hãy nạp tiền để trải nghiệm đỗ xe 1 chạm!'
              : 'Không có giao dịch nào khớp với bộ lọc hoặc từ khóa tìm kiếm.'}
          </p>
          {transactions.length === 0 && (
            <button
              onClick={onOpenTopup}
              className="px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-bold text-xs shadow-md shadow-[var(--primary-glow)] hover:opacity-95 transition-all cursor-pointer"
            >
              Nạp tiền lần đầu
            </button>
          )}
        </div>
      ) : (
        /* List Rows */
        <div className="space-y-4">
          <div className="divide-y divide-[var(--border-main)] border border-[var(--border-main)] rounded-2xl overflow-hidden">
            {paginatedTransactions.map((tx) => {
              const isPlus = tx.amount > 0;
              const dateStr = new Date(tx.timestamp).toLocaleString('vi-VN', {
                timeZone: 'Asia/Ho_Chi_Minh',
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={tx.id}
                  onClick={() => onSelectTransaction(tx)}
                  className="p-3.5 sm:p-4 flex items-center justify-between gap-3 bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer group"
                >
                  {/* Left: Icon & Info */}
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-xs">
                      {getTxIcon(tx.type, tx.title)}
                    </div>

                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-[var(--text-main)] truncate group-hover:text-[var(--primary)] transition-colors">
                        {tx.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate max-w-[260px] sm:max-w-md">
                        {tx.lotName ? `${tx.lotName} • ` : ''}
                        {tx.plateNumber ? `Biển số ${tx.plateNumber} • ` : ''}
                        {tx.description}
                      </div>
                      <div className="text-[10px] text-[var(--text-dim)] mt-0.5">{dateStr}</div>
                    </div>
                  </div>

                  {/* Right: Amount & Status Badge */}
                  <div className="text-right shrink-0">
                    <div
                      className={`text-sm sm:text-base font-bold tabular-nums ${isPlus ? 'text-emerald-500' : 'text-[var(--text-main)]'
                        }`}
                    >
                      {isPlus ? '+' : ''}
                      {tx.amount.toLocaleString('vi-VN')} ₫
                    </div>

                    {tx.status === 'pending' && (
                      <span className="inline-block mt-0.5 px-2 py-0.2 rounded-full text-[9px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/20">
                        Đang xử lý
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Controls */}
          {filteredTransactions.length > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 text-xs text-[var(--text-muted)]">
              {/* Range info */}
              <div className="flex items-center gap-3">
                <span>
                  Hiển thị <span className="font-semibold text-[var(--text-main)]">{(currentPage - 1) * PAGE_SIZE + 1}</span> -{' '}
                  <span className="font-semibold text-[var(--text-main)]">
                    {Math.min(currentPage * PAGE_SIZE, filteredTransactions.length)}
                  </span>{' '}
                  trên <span className="font-semibold text-[var(--text-main)]">{filteredTransactions.length}</span> giao dịch
                </span>
              </div>

              {/* Page Number Buttons */}
              {totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-2.5 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-[var(--text-main)] transition-colors flex items-center gap-1 cursor-pointer"
                    title="Trang trước"
                  >
                    <ChevronLeft size={14} />
                    <span className="hidden sm:inline">Trước</span>
                  </button>

                  <div className="flex items-center gap-1">
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
                      const isActive = page === currentPage;
                      return (
                        <button
                          key={page}
                          type="button"
                          onClick={() => setCurrentPage(page)}
                          className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl text-xs font-bold transition-all cursor-pointer ${isActive
                            ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                            : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] border border-[var(--border-main)]'
                            }`}
                        >
                          {page}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="px-2.5 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-[var(--text-main)] transition-colors flex items-center gap-1 cursor-pointer"
                    title="Trang sau"
                  >
                    <span className="hidden sm:inline">Sau</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
