import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { MailCheck, ShieldCheck } from 'lucide-react';

import { authService, type LoginResponse } from '@/services/api/auth.service';
import { userService } from '@/services/api/user.service';
import { readVneidCallback, VneidCallbackError, type VneidPurpose } from '@/services/auth/vneid';
import { normalizeRole, useUserStore } from '@/stores/useUserStore';

type Phase = 'working' | 'email' | 'code' | 'error';

// Matches VneidLoginHandler.EmailCodeResendCooldown
const RESEND_SECONDS = 60;
const CODE_LENGTH = 6;
// Backend messages that mean the pending VNeID login is gone and must restart
const RESTART_HINT = 'đăng nhập VNeID lại';
// Warn this long before the pending sign-up expires so the user can extend it (WCAG 2.2.1)
const EXPIRY_WARNING_SECONDS = 120;
const TICKET_EXPIRED = 'Phiên đăng nhập VNeID đã hết hạn. Vui lòng đăng nhập VNeID lại.';

/**
 * Trang VNeID trả về (/auth/vneid/callback): đổi code lấy phiên SPACEIN,
 * thiết lập + xác minh email cho tài khoản mới (VNeID không cung cấp email),
 * hoặc liên kết VNeID với tài khoản đang đăng nhập.
 */
export const VneidCallbackPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const login = useUserStore((s) => s.login);
  const [phase, setPhase] = useState<Phase>('working');
  const [purpose, setPurpose] = useState<VneidPurpose>('login');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(''));
  const [resendIn, setResendIn] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const digitRefs = useRef<(HTMLInputElement | null)[]>([]);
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
    const target = role === 'admin' || role === 'manager' ? '/admin' : role === 'staff' ? '/check-in-out' : '/find';
    navigate(target, { replace: true });
  };

  const fail = (message: string) => {
    setError(message);
    setExpiresAt(null);
    setPhase('error');
  };

  const trackExpiry = (iso?: string | null) => {
    const at = iso ? Date.parse(iso) : NaN;
    if (!Number.isNaN(at)) setExpiresAt(at);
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
          trackExpiry(res.data.ticketExpiresAt);
          setPhase('email');
        } else {
          throw new Error(res.message || 'Đăng nhập VNeID không thành công. Vui lòng thử lại.');
        }
      } catch (err: any) {
        if (err instanceof VneidCallbackError) setPurpose(err.purpose);
        fail(err?.message || 'Đăng nhập VNeID không thành công. Vui lòng thử lại.');
      }
    };
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);

  useEffect(() => {
    if (expiresAt === null) {
      setSecondsLeft(null);
      return;
    }
    const tick = () => {
      const left = Math.ceil((expiresAt - Date.now()) / 1000);
      if (left <= 0) fail(TICKET_EXPIRED);
      else setSecondsLeft(left);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expiresAt]);

  const expiringSoon = secondsLeft !== null && secondsLeft <= EXPIRY_WARNING_SECONDS;

  const handleError = (err: any, fallback: string) => {
    const message: string = err?.message || fallback;
    if (message.includes(RESTART_HINT)) fail(message);
    else setError(message);
  };

  const sendCode = async () => {
    setError(null);
    setNotice(null);
    setIsSubmitting(true);
    try {
      const res = await authService.vneidLogin({ ticket: ticket!, email: email.trim() });
      if (!res.data?.emailCodeSent) throw new Error(res.message);
      trackExpiry(res.data.ticketExpiresAt);
      setDigits(Array(CODE_LENGTH).fill(''));
      setNotice(`Đã gửi mã xác minh tới ${email.trim()}.`);
      setResendIn(RESEND_SECONDS);
      setPhase('code');
    } catch (err: any) {
      handleError(err, 'Không gửi được mã xác minh. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEmailSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    void sendCode();
  };

  const code = digits.join('');

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== CODE_LENGTH) return;
    setError(null);
    setIsSubmitting(true);
    try {
      const res = await authService.vneidLogin({ ticket: ticket!, email: email.trim(), emailCode: code });
      if (!res.data?.login) throw new Error(res.message);
      finishLogin(res.data.login);
    } catch (err: any) {
      handleError(err, 'Mã xác minh không đúng hoặc đã hết hạn.');
      setDigits(Array(CODE_LENGTH).fill(''));
      digitRefs.current[0]?.focus();
    } finally {
      setIsSubmitting(false);
    }
  };

  const setDigit = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '');
    if (clean.length > 1) {
      // Pasting the whole code into one box
      const next = clean.slice(0, CODE_LENGTH).split('');
      setDigits(Array.from({ length: CODE_LENGTH }, (_, i) => next[i] ?? ''));
      digitRefs.current[Math.min(next.length, CODE_LENGTH) - 1]?.focus();
      return;
    }
    setDigits((prev) => prev.map((d, i) => (i === index ? clean : d)));
    if (clean && index < CODE_LENGTH - 1) digitRefs.current[index + 1]?.focus();
  };

  const inputClass =
    'mt-1 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm text-[#0f172a] focus:border-[#10b981] focus:outline-none';
  const primaryClass =
    'mt-4 w-full rounded-lg bg-[#10b981] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#059669] disabled:opacity-60';

  return (
    <div className="min-h-screen bg-[#f7fdf9] flex items-center justify-center px-4" style={{ colorScheme: 'light' }}>
      <div className="w-full max-w-md rounded-2xl border border-gray-100 bg-white p-8 shadow-sm text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#d71920]/10 text-[#d71920]">
          {phase === 'code' ? <MailCheck size={26} aria-hidden /> : <ShieldCheck size={26} aria-hidden />}
        </div>

        {phase === 'working' && (
          <>
            <h1 className="text-lg font-bold text-[#0f172a]">Đang xác thực với VNeID...</h1>
            <div className="mx-auto mt-5 h-7 w-7 rounded-full border-2 border-[#d71920] border-t-transparent animate-spin" role="status" aria-label="Đang xử lý" />
          </>
        )}

        {phase === 'email' && (
          <form onSubmit={handleEmailSubmit} className="text-left">
            <h1 className="text-center text-lg font-bold text-[#0f172a]">Thiết lập email</h1>
            <p className="mt-2 text-center text-sm text-[#64748b]">
              VNeID đã xác thực danh tính của bạn. Nhập email để nhận thông báo và khôi phục tài khoản SPACEIN; chúng tôi sẽ gửi mã xác minh tới email này.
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
              autoComplete="email"
              className={inputClass}
            />
            {error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}
            {expiringSoon && (
              <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {/* The ticking countdown stays outside the alert so screen readers announce the warning once */}
                <p role="alert">Phiên thiết lập sắp hết hạn. Gửi mã xác minh để gia hạn 15 phút.</p>
                <p aria-hidden>Còn {secondsLeft} giây</p>
              </div>
            )}
            <button type="submit" disabled={isSubmitting || !email.trim()} className={primaryClass}>
              {isSubmitting ? 'Đang gửi mã...' : 'Gửi mã xác minh'}
            </button>
            <p className="mt-4 text-center text-sm text-[#64748b]">
              Đã có tài khoản SPACEIN?{' '}
              <Link to="/login" replace className="font-semibold text-[#0f172a] underline">
                Đăng nhập
              </Link>{' '}
              rồi liên kết VNeID ở trang Hồ sơ.
            </p>
          </form>
        )}

        {phase === 'code' && (
          <form onSubmit={handleCodeSubmit}>
            <h1 className="text-lg font-bold text-[#0f172a]">Xác minh email</h1>
            {notice && <p className="mt-2 text-sm text-[#64748b]" role="status">{notice} Mã có hiệu lực 10 phút.</p>}
            <div className="mt-5 flex justify-center gap-2" role="group" aria-label="Mã xác minh 6 số">
              {digits.map((d, i) => (
                <input
                  key={i}
                  ref={(el) => {
                    digitRefs.current[i] = el;
                  }}
                  value={d}
                  onChange={(e) => setDigit(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && !d && i > 0) digitRefs.current[i - 1]?.focus();
                  }}
                  inputMode="numeric"
                  autoComplete={i === 0 ? 'one-time-code' : 'off'}
                  aria-label={`Số thứ ${i + 1}`}
                  autoFocus={i === 0}
                  className="h-12 w-11 rounded-lg border border-gray-200 text-center text-lg font-semibold text-[#0f172a] focus:border-[#10b981] focus:outline-none"
                />
              ))}
            </div>
            {error && <p className="mt-3 text-sm text-red-600" role="alert">{error}</p>}
            {expiringSoon && (
              <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <p role="alert">Phiên thiết lập sắp hết hạn.</p>
                <p aria-hidden>Còn {secondsLeft} giây</p>
                <button
                  type="button"
                  onClick={() => void sendCode()}
                  disabled={resendIn > 0 || isSubmitting}
                  className="mt-1 font-semibold underline disabled:no-underline disabled:opacity-60"
                >
                  Gửi mã mới và gia hạn 15 phút
                </button>
              </div>
            )}
            <button type="submit" disabled={isSubmitting || code.length !== CODE_LENGTH} className={primaryClass}>
              {isSubmitting ? 'Đang xác minh...' : 'Xác minh và đăng nhập'}
            </button>
            <div className="mt-4 flex items-center justify-between text-sm">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setPhase('email');
                }}
                className="font-semibold text-[#64748b] hover:text-[#0f172a]"
              >
                Đổi email
              </button>
              <button
                type="button"
                onClick={() => void sendCode()}
                disabled={resendIn > 0 || isSubmitting}
                className="font-semibold text-[#10b981] hover:text-[#059669] disabled:text-[#94a3b8]"
              >
                {resendIn > 0 ? `Gửi lại mã sau ${resendIn}s` : 'Gửi lại mã'}
              </button>
            </div>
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
