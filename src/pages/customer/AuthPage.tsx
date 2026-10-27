import React from 'react';
import { Link, useLocation, useSearchParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import AuthContainer, { AuthView } from '@/components/auth/AuthContainer';
import { useUserStore, homePathForRole } from '@/stores/useUserStore';

export const AuthPage: React.FC = () => {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // Determine initial view from URL path or query param
  let initialView: AuthView = 'signin';
  if (location.pathname.includes('register') || searchParams.get('mode') === 'signup') {
    initialView = 'signup';
  } else if (location.pathname.includes('forgot') || searchParams.get('mode') === 'forgot') {
    initialView = 'forgot';
  } else if (location.pathname.includes('otp') || searchParams.get('mode') === 'otp') {
    initialView = 'otp';
  }

  return (
    <div className="min-h-screen bg-[#f7fdf9] flex flex-col justify-between relative overflow-hidden">
      {/* Background Ambience & Glows */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[350px] bg-gradient-to-b from-[#d1fae5]/50 to-transparent blur-3xl pointer-events-none -z-10" />
      <div className="absolute -bottom-20 -right-20 w-[450px] h-[450px] bg-[#10b981]/8 rounded-full blur-3xl pointer-events-none -z-10" />
      <div className="absolute -top-20 -left-20 w-[450px] h-[450px] bg-[#059669]/6 rounded-full blur-3xl pointer-events-none -z-10" />

      {/* Top Navbar */}
      <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 flex items-center justify-between relative z-10">
        <Link to="/" className="flex items-center gap-2.5 group">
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
          to="/"
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#0b3b2c] hover:text-[#10b981] px-3.5 py-2 rounded-xl bg-white/80 border border-[#d1fae5] shadow-xs backdrop-blur-sm transition-all"
        >
          <ArrowLeft size={14} />
          <span>Về Trang chủ</span>
        </Link>
      </header>

      {/* Main Form Center Stage */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 relative z-10">
        <AuthContainer
          initialView={initialView}
          isModal={false}
          onSuccess={() => navigate(homePathForRole(useUserStore.getState().role), { replace: true })}
        />
      </main>

      {/* Bottom Footer */}
      <footer className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between text-[#64748b] text-[11px] gap-2.5 relative z-10 border-t border-[#d1fae5]/60">
        <p>© 2026 SPACEIN Vietnam. Nền tảng mạng lưới bãi đỗ xe thông minh.</p>
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1">
            <ShieldCheck size={13} className="text-[#10b981]" />
            Bảo mật chuẩn ISO 27001
          </span>
          <span>•</span>
          <Link to="/" className="hover:text-[#10b981] transition-colors">
            Điều khoản sử dụng
          </Link>
          <span>•</span>
          <Link to="/" className="hover:text-[#10b981] transition-colors">
            Chính sách bảo mật
          </Link>
        </div>
      </footer>
    </div>
  );
};

export default AuthPage;
