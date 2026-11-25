/** Vị trí lấy được khi chấm công (null = không lấy được, chấm công vẫn tiếp tục). */
export interface LocationResult {
  latitude?: number;
  longitude?: number;
  /** Lý do không lấy được vị trí (hiển thị cho người dùng). */
  notice?: string;
}

const GEOLOCATION_TIMEOUT_MS = 10_000;

/**
 * Có xét vị trí khi chấm công không (VITE_ATTENDANCE_GEOFENCE_ENABLED=true, phải khớp ATTENDANCE_GEOFENCE_ENABLED
 * của backend). Mặc định tắt: chưa có bãi thật và PC chỉ định vị theo IP → không hỏi quyền vị trí.
 */
export const isGeofenceEnabled = (): boolean => import.meta.env.VITE_ATTENDANCE_GEOFENCE_ENABLED === 'true';

/**
 * Hỏi vị trí hiện tại tối đa 10 giây. Người dùng từ chối / hết giờ / thiết bị không hỗ trợ →
 * trả về object rỗng kèm `notice`; chấm công vẫn tiếp tục (server sẽ đánh dấu ngoài phạm vi và chờ duyệt).
 */
export const requestLocation = (): Promise<LocationResult> =>
  new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ notice: 'Thiết bị không hỗ trợ định vị – tiếp tục chấm công không kèm vị trí.' });
      return;
    }

    let settled = false;
    const finish = (result: LocationResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    const timer = setTimeout(
      () => finish({ notice: 'Hết thời gian lấy vị trí – tiếp tục chấm công không kèm vị trí.' }),
      GEOLOCATION_TIMEOUT_MS
    );

    navigator.geolocation.getCurrentPosition(
      (position) =>
        finish({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }),
      () =>
        finish({
          notice:
            'Không lấy được vị trí (bạn đã từ chối hoặc thiết bị không định vị được) – tiếp tục chấm công không kèm vị trí.',
        }),
      { enableHighAccuracy: true, timeout: GEOLOCATION_TIMEOUT_MS, maximumAge: 0 }
    );
  });
