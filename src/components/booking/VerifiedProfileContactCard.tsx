import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, ExternalLink, Mail, Phone, User } from 'lucide-react';
import { useUserStore } from '@/stores/useUserStore';

const normalizeVietnamesePhone = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  return digits.startsWith('84') ? `0${digits.slice(2)}` : digits;
};

export interface VerifiedProfileContactCardProps {
  walletTier?: string | null;
  mode?: 'booking' | 'subscription';
  headingStepAttr?: boolean;
}

/**
 * Displays the verified applicant/customer contact details synced from useUserStore
 * alongside the SPACEIN PAY member banner and a link to update /profile.
 */
export const VerifiedProfileContactCard: React.FC<VerifiedProfileContactCardProps> = ({
  walletTier,
  mode = 'booking',
  headingStepAttr = false,
}) => {
  const navigate = useNavigate();
  const { role, isLoggedIn, fullName, userName, email, phoneNumber } = useUserStore();

  const profileFullName = (
    fullName ||
    (isLoggedIn && userName !== 'Khách vãng lai' ? userName : '') ||
    ''
  ).trim();
  const profilePhone = normalizeVietnamesePhone(phoneNumber || '');
  const profileEmail = (email || '').trim();
  const hasMissingProfileContact = !profilePhone || !profileEmail;

  const bannerText =
    role === 'guest'
      ? 'Đăng nhập hoặc đăng ký để có giá rẻ hơn và nhiều ưu đãi hơn!'
      : mode === 'subscription'
        ? 'Đăng ký vé tháng cùng SPACEIN PAY, thanh toán nhanh và tích lũy ưu đãi vào ví!'
        : 'Đặt chỗ cùng SPACEIN PAY, hoàn tiền đến 5% vào ví cho mỗi lượt gửi xe!';

  const descriptionText =
    mode === 'subscription'
      ? 'Xác nhận đăng ký, hóa đơn vé tháng và thông báo sẽ được gửi qua thông báo tài khoản và email hồ sơ của bạn.'
      : 'Xác nhận đặt chỗ, mã QR vé đỗ và thông báo sẽ được gửi qua thông báo tài khoản và email hồ sơ của bạn.';

  const emailLabel = mode === 'subscription' ? 'Email nhận thông báo' : 'Email nhận vé QR';
  const missingNoticeText =
    mode === 'subscription'
      ? 'Hồ sơ tài khoản chưa có đầy đủ số điện thoại hoặc email. Bạn vẫn có thể tiếp tục đăng ký; thông tin vé tháng luôn được lưu trong mục Vé tháng của tôi.'
      : 'Hồ sơ tài khoản chưa có đầy đủ số điện thoại hoặc email. Bạn vẫn có thể tiếp tục đặt chỗ; mã QR luôn được lưu trong mục Đặt chỗ của bạn.';

  return (
    <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs overflow-hidden">
      <div className="px-4 py-2.5 bg-gradient-to-r from-[var(--primary)]/15 to-[var(--primary)]/5 border-b border-[var(--border-main)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 flex items-center justify-center shrink-0">
            <img src="/landing/spacein-icon.png" alt="Logo" className="w-7 h-7 rounded-lg object-contain" />
          </div>
          <div className="min-w-0 flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-[var(--text-main)]">{bannerText}</span>
            {role !== 'guest' && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] font-bold shrink-0">
                {walletTier || 'Gold'} Member
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate(role === 'guest' ? '/login' : '/wallet')}
          className="text-xs font-bold text-[var(--primary)] hover:underline shrink-0 cursor-pointer"
        >
          {role === 'guest' ? 'Đăng nhập/Đăng ký' : 'Xem ví'}
        </button>
      </div>

      {/* Thẻ thông tin liên hệ đồng bộ từ hồ sơ tài khoản */}
      <div data-testid="verified-profile-contact-card" className="px-4 py-3.5 space-y-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <User className="size-4 text-[var(--primary)] shrink-0" />
              <h2
                {...(headingStepAttr ? { 'data-step-heading': true, tabIndex: -1 } : {})}
                className="text-sm font-semibold text-[var(--text-main)] outline-none"
              >
                {mode === 'subscription'
                  ? 'Hồ sơ người đăng ký từ tài khoản'
                  : 'Thông tin liên hệ từ hồ sơ tài khoản'}
              </h2>
              {isLoggedIn && role !== 'guest' && (
                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                  <CheckCircle2 className="size-3" />
                  <span>Đã đồng bộ hồ sơ</span>
                </span>
              )}
            </div>
            <p className="pl-6 text-[11px] text-[var(--text-muted)] leading-relaxed">{descriptionText}</p>
          </div>

          <Link
            to="/profile"
            data-testid="booking-profile-link"
            className="px-3 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--primary)] inline-flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <ExternalLink className="size-3" />
            <span>Cập nhật hồ sơ</span>
          </Link>
        </div>

        <div className="pl-0 sm:pl-6 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)]/70 border border-[var(--border-main)] space-y-0.5">
            <span className="text-[10px] font-medium text-[var(--text-muted)] block">
              {mode === 'subscription' ? 'Người đăng ký' : 'Khách hàng'}
            </span>
            <span className="font-semibold text-[var(--text-main)] block truncate">
              {profileFullName || 'Chưa cập nhật họ tên'}
            </span>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)]/70 border border-[var(--border-main)] space-y-0.5">
            <span className="text-[10px] font-medium text-[var(--text-muted)] flex items-center gap-1">
              <Phone className="size-3" />
              <span>Số điện thoại</span>
            </span>
            <span className="font-semibold text-[var(--text-main)] tabular-nums block truncate">
              {profilePhone || 'Chưa có SĐT trong hồ sơ'}
            </span>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)]/70 border border-[var(--border-main)] space-y-0.5">
            <span className="text-[10px] font-medium text-[var(--text-muted)] flex items-center gap-1">
              <Mail className="size-3" />
              <span>{emailLabel}</span>
            </span>
            <span className="font-semibold text-[var(--text-main)] block truncate">
              {profileEmail || 'Chưa có email trong hồ sơ'}
            </span>
          </div>
        </div>

        {hasMissingProfileContact && (
          <div
            role="note"
            data-testid="missing-profile-contact-notice"
            className="sm:ml-6 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2 flex-wrap"
          >
            <span>{missingNoticeText}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default VerifiedProfileContactCard;
