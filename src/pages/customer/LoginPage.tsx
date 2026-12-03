import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, X } from 'lucide-react';
import AuthContainer from '@/components/auth/AuthContainer';
import { AccessibleDialog } from '@/components/common/AccessibleDialog';
import { ParkingPolicyContent, DEFAULT_PARKING_POLICY } from '@/components/booking/ParkingPolicyContent';
import { resolvePostLoginPath } from '@/components/auth/ProtectedRoute';
import { useUserStore, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';

interface LoginPageProps {
  initialMode?: 'signin' | 'forgot';
}

export const LoginPage: React.FC<LoginPageProps> = ({ initialMode = 'signin' }) => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { role, isLoggedIn } = useUserStore();
  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);

  const isForgot =
    location.pathname.includes('forgot') ||
    searchParams.get('mode') === 'forgot' ||
    initialMode === 'forgot';
  const mode = isForgot ? 'forgot' : 'signin';

  const homeTarget = isLoggedIn ? homePathForRole(role) : '/';

  // Set by apiClient when it could not keep the session alive
  const sessionNotice =
    searchParams.get('reason') === 'elsewhere'
      ? 'Tài khoản của bạn vừa đăng nhập ở thiết bị khác nên phiên này đã kết thúc. Vui lòng đăng nhập lại.'
      : searchParams.get('reason') === 'expired'
        ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
        : null;

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] flex flex-col justify-between relative overflow-hidden transition-colors">
      {/* Subtle radial backdrop without expensive blur-3xl layers */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none -z-10"
        style={{
          background:
            'radial-gradient(ellipse 75% 45% at 50% 0%, color-mix(in srgb, var(--primary) 12%, transparent), transparent 72%)',
        }}
      />

      {/* Top Navbar */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 flex items-center justify-between relative z-10">
        <Link to={homeTarget} className="min-h-10 flex items-center gap-2.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] rounded-lg px-1">
          <img
            src="/landing/spacein-icon.png"
            alt="SPACEIN"
            className="w-8 h-8 rounded-lg object-contain shadow-xs transition-transform group-hover:scale-105"
          />
          <img
            src="/landing/spacein-logo.png"
            alt="SPACEIN"
            className="h-4 w-auto object-contain dark:brightness-0 dark:invert"
          />
        </Link>

        <Link
          to={homeTarget}
          className="min-h-10 inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-main)] hover:text-[var(--primary)] px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] shadow-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
        >
          <ArrowLeft size={14} />
          <span>Về Trang chủ</span>
        </Link>
      </header>

      {/* Main Login Form Stage */}
      <main className="flex-1 flex flex-col items-center justify-center gap-4 px-4 py-8 relative z-10">
        {sessionNotice && (
          <p
            role="status"
            className="w-full max-w-md rounded-xl border border-amber-200 dark:border-[var(--status-warning-border)] bg-amber-50 dark:bg-[var(--status-warning-bg)] px-4 py-3 text-sm text-amber-800 dark:text-[var(--warning-card-text)] text-center"
          >
            {sessionNotice}
          </p>
        )}
        <AuthContainer
          key={mode}
          initialView={mode}
          onSuccess={() => {
            const state = useUserStore.getState();
            const currentRole = extractRoleFromJwt(state.accessToken) ?? state.role;
            const from = (location.state as { from?: Pick<Location, 'pathname' | 'search'> } | null)?.from;
            const destination = resolvePostLoginPath(currentRole, from?.pathname, from?.search);
            navigate(destination, { replace: true });
          }}
        />
      </main>

      {/* Bottom Footer */}
      <footer className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between text-[var(--text-muted)] text-[11px] gap-2.5 relative z-10 border-t border-[var(--border-main)]">
        <p>© 2026 SPACEIN Vietnam. Nền tảng mạng lưới bãi đỗ xe thông minh.</p>
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1">
            <ShieldCheck size={13} className="text-[var(--primary)]" />
            Bảo mật chuẩn ISO 27001
          </span>
          <span>•</span>
          <button
            type="button"
            onClick={() => setLegalDoc('terms')}
            className="min-h-9 px-1 hover:text-[var(--primary)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] rounded"
          >
            Điều khoản sử dụng
          </button>
          <span>•</span>
          <button
            type="button"
            onClick={() => setLegalDoc('privacy')}
            className="min-h-9 px-1 hover:text-[var(--primary)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] rounded"
          >
            Chính sách bảo mật
          </button>
        </div>
      </footer>

      {legalDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setLegalDoc(null)}
        >
          <AccessibleDialog
            label={legalDoc === 'terms' ? 'Điều khoản sử dụng SPACEIN' : 'Chính sách bảo mật SPACEIN'}
            onClose={() => setLegalDoc(null)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[85vh] rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--border-main)] flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-bold text-[var(--text-main)]">
                {legalDoc === 'terms' ? 'Điều khoản sử dụng SPACEIN' : 'Chính sách bảo mật SPACEIN'}
              </h2>
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                aria-label="Đóng"
                className="min-h-10 min-w-10 flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-5 overflow-y-auto text-xs sm:text-sm text-[var(--text-muted)] space-y-3 leading-relaxed">
              {legalDoc === 'terms' ? (
                <ParkingPolicyContent clauses={DEFAULT_PARKING_POLICY.clauses} />
              ) : (
                <>
                  <p className="text-[var(--text-main)] font-semibold">
                    Cam kết bảo vệ dữ liệu người dùng &amp; phương tiện
                  </p>
                  <p>
                    SPACEIN thu thập họ tên, email, số điện thoại, biển số xe và lịch sử giao dịch ví/đặt chỗ nhằm xác thực tài khoản, điều phối vào/ra cổng tự động (ANPR) và xuất biên lai điện tử.
                  </p>
                  <p>
                    Dữ liệu xác thực được mã hóa theo chuẩn ISO 27001, không chia sẻ cho bên thứ ba ngoài mục đích xử lý thanh toán (PayOS/VNPay) hoặc yêu cầu hợp lệ của cơ quan chức năng.
                  </p>
                </>
              )}
            </div>
            <div className="px-5 py-3 border-t border-[var(--border-main)] flex justify-end">
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                className="min-h-10 px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </AccessibleDialog>
        </div>
      )}
    </div>
  );
};

export default LoginPage;
