import { afterEach, describe, expect, it, vi } from 'vitest';
import { isGeofenceEnabled, requestLocation } from '../geolocation';

const stubGeolocation = (getCurrentPosition: Navigator['geolocation']['getCurrentPosition']) => {
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition },
  });
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  Reflect.deleteProperty(navigator, 'geolocation');
});

describe('isGeofenceEnabled', () => {
  it('is off by default', () => {
    expect(isGeofenceEnabled()).toBe(false);
  });

  it('is on only when the env flag is exactly "true"', () => {
    vi.stubEnv('VITE_ATTENDANCE_GEOFENCE_ENABLED', 'true');
    expect(isGeofenceEnabled()).toBe(true);
    vi.stubEnv('VITE_ATTENDANCE_GEOFENCE_ENABLED', '1');
    expect(isGeofenceEnabled()).toBe(false);
  });
});

describe('requestLocation', () => {
  it('resolves with the coordinates when the device reports its position', async () => {
    const getCurrentPosition = vi.fn((success: PositionCallback) =>
      success({ coords: { latitude: 10.7769, longitude: 106.7009 } } as GeolocationPosition),
    );
    stubGeolocation(getCurrentPosition as unknown as Navigator['geolocation']['getCurrentPosition']);

    await expect(requestLocation()).resolves.toEqual({ latitude: 10.7769, longitude: 106.7009 });
    expect(getCurrentPosition).toHaveBeenCalledWith(
      expect.any(Function),
      expect.any(Function),
      expect.objectContaining({ enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 }),
    );
  });

  it('resolves with a notice when the user refuses', async () => {
    const getCurrentPosition = vi.fn((_success: PositionCallback, failure: PositionErrorCallback) =>
      failure({ code: 1, message: 'User denied Geolocation' } as GeolocationPositionError),
    );
    stubGeolocation(getCurrentPosition as unknown as Navigator['geolocation']['getCurrentPosition']);

    const result = await requestLocation();
    expect(result.latitude).toBeUndefined();
    expect(result.notice).toMatch(/Không lấy được vị trí/);
    expect(result.notice).toMatch(/tiếp tục chấm công/);
  });

  it('resolves with a notice when the device has no geolocation', async () => {
    const result = await requestLocation();
    expect(result.latitude).toBeUndefined();
    expect(result.notice).toBe('Thiết bị không hỗ trợ định vị – tiếp tục chấm công không kèm vị trí.');
  });

  it('gives up after 10 seconds and lets the clock-in continue', async () => {
    vi.useFakeTimers();
    // The device never answers.
    stubGeolocation(vi.fn() as unknown as Navigator['geolocation']['getCurrentPosition']);

    const pending = requestLocation();
    await vi.advanceTimersByTimeAsync(10_000);

    await expect(pending).resolves.toEqual({
      notice: 'Hết thời gian lấy vị trí – tiếp tục chấm công không kèm vị trí.',
    });
  });

  it('keeps the first answer when the device replies after the timeout', async () => {
    vi.useFakeTimers();
    let success: PositionCallback | null = null;
    stubGeolocation(
      vi.fn((onSuccess: PositionCallback) => {
        success = onSuccess;
      }) as unknown as Navigator['geolocation']['getCurrentPosition'],
    );

    const pending = requestLocation();
    await vi.advanceTimersByTimeAsync(10_000);
    // A late position must not replace the "timed out" answer.
    success!({ coords: { latitude: 1, longitude: 2 } } as GeolocationPosition);
    await expect(pending).resolves.toEqual({
      notice: 'Hết thời gian lấy vị trí – tiếp tục chấm công không kèm vị trí.',
    });
  });
});
