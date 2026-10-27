/**
 * Đăng nhập VNeID theo chuẩn OpenID Connect (authorization code + PKCE).
 * Nút VNeID bị ẩn nếu chưa cấu hình VITE_VNEID_AUTHORIZE_URL / VITE_VNEID_CLIENT_ID.
 */
export const VNEID_AUTHORIZE_URL: string = import.meta.env.VITE_VNEID_AUTHORIZE_URL?.trim() ?? '';
export const VNEID_CLIENT_ID: string = import.meta.env.VITE_VNEID_CLIENT_ID?.trim() ?? '';
export const isVneidEnabled = VNEID_AUTHORIZE_URL.length > 0 && VNEID_CLIENT_ID.length > 0;

export type VneidPurpose = 'login' | 'link';

export interface VneidCallback {
  code: string;
  codeVerifier: string;
  nonce: string;
  redirectUri: string;
  purpose: VneidPurpose;
}

interface PendingVneid {
  state: string;
  nonce: string;
  codeVerifier: string;
  purpose: VneidPurpose;
  createdAt: number;
}

const STORAGE_KEY = 'spacein.vneid.pending';
// Same as the provider's login session; an older callback is stale
const MAX_AGE_MS = 10 * 60 * 1000;

export const VNEID_CANCELLED = 'Bạn đã huỷ đăng nhập VNeID.';
export const VNEID_SESSION_INVALID = 'Phiên đăng nhập VNeID không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.';

const base64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const randomToken = (): string => base64Url(crypto.getRandomValues(new Uint8Array(32)));

export class VneidCallbackError extends Error {
  readonly purpose: VneidPurpose;

  constructor(message: string, purpose: VneidPurpose) {
    super(message);
    this.purpose = purpose;
  }
}

export const vneidRedirectUri = (): string => `${window.location.origin}/auth/vneid/callback`;

export async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

/** Dựng URL tới trang VNeID và lưu state / nonce / code_verifier cho trang callback. */
export async function buildVneidAuthorizeUrl(purpose: VneidPurpose): Promise<string> {
  const pending: PendingVneid = {
    state: randomToken(),
    nonce: randomToken(),
    codeVerifier: randomToken(),
    purpose,
    createdAt: Date.now(),
  };
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pending));

  const url = new URL(VNEID_AUTHORIZE_URL);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: VNEID_CLIENT_ID,
    redirect_uri: vneidRedirectUri(),
    scope: 'openid profile phone email',
    state: pending.state,
    nonce: pending.nonce,
    code_challenge: await pkceChallenge(pending.codeVerifier),
    code_challenge_method: 'S256',
  }).toString();
  return url.toString();
}

export async function startVneid(purpose: VneidPurpose): Promise<void> {
  window.location.assign(await buildVneidAuthorizeUrl(purpose));
}

/**
 * Đọc kết quả VNeID trả về (?code&state hoặc ?error). Phiên đã lưu bị xoá ngay để code không dùng lại được.
 * Ném Error với thông báo tiếng Việt khi người dùng huỷ, sai state hoặc hết hạn.
 */
export function readVneidCallback(search: string): VneidCallback {
  const params = new URLSearchParams(search);
  const raw = sessionStorage.getItem(STORAGE_KEY);
  sessionStorage.removeItem(STORAGE_KEY);

  let pending: PendingVneid | null = null;
  try {
    pending = raw ? (JSON.parse(raw) as PendingVneid) : null;
  } catch {
    pending = null;
  }
  // Errors carry the purpose so a cancelled link sends the user back to the profile, not the login page
  const purpose: VneidPurpose = pending?.purpose === 'link' ? 'link' : 'login';

  if (params.get('error')) throw new VneidCallbackError(VNEID_CANCELLED, purpose);

  const code = params.get('code');
  if (
    !code ||
    !pending ||
    params.get('state') !== pending.state ||
    Date.now() - pending.createdAt > MAX_AGE_MS
  ) {
    throw new VneidCallbackError(VNEID_SESSION_INVALID, purpose);
  }

  return {
    code,
    codeVerifier: pending.codeVerifier,
    nonce: pending.nonce,
    redirectUri: vneidRedirectUri(),
    purpose: pending.purpose,
  };
}
