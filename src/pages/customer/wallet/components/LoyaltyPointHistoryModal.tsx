import React, { useState, useEffect } from 'react';
import {
  X,
  History,
  Coins,
  Gift,
  Sparkles,
  TrendingUp,
  Clock,
} from 'lucide-react';
import { useWalletStore } from '@/stores/useWalletStore';

interface LoyaltyPointHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LoyaltyPointHistoryModal: React.FC<LoyaltyPointHistoryModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { wallet, pointHistory, fetchPointHistory } = useWalletStore();
  const [filterType, setFilterType] = useState<'all' | 'earn' | 'redeem'>('all');

  useEffect(() => {
    if (isOpen) {
      fetchPointHistory();
    }
  }, [isOpen, fetchPointHistory]);

  if (!isOpen) return null;

  const currentPoints = wallet?.points ?? 0;

  // Tính tổng điểm đã cộng và đã trừ
  const totalEarned = pointHistory
    .filter((p) => p.points > 0)
    .reduce((sum, p) => sum + p.points, 0);

  const totalRedeemed = Math.abs(
    pointHistory
      .filter((p) => p.points < 0)
      .reduce((sum, p) => sum + p.points, 0)
  );

  const filteredHistory = pointHistory.filter((item) => {
    if (filterType === 'earn') return item.points > 0;
    if (filterType === 'redeem') return item.points < 0;
    return true;
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="point-history-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200"
    >
      <div className="relative w-full max-w-lg rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] p-5 sm:p-6 shadow-2xl text-[var(--text-main)] max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[var(--border-main)] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 shadow-xs">
              <History size={20} />
            </div>
            <div>
              <h2 id="point-history-title" className="text-sm sm:text-base font-medium text-[var(--text-main)]">
                Lịch sử điểm thưởng SPACEIN
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Theo dõi biến động cộng điểm và đổi quà của hội viên
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Summary Card */}
        <div className="grid grid-cols-3 gap-2.5 my-4 p-3.5 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] shrink-0">
          <div className="text-center">
            <span className="text-[11px] text-[var(--text-muted)] block">Điểm khả dụng</span>
            <div className="flex items-baseline justify-center gap-0.5 mt-0.5">
              <span className="text-sm sm:text-base font-semibold text-amber-500 tabular-nums">
                {currentPoints.toLocaleString('vi-VN')}
              </span>
              <span className="text-[10px] font-medium text-amber-500">pts</span>
            </div>
          </div>

          <div className="text-center border-x border-[var(--border-main)]">
            <span className="text-[11px] text-[var(--text-muted)] block">Đã tích lũy</span>
            <div className="flex items-baseline justify-center gap-0.5 mt-0.5">
              <span className="text-sm sm:text-base font-semibold text-emerald-500 tabular-nums">
                +{totalEarned.toLocaleString('vi-VN')}
              </span>
              <span className="text-[10px] font-medium text-emerald-500">pts</span>
            </div>
          </div>

          <div className="text-center">
            <span className="text-[11px] text-[var(--text-muted)] block">Đã sử dụng</span>
            <div className="flex items-baseline justify-center gap-0.5 mt-0.5">
              <span className="text-sm sm:text-base font-semibold text-rose-500 tabular-nums">
                -{totalRedeemed.toLocaleString('vi-VN')}
              </span>
              <span className="text-[10px] font-medium text-rose-500">pts</span>
            </div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-2 mb-3 shrink-0">
          <button
            type="button"
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
              filterType === 'all'
                ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            Tất cả ({pointHistory.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterType('earn')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer flex items-center gap-1 ${
              filterType === 'earn'
                ? 'bg-emerald-500 text-white shadow-xs'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            <TrendingUp size={13} />
            <span>Cộng điểm (+)</span>
          </button>
          <button
            type="button"
            onClick={() => setFilterType('redeem')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer flex items-center gap-1 ${
              filterType === 'redeem'
                ? 'bg-rose-500 text-white shadow-xs'
                : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            <Gift size={13} />
            <span>Trừ điểm (-)</span>
          </button>
        </div>

        {/* History List */}
        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-[220px]">
          {filteredHistory.length === 0 ? (
            <div className="text-center py-10 text-[var(--text-muted)]">
              <Sparkles size={32} className="mx-auto mb-2 opacity-30" />
              <p className="text-xs">Chưa có bản ghi biến động điểm nào</p>
            </div>
          ) : (
            filteredHistory.map((item) => {
              const isEarn = item.points > 0;
              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between gap-3 hover:border-amber-500/30 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        isEarn
                          ? 'bg-amber-500/15 border-amber-500/30 text-amber-500'
                          : 'bg-pink-500/15 border-pink-500/30 text-pink-500'
                      }`}
                    >
                      {isEarn ? <Coins size={20} /> : <Gift size={20} />}
                    </div>

                    <div>
                      <span className="font-medium text-xs sm:text-sm text-[var(--text-main)] block">
                        {item.title}
                      </span>
                      <p className="text-[11px] text-[var(--text-muted)] mt-0.5 line-clamp-1">
                        {item.description}
                      </p>
                      <div className="flex items-center gap-2 mt-1 text-[10px] text-[var(--text-muted)]">
                        <span className="flex items-center gap-1">
                          <Clock size={11} />
                          {new Date(item.timestamp).toLocaleString('vi-VN', {
                            timeZone: 'Asia/Ho_Chi_Minh',
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </span>
                        <span>•</span>
                        <span>Số dư: {item.balanceAfter.toLocaleString('vi-VN')} pts</span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`font-semibold text-sm sm:text-sm tabular-nums ${
                        isEarn ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {isEarn ? `+${item.points.toLocaleString('vi-VN')}` : item.points.toLocaleString('vi-VN')}
                    </span>
                    <span className="text-[10px] font-medium text-[var(--text-muted)] block">pts</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

