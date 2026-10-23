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

const GOONG_API_KEY = import.meta.env.VITE_GOONG_API_KEY || (import.meta.env.MODE === 'test' ? 'test-goong-api-key' : '');
const PARKING_API_URL = import.meta.env.VITE_PARKING_API_URL || 'http://localhost:5002/api/v1';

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
  const R = 6371000; // mét
  const dLat = ((destLat - originLat) * Math.PI) / 180;
  const dLng = ((destLng - originLng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((originLat * Math.PI) / 180) *
      Math.cos((destLat * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const meters = Math.round(R * c);

  // Đường đô thị thường quanh co gấp ~1.3 lần đường chim bay
  const drivingMeters = Math.round(meters * 1.3);
  const seconds = Math.round((drivingMeters / 1000 / speedKmh) * 3600);
  const minutes = Math.max(1, Math.round(seconds / 60));

  const distanceText = drivingMeters < 1000 ? `${drivingMeters} m` : `${(drivingMeters / 1000).toFixed(1)} km`;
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

export class NavigationService {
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

    // 1. Ưu tiên gọi trực tiếp Goong Distance Matrix nếu có API Key
    if (GOONG_API_KEY) {
      try {
        const url = `https://rsapi.goong.io/DistanceMatrix?origins=${originLat},${originLng}&destinations=${destLat},${destLng}&vehicle=${vehicle}&api_key=${encodeURIComponent(
          GOONG_API_KEY
        )}`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          const element = data?.rows?.[0]?.elements?.[0];
          if (element && element.status === 'OK' && element.distance && element.duration) {
            return {
              distanceText: element.distance.text,
              distanceMeters: element.distance.value,
              durationText: element.duration.text,
              durationSeconds: element.duration.value,
              travelMode: vehicle,
              status: 'OK',
              isFallback: false,
            };
          }
        }
      } catch (err) {
        console.warn('[NavigationService] Goong direct call failed, trying backend API:', err);
      }
    }

    // 2. Gọi qua backend API Gateway / Parking service: POST /api/v1/navigation/eta
    try {
      const res = await fetch(`${PARKING_API_URL}/navigation/eta`, {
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
  }

  /**
   * Lấy vị trí GPS hiện tại của người dùng qua trình duyệt
   */
  static getUserLocation(): Promise<{ lat: number; lng: number } | null> {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      return Promise.resolve(null);
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
        },
        () => {
          resolve(null);
        },
        { timeout: 5000, enableHighAccuracy: true }
      );
    });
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
}
