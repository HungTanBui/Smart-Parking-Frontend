import { useEffect, useState } from 'react';
import { CarFront, MapPin, Navigation } from 'lucide-react';
import { Link } from 'react-router-dom';
import { normalizePlate, type Vehicle } from '@/domain/entities/vehicle.entity';
import { useMyActiveParkingSessions } from '@/hooks/useMyActiveParkingSessions';
import type { MyActiveParkingSession } from '@/services/api/checkin.service';
import { vehicleService } from '@/services/api/vehicle.service';
import { useUserStore } from '@/stores/useUserStore';
import './home-parked-vehicles.css';

function ParkedVehicleCard({ session, vehicle }: { session: MyActiveParkingSession; vehicle?: Vehicle }) {
  const photoVehicleId = vehicle?.hasImage ? vehicle.id : undefined;
  const [photo, setPhoto] = useState<{ vehicleId: string; url: string } | null>(null);

  useEffect(() => {
    if (!photoVehicleId) return;
    let cancelled = false;

    void vehicleService.getVehicleImageBlobUrl(photoVehicleId).then(url => {
      if (url && !cancelled) setPhoto({ vehicleId: photoVehicleId, url });
    });

    return () => { cancelled = true; };
  }, [photoVehicleId]);

  const photoUrl = photo?.vehicleId === photoVehicleId ? photo?.url : undefined;
  const name = vehicle?.nickname || [vehicle?.brand, vehicle?.model].filter(Boolean).join(' ');
  const lotSearch = new URLSearchParams({ lotId: session.lotId });

  return (
    <article className="home-parked-card">
      <div className="home-parked-identity">
        <p className="home-parked-status">{session.slotCode ? 'Đang đỗ' : 'Đang đỗ · Bị phạt'}</p>
        <h2>{session.licensePlate}</h2>
        {name && <p className="home-parked-name">{name}</p>}
      </div>

      <div className="home-parked-photo">
        {photoUrl
          ? <img src={photoUrl} alt={`Ảnh xe ${session.licensePlate}`} onError={() => setPhoto(null)} />
          : <CarFront aria-hidden="true" />}
      </div>

      <div className="home-parked-location">
        <p><MapPin aria-hidden="true" /> {session.lotName || 'Bãi đỗ'}</p>
        <dl className="home-parked-facts">
          <div><dt>Ô đỗ</dt><dd>{session.slotCode || 'Chưa gán ô'}</dd></div>
          <div>
            <dt>Giờ vào</dt>
            <dd>{session.entryTime.slice(0, 5)} <span>{session.entryDate}</span></dd>
          </div>
          <div><dt>Thời lượng</dt><dd>{session.durationFormatted}</dd></div>
        </dl>
      </div>

      <Link className="home-parked-link" to={`/find?${lotSearch}`}>
        <Navigation aria-hidden="true" /> Tìm bãi đỗ
      </Link>
    </article>
  );
}

function ParkedVehicleList({ sessions }: { sessions: MyActiveParkingSession[] }) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);

  useEffect(() => {
    let cancelled = false;
    void vehicleService.getMyVehicles().then(result => {
      if (result.success && !cancelled) setVehicles(result.vehicles);
    });
    return () => { cancelled = true; };
  }, []);

  return (
    <section className="home-parked-vehicles" aria-label="Xe đang đỗ">
      {sessions.map(session => {
        const plate = normalizePlate(session.licensePlate);
        const vehicle = vehicles.find(candidate => !candidate.isShared
          && normalizePlate(candidate.licensePlate) === plate
          && (!session.vehicleCode || !candidate.vehicleCode || candidate.vehicleCode === session.vehicleCode));
        return <ParkedVehicleCard key={plate} session={session} vehicle={vehicle} />;
      })}
    </section>
  );
}

export function HomeParkedVehicles() {
  const isLoggedIn = useUserStore(state => state.isLoggedIn);
  const account = useUserStore(state => state.accessToken);
  const sessions = useMyActiveParkingSessions(isLoggedIn, account);

  return sessions?.length ? <ParkedVehicleList key={account ?? 'customer'} sessions={sessions} /> : null;
}
