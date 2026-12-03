import React, { useEffect, useRef, useState } from 'react';
import { GoogleLogin } from '@react-oauth/google';

import { isGoogleAuthEnabled } from './googleAuthConfig';

interface GoogleSignInButtonProps {
  text: 'signin_with' | 'signup_with';
  disabled?: boolean;
  onCredential: (idToken: string) => void;
  onError: () => void;
}

// Google's button only accepts a pixel width between 200 and 400
const MIN_WIDTH = 200;
const MAX_WIDTH = 400;

/**
 * Nút "Đăng nhập với Google" chính thức (Google Identity Services).
 * Trả về ID token (credential) để gửi lên backend /auth/google.
 * Không render gì nếu chưa cấu hình VITE_GOOGLE_CLIENT_ID.
 */
export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  text,
  disabled = false,
  onCredential,
  onError,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(MAX_WIDTH);

  // Keep the Google button as wide as the form, like the other buttons
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, entry.contentRect.width)));
      setWidth((prev) => (prev === next ? prev : next));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (!isGoogleAuthEnabled) return null;

  return (
    <div
      ref={containerRef}
      className={`w-full flex justify-center min-h-10 ${disabled ? 'pointer-events-none opacity-60' : ''}`}
      aria-disabled={disabled}
    >
      <GoogleLogin
        onSuccess={(res) => {
          if (res.credential) {
            onCredential(res.credential);
          } else {
            onError();
          }
        }}
        onError={onError}
        text={text}
        // locale="vi" is set on GoogleOAuthProvider (main.tsx); this library version reads it from there
        theme="outline"
        size="large"
        shape="rectangular"
        logo_alignment="center"
        width={width}
      />
    </div>
  );
};

export default GoogleSignInButton;
