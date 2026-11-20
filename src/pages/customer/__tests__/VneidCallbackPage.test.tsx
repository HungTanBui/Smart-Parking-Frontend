import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import React from 'react';

const mocks = vi.hoisted(() => ({
  readVneidCallback: vi.fn(),
  vneidLogin: vi.fn(),
  linkVneid: vi.fn(),
  login: vi.fn(),
}));

vi.mock('@/services/auth/vneid', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/auth/vneid')>()),
  readVneidCallback: mocks.readVneidCallback,
}));
vi.mock('@/services/api/auth.service', () => ({ authService: { vneidLogin: mocks.vneidLogin } }));
vi.mock('@/services/api/user.service', () => ({ userService: { linkVneid: mocks.linkVneid } }));
vi.mock('@/stores/useUserStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/stores/useUserStore')>()),
  useUserStore: (selector: (s: any) => any) => selector({ login: mocks.login }),
}));

import { VneidCallbackPage } from '../VneidCallbackPage';
import { VneidCallbackError } from '@/services/auth/vneid';

const callback = { code: 'c', codeVerifier: 'v', nonce: 'n', redirectUri: 'http://localhost/auth/vneid/callback' };
const session = (role = 'User') => ({
  accessToken: 'acc',
  refreshToken: 'ref',
  tokenType: 'Bearer',
  expiresIn: 3600,
  user: { userId: 'u1', email: 'binh@gmail.com', fullName: 'Trần Thị Bình', role },
});
const needsEmail = { success: true, data: { requiresEmail: true, ticket: 't-1', login: null } };
const codeSent = { success: true, message: 'sent', data: { requiresEmail: true, ticket: 't-1', login: null, emailCodeSent: true } };
const loggedIn = (role?: string) => ({ success: true, data: { requiresEmail: false, ticket: null, login: session(role) } });

const Where: React.FC = () => {
  const location = useLocation();
  return <div data-testid="where">{location.pathname + JSON.stringify(location.state ?? null)}</div>;
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/auth/vneid/callback?code=c&state=s']}>
      <Routes>
        <Route path="/auth/vneid/callback" element={<VneidCallbackPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function reachCodeStep(email = 'binh@gmail.com') {
  mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'login' });
  mocks.vneidLogin.mockResolvedValueOnce(needsEmail).mockResolvedValueOnce(codeSent);
  renderPage();
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: ` ${email} ` } });
  fireEvent.click(screen.getByRole('button', { name: 'Gửi mã xác minh' }));
  await screen.findByRole('heading', { name: 'Xác minh email' });
}

function typeCode(code: string) {
  code.split('').forEach((d, i) => fireEvent.change(screen.getByLabelText(`Số thứ ${i + 1}`), { target: { value: d } }));
}

describe('VneidCallbackPage', () => {
  beforeEach(() => {
    Object.values(mocks).forEach((m) => m.mockReset());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('exchanges the code, stores the session and goes to the customer home', async () => {
    // Arrange
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'login' });
    mocks.vneidLogin.mockResolvedValue(loggedIn());

    // Act
    renderPage();

    // Assert
    expect(await screen.findByTestId('where')).toHaveTextContent(/^\/null$/);
    expect(mocks.readVneidCallback).toHaveBeenCalledWith('?code=c&state=s');
    expect(mocks.vneidLogin).toHaveBeenCalledTimes(1);
    expect(mocks.vneidLogin).toHaveBeenCalledWith(callback);
    expect(mocks.login).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u1', name: 'Trần Thị Bình', accessToken: 'acc' }));
  });

  it('sends admins to the admin home', async () => {
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'login' });
    mocks.vneidLogin.mockResolvedValue(loggedIn('Admin'));

    renderPage();

    expect(await screen.findByTestId('where')).toHaveTextContent('/admin');
  });

  it('sets up an email, verifies the mailed code and signs in', async () => {
    // Arrange
    await reachCodeStep();
    mocks.vneidLogin.mockResolvedValueOnce(loggedIn());

    // Act
    typeCode('123456');
    fireEvent.click(screen.getByRole('button', { name: 'Xác minh và đăng nhập' }));

    // Assert
    expect(await screen.findByTestId('where')).toHaveTextContent(/^\/null$/);
    expect(mocks.vneidLogin).toHaveBeenNthCalledWith(2, { ticket: 't-1', email: 'binh@gmail.com' });
    expect(mocks.vneidLogin).toHaveBeenLastCalledWith({ ticket: 't-1', email: 'binh@gmail.com', emailCode: '123456' });
  });

  it('shows where the code went and accepts a pasted code', async () => {
    // Arrange
    await reachCodeStep();
    mocks.vneidLogin.mockResolvedValueOnce(loggedIn());

    // Act
    fireEvent.change(screen.getByLabelText('Số thứ 1'), { target: { value: '654321' } });

    // Assert
    expect(screen.getByRole('status')).toHaveTextContent('Đã gửi mã xác minh tới binh@gmail.com.');
    expect(screen.getByLabelText('Số thứ 6')).toHaveValue('1');
    fireEvent.submit(screen.getByRole('button', { name: 'Xác minh và đăng nhập' }).closest('form')!);
    await waitFor(() => expect(mocks.vneidLogin).toHaveBeenLastCalledWith(expect.objectContaining({ emailCode: '654321' })));
  });

  it('keeps the code step and clears the boxes when the code is wrong', async () => {
    // Arrange
    await reachCodeStep();
    mocks.vneidLogin.mockRejectedValueOnce(new Error('Mã xác minh không đúng hoặc đã hết hạn.'));

    // Act
    typeCode('000000');
    fireEvent.keyDown(screen.getByLabelText('Số thứ 6'), { key: 'Backspace' });
    fireEvent.click(screen.getByRole('button', { name: 'Xác minh và đăng nhập' }));

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent('Mã xác minh không đúng');
    expect(screen.getByLabelText('Số thứ 1')).toHaveValue('');
    expect(screen.getByRole('heading', { name: 'Xác minh email' })).toBeInTheDocument();
    expect(mocks.login).not.toHaveBeenCalled();
  });

  it('restarts the VNeID login when the backend dropped the pending login', async () => {
    // Arrange
    await reachCodeStep();
    mocks.vneidLogin.mockRejectedValueOnce(new Error('Nhập sai mã quá 5 lần. Vui lòng đăng nhập VNeID lại.'));

    // Act
    typeCode('000000');
    fireEvent.click(screen.getByRole('button', { name: 'Xác minh và đăng nhập' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Không thể đăng nhập bằng VNeID' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Quay lại đăng nhập' })).toHaveAttribute('href', '/login');
  });

  it('allows a resend after 60 seconds and changing the email', async () => {
    // Arrange
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await reachCodeStep();
    const resend = screen.getByRole('button', { name: /Gửi lại mã sau 60s/ });
    expect(resend).toBeDisabled();

    // Act: wait out the cooldown, resend, then go back to change the email
    // One act per second: each tick schedules the next timer from an effect
    for (let i = 0; i < 61; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
    }
    mocks.vneidLogin.mockResolvedValueOnce(codeSent);
    fireEvent.click(await screen.findByRole('button', { name: /^Gửi lại mã$/ }));
    await waitFor(() => expect(mocks.vneidLogin).toHaveBeenCalledTimes(3));
    fireEvent.click(screen.getByRole('button', { name: 'Đổi email' }));

    // Assert
    expect(await screen.findByRole('heading', { name: 'Thiết lập email' })).toBeInTheDocument();
    // type=email inputs drop surrounding spaces
    expect(screen.getByLabelText('Email')).toHaveValue('binh@gmail.com');
  });

  it('shows the backend message when the code cannot be sent yet', async () => {
    // Arrange
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'login' });
    mocks.vneidLogin.mockResolvedValueOnce(needsEmail).mockRejectedValueOnce(new Error('Vui lòng chờ 40 giây rồi gửi lại mã.'));
    renderPage();

    // Act
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'b@gmail.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã xác minh' }));

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent('chờ 40 giây');
    expect(screen.getByRole('heading', { name: 'Thiết lập email' })).toBeInTheDocument();
  });

  it('uses generic messages when the backend answers without data or text', async () => {
    // Arrange
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'login' });
    mocks.vneidLogin.mockResolvedValueOnce(needsEmail).mockResolvedValueOnce({ success: false, message: '', data: null });
    renderPage();
    const input = await screen.findByLabelText('Email');

    // Act: a blank email is ignored, then the send gives nothing back
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.submit(input.closest('form')!);
    fireEvent.change(input, { target: { value: 'b@gmail.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã xác minh' }));

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent('Không gửi được mã xác minh');
    expect(mocks.vneidLogin).toHaveBeenCalledTimes(2);
  });

  it('ignores an incomplete code and falls back when verify returns no session', async () => {
    // Arrange
    await reachCodeStep();
    mocks.vneidLogin.mockResolvedValueOnce({ success: false, message: '', data: null });
    const form = screen.getByRole('button', { name: 'Xác minh và đăng nhập' }).closest('form')!;

    // Act
    fireEvent.submit(form);
    typeCode('123456');
    fireEvent.submit(form);

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent('Mã xác minh không đúng hoặc đã hết hạn.');
    expect(mocks.vneidLogin).toHaveBeenCalledTimes(3);
  });

  it('links VNeID to the signed-in account and returns to the profile', async () => {
    // Arrange
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'link' });
    mocks.linkVneid.mockResolvedValue({ success: true });

    // Act
    renderPage();

    // Assert
    expect(await screen.findByTestId('where')).toHaveTextContent('/profile{"vneidLinked":true}');
    expect(mocks.linkVneid).toHaveBeenCalledWith(callback);
    expect(mocks.vneidLogin).not.toHaveBeenCalled();
  });

  it('shows a link failure with a way back to the profile', async () => {
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'link' });
    mocks.linkVneid.mockRejectedValue(new Error('Tài khoản VNeID này đã liên kết với một tài khoản khác.'));

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Không thể liên kết VNeID' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Quay lại Hồ sơ' })).toHaveAttribute('href', '/profile');
  });

  it('sends a cancelled link back to the profile, not the login page', async () => {
    mocks.readVneidCallback.mockImplementation(() => {
      throw new VneidCallbackError('Bạn đã huỷ đăng nhập VNeID.', 'link');
    });

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Không thể liên kết VNeID' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Quay lại Hồ sơ' })).toHaveAttribute('href', '/profile');
  });

  it('points existing users to linking from the profile', async () => {
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'login' });
    mocks.vneidLogin.mockResolvedValueOnce(needsEmail);

    renderPage();

    await screen.findByRole('heading', { name: 'Thiết lập email' });
    expect(screen.getByText(/liên kết VNeID ở trang Hồ sơ/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute('href', '/login');
  });

  it('warns two minutes before the sign-up expires and lets the user extend it', async () => {
    // Arrange
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const now = Date.now();
    const expiresIn = (ms: number) => new Date(now + ms).toISOString();
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'login' });
    mocks.vneidLogin
      .mockResolvedValueOnce(needsEmail)
      .mockResolvedValueOnce({ ...codeSent, data: { ...codeSent.data, ticketExpiresAt: expiresIn(200_000) } })
      .mockResolvedValueOnce({ ...codeSent, data: { ...codeSent.data, ticketExpiresAt: expiresIn(30 * 60_000) } });
    renderPage();
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'binh@gmail.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã xác minh' }));
    await screen.findByRole('heading', { name: 'Xác minh email' });
    expect(screen.queryByText(/sắp hết hạn/)).not.toBeInTheDocument();

    // Act (one second at a time so the 60 s resend countdown also runs out)
    for (let i = 0; i < 100; i++) {
      await act(async () => {
        vi.advanceTimersByTime(1_000);
      });
    }

    // Assert
    expect(screen.getByRole('alert')).toHaveTextContent('Phiên thiết lập sắp hết hạn.');
    fireEvent.click(screen.getByRole('button', { name: 'Gửi mã mới và gia hạn 15 phút' }));
    await waitFor(() => expect(screen.queryByText(/sắp hết hạn/)).not.toBeInTheDocument());
    expect(mocks.vneidLogin).toHaveBeenLastCalledWith({ ticket: 't-1', email: 'binh@gmail.com' });
  });

  it('ends the sign-up when the ticket expires', async () => {
    // Arrange
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'login' });
    mocks.vneidLogin.mockResolvedValueOnce({
      ...needsEmail,
      data: { ...needsEmail.data, ticketExpiresAt: new Date(Date.now() + 60_000).toISOString() },
    });
    renderPage();
    await screen.findByRole('heading', { name: 'Thiết lập email' });

    // Act
    await act(async () => {
      vi.advanceTimersByTime(61_000);
    });

    // Assert
    expect(screen.getByRole('heading', { name: 'Không thể đăng nhập bằng VNeID' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('đã hết hạn');
  });

  it('shows why the login failed, with a way back to the login page', async () => {
    mocks.readVneidCallback.mockImplementation(() => {
      throw new Error('Bạn đã huỷ đăng nhập VNeID.');
    });

    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Bạn đã huỷ đăng nhập VNeID.');
    expect(screen.getByRole('link', { name: 'Quay lại đăng nhập' })).toHaveAttribute('href', '/login');
  });

  it('uses a generic message when the exchange fails without text', async () => {
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'login' });
    mocks.vneidLogin.mockRejectedValue({});

    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Đăng nhập VNeID không thành công');
  });

  it('shows a generic error when the backend gives neither a session nor a ticket', async () => {
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'login' });
    mocks.vneidLogin.mockResolvedValue({ success: false, message: '', data: null });

    renderPage();

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Đăng nhập VNeID không thành công'));
  });
});
