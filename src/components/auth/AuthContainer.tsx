import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  User,
  ArrowRight,
  ArrowLeft,
  Check,
  CheckCircle2,
  AlertCircle,
  RotateCw,
  KeyRound,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useUserStore, normalizeRole, homePathForRole } from '@/stores/useUserStore';
import { authService, type LoginResponse } from '@/services/api/auth.service';
import { GoogleSignInButton } from './GoogleSignInButton';
import { isGoogleAuthEnabled } from './googleAuthConfig';
import { VneidSignInButton } from './VneidSignInButton';
import { isVneidEnabled } from '@/services/auth/vneid';

export type AuthView = 'signin' | 'signup' | 'forgot' | 'otp' | 'reset';

interface AuthContainerProps {
  initialView?: AuthView;
  onClose?: () => void;
  isModal?: boolean;
  onSuccess?: (user: { email: string; name?: string }) => void;
}

export const AuthContainer: React.FC<AuthContainerProps> = ({
  initialView = 'signin',
  onClose,
  isModal = false,
  onSuccess,
}) => {
  const navigate = useNavigate();
  const { login } = useUserStore();
  const [currentView, setCurrentView] = useState<AuthView>(initialView);

  // Sync initial view when prop changes
  useEffect(() => {
    setCurrentView(initialView);
    if (initialView === 'forgot') {
      setOtpPurpose('reset_password');
    } else if (initialView === 'signup') {
      setOtpPurpose('verify_email');
    }
  }, [initialView]);

  // Form State: Sign In
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPassword, setShowSignInPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Form State: Sign Up
  const [signUpName, setSignUpName] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [signUpConfirmPassword, setSignUpConfirmPassword] = useState('');
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);
  const [showSignUpConfirmPassword, setShowSignUpConfirmPassword] = useState(false);

  // Form State: Forgot Password & Reset Password
  const [forgotEmail, setForgotEmail] = useState('');
  const [targetEmail, setTargetEmail] = useState('');
  const [otpPurpose, setOtpPurpose] = useState<'verify_email' | 'reset_password'>('verify_email');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [otp, setOtp] = useState<string[]>(['', '', '', '', '', '']);
  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [countdown, setCountdown] = useState(60);
  const [isResending, setIsResending] = useState(false);
  const [resendNotice, setResendNotice] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // General Notification / Success State
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Check for logout reason parameter in URL
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const reason = params.get('reason');
      if (reason === 'elsewhere') {
        setErrorMessage('Phiên đăng nhập đã kết thúc do tài khoản được đăng nhập ở thiết bị khác hoặc thông tin bảo mật đã thay đổi.');
      } else if (reason === 'expired') {
        setErrorMessage('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      }
    }
  }, []);

  // ── Password Validation Criteria (SRS Realtime) ──
  const passwordCriteria = [
    {
      id: 'length',
      label: 'Độ dài tối thiểu 8 ký tự',
      isValid: signUpPassword.length >= 8,
    },
    {
      id: 'uppercase',
      label: 'Có ít nhất 1 chữ cái in hoa (A-Z)',
      isValid: /[A-Z]/.test(signUpPassword),
    },
    {
      id: 'number',
      label: 'Có ít nhất 1 chữ số (0-9)',
      isValid: /[0-9]/.test(signUpPassword),
    },
    {
      id: 'special',
      label: 'Có ít nhất 1 ký tự đặc biệt (!@#$%^&*...)',
      isValid: /[^a-zA-Z0-9]/.test(signUpPassword),
    },
  ];

  const isPasswordValid = passwordCriteria.every((item) => item.isValid);
  const isConfirmPasswordMatched =
    signUpConfirmPassword.length > 0 && signUpConfirmPassword === signUpPassword;
  const isConfirmPasswordInvalid =
    signUpConfirmPassword.length > 0 && signUpConfirmPassword !== signUpPassword;

  const isSignUpSubmitDisabled =
    !signUpName.trim() ||
    !signUpEmail.trim() ||
    !isPasswordValid ||
    !isConfirmPasswordMatched;

  // ── New Password Validation Criteria ──
  const newPasswordCriteria = [
    {
      id: 'length',
      label: 'Độ dài tối thiểu 8 ký tự',
      isValid: newPassword.length >= 8,
    },
    {
      id: 'uppercase',
      label: 'Có ít nhất 1 chữ cái in hoa (A-Z)',
      isValid: /[A-Z]/.test(newPassword),
    },
    {
      id: 'number',
      label: 'Có ít nhất 1 chữ số (0-9)',
      isValid: /[0-9]/.test(newPassword),
    },
    {
      id: 'special',
      label: 'Có ít nhất 1 ký tự đặc biệt (!@#$%^&*...)',
      isValid: /[^a-zA-Z0-9]/.test(newPassword),
    },
  ];

  const isNewPasswordValid = newPasswordCriteria.every((item) => item.isValid);
  const isConfirmNewPasswordMatched =
    confirmNewPassword.length > 0 && confirmNewPassword === newPassword;
  const isConfirmNewPasswordInvalid =
    confirmNewPassword.length > 0 && confirmNewPassword !== newPassword;

  const isResetSubmitDisabled =
    !newPassword ||
    !isNewPasswordValid ||
    !isConfirmNewPasswordMatched ||
    isLoading;

  // ── OTP Countdown Timer ──
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (currentView === 'otp' && countdown > 0) {
      timer = setInterval(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [currentView, countdown]);

  // Focus first OTP field when entering OTP view
  useEffect(() => {
    if (currentView === 'otp') {
      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 300);
    }
  }, [currentView]);

  // Masked email for display: user***@domain.com

  // ── Execute OTP Verification ──
  const executeOtpVerification = async (codeToVerify: string) => {
    if (isLoading) return;
    if (codeToVerify.length < 6) {
      setErrorMessage('Vui lòng nhập đủ 6 chữ số mã OTP.');
      return;
    }

    const emailToVerify = (targetEmail || signUpEmail || forgotEmail).trim();
    if (!emailToVerify) {
      setErrorMessage('Không tìm thấy thông tin email cần xác thực.');
      return;
    }

    // ── XỬ LÝ CHO QUÊN MẬT KHẨU ──
    if (otpPurpose === 'reset_password') {
      try {
        setIsLoading(true);
        setErrorMessage(null);
        await authService.verifyResetCode({
          email: emailToVerify,
          code: codeToVerify,
        });

        setSuccessMessage('Mã OTP chính xác! Đang chuyển sang bước tạo mật khẩu mới...');
        setTimeout(() => {
          setSuccessMessage(null);
          setCurrentView('reset');
        }, 900);
      } catch (err: any) {
        setErrorMessage(err.message || 'Mã xác thực không hợp lệ hoặc đã hết hạn.');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // ── XỬ LÝ CHO ĐĂNG KÝ (KÍCH HOẠT EMAIL) ──
    try {
      setIsLoading(true);
      setErrorMessage(null);
      await authService.verifyEmail({
        email: emailToVerify,
        code: codeToVerify,
      });

      setSuccessMessage('Kích hoạt tài khoản thành công! Đang tự động đăng nhập...');

      // Tự động đăng nhập nếu có thông tin mật khẩu vừa đăng ký
      if (signUpPassword) {
        try {
          const loginRes = await authService.login({
            email: emailToVerify,
            password: signUpPassword,
          });

          if (loginRes.data) {
            login({
              userId: loginRes.data.user.userId || (loginRes.data.user as { id?: string }).id,
              email: loginRes.data.user.email,
              name: loginRes.data.user.fullName,
              role: loginRes.data.user.role || (loginRes.data.user as any).roleName,
              accessToken: loginRes.data.accessToken,
              refreshToken: loginRes.data.refreshToken,
            });

            const loggedUserRole = loginRes.data.user.role;

            setTimeout(() => {
              setSuccessMessage(null);
              if (onSuccess) {
                onSuccess({ email: emailToVerify, name: signUpName });
              } else {
const currentRole = useUserStore.getState().role || normalizeRole(loggedUserRole);
                const defaultTarget = homePathForRole(currentRole);
                navigate(defaultTarget, { replace: true });
              }
              if (onClose) onClose();
            }, 1000);
            return;
          }
        } catch {
          // Bỏ qua lỗi auto-login, chuyển về màn hình đăng nhập
        }
      }

      setTimeout(() => {
        setSuccessMessage(null);
        setSignInEmail(emailToVerify);
        setCurrentView('signin');
      }, 1200);
    } catch (err: any) {
      setErrorMessage(err.message || 'Mã xác thực không hợp lệ hoặc đã hết hạn.');
    } finally {
      setIsLoading(false);
    }
  };

  // ── OTP Input Handlers ──
  const handleOtpChange = (index: number, val: string) => {
    // Only accept numeric characters
    const cleanVal = val.replace(/[^0-9]/g, '');
    if (!cleanVal) {
      const nextOtp = [...otp];
      nextOtp[index] = '';
      setOtp(nextOtp);
      return;
    }

    const lastDigit = cleanVal.slice(-1);
    const nextOtp = [...otp];
    nextOtp[index] = lastDigit;
    setOtp(nextOtp);

    // Auto-focus next field
    if (lastDigit && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }

    // Tự động xác thực ngay lập tức khi đã điền đủ 6 số
    const fullCode = nextOtp.join('');
    if (fullCode.length === 6 && !nextOtp.includes('')) {
      otpInputRefs.current[index]?.blur();
      executeOtpVerification(fullCode);
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!otp[index] && index > 0) {
        otpInputRefs.current[index - 1]?.focus();
      }
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text').replace(/[^0-9]/g, '').slice(0, 6);
    if (!pastedData) return;

    const nextOtp = [...otp];
    for (let i = 0; i < 6; i++) {
      nextOtp[i] = pastedData[i] || '';
    }
    setOtp(nextOtp);

    const focusIndex = Math.min(pastedData.length, 5);
    otpInputRefs.current[focusIndex]?.focus();

    // Tự động xác thực ngay lập tức nếu dán đủ 6 số
    if (pastedData.length === 6) {
      otpInputRefs.current[focusIndex]?.blur();
      executeOtpVerification(pastedData);
    }
  };

  const handleResendOtp = async () => {
    if (countdown > 0 || isResending) return;
    const emailToResend = targetEmail || signUpEmail || forgotEmail;
    setIsResending(true);
    setResendNotice('Đang gửi lại mã xác nhận mới...');
    try {
      if (otpPurpose === 'reset_password') {
        await authService.forgotPassword({ email: emailToResend });
      } else {
        await authService.resendCode({ email: emailToResend });
      }
      setCountdown(60);
      setOtp(['', '', '', '', '', '']);
      setResendNotice('Đã gửi lại mã OTP mới vào hộp thư của bạn!');
      otpInputRefs.current[0]?.focus();
      setTimeout(() => setResendNotice(''), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'Không thể gửi lại mã OTP. Vui lòng thử lại sau.');
    } finally {
      setIsResending(false);
    }
  };

  // ── Lưu phiên đăng nhập và chuyển hướng (dùng chung cho mật khẩu và Google) ──
  const completeLogin = (data: LoginResponse, successText: string) => {
    login({
      userId: data.user.userId || (data.user as { id?: string }).id,
      email: data.user.email,
      name: data.user.fullName,
role: data.user.role || (data.user as any).roleName,
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });

    setSuccessMessage(successText);
    setTimeout(() => {
      setSuccessMessage(null);
      if (onSuccess) {
        onSuccess({ email: data.user.email, name: data.user.fullName });
      } else {
const currentRole = useUserStore.getState().role || normalizeRole(data.user.role || (data.user as any).roleName);
        const defaultTarget = homePathForRole(currentRole);
        navigate(defaultTarget, { replace: true });
      }
      if (onClose) onClose();
    }, 1000);
  };

  // ── Form Submissions ──
  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!signInEmail || !signInPassword) {
      setErrorMessage('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }

    try {
      setIsLoading(true);
      const res = await authService.login({
        email: signInEmail.trim(),
        password: signInPassword,
      });

      if (res.data) {
        completeLogin(res.data, 'Đăng nhập thành công! Đang chuyển hướng...');
      }
    } catch (err: any) {
      let msg = err.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại tài khoản hoặc mật khẩu.';
      if (err.code === 'AUTH_INVALID_CREDENTIALS') {
        msg = 'Email hoặc mật khẩu không chính xác.';
      } else if (err.code === 'AUTH_EMAIL_NOT_VERIFIED') {
        msg = 'Tài khoản chưa được kích hoạt email. Vui lòng xác thực mã OTP.';
      } else if (err.code === 'AUTH_ACCOUNT_LOCKED') {
        msg = 'Tài khoản đã bị tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau.';
      } else if (err.code === 'AUTH_ACCOUNT_DEACTIVATED') {
        msg = 'Tài khoản của bạn đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.';
      } else if (err.code === 'AUTH_PASSWORD_NOT_SET') {
        msg = 'Tài khoản được đăng ký qua Google/VNeID chưa đặt mật khẩu. Vui lòng đăng nhập qua Google/VNeID hoặc sử dụng Quên mật khẩu.';
      }
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  // ── Đăng nhập bằng Google: gửi ID token lên backend để nhận JWT của hệ thống ──
  const handleGoogleCredential = async (idToken: string) => {
    if (isLoading) return;
    setErrorMessage(null);

    try {
      setIsLoading(true);
      const res = await authService.googleLogin({ idToken });
      if (res.data) {
        completeLogin(res.data, 'Đăng nhập bằng tài khoản Google thành công! Đang chuyển hướng...');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Đăng nhập bằng Google không thành công. Vui lòng thử lại.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleError = () => {
    setErrorMessage('Không thể kết nối với Google. Vui lòng thử lại hoặc đăng nhập bằng email và mật khẩu.');
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const emailTrim = signUpEmail.trim();
    const nameTrim = signUpName.trim();

    if (!nameTrim) {
      setErrorMessage('Vui lòng nhập họ và tên của bạn.');
      return;
    }
    if (!emailTrim || !emailTrim.includes('@')) {
      setErrorMessage('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    if (signUpPassword.length < 8) {
      setErrorMessage('Mật khẩu cần có độ dài tối thiểu 8 ký tự.');
      return;
    }
    if (!/[A-Z]/.test(signUpPassword)) {
      setErrorMessage('Mật khẩu phải chứa ít nhất 1 chữ cái in hoa (A-Z).');
      return;
    }
    if (!/[0-9]/.test(signUpPassword)) {
      setErrorMessage('Mật khẩu phải chứa ít nhất 1 chữ số (0-9).');
      return;
    }
    if (!/[^a-zA-Z0-9]/.test(signUpPassword)) {
      setErrorMessage('Mật khẩu phải chứa ít nhất 1 ký tự đặc biệt (!@#$%^&*...).');
      return;
    }
    if (signUpPassword !== signUpConfirmPassword) {
      setErrorMessage('Mật khẩu xác nhận chưa trùng khớp.');
      return;
    }

    try {
      setIsLoading(true);
      await authService.register({
        email: emailTrim,
        fullName: nameTrim,
        password: signUpPassword,
        confirmPassword: signUpConfirmPassword,
      });

      // Chuyển sang màn hình xác thực mã OTP
      setTargetEmail(emailTrim);
      setOtpPurpose('verify_email');
      setCountdown(60);
      setOtp(['', '', '', '', '', '']);
      setResendNotice(`Mã OTP xác thực 6 số đã được gửi đến email ${emailTrim}!`);
      setCurrentView('otp');
    } catch (err: any) {
      if (err.code === 'EMAIL_ALREADY_EXISTS' || err.code === 'AUTH_EMAIL_EXISTS') {
        setErrorMessage('Email này đã được sử dụng. Vui lòng đăng nhập hoặc sử dụng email khác.');
      } else {
        setErrorMessage(err.message || 'Đăng ký tài khoản không thành công. Vui lòng thử lại.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const emailTrim = forgotEmail.trim();
    if (!emailTrim || !emailTrim.includes('@')) {
      setErrorMessage('Vui lòng nhập email hợp lệ để nhận mã xác nhận.');
      return;
    }

    try {
      setIsLoading(true);
      await authService.forgotPassword({ email: emailTrim });
      setTargetEmail(emailTrim);
      setOtpPurpose('reset_password');
      setCountdown(60);
      setOtp(['', '', '', '', '', '']);
      setResendNotice(`Mã OTP 6 chữ số đã được gửi đến email ${emailTrim}!`);
      setCurrentView('otp');
    } catch (err: any) {
      setErrorMessage(err.message || 'Không thể gửi mã xác nhận. Vui lòng kiểm tra lại email.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (newPassword.length < 8) {
      setErrorMessage('Mật khẩu mới phải có tối thiểu 8 ký tự.');
      return;
    }
    if (!isNewPasswordValid) {
      setErrorMessage('Mật khẩu mới chưa đáp ứng đầy đủ các tiêu chuẩn bảo mật.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMessage('Mật khẩu xác nhận chưa trùng khớp.');
      return;
    }

    const emailToVerify = (targetEmail || forgotEmail).trim();

    try {
      setIsLoading(true);
      await authService.resetPassword({
        email: emailToVerify,
        code: otp.join(''),
        newPassword,
        confirmPassword: confirmNewPassword,
      });

      setSuccessMessage('Đặt lại mật khẩu thành công! Đang chuyển đến màn hình đăng nhập...');
      setTimeout(() => {
        setSuccessMessage(null);
        setSignInEmail(emailToVerify);
        setSignInPassword('');
        setCurrentView('signin');
        if (!isModal) {
          navigate('/login');
        }
      }, 1500);
    } catch (err: any) {
      setErrorMessage(err.message || 'Không thể đặt lại mật khẩu. Vui lòng thử lại sau.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleOtpSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    executeOtpVerification(otp.join(''));
  };

  return (
    <div className="auth-container relative w-full max-w-[460px] bg-[var(--bg-surface)] text-[var(--text-main)] rounded-2xl sm:rounded-3xl shadow-[var(--shadow-modal)] border border-[var(--border-main)] overflow-hidden">
      {/* Top Accent Gradient Bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[var(--primary)] via-[var(--primary-text)] to-[var(--secondary)]" />

      {/* Modal Close Button if opened in modal mode */}
      {isModal && onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="absolute top-4 right-4 p-2 rounded-full text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors z-20 cursor-pointer"
        >
          <X size={18} />
        </button>
      )}

      {/* Main Body with AnimatePresence */}
      <div className="p-6 sm:p-8">


        {/* Success Modal Toast / Overlay */}
        <AnimatePresence>
          {successMessage && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="py-10 flex flex-col items-center text-center space-y-3"
            >
              <div className="w-16 h-16 rounded-full bg-[var(--status-success-bg)] text-[var(--primary-text)] flex items-center justify-center animate-bounce">
                <CheckCircle2 size={36} />
              </div>
              <h3 className="text-xl font-bold text-[var(--text-main)]">Thao tác thành công!</h3>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-xs">{successMessage}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {!successMessage && (
          <AnimatePresence mode="wait">
            {/* ══════════════════════════════════════════════════════════
                1. MÀN HÌNH ĐĂNG NHẬP (SIGN IN)
            ══════════════════════════════════════════════════════════ */}
            {currentView === 'signin' && (
              <motion.div
                key="signin"
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ duration: 0.22, ease: 'easeInOut' }}
              >
                <div className="text-center mb-6">

                  <h2 className="text-2xl font-black text-[var(--text-main)] tracking-tight">
                    Đăng nhập
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    Nhập thông tin tài khoản của bạn để tiếp tục
                  </p>
                </div>

                {errorMessage && (
                  <div className="mb-4 p-3 rounded-xl bg-[var(--status-error-bg)] border border-[var(--status-error-border)] text-[var(--danger-text)] text-xs flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <form onSubmit={handleSignInSubmit} className="space-y-4">
                  {/* Email / Username Input */}
                  <div>
                    <label htmlFor="auth-signin-email" className="block text-xs font-semibold text-[var(--text-main)] mb-1.5">
                      Email hoặc Tên tài khoản
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-dim)]">
                        <Mail size={16} />
                      </div>
                      <input
                        id="auth-signin-email"
                        type="text"
                        required
                        value={signInEmail}
                        onChange={(e) => setSignInEmail(e.target.value)}
                        placeholder="ví dụ: yourname@gmail.com"
                        spellCheck={false}
                        autoComplete="email"
                        className="w-full pl-10 pr-3.5 py-2.5 bg-[var(--bg-input)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder:text-[var(--text-placeholder)] focus:outline-none focus:border-[var(--primary)] focus:ring-4 focus:ring-[var(--primary)]/15 transition-all font-medium"
                      />
                    </div>
                  </div>

                  {/* Password Input with eye/eye-off toggle */}
                  <div>
                    <label htmlFor="auth-signin-password" className="block text-xs font-semibold text-[var(--text-main)] mb-1.5">
                      Mật khẩu
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-dim)]">
                        <Lock size={16} />
                      </div>
                      <input
                        id="auth-signin-password"
                        type={showSignInPassword ? 'text' : 'password'}
                        required
                        value={signInPassword}
                        onChange={(e) => setSignInPassword(e.target.value)}
                        placeholder="••••••••"
                        spellCheck={false}
                        autoComplete="current-password"
                        className="w-full pl-10 pr-11 py-2.5 bg-[var(--bg-input)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder:text-[var(--text-placeholder)] focus:outline-none focus:border-[var(--primary)] focus:ring-4 focus:ring-[var(--primary)]/15 transition-all font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignInPassword(!showSignInPassword)}
                        aria-label={showSignInPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute inset-y-0 right-0 min-w-10 px-3 flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer rounded-r-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                      >
                        {showSignInPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  {/* Remember Me & Forgot Password Row */}
                  <div className="flex items-center justify-between text-xs pt-1">
                    <label className="flex items-center gap-2 cursor-pointer text-[var(--text-muted)] select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded text-[var(--primary)] border-[var(--border-main)] focus:ring-[var(--primary)] cursor-pointer accent-[var(--primary)]"
                      />
                      <span>Ghi nhớ đăng nhập</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        setErrorMessage(null);
                        setOtpPurpose('reset_password');
                        setCurrentView('forgot');
                        if (!isModal) {
                          navigate('/forgot-password');
                        }
                      }}
                      className="font-semibold text-[var(--primary-text)] hover:text-[var(--primary-hover)] hover:underline cursor-pointer transition-colors"
                    >
                      Quên mật khẩu?
                    </button>
                  </div>

                  {/* Sign In Submit Button */}
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full mt-2 py-3 px-4 rounded-xl font-bold text-sm text-[var(--on-primary)] bg-[var(--primary)] hover:bg-[var(--primary-hover)] shadow-md shadow-[var(--primary-glow)] hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer group disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {isLoading ? (
                      <div className="w-5 h-5 border-2 border-[var(--on-primary)] border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <span>Đăng nhập</span>
                    )}
                  </button>
                </form>

                {/* Đăng nhập bằng Google / VNeID (mỗi nút ẩn nếu chưa cấu hình) */}
                {(isGoogleAuthEnabled || isVneidEnabled) && (
                  <>
                    <div className="relative my-4">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-[var(--border-main)]" />
                      </div>
                      <div className="relative flex justify-center text-xs">
                        <span className="px-3 bg-[var(--bg-surface)] text-[var(--text-muted)] font-medium">Hoặc tiếp tục với</span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2.5">
                      <GoogleSignInButton
                        text="signin_with"
                        disabled={isLoading}
                        onCredential={handleGoogleCredential}
                        onError={handleGoogleError}
                      />
                      <VneidSignInButton label="Đăng nhập bằng VNeID" disabled={isLoading} onError={setErrorMessage} />
                    </div>
                  </>
                )}

                {/* Footer Switch to Sign Up */}
                <div className="mt-6 pt-5 border-t border-[var(--border-subtle)] text-center text-xs text-[var(--text-muted)]">
                  Chưa có tài khoản SPACEIN?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setCurrentView('signup');
                      if (!isModal) {
                        navigate('/register');
                      }
                    }}
                    className="font-bold text-[var(--primary-text)] hover:text-[var(--primary-hover)] hover:underline cursor-pointer"
                  >
                    Đăng ký ngay
                  </button>
                </div>
              </motion.div>
            )}

            {/* ══════════════════════════════════════════════════════════
                2. MÀN HÌNH ĐĂNG KÝ (SIGN UP)
            ══════════════════════════════════════════════════════════ */}
            {currentView === 'signup' && (
              <motion.div
                key="signup"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.22, ease: 'easeInOut' }}
              >
                <div className="text-center mb-5">

                  <h2 className="text-2xl font-black text-[var(--text-main)] tracking-tight">
                    Đăng ký tài khoản
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-1">
                    Gia nhập mạng lưới đỗ xe thông minh hàng đầu
                  </p>
                </div>

                {errorMessage && (
                  <div className="mb-4 p-3 rounded-xl bg-[var(--status-error-bg)] border border-[var(--status-error-border)] text-[var(--danger-text)] text-xs flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <form onSubmit={handleSignUpSubmit} className="space-y-3.5">
                  {/* Full Name */}
                  <div>
                    <label htmlFor="auth-signup-name" className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                      Họ và tên
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-dim)]">
                        <User size={16} />
                      </div>
                      <input
                        id="auth-signup-name"
                        type="text"
                        required
                        value={signUpName}
                        onChange={(e) => setSignUpName(e.target.value)}
                        placeholder="Họ và tên"
                        spellCheck={false}
                        autoComplete="name"
                        className="w-full pl-10 pr-3.5 py-2.5 bg-[var(--bg-input)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder:text-[var(--text-placeholder)] focus:outline-none focus:border-[var(--primary)] focus:ring-4 focus:ring-[var(--primary)]/15 transition-all font-medium"
                      />
                    </div>
                  </div>

                  {/* Email */}
                  <div>
                    <label htmlFor="auth-signup-email" className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                      Email
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-dim)]">
                        <Mail size={16} />
                      </div>
                      <input
                        id="auth-signup-email"
                        type="email"
                        required
                        value={signUpEmail}
                        onChange={(e) => setSignUpEmail(e.target.value)}
                        placeholder="ví dụ: yourname@gmail.com"
                        spellCheck={false}
                        autoComplete="email"
                        className="w-full pl-10 pr-3.5 py-2.5 bg-[var(--bg-input)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder:text-[var(--text-placeholder)] focus:outline-none focus:border-[var(--primary)] focus:ring-4 focus:ring-[var(--primary)]/15 transition-all font-medium"
                      />
                    </div>
                  </div>

                  {/* Password */}
                  <div>
                    <label htmlFor="auth-signup-password" className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                      Mật khẩu
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-dim)]">
                        <Lock size={16} />
                      </div>
                      <input
                        id="auth-signup-password"
                        type={showSignUpPassword ? 'text' : 'password'}
                        required
                        value={signUpPassword}
                        onChange={(e) => setSignUpPassword(e.target.value)}
                        placeholder="Mật khẩu"
                        spellCheck={false}
                        autoComplete="new-password"
                        className="w-full pl-10 pr-11 py-2.5 bg-[var(--bg-input)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder:text-[var(--text-placeholder)] focus:outline-none focus:border-[var(--primary)] focus:ring-4 focus:ring-[var(--primary)]/15 transition-all font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignUpPassword(!showSignUpPassword)}
                        aria-label={showSignUpPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute inset-y-0 right-0 min-w-10 px-3 flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer rounded-r-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                      >
                        {showSignUpPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>

                    {/* ── Password Checklist (SRS Realtime) ── */}
                    <div className="mt-2.5 p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-1.5">
                      <span className="block text-[11px] font-bold text-[var(--text-main)] uppercase tracking-wider">
                        Tiêu chuẩn mật khẩu an toàn:
                      </span>
                      <ul className="space-y-1">
                        {passwordCriteria.map((item) => (
                          <li
                            key={item.id}
                            className={`flex items-center gap-2 text-xs transition-colors ${item.isValid
                              ? 'text-[var(--secondary)] font-medium'
                              : 'text-[var(--text-muted)]'
                              }`}
                          >
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 text-[10px] transition-all ${item.isValid
                                ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                                : 'bg-[var(--border-main)] text-[var(--text-dim)]'
                                }`}
                            >
                              <Check size={11} strokeWidth={3} />
                            </span>
                            <span>{item.label}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Confirm Password */}
                  <div>
                    <label htmlFor="auth-signup-confirm-password" className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                      Xác nhận mật khẩu
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-dim)]">
                        <Lock size={16} />
                      </div>
                      <input
                        id="auth-signup-confirm-password"
                        type={showSignUpConfirmPassword ? 'text' : 'password'}
                        required
                        value={signUpConfirmPassword}
                        onChange={(e) => setSignUpConfirmPassword(e.target.value)}
                        placeholder="Nhập lại mật khẩu"
                        spellCheck={false}
                        autoComplete="new-password"
                        className={`w-full pl-10 pr-11 py-2.5 bg-[var(--bg-input)] border rounded-xl text-xs sm:text-sm text-[var(--text-main)] font-medium placeholder:text-[var(--text-placeholder)] focus:outline-none focus:ring-4 transition-all ${isConfirmPasswordInvalid
                          ? 'border-[var(--status-error)] focus:border-[var(--status-error)] focus:ring-[var(--status-error)]/15'
                          : isConfirmPasswordMatched
                            ? 'border-[var(--primary)] focus:border-[var(--primary)] focus:ring-[var(--primary)]/15'
                            : 'border-[var(--border-main)] focus:border-[var(--primary)] focus:ring-[var(--primary)]/15'
                          }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignUpConfirmPassword(!showSignUpConfirmPassword)}
                        aria-label={showSignUpConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                        className="absolute inset-y-0 right-0 min-w-10 px-3 flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer rounded-r-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                      >
                        {showSignUpConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>

                    {/* Realtime Confirm Password Error / Success Alert */}
                    {isConfirmPasswordInvalid && (
                      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--danger-text)]">
                        <AlertCircle size={13} className="shrink-0" />
                        <span>Mật khẩu xác nhận chưa trùng khớp.</span>
                      </div>
                    )}
                    {isConfirmPasswordMatched && (
                      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--primary-text)]">
                        <CheckCircle2 size={13} className="shrink-0" />
                        <span>Mật khẩu xác nhận đã trùng khớp!</span>
                      </div>
                    )}
                  </div>

                  {/* Sign Up Submit Button */}
                  <button
                    type="submit"
                    disabled={isLoading || isSignUpSubmitDisabled}
                    className={`w-full mt-3 py-3 px-4 rounded-xl font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 group ${isSignUpSubmitDisabled || isLoading
                      ? 'bg-[var(--bg-surface-3)] text-[var(--text-disabled)] cursor-not-allowed shadow-none border border-[var(--border-main)]'
                      : 'text-[var(--on-primary)] bg-[var(--primary)] hover:bg-[var(--primary-hover)] shadow-[var(--primary-glow)] hover:shadow-lg cursor-pointer'
                      }`}
                  >
                    {isLoading ? (
                      <div className="w-5 h-5 border-2 border-[var(--on-primary)] border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <span>Đăng ký tài khoản</span>
                        <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                      </>
                    )}
                  </button>
                </form>

                {/* Đăng ký bằng Google / VNeID (mỗi nút ẩn nếu chưa cấu hình) */}
                {(isGoogleAuthEnabled || isVneidEnabled) && (
                  <>
                    <div className="relative my-4">
                      <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-[var(--border-main)]" />
                      </div>
                      <div className="relative flex justify-center text-xs">
                        <span className="px-3 bg-[var(--bg-surface)] text-[var(--text-muted)] font-medium">Hoặc tiếp tục với</span>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2.5">
                      <GoogleSignInButton
                        text="signup_with"
                        disabled={isLoading}
                        onCredential={handleGoogleCredential}
                        onError={handleGoogleError}
                      />
                      <VneidSignInButton label="Đăng ký bằng VNeID" disabled={isLoading} onError={setErrorMessage} />
                    </div>
                  </>
                )}

                {/* Footer Switch to Sign In */}
                <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] text-center text-xs text-[var(--text-muted)]">
                  Đã có tài khoản?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setCurrentView('signin');
                      if (!isModal) {
                        navigate('/login');
                      }
                    }}
                    className="font-bold text-[var(--primary-text)] hover:text-[var(--primary-hover)] hover:underline cursor-pointer"
                  >
                    Đăng nhập tại đây
                  </button>
                </div>
              </motion.div>
            )}

            {/* ══════════════════════════════════════════════════════════
                3. MÀN HÌNH QUÊN MẬT KHẨU (FORGOT PASSWORD)
            ══════════════════════════════════════════════════════════ */}
            {currentView === 'forgot' && (
              <motion.div
                key="forgot"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.22, ease: 'easeInOut' }}
              >
                <div className="text-center mb-6">

                  <h2 className="text-2xl font-black text-[var(--text-main)] tracking-tight">
                    Quên mật khẩu?
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed max-w-xs mx-auto">
                    Đừng lo lắng! Vui lòng nhập địa chỉ email đã đăng ký tài khoản để chúng tôi gửi mã OTP xác nhận.
                  </p>
                </div>

                {errorMessage && (
                  <div className="mb-4 p-3 rounded-xl bg-[var(--status-error-bg)] border border-[var(--status-error-border)] text-[var(--danger-text)] text-xs flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <form onSubmit={handleForgotSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="auth-forgot-email" className="block text-xs font-semibold text-[var(--text-main)] mb-1.5">
                      Email đăng ký tài khoản
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-dim)]">
                        <Mail size={16} />
                      </div>
                      <input
                        id="auth-forgot-email"
                        type="email"
                        required
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="ví dụ: yourname@gmail.com"
                        spellCheck={false}
                        autoComplete="email"
                        className="w-full pl-10 pr-3.5 py-2.5 bg-[var(--bg-input)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder:text-[var(--text-placeholder)] focus:outline-none focus:border-[var(--primary)] focus:ring-4 focus:ring-[var(--primary)]/15 transition-all font-medium"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-3 px-4 rounded-xl font-bold text-sm text-[var(--on-primary)] bg-[var(--primary)] hover:bg-[var(--primary-hover)] shadow-md shadow-[var(--primary-glow)] hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer group disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {isLoading ? (
                      <div className="w-5 h-5 border-2 border-[var(--on-primary)] border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <span>Gửi mã xác nhận</span>
                    )}
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-[var(--border-subtle)] text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setCurrentView('signin');
                      if (!isModal) {
                        navigate('/login');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer transition-colors"
                  >
                    <ArrowLeft size={14} />
                    <span>Quay lại Đăng nhập</span>
                  </button>
                </div>
              </motion.div>
            )}

            {/* ══════════════════════════════════════════════════════════
                4. MÀN HÌNH NHẬP MÃ OTP 6 SỐ (OTP VERIFICATION)
            ══════════════════════════════════════════════════════════ */}
            {currentView === 'otp' && (
              <motion.div
                key="otp"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.22, ease: 'easeInOut' }}
              >
                <div className="text-center mb-6">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary-text)] flex items-center justify-center mx-auto mb-3 shadow-xs">
                    <Mail size={24} />
                  </div>
                  <h2 className="text-2xl font-black text-[var(--text-main)] tracking-tight">
                    {otpPurpose === 'reset_password' ? 'Xác thực Đặt lại mật khẩu' : 'Xác thực Email'}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed max-w-xs mx-auto">
                    Mã xác thực OTP gồm 6 chữ số đã được gửi đến:<br />
                    <strong className="text-[var(--text-main)] font-bold text-sm inline-block mt-0.5">
                      {targetEmail || signUpEmail || forgotEmail || 'email của bạn'}
                    </strong>
                  </p>
                </div>

                {errorMessage && (
                  <div className="mb-4 p-3 rounded-xl bg-[var(--status-error-bg)] border border-[var(--status-error-border)] text-[var(--danger-text)] text-xs flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {resendNotice && (
                  <div className="mb-4 p-3 rounded-xl bg-[var(--status-success-bg)] border border-[var(--status-success-border)] text-[var(--primary-text)] text-xs flex items-center gap-2">
                    <CheckCircle2 size={15} className="shrink-0" />
                    <span>{resendNotice}</span>
                  </div>
                )}

                <form onSubmit={handleOtpSubmit} className="space-y-6">
                  {/* 6 Separate OTP Inputs */}
                  <div className="flex items-center justify-between gap-2 sm:gap-2.5">
                    {otp.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpInputRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleOtpChange(idx, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                        onPaste={handleOtpPaste}
                        className={`w-11 h-13 sm:w-13 sm:h-14 text-center text-xl sm:text-2xl font-extrabold text-[var(--text-main)] bg-[var(--bg-input)] border rounded-xl focus:outline-none focus:ring-4 transition-all ${digit
                          ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/20'
                          : 'border-[var(--border-main)] focus:border-[var(--primary)] focus:ring-[var(--primary)]/15'
                          }`}
                      />
                    ))}
                  </div>

                  {/* Resend OTP & Countdown */}
                  <div className="flex items-center justify-center text-xs text-[var(--text-muted)]">
                    {countdown > 0 ? (
                      <span className="flex items-center gap-1.5">
                        Gửi lại mã sau:{' '}
                        <strong className="text-[var(--primary-text)] font-bold tabular-nums">
                          {countdown}s
                        </strong>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleResendOtp}
                        disabled={isResending}
                        className="inline-flex items-center gap-1.5 font-bold text-[var(--primary-text)] hover:text-[var(--primary-hover)] hover:underline cursor-pointer transition-colors"
                      >
                        <RotateCw size={13} className={isResending ? 'animate-spin' : ''} />
                        <span>Gửi lại mã OTP</span>
                      </button>
                    )}
                  </div>

                  {/* Confirm OTP Action Button */}
                  <button
                    type="submit"
                    disabled={isLoading || otp.join('').length < 6}
                    className={`w-full py-3 px-4 rounded-xl font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 ${otp.join('').length < 6 || isLoading
                      ? 'bg-[var(--bg-surface-3)] text-[var(--text-disabled)] cursor-not-allowed shadow-none border border-[var(--border-main)]'
                      : 'text-[var(--on-primary)] bg-[var(--primary)] hover:bg-[var(--primary-hover)] shadow-[var(--primary-glow)] hover:shadow-lg cursor-pointer group'
                      }`}
                  >
                    {isLoading ? (
                      <div className="w-5 h-5 border-2 border-[var(--on-primary)] border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <span>Xác thực</span>
                        {otp.join('').length === 6 && (
                          <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                        )}
                      </>
                    )}
                  </button>
                </form>

                {/* Return to Sign In Link */}
                <div className="mt-6 pt-5 border-t border-[var(--border-subtle)] text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setCurrentView('signin');
                      if (!isModal) {
                        navigate('/login');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer transition-colors"
                  >
                    <ArrowLeft size={14} />
                    <span>Quay lại Đăng nhập</span>
                  </button>
                </div>
              </motion.div>
            )}

            {/* ══════════════════════════════════════════════════════════
                5. MÀN HÌNH ĐẶT LẠI MẬT KHẨU (RESET PASSWORD)
            ══════════════════════════════════════════════════════════ */}
            {currentView === 'reset' && (
              <motion.div
                key="reset"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.22, ease: 'easeInOut' }}
              >
                <div className="text-center mb-5">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary-text)] flex items-center justify-center mx-auto mb-3 shadow-xs">
                    <KeyRound size={24} />
                  </div>
                  <h2 className="text-2xl font-black text-[var(--text-main)] tracking-tight">
                    Tạo mật khẩu mới
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed max-w-xs mx-auto">
                    Thiết lập mật khẩu an toàn mới cho tài khoản:<br />
                    <strong className="text-[var(--text-main)] font-bold text-sm inline-block mt-0.5">
                      {targetEmail || forgotEmail}
                    </strong>
                  </p>
                </div>

                {errorMessage && (
                  <div className="mb-4 p-3 rounded-xl bg-[var(--status-error-bg)] border border-[var(--status-error-border)] text-[var(--danger-text)] text-xs flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <form onSubmit={handleResetPasswordSubmit} className="space-y-3.5">
                  {/* New Password */}
                  <div>
                    <label htmlFor="auth-reset-new-password" className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                      Mật khẩu mới
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-dim)]">
                        <Lock size={16} />
                      </div>
                      <input
                        id="auth-reset-new-password"
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Mật khẩu mới"
                        spellCheck={false}
                        autoComplete="new-password"
                        className="w-full pl-10 pr-11 py-2.5 bg-[var(--bg-input)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder:text-[var(--text-placeholder)] focus:outline-none focus:border-[var(--primary)] focus:ring-4 focus:ring-[var(--primary)]/15 transition-all font-medium"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        aria-label={showNewPassword ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                        className="absolute inset-y-0 right-0 min-w-10 px-3 flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer rounded-r-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                      >
                        {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>

                    {/* ── Password Checklist ── */}
                    <div className="mt-2.5 p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-1.5">
                      <span className="block text-[11px] font-bold text-[var(--text-main)] uppercase tracking-wider">
                        Tiêu chuẩn mật khẩu an toàn:
                      </span>
                      <ul className="space-y-1">
                        {newPasswordCriteria.map((item) => (
                          <li
                            key={item.id}
                            className={`flex items-center gap-2 text-xs transition-colors ${item.isValid
                              ? 'text-[var(--secondary)] font-medium'
                              : 'text-[var(--text-muted)]'
                              }`}
                          >
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 text-[10px] transition-all ${item.isValid
                                ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                                : 'bg-[var(--border-main)] text-[var(--text-dim)]'
                                }`}
                            >
                              <Check size={11} strokeWidth={3} />
                            </span>
                            <span>{item.label}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Confirm New Password */}
                  <div>
                    <label htmlFor="auth-reset-confirm-password" className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                      Xác nhận mật khẩu mới
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-dim)]">
                        <Lock size={16} />
                      </div>
                      <input
                        id="auth-reset-confirm-password"
                        type={showConfirmNewPassword ? 'text' : 'password'}
                        required
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Nhập lại mật khẩu mới"
                        spellCheck={false}
                        autoComplete="new-password"
                        className={`w-full pl-10 pr-11 py-2.5 bg-[var(--bg-input)] border rounded-xl text-xs sm:text-sm text-[var(--text-main)] font-medium placeholder:text-[var(--text-placeholder)] focus:outline-none focus:ring-4 transition-all ${isConfirmNewPasswordInvalid
                          ? 'border-[var(--status-error)] focus:border-[var(--status-error)] focus:ring-[var(--status-error)]/15'
                          : isConfirmNewPasswordMatched
                            ? 'border-[var(--primary)] focus:border-[var(--primary)] focus:ring-[var(--primary)]/15'
                            : 'border-[var(--border-main)] focus:border-[var(--primary)] focus:ring-[var(--primary)]/15'
                          }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmNewPassword(!showConfirmNewPassword)}
                        aria-label={showConfirmNewPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                        className="absolute inset-y-0 right-0 min-w-10 px-3 flex items-center justify-center text-[var(--text-dim)] hover:text-[var(--text-main)] cursor-pointer rounded-r-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                      >
                        {showConfirmNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>

                    {isConfirmNewPasswordInvalid && (
                      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--danger-text)]">
                        <AlertCircle size={13} className="shrink-0" />
                        <span>Mật khẩu xác nhận chưa trùng khớp.</span>
                      </div>
                    )}
                    {isConfirmNewPasswordMatched && (
                      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--primary-text)]">
                        <CheckCircle2 size={13} className="shrink-0" />
                        <span>Mật khẩu xác nhận đã trùng khớp!</span>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isResetSubmitDisabled}
                    className={`w-full mt-2 py-3 px-4 rounded-xl font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 group ${isResetSubmitDisabled
                      ? 'bg-[var(--bg-surface-3)] text-[var(--text-disabled)] cursor-not-allowed shadow-none border border-[var(--border-main)]'
                      : 'text-[var(--on-primary)] bg-[var(--primary)] hover:bg-[var(--primary-hover)] shadow-[var(--primary-glow)] hover:shadow-lg cursor-pointer'
                      }`}
                  >
                    {isLoading ? (
                      <div className="w-5 h-5 border-2 border-[var(--on-primary)] border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <span>Xác nhận đổi mật khẩu</span>
                        <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                      </>
                    )}
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-[var(--border-subtle)] text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMessage(null);
                      setCurrentView('signin');
                      if (!isModal) {
                        navigate('/login');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer transition-colors"
                  >
                    <ArrowLeft size={14} />
                    <span>Quay lại Đăng nhập</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
};

export default AuthContainer;
