import { ArrowRight, CalendarCheck, Check, Copy, TicketPercent } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { monthlySubscriptionRoute } from '@/utils/monthlySubscriptionRoute';
import type { ParkingVoucher } from '@/pages/customer/wallet/mockParkingVouchers';

export function HomeOffers({ vouchers }: { vouchers: ParkingVoucher[] }) {
  const [copiedCode, setCopiedCode] = useState('');

  async function copyVoucher(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      toast.success('Đã sao chép mã ' + code);
    } catch {
      toast.error('Chưa sao chép được. Bạn có thể chọn và chép mã trên thẻ.');
    }
  }

  return <section className="home-section" aria-labelledby="home-offers-title">
    <div className="home-section-head"><h2 id="home-offers-title">Ưu đãi gửi xe</h2></div>
    <div>
      <div className="voucher-heading">
        <h3>Voucher của bạn</h3>
        <Link
          to="/wallet"
          className="text-xs font-semibold text-[var(--primary)] hover:underline"
        >
          {vouchers.length > 0 ? `${vouchers.length} mã khả dụng · Đổi thêm` : 'Đổi điểm lấy voucher'}
        </Link>
      </div>
      {vouchers.length > 0 ? (
        <ul className="voucher-list">
          {vouchers.map(voucher => <li key={voucher.code} className="home-voucher">
            <div className="flex items-center justify-between gap-2">
              <div className="voucher-value"><TicketPercent size={19} /><strong>{voucher.discount}</strong></div>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${
                  voucher.source === 'redeemed'
                    ? 'bg-[var(--primary)]/10 text-[var(--primary)] border-[var(--primary)]/25'
                    : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]'
                }`}
              >
                {voucher.source === 'redeemed' ? 'Từ điểm thưởng' : 'Ưu đãi hệ thống'}
              </span>
            </div>
            <p>{voucher.desc}</p>
            <small>{voucher.minOrder} · {voucher.expiry}</small>
            <div className="voucher-code">
              <span>{voucher.code}</span>
              <button type="button" onClick={() => void copyVoucher(voucher.code)} aria-label={'Sao chép mã ' + voucher.code}>
                {copiedCode === voucher.code ? <Check size={15} /> : <Copy size={15} />}
                {copiedCode === voucher.code ? 'Đã chép' : 'Sao chép'}
              </button>
            </div>
          </li>)}
        </ul>
      ) : (
        <div className="rounded-2xl bg-[var(--bg-surface)] border border-dashed border-[var(--border-main)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
              <TicketPercent size={18} />
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-muted)]">
              Tài khoản của bạn hiện chưa có voucher khả dụng. Dùng điểm thưởng SPACEIN Points tại Ví để đổi voucher giảm giá.
            </p>
          </div>
          <Link
            to="/wallet"
            className="px-3.5 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-semibold shrink-0 transition-colors"
          >
            Đổi voucher ngay
          </Link>
        </div>
      )}
    </div>
  </section>;
}

export function HomeMonthlyPassBanner() {
  return (
    <article className="home-section home-pass" aria-labelledby="home-monthly-pass-title">
      <div className="home-pass-copy">
        <span><CalendarCheck size={17} /> Vé tháng SPACEIN</span>
        <h2 id="home-monthly-pass-title">Bạn gửi xe thường xuyên?</h2>
        <p>Chọn bãi bạn hay đến và đăng ký vé tháng với chỗ cố định hoặc linh hoạt.</p>
        <Link to={monthlySubscriptionRoute()} className="btn-landing-green-sweep-white group">
          Chọn bãi mua vé tháng <ArrowRight size={16} className="shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
        </Link>
      </div>
      <img src="/mascot/pbot_booking.png" alt="" loading="lazy" width={414} height={308} />
    </article>
  );
}
