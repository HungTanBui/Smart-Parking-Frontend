import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AuthContainer } from '../AuthContainer';
import { authService } from '@/services/api/auth.service';
import { useUserStore } from '@/stores/useUserStore';

vi.mock('@/services/api/auth.service', () => ({
  authService: {
    login: vi.fn(),
    googleLogin: vi.fn(),
    register: vi.fn(),
    forgotPassword: vi.fn(),
    verifyResetCode: vi.fn(),
    verifyEmail: vi.fn(),
    resendCode: vi.fn(),
    resetPassword: vi.fn(),
  },
}));
vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, className, style, ...props }: any) => (
      <div className={className} style={style} {...props}>
        {children}
      </div>
    ),
  },
  AnimatePresence: ({ children }: any) => <>{children}</>,
}));
// The Google button only renders when a client id is configured; do not depend on the local .env
vi.mock('../googleAuthConfig', () => ({
  GOOGLE_CLIENT_ID: 'test-client-id',
  isGoogleAuthEnabled: true,
}));
vi.mock('../GoogleSignInButton', () => ({
  GoogleSignInButton: ({ onCredential }: any) => (
    <button type="button" data-testid="mock-google-button" onClick={() => onCredential?.('mock-id-token')}>
      Mock Google
    </button>
  ),
}));

const EMAIL_PH = 'ví dụ: yourname@gmail.com';
const LOGIN_DATA = {
  data: {
    accessToken: 'at',
    refreshToken: 'rt',
    user: { userId: 'u-1', email: 'an@gmail.com', fullName: 'An', role: 'Customer' },
  },
};

const LocationProbe = () => <div data-testid="path">{useLocation().pathname}</div>;

const renderAuth = (props: React.ComponentProps<typeof AuthContainer> = {}) =>
  render(
    <MemoryRouter initialEntries={['/auth']}>
      <AuthContainer {...props} />
      <LocationProbe />
    </MemoryRouter>,
  );

const path = () => screen.getByTestId('path').textContent;
const otpInputs = () => screen.getAllByRole('textbox') as HTMLInputElement[];
const typeOtp = (code: string) => code.split('').forEach((d, i) => fireEvent.change(otpInputs()[i], { target: { value: d } }));

/** Forgot-password → OTP screen (purpose: reset password). */
const goToResetOtp = async (email = 'an@gmail.com', props: React.ComponentProps<typeof AuthContainer> = {}) => {
  (authService.forgotPassword as any).mockResolvedValueOnce({});
  renderAuth({ initialView: 'forgot', ...props });
  fireEvent.change(screen.getByPlaceholderText(EMAIL_PH), { target: { value: email } });
  fireEvent.click(screen.getByText('Gửi mã xác nhận'));
  await screen.findByText('Xác thực Đặt lại mật khẩu');
};

/** Sign-up → OTP screen (purpose: verify email). */
const goToEmailOtp = async (props: React.ComponentProps<typeof AuthContainer> = {}) => {
  (authService.register as any).mockResolvedValueOnce({});
  const view = renderAuth({ initialView: 'signup', ...props });
  fireEvent.change(screen.getByPlaceholderText('Họ và tên'), { target: { value: 'An' } });
  fireEvent.change(screen.getByPlaceholderText(EMAIL_PH), { target: { value: 'an@gmail.com' } });
  fireEvent.change(screen.getByPlaceholderText('Mật khẩu'), { target: { value: 'StrongPass123!' } });
  fireEvent.change(screen.getByPlaceholderText('Nhập lại mật khẩu'), { target: { value: 'StrongPass123!' } });
  fireEvent.submit(view.container.querySelector('form')!);
  await screen.findByText('Xác thực Email');
  return view;
};

const signIn = (email = 'an@gmail.com', password = 'Password123!') => {
  fireEvent.change(screen.getByPlaceholderText(EMAIL_PH), { target: { value: email } });
  fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
};

describe('AuthContainer – remaining flows (AAA Pattern)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useUserStore.getState().logout();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('OTP for password reset', () => {
    it('should show the default message when the reset code is rejected without a reason', async () => {
      // Arrange
      await goToResetOtp();
      (authService.verifyResetCode as any).mockRejectedValueOnce(new Error(''));

      // Act
      typeOtp('123456');

      // Assert
      expect(await screen.findByText('Mã xác thực không hợp lệ hoặc đã hết hạn.')).toBeInTheDocument();
    });

    it('should show the server message when the reset code is rejected with a reason', async () => {
      // Arrange
      await goToResetOtp();
      (authService.verifyResetCode as any).mockRejectedValueOnce(new Error('Mã đã hết hạn'));

      // Act
      typeOtp('123456');

      // Assert
      expect(await screen.findByText('Mã đã hết hạn')).toBeInTheDocument();
    });

    it('should open the new-password screen after a correct reset code', async () => {
      // Arrange
      await goToResetOtp();
      (authService.verifyResetCode as any).mockResolvedValueOnce({});

      // Act
      typeOtp('123456');

      // Assert
      expect(await screen.findByRole('heading', { name: 'Tạo mật khẩu mới' }, { timeout: 3000 })).toBeInTheDocument();
    });
  });

  describe('OTP for email activation', () => {
    it('should go back to sign-in with the email filled when auto-login returns no data', async () => {
      // Arrange
      await goToEmailOtp();
      (authService.verifyEmail as any).mockResolvedValueOnce({});
      (authService.login as any).mockResolvedValueOnce({ data: null });

      // Act
      typeOtp('123456');

      // Assert
      await screen.findByRole('heading', { name: 'Đăng nhập' }, { timeout: 3000 });
      expect((screen.getByPlaceholderText(EMAIL_PH) as HTMLInputElement).value).toBe('an@gmail.com');
    });

    it('should go back to sign-in when auto-login fails', async () => {
      // Arrange
      await goToEmailOtp();
      (authService.verifyEmail as any).mockResolvedValueOnce({});
      (authService.login as any).mockRejectedValueOnce(new Error('down'));

      // Act
      typeOtp('123456');

      // Assert
      expect(await screen.findByRole('heading', { name: 'Đăng nhập' }, { timeout: 3000 })).toBeInTheDocument();
    });

    it('should log in and call onSuccess and onClose after activation', async () => {
      // Arrange
      const onSuccess = vi.fn();
      const onClose = vi.fn();
      await goToEmailOtp({ onSuccess, onClose });
      (authService.verifyEmail as any).mockResolvedValueOnce({});
      (authService.login as any).mockResolvedValueOnce(LOGIN_DATA);

      // Act
      typeOtp('123456');

      // Assert
      await waitFor(() => expect(onSuccess).toHaveBeenCalledWith({ email: 'an@gmail.com', name: 'An' }), { timeout: 3000 });
      expect(onClose).toHaveBeenCalledOnce();
      expect(useUserStore.getState().isLoggedIn).toBe(true);
    });

    it('should open find parking page after activation when there is no onSuccess', async () => {
      // Arrange
      await goToEmailOtp();
      (authService.verifyEmail as any).mockResolvedValueOnce({});
      (authService.login as any).mockResolvedValueOnce(LOGIN_DATA);

      // Act
      typeOtp('123456');

      // Assert
      await waitFor(() => expect(path()).toBe('/'), { timeout: 3000 });
    });

    it.each([
      ['', 'Mã xác thực không hợp lệ hoặc đã hết hạn.'],
      ['Mã sai', 'Mã sai'],
    ])('should show an error when activation fails (message "%s")', async (reason, shown) => {
      // Arrange
      await goToEmailOtp();
      (authService.verifyEmail as any).mockRejectedValueOnce(new Error(reason));

      // Act
      typeOtp('123456');

      // Assert
      expect(await screen.findByText(shown)).toBeInTheDocument();
    });
  });

  describe('OTP inputs', () => {
    it('should clear a box when a non-digit is typed', async () => {
      // Arrange
      renderAuth({ initialView: 'otp' });
      fireEvent.change(otpInputs()[0], { target: { value: '7' } });

      // Act
      fireEvent.change(otpInputs()[0], { target: { value: 'a' } });

      // Assert
      expect(otpInputs()[0].value).toBe('');
    });

    it('should move back to the previous box on Backspace in an empty box only', async () => {
      // Arrange
      renderAuth({ initialView: 'otp' });
      fireEvent.change(otpInputs()[0], { target: { value: '1' } });
      otpInputs()[1].focus();

      // Act
      fireEvent.keyDown(otpInputs()[1], { key: 'Backspace' });
      const afterEmptyBackspace = document.activeElement;
      otpInputs()[0].focus();
      fireEvent.keyDown(otpInputs()[0], { key: 'Backspace' });
      fireEvent.keyDown(otpInputs()[0], { key: 'Enter' });

      // Assert
      expect(afterEmptyBackspace).toBe(otpInputs()[0]);
      expect(document.activeElement).toBe(otpInputs()[0]);
    });

    it('should ignore a paste without digits', async () => {
      // Arrange
      renderAuth({ initialView: 'otp' });

      // Act
      fireEvent.paste(otpInputs()[0], { clipboardData: { getData: () => 'abc' } });

      // Assert
      expect(otpInputs().every((i) => i.value === '')).toBe(true);
    });

    it('should fill only the pasted digits and not verify a partial code', async () => {
      // Arrange
      renderAuth({ initialView: 'otp' });

      // Act
      fireEvent.paste(otpInputs()[0], { clipboardData: { getData: () => '12' } });

      // Assert
      expect(otpInputs().map((i) => i.value)).toEqual(['1', '2', '', '', '', '']);
      expect(authService.verifyEmail).not.toHaveBeenCalled();
      expect(authService.verifyResetCode).not.toHaveBeenCalled();
    });
  });

  describe('resend OTP', () => {
    const waitCountdown = async () => {
      // The countdown re-arms its interval after every tick, so advance one second at a time
      for (let i = 0; i < 61; i++) {
        await act(async () => {
          vi.advanceTimersByTime(1000);
        });
      }
      return screen.findByText('Gửi lại mã OTP');
    };

    it('should resend through forgot-password when the code is for a password reset', async () => {
      // Arrange
      vi.useFakeTimers({ shouldAdvanceTime: true });
      await goToResetOtp('an@gmail.com');
      const resend = await waitCountdown();
      (authService.forgotPassword as any).mockResolvedValueOnce({});

      // Act
      fireEvent.click(resend);

      // Assert
      await waitFor(() => expect(authService.forgotPassword).toHaveBeenLastCalledWith({ email: 'an@gmail.com' }));
      expect(await screen.findByText('Đã gửi lại mã OTP mới vào hộp thư của bạn!')).toBeInTheDocument();
    });

    it('should resend the activation code only once while a resend is running', async () => {
      // Arrange
      vi.useFakeTimers({ shouldAdvanceTime: true });
      renderAuth({ initialView: 'otp' });
      const resend = await waitCountdown();
      let finish!: () => void;
      (authService.resendCode as any).mockReturnValueOnce(new Promise<void>((r) => (finish = r)));

      // Act
      fireEvent.click(resend);
      fireEvent.click(resend);
      await act(async () => finish());

      // Assert
      expect(authService.resendCode).toHaveBeenCalledOnce();
      expect(authService.resendCode).toHaveBeenCalledWith({ email: '' });
    });

    it.each([
      ['', 'Không thể gửi lại mã OTP. Vui lòng thử lại sau.'],
      ['Quá nhiều lần', 'Quá nhiều lần'],
    ])('should show an error when resending fails (message "%s")', async (reason, shown) => {
      // Arrange
      vi.useFakeTimers({ shouldAdvanceTime: true });
      renderAuth({ initialView: 'otp' });
      const resend = await waitCountdown();
      (authService.resendCode as any).mockRejectedValueOnce(new Error(reason));

      // Act
      fireEvent.click(resend);

      // Assert
      expect(await screen.findByText(shown)).toBeInTheDocument();
    });
  });

  describe('sign in', () => {
    it('should open the lot page and close the modal after a successful sign-in without onSuccess', async () => {
      // Arrange
      const onClose = vi.fn();
      (authService.login as any).mockResolvedValueOnce(LOGIN_DATA);
      renderAuth({ onClose });

      // Act
      signIn();

      // Assert
      await waitFor(() => expect(path()).toBe('/'), { timeout: 3000 });
      expect(onClose).toHaveBeenCalledOnce();
    });

    it('should stay on the form when the server returns no data', async () => {
      // Arrange
      (authService.login as any).mockResolvedValueOnce({ data: null });
      renderAuth();

      // Act
      signIn();

      // Assert
      await waitFor(() => expect(authService.login).toHaveBeenCalled());
      expect(useUserStore.getState().isLoggedIn).toBe(false);
      expect(path()).toBe('/auth');
    });

    it.each([
      ['', 'Đăng nhập thất bại. Vui lòng kiểm tra lại tài khoản hoặc mật khẩu.'],
      ['AUTH_EMAIL_NOT_VERIFIED', 'Tài khoản chưa được kích hoạt email. Vui lòng xác thực mã OTP.'],
      ['AUTH_INVALID_CREDENTIALS', 'Email hoặc mật khẩu không chính xác.'],
    ])('should translate the sign-in error "%s"', async (code, shown) => {
      // Arrange
      (authService.login as any).mockRejectedValueOnce(Object.assign(new Error(''), { code }));
      renderAuth();

      // Act
      signIn();

      // Assert
      expect(await screen.findByText(shown)).toBeInTheDocument();
    });
  });

  describe('Google sign in', () => {
    it('should ignore a second Google credential while the first is being checked', async () => {
      // Arrange
      let finish!: (v: unknown) => void;
      (authService.googleLogin as any).mockReturnValueOnce(new Promise((r) => (finish = r)));
      renderAuth();

      // Act
      fireEvent.click(screen.getByTestId('mock-google-button'));
      fireEvent.click(screen.getByTestId('mock-google-button'));
      await act(async () => finish({ data: null }));

      // Assert
      expect(authService.googleLogin).toHaveBeenCalledOnce();
      expect(useUserStore.getState().isLoggedIn).toBe(false);
    });

    it('should show the default message when Google sign-in fails without a reason', async () => {
      // Arrange
      (authService.googleLogin as any).mockRejectedValueOnce(new Error(''));
      renderAuth();

      // Act
      fireEvent.click(screen.getByTestId('mock-google-button'));

      // Assert
      expect(await screen.findByText('Đăng nhập bằng Google không thành công. Vui lòng thử lại.')).toBeInTheDocument();
    });
  });

  describe('sign up and forgot password errors', () => {
    it('should show the default message when registration fails without a reason', async () => {
      // Arrange
      (authService.register as any).mockRejectedValueOnce(new Error(''));
      const { container } = renderAuth({ initialView: 'signup' });
      fireEvent.change(screen.getByPlaceholderText('Họ và tên'), { target: { value: 'An' } });
      fireEvent.change(screen.getByPlaceholderText(EMAIL_PH), { target: { value: 'an@gmail.com' } });
      fireEvent.change(screen.getByPlaceholderText('Mật khẩu'), { target: { value: 'StrongPass123!' } });
      fireEvent.change(screen.getByPlaceholderText('Nhập lại mật khẩu'), { target: { value: 'StrongPass123!' } });

      // Act
      fireEvent.submit(container.querySelector('form')!);

      // Assert
      expect(await screen.findByText('Đăng ký tài khoản không thành công. Vui lòng thử lại.')).toBeInTheDocument();
    });

    it('should reject a forgot-password email without "@"', async () => {
      // Arrange
      const { container } = renderAuth({ initialView: 'forgot' });
      fireEvent.change(screen.getByPlaceholderText(EMAIL_PH), { target: { value: 'khong-hop-le' } });

      // Act
      fireEvent.submit(container.querySelector('form')!);

      // Assert
      expect(screen.getByText('Vui lòng nhập email hợp lệ để nhận mã xác nhận.')).toBeInTheDocument();
      expect(authService.forgotPassword).not.toHaveBeenCalled();
    });

    it.each([
      ['', 'Không thể gửi mã xác nhận. Vui lòng kiểm tra lại email.'],
      ['Email không tồn tại', 'Email không tồn tại'],
    ])('should show an error when sending the reset code fails (message "%s")', async (reason, shown) => {
      // Arrange
      (authService.forgotPassword as any).mockRejectedValueOnce(new Error(reason));
      renderAuth({ initialView: 'forgot' });
      fireEvent.change(screen.getByPlaceholderText(EMAIL_PH), { target: { value: 'an@gmail.com' } });

      // Act
      fireEvent.click(screen.getByText('Gửi mã xác nhận'));

      // Assert
      expect(await screen.findByText(shown)).toBeInTheDocument();
    });
  });

  describe('new password', () => {
    const fillReset = (password: string, confirm = password) => {
      fireEvent.change(screen.getByPlaceholderText('Mật khẩu mới'), { target: { value: password } });
      fireEvent.change(screen.getByPlaceholderText('Nhập lại mật khẩu mới'), { target: { value: confirm } });
    };

    it.each([
      ['Ab1!', 'Ab1!', 'Mật khẩu mới phải có tối thiểu 8 ký tự.'],
      ['alllowercase1!', 'alllowercase1!', 'Mật khẩu mới chưa đáp ứng đầy đủ các tiêu chuẩn bảo mật.'],
      ['ValidPass123!', 'OtherPass123!', 'Mật khẩu xác nhận chưa trùng khớp.'],
    ])('should block %s / %s', (password, confirm, message) => {
      // Arrange
      const { container } = renderAuth({ initialView: 'reset' });
      fillReset(password, confirm);

      // Act
      fireEvent.submit(container.querySelector('form')!);

      // Assert
      expect(screen.getAllByText(message).length).toBeGreaterThanOrEqual(1);
      expect(authService.resetPassword).not.toHaveBeenCalled();
    });

    it('should open the login page after resetting the password on the full page', async () => {
      // Arrange
      (authService.resetPassword as any).mockResolvedValueOnce({});
      renderAuth({ initialView: 'reset' });
      fillReset('ValidPass123!');

      // Act
      fireEvent.click(screen.getByRole('button', { name: /Xác nhận đổi mật khẩu/i }));

      // Assert
      await waitFor(() => expect(path()).toBe('/login'), { timeout: 3000 });
    });

    it('should stay inside the modal after resetting the password', async () => {
      // Arrange
      (authService.resetPassword as any).mockResolvedValueOnce({});
      renderAuth({ initialView: 'reset', isModal: true });
      fillReset('ValidPass123!');

      // Act
      fireEvent.click(screen.getByRole('button', { name: /Xác nhận đổi mật khẩu/i }));

      // Assert
      await screen.findByRole('heading', { name: 'Đăng nhập' }, { timeout: 3000 });
      expect(path()).toBe('/auth');
    });

    it('should show the default message when resetting fails without a reason', async () => {
      // Arrange
      (authService.resetPassword as any).mockRejectedValueOnce(new Error(''));
      renderAuth({ initialView: 'reset' });
      fillReset('ValidPass123!');

      // Act
      fireEvent.click(screen.getByRole('button', { name: /Xác nhận đổi mật khẩu/i }));

      // Assert
      expect(await screen.findByText('Không thể đặt lại mật khẩu. Vui lòng thử lại sau.')).toBeInTheDocument();
    });
  });

  describe('links inside the modal do not change the page URL', () => {
    it.each([
      ['signin', 'Quên mật khẩu?', 'Quên mật khẩu?'],
      ['signin', 'Đăng ký ngay', 'Đăng ký tài khoản'],
      ['signup', 'Đăng nhập tại đây', 'Đăng nhập'],
      ['forgot', 'Quay lại Đăng nhập', 'Đăng nhập'],
      ['otp', 'Quay lại Đăng nhập', 'Đăng nhập'],
      ['reset', 'Quay lại Đăng nhập', 'Đăng nhập'],
    ] as const)('should switch from %s via "%s" without navigating', (view, link, heading) => {
      // Arrange
      renderAuth({ initialView: view, isModal: true });

      // Act
      fireEvent.click(screen.getByText(link));

      // Assert
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
      expect(path()).toBe('/auth');
    });
  });
});
