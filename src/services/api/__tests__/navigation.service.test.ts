import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  NavigationService,
  calculateHaversineFallback,
  calculateHaversineDistance,
  formatDistance,
  isWithinRadius,
  findNearbyLots,
} from '../navigation.service';

describe('NavigationService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('calculateHaversineFallback', () => {
    it('should calculate distance and duration between two GPS coordinates', () => {
      // Tọa độ Bãi A (Tô Hiến Thành) và Bãi B (Cách Mạng Tháng Tám)
      const originLat = 10.773;
      const originLng = 106.6628;
      const destLat = 10.7853;
      const destLng = 106.6676;

      const estimate = calculateHaversineFallback(originLat, originLng, destLat, destLng);

      expect(estimate).toBeDefined();
      expect(estimate.isFallback).toBe(true);
      expect(estimate.status).toBe('OK');
      expect(estimate.distanceMeters).toBeGreaterThan(1000);
      expect(estimate.durationSeconds).toBeGreaterThan(0);
      expect(estimate.distanceText).toContain('km');
      expect(estimate.durationText).toContain('phút');
    });

    it('should format distance in meters when less than 1km', () => {
      // 2 điểm rất gần nhau (< 100m)
      const originLat = 10.773;
      const originLng = 106.6628;
      const destLat = 10.7731;
      const destLng = 106.6629;

      const estimate = calculateHaversineFallback(originLat, originLng, destLat, destLng);

      expect(estimate.distanceMeters).toBeLessThan(1000);
      expect(estimate.distanceText).toContain('m');
    });
  });

  describe('getDirectionsUrl', () => {
    it('should generate Google Maps directions URL with destination lat/lng', () => {
      const url = NavigationService.getDirectionsUrl({ lat: 10.773, lng: 106.6628 });
      expect(url).toBe('https://www.google.com/maps/dir/?api=1&destination=10.773,106.6628&travelmode=driving');
    });

    it('should generate Google Maps directions URL with origin and destination', () => {
      const url = NavigationService.getDirectionsUrl(
        { lat: 10.7853, lng: 106.6676 },
        { lat: 10.773, lng: 106.6628 }
      );
      expect(url).toBe('https://www.google.com/maps/dir/?api=1&origin=10.773,106.6628&destination=10.7853,106.6676&travelmode=driving');
    });

    it('should fallback to address when lat/lng are missing', () => {
      const address = '332 Tô Hiến Thành, Hồ Chí Minh';
      const url = NavigationService.getDirectionsUrl({ address });
      expect(url).toContain(encodeURIComponent(address));
      expect(url).toContain('travelmode=driving');
    });
  });

  describe('calculateEta', () => {
    it('should return estimate from Goong API if available', async () => {
      vi.stubEnv('VITE_GOONG_API_KEY', 'test-goong-key');
      const mockGoongResponse = {
        rows: [
          {
            elements: [
              {
                status: 'OK',
                distance: { text: '1.5 km', value: 1520 },
                duration: { text: '6 phút', value: 360 },
              },
            ],
          },
        ],
      };

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockGoongResponse,
      } as Response);

      const estimate = await NavigationService.calculateEta(10.773, 106.6628, 10.7853, 106.6676);

      expect(estimate.distanceText).toBe('1.5 km');
      expect(estimate.distanceMeters).toBe(1520);
      expect(estimate.durationText).toBe('6 phút');
      expect(estimate.durationSeconds).toBe(360);
      expect(estimate.isFallback).toBe(false);
    });

    it('should fallback to backend API when Goong API fails', async () => {
      vi.stubEnv('VITE_GOONG_API_KEY', 'test-goong-key');
      const mockBackendResponse = {
        success: true,
        data: {
          distance: { text: '1.8 km', value: 1800 },
          duration: { text: '7 phút', value: 420 },
          travelMode: 'car',
          status: 'OK',
          isFallback: false,
        },
      };

      // Giả lập Goong thất bại rồi Backend thành công
      global.fetch = vi
        .fn()
        .mockRejectedValueOnce(new Error('Goong network error'))
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockBackendResponse,
        } as Response);

      const estimate = await NavigationService.calculateEta(10.773, 106.6628, 10.7853, 106.6676);

      expect(estimate.distanceText).toBe('1.8 km');
      expect(estimate.distanceMeters).toBe(1800);
      expect(estimate.durationText).toBe('7 phút');
      expect(estimate.isFallback).toBe(false);
    });

    it('should fallback to Haversine calculation when both Goong and backend API fail', async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error('All APIs down'));

      const estimate = await NavigationService.calculateEta(10.773, 106.6628, 10.7853, 106.6676);

      expect(estimate).toBeDefined();
      expect(estimate.isFallback).toBe(true);
      expect(estimate.status).toBe('OK');
      expect(estimate.distanceMeters).toBeGreaterThan(0);
    });
  });

  describe('getUserLocation', () => {
    it('should resolve with coordinates when geolocation succeeds', async () => {
      const mockCoords = { latitude: 10.773, longitude: 106.6628 };
      const mockGeolocation = {
        getCurrentPosition: vi.fn((success) =>
          success({ coords: mockCoords } as GeolocationPosition)
        ),
      };

      vi.stubGlobal('navigator', { geolocation: mockGeolocation });

      const location = await NavigationService.getUserLocation();

      expect(location).toEqual({ lat: 10.773, lng: 106.6628 });
    });

    it('should resolve with null when geolocation fails', async () => {
      const mockGeolocation = {
        getCurrentPosition: vi.fn((_success, error) =>
          error(new Error('Permission denied'))
        ),
      };

      vi.stubGlobal('navigator', { geolocation: mockGeolocation });

      const location = await NavigationService.getUserLocation();

      expect(location).toBeNull();
    });
  });

  describe('calculateHaversineDistance', () => {
    it('should accurately calculate straight-line distance between 2 coordinates in meters', () => {
      // Tọa độ Bãi A (10.7730, 106.6628) và Bãi B (10.7853, 106.6676)
      const distance = calculateHaversineDistance(10.773, 106.6628, 10.7853, 106.6676);
      // Khoảng cách khoảng ~1.46 km (1400 - 1500m)
      expect(distance).toBeGreaterThan(1400);
      expect(distance).toBeLessThan(1550);
    });

    it('should return 0 when coordinates are identical', () => {
      const distance = calculateHaversineDistance(10.773, 106.6628, 10.773, 106.6628);
      expect(distance).toBe(0);
    });
  });

  describe('formatDistance', () => {
    it('should format distances under 1km in meters', () => {
      expect(formatDistance(500)).toBe('500 m');
      expect(formatDistance(999)).toBe('999 m');
    });

    it('should format distances >= 1km in kilometers with 1 decimal place', () => {
      expect(formatDistance(1000)).toBe('1.0 km');
      expect(formatDistance(5400)).toBe('5.4 km');
      expect(formatDistance(10250)).toBe('10.3 km');
    });
  });

  describe('isWithinRadius', () => {
    const origin = { lat: 10.773, lng: 106.6628 }; // Bãi xe A Tô Hiến Thành

    it('should correctly detect if point is within 5km radius (5000m)', () => {
      // Điểm trong bán kính ~1.46km (Bãi B)
      expect(isWithinRadius(origin.lat, origin.lng, 10.7853, 106.6676, 5000)).toBe(true);

      // Điểm khoảng ~4.1km (Chợ Bến Thành: 10.7725, 106.6980)
      expect(isWithinRadius(origin.lat, origin.lng, 10.7725, 106.698, 5000)).toBe(true);

      // Điểm khoảng ~7.2km (Thảo Điền / Landmark: 10.7950, 106.7218)
      expect(isWithinRadius(origin.lat, origin.lng, 10.795, 106.7218, 5000)).toBe(false);
    });

    it('should correctly detect if point is within 10km radius (10000m)', () => {
      // Điểm ~7.2km nằm ngoài 5km nhưng nằm trong 10km
      expect(isWithinRadius(origin.lat, origin.lng, 10.795, 106.7218, 10000)).toBe(true);

      // Điểm khoảng ~16km (Khu Công nghệ cao TP Thủ Đức: 10.8550, 106.7950)
      expect(isWithinRadius(origin.lat, origin.lng, 10.855, 106.795, 10000)).toBe(false);
    });
  });

  describe('findNearbyLots', () => {
    const userLocation = { lat: 10.773, lng: 106.6628 }; // Vị trí người dùng tại Q.10
    const sampleLots = [
      { id: 'lot-1', name: 'Bãi gần (~1.4km)', lat: 10.7853, lng: 106.6676 },
      { id: 'lot-2', name: 'Bãi trung bình (~4.1km)', lat: 10.7725, lng: 106.698 },
      { id: 'lot-3', name: 'Bãi xa 7km (~7.2km)', lat: 10.795, lng: 106.7218 },
      { id: 'lot-4', name: 'Bãi ngoại ô 16km (~16km)', lat: 10.855, lng: 106.795 },
    ];

    it('should filter lots within 5km radius and sort by nearest first', () => {
      const nearby5km = findNearbyLots(userLocation, sampleLots, 5000);

      expect(nearby5km.length).toBe(2);
      expect(nearby5km[0].id).toBe('lot-1');
      expect(nearby5km[1].id).toBe('lot-2');
      expect(nearby5km[0].haversineDistanceMeters).toBeLessThan(nearby5km[1].haversineDistanceMeters);
      expect(nearby5km[0].haversineDistanceText).toContain('km');
    });

    it('should filter lots within 10km radius and include 7km lot while excluding 16km lot', () => {
      const nearby10km = findNearbyLots(userLocation, sampleLots, 10000);

      expect(nearby10km.length).toBe(3);
      expect(nearby10km.map((l) => l.id)).toEqual(['lot-1', 'lot-2', 'lot-3']);
      expect(nearby10km.some((l) => l.id === 'lot-4')).toBe(false);
    });
  });
});
