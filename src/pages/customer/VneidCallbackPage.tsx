import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

import { authService, type LoginResponse } from '@/services/api/auth.service';
import { userService } from '@/services/api/user.service';
import { readVneidCallback, type VneidPurpose } from '@/services/auth/vneid';
import { normalizeRole, useUserStore } from '@/stores/useUserStore';

type Phase = 'working' | 'email' | 'error';

/**
 * Trang VNeID trả về (/auth/vneid/callback): đổi code lấy phiên SPACEIN,
 * hỏi email một lần nếu VNeID không có, hoặc liên kết VNeID với tài khoản đang đăng nhập.
 */
export const VneidCallbackPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const login = useUserStore((s) => s.login);
  const [phase, setPhase] = useState<Phase>('working');
  const [purpose, setPurpose] = useState<VneidPurpose>('login');
  const [error, setError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  // StrictMode runs effects twice; the code must only be exchanged once
  const started = useRef(false);

  const finishLogin = (data: LoginResponse) => {
    login({
      userId: data.user.userId,
      email: data.user.email,
      name: data.user.fullName,
      role: data.user.role,
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
    const role = normalizeRole(data.user.role);
    navigate(role === 'admin' || role === 'manager' ? '/admin' : '/lots/lot-central', { replace: true });
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const run = async () => {
      try {
        const callback = readVneidCallback(location.search);
        setPurpose(callback.purpose);
        const request = {
          code: callback.code,
          codeVerifier: callback.codeVerifier,
          redirectUri: callback.redirectUri,
          nonce: callback.nonce,
        };

        if (callback.purpose === 'link') {
          await userService.linkVneid(request);
          navigate('/profile', { replace: true, state: { vneidLinked: true } });
          return;
        }

        const res = await authService.vneidLogin(request);
        if (res.data?.login) {
          finishLogin(res.data.login);
        } else if (res.data?.requiresEmail && res.data.ticket) {
          setTicket(res.data.ticket);
          setPhase('email');
        } else {
          throw new Error(res.message || 'Đăng nhập VNeID không thành công. Vui lòng thử lại.');
        }
      } catch (err: any) {
        setError(err?.message || 'Đăng nhập VNeID không thành công. Vui lòng thử lại.');
        setPhase('error');
      }
    };
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket || !email.trim()) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await authService.vneidLogin({ ticket, email: email.trim() });
      if (res.data?.login) {
        finishLogin(res.data.login);
      } else {
        setError(res.message || 'Không tạo được tài khoản. Vui lòng thử lại.');
      }
    } catch (err: any) {
      setError(err?.message || 'Không tạo được tài khoản. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f7fdf9] flex items-center justify-center px-4" style={{ colorScheme: 'light' }}>
      <div className="w-full max-w-md rounded-2xl border border-gray-100 bg-white p-8 shadow-sm text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#d71920]/10 text-[#d71920]">
          <ShieldCheck size={26} aria-hidden />
        </div>

        {phase === 'working' && (
          <>
            <h1 className="text-lg font-bold text-[#0f172a]">Đang xác thực với VNeID...</h1>
            <div className="mx-auto mt-5 h-7 w-7 rounded-full border-2 border-[#d71920] border-t-transparent animate-spin" role="status" aria-label="Đang xử lý" />
          </>
        )}

        {phase === 'email' && (
          <form onSubmit={handleEmailSubmit} className="text-left">
            <h1 className="text-center text-lg font-bold text-[#0f172a]">Bổ sung email</h1>
            <p className="mt-2 text-center text-sm text-[#64748b]">
              VNeID đã xác thực danh tính của bạn nhưng chưa có email. Nhập email để hoàn tất tạo tài khoản SPACEIN.
            </p>
            <label htmlFor="vneid-email" className="mt-5 block text-xs font-semibold text-[#334155]">Email</label>
            <input
              id="vneid-email"
              type="email"
              required
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ban@gmail.com"
              className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm text-[#0f172a] focus:border-[#10b981] focus:outline-none"
            />
            {error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}
            <button
              type="submit"
              disabled={isSubmitting || !email.trim()}
              className="mt-4 w-full rounded-lg bg-[#10b981] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#059669] disabled:opacity-60"
            >
              {isSubmitting ? 'Đang tạo tài khoản...' : 'Hoàn tất'}
            </button>
          </form>
        )}

        {phase === 'error' && (
          <>
            <h1 className="text-lg font-bold text-[#0f172a]">
              {purpose === 'link' ? 'Không thể liên kết VNeID' : 'Không thể đăng nhập bằng VNeID'}
            </h1>
            <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>
            <Link to={purpose === 'link' ? '/profile' : '/login'} replace className="mt-5 inline-block rounded-lg bg-[#10b981] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#059669]">
              {purpose === 'link' ? 'Quay lại Hồ sơ' : 'Quay lại đăng nhập'}
            </Link>
          </>
        )}
      </div>
    </div>
  );
};

export default VneidCallbackPage;
