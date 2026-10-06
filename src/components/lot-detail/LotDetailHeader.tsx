import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, User, Sun, Moon } from 'lucide-react';
import { useThemeStore } from '@/stores/useThemeStore';

interface LotDetailHeaderProps {
  lotName?: string;
  availableCount?: number;
}

export const LotDetailHeader: React.FC<LotDetailHeaderProps> = ({
  lotName = 'Tòa nhà Nguyễn Huệ Plaza',
  availableCount = 48,
}) => {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useThemeStore();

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

      {/* Right: Actions (Theme Toggle, User Profile) */}
      <div className="flex items-center gap-2.5">
        {/* Dark/Light mode button */}
        <button
          id="btn-theme-toggle"
          onClick={toggleTheme}
          className="p-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] transition-colors shadow-xs"
          title={theme === 'dark' ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'}
        >
          {theme === 'dark' ? <Sun size={17} className="text-amber-400" /> : <Moon size={17} className="text-emerald-700" />}
        </button>

        <div className="w-8 h-8 rounded-full bg-[var(--primary)] text-[var(--on-primary)] flex items-center justify-center font-bold text-xs shadow-sm">
          <User size={16} />
        </div>
      </div>
    </header>
  );
};

export default LotDetailHeader;
