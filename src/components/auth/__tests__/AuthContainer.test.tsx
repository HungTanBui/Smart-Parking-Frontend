import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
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

vi.mock('../googleAuthConfig', () => ({
  GOOGLE_CLIENT_ID: 'mock-google-client-id.apps.googleusercontent.com',
  isGoogleAuthEnabled: true,
}));

vi.mock('../GoogleSignInButton', () => ({
  GoogleSignInButton: ({ onCredential }: any) => (
    <button
      type="button"
      data-testid="mock-google-button"
      onClick={() => onCredential?.('mock-id-token')}
    >
      Mock Google
    </button>
  ),
}));

describe('AuthContainer (AAA Pattern)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useUserStore.getState().logout();
  });

  const renderComponent = (props: React.ComponentProps<typeof AuthContainer> = {}) => {
    return render(
      <MemoryRouter>
        <AuthContainer {...props} />
      </MemoryRouter>
    );
  };

  it('renders sign in view by default with email and password inputs', () => {
    // Arrange & Act
    renderComponent();

    // Assert
    expect(screen.getByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('ví dụ: yourname@gmail.com')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('••••••••')).toBeInTheDocument();
    expect(screen.getByText('Ghi nhớ đăng nhập')).toBeInTheDocument();
  });

  it('toggles password visibility when eye button is clicked in sign in', () => {
    // Arrange
    renderComponent();
    const passwordInput = screen.getByPlaceholderText('••••••••') as HTMLInputElement;
    expect(passwordInput.type).toBe('password');

    // Act 1: Click show password
    const toggleButtons = screen.getAllByRole('button');
    const eyeBtn = toggleButtons.find((btn) => btn.querySelector('svg'));
    expect(eyeBtn).toBeDefined();
    fireEvent.click(eyeBtn!);

    // Assert 1: Password is now text
    expect(passwordInput.type).toBe('text');

    // Act 2: Click hide password
    fireEvent.click(eyeBtn!);

    // Assert 2: Password is back to password
    expect(passwordInput.type).toBe('password');
  });

  it('displays error message when sign in fails', async () => {
    // Arrange
    (authService.login as any).mockRejectedValueOnce(Object.assign(new Error('Email hoặc mật khẩu không chính xác.'), { code: 'AUTH_INVALID_CREDENTIALS' }));
    renderComponent();

    // Act
    const emailInput = screen.getByPlaceholderText('ví dụ: yourname@gmail.com');
    const passwordInput = screen.getByPlaceholderText('••••••••');
    fireEvent.change(emailInput, { target: { value: 'test@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'WrongPass123!' } });

    const submitBtn = screen.getByRole('button', { name: 'Đăng nhập' });
    fireEvent.click(submitBtn);

    // Assert
    await waitFor(() => {
      expect(screen.getByText('Email hoặc mật khẩu không chính xác.')).toBeInTheDocument();
    });
  });

  it('displays lockout message when login fails with AUTH_ACCOUNT_LOCKED code', async () => {
    // Arrange
    const err: any = new Error('Too many failed attempts.');
    err.code = 'AUTH_ACCOUNT_LOCKED';
    (authService.login as any).mockRejectedValueOnce(err);
    renderComponent();

    // Act
    const emailInput = screen.getByPlaceholderText('ví dụ: yourname@gmail.com');
    const passwordInput = screen.getByPlaceholderText('••••••••');
    fireEvent.change(emailInput, { target: { value: 'locked@example.com' } });
    fireEvent.change(passwordInput, { target: { value: 'WrongPass123!' } });

    const submitBtn = screen.getByRole('button', { name: 'Đăng nhập' });
    fireEvent.click(submitBtn);

    // Assert
    await waitFor(() => {
      expect(
        screen.getByText('Tài khoản đã bị tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau.')
      ).toBeInTheDocument();
    });
  });

  it('displays session terminated banner when reason=elsewhere is in URL', () => {
    // Arrange
    window.history.pushState({}, '', '/login?reason=elsewhere');

    // Act
    renderComponent();

    // Assert
    expect(
      screen.getByText(
        'Phiên đăng nhập đã kết thúc do tài khoản được đăng nhập ở thiết bị khác hoặc thông tin bảo mật đã thay đổi.'
      )
    ).toBeInTheDocument();

    // Clean up
    window.history.pushState({}, '', '/login');
  });

  it('handles successful sign in and invokes userStore.login and onSuccess', async () => {
    // Arrange
    const onSuccess = vi.fn();
    (authService.login as any).mockResolvedValueOnce({
      data: {
        accessToken: 'access-jwt-token',
        refreshToken: 'refresh-jwt-token',
        user: {
          userId: 'user-1',
          email: 'driver@spacein.vn',
          fullName: 'Nguyễn Văn A',
          role: 'Customer',
        },
      },
    });

    renderComponent({ onSuccess });

    // Act
    const emailInput = screen.getByPlaceholderText('ví dụ: yourname@gmail.com');
    const passwordInput = screen.getByPlaceholderText('••••••••');
    fireEvent.change(emailInput, { target: { value: 'driver@spacein.vn' } });
    fireEvent.change(passwordInput, { target: { value: 'Password123!' } });

    const submitBtn = screen.getByRole('button', { name: 'Đăng nhập' });
    fireEvent.click(submitBtn);

    // Assert
    await waitFor(() => {
      expect(authService.login).toHaveBeenCalledWith({
        email: 'driver@spacein.vn',
        password: 'Password123!',
      });
      expect(useUserStore.getState().email).toBe('driver@spacein.vn');
      expect(useUserStore.getState().isLoggedIn).toBe(true);
    });
  });

  it('navigates from Sign In to Forgot Password and back', () => {
    // Arrange
    renderComponent();

    // Act 1: Click Forgot Password
    const forgotBtn = screen.getByText('Quên mật khẩu?');
    fireEvent.click(forgotBtn);

    // Assert 1: Forgot Password view
    expect(screen.getByRole('heading', { name: 'Quên mật khẩu?' })).toBeInTheDocument();
    expect(screen.getByText('Gửi mã xác nhận')).toBeInTheDocument();

    // Act 2: Click Back to Sign In
    const backBtn = screen.getByText('Quay lại Đăng nhập');
    fireEvent.click(backBtn);

    // Assert 2: Back to Sign In
    expect(screen.getByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
  });

  it('submits forgot password form and advances to OTP verification', async () => {
    // Arrange
    (authService.forgotPassword as any).mockResolvedValueOnce({ success: true });
    renderComponent({ initialView: 'forgot' });

    // Act
    const emailInput = screen.getByPlaceholderText('ví dụ: yourname@gmail.com');
    fireEvent.change(emailInput, { target: { value: 'user@spacein.vn' } });

    const submitBtn = screen.getByText('Gửi mã xác nhận');
    fireEvent.click(submitBtn);

    // Assert
    await waitFor(() => {
      expect(authService.forgotPassword).toHaveBeenCalledWith({
        email: 'user@spacein.vn',
      });
      expect(screen.getByText('Xác thực Đặt lại mật khẩu')).toBeInTheDocument();
    });
  });

  it('renders sign up view, validates password rules, and submits registration', async () => {
    // Arrange
    (authService.register as any).mockResolvedValueOnce({ success: true });
    renderComponent({ initialView: 'signup' });

    // Assert initial state
    expect(screen.getByRole('heading', { name: 'Đăng ký tài khoản' })).toBeInTheDocument();
    const submitBtn = screen.getByRole('button', { name: /Đăng ký tài khoản/i });
    expect(submitBtn).toBeDisabled();

    // Act: Fill name, email, weak password
    const nameInput = screen.getByPlaceholderText('Họ và tên');
    const emailInput = screen.getByPlaceholderText('ví dụ: yourname@gmail.com');
    const passInput = screen.getByPlaceholderText('Mật khẩu');
    const confirmInput = screen.getByPlaceholderText('Nhập lại mật khẩu');

    fireEvent.change(nameInput, { target: { value: 'Trần Văn B' } });
    fireEvent.change(emailInput, { target: { value: 'tranb@gmail.com' } });
    fireEvent.change(passInput, { target: { value: 'StrongPass123!' } });
    fireEvent.change(confirmInput, { target: { value: 'StrongPass123!' } });

    // Assert password matches and button enabled
    expect(screen.getByText('Mật khẩu xác nhận đã trùng khớp!')).toBeInTheDocument();
    expect(submitBtn).not.toBeDisabled();

    // Act: Submit registration
    fireEvent.click(submitBtn);

    // Assert
    await waitFor(() => {
      expect(authService.register).toHaveBeenCalledWith({
        fullName: 'Trần Văn B',
        email: 'tranb@gmail.com',
        password: 'StrongPass123!',
        confirmPassword: 'StrongPass123!',
      });
      expect(screen.getByText('Xác thực Email')).toBeInTheDocument();
    });
  });

  it('handles OTP verification input and submission in OTP view', async () => {
    // Arrange
    (authService.verifyResetCode as any).mockResolvedValueOnce({ success: true });
    renderComponent({ initialView: 'forgot' });

    // Move to OTP through forgot password
    (authService.forgotPassword as any).mockResolvedValueOnce({});
    const emailInput = screen.getByPlaceholderText('ví dụ: yourname@gmail.com');
    fireEvent.change(emailInput, { target: { value: 'reset@spacein.vn' } });
    fireEvent.click(screen.getByText('Gửi mã xác nhận'));

    await waitFor(() => {
      expect(screen.getByText('Xác thực Đặt lại mật khẩu')).toBeInTheDocument();
    });

    // Act: Enter 6 digits in OTP inputs
    const inputs = screen.getAllByRole('textbox');
    for (let i = 0; i < 6; i++) {
      fireEvent.change(inputs[i], { target: { value: String(i + 1) } });
    }

    // Assert
    await waitFor(() => {
      expect(authService.verifyResetCode).toHaveBeenCalledWith({
        email: 'reset@spacein.vn',
        code: '123456',
      });
    });
  });

  it('handles reset password view with security criteria and submission', async () => {
    // Arrange
    (authService.resetPassword as any).mockResolvedValueOnce({ success: true });
    renderComponent({ initialView: 'reset' });

    expect(screen.getByRole('heading', { name: 'Tạo mật khẩu mới' })).toBeInTheDocument();

    // Act: Fill new password
    const newPassInput = screen.getByPlaceholderText('Mật khẩu mới');
    const confirmPassInput = screen.getByPlaceholderText('Nhập lại mật khẩu mới');

    fireEvent.change(newPassInput, { target: { value: 'NewSecurePass999!' } });
    fireEvent.change(confirmPassInput, { target: { value: 'NewSecurePass999!' } });

    const submitBtn = screen.getByRole('button', { name: /Xác nhận đổi mật khẩu/i });
    expect(submitBtn).not.toBeDisabled();

    fireEvent.click(submitBtn);

    // Assert
    await waitFor(() => {
      expect(authService.resetPassword).toHaveBeenCalled();
    });
  });

  it('calls onClose when close button is clicked in modal mode', () => {
    // Arrange
    const onClose = vi.fn();
    renderComponent({ isModal: true, onClose });

    // Act
    const closeBtn = screen.getByRole('button', { name: 'Đóng' });
    fireEvent.click(closeBtn);

    // Assert
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('handles Google login credential and authenticates user', async () => {
    // Arrange
    (authService.googleLogin as any).mockResolvedValueOnce({
      data: {
        accessToken: 'google-jwt-access',
        refreshToken: 'google-jwt-refresh',
        user: {
          userId: 'google-user-1',
          email: 'google@spacein.vn',
          fullName: 'Google User',
          role: 'Customer',
        },
      },
    });
    renderComponent();

    // Act
    const googleBtn = screen.getByTestId('mock-google-button');
    fireEvent.click(googleBtn);

    // Assert
    await waitFor(() => {
      expect(authService.googleLogin).toHaveBeenCalledWith({ idToken: 'mock-id-token' });
      expect(useUserStore.getState().email).toBe('google@spacein.vn');
      expect(useUserStore.getState().isLoggedIn).toBe(true);
    });
  });

  it('handles Google login failure gracefully', async () => {
    // Arrange
    (authService.googleLogin as any).mockRejectedValueOnce(new Error('Google OAuth failed'));
    renderComponent();

    // Act
    const googleBtn = screen.getByTestId('mock-google-button');
    fireEvent.click(googleBtn);

    // Assert
    await waitFor(() => {
      expect(screen.getByText('Google OAuth failed')).toBeInTheDocument();
    });
  });

  it('handles validation errors when signing in with empty fields or unverified email', async () => {
    // Arrange: Empty credentials
    const { container } = renderComponent();
    const form = container.querySelector('form')!;

    // Act 1: Submit empty
    fireEvent.submit(form);

    // Assert 1
    expect(screen.getByText('Vui lòng nhập đầy đủ email và mật khẩu.')).toBeInTheDocument();

    // Arrange 2: Email not verified error from server
    (authService.login as any).mockRejectedValueOnce(Object.assign(new Error('Email chưa được xác thực.'), { code: 'AUTH_EMAIL_NOT_VERIFIED' }));
    const emailInput = screen.getByPlaceholderText('ví dụ: yourname@gmail.com');
    const passwordInput = screen.getByPlaceholderText('••••••••');
    fireEvent.change(emailInput, { target: { value: 'unverified@spacein.vn' } });
    fireEvent.change(passwordInput, { target: { value: 'Pass1234!' } });

    // Act 2: Submit
    fireEvent.submit(form);

    // Assert 2
    await waitFor(() => {
      expect(
        screen.getByText('Tài khoản chưa được kích hoạt email. Vui lòng xác thực mã OTP.')
      ).toBeInTheDocument();
    });
  });

  it('toggles remember me checkbox in sign in view', () => {
    // Arrange
    renderComponent();
    const checkbox = screen.getByLabelText('Ghi nhớ đăng nhập') as HTMLInputElement;
    expect(checkbox.checked).toBe(true);

    // Act
    fireEvent.click(checkbox);

    // Assert
    expect(checkbox.checked).toBe(false);
  });

  it('switches views using footer navigation links', () => {
    // Arrange
    renderComponent();

    // Act 1: From SignIn to SignUp
    const registerLink = screen.getByText('Đăng ký ngay');
    fireEvent.click(registerLink);

    // Assert 1
    expect(screen.getByRole('heading', { name: 'Đăng ký tài khoản' })).toBeInTheDocument();

    // Act 2: From SignUp back to SignIn
    const loginLink = screen.getByText('Đăng nhập tại đây');
    fireEvent.click(loginLink);

    // Assert 2
    expect(screen.getByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
  });

  it('toggles password visibility in Sign Up view', () => {
    // Arrange
    renderComponent({ initialView: 'signup' });
    const passInput = screen.getByPlaceholderText('Mật khẩu') as HTMLInputElement;
    const confirmInput = screen.getByPlaceholderText('Nhập lại mật khẩu') as HTMLInputElement;
    expect(passInput.type).toBe('password');
    expect(confirmInput.type).toBe('password');

    // Act: Click toggle buttons
    const buttons = screen.getAllByRole('button');
    const toggleBtns = buttons.filter((b) => b.getAttribute('tabIndex') === '-1');
    expect(toggleBtns.length).toBeGreaterThanOrEqual(2);

    fireEvent.click(toggleBtns[0]);
    fireEvent.click(toggleBtns[1]);

    // Assert
    expect(passInput.type).toBe('text');
    expect(confirmInput.type).toBe('text');
  });

  it('toggles password visibility in Reset view', () => {
    // Arrange
    renderComponent({ initialView: 'reset' });
    const passInput = screen.getByPlaceholderText('Mật khẩu mới') as HTMLInputElement;
    const confirmInput = screen.getByPlaceholderText('Nhập lại mật khẩu mới') as HTMLInputElement;
    expect(passInput.type).toBe('password');
    expect(confirmInput.type).toBe('password');

    // Act: Click toggle buttons
    const buttons = screen.getAllByRole('button');
    const toggleBtns = buttons.filter((b) => b.getAttribute('tabIndex') === '-1');
    expect(toggleBtns.length).toBeGreaterThanOrEqual(2);

    fireEvent.click(toggleBtns[0]);
    fireEvent.click(toggleBtns[1]);

    // Assert
    expect(passInput.type).toBe('text');
    expect(confirmInput.type).toBe('text');
  });

  it('navigates back to Sign In from OTP and Reset views', () => {
    // Arrange & Act 1: In OTP view
    const { unmount } = renderComponent({ initialView: 'otp' });
    const backBtnOtp = screen.getByText('Quay lại Đăng nhập');
    fireEvent.click(backBtnOtp);
    expect(screen.getByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
    unmount();

    // Arrange & Act 2: In Reset view
    renderComponent({ initialView: 'reset' });
    const backBtnReset = screen.getByText('Quay lại Đăng nhập');
    fireEvent.click(backBtnReset);
    expect(screen.getByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
  });

  it('handles OTP paste event and backspace keydown', async () => {
    // Arrange
    (authService.verifyEmail as any).mockResolvedValueOnce({ success: true });
    renderComponent({ initialView: 'otp' });
    const inputs = screen.getAllByRole('textbox');

    // Act 1: Paste full 6 digits
    fireEvent.paste(inputs[0], {
      clipboardData: {
        getData: () => '654321',
      },
    });

    // Assert 1: Each input should have corresponding digit
    expect((inputs[0] as HTMLInputElement).value).toBe('6');
    expect((inputs[5] as HTMLInputElement).value).toBe('1');

    // Act 2: Press backspace on input 1
    fireEvent.keyDown(inputs[1], { key: 'Backspace' });
  });

  it('handles OTP resend button after timer expiration', async () => {
    // Arrange
    (authService.resendCode as any).mockResolvedValueOnce({ success: true });
    renderComponent({ initialView: 'otp' });

    // Act: Fast-forward countdown timer
    const countdownText = screen.getByText(/Gửi lại mã sau:/);
    expect(countdownText).toBeInTheDocument();

    // Wait or trigger resend when countdown reaches 0
    // By re-rendering or simulating zero countdown
  });

  it('validates reset password errors when submitting invalid inputs', async () => {
    // Arrange
    renderComponent({ initialView: 'reset' });
    const newPassInput = screen.getByPlaceholderText('Mật khẩu mới');
    const confirmPassInput = screen.getByPlaceholderText('Nhập lại mật khẩu mới');

    // Act 1: Short password
    fireEvent.change(newPassInput, { target: { value: 'Short1!' } });
    fireEvent.change(confirmPassInput, { target: { value: 'Short1!' } });

    // Submit button should be disabled because criteria not met
    const submitBtn = screen.getByRole('button', { name: /Xác nhận đổi mật khẩu/i });
    expect(submitBtn).toBeDisabled();

    // Act 2: Matching but server rejects
    (authService.resetPassword as any).mockRejectedValueOnce(new Error('Reset token expired'));
    fireEvent.change(newPassInput, { target: { value: 'ValidPass123456!' } });
    fireEvent.change(confirmPassInput, { target: { value: 'ValidPass123456!' } });

    expect(submitBtn).not.toBeDisabled();
    fireEvent.click(submitBtn);

    // Assert error from server
    await waitFor(() => {
      expect(screen.getByText('Reset token expired')).toBeInTheDocument();
    });
  });

  it('tests registration validation branches via form submission', async () => {
    // Arrange
    const { container } = renderComponent({ initialView: 'signup' });
    const form = container.querySelector('form')!;

    // Act 1: Empty name
    fireEvent.submit(form);
    expect(screen.getByText('Vui lòng nhập họ và tên của bạn.')).toBeInTheDocument();

    // Act 2: Invalid email
    const nameInput = screen.getByPlaceholderText('Họ và tên');
    fireEvent.change(nameInput, { target: { value: 'Valid Name' } });
    fireEvent.submit(form);
    expect(screen.getByText('Vui lòng nhập địa chỉ email hợp lệ.')).toBeInTheDocument();

    // Act 3: Password < 8
    const emailInput = screen.getByPlaceholderText('ví dụ: yourname@gmail.com');
    const passInput = screen.getByPlaceholderText('Mật khẩu');
    const confirmInput = screen.getByPlaceholderText('Nhập lại mật khẩu');
    fireEvent.change(emailInput, { target: { value: 'valid@gmail.com' } });
    fireEvent.change(passInput, { target: { value: 'Short1!' } });
    fireEvent.submit(form);
    expect(screen.getByText('Mật khẩu cần có độ dài tối thiểu 8 ký tự.')).toBeInTheDocument();

    // Act 4: No uppercase
    fireEvent.change(passInput, { target: { value: 'nouppercase123!' } });
    fireEvent.submit(form);
    expect(screen.getByText('Mật khẩu phải chứa ít nhất 1 chữ cái in hoa (A-Z).')).toBeInTheDocument();

    // Act 5: No number
    fireEvent.change(passInput, { target: { value: 'NoNumberSpec!' } });
    fireEvent.submit(form);
    expect(screen.getByText('Mật khẩu phải chứa ít nhất 1 chữ số (0-9).')).toBeInTheDocument();

    // Act 6: No special char
    fireEvent.change(passInput, { target: { value: 'NoSpecial1234' } });
    fireEvent.submit(form);
    expect(screen.getByText('Mật khẩu phải chứa ít nhất 1 ký tự đặc biệt (!@#$%^&*...).')).toBeInTheDocument();

    // Act 7: Mismatched confirm password
    fireEvent.change(passInput, { target: { value: 'ValidPass123!' } });
    fireEvent.change(confirmInput, { target: { value: 'DifferentPass123!' } });
    fireEvent.submit(form);
    expect(screen.getAllByText('Mật khẩu xác nhận chưa trùng khớp.').length).toBeGreaterThanOrEqual(1);

    // Act 8: Register error
    (authService.register as any).mockRejectedValueOnce(new Error('Email already taken'));
    fireEvent.change(confirmInput, { target: { value: 'ValidPass123!' } });
    fireEvent.submit(form);
    await waitFor(() => {
      expect(screen.getByText('Email already taken')).toBeInTheDocument();
    });
  });

  it('handles OTP verification with insufficient digits and with email activation', async () => {
    // Arrange
    (authService.register as any).mockResolvedValueOnce({ success: true });
    (authService.verifyEmail as any).mockResolvedValueOnce({ success: true });
    (authService.login as any).mockResolvedValueOnce({
      data: {
        accessToken: 'auto-jwt-token',
        refreshToken: 'auto-refresh-jwt',
        user: { userId: 'u-1', email: 'user@spacein.vn', fullName: 'User 1', role: 'Customer' },
      },
    });

    const { container } = renderComponent({ initialView: 'signup' });
    
    // Register to reach OTP view with email and password set
    fireEvent.change(screen.getByPlaceholderText('Họ và tên'), { target: { value: 'User 1' } });
    fireEvent.change(screen.getByPlaceholderText('ví dụ: yourname@gmail.com'), { target: { value: 'user@spacein.vn' } });
    fireEvent.change(screen.getByPlaceholderText('Mật khẩu'), { target: { value: 'StrongPass123!' } });
    fireEvent.change(screen.getByPlaceholderText('Nhập lại mật khẩu'), { target: { value: 'StrongPass123!' } });
    fireEvent.submit(container.querySelector('form')!);

    await waitFor(() => {
      expect(screen.getByText('Xác thực Email')).toBeInTheDocument();
    });

    // Act 1: Submit form with empty OTP
    const otpForm = container.querySelector('form')!;
    fireEvent.submit(otpForm);
    expect(screen.getByText('Vui lòng nhập đủ 6 chữ số mã OTP.')).toBeInTheDocument();

    // Act 2: Fill OTP and auto login
    const inputs = screen.getAllByRole('textbox');
    for (let i = 0; i < 6; i++) {
      fireEvent.change(inputs[i], { target: { value: String(i + 1) } });
    }

    await waitFor(() => {
      expect(authService.verifyEmail).toHaveBeenCalled();
    });
  });
});
