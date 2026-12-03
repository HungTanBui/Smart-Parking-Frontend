import { useState, useEffect, useCallback, useRef } from 'react';
import {
  NavigationService,
  type UserCoordinates,
  type GeolocationOptions,
} from '@/services/api/navigation.service';

export const VEHICLE_LOCATION_STORAGE_KEY = 'spacein_vehicle_location';

export type LocationPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported';

export interface VehicleLocationState {
  /** Toạ độ vị trí hiện tại của xe/người dùng */
  location: UserCoordinates | null;
  /** Độ chính xác định vị tính theo mét */
  accuracy: number | null;
  /** Đang trong quá trình quét GPS */
  isLocating: boolean;
  /** Thông báo lỗi nếu có */
  error: string | null;
  /** Trạng thái cấp quyền của trình duyệt */
  permissionStatus: LocationPermissionState;
  /** Đang bật chế độ theo dõi thời gian thực */
  isWatching: boolean;
}

export interface UseVehicleLocationReturn extends VehicleLocationState {
  /** Yêu cầu lấy vị trí hiện tại của xe */
  requestLocation: (options?: GeolocationOptions) => Promise<UserCoordinates | null>;
  /** Bật theo dõi toạ độ thời gian thực */
  startWatching: (options?: GeolocationOptions) => void;
  /** Tắt theo dõi toạ độ thời gian thực */
  stopWatching: () => void;
  /** Xoá vị trí đã lưu */
  clearLocation: () => void;
}

/**
 * Hook quản lý định vị và lấy toạ độ GPS của xe/người dùng
 * Hỗ trợ cache ngắn hạn trong sessionStorage, kiểm tra quyền trình duyệt và chế độ watchPosition.
 */
export function useVehicleLocation(autoFetch = false): UseVehicleLocationReturn {
  const [state, setState] = useState<VehicleLocationState>(() => {
    let initialLocation: UserCoordinates | null = null;
    if (typeof window !== 'undefined') {
      try {
        const cached = sessionStorage.getItem(VEHICLE_LOCATION_STORAGE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached);
          // Chấp nhận cache vị trí trong vòng 2 phút
          if (Date.now() - parsed.timestamp < 120000 && parsed.coords?.lat && parsed.coords?.lng) {
            initialLocation = parsed.coords;
          }
        }
      } catch {}
    }

    const hasGeo = typeof window !== 'undefined' && 'geolocation' in navigator;

    return {
      location: initialLocation,
      accuracy: initialLocation?.accuracy ?? null,
      isLocating: false,
      error: null,
      permissionStatus: hasGeo ? 'prompt' : 'unsupported',
      isWatching: false,
    };
  });

  const stopWatchRef = useRef<(() => void) | null>(null);

  // Lắng nghe trạng thái quyền truy cập vị trí của trình duyệt
  useEffect(() => {
    if (typeof window === 'undefined' || !('permissions' in navigator)) return;

    let permissionObj: PermissionStatus | null = null;

    navigator.permissions
      .query({ name: 'geolocation' as PermissionName })
      .then((status) => {
        permissionObj = status;
        setState((prev) => ({
          ...prev,
          permissionStatus: status.state as LocationPermissionState,
        }));

        status.onchange = () => {
          setState((prev) => ({
            ...prev,
            permissionStatus: status.state as LocationPermissionState,
          }));
        };
      })
      .catch(() => {
        // Trình duyệt không hỗ trợ query geolocation permission
      });

    return () => {
      if (permissionObj) {
        permissionObj.onchange = null;
      }
    };
  }, []);

  // Hàm yêu cầu lấy toạ độ vị trí hiện tại
  const requestLocation = useCallback(
    async (options?: GeolocationOptions): Promise<UserCoordinates | null> => {
      if (typeof window === 'undefined' || !navigator.geolocation) {
        setState((prev) => ({
          ...prev,
          error: 'Trình duyệt không hỗ trợ định vị GPS.',
          permissionStatus: 'unsupported',
        }));
        return null;
      }

      setState((prev) => ({ ...prev, isLocating: true, error: null }));

      try {
        const coords = await NavigationService.getUserLocation({
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 30000,
          ...options,
        });

        if (coords) {
          try {
            sessionStorage.setItem(
              VEHICLE_LOCATION_STORAGE_KEY,
              JSON.stringify({ coords, timestamp: Date.now() })
            );
          } catch {}

          setState((prev) => ({
            ...prev,
            location: coords,
            accuracy: coords.accuracy ?? null,
            isLocating: false,
            error: null,
            permissionStatus: 'granted',
          }));
          return coords;
        } else {
          setState((prev) => ({
            ...prev,
            isLocating: false,
            error: 'Không thể xác định vị trí xe. Vui lòng cấp quyền truy cập vị trí trên trình duyệt.',
          }));
          return null;
        }
      } catch (err: any) {
        const message = err?.message || 'Lỗi khi định vị toạ độ xe.';
        setState((prev) => ({
          ...prev,
          isLocating: false,
          error: message,
        }));
        return null;
      }
    },
    []
  );

  // Bật theo dõi thời gian thực
  const startWatching = useCallback(
    (options?: GeolocationOptions) => {
      if (stopWatchRef.current) return;
      if (typeof window === 'undefined' || !navigator.geolocation) return;

      setState((prev) => ({ ...prev, isWatching: true, error: null }));

      stopWatchRef.current = NavigationService.watchUserLocation(
        (coords) => {
          try {
            sessionStorage.setItem(
              VEHICLE_LOCATION_STORAGE_KEY,
              JSON.stringify({ coords, timestamp: Date.now() })
            );
          } catch {}

          setState((prev) => ({
            ...prev,
            location: coords,
            accuracy: coords.accuracy ?? null,
            isLocating: false,
            error: null,
            permissionStatus: 'granted',
          }));
        },
        (err) => {
          setState((prev) => ({
            ...prev,
            error: err.message || 'Mất tín hiệu định vị xe.',
          }));
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 5000,
          ...options,
        }
      );
    },
    []
  );

  // Dừng theo dõi
  const stopWatching = useCallback(() => {
    if (stopWatchRef.current) {
      stopWatchRef.current();
      stopWatchRef.current = null;
    }
    setState((prev) => ({ ...prev, isWatching: false }));
  }, []);

  // Xoá toạ độ
  const clearLocation = useCallback(() => {
    try {
      sessionStorage.removeItem(VEHICLE_LOCATION_STORAGE_KEY);
    } catch {}
    setState((prev) => ({
      ...prev,
      location: null,
      accuracy: null,
      error: null,
    }));
  }, []);

  // Tự động lấy vị trí khi mount nếu được cấu hình
  useEffect(() => {
    if (autoFetch && !state.location) {
      requestLocation();
    }
  }, [autoFetch, requestLocation]);

  // Cleanup watcher khi unmount
  useEffect(() => {
    return () => {
      if (stopWatchRef.current) {
        stopWatchRef.current();
      }
    };
  }, []);

  return {
    ...state,
    requestLocation,
    startWatching,
    stopWatching,
    clearLocation,
  };
}
