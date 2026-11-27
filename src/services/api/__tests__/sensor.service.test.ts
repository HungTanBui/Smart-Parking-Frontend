import { describe, it, expect, vi, afterEach } from 'vitest';
import { parkingApiClient } from '../apiClient';
import { sensorService } from '../sensor.service';

describe('sensorService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls /sensors/status with and without lotIdOrCode', async () => {
    const getSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValue({
      success: true,
      data: {
        enabled: true,
        isConnected: true,
        brokerHost: 'localhost',
        brokerPort: 1883,
        topicFilter: 'smartparking/+/+/sensors/+',
        autoSimulationEnabled: false,
        autoSimulationIntervalSeconds: 5,
        messagesProcessed: 3,
        isSubscribed: true,
      },
    } as any);

    const statusAll = await sensorService.getStatus();
    expect(statusAll?.isConnected).toBe(true);
    expect(getSpy).toHaveBeenNthCalledWith(1, '/sensors/status');

    await sensorService.getStatus('LOT A/1');
    expect(getSpy).toHaveBeenNthCalledWith(2, '/sensors/status?lotIdOrCode=LOT%20A%2F1');
  });

  it('clamps telemetry feed limit between 1 and 50', async () => {
    const getSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValue({
      success: true,
      data: [],
    } as any);

    await sensorService.getTelemetryFeed('LOT-01', 120);
    expect(getSpy).toHaveBeenNthCalledWith(1, '/sensors/telemetry?lotIdOrCode=LOT-01&limit=50');

    await sensorService.getTelemetryFeed(null, -5);
    expect(getSpy).toHaveBeenNthCalledWith(2, '/sensors/telemetry?limit=1');
  });

  it('posts ingestTelemetry, simulateSingle, simulateBatch, and configureAutoSimulation payloads', async () => {
    const postSpy = vi.spyOn(parkingApiClient, 'post').mockResolvedValue({
      success: true,
      data: { ok: true },
    } as any);

    await sensorService.ingestTelemetry({
      slotCode: 'G-A01',
      lotCode: 'LOT-01',
      occupied: true,
      distanceCm: 40,
      batteryPercent: 95,
      publishToBroker: true,
    });
    expect(postSpy).toHaveBeenNthCalledWith(1, '/sensors/telemetry', expect.objectContaining({ slotCode: 'G-A01' }));

    await sensorService.simulateSingle({
      slotCode: 'G-A02',
      occupied: false,
      lotCode: 'LOT-01',
      plateNumber: '51K-882.99',
    });
    expect(postSpy).toHaveBeenNthCalledWith(
      2,
      '/sensors/simulate',
      expect.objectContaining({ slotCode: 'G-A02', occupied: false, plateNumber: '51K-882.99' })
    );

    await sensorService.simulateBatch({
      lotCode: 'LOT-01',
      floorNumber: 1,
      count: 10,
      occupied: true,
    });
    expect(postSpy).toHaveBeenNthCalledWith(
      3,
      '/sensors/simulate-batch',
      expect.objectContaining({ lotCode: 'LOT-01', floorNumber: 1, count: 10, occupied: true })
    );

    await sensorService.configureAutoSimulation({
      enabled: true,
      intervalSeconds: 5,
      lotCode: 'LOT-01',
    });
    expect(postSpy).toHaveBeenNthCalledWith(
      4,
      '/sensors/auto-simulate',
      expect.objectContaining({ enabled: true, intervalSeconds: 5, lotCode: 'LOT-01' })
    );
  });

  it('returns null or empty array fallbacks when API envelopes omit data', async () => {
    vi.spyOn(parkingApiClient, 'get').mockResolvedValue({ success: true, data: undefined } as any);
    vi.spyOn(parkingApiClient, 'post').mockResolvedValue({ success: true, data: undefined } as any);

    expect(await sensorService.getStatus()).toBeNull();
    expect(await sensorService.getTelemetryFeed()).toEqual([]);
    expect(await sensorService.ingestTelemetry({ slotCode: 'A1' })).toBeNull();
    expect(await sensorService.simulateSingle({ slotCode: 'A1', occupied: true })).toBeNull();
    expect(await sensorService.simulateBatch({ count: 2 })).toBeNull();
    expect(await sensorService.configureAutoSimulation({ enabled: false })).toBeNull();
  });
});
