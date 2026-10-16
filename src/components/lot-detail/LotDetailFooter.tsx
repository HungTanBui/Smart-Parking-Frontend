import React from 'react';
import { PhoneCall, Activity } from 'lucide-react';

export const LotDetailFooter: React.FC = () => {
  return (
    <footer className="h-11 px-4 md:px-10 flex items-center justify-between border-t border-[var(--border-main)] bg-[var(--bg-surface)] text-[11px] text-[var(--text-muted)] select-none shrink-0 transition-colors font-['Be_Vietnam_Pro',sans-serif]">
      <div className="flex items-center gap-2">
        <img src="/landing/spacein-icon.png" alt="SpaceIn" className="w-4 h-4 rounded-[3px] object-contain" />
        <span>© 2026 SpaceIn Vietnam. Nền tảng đỗ xe thông minh thời gian thực.</span>
      </div>
      <div className="hidden md:flex items-center gap-4 text-[var(--text-muted)]">
        <a href="#" className="hover:text-[var(--text-main)] transition-colors">Điều khoản</a>
        <span>•</span>
        <a href="#" className="hover:text-[var(--text-main)] transition-colors">Bảo mật</a>
        <span>•</span>
        <a href="#" className="hover:text-[var(--text-main)] transition-colors">Hỗ trợ 24/7</a>
      </div>
      <div className="flex items-center gap-4">
        <span className="flex items-center gap-1.5 hover:text-[var(--text-main)] transition-colors cursor-pointer">
          <PhoneCall size={12} className="text-[var(--primary)]" />
          Hỗ trợ kỹ thuật: 1900 6868
        </span>
        <span className="flex items-center gap-1.5 text-[var(--primary)] font-semibold">
          <Activity size={12} className="animate-pulse" />
          Tình trạng cảm biến: 100% Hoạt động
        </span>
      </div>
    </footer>
  );
};

export default LotDetailFooter;
