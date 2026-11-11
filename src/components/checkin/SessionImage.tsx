import React, { useEffect, useState } from 'react';

const SESSION_IMAGE_RE = /\/api\/v1\/sessions\/[^/]+\/images\//;

/**
 * Session images now need the access token, which a plain <img src> cannot send:
 * fetch them with Authorization and show a blob URL (revoked on unmount). Other sources pass through.
 */
export const SessionImage: React.FC<React.ImgHTMLAttributes<HTMLImageElement>> = ({ src, alt, ...rest }) => {
  const needsAuth = Boolean(src && SESSION_IMAGE_RE.test(src) && !src.startsWith('blob:') && !src.startsWith('data:'));
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!needsAuth || !src) return;
    let cancelled = false;
    let created: string | null = null;
    const token = localStorage.getItem('spacein_access_token');
    fetch(src, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(String(res.status)))))
      .then((blob) => {
        if (cancelled) return;
        created = URL.createObjectURL(blob);
        setBlobUrl(created);
      })
      .catch(() => {
        if (!cancelled) setBlobUrl(null);
      });
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
      setBlobUrl(null);
    };
  }, [src, needsAuth]);

  return <img {...rest} alt={alt} src={needsAuth ? (blobUrl ?? undefined) : src} />;
};

export default SessionImage;
