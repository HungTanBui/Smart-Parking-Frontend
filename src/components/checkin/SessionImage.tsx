import React, { useEffect, useState } from 'react';
import { sessionApiClient } from '@/services/api/apiClient';

const SESSION_IMAGE_RE = /\/api\/v1\/sessions\/[^/]+\/images\//;

type LoadState = { src: string; url: string | null };

/**
 * Session images need the access token, which a plain <img src> cannot send: load them through the
 * session API client (so an expired token is refreshed) and show a blob URL, revoked on change/unmount.
 * On failure the caller's onError runs so its own fallback shows. Other sources pass through.
 */
export const SessionImage: React.FC<React.ImgHTMLAttributes<HTMLImageElement>> = ({ src, alt, onError, ...rest }) => {
  const needsAuth = Boolean(src && SESSION_IMAGE_RE.test(src) && !src.startsWith('blob:') && !src.startsWith('data:'));
  const [loaded, setLoaded] = useState<LoadState | null>(null);

  useEffect(() => {
    if (!needsAuth || !src) return;
    let cancelled = false;
    let created: string | null = null;
    sessionApiClient
      .get<Blob>(src, { responseType: 'blob' })
      .then((res) => {
        if (!(res.data instanceof Blob)) throw new Error('empty image');
        if (cancelled) return;
        created = URL.createObjectURL(res.data);
        setLoaded({ src, url: created });
      })
      .catch(() => {
        if (cancelled) return;
        setLoaded({ src, url: null });
        onError?.(new Event('error') as unknown as React.SyntheticEvent<HTMLImageElement, Event>);
      });
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- callers pass a new onError every render; that must not refetch
  }, [src, needsAuth]);

  if (!needsAuth) return <img {...rest} alt={alt} src={src} onError={onError} />;

  // A result left from a previous src must not show for the new one.
  const current = loaded?.src === src ? loaded : null;

  if (!current) {
    return <span role="status" aria-label="Đang tải ảnh" className={`${rest.className ?? ''} animate-pulse bg-[var(--bg-surface-2)]`} />;
  }

  if (!current.url) {
    return (
      <span role="img" aria-label={alt} className={`${rest.className ?? ''} flex items-center justify-center text-[11px] text-[var(--text-muted)]`}>
        Không tải được ảnh
      </span>
    );
  }

  return <img {...rest} alt={alt} src={current.url} onError={onError} />;
};

export default SessionImage;
