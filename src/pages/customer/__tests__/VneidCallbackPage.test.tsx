import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import React from 'react';

const mocks = vi.hoisted(() => ({
  readVneidCallback: vi.fn(),
  vneidLogin: vi.fn(),
  linkVneid: vi.fn(),
  login: vi.fn(),
}));

vi.mock('@/services/auth/vneid', () => ({ readVneidCallback: mocks.readVneidCallback }));
vi.mock('@/services/api/auth.service', () => ({ authService: { vneidLogin: mocks.vneidLogin } }));
vi.mock('@/services/api/user.service', () => ({ userService: { linkVneid: mocks.linkVneid } }));
vi.mock('@/stores/useUserStore', () => ({
  useUserStore: (selector: (s: any) => any) => selector({ login: mocks.login }),
  normalizeRole: (role: string) => role.toLowerCase(),
}));

import { VneidCallbackPage } from '../VneidCallbackPage';

const callback = { code: 'c', codeVerifier: 'v', nonce: 'n', redirectUri: 'http://localhost/auth/vneid/callback' };
const session = (role = 'User') => ({
  accessToken: 'acc',
  refreshToken: 'ref',
  tokenType: 'Bearer',
  expiresIn: 3600,
  user: { userId: 'u1', email: 'an@gmail.com', fullName: 'Nguyễn Văn An', role },
});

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

describe('VneidCallbackPage', () => {
  beforeEach(() => {
    Object.values(mocks).forEach((m) => m.mockReset());
  });

  it('exchanges the code, stores the session and goes to the customer home', async () => {
    // Arrange
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'login' });
    mocks.vneidLogin.mockResolvedValue({ success: true, data: { requiresEmail: false, ticket: null, login: session() } });

    // Act
    renderPage();

    // Assert
    expect(await screen.findByTestId('where')).toHaveTextContent('/lots/lot-central');
    expect(mocks.readVneidCallback).toHaveBeenCalledWith('?code=c&state=s');
    expect(mocks.vneidLogin).toHaveBeenCalledTimes(1);
    expect(mocks.vneidLogin).toHaveBeenCalledWith(callback);
    expect(mocks.login).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u1', name: 'Nguyễn Văn An', accessToken: 'acc' }));
  });

  it('sends admins to the admin home', async () => {
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'login' });
    mocks.vneidLogin.mockResolvedValue({ success: true, data: { requiresEmail: false, ticket: null, login: session('Admin') } });

    renderPage();

    expect(await screen.findByTestId('where')).toHaveTextContent('/admin');
  });

  it('asks for an email when VNeID has none, then finishes with the ticket', async () => {
    // Arrange
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'login' });
    mocks.vneidLogin
      .mockResolvedValueOnce({ success: true, data: { requiresEmail: true, ticket: 't-1', login: null } })
      .mockResolvedValueOnce({ success: true, data: { requiresEmail: false, ticket: null, login: session() } });
    renderPage();

    // Act
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: ' binh@gmail.com ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất' }));

    // Assert
    expect(await screen.findByTestId('where')).toHaveTextContent('/lots/lot-central');
    expect(mocks.vneidLogin).toHaveBeenLastCalledWith({ ticket: 't-1', email: 'binh@gmail.com' });
  });

  it('shows the backend error when the email cannot be used', async () => {
    // Arrange
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'login' });
    mocks.vneidLogin
      .mockResolvedValueOnce({ success: true, data: { requiresEmail: true, ticket: 't-1', login: null } })
      .mockRejectedValueOnce(new Error('Email này đã thuộc một tài khoản khác.'));
    renderPage();

    // Act
    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'taken@gmail.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất' }));

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent('đã thuộc một tài khoản khác');
    expect(mocks.login).not.toHaveBeenCalled();
  });

  it('shows a fallback message when the ticket call returns no session', async () => {
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'login' });
    mocks.vneidLogin
      .mockResolvedValueOnce({ success: true, data: { requiresEmail: true, ticket: 't-1', login: null } })
      .mockResolvedValueOnce({ success: false, message: '', data: null });
    renderPage();

    fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'b@gmail.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Không tạo được tài khoản');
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

  it('shows why the login failed, with a way back to the login page', async () => {
    mocks.readVneidCallback.mockImplementation(() => {
      throw new Error('Bạn đã huỷ đăng nhập VNeID.');
    });

    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Bạn đã huỷ đăng nhập VNeID.');
    expect(screen.getByRole('link', { name: 'Quay lại đăng nhập' })).toHaveAttribute('href', '/login');
  });

  it('falls back to generic messages when errors carry no text', async () => {
    // Arrange
    mocks.readVneidCallback.mockReturnValue({ ...callback, purpose: 'login' });
    mocks.vneidLogin
      .mockResolvedValueOnce({ success: true, data: { requiresEmail: true, ticket: 't-1', login: null } })
      .mockRejectedValueOnce({});
    renderPage();
    const input = await screen.findByLabelText('Email');

    // Act: a blank email is ignored, then a real one fails without a message
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.submit(input.closest('form')!);
    fireEvent.change(input, { target: { value: 'b@gmail.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Hoàn tất' }));

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tạo được tài khoản');
    expect(mocks.vneidLogin).toHaveBeenCalledTimes(2);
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
