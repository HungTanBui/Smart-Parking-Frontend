import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarClock, CarFront, Clock3, LocateFixed, MapPin, Search, Ticket, X } from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import LandingFooter from '@/components/landing/LandingFooter';
import { HomeMonthlyPassBanner, HomeOffers } from '@/components/home/HomeOffers';
import { HomeParkingLots, type HomeSearch } from '@/components/home/HomeParkingLots';
import { HomeParkedVehicles } from '@/components/home/HomeParkedVehicles';
import { HomeReservations } from '@/components/home/HomeReservations';
import { durationLabel, initialWindow, ParkingTimePicker, rangeError, timeLabel, type ParkingWindow } from '@/components/home/ParkingTimePicker';
import { useUserStore } from '@/stores/useUserStore';
import { useWalletStore } from '@/stores/useWalletStore';
import {
  redeemedVoucherToParkingVoucher,
  type ParkingVoucher,
} from './wallet/mockParkingVouchers';
import './customer-home.css';

export default function CustomerHomePage() {
  const isLoggedIn = useUserStore(s => s.isLoggedIn);
  const name = useUserStore(s => s.fullName || s.userName);
  const vouchers = useWalletStore(s => s.vouchers);
  const fetchVouchers = useWalletStore(s => s.fetchVouchers);
  const location = useLocation();
  const navigate = useNavigate();
  const search = location.state?.homeSearch as HomeSearch | undefined;
  const [query, setQuery] = useState(search?.query ?? '');
  const [position, setPosition] = useState<HomeSearch['position']>(search?.position);
  const [range, setRange] = useState<ParkingWindow>(() => search?.range || initialWindow());
  const [picking, setPicking] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const geoRequest = useRef(0);
  const focusResults = useRef(false);

  useEffect(() => {
    if (isLoggedIn) {
      void fetchVouchers();
    }
  }, [isLoggedIn, fetchVouchers]);

  const accountVouchers = useMemo<ParkingVoucher[]>(() => {
    const now = Date.now();
    const redeemed =
      isLoggedIn && Array.isArray(vouchers)
        ? vouchers
            .filter((v) => v.status === 'available' && (!v.expiresAt || Date.parse(v.expiresAt) > now))
            .map(redeemedVoucherToParkingVoucher)
        : [];
    return redeemed;   // only the account's own vouchers, never sample codes (real data only, Khôi 28/11)
  }, [isLoggedIn, vouchers]);

  useEffect(() => () => { geoRequest.current++; }, []);
  useEffect(() => {
    if (search && focusResults.current) {
      document.getElementById('home-lots')?.scrollIntoView({ block: 'start' });
      document.getElementById('home-lots-heading')?.focus({ preventScroll: true });
      focusResults.current = false;
    }
  }, [search]);

  function nearMe() {
    if (!navigator.geolocation) { setError('Trình duyệt chưa hỗ trợ định vị. Bạn có thể nhập địa chỉ.'); return; }
    const request = ++geoRequest.current;
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (request !== geoRequest.current) return;
      setPosition({ latitude: coords.latitude, longitude: coords.longitude });
      setQuery('');
      setLocating(false);
    }, () => {
      if (request !== geoRequest.current) return;
      setLocating(false);
      setError('Chưa lấy được vị trí. Hãy cho phép định vị hoặc nhập tên bãi, địa chỉ.');
    }, { timeout: 10000, maximumAge: 60000 });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const message = rangeError(range);
    if (message) { setError(message); setPicking(true); return; }
    setError('');
    focusResults.current = true;
    navigate('/', { replace: true, state: { homeSearch: { query: query.trim(), position, range } } });
  }

  return <div className="customer-home">
    <LotDetailHeader activeTab="home" />
    <main className="home-wrap">
      <div className="home-hero">
        <picture><source media="(min-width: 900px)" srcSet="/landing/hero-bg-1920.webp" /><img src="/landing/hero-bg-960.webp" alt="" fetchPriority="high" /></picture>
        <div className="hero-copy"><p>{name ? 'Xin chào, ' + name : 'Xin chào bạn'}</p>
          <h1>Bạn muốn đỗ xe<br />ở đâu?</h1>
          <span>Tìm bãi gần điểm đến và chọn ô trống theo giờ của bạn.</span>
        </div>
      </div>
      <form className="home-search" onSubmit={submit}>
        <div className="search-top"><h2><CalendarClock size={20} /> Tìm chỗ đỗ</h2>
          <span><Clock3 size={15} /> {durationLabel(range)}</span></div>
        <div className="search-fields">
          <div className="home-destination"><label htmlFor="home-place">Điểm đến hoặc tên bãi</label>
            <div className="destination-control"><MapPin size={19} />
              <input id="home-place" type="search" maxLength={100} autoComplete="off" placeholder={position ? 'Vị trí hiện tại' : 'Tên bãi hoặc địa chỉ'} value={query}
                onChange={event => { geoRequest.current++; setLocating(false); setPosition(undefined); setQuery(event.target.value); setError(''); }} />
              <button type="button" className="near-me" onClick={nearMe} disabled={locating} aria-pressed={!!position}><LocateFixed size={15} />{locating ? 'Đang tìm…' : 'Gần tôi'}</button>
            </div>
          </div>
          <button type="button" className="home-time" aria-haspopup="dialog" onClick={() => setPicking(true)}>
            <span><small>Giờ vào</small><strong>{timeLabel(range.start)}</strong></span><ArrowRight size={17} />
            <span><small>Giờ ra</small><strong>{timeLabel(range.end)}</strong></span>
          </button>
          <button type="submit" className="home-primary" disabled={locating}><Search size={19} />Tìm bãi</button>
        </div>
        {error && <p role="alert" className="search-error">{error}</p>}
      </form>
      {picking && <ParkingTimePicker value={range} onClose={() => setPicking(false)} onApply={value => { setRange(value); setError(''); setPicking(false); }} />}
      <div className="home-content">
        <HomeParkedVehicles />
        <div className="home-shortcuts"><Link to="/bookings"><Ticket /> Đặt chỗ của tôi</Link><Link to="/vehicles"><CarFront /> Xe của tôi</Link></div>
        <HomeReservations />
        <HomeOffers vouchers={accountVouchers} />
        {search && <button className="home-link reset-search" onClick={() => {
          geoRequest.current++; setLocating(false);
          navigate('/', { replace: true, state: null }); setQuery(''); setPosition(undefined); setError('');
        }}><X size={15} />Xóa tìm kiếm</button>}
        <HomeParkingLots search={search} />
        <HomeMonthlyPassBanner />
      </div>
    </main>
    <LandingFooter customerHome />
  </div>;
}
