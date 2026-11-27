import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useThemeStore } from '../useThemeStore';

describe('useThemeStore', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    useThemeStore.setState({ theme: 'dark' });
  });

  it('setTheme should update state, localStorage and documentElement attribute', () => {
    // Arrange
    const targetTheme = 'light';

    // Act
    useThemeStore.getState().setTheme(targetTheme);

    // Assert
    expect(useThemeStore.getState().theme).toBe('light');
    expect(localStorage.getItem('smart-parking-theme')).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('toggleTheme should alternate theme between light and dark', () => {
    // Arrange
    useThemeStore.setState({ theme: 'dark' });

    // Act: dark -> light
    useThemeStore.getState().toggleTheme();

    // Assert
    expect(useThemeStore.getState().theme).toBe('light');
    expect(localStorage.getItem('smart-parking-theme')).toBe('light');

    // Act: light -> dark
    useThemeStore.getState().toggleTheme();

    // Assert
    expect(useThemeStore.getState().theme).toBe('dark');
    expect(localStorage.getItem('smart-parking-theme')).toBe('dark');
  });

  it('setTheme and toggleTheme should safely handle localStorage exceptions', () => {
    // Arrange
    const originalSetItem = localStorage.setItem;
    localStorage.setItem = vi.fn().mockImplementation(() => {
      throw new Error('Quota exceeded');
    });

    // Act & Assert (Should not throw)
    expect(() => {
      useThemeStore.getState().setTheme('light');
      useThemeStore.getState().toggleTheme();
    }).not.toThrow();

    localStorage.setItem = originalSetItem;
  });

  it('initializes theme from localStorage, matchMedia, or SSR default', async () => {
    localStorage.setItem('smart-parking-theme', 'light');
    vi.resetModules();
    let mod = await import('../useThemeStore');
    expect(mod.useThemeStore.getState().theme).toBe('light');

    localStorage.setItem('smart-parking-theme', 'dark');
    vi.resetModules();
    mod = await import('../useThemeStore');
    expect(mod.useThemeStore.getState().theme).toBe('dark');

    localStorage.removeItem('smart-parking-theme');
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }));
    vi.resetModules();
    mod = await import('../useThemeStore');
    expect(mod.useThemeStore.getState().theme).toBe('light');

    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }));
    vi.resetModules();
    mod = await import('../useThemeStore');
    expect(mod.useThemeStore.getState().theme).toBe('dark');

    vi.stubGlobal('window', undefined);
    vi.resetModules();
    mod = await import('../useThemeStore');
    expect(mod.useThemeStore.getState().theme).toBe('dark');
    vi.unstubAllGlobals();
  });
});
