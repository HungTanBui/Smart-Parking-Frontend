import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, Heart, Share2, User, Sun, Moon } from 'lucide-react';
import { useThemeStore } from '@/stores/useThemeStore';

interface LotDetailHeaderProps {
  lotName?: string;
  activeTab: 'overview' | 'map' | 'pricing';
  onTabChange: (tab: 'overview' | 'map' | 'pricing') => void;
  availableCount?: number;
}

export const LotDetailHeader: React.FC<LotDetailHeaderProps> = ({
  lotName = 'Tòa nhà Nguyễn Huệ Plaza',
  activeTab,
  onTabChange,
  availableCount = 48,
}) => {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useThemeStore();
  const [isFavorite, setIsFavorite] = React.useState(false);

  return (
    <header className="h-16 px-4 md:px-6 flex items-center justify-between border-b border-[var(--border-main)] bg-[var(--bg-surface)] select-none shrink-0 transition-colors">
      {/* Left: Back & Title & Status Badges */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate('/lots')}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-sm font-medium transition-colors text-[var(--text-main)]"
          title="Quay lại danh sách bãi xe"
        >
          <ChevronLeft size={16} />
          <span className="hidden sm:inline">Tìm bãi xe</span>
        </button>

        <h1 className="text-base md:text-lg font-bold text-[var(--text-main)] tracking-tight">
          {lotName}
        </h1>

        <div className="hidden sm:flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)]">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] animate-pulse" />
            Hoạt động
          </span>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--bg-surface-2)] text-[var(--text-muted)] border border-[var(--border-main)]">
            Còn {availableCount} chỗ
          </span>
        </div>
      </div>

      {/* Center: Tabs [Tổng quan] [Sơ đồ chỗ] [Bảng giá] */}
      <nav className="flex items-center gap-1 bg-[var(--bg-surface-2)] p-1 rounded-xl border border-[var(--border-main)]">
        <button
          type="button"
          onClick={() => onTabChange('overview')}
          className={`px-4 py-1.5 rounded-lg text-xs md:text-sm font-semibold transition-all ${
            activeTab === 'overview'
              ? 'bg-[var(--primary)] text-black dark:text-[#0b140e] shadow-sm font-bold'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
          }`}
        >
          Tổng quan
        </button>
        <button
          type="button"
          onClick={() => onTabChange('map')}
          className={`px-4 py-1.5 rounded-lg text-xs md:text-sm font-semibold transition-all ${
            activeTab === 'map'
              ? 'bg-[var(--primary)] text-black dark:text-[#0b140e] shadow-sm font-bold'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
          }`}
        >
          Sơ đồ chỗ
        </button>
        <button
          type="button"
          onClick={() => onTabChange('pricing')}
          className={`px-4 py-1.5 rounded-lg text-xs md:text-sm font-semibold transition-all ${
            activeTab === 'pricing'
              ? 'bg-[var(--primary)] text-black dark:text-[#0b140e] shadow-sm font-bold'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
          }`}
        >
          Bảng giá
        </button>
      </nav>

      {/* Right: Actions (Theme Toggle, Like, Share, User) */}
      <div className="flex items-center gap-2">
        {/* Dark/Light mode button */}
        <button
          id="btn-theme-toggle"
          onClick={toggleTheme}
          className="p-2 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] transition-colors"
          title={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        >
          {theme === 'dark' ? <Sun size={17} className="text-amber-400" /> : <Moon size={17} className="text-emerald-700" />}
        </button>

        <button
          onClick={() => setIsFavorite(!isFavorite)}
          className={`p-2 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] transition-colors ${
            isFavorite ? 'text-rose-500 fill-rose-500' : 'text-[var(--text-main)]'
          }`}
          title="Yêu thích bãi xe này"
        >
          <Heart size={17} className={isFavorite ? 'fill-current' : ''} />
        </button>

        <button
          onClick={() => {
            if (navigator.share) {
              navigator.share({ title: lotName, url: window.location.href }).catch(() => {});
            } else {
              navigator.clipboard?.writeText(window.location.href);
              alert('Đã sao chép liên kết bãi đỗ!');
            }
          }}
          className="p-2 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] transition-colors"
          title="Chia sẻ"
        >
          <Share2 size={17} />
        </button>

        <div className="w-8 h-8 rounded-full bg-[var(--primary)] text-black dark:text-[#0b140e] flex items-center justify-center font-bold text-xs shadow-sm">
          <User size={16} />
        </div>
      </div>
    </header>
  );
};

export default LotDetailHeader;
