import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';

import { isVneidEnabled, startVneid, type VneidPurpose } from '@/services/auth/vneid';

interface VneidSignInButtonProps {
  purpose?: VneidPurpose;
  label?: string;
  disabled?: boolean;
  onError?: (message: string) => void;
}

/**
 * Nút "Đăng nhập bằng VNeID": chuyển sang trang VNeID (OpenID Connect + PKCE).
 * Không render gì nếu chưa cấu hình VNeID.
 */
export const VneidSignInButton: React.FC<VneidSignInButtonProps> = ({
  purpose = 'login',
  label = 'Đăng nhập bằng VNeID',
  disabled = false,
  onError,
}) => {
  const [isRedirecting, setIsRedirecting] = useState(false);

  if (!isVneidEnabled) return null;

  const handleClick = async () => {
    setIsRedirecting(true);
    try {
      await startVneid(purpose);
    } catch {
      setIsRedirecting(false);
      onError?.('Không thể mở trang VNeID. Vui lòng thử lại.');
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || isRedirecting}
      className="w-full min-h-10 flex items-center justify-center gap-2 rounded-md border border-[#d71920] bg-[#d71920] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#b5141a] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {isRedirecting ? (
        <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" aria-hidden />
      ) : (
        <ShieldCheck size={18} aria-hidden />
      )}
      <span>{label}</span>
    </button>
  );
};

export default VneidSignInButton;
