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
});
