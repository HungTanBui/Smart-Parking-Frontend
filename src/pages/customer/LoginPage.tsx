import React from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import AuthContainer from '@/components/auth/AuthContainer';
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
      {/* Background Ambience & Glows */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[350px] bg-gradient-to-b from-[#d1fae5]/50 dark:from-[#10b981]/10 to-transparent blur-3xl pointer-events-none -z-10" />
      <div className="absolute -bottom-20 -right-20 w-[450px] h-[450px] bg-[#10b981]/8 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute -top-20 -left-20 w-[450px] h-[450px] bg-[#059669]/6 rounded-full blur-3xl pointer-events-none -z-10" />

      {/* Top Navbar */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 flex items-center justify-between relative z-10">
        <Link to={homeTarget} className="flex items-center gap-2.5 group">
          <img
            src="/landing/spacein-icon.png"
            alt="SPACEIN"
            className="w-8 h-8 rounded-lg object-contain shadow-xs transition-transform group-hover:scale-105"
          />
          <img
            src="/landing/spacein-logo.png"
            alt="SPACEIN"
            className="h-4 w-auto object-contain"
          />
        </Link>

        <Link
          to={homeTarget}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-main)] hover:text-[var(--primary)] px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] shadow-xs transition-all"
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
          <Link to="/" className="hover:text-[var(--primary)] transition-colors">
            Điều khoản sử dụng
          </Link>
          <span>•</span>
          <Link to="/" className="hover:text-[var(--primary)] transition-colors">
            Chính sách bảo mật
          </Link>
        </div>
      </footer>
    </div>
  );
};

export default LoginPage;
