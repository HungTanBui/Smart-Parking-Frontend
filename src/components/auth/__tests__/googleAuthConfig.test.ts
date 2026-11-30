import { describe, it, expect, vi, afterEach } from 'vitest';
import { GOOGLE_CLIENT_ID, isGoogleAuthEnabled } from '../googleAuthConfig';

describe('googleAuthConfig', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('should export GOOGLE_CLIENT_ID string and isGoogleAuthEnabled boolean', () => {
    expect(typeof GOOGLE_CLIENT_ID).toBe('string');
    expect(typeof isGoogleAuthEnabled).toBe('boolean');
    expect(isGoogleAuthEnabled).toBe(GOOGLE_CLIENT_ID.length > 0);
  });

  it('should trim VITE_GOOGLE_CLIENT_ID and enable Google Auth when non-empty', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '  client-123.apps.googleusercontent.com  ');
    vi.resetModules();
    const cfg = await import('../googleAuthConfig');
    expect(cfg.GOOGLE_CLIENT_ID).toBe('client-123.apps.googleusercontent.com');
    expect(cfg.isGoogleAuthEnabled).toBe(true);
  });

  it('should disable Google Auth when VITE_GOOGLE_CLIENT_ID is undefined or blank', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', undefined as unknown as string);
    vi.resetModules();
    const cfgUndef = await import('../googleAuthConfig');
    expect(cfgUndef.GOOGLE_CLIENT_ID).toBe('');
    expect(cfgUndef.isGoogleAuthEnabled).toBe(false);

    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '   ');
    vi.resetModules();
    const cfgBlank = await import('../googleAuthConfig');
    expect(cfgBlank.GOOGLE_CLIENT_ID).toBe('');
    expect(cfgBlank.isGoogleAuthEnabled).toBe(false);
  });
});
