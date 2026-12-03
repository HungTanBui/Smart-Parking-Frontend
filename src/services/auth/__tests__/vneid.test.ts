import { createHash } from 'node:crypto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const AUTHORIZE = 'http://localhost:8080/api/auth/vneid/mock/authorize';

async function loadModule(authorizeUrl = AUTHORIZE, clientId = 'spacein-web') {
  vi.resetModules();
  vi.stubEnv('VITE_VNEID_AUTHORIZE_URL', authorizeUrl);
  vi.stubEnv('VITE_VNEID_CLIENT_ID', clientId);
  return import('../vneid');
}

describe('vneid service', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('is disabled when the authorize URL or client id is missing', async () => {
    expect((await loadModule('', 'spacein-web')).isVneidEnabled).toBe(false);
    expect((await loadModule(AUTHORIZE, '')).isVneidEnabled).toBe(false);
    expect((await loadModule()).isVneidEnabled).toBe(true);
  });

  it('is disabled when the variables are not defined at all', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_VNEID_AUTHORIZE_URL', undefined);
    vi.stubEnv('VITE_VNEID_CLIENT_ID', undefined);
    const mod = await import('../vneid');
    expect(mod.isVneidEnabled).toBe(false);
    expect(mod.VNEID_AUTHORIZE_URL).toBe('');
  });

  it('pkceChallenge is BASE64URL(SHA-256(verifier)) without padding', async () => {
    // Arrange
    const { pkceChallenge } = await loadModule();
    const verifier = 'dBjftJeZ4CVP-mJ92K1QQZAp1lZBmkxj5DYxxEtx8gG3h1zmRzNXdSeh';

    // Act
    const challenge = await pkceChallenge(verifier);

    // Assert: compare with Node's independent hash implementation
    expect(challenge).toBe(createHash('sha256').update(verifier).digest('base64url'));
    expect(challenge).not.toMatch(/[+/=]/);
  });

  it('buildVneidAuthorizeUrl adds OIDC + PKCE parameters and stores the pending login', async () => {
    // Arrange
    const { buildVneidAuthorizeUrl, pkceChallenge } = await loadModule();

    // Act
    const url = new URL(await buildVneidAuthorizeUrl('link'));
    const pending = JSON.parse(sessionStorage.getItem('spacein.vneid.pending')!);

    // Assert
    expect(url.origin + url.pathname).toBe(AUTHORIZE);
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe('spacein-web');
    expect(url.searchParams.get('redirect_uri')).toBe(`${window.location.origin}/auth/vneid/callback`);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('state')).toBe(pending.state);
    expect(url.searchParams.get('nonce')).toBe(pending.nonce);
    expect(url.searchParams.get('code_challenge')).toBe(await pkceChallenge(pending.codeVerifier));
    expect(pending.purpose).toBe('link');
    expect(pending.codeVerifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('startVneid navigates the browser to the authorize URL', async () => {
    // Arrange
    const { startVneid } = await loadModule();
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, origin: 'http://localhost:3000', assign } as any);

    // Act
    await startVneid('login');

    // Assert
    expect(assign).toHaveBeenCalledWith(expect.stringContaining(`${AUTHORIZE}?response_type=code`));
  });

  it('readVneidCallback returns the code with the stored verifier and clears storage', async () => {
    // Arrange
    const { buildVneidAuthorizeUrl, readVneidCallback } = await loadModule();
    const state = new URL(await buildVneidAuthorizeUrl('login')).searchParams.get('state');
    const pending = JSON.parse(sessionStorage.getItem('spacein.vneid.pending')!);

    // Act
    const result = readVneidCallback(`?code=abc&state=${state}`);

    // Assert
    expect(result).toEqual({
      code: 'abc',
      codeVerifier: pending.codeVerifier,
      nonce: pending.nonce,
      redirectUri: `${window.location.origin}/auth/vneid/callback`,
      purpose: 'login',
    });
    expect(sessionStorage.getItem('spacein.vneid.pending')).toBeNull();
  });

  it('readVneidCallback rejects a cancelled login', async () => {
    const { buildVneidAuthorizeUrl, readVneidCallback, VNEID_CANCELLED } = await loadModule();
    await buildVneidAuthorizeUrl('login');

    expect(() => readVneidCallback('?error=access_denied&state=x')).toThrow(VNEID_CANCELLED);
    expect(sessionStorage.getItem('spacein.vneid.pending')).toBeNull();
  });

  it('readVneidCallback errors keep the purpose of the pending login', async () => {
    const { buildVneidAuthorizeUrl, readVneidCallback, VneidCallbackError } = await loadModule();
    await buildVneidAuthorizeUrl('link');

    let caught: unknown;
    try {
      readVneidCallback('?error=access_denied&state=x');
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(VneidCallbackError);
    expect((caught as InstanceType<typeof VneidCallbackError>).purpose).toBe('link');
  });

  it.each([
    ['a wrong state', '?code=abc&state=forged', true, 0],
    ['no code', '?state=__STATE__', true, 0],
    ['no pending login', '?code=abc&state=x', false, 0],
    ['an expired login', '?code=abc&state=__STATE__', true, 11 * 60 * 1000],
  ])('readVneidCallback rejects %s', async (_name, search, start, elapsed) => {
    // Arrange
    const { buildVneidAuthorizeUrl, readVneidCallback, VNEID_SESSION_INVALID } = await loadModule();
    let state = '';
    if (start) state = new URL(await buildVneidAuthorizeUrl('login')).searchParams.get('state')!;
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + elapsed);

    // Act / Assert
    expect(() => readVneidCallback(search.replace('__STATE__', state))).toThrow(VNEID_SESSION_INVALID);
  });

  it('readVneidCallback treats corrupt storage as an invalid session', async () => {
    const { readVneidCallback, VNEID_SESSION_INVALID } = await loadModule();
    sessionStorage.setItem('spacein.vneid.pending', '{not json');

    expect(() => readVneidCallback('?code=abc&state=x')).toThrow(VNEID_SESSION_INVALID);
  });
});
