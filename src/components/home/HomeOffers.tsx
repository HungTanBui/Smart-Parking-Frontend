import { ArrowRight, CalendarCheck, Check, Copy, TicketPercent } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { monthlySubscriptionRoute } from '@/utils/monthlySubscriptionRoute';
import type { mockParkingVouchers } from '@/pages/customer/wallet/mockParkingVouchers';

export function HomeOffers({ vouchers }: { vouchers: typeof mockParkingVouchers }) {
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
    <article className="home-pass">
      <div className="home-pass-copy">
        <span><CalendarCheck size={17} /> Vé tháng SPACEIN</span>
        <h3>Bạn gửi xe thường xuyên?</h3>
        <p>Chọn bãi bạn hay đến và đăng ký vé tháng với chỗ cố định hoặc linh hoạt.</p>
        <Link to={monthlySubscriptionRoute()} className="btn-landing-green-sweep-white group">
          Chọn bãi mua vé tháng <ArrowRight size={16} className="shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
        </Link>
      </div>
      <img src="/mascot/pbot_booking.png" alt="" loading="lazy" width={414} height={308} />
    </article>
    {vouchers.length > 0 && <div className="home-vouchers">
      <div className="voucher-heading"><h3>Voucher của bạn</h3><span>Dữ liệu mẫu</span></div>
      <ul className="voucher-list">
        {vouchers.map(voucher => <li key={voucher.code} className="home-voucher">
          <div className="voucher-value"><TicketPercent size={19} /><strong>{voucher.discount}</strong></div>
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
    </div>}
  </section>;
}
