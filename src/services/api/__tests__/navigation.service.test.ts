import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  NavigationService,
  calculateHaversineFallback,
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
});
