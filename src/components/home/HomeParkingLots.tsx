import { useEffect, useState } from 'react';
import { ArrowRight, Clock3, LocateFixed, Map, MapPin, SquareParking, Warehouse, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ParkingLot } from '@/domain/entities/parking-lot.entity';
import type { LotPricingPolicy } from '@/domain/entities/pricing-policy.entity';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { bookingService } from '@/services/api/booking.service';
import { resolveLotLayoutInfo } from '@/utils/lotLayoutKind';
import { lotTimeQuery, timeLabel, type ParkingWindow } from './ParkingTimePicker';

export interface HomeSearch {
  query: string;
  range: ParkingWindow;
  position?: { latitude: number; longitude: number };
}
interface LotResult {
  lot: ParkingLot;
  count?: number;
  pricing?: LotPricingPolicy | null;
}

const lotPhotos = {
  building: { name: 'parking_cctv', width: 1376 },
  diagonal: { name: 'lot-outdoor-d', width: 1024 },
  outdoor: { name: 'lot-outdoor-b', width: 1024 },
  underground: { name: 'lot-underground', width: 1024 },
};

function LotCard({ lot, count, pricing, search }: LotResult & { search?: HomeSearch }) {
  const { kind } = resolveLotLayoutInfo({ lotId: lot.id, lotCode: lot.code, lotName: lot.name });
  const route = lot.code === 'bai-xe-nguyen-hue' ? 'lot-central' : (lot.code || lot.id);
  const path = '/lots/' + encodeURIComponent(route) + (search ? '?' + lotTimeQuery(search.range) : '');
  const photo = lotPhotos[kind];
  const thumbnail = '/parking-thumbnails/' + photo.name + '.webp';
  const isOpen = lot.status === 'Open';
  const badge = isOpen ? (count == null ? '' : count + ' ô trống') : lot.status === 'Maintenance' ? 'Bảo trì' : 'Đang đóng cửa';
  const hourlyPrice = pricing?.hourlyPrice ?? lot.hourlyPrice;
  return <Link to={path} className="home-lot">
    <div className="lot-photo">
      <img src={thumbnail} srcSet={thumbnail + ' 192w, /' + photo.name + '.jpg ' + photo.width + 'w'}
        sizes="(max-width: 680px) 96px, (max-width: 1344px) 30vw, 390px" alt="" loading="lazy" />
      {badge && <span className="lot-count" data-closed={!isOpen}>{badge}</span>}
    </div>
    <div className="lot-copy">
      <h3>{lot.name}</h3>
      <p className="lot-address" title={lot.address}><MapPin size={15} /><span>{lot.address}</span></p>
      <div className="lot-facts">
        {lot.distanceText && <span><LocateFixed />{lot.distanceText}</span>}
        {lot.is24Hours && <span><Clock3 />24/7</span>}
        {lot.isCovered && <span><Warehouse />Có mái che</span>}
        {lot.hasEvCharging && <span><Zap />Sạc EV</span>}
      </div>
      <div className="lot-bottom">
        <div className="lot-price">
          {pricing && <div><strong>{pricing.firstBlockPrice.toLocaleString('vi-VN')} đ</strong> / {pricing.firstBlockMinutes} phút đầu</div>}
          {hourlyPrice != null && <small>{hourlyPrice.toLocaleString('vi-VN')} đ / giờ tiếp theo</small>}
          {!pricing && hourlyPrice == null && <span>Xem bảng giá</span>}
        </div>
        <span className="lot-open">{isOpen ? 'Chọn ô' : 'Xem bãi'} <ArrowRight size={16} /></span>
      </div>
    </div>
  </Link>;
}

export function HomeParkingLots({ search }: { search?: HomeSearch }) {
  const [results, setResults] = useState<LotResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setResults([]);
      setError('');
      const matches: LotResult[] = [];
      let failed = false;
      let page = 1;
      try {
        const timeRange = search && {
          start: new Date(search.range.start).toISOString(),
          end: new Date(search.range.end).toISOString(),
        };
        do {
          const list = await ParkingLotService.getParkingLots({
            status: search ? 'Open' : undefined, search: search?.query, page, pageSize: search ? 6 : 12,
            userLat: search?.position?.latitude, userLng: search?.position?.longitude,
            sortBy: search?.position ? 'distance' : 'name',
          }, { throwOnError: true });
          if (!active) return;
          let pageMatches: LotResult[];
          if (!timeRange) {
            pageMatches = list.items.map(lot => ({ lot, count: lot.slots?.available }));
          } else {
            pageMatches = [];
            const counts = await Promise.allSettled(list.items.map(lot =>
              bookingService.getAvailability(lot.id, timeRange.start, timeRange.end)
            ));
            if (!active) return;
            counts.forEach((result, index) => {
              if (result.status === 'rejected') failed = true;
              else if (result.value.length) pageMatches.push({ lot: list.items[index], count: result.value.length });
            });
          }
          // Render lot cards immediately; hydrate current pricing progressively in background
          matches.push(...pageMatches);
          setResults([...matches]);
          setLoading(false);

          if (pageMatches.length > 0) {
            void Promise.allSettled(pageMatches.map(async match => {
              const pricing = await ParkingLotService.getCurrentPricing(match.lot.id);
              return [match.lot.id, pricing] as const;
            })).then(pricingResults => {
              if (!active) return;
              const pricingById: Record<string, LotPricingPolicy | null> = Object.create(null);
              let hasUpdates = false;
              for (const pr of pricingResults) {
                if (pr.status === 'fulfilled') {
                  pricingById[pr.value[0]] = pr.value[1];
                  hasUpdates = true;
                }
              }
              if (!hasUpdates) return;
              setResults(prev => prev.map(item => (
                Object.prototype.hasOwnProperty.call(pricingById, item.lot.id)
                  ? { ...item, pricing: pricingById[item.lot.id] }
                  : item
              )));
            });
          }

          if (page >= list.totalPages || !list.items.length) break;
          page++;
        } while (active);
      } catch {
        failed = true;
      }
      if (active) {
        if (failed) setError(matches.length ? 'Một số bãi chưa trả về kết quả.' : 'Chưa tải được dữ liệu bãi đỗ.');
        setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [search, retry]);

  return <section id="home-lots" className="home-section">
    <div className="home-section-head"><div><h2 id="home-lots-heading" tabIndex={-1}>{search ? 'Bãi còn ô trống' : 'Khám phá bãi đỗ'}</h2>
      <p>{search ? [search.query || (search.position ? 'Gần vị trí của bạn' : 'Tất cả bãi'), timeLabel(search.range.start) + ' – ' + timeLabel(search.range.end)].join(' · ') : 'Xem tình trạng hoạt động và số ô trống của các bãi.'}</p>
    </div><Link className="home-link" to="/find"><Map size={16} /> Bản đồ bãi</Link></div>
    <div aria-live="polite" aria-busy={loading}>
      {loading && <p className="home-notice"><SquareParking />{search ? 'Đang kiểm tra ô trống theo giờ…' : 'Đang tải bãi đỗ…'}</p>}
      {error && <p className="home-notice">{error} <button onClick={() => setRetry(n => n + 1)}>Thử lại</button></p>}
      {!loading && !error && !results.length && <p className="home-notice"><SquareParking />{search ? 'Chưa tìm thấy bãi còn chỗ. Bạn có thể đổi địa điểm hoặc khung giờ.' : 'Chưa có bãi đỗ để khám phá.'}</p>}
      {results.length > 0 && <div className="home-lots">{results.map(result => <LotCard key={result.lot.id} {...result} search={search} />)}</div>}
    </div>
  </section>;
}
