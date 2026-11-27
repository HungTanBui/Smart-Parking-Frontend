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

  it('handles SignalR slot updates, slot select statuses, manual slot input, distance/battery/occupied controls, outcomes, and errors', async () => {
    let signalRHandler: ((slot: any) => void) | null = null;
    vi.spyOn(SignalRService, 'onSlotStatusChanged').mockImplementation((cb: any) => {
      signalRHandler = cb;
      return () => { signalRHandler = null; };
    });

    vi.spyOn(sensorService, 'getStatus').mockRejectedValueOnce(new Error('offline'));
    vi.spyOn(ParkingSpotService, 'getSlots')
      .mockRejectedValueOnce(new Error('slots down'))
      .mockResolvedValue([
        { id: 's1', lotId: 'lot-1', slotCode: 'G-A01', floorNumber: 0, status: 'Available' } as any,
        { id: 's2', lotId: 'lot-1', slotCode: 'G-A02', floorNumber: 0, status: 'Occupied' } as any,
        { id: 's3', lotId: 'lot-1', slotCode: 'G-A03', floorNumber: 0, status: 'Reserved' } as any,
        { id: 's4', lotId: 'lot-1', slotCode: 'G-A04', floorNumber: 0, status: 'Maintenance' } as any,
      ]);
    vi.spyOn(sensorService, 'getTelemetryFeed').mockRejectedValueOnce(new Error('feed down')).mockResolvedValue([]);

    const ingestSpy = vi
      .spyOn(sensorService, 'ingestTelemetry')
      .mockResolvedValueOnce({
        publishedToBroker: true,
        applied: true,
        guarded: false,
        reason: 'RELEASED',
        topic: 't/1',
        payload: { sensorId: 'S1', slotCode: 'G-B99', occupied: false, timestamp: '' },
      })
      .mockResolvedValueOnce({
        publishedToBroker: true,
        applied: false,
        guarded: false,
        reason: 'NO_CHANGE',
        topic: 't/2',
        payload: { sensorId: 'S2', slotCode: 'G-A03', occupied: true, timestamp: '' },
      })
      .mockRejectedValueOnce(new Error('MQTT lỗi'))
      .mockRejectedValueOnce({});

    const toastSuccess = vi.spyOn(toast, 'success');
    const toastInfo = vi.spyOn(toast, 'info');
    const toastError = vi.spyOn(toast, 'error');
    const onClose = vi.fn();

    // Early guard when both lotId and lotCode are empty
    const { rerender } = render(
      <IoTSimulatorPanel lotId="" lotCode="" lotName="" currentFloor={null} onClose={onClose} />
    );
    // SignalR on empty slots returns prev safely
    act(() => {
      signalRHandler?.({ id: 'x', slotCode: 'X01', status: 'Occupied' });
    });

    // Now render with valid lotCode & unmatched selectedSlotCode while initial getSlots rejects -> sets slotCodeInput to B99
    rerender(
      <IoTSimulatorPanel
        lotId=""
        lotCode="LOT-01"
        lotName=""
        currentFloor={0}
        selectedSlotCode="B99"
        onClose={onClose}
      />
    );
    await waitFor(() => expect(screen.getByText('0 gói')).toBeInTheDocument());
    expect((screen.getByLabelText(/Ô đỗ mục tiêu/i) as HTMLInputElement).value).toBe('B99');

    // Clear selectedSlotCode so manual typing in <input> stays preserved
    rerender(
      <IoTSimulatorPanel
        lotId=""
        lotCode="LOT-01"
        lotName=""
        currentFloor={0}
        selectedSlotCode={null}
        onClose={onClose}
      />
    );
    const slotInput = screen.getByLabelText(/Ô đỗ mục tiêu/i) as HTMLInputElement;
    expect(slotInput.tagName).toBe('INPUT');
    fireEvent.change(slotInput, { target: { value: 'g-b99' } });
    expect(slotInput.value).toBe('G-B99');

    // Toggle occupied false/true, distance slider (<100 and >=100), and battery input
    fireEvent.click(screen.getByRole('button', { name: /Trống \(220cm\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /Có xe \(38.5cm\)/i }));
    fireEvent.change(screen.getByLabelText(/Khoảng cách siêu âm/i), { target: { value: '180' } });
    expect(screen.getByText(/180\.0 cm \(Trống\)/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Pin cảm biến/i), { target: { value: '0' } });

    // 1st emit: applied=true while free -> toast.success + refreshAll loads 4 slots!
    fireEvent.click(screen.getByRole('button', { name: /Phát tín hiệu cảm biến/i }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());

    // Now <select> has 4 options (Trống, Có xe, Đặt trước, Bảo trì)
    await waitFor(() => expect(screen.getByLabelText(/Ô đỗ mục tiêu/i).tagName).toBe('SELECT'));
    const selectEl = screen.getByLabelText(/Ô đỗ mục tiêu/i) as HTMLSelectElement;

    // SignalR non-matching slot and matching slot
    act(() => {
      signalRHandler?.({ id: 'unmatched', slotCode: 'ZZZ', status: 'Occupied' });
      signalRHandler?.({ id: 's1', slotCode: 'G-A01', status: 'Occupied' });
    });

    // Rerender with selectedSlotCode matching an Occupied slot (G-A02) -> sets occupiedInput=false, distance=220
    rerender(
      <IoTSimulatorPanel
        lotId=""
        lotCode="LOT-01"
        lotName="Bãi 1"
        currentFloor={0}
        selectedSlotCode="A02"
        onClose={onClose}
      />
    );
    await waitFor(() => expect(selectEl.value).toBe('G-A02'));

    // Change select manually to G-A03, distance < 100, emit NO_CHANGE -> toast.info
    fireEvent.change(selectEl, { target: { value: 'G-A03' } });
    fireEvent.change(screen.getByLabelText(/Khoảng cách siêu âm/i), { target: { value: '45' } });
    fireEvent.click(await screen.findByRole('button', { name: /Phát tín hiệu cảm biến/i }));
    await waitFor(() => expect(toastInfo).toHaveBeenCalledWith(expect.stringContaining('NO_CHANGE')));

    // 3rd & 4th emits: error with message and error without message
    fireEvent.click(await screen.findByRole('button', { name: /Phát tín hiệu cảm biến/i }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('MQTT lỗi'));
    fireEvent.click(await screen.findByRole('button', { name: /Phát tín hiệu cảm biến/i }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Không thể gửi tín hiệu cảm biến IoT.'));
    expect(ingestSpy).toHaveBeenCalledTimes(4);

    // Header refresh & close buttons
    const refreshBtn = await screen.findByRole('button', { name: 'Làm mới trạng thái IoT' });
    await waitFor(() => expect(refreshBtn).not.toBeDisabled());
    fireEvent.click(refreshBtn);
    fireEvent.click(screen.getByRole('button', { name: 'Đóng bảng giả lập IoT' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('handles batch modes/scopes/errors, auto-sim disable & error, staff hidden-tab & error interval, and feed badges', async () => {
    vi.spyOn(sensorService, 'getStatus').mockResolvedValue({
      ...BASE_STATUS,
      autoSimulationEnabled: true,
    });
    vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue([
      { id: 's1', lotId: 'lot-1', slotCode: 'G-A01', floorNumber: 1, status: 'Available' } as any,
    ]);
    vi.spyOn(sensorService, 'getTelemetryFeed')
      .mockResolvedValueOnce([])
      .mockResolvedValue([
        {
          eventId: 'ev-guard',
          receivedAtUtc: new Date().toISOString(),
          source: 'MQTT',
          topic: 't/g',
          sensorId: 'SNS-1',
          slotCode: 'G-A01',
          occupied: false,
          occupancyLabel: 'Trống',
          distanceCm: null as any,
          batteryPercent: null as any,
          applied: false,
          guarded: true,
          reason: 'GUARD',
        },
        {
          eventId: 'ev-noop',
          receivedAtUtc: new Date().toISOString(),
          source: 'API',
          topic: 't/n',
          sensorId: 'SNS-2',
          slotCode: 'G-A02',
          occupied: false,
          occupancyLabel: 'Trống',
          distanceCm: 210,
          batteryPercent: 88,
          applied: false,
          guarded: false,
          reason: 'SAME',
        },
      ]);

    const batchSpy = vi
      .spyOn(sensorService, 'simulateBatch')
      .mockResolvedValueOnce({ lotCode: 'LOT-01', requestedCount: 8, simulatedCount: 8, results: [] })
      .mockResolvedValueOnce({ lotCode: 'LOT-01', requestedCount: 5, simulatedCount: 5, results: [] })
      .mockRejectedValueOnce({})
      .mockResolvedValueOnce({ lotCode: 'LOT-01', requestedCount: 1, simulatedCount: 1, results: [] })
      .mockRejectedValueOnce(new Error('transient'));

    const autoSpy = vi
      .spyOn(sensorService, 'configureAutoSimulation')
      .mockResolvedValueOnce({ ...BASE_STATUS, autoSimulationEnabled: false })
      .mockRejectedValueOnce({});

    const toastError = vi.spyOn(toast, 'error');
    const onLotDataUpdated = vi.fn();

    const { rerender } = render(
      <IoTSimulatorPanel
        lotId=""
        lotCode="LOT-01"
        lotName="Bãi Demo"
        currentFloor={1}
        onClose={vi.fn()}
        onLotDataUpdated={onLotDataUpdated}
      />
    );
    await waitFor(() => expect(screen.getByText(/EMQX MQTT Online/i)).toBeInTheDocument());

    // Telemetry tab: initially empty, then click "Tải lại" to load GUARDED + NO-OP items
    fireEvent.click(screen.getByRole('button', { name: /Telemetry/i }));
    expect(screen.getByText(/Chưa có bản tin Telemetry nào/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
    expect(await screen.findByText('GUARDED')).toBeInTheDocument();
    expect(screen.getByText('NO-OP')).toBeInTheDocument();

    // Batch tab: change count, scope='current', mode='occupy', mode='release', and error case
    fireEvent.click(screen.getByRole('button', { name: /Hàng loạt/i }));
    fireEvent.change(screen.getByLabelText(/Số lượng ô/i), { target: { value: '8' } });
    fireEvent.change(screen.getByLabelText(/Phạm vi/i), { target: { value: 'current' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lấp đầy chỗ' }));
    fireEvent.click(screen.getByRole('button', { name: /Giả lập 8 ô ngay/i }));
    await waitFor(() =>
      expect(batchSpy).toHaveBeenCalledWith(expect.objectContaining({ count: 8, floorNumber: 1, occupied: true }))
    );

    fireEvent.change(screen.getByLabelText(/Số lượng ô/i), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Giải phóng' }));
    fireEvent.click(screen.getByRole('button', { name: /Giả lập 5 ô ngay/i }));
    await waitFor(() =>
      expect(batchSpy).toHaveBeenCalledWith(expect.objectContaining({ count: 5, occupied: false }))
    );

    // Batch failure fallback message
    fireEvent.click(screen.getByRole('button', { name: /Giả lập 5 ô ngay/i }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Không thể chạy giả lập hàng loạt.'));

    // Manager auto-sim: currently enabled -> click "Dừng tự động" -> disables; click again -> rejects
    fireEvent.change(screen.getByLabelText(/Chu kỳ/i), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /Dừng tự động/i }));
    await waitFor(() => expect(autoSpy).toHaveBeenCalledWith(expect.objectContaining({ enabled: false })));
    fireEvent.click(screen.getByRole('button', { name: /Bật tự động/i }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Không thể thay đổi trạng thái Auto-Simulation.'));

    // Staff auto-sim: hidden document skips tick, visible ticks & updates slots, transient error ignored, then stop
    vi.useFakeTimers();
    rerender(
      <IoTSimulatorPanel
        lotId=""
        lotCode="LOT-01"
        lotName="Bãi Demo"
        currentFloor={null}
        isStaffOnly
        onClose={vi.fn()}
        onLotDataUpdated={onLotDataUpdated}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Bật tự động/i }));

    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    fireEvent.click(screen.getByRole('button', { name: /Dừng tự động/i }));
    expect(screen.getByText('Đang tắt')).toBeInTheDocument();
  });

  it('falls back to lotId when lotCode is empty, handles null API responses, and preserves valid slot on unmatched map selection', async () => {
    vi.spyOn(sensorService, 'getStatus').mockResolvedValue(null as any);
    vi.spyOn(ParkingSpotService, 'getSlots')
      .mockResolvedValueOnce(null as any)
      .mockResolvedValue([
        { id: 's1', lotId: 'lot-only', slotCode: 'G-A01', floorNumber: 0, status: 'Available' } as any,
      ]);
    vi.spyOn(sensorService, 'getTelemetryFeed').mockResolvedValue(null as any);

    const ingestSpy = vi.spyOn(sensorService, 'ingestTelemetry').mockResolvedValue(null as any);
    const singleSpy = vi.spyOn(sensorService, 'simulateSingle').mockResolvedValue(null as any);
    const batchSpy = vi.spyOn(sensorService, 'simulateBatch').mockResolvedValue(null as any);
    const autoSpy = vi.spyOn(sensorService, 'configureAutoSimulation').mockResolvedValue(null as any);

    const { rerender } = render(
      <IoTSimulatorPanel
        lotId="lot-only"
        lotCode=""
        lotName="Bãi LotId"
        currentFloor={0}
        selectedSlotCode="ZZ99"
        onClose={vi.fn()}
      />
    );

    await waitFor(() => expect(sensorService.getStatus).toHaveBeenCalledWith('lot-only'));

    // Single telemetry without plate -> ingestTelemetry receives lotCode: undefined, handles null result
    fireEvent.click(screen.getByRole('button', { name: /Phát tín hiệu cảm biến/i }));
    await waitFor(() =>
      expect(ingestSpy).toHaveBeenCalledWith(expect.objectContaining({ lotId: 'lot-only', lotCode: undefined }))
    );

    // After refreshAll loaded G-A01, unmatched selectedSlotCode falls back to first slot (G-A01)
    await waitFor(() => expect((screen.getByLabelText(/Ô đỗ mục tiêu/i) as HTMLSelectElement).value).toBe('G-A01'));

    // Changing selectedSlotCode to another unmatched value keeps current valid slotCodeInput (G-A01)
    rerender(
      <IoTSimulatorPanel
        lotId="lot-only"
        lotCode=""
        lotName="Bãi LotId"
        currentFloor={0}
        selectedSlotCode="YY88"
        onClose={vi.fn()}
      />
    );
    expect((screen.getByLabelText(/Ô đỗ mục tiêu/i) as HTMLSelectElement).value).toBe('G-A01');

    // Single telemetry with plate -> simulateSingle receives lotCode: undefined, handles null result
    fireEvent.change(screen.getByLabelText(/Biển số \(tùy chọn\)/i), { target: { value: '51A-123.45' } });
    fireEvent.click(screen.getByRole('button', { name: /Phát tín hiệu cảm biến/i }));
    await waitFor(() =>
      expect(singleSpy).toHaveBeenCalledWith(expect.objectContaining({ lotId: 'lot-only', lotCode: undefined }))
    );

    // Batch simulation & Manager auto-sim when status is null & lotCode is empty
    fireEvent.click(screen.getByRole('button', { name: /Hàng loạt/i }));
    fireEvent.click(screen.getByRole('button', { name: /Giả lập 5 ô ngay/i }));
    await waitFor(() =>
      expect(batchSpy).toHaveBeenCalledWith(expect.objectContaining({ lotId: 'lot-only', lotCode: undefined }))
    );

    fireEvent.click(screen.getByRole('button', { name: /Bật tự động/i }));
    await waitFor(() =>
      expect(autoSpy).toHaveBeenCalledWith(expect.objectContaining({ lotId: 'lot-only', lotCode: undefined, enabled: true }))
    );

    // Staff auto-sim interval with empty lotCode uses lotKey for refresh calls
    vi.useFakeTimers();
    rerender(
      <IoTSimulatorPanel
        lotId="lot-only"
        lotCode=""
        lotName="Bãi LotId"
        currentFloor={0}
        isStaffOnly
        onClose={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Bật tự động/i }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(batchSpy).toHaveBeenLastCalledWith(expect.objectContaining({ lotId: 'lot-only', lotCode: undefined, count: 1 }));
  });
});
