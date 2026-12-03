import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useVehicleLocation, VEHICLE_LOCATION_STORAGE_KEY } from '../useVehicleLocation';
import { NavigationService } from '@/services/api/navigation.service';

describe('useVehicleLocation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();

    const mockGeolocation = {
      getCurrentPosition: vi.fn(),
      watchPosition: vi.fn(),
      clearWatch: vi.fn(),
    };

    vi.stubGlobal('navigator', {
      ...navigator,
      geolocation: mockGeolocation,
      permissions: {
        query: vi.fn().mockResolvedValue({ state: 'granted', onchange: null }),
      },
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  it('should initialize with default states when no cache exists', () => {
    const { result } = renderHook(() => useVehicleLocation(false));

    expect(result.current.location).toBeNull();
    expect(result.current.isLocating).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.isWatching).toBe(false);
  });

  it('should restore location from sessionStorage if cache is fresh (< 2 mins)', () => {
    const mockCache = {
      coords: { lat: 10.776, lng: 106.7, accuracy: 15 },
      timestamp: Date.now() - 30000, // 30s ago
    };
    sessionStorage.setItem(VEHICLE_LOCATION_STORAGE_KEY, JSON.stringify(mockCache));

    const { result } = renderHook(() => useVehicleLocation(false));

    expect(result.current.location).toEqual(mockCache.coords);
    expect(result.current.accuracy).toBe(15);
  });

  it('should ignore expired location cache (> 2 mins)', () => {
    const mockExpiredCache = {
      coords: { lat: 10.776, lng: 106.7 },
      timestamp: Date.now() - 150000, // 2.5 mins ago
    };
    sessionStorage.setItem(VEHICLE_LOCATION_STORAGE_KEY, JSON.stringify(mockExpiredCache));

    const { result } = renderHook(() => useVehicleLocation(false));

    expect(result.current.location).toBeNull();
  });

  it('should request location successfully and update state and sessionStorage', async () => {
    const mockCoords = { lat: 10.7791, lng: 106.6652, accuracy: 10 };
    vi.spyOn(NavigationService, 'getUserLocation').mockResolvedValue(mockCoords);

    const { result } = renderHook(() => useVehicleLocation(false));

    let coordsResult;
    await act(async () => {
      coordsResult = await result.current.requestLocation();
    });

    expect(coordsResult).toEqual(mockCoords);
    expect(result.current.location).toEqual(mockCoords);
    expect(result.current.accuracy).toBe(10);
    expect(result.current.isLocating).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.permissionStatus).toBe('granted');

    const cached = JSON.parse(sessionStorage.getItem(VEHICLE_LOCATION_STORAGE_KEY) || '{}');
    expect(cached.coords).toEqual(mockCoords);
  });

  it('should handle location request failure and set error message', async () => {
    vi.spyOn(NavigationService, 'getUserLocation').mockResolvedValue(null);

    const { result } = renderHook(() => useVehicleLocation(false));

    let coordsResult;
    await act(async () => {
      coordsResult = await result.current.requestLocation();
    });

    expect(coordsResult).toBeNull();
    expect(result.current.location).toBeNull();
    expect(result.current.error).toContain('Không thể xác định vị trí xe');
  });

  it('should support real-time tracking with startWatching and stopWatching', () => {
    let watchCallback: (coords: any) => void = () => {};
    const unwatchMock = vi.fn();

    vi.spyOn(NavigationService, 'watchUserLocation').mockImplementation((onLoc) => {
      watchCallback = onLoc;
      return unwatchMock;
    });

    const { result } = renderHook(() => useVehicleLocation(false));

    act(() => {
      result.current.startWatching();
    });

    expect(result.current.isWatching).toBe(true);

    const liveCoords = { lat: 10.78, lng: 106.67, accuracy: 5 };
    act(() => {
      watchCallback(liveCoords);
    });

    expect(result.current.location).toEqual(liveCoords);
    expect(result.current.accuracy).toBe(5);

    act(() => {
      result.current.stopWatching();
    });

    expect(result.current.isWatching).toBe(false);
    expect(unwatchMock).toHaveBeenCalled();
  });

  it('should clear stored location when clearLocation is called', () => {
    const mockCache = {
      coords: { lat: 10.776, lng: 106.7 },
      timestamp: Date.now(),
    };
    sessionStorage.setItem(VEHICLE_LOCATION_STORAGE_KEY, JSON.stringify(mockCache));

    const { result } = renderHook(() => useVehicleLocation(false));
    expect(result.current.location).toBeDefined();

    act(() => {
      result.current.clearLocation();
    });

    expect(result.current.location).toBeNull();
    expect(sessionStorage.getItem(VEHICLE_LOCATION_STORAGE_KEY)).toBeNull();
  });

  it('auto-fetches on mount when autoFetch is true, handles permission onchange, and cleans up watcher on unmount', async () => {
    let permissionStatusObj = { state: 'prompt', onchange: null as (() => void) | null };
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: vi.fn(),
        watchPosition: vi.fn(),
        clearWatch: vi.fn(),
      },
      permissions: {
        query: vi.fn().mockResolvedValue(permissionStatusObj),
      },
    });

    vi.spyOn(NavigationService, 'getUserLocation').mockResolvedValue({ lat: 10.8, lng: 106.6 });
    let watchErrorCb: (err: GeolocationPositionError) => void = () => {};
    let watchSuccessCb: (coords: { lat: number; lng: number; accuracy?: number }) => void = () => {};
    const unwatch = vi.fn();
    vi.spyOn(NavigationService, 'watchUserLocation').mockImplementation((onLoc, onErr) => {
      watchSuccessCb = onLoc;
      watchErrorCb = onErr!;
      return unwatch;
    });

    const { result, unmount } = renderHook(() => useVehicleLocation(true));

    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.location).toEqual({ lat: 10.8, lng: 106.6 });
    expect(result.current.accuracy).toBeNull();

    act(() => {
      permissionStatusObj.state = 'denied';
      permissionStatusObj.onchange?.();
    });
    expect(result.current.permissionStatus).toBe('denied');

    act(() => {
      result.current.startWatching();
      // Calling startWatching again while already watching is a no-op
      result.current.startWatching();
    });

    act(() => {
      watchSuccessCb({ lat: 10.81, lng: 106.61 });
      watchErrorCb({ message: '' } as GeolocationPositionError);
    });
    expect(result.current.error).toBe('Mất tín hiệu định vị xe.');

    act(() => {
      watchErrorCb({ message: 'GPS signal lost' } as GeolocationPositionError);
    });
    expect(result.current.error).toBe('GPS signal lost');

    unmount();
    expect(unwatch).toHaveBeenCalledTimes(1);
    expect(permissionStatusObj.onchange).toBeNull();
  });

  it('handles unsupported geolocation, rejected permission query, thrown requestLocation errors, and idle stopWatching', async () => {
    sessionStorage.setItem(VEHICLE_LOCATION_STORAGE_KEY, '{corrupt-json');
    vi.stubGlobal('navigator', {});

    const { result: unsupported } = renderHook(() => useVehicleLocation(false));
    expect(unsupported.current.permissionStatus).toBe('unsupported');

    let res: unknown;
    await act(async () => {
      res = await unsupported.current.requestLocation();
    });
    expect(res).toBeNull();
    expect(unsupported.current.error).toContain('không hỗ trợ định vị GPS');

    act(() => {
      unsupported.current.startWatching();
      unsupported.current.stopWatching();
    });
    expect(unsupported.current.isWatching).toBe(false);

    // Restore geolocation with rejected permissions.query and throwing NavigationService.getUserLocation
    vi.stubGlobal('navigator', {
      geolocation: { getCurrentPosition: vi.fn() },
      permissions: { query: vi.fn().mockRejectedValue(new Error('not supported')) },
    });
    vi.spyOn(NavigationService, 'getUserLocation')
      .mockRejectedValueOnce(new Error('GPS timeout'))
      .mockRejectedValueOnce({});

    const { result: errHook } = renderHook(() => useVehicleLocation(false));
    await act(async () => {
      await errHook.current.requestLocation();
    });
    expect(errHook.current.error).toBe('GPS timeout');

    await act(async () => {
      await errHook.current.requestLocation();
    });
    expect(errHook.current.error).toBe('Lỗi khi định vị toạ độ xe.');
  });
});
