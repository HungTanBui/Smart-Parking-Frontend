/**
 * Navigation & ETA Service (US-3.3)
 * Tích hợp Goong Maps API và Parking Service Navigation endpoint để tính toán
 * khoảng cách thực tế và thời gian di chuyển (ETA) giữa toạ độ người dùng và bãi đỗ xe.
 */

export interface TravelEstimate {
  distanceText: string;
  distanceMeters: number;
  durationText: string;
  durationSeconds: number;
  travelMode: string;
  status: string;
  isFallback: boolean;
}

export interface UserCoordinates {
  lat: number;
  lng: number;
  accuracy?: number;
  heading?: number | null;
  speed?: number | null;
}

export interface GeolocationOptions {
  enableHighAccuracy?: boolean;
  timeout?: number;
  maximumAge?: number;
}

const getGoongApiKey = () =>
  import.meta.env.VITE_GOONG_API_KEY ||
  (import.meta.env.MODE === 'test' ? 'test-goong-api-key' : '');
const getParkingApiUrl = () =>
  import.meta.env.VITE_PARKING_API_URL || 'http://localhost:5002/api/v1';

/**
 * Tính khoảng cách đại vòng tròn đường chim bay (Haversine Formula) giữa 2 toạ độ GPS
 * @param originLat Vĩ độ điểm xuất phát
 * @param originLng Kinh độ điểm xuất phát
 * @param destLat Vĩ độ điểm đích
 * @param destLng Kinh độ điểm đích
 * @returns Khoảng cách theo mét (làm tròn nguyên)
 */
export function calculateHaversineDistance(
  originLat: number,
  originLng: number,
  destLat: number,
  destLng: number
): number {
  const R = 6371000; // mét (bán kính Trái Đất)
  const dLat = ((destLat - originLat) * Math.PI) / 180;
  const dLng = ((destLng - originLng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((originLat * Math.PI) / 180) *
      Math.cos((destLat * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Định dạng khoảng cách mét sang chuỗi hiển thị thân thiện (m hoặc km)
 */
export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

/**
 * Kiểm tra xem toạ độ đích có nằm trong bán kính chỉ định (mét) so với toạ độ gốc không
 */
export function isWithinRadius(
  originLat: number,
  originLng: number,
  destLat: number,
  destLng: number,
  radiusMeters: number
): boolean {
  return calculateHaversineDistance(originLat, originLng, destLat, destLng) <= radiusMeters;
}

/**
 * Tìm và sắp xếp danh sách các bãi đỗ xe nằm trong bán kính Haversine chỉ định (ví dụ 5km, 10km)
 */
export function findNearbyLots<T extends { lat: number; lng: number }>(
  origin: { lat: number; lng: number },
  lots: T[],
  radiusMeters: number
): (T & { haversineDistanceMeters: number; haversineDistanceText: string; isWithinRadius: boolean })[] {
  return lots
    .map((lot) => {
      const distanceMeters = calculateHaversineDistance(origin.lat, origin.lng, lot.lat, lot.lng);
      return {
        ...lot,
        haversineDistanceMeters: distanceMeters,
        haversineDistanceText: formatDistance(distanceMeters),
        isWithinRadius: distanceMeters <= radiusMeters,
      };
    })
    .filter((lot) => lot.isWithinRadius)
    .sort((a, b) => a.haversineDistanceMeters - b.haversineDistanceMeters);
}

/**
 * Tính khoảng cách đại vòng tròn (Haversine Formula) làm cơ chế dự phòng cục bộ
 */
export function calculateHaversineFallback(
  originLat: number,
  originLng: number,
  destLat: number,
  destLng: number,
  speedKmh = 25
): TravelEstimate {
  const meters = calculateHaversineDistance(originLat, originLng, destLat, destLng);

  // Đường đô thị thường quanh co gấp ~1.3 lần đường chim bay
  const drivingMeters = Math.round(meters * 1.3);
  const seconds = Math.round((drivingMeters / 1000 / speedKmh) * 3600);
  const minutes = Math.max(1, Math.round(seconds / 60));

  const distanceText = formatDistance(drivingMeters);
  const durationText = `${minutes} phút`;

  return {
    distanceText,
    distanceMeters: drivingMeters,
    durationText,
    durationSeconds: seconds,
    travelMode: 'driving',
    status: 'OK',
    isFallback: true,
  };
}

const ETA_CACHE_TTL_MS = import.meta.env.MODE === 'test' ? 0 : 60_000;

export class NavigationService {
  private static inFlightEtaRequests = new Map<string, Promise<TravelEstimate>>();
  private static etaCache = new Map<string, { data: TravelEstimate; cachedAt: number }>();

  /**
   * Ước tính khoảng cách và thời gian di chuyển giữa 2 điểm
   */
  static async calculateEta(
    originLat: number,
    originLng: number,
    destLat: number,
    destLng: number,
    mode: 'car' | 'bike' | 'taxi' | 'truck' | 'driving' = 'car'
  ): Promise<TravelEstimate> {
    const vehicle = mode === 'driving' ? 'car' : mode;
    const key = `${originLat.toFixed(4)},${originLng.toFixed(4)}->${destLat.toFixed(4)},${destLng.toFixed(4)}:${vehicle}`;
    const cached = this.etaCache.get(key);
    if (cached && Date.now() - cached.cachedAt < ETA_CACHE_TTL_MS) {
      return cached.data;
    }
    const existing = this.inFlightEtaRequests.get(key);
    if (existing) {
      return existing;
    }

    const pending = (async () => {
      const goongApiKey = getGoongApiKey();

      // 1. Ưu tiên gọi trực tiếp Goong Distance Matrix nếu có API Key
      if (goongApiKey) {
        try {
          const url = `https://rsapi.goong.io/DistanceMatrix?origins=${originLat},${originLng}&destinations=${destLat},${destLng}&vehicle=${vehicle}&api_key=${encodeURIComponent(
            goongApiKey
          )}`;
          const res = await fetch(url);
          if (res.ok) {
            const data = await res.json();
            const element = data?.rows?.[0]?.elements?.[0];
            if (element && element.status === 'OK' && element.distance && element.duration) {
              const estimate: TravelEstimate = {
                distanceText: element.distance.text,
                distanceMeters: element.distance.value,
                durationText: element.duration.text,
                durationSeconds: element.duration.value,
                travelMode: vehicle,
                status: 'OK',
                isFallback: false,
              };
              if (ETA_CACHE_TTL_MS > 0) {
                this.etaCache.set(key, { data: estimate, cachedAt: Date.now() });
              }
              return estimate;
            }
          }
        } catch (err) {
          console.warn('[NavigationService] Goong direct call failed, trying backend API:', err);
        }
      }

      // 2. Gọi qua backend API Gateway / Parking service: POST /api/v1/navigation/eta
      try {
        const res = await fetch(`${getParkingApiUrl()}/navigation/eta`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            originLatitude: originLat,
            originLongitude: originLng,
            destinationLatitude: destLat,
            destinationLongitude: destLng,
            mode: vehicle,
          }),
        });

        if (res.ok) {
          const json = await res.json();
          const data = json?.data;
          if (data && data.distance && data.duration) {
            return {
              distanceText: data.distance.text,
              distanceMeters: data.distance.value,
              durationText: data.duration.text,
              durationSeconds: data.duration.value,
              travelMode: data.travelMode || vehicle,
              status: data.status || 'OK',
              isFallback: data.isFallback ?? false,
            };
          }
        }
      } catch (err) {
        console.warn('[NavigationService] Backend navigation API unavailable, using fallback:', err);
      }

      // 3. Fallback Haversine nếu không có kết nối
      return calculateHaversineFallback(originLat, originLng, destLat, destLng);
    })().finally(() => {
      this.inFlightEtaRequests.delete(key);
    });

    this.inFlightEtaRequests.set(key, pending);
    return pending;
  }

  /**
   * Ước tính khoảng cách và thời gian di chuyển từ 1 điểm xuất phát tới nhiều bãi đỗ xe trong 1 lần gọi Goong Distance Matrix.
   */
  static async calculateEtaBatch(
    originLat: number,
    originLng: number,
    destinations: ReadonlyArray<{ id: string; lat: number; lng: number }>,
    mode: 'car' | 'bike' | 'taxi' | 'truck' | 'driving' = 'car'
  ): Promise<Record<string, TravelEstimate>> {
    if (destinations.length === 0) return {};

    const vehicle = mode === 'driving' ? 'car' : mode;
    const result: Record<string, TravelEstimate> = {};
    const uncached: Array<{ id: string; lat: number; lng: number; key: string }> = [];
    const now = Date.now();

    for (const dest of destinations) {
      const key = `${originLat.toFixed(4)},${originLng.toFixed(4)}->${dest.lat.toFixed(4)},${dest.lng.toFixed(4)}:${vehicle}`;
      const cached = this.etaCache.get(key);
      if (cached && now - cached.cachedAt < ETA_CACHE_TTL_MS) {
        result[dest.id] = cached.data;
      } else {
        uncached.push({ ...dest, key });
      }
    }

    if (uncached.length === 0) return result;

    const goongApiKey = getGoongApiKey();
    if (goongApiKey && uncached.length > 1) {
      try {
        const destParam = uncached.map((d) => `${d.lat},${d.lng}`).join('|');
        const url = `https://rsapi.goong.io/DistanceMatrix?origins=${originLat},${originLng}&destinations=${destParam}&vehicle=${vehicle}&api_key=${encodeURIComponent(
          goongApiKey
        )}`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          const elements = data?.rows?.[0]?.elements;
          if (Array.isArray(elements)) {
            const remaining: typeof uncached = [];
            uncached.forEach((dest, idx) => {
              const el = elements[idx];
              if (el && el.status === 'OK' && el.distance && el.duration) {
                const estimate: TravelEstimate = {
                  distanceText: el.distance.text,
                  distanceMeters: el.distance.value,
                  durationText: el.duration.text,
                  durationSeconds: el.duration.value,
                  travelMode: vehicle,
                  status: 'OK',
                  isFallback: false,
                };
                if (ETA_CACHE_TTL_MS > 0) {
                  this.etaCache.set(dest.key, { data: estimate, cachedAt: Date.now() });
                }
                result[dest.id] = estimate;
              } else {
                remaining.push(dest);
              }
            });

            if (remaining.length > 0) {
              const fallbacks = await Promise.allSettled(
                remaining.map(async (d) => [d.id, await this.calculateEta(originLat, originLng, d.lat, d.lng, mode)] as const)
              );
              for (const fb of fallbacks) {
                if (fb.status === 'fulfilled') {
                  result[fb.value[0]] = fb.value[1];
                }
              }
            }
            return result;
          }
        }
      } catch (err) {
        console.warn('[NavigationService] Goong batch DistanceMatrix failed, falling back:', err);
      }
    }

    const individual = await Promise.allSettled(
      uncached.map(async (d) => [d.id, await this.calculateEta(originLat, originLng, d.lat, d.lng, mode)] as const)
    );
    for (const item of individual) {
      if (item.status === 'fulfilled') {
        result[item.value[0]] = item.value[1];
      }
    }
    return result;
  }

  /**
   * Lấy vị trí GPS hiện tại của người dùng / xe qua trình duyệt
   */
  static getUserLocation(
    options: GeolocationOptions = { timeout: 10000, enableHighAccuracy: true, maximumAge: 30000 }
  ): Promise<UserCoordinates | null> {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const result: UserCoordinates = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };
          if (pos.coords.accuracy !== undefined) result.accuracy = pos.coords.accuracy;
          if (pos.coords.heading !== undefined) result.heading = pos.coords.heading;
          if (pos.coords.speed !== undefined) result.speed = pos.coords.speed;
          resolve(result);
        },
        () => {
          resolve(null);
        },
        options
      );
    });
  }

  /**
   * Lắng nghe cập nhật vị trí GPS thời gian thực (cho chế độ dẫn đường)
   */
  static watchUserLocation(
    onLocation: (coords: UserCoordinates) => void,
    onError?: (err: GeolocationPositionError) => void,
    options: GeolocationOptions = { timeout: 15000, enableHighAccuracy: true, maximumAge: 5000 }
  ): () => void {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      return () => {};
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const result: UserCoordinates = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        if (pos.coords.accuracy !== undefined) result.accuracy = pos.coords.accuracy;
        if (pos.coords.heading !== undefined) result.heading = pos.coords.heading;
        if (pos.coords.speed !== undefined) result.speed = pos.coords.speed;
        onLocation(result);
      },
      onError,
      options
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }

  /**
   * Tạo đường link Google Maps chỉ đường (Directions)
   */
  static getDirectionsUrl(
    dest: { lat?: number; lng?: number; address?: string },
    origin?: { lat: number; lng: number } | null
  ): string {
    const destParam =
      dest.lat !== undefined && dest.lng !== undefined
        ? `${dest.lat},${dest.lng}`
        : encodeURIComponent(dest.address || '');
    if (origin) {
      return `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${destParam}&travelmode=driving`;
    }
    return `https://www.google.com/maps/dir/?api=1&destination=${destParam}&travelmode=driving`;
  }

  /**
   * Tính khoảng cách Haversine đường chim bay giữa 2 toạ độ GPS (mét)
   */
  static calculateHaversineDistance = calculateHaversineDistance;

  /**
   * Định dạng khoảng cách mét sang chuỗi hiển thị thân thiện (m hoặc km)
   */
  static formatDistance = formatDistance;

  /**
   * Kiểm tra xem toạ độ đích có nằm trong bán kính chỉ định (mét) hay không
   */
  static isWithinRadius = isWithinRadius;

  /**
   * Tìm và sắp xếp danh sách các bãi đỗ xe nằm trong bán kính Haversine chỉ định
   */
  static findNearbyLots = findNearbyLots;
}
