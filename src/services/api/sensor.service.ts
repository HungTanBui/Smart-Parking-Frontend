import { parkingApiClient } from './apiClient';
import type { ParkingSlotApiDto } from './parking-spot.service';

export interface MqttSensorStatusDto {
  enabled: boolean;
  isConnected: boolean;
  brokerHost: string;
  brokerPort: number;
  topicFilter: string;
  autoSimulationEnabled: boolean;
  autoSimulationIntervalSeconds: number;
  autoSimulationLotCode?: string | null;
  messagesProcessed: number;
  lastMessageAtUtc?: string | null;
  lastError?: string | null;
  isSubscribed: boolean;
  subscribedTopicFilters?: string[] | null;
}

export interface SensorTelemetryPayloadDto {
  sensorId: string;
  lotCode?: string | null;
  lotId?: string | null;
  slotCode: string;
  occupied: boolean;
  distanceCm?: number | null;
  batteryPercent?: number | null;
  plateNumber?: string | null;
  timestamp: string;
}

export interface SensorSimulationResultDto {
  publishedToBroker: boolean;
  applied: boolean;
  guarded: boolean;
  reason: string;
  topic: string;
  payload: SensorTelemetryPayloadDto;
  slot?: ParkingSlotApiDto | null;
}

export interface SensorBatchSimulationResultDto {
  lotCode: string;
  requestedCount: number;
  simulatedCount: number;
  results: SensorSimulationResultDto[];
}

export interface SensorTelemetryEventLogDto {
  eventId: string;
  receivedAtUtc: string;
  source: string;
  topic: string;
  sensorId: string;
  lotCode?: string | null;
  lotId?: string | null;
  slotCode: string;
  occupied: boolean;
  occupancyLabel: string;
  distanceCm?: number | null;
  batteryPercent?: number | null;
  applied: boolean;
  guarded: boolean;
  reason: string;
}

export interface SimulateSensorRequest {
  slotCode: string;
  occupied: boolean;
  lotCode?: string | null;
  lotId?: string | null;
  distanceCm?: number | null;
  batteryPercent?: number | null;
  plateNumber?: string | null;
}

export interface IngestSensorTelemetryRequest {
  slotCode: string;
  lotCode?: string | null;
  lotId?: string | null;
  sensorId?: string | null;
  occupied?: boolean | null;
  status?: string | null;
  distanceCm?: number | null;
  batteryPercent?: number | null;
  publishToBroker?: boolean;
}

export interface SimulateSensorBatchRequest {
  lotCode?: string | null;
  lotId?: string | null;
  floorNumber?: number | null;
  count?: number;
  occupied?: boolean | null;
}

export interface ConfigureAutoSimulationRequest {
  enabled: boolean;
  intervalSeconds?: number | null;
  lotCode?: string | null;
  lotId?: string | null;
}

export const sensorService = {
  /**
   * Fetches the current EMQX MQTT broker status and background auto-simulation settings.
   */
  async getStatus(lotIdOrCode?: string | null): Promise<MqttSensorStatusDto | null> {
    const qs = lotIdOrCode ? `?lotIdOrCode=${encodeURIComponent(lotIdOrCode)}` : '';
    const res = await parkingApiClient.get<MqttSensorStatusDto>(`/sensors/status${qs}`);
    return res.data ?? null;
  },

  /**
   * Fetches recent IoT sensor telemetry events received via MQTT or API.
   */
  async getTelemetryFeed(lotIdOrCode?: string | null, limit = 20): Promise<SensorTelemetryEventLogDto[]> {
    const params = new URLSearchParams();
    if (lotIdOrCode) params.set('lotIdOrCode', lotIdOrCode);
    params.set('limit', String(Math.max(1, Math.min(50, limit))));
    const res = await parkingApiClient.get<SensorTelemetryEventLogDto[]>(
      `/sensors/telemetry?${params.toString()}`
    );
    return res.data ?? [];
  },

  /**
   * Ingests a multi-format IoT sensor telemetry signal ("Có xe"/"Trống", boolean, or ultrasonic distance).
   */
  async ingestTelemetry(payload: IngestSensorTelemetryRequest): Promise<SensorSimulationResultDto | null> {
    const res = await parkingApiClient.post<SensorSimulationResultDto>('/sensors/telemetry', payload);
    return res.data ?? null;
  },

  /**
   * Simulates a single slot occupancy signal via EMQX MQTT & guarded telemetry processing.
   */
  async simulateSingle(payload: SimulateSensorRequest): Promise<SensorSimulationResultDto | null> {
    const res = await parkingApiClient.post<SensorSimulationResultDto>('/sensors/simulate', payload);
    return res.data ?? null;
  },

  /**
   * Batch-simulates up to 50 unguarded slots in a lot or floor to demonstrate real-time SignalR & surge pricing.
   */
  async simulateBatch(payload: SimulateSensorBatchRequest): Promise<SensorBatchSimulationResultDto | null> {
    const res = await parkingApiClient.post<SensorBatchSimulationResultDto>('/sensors/simulate-batch', payload);
    return res.data ?? null;
  },

  /**
   * Enables or disables periodic background sensor simulation (Admin/Manager).
   */
  async configureAutoSimulation(payload: ConfigureAutoSimulationRequest): Promise<MqttSensorStatusDto | null> {
    const res = await parkingApiClient.post<MqttSensorStatusDto>('/sensors/auto-simulate', payload);
    return res.data ?? null;
  },
};
