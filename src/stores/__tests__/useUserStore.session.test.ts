import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useUserStore, sessionHandlers } from '../useUserStore';

describe('useUserStore session handlers (used by apiClient)', () => {
  const originalLocation = window.location;
  const assign = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    assign.mockReset();
    Object.defineProperty(window, 'location', { configurable: true, value: { ...originalLocation, assign } });
    useUserStore.getState().login({ userId: 'u1', email: 'khoi@gmail.com', name: 'Khôi', role: 'User', accessToken: 'a1', refreshToken: 'r1' });
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  });

  it('reads the refresh token saved at login', () => {
    expect(sessionHandlers.getRefreshToken()).toBe('r1');
  });

  it('keeps the refreshed pair in the store and in localStorage', () => {
    // Act
    sessionHandlers.onRefreshed({ accessToken: 'a2', refreshToken: 'r2' });

    // Assert
    expect(localStorage.getItem('spacein_access_token')).toBe('a2');
    expect(localStorage.getItem('spacein_refresh_token')).toBe('r2');
    expect(useUserStore.getState().accessToken).toBe('a2');
    expect(useUserStore.getState().refreshToken).toBe('r2');
    expect(useUserStore.getState().isLoggedIn).toBe(true);
  });

  it('logs out and opens the login page with the reason', () => {
    // Act
    sessionHandlers.onSessionEnded('elsewhere');

    // Assert
    expect(useUserStore.getState().isLoggedIn).toBe(false);
    expect(localStorage.getItem('spacein_access_token')).toBeNull();
    expect(assign).toHaveBeenCalledWith('/login?reason=elsewhere');
  });

  it('redirects only once when several requests end the session together', () => {
    // Act
    sessionHandlers.onSessionEnded('expired');
    sessionHandlers.onSessionEnded('expired');

    // Assert
    expect(assign).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith('/login?reason=expired');
  });
});
