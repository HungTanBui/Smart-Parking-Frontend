import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { IoTSimulatorPanel } from '../IoTSimulatorPanel';
import { sensorService, MqttSensorStatusDto } from '@/services/api/sensor.service';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { SignalRService } from '@/services/realtime/signalr.service';
import { toast } from 'sonner';

const BASE_STATUS: MqttSensorStatusDto = {
  enabled: true,
  isConnected: true,
  brokerHost: 'localhost',
  brokerPort: 1883,
  topicFilter: 'smartparking/+/+/sensors/+',
  autoSimulationEnabled: false,
  autoSimulationIntervalSeconds: 5,
  autoSimulationLotCode: 'LOT-01',
  messagesProcessed: 12,
  isSubscribed: true,
};

describe('IoTSimulatorPanel', () => {
  beforeEach(() => {
    vi.spyOn(SignalRService, 'onSlotStatusChanged').mockReturnValue(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('displays EMQX online/offline status, syncs selected map slot, and emits single telemetry / guard warning', async () => {
    vi.spyOn(sensorService, 'getStatus').mockResolvedValueOnce({ ...BASE_STATUS, isConnected: false, messagesProcessed: 4 });
    vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue([
      { id: 'slot-1', lotId: 'lot-1', slotCode: 'G-A01', floorNumber: 1, status: 'Available' } as any,
      { id: 'slot-2', lotId: 'lot-1', slotCode: 'G-A02', floorNumber: 1, status: 'Occupied' } as any,
    ]);
    vi.spyOn(sensorService, 'getTelemetryFeed').mockResolvedValue([]);
    const ingestSpy = vi.spyOn(sensorService, 'ingestTelemetry').mockResolvedValue({
      publishedToBroker: true,
      applied: false,
      guarded: true,
      reason: 'ACTIVE_SESSION_HOLD',
      topic: 'smartparking/LOT-01/sensors/G-A01',
      payload: {
        sensorId: 'SNS-G-A01',
        slotCode: 'G-A01',
        occupied: true,
        distanceCm: 38.5,
        batteryPercent: 96,
        timestamp: new Date().toISOString(),
      },
    });
    const simulateSingleSpy = vi.spyOn(sensorService, 'simulateSingle').mockResolvedValue({
      publishedToBroker: true,
      applied: true,
      guarded: false,
      reason: 'APPLIED',
      topic: 'smartparking/LOT-01/sensors/G-A01',
      payload: {
        sensorId: 'SNS-G-A01',
        slotCode: 'G-A01',
        occupied: true,
        plateNumber: '51K-882.99',
        timestamp: new Date().toISOString(),
      },
    });
    const toastWarning = vi.spyOn(toast, 'warning');
    const onLotDataUpdated = vi.fn();

    render(
      <IoTSimulatorPanel
        lotId="lot-1"
        lotCode="LOT-01"
        lotName="Bãi Demo"
        currentFloor={0}
        selectedSlotCode="A01"
        onClose={vi.fn()}
        onLotDataUpdated={onLotDataUpdated}
      />
    );

    expect(await screen.findByText(/Chế độ Fallback API \(EMQX Offline\)/i)).toBeDefined();
    expect(screen.getByText('4 gói')).toBeDefined();

    // Verify selectedSlotCode "A01" matched backend "G-A01"
    const slotSelect = screen.getByLabelText(/Ô đỗ mục tiêu/i) as HTMLSelectElement;
    await waitFor(() => expect(slotSelect.value).toBe('G-A01'));

    // Emit single telemetry without plate -> ingestTelemetry + guard warning
    fireEvent.click(screen.getByRole('button', { name: /Phát tín hiệu cảm biến/i }));
    await waitFor(() => expect(ingestSpy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onLotDataUpdated).toHaveBeenCalled());
    expect(toastWarning).toHaveBeenCalledWith(expect.stringContaining('ACTIVE_SESSION_HOLD'));
    expect(screen.getByRole('status').textContent).toContain('ACTIVE_SESSION_HOLD');

    // Provide plate number while occupied -> calls simulateSingle
    fireEvent.change(screen.getByLabelText(/Biển số \(tùy chọn\)/i), {
      target: { value: '51K-882.99' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Phát tín hiệu cảm biến/i }));
    await waitFor(() => expect(simulateSingleSpy).toHaveBeenCalledWith(expect.objectContaining({
      slotCode: 'G-A01',
      plateNumber: '51K-882.99',
    })));
    await waitFor(() => expect(onLotDataUpdated).toHaveBeenCalledTimes(2));
  });

  it('runs batch simulation and distinguishes Manager server auto-sim vs Staff client auto-sim', async () => {
    vi.spyOn(sensorService, 'getStatus').mockResolvedValue(BASE_STATUS);
    vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue([]);
    vi.spyOn(sensorService, 'getTelemetryFeed').mockResolvedValue([
      {
        eventId: 'ev-1',
        receivedAtUtc: new Date().toISOString(),
        source: 'API',
        topic: 'smartparking/LOT-01/sensors/G-A01',
        sensorId: 'SNS-G-A01',
        slotCode: 'G-A01',
        occupied: true,
        occupancyLabel: 'Có xe',
        distanceCm: 38.5,
        batteryPercent: 95,
        applied: true,
        guarded: false,
        reason: 'APPLIED',
      },
    ]);
    const batchSpy = vi.spyOn(sensorService, 'simulateBatch').mockResolvedValue({
      lotCode: 'LOT-01',
      requestedCount: 5,
      simulatedCount: 5,
      results: [],
    });
    const autoSpy = vi.spyOn(sensorService, 'configureAutoSimulation').mockResolvedValue({
      ...BASE_STATUS,
      autoSimulationEnabled: true,
    });

    const { rerender } = render(
      <IoTSimulatorPanel
        lotId="lot-1"
        lotCode="LOT-01"
        lotName="Bãi Demo"
        currentFloor={1}
        isStaffOnly={false}
        onClose={vi.fn()}
      />
    );

    await waitFor(() => expect(screen.getByText(/EMQX MQTT Online/i)).toBeDefined());

    // Switch to Batch tab
    fireEvent.click(screen.getByRole('button', { name: /Hàng loạt/i }));
    fireEvent.click(screen.getByRole('button', { name: /Giả lập 5 ô ngay/i }));
    await waitFor(() =>
      expect(batchSpy).toHaveBeenCalledWith(expect.objectContaining({ lotCode: 'LOT-01', count: 5, occupied: null }))
    );

    // Manager enables server auto-simulation
    fireEvent.click(screen.getByRole('button', { name: /Bật tự động/i }));
    await waitFor(() =>
      expect(autoSpy).toHaveBeenCalledWith(expect.objectContaining({ enabled: true, lotCode: 'LOT-01' }))
    );

    // View Telemetry Feed tab
    fireEvent.click(screen.getByRole('button', { name: /Telemetry/i }));
    expect(screen.getByText(/Nhật ký Telemetry gần nhất \(1\)/i)).toBeDefined();
    expect(screen.getByText('APPLIED')).toBeDefined();

    // Staff uses client-side interval instead of /auto-simulate
    vi.useFakeTimers();
    batchSpy.mockClear();
    autoSpy.mockClear();

    rerender(
      <IoTSimulatorPanel
        lotId="lot-1"
        lotCode="LOT-01"
        lotName="Bãi Demo"
        currentFloor={1}
        isStaffOnly
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Hàng loạt/i }));
    fireEvent.click(screen.getByRole('button', { name: /Bật tự động/i }));
    expect(autoSpy).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(batchSpy).toHaveBeenCalledWith(expect.objectContaining({ lotCode: 'LOT-01', count: 1, occupied: null }));
  });
});
