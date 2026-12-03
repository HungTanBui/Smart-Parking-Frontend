import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Cpu,
  Radio,
  Layers,
  Activity,
  Play,
  Square,
  RefreshCw,
  X,
  Car,
  CheckCircle2,
  ShieldAlert,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  sensorService,
  MqttSensorStatusDto,
  SensorSimulationResultDto,
  SensorTelemetryEventLogDto,
} from '@/services/api/sensor.service';
import {
  ParkingSpotService,
  ParkingSlotApiDto,
  normalizeSlotStatus,
} from '@/services/api/parking-spot.service';
import { slotCodeMatchesTarget } from '@/services/api/booking.service';
import { SignalRService } from '@/services/realtime/signalr.service';

export interface IoTSimulatorPanelProps {
  lotId?: string | null;
  lotCode: string;
  lotName: string;
  currentFloor: number | null;
  selectedSlotCode?: string | null;
  isStaffOnly?: boolean;
  onClose: () => void;
  onLotDataUpdated?: () => void;
}

type SimulatorTab = 'single' | 'batch' | 'feed';

export const IoTSimulatorPanel: React.FC<IoTSimulatorPanelProps> = ({
  lotId,
  lotCode,
  lotName,
  currentFloor,
  selectedSlotCode,
  isStaffOnly = false,
  onClose,
  onLotDataUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<SimulatorTab>('single');
  const [status, setStatus] = useState<MqttSensorStatusDto | null>(null);
  const [slots, setSlots] = useState<ParkingSlotApiDto[]>([]);
  const [feed, setFeed] = useState<SensorTelemetryEventLogDto[]>([]);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<SensorSimulationResultDto | null>(null);

  // Single slot telemetry state
  const [slotCodeInput, setSlotCodeInput] = useState('');
  const [occupiedInput, setOccupiedInput] = useState(true);
  const [distanceCm, setDistanceCm] = useState(38.5);
  const [batteryPercent, setBatteryPercent] = useState(96);
  const [plateNumber, setPlateNumber] = useState('');

  // Batch & auto simulation state
  const [batchCount, setBatchCount] = useState(5);
  const [batchFloorScope, setBatchFloorScope] = useState<'all' | 'current'>('all');
  const [batchMode, setBatchMode] = useState<'toggle' | 'occupy' | 'release'>('toggle');
  const [autoIntervalSec, setAutoIntervalSec] = useState(5);
  const [clientAutoSimActive, setClientAutoSimActive] = useState(false);

  const lotKey = lotId || lotCode;

  const refreshAll = useCallback(async () => {
    if (!lotKey && !lotCode) return;
    setLoadingStatus(true);
    try {
      const [statusData, slotList, feedData] = await Promise.all([
        sensorService.getStatus(lotCode || lotKey).catch(() => null),
        ParkingSpotService.getSlots(null, lotCode || lotKey).catch(() => []),
        sensorService.getTelemetryFeed(lotCode || lotKey, 20).catch(() => []),
      ]);
      if (statusData) {
        setStatus(statusData);
      }
      if (Array.isArray(slotList)) {
        setSlots(slotList);
      }
      if (Array.isArray(feedData)) {
        setFeed(feedData);
      }
    } finally {
      setLoadingStatus(false);
    }
  }, [lotCode, lotKey]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // Keep slot dropdown synced with live SignalR updates
  useEffect(() => {
    const unsub = SignalRService.onSlotStatusChanged((updatedSlot) => {
      setSlots((prev) => {
        if (!prev.length) return prev;
        let matched = false;
        const next = prev.map((s) => {
          if (s.id === updatedSlot.id || s.slotCode === updatedSlot.slotCode) {
            matched = true;
            return { ...s, ...updatedSlot };
          }
          return s;
        });
        return matched ? next : prev;
      });
    });
    return () => unsub();
  }, []);

  // Match the selected 2D/3D map slot onto the exact backend SlotCode (e.g. G-A01 vs A01)
  useEffect(() => {
    if (!selectedSlotCode) return;
    const match =
      slots.find((s) => slotCodeMatchesTarget(s.slotCode, selectedSlotCode, currentFloor)) ??
      slots.find((s) => slotCodeMatchesTarget(s.slotCode, selectedSlotCode, null));
    if (match) {
      setSlotCodeInput(match.slotCode);
      const st = normalizeSlotStatus(match.status);
      const isAvail = st === 'available';
      setOccupiedInput(isAvail);
      setDistanceCm(isAvail ? 38.5 : 220);
      return;
    }
    if (slots.length === 0) {
      setSlotCodeInput(selectedSlotCode);
    } else if (!slots.some((s) => s.slotCode === slotCodeInput)) {
      setSlotCodeInput(slots[0].slotCode);
    }
  }, [selectedSlotCode, currentFloor, slots, slotCodeInput]);

  // Auto-default first available/occupied slot if input is empty or missing from the active <select> options
  useEffect(() => {
    if (slots.length > 0 && (!slotCodeInput || !slots.some((s) => s.slotCode === slotCodeInput))) {
      setSlotCodeInput(slots[0].slotCode);
    }
  }, [slots, slotCodeInput]);

  // Client-side interval fallback when Staff toggles Auto-Sim (Backend /auto-simulate requires Admin/Manager)
  useEffect(() => {
    if (!clientAutoSimActive || !isStaffOnly) return;
    const ms = Math.max(2, Math.min(60, autoIntervalSec)) * 1000;
    const timer = window.setInterval(async () => {
      if (document.hidden) return;
      try {
        await sensorService.simulateBatch({
          lotCode: lotCode || undefined,
          lotId: lotId || undefined,
          count: 1,
          occupied: null,
        });
        const [feedData, slotList] = await Promise.all([
          sensorService.getTelemetryFeed(lotCode || lotKey, 20).catch(() => []),
          ParkingSpotService.getSlots(null, lotCode || lotKey).catch(() => []),
        ]);
        setFeed(feedData);
        if (slotList.length > 0) setSlots(slotList);
        onLotDataUpdated?.();
      } catch {
        // Keep interval alive silently on transient errors
      }
    }, ms);
    return () => window.clearInterval(timer);
  }, [clientAutoSimActive, isStaffOnly, autoIntervalSec, lotCode, lotId, lotKey, onLotDataUpdated]);

  const sortedSlots = useMemo(() => {
    return [...slots].sort((a, b) => a.slotCode.localeCompare(b.slotCode));
  }, [slots]);

  const handleToggleOccupied = (occ: boolean) => {
    setOccupiedInput(occ);
    setDistanceCm(occ ? 38.5 : 220);
  };

  const handleDistanceChange = (val: number) => {
    const clamped = Number.isFinite(val) ? Math.max(5, Math.min(400, val)) : 100;
    setDistanceCm(clamped);
    setOccupiedInput(clamped < 100);
  };

  const handleSimulateSingle = async (overrideOccupied?: boolean) => {
    const targetCode = slotCodeInput.trim().toUpperCase();
    if (!targetCode) {
      toast.warning('Vui lòng chọn hoặc nhập mã ô đỗ.');
      return;
    }

    const effectiveOccupied = overrideOccupied !== undefined ? overrideOccupied : occupiedInput;
    const effectiveDistance =
      overrideOccupied !== undefined ? (overrideOccupied ? 38.5 : 220) : distanceCm;

    setSubmitting(true);
    try {
      const trimmedPlate = plateNumber.trim();
      const result =
        trimmedPlate && effectiveOccupied
          ? await sensorService.simulateSingle({
              slotCode: targetCode,
              occupied: effectiveOccupied,
              lotCode: lotCode || undefined,
              lotId: lotId || undefined,
              distanceCm: effectiveDistance,
              batteryPercent,
              plateNumber: trimmedPlate,
            })
          : await sensorService.ingestTelemetry({
              slotCode: targetCode,
              lotCode: lotCode || undefined,
              lotId: lotId || undefined,
              sensorId: `SNS-${targetCode}`,
              occupied: effectiveOccupied,
              distanceCm: effectiveDistance,
              batteryPercent,
              publishToBroker: true,
            });

      if (result) {
        setLastOutcome(result);
        if (result.applied) {
          toast.success(
            `IoT ${targetCode}: ${effectiveOccupied ? 'Có xe' : 'Trống'} (${effectiveDistance.toFixed(0)}cm)`
          );
        } else if (result.guarded) {
          toast.warning(`Guard bảo vệ ô ${targetCode}: ${result.reason}`);
        } else {
          toast.info(`Ô ${targetCode}: ${result.reason}`);
        }
      }
      await refreshAll();
      onLotDataUpdated?.();
    } catch (err: any) {
      toast.error(err?.message || 'Không thể gửi tín hiệu cảm biến IoT.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulateBatch = async () => {
    setSubmitting(true);
    try {
      const occupied =
        batchMode === 'occupy' ? true : batchMode === 'release' ? false : null;
      const floorNumber =
        batchFloorScope === 'current' && currentFloor !== null ? currentFloor : null;

      const result = await sensorService.simulateBatch({
        lotCode: lotCode || undefined,
        lotId: lotId || undefined,
        floorNumber,
        count: batchCount,
        occupied,
      });

      if (result) {
        toast.success(
          `Đã giả lập IoT hàng loạt ${result.simulatedCount}/${result.requestedCount} ô hợp lệ (${result.lotCode}).`
        );
      }
      await refreshAll();
      onLotDataUpdated?.();
    } catch (err: any) {
      toast.error(err?.message || 'Không thể chạy giả lập hàng loạt.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleAutoSim = async () => {
    const nextEnabled = isStaffOnly
      ? !clientAutoSimActive
      : !(status?.autoSimulationEnabled ?? false);

    if (isStaffOnly) {
      setClientAutoSimActive(nextEnabled);
      toast.info(
        nextEnabled
          ? `Đã bật tự động giả lập cảm biến cho bãi ${lotName} (${autoIntervalSec}s/lần).`
          : 'Đã tắt tự động giả lập cảm biến.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const updated = await sensorService.configureAutoSimulation({
        enabled: nextEnabled,
        intervalSeconds: autoIntervalSec,
        lotCode: lotCode || undefined,
        lotId: lotId || undefined,
      });
      if (updated) {
        setStatus(updated);
        toast.success(
          updated.autoSimulationEnabled
            ? `Đã bật Auto-Simulation (${updated.autoSimulationIntervalSeconds}s)`
            : 'Đã tắt Auto-Simulation'
        );
      }
    } catch (err: any) {
      toast.error(err?.message || 'Không thể thay đổi trạng thái Auto-Simulation.');
    } finally {
      setSubmitting(false);
    }
  };

  const effectiveAutoEnabled = isStaffOnly
    ? clientAutoSimActive
    : Boolean(status?.autoSimulationEnabled);

  return (
    <aside
      aria-label="Bảng điều khiển giả lập cảm biến IoT"
      className="absolute top-2 left-2 sm:left-4 z-30 w-[calc(100vw-1rem)] sm:w-[370px] max-h-[calc(100%-1rem)] flex flex-col rounded-2xl bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-main)] shadow-2xl overflow-hidden text-xs select-auto"
      data-lenis-prevent
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 bg-[var(--bg-surface-2)] border-b border-[var(--border-main)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">
            <Cpu size={15} />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-[var(--text-main)] truncate">Giả lập Cảm biến IoT</div>
            <div className="text-[11px] text-[var(--text-muted)] truncate">{lotName || lotCode}</div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={loadingStatus}
            title="Làm mới trạng thái MQTT & Telemetry"
            aria-label="Làm mới trạng thái IoT"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
          >
            <RefreshCw size={14} className={loadingStatus ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Đóng bảng giả lập IoT"
            aria-label="Đóng bảng giả lập IoT"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* EMQX Broker Status Banner */}
      <div className="px-3.5 py-2 border-b border-[var(--border-main)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          {status?.isConnected ? (
            <>
              <Wifi size={13} className="text-emerald-500 shrink-0" />
              <span className="font-semibold text-emerald-600 dark:text-emerald-400 truncate">
                EMQX MQTT Online ({status.brokerHost}:{status.brokerPort})
              </span>
            </>
          ) : (
            <>
              <WifiOff size={13} className="text-amber-500 shrink-0" />
              <span className="font-semibold text-amber-600 dark:text-amber-400 truncate">
                Chế độ Fallback API (EMQX Offline)
              </span>
            </>
          )}
        </div>
        <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-main)] font-semibold text-[var(--text-muted)] shrink-0">
          {status?.messagesProcessed ?? 0} gói
        </span>
      </div>

      {/* Navigation Tabs */}
      <div className="px-3 pt-2 pb-1 border-b border-[var(--border-main)] grid grid-cols-3 gap-1 shrink-0 bg-[var(--bg-surface)]">
        <button
          type="button"
          onClick={() => setActiveTab('single')}
          className={`py-1.5 px-2 rounded-lg font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            activeTab === 'single'
              ? 'bg-[var(--primary)] text-[var(--on-primary)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface-2)]'
          }`}
        >
          <Radio size={13} />
          <span>Cảm biến đơn</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('batch')}
          className={`py-1.5 px-2 rounded-lg font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            activeTab === 'batch'
              ? 'bg-[var(--primary)] text-[var(--on-primary)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface-2)]'
          }`}
        >
          <Layers size={13} />
          <span>Hàng loạt</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('feed')}
          className={`py-1.5 px-2 rounded-lg font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            activeTab === 'feed'
              ? 'bg-[var(--primary)] text-[var(--on-primary)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface-2)]'
          }`}
        >
          <Activity size={13} />
          <span>Telemetry</span>
        </button>
      </div>

      {/* Body */}
      <div className="p-3.5 overflow-y-auto flex-1 space-y-3">
        {activeTab === 'single' && (
          <div className="space-y-3">
            <div>
              <label htmlFor="iot-slot-select" className="block font-semibold text-[var(--text-main)] mb-1">
                Ô đỗ mục tiêu (click trên map hoặc chọn)
              </label>
              <div className="flex gap-1.5">
                {sortedSlots.length > 0 ? (
                  <select
                    id="iot-slot-select"
                    value={slotCodeInput}
                    onChange={(e) => setSlotCodeInput(e.target.value)}
                    className="flex-1 h-8.5 px-2 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-main)] font-semibold focus:outline-none focus:border-[var(--primary)]"
                  >
                    {sortedSlots.map((s) => {
                      const norm = normalizeSlotStatus(s.status);
                      const label =
                        norm === 'available'
                          ? 'Trống'
                          : norm === 'occupied'
                            ? 'Có xe'
                            : norm === 'reserved'
                              ? 'Đặt trước'
                              : 'Vô hiệu';
                      return (
                        <option key={s.id} value={s.slotCode}>
                          {s.slotCode} ({label})
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <input
                    id="iot-slot-select"
                    type="text"
                    value={slotCodeInput}
                    onChange={(e) => setSlotCodeInput(e.target.value.toUpperCase())}
                    placeholder="VD: G-A01 hoặc A01"
                    className="flex-1 h-8.5 px-2.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-main)] font-semibold uppercase focus:outline-none focus:border-[var(--primary)]"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleToggleOccupied(true)}
                className={`py-2 px-2.5 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  occupiedInput
                    ? 'bg-red-500/15 border-red-500 text-red-600 dark:text-red-400'
                    : 'bg-[var(--bg-surface-2)] border-[var(--border-main)] text-[var(--text-muted)]'
                }`}
              >
                <Car size={14} />
                <span>Có xe (38.5cm)</span>
              </button>
              <button
                type="button"
                onClick={() => handleToggleOccupied(false)}
                className={`py-2 px-2.5 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  !occupiedInput
                    ? 'bg-emerald-500/15 border-emerald-500 text-emerald-600 dark:text-emerald-400'
                    : 'bg-[var(--bg-surface-2)] border-[var(--border-main)] text-[var(--text-muted)]'
                }`}
              >
                <CheckCircle2 size={14} />
                <span>Trống (220cm)</span>
              </button>
            </div>

            <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="iot-distance-range" className="font-semibold text-[var(--text-main)]">
                  Khoảng cách siêu âm
                </label>
                <span className="font-sans tabular-nums font-bold text-[var(--primary)]">
                  {distanceCm.toFixed(1)} cm ({distanceCm < 100 ? 'Có xe' : 'Trống'})
                </span>
              </div>
              <input
                id="iot-distance-range"
                type="range"
                min={10}
                max={300}
                step={0.5}
                value={distanceCm}
                onChange={(e) => handleDistanceChange(Number(e.target.value))}
                className="w-full accent-[var(--primary)] cursor-pointer"
              />
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label htmlFor="iot-battery" className="block text-[11px] text-[var(--text-muted)] mb-0.5">
                    Pin cảm biến (%)
                  </label>
                  <input
                    id="iot-battery"
                    type="number"
                    min={1}
                    max={100}
                    value={batteryPercent}
                    onChange={(e) => setBatteryPercent(Math.max(1, Math.min(100, Number(e.target.value) || 95)))}
                    className="w-full h-7.5 px-2 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-main)] font-semibold"
                  />
                </div>
                <div>
                  <label htmlFor="iot-plate-opt" className="block text-[11px] text-[var(--text-muted)] mb-0.5">
                    Biển số (tùy chọn)
                  </label>
                  <input
                    id="iot-plate-opt"
                    type="text"
                    value={plateNumber}
                    onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                    placeholder="VD: 51K-888.99"
                    className="w-full h-7.5 px-2 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-main)] font-semibold uppercase"
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={submitting || !slotCodeInput.trim()}
              onClick={() => void handleSimulateSingle()}
              className="w-full py-2.5 px-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50 cursor-pointer transition-colors"
            >
              <Radio size={14} />
              <span>{submitting ? 'Đang phát tín hiệu...' : 'Phát tín hiệu cảm biến'}</span>
            </button>

            {lastOutcome && (
              <div
                role="status"
                className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                  lastOutcome.guarded
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                <div className="font-bold flex items-center gap-1.5">
                  {lastOutcome.guarded ? <ShieldAlert size={13} /> : <CheckCircle2 size={13} />}
                  <span>
                    Kết quả: {lastOutcome.reason} ({lastOutcome.payload.slotCode})
                  </span>
                </div>
                <div className="font-sans text-[10px] opacity-85 break-all">
                  Topic: {lastOutcome.topic}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'batch' && (
          <div className="space-y-3">
            <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-2.5">
              <div className="font-bold text-[var(--text-main)]">Giả lập hàng loạt (Demo nhảy màu 2D/3D)</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="iot-batch-count" className="block text-[11px] text-[var(--text-muted)] mb-0.5">
                    Số lượng ô (1–50)
                  </label>
                  <input
                    id="iot-batch-count"
                    type="number"
                    min={1}
                    max={50}
                    value={batchCount}
                    onChange={(e) => setBatchCount(Math.max(1, Math.min(50, Number(e.target.value) || 5)))}
                    className="w-full h-8 px-2 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-main)] font-bold"
                  />
                </div>
                <div>
                  <label htmlFor="iot-batch-scope" className="block text-[11px] text-[var(--text-muted)] mb-0.5">
                    Phạm vi
                  </label>
                  <select
                    id="iot-batch-scope"
                    value={batchFloorScope}
                    onChange={(e) => setBatchFloorScope(e.target.value as 'all' | 'current')}
                    className="w-full h-8 px-2 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-main)] font-semibold"
                  >
                    <option value="all">Toàn bãi</option>
                    {currentFloor !== null && <option value="current">Tầng đang xem ({currentFloor})</option>}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'toggle', label: 'Đảo ngẫu nhiên' },
                    { id: 'occupy', label: 'Lấp đầy chỗ' },
                    { id: 'release', label: 'Giải phóng' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBatchMode(opt.id)}
                    className={`py-1.5 px-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                      batchMode === opt.id
                        ? 'bg-[var(--primary-soft)] border-[var(--primary)] text-[var(--primary)]'
                        : 'bg-[var(--bg-surface)] border-[var(--border-main)] text-[var(--text-muted)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSimulateBatch()}
                className="w-full py-2 px-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Layers size={14} />
                <span>{submitting ? 'Đang chạy batch...' : `Giả lập ${batchCount} ô ngay`}</span>
              </button>
            </div>

            <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-[var(--text-main)]">Tự động giả lập định kỳ</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    effectiveAutoEnabled
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
                  }`}
                >
                  {effectiveAutoEnabled ? 'Đang chạy' : 'Đang tắt'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="iot-auto-interval" className="text-[11px] text-[var(--text-muted)] shrink-0">
                  Chu kỳ (giây):
                </label>
                <input
                  id="iot-auto-interval"
                  type="number"
                  min={2}
                  max={60}
                  value={autoIntervalSec}
                  onChange={(e) => setAutoIntervalSec(Math.max(2, Math.min(60, Number(e.target.value) || 5)))}
                  className="w-16 h-8 px-2 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-main)] font-bold"
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleToggleAutoSim()}
                  className={`flex-1 h-8 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    effectiveAutoEnabled
                      ? 'bg-red-500 hover:bg-red-600 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  {effectiveAutoEnabled ? (
                    <>
                      <Square size={12} />
                      <span>Dừng tự động</span>
                    </>
                  ) : (
                    <>
                      <Play size={12} />
                      <span>Bật tự động</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'feed' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[var(--text-main)]">
                Nhật ký Telemetry gần nhất ({feed.length})
              </span>
              <button
                type="button"
                onClick={() => void refreshAll()}
                className="text-[11px] font-semibold text-[var(--primary)] hover:underline cursor-pointer"
              >
                Tải lại
              </button>
            </div>
            {feed.length === 0 ? (
              <div className="p-4 text-center rounded-xl border border-dashed border-[var(--border-main)] text-[var(--text-muted)]">
                Chưa có bản tin Telemetry nào được ghi nhận.
              </div>
            ) : (
              <ul className="space-y-1.5">
                {feed.map((ev) => (
                  <li
                    key={ev.eventId}
                    className="p-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-bold text-[var(--text-main)] flex items-center gap-1.5">
                        <span>{ev.slotCode}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-main)] text-[var(--text-muted)]">
                          {ev.source}
                        </span>
                        <span
                          className={`text-[10px] font-bold ${
                            ev.occupied ? 'text-red-500' : 'text-emerald-500'
                          }`}
                        >
                          {ev.occupancyLabel}
                        </span>
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {ev.sensorId} · {ev.distanceCm != null ? `${ev.distanceCm}cm` : '--'} · Pin{' '}
                        {ev.batteryPercent ?? '--'}% · {ev.reason}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        ev.applied
                          ? 'bg-emerald-500/15 text-emerald-600'
                          : ev.guarded
                            ? 'bg-amber-500/15 text-amber-600'
                            : 'bg-slate-500/15 text-slate-500'
                      }`}
                    >
                      {ev.applied ? 'APPLIED' : ev.guarded ? 'GUARDED' : 'NO-OP'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

export default IoTSimulatorPanel;
