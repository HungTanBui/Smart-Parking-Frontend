import React from 'react';
import { Award, SlidersHorizontal } from 'lucide-react';
import { WalletInfo, WalletTier } from '@/domain/entities/wallet.entity';

interface LoyaltyPointCardProps {
  wallet: WalletInfo | null;
  onRedeemPoints: () => void;
  onViewHistory?: () => void;
  onAdjustPoints?: (delta: number) => void;
  onSetPoints?: (points: number) => void;
}

interface TierLuxuryStyle {
  name: string;
  cardBg: string;
  cardBorder: string;
  glowBg: string;
  accentColor: string;
  accentGradient: string;
  tierTextGradient: string;
  buttonBg: string;
  nextTier: string;
  targetPoints: number;
  bgImage?: string;
}

const TIER_LEVEL_BASE: Record<WalletTier, number> = {
  Standard: 0,
  Silver: 500,
  Gold: 1000,
  Platinum: 2000,
  Premium: 2000,
};

const TIER_LUXURY_CONFIG: Record<WalletTier, TierLuxuryStyle> = {
  Standard: {
    name: 'Standard',
    cardBg: 'bg-zinc-950',
    cardBorder: 'border-zinc-700/50 hover:border-zinc-500/70 shadow-zinc-950/60',
    glowBg: 'from-zinc-400/20 via-zinc-600/5 to-transparent',
    accentColor: 'text-zinc-300',
    accentGradient: 'from-zinc-200 via-slate-300 to-zinc-400',
    tierTextGradient: 'text-white',
    buttonBg: 'bg-gradient-to-r from-zinc-200 via-slate-100 to-zinc-300 hover:brightness-105 active:scale-[0.99] text-zinc-950 font-bold',
    nextTier: 'Silver',
    targetPoints: 500,
    bgImage: '/textures/standard-bg.jpg',
  },
  Silver: {
    name: 'Silver',
    cardBg: 'bg-slate-200',
    cardBorder: 'border-slate-300/80 hover:border-slate-400 shadow-slate-400/30',
    glowBg: 'from-slate-200/25 via-slate-400/10 to-transparent',
    accentColor: 'text-slate-950',
    accentGradient: 'from-slate-950 via-zinc-800 to-slate-950',
    tierTextGradient: 'text-white',
    buttonBg: 'bg-slate-950 hover:bg-slate-800 text-white font-bold',
    nextTier: 'Gold',
    targetPoints: 1000,
    bgImage: '/textures/silver-bg.jpg',
  },
  Gold: {
    name: 'Gold',
    cardBg: 'bg-amber-400',
    cardBorder: 'border-amber-400/70 hover:border-amber-300 shadow-amber-400/30',
    glowBg: 'from-amber-400/30 via-yellow-500/15 to-transparent',
    accentColor: 'text-slate-950',
    accentGradient: 'from-slate-950 via-amber-950 to-slate-950',
    tierTextGradient: 'text-white',
    buttonBg: 'bg-slate-950 hover:bg-slate-800 text-white font-bold',
    nextTier: 'Premium',
    targetPoints: 2000,
    bgImage: '/textures/gold-bg.jpg',
  },
  Platinum: {
    name: 'Premium',
    cardBg: 'bg-zinc-950',
    cardBorder: 'border-rose-400/40 hover:border-rose-300/70 shadow-rose-950/50',
    glowBg: 'from-rose-500/30 via-red-600/15 to-transparent',
    accentColor: 'text-rose-300',
    accentGradient: 'from-rose-300 via-amber-200 to-rose-400',
    tierTextGradient: 'text-white',
    buttonBg: 'bg-gradient-to-r from-rose-500 via-red-500 to-amber-400 hover:brightness-110 active:scale-[0.99] text-slate-950 font-bold',
    nextTier: 'VIP Elite',
    targetPoints: 5000,
    bgImage: '/textures/premium-bg.jpg',
  },
  Premium: {
    name: 'Premium',
    cardBg: 'bg-zinc-950',
    cardBorder: 'border-rose-400/40 hover:border-rose-300/70 shadow-rose-950/50',
    glowBg: 'from-rose-500/30 via-red-600/15 to-transparent',
    accentColor: 'text-rose-300',
    accentGradient: 'from-rose-300 via-amber-200 to-rose-400',
    tierTextGradient: 'text-white',
    buttonBg: 'bg-gradient-to-r from-rose-500 via-red-500 to-amber-400 hover:brightness-110 active:scale-[0.99] text-slate-950 font-bold',
    nextTier: 'VIP Elite',
    targetPoints: 5000,
    bgImage: '/textures/premium-bg.jpg',
  },
};

export const LoyaltyPointCard: React.FC<LoyaltyPointCardProps> = ({
  wallet,
  onRedeemPoints,
  onViewHistory,
  onAdjustPoints,
  onSetPoints,
}) => {
  const currentTier: WalletTier = wallet?.tier || 'Gold';
  const tierStyle = TIER_LUXURY_CONFIG[currentTier] || TIER_LUXURY_CONFIG.Gold;
  // Nội dung bên phải và phía dưới: Chỉ có Bạc và Vàng là chữ đen, còn lại là chữ trắng
  const isDarkContent = currentTier === 'Silver' || currentTier === 'Gold';
  const points = wallet?.points ?? 5000;

  // Tính tiến độ thăng hạng: Khi đến đúng mốc chuẩn thì về mặc định (0%) chứ không để dư
  const currentLevelBase = TIER_LEVEL_BASE[currentTier] ?? 0;
  const tierRange = tierStyle.targetPoints - currentLevelBase;
  const pointsInCurrentTier = Math.max(0, points - currentLevelBase);
  const progressPercent =
    tierRange > 0
      ? Math.min(100, Math.max(0, Math.round((pointsInCurrentTier / tierRange) * 100)))
      : 100;
  const remainingPoints = Math.max(0, tierStyle.targetPoints - points);

  return (
    <div className="flex flex-col h-full justify-between">
      {/* Bìa / Tiêu đề Thẻ Loyalty Point để bên ngoài thẻ */}
      <div className="flex items-center justify-between mb-2.5 px-0.5">
        <div className="flex items-center gap-2">
          <span className="font-bold text-sm sm:text-base text-[var(--text-main)]">
            Thẻ Loyalty Point
          </span>
        </div>
      </div>

      {/* Thẻ Loyalty Point (Bìa / nhãn đã được đưa ra ngoài, bên trong thẻ thuần túy mang phong cách thẻ hội viên VIP) */}
      <div
        className={`relative rounded-3xl p-6 sm:p-7 ${tierStyle.cardBg} border shadow-xl transition-all duration-300 overflow-hidden flex flex-col justify-between flex-1 group ${tierStyle.cardBorder} min-h-[260px] sm:min-h-[280px]`}
      >
        {/* Hình nền xoay ngang cho từng hạng thẻ (Standard: đen, Silver: bạc, Gold: vàng, Premium: đỏ ruby) - Không zoom ảnh khi hover */}
        {tierStyle.bgImage && (
          <div
            className="absolute inset-0 bg-cover bg-center pointer-events-none"
            style={{ backgroundImage: `url('${tierStyle.bgImage}')` }}
          />
        )}

        {/* Phần trên: Góc trên bên trái là Lịch sử; Góc trên bên phải là Điểm tích lũy */}
        <div className="relative z-10 flex items-start justify-between gap-4">
          {/* Góc trên cùng bên trái: Lịch sử */}
          <button
            type="button"
            onClick={onViewHistory}
            className={`text-xs sm:text-[13px] font-serif italic underline hover:opacity-75 transition-opacity cursor-pointer ${isDarkContent ? 'text-slate-950' : 'text-white'}`}
            style={{
              fontFamily: '"Playfair Display", "Cormorant Garamond", Georgia, "Times New Roman", serif',
            }}
          >
            Lịch sử
          </button>

          {/* Góc trên cùng bên phải: Điểm tích lũy khả dụng ở trên, Số điểm lớn nằm ở dưới */}
          <div className="text-right select-none">
            <span
              className={`block font-serif text-xs sm:text-sm font-medium mb-0.5 ${isDarkContent ? 'text-slate-950' : 'text-white'}`}
              style={{
                fontFamily: '"Playfair Display", "Cormorant Garamond", Georgia, "Times New Roman", serif',
              }}
            >
              Điểm tích lũy khả dụng
            </span>
            <div className="flex items-baseline justify-end gap-1.5">
              <span
                className={`text-4xl sm:text-5xl lg:text-6xl font-serif font-bold tracking-tight leading-none tabular-nums ${isDarkContent ? 'text-slate-950' : 'text-white'}`}
                style={{
                  fontFamily: '"Playfair Display", "Cormorant Garamond", Georgia, "Times New Roman", serif',
                }}
              >
                {points.toLocaleString('vi-VN')}
              </span>
              <span
                className={`text-xl sm:text-2xl font-serif font-normal ${isDarkContent ? 'text-slate-950' : 'text-white'}`}
                style={{
                  fontFamily: '"Playfair Display", "Cormorant Garamond", Georgia, "Times New Roman", serif',
                }}
              >
                pts
              </span>
            </div>
          </div>
        </div>

        {/* Phần giữa: Tiến độ thăng hạng (Lên hạng... | Còn... pts) và đường line tiến độ ngang toàn thẻ */}
        <div className="relative z-10 my-auto py-3">
          <div className="flex items-center justify-between text-xs sm:text-[13px] mb-1 font-serif">
            <span
              className={`flex items-center gap-1.5 font-medium ${isDarkContent ? 'text-slate-950' : 'text-white'}`}
              style={{
                fontFamily: '"Playfair Display", "Cormorant Garamond", Georgia, "Times New Roman", serif',
              }}
            >
              <Award size={15} className={isDarkContent ? 'text-slate-950' : 'text-white'} />
              <span>Lên hạng {tierStyle.nextTier}</span>
            </span>
            <span
              className={`font-medium tabular-nums ${isDarkContent ? 'text-slate-950' : 'text-white'}`}
              style={{
                fontFamily: '"Playfair Display", "Cormorant Garamond", Georgia, "Times New Roman", serif',
              }}
            >
              {remainingPoints > 0 ? `Còn ${remainingPoints.toLocaleString('vi-VN')} pts` : 'Đã đạt tối đa'}
            </span>
          </div>

          {/* Đường line tiến độ ngang toàn thẻ */}
          <div className={`w-full h-1.5 sm:h-2 rounded-full overflow-hidden ${isDarkContent ? 'bg-black/20' : 'bg-white/20'}`}>
            <div
              className={`h-full rounded-full transition-all duration-500 ${isDarkContent ? 'bg-slate-950' : 'bg-white'}`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Phần dưới cùng: Góc dưới bên trái là Thứ hạng thẻ; Góc dưới bên phải là Logo SPACEIN */}
        <div className="relative z-10 mt-auto flex items-end justify-between select-none">
          {/* Góc dưới bên trái: Chữ hạng thẻ to, đậm, luyến láy nghệ thuật (italic serif) */}
          <span
            data-testid="loyalty-tier-name"
            className="font-serif italic font-bold text-3xl sm:text-4xl text-white tracking-wide leading-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]"
            style={{
              fontFamily: '"Cormorant Garamond", "Playfair Display", Georgia, "Times New Roman", serif',
            }}
          >
            {tierStyle.name}
          </span>

          {/* Góc dưới bên phải: Logo SPACEIN - Icon to lên một chút và gần với chữ logo hơn */}
          <div className="flex items-center gap-1 select-none">
            <img
              src="/textures/spacein-icon.png"
              alt="SPACEIN Icon"
              className="h-4.5 sm:h-5 w-auto object-contain brightness-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]"
            />
            <img
              src="/textures/spacein-text.png"
              alt="SPACEIN"
              className="h-2.5 sm:h-3 w-auto object-contain brightness-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]"
            />
          </div>
        </div>
      </div>

      {/* Simulation Toolbar for testing UI (Standard, Silver, Gold, Premium) */}
      <div className="pt-2 mt-2 border-t border-[var(--border-main)] flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] font-semibold">
          <span className="flex items-center gap-1">
            <SlidersHorizontal size={11} />
            <span>Giả lập điểm &amp; xem giao diện các hạng thẻ:</span>
          </span>
          <span className="text-[10px] font-bold text-[var(--primary)] uppercase">
            {currentTier} ({points.toLocaleString('vi-VN')} pts)
          </span>
        </div>

        <div className="flex items-center justify-between gap-1 sm:gap-1.5 flex-wrap">
          {/* Nút điều chỉnh tăng giảm */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onAdjustPoints && onAdjustPoints(-500)}
              className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-[var(--text-main)] border border-[var(--border-main)] transition-colors cursor-pointer"
              title="Giảm 500 điểm"
            >
              -500
            </button>
            <button
              type="button"
              onClick={() => onAdjustPoints && onAdjustPoints(-100)}
              className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-[var(--text-main)] border border-[var(--border-main)] transition-colors cursor-pointer"
              title="Giảm 100 điểm"
            >
              -100
            </button>
            <button
              type="button"
              onClick={() => onAdjustPoints && onAdjustPoints(100)}
              className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-[var(--text-main)] border border-[var(--border-main)] transition-colors cursor-pointer"
              title="Tăng 100 điểm"
            >
              +100
            </button>
            <button
              type="button"
              onClick={() => onAdjustPoints && onAdjustPoints(500)}
              className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-[var(--text-main)] border border-[var(--border-main)] transition-colors cursor-pointer"
              title="Tăng 500 điểm"
            >
              +500
            </button>
          </div>

          {/* Nút nhảy nhanh đến các mốc thẻ */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSetPoints && onSetPoints(0)}
              className={`px-1.5 py-0.5 rounded-md text-[10px] transition-all cursor-pointer ${currentTier === 'Standard'
                  ? 'bg-zinc-800 text-white font-black shadow-xs'
                  : 'bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-[var(--text-main)] border border-[var(--border-main)]'
                }`}
            >
              Standard
            </button>
            <button
              type="button"
              onClick={() => onSetPoints && onSetPoints(500)}
              className={`px-1.5 py-0.5 rounded-md text-[10px] transition-all cursor-pointer ${currentTier === 'Silver'
                  ? 'bg-slate-300 text-slate-950 font-black shadow-xs'
                  : 'bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-[var(--text-main)] border border-[var(--border-main)]'
                }`}
            >
              Silver
            </button>
            <button
              type="button"
              onClick={() => onSetPoints && onSetPoints(1000)}
              className={`px-1.5 py-0.5 rounded-md text-[10px] transition-all cursor-pointer ${currentTier === 'Gold'
                  ? 'bg-amber-400 text-slate-950 font-black shadow-xs'
                  : 'bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-[var(--text-main)] border border-[var(--border-main)]'
                }`}
            >
              Gold
            </button>
            <button
              type="button"
              onClick={() => onSetPoints && onSetPoints(2000)}
              className={`px-1.5 py-0.5 rounded-md text-[10px] transition-all cursor-pointer ${currentTier === 'Premium' || currentTier === 'Platinum'
                  ? 'bg-rose-700 text-white font-black shadow-xs'
                  : 'bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-3)] text-[var(--text-main)] border border-[var(--border-main)]'
                }`}
            >
              Premium
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
