import React, { useEffect, useState } from 'react';
import { BadgeCheck, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

import { isVneidEnabled } from '@/services/auth/vneid';
import { VneidSignInButton } from './VneidSignInButton';

interface VneidIdentityCardProps {
  verified: boolean;
  justLinked?: boolean;
}

/** Thẻ "Định danh VNeID" trong Hồ sơ: huy hiệu đã định danh, hoặc nút liên kết VNeID. */
export const VneidIdentityCard: React.FC<VneidIdentityCardProps> = ({ verified, justLinked = false }) => {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Fixed id so StrictMode's double effect run shows one toast, not two.
    if (justLinked && verified) toast.success('Đã liên kết VNeID với tài khoản.', { id: 'vneid-linked' });
  }, [justLinked, verified]);

  if (!verified && !isVneidEnabled) return null;

  return (
    <div className="bg-[var(--bg-surface)] p-6 rounded-2xl border border-[var(--border-main)] shadow-xs flex flex-col gap-3" id="section-security-vneid">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d71920]/10 border border-[#d71920]/30 flex items-center justify-center text-[#d71920]">
            <ShieldCheck className="size-[22px]" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[var(--text-main)]">Định danh điện tử VNeID</h3>
            <p className="text-xs text-[var(--text-muted)]">
              {verified
                ? 'Tài khoản đã được xác thực danh tính qua VNeID.'
                : 'Liên kết VNeID để xác thực danh tính và đăng nhập nhanh bằng VNeID.'}
            </p>
          </div>
        </div>
        {verified ? (
          <span className="self-start sm:self-auto inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#d71920]/10 border border-[#d71920]/30 text-[#d71920] text-xs font-bold">
            <BadgeCheck className="size-4" aria-hidden="true" />
            Đã định danh VNeID
          </span>
        ) : (
          <div className="sm:w-56">
            <VneidSignInButton purpose="link" label="Liên kết VNeID" onError={setError} />
          </div>
        )}
      </div>
      {error && <p className="text-xs text-red-500" role="alert">{error}</p>}
    </div>
  );
};

export default VneidIdentityCard;
