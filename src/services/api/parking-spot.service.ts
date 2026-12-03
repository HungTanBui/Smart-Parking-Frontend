import { parkingApiClient } from './apiClient';

export interface ParkingSlotApiDto {
  id: string;
  slotCode: string;
  lotId?: string;
  floorId: string;
  zoneId: string;
  zoneCode: string;
  zoneName: string;
  slotNumber: number;
  status: number | string; // 0: Available, 1: Reserved, 2: Occupied, 3: Maintenance, 4: Unavailable (or string enum)
  slotType: number | string;
  isNearElevator: boolean;
  positionX: number;
  positionY: number;
  positionZ: number;
  rotationY: number;
  row?: number | null;
  col?: number | null;
  orientation?: string | null;
  width?: number;
  height?: number;
  pendingStatus?: number | string | null;
  pendingStatusReason?: string | null;
  sensorId?: string | null;
  cameraId?: string | null;
  physicalRow?: string | null;
  /** Only staff routes still return the plate; public slot DTOs and SignalR events omit it. */
  currentPlateNumber?: string | null;
  /** Also carried by SignalR SlotStatusChanged, used to ignore events of other lots. */
  parkingLotId?: string | null;
  isPenaltyZone?: boolean;
  isPenaltySlot?: boolean;
  lastStatusChangedAt: string;
}

export type SlotStatusType = 'available' | 'reserved' | 'occupied' | 'maintenance' | 'unavailable';
export type SlotTypeFormat = 'car' | 'ev';

export const STATUS_ENUM_TO_STRING: Record<number | string, SlotStatusType> = {
  0: 'available',
  1: 'reserved',
  2: 'occupied',
  3: 'maintenance',
  4: 'unavailable',
  Available: 'available',
  available: 'available',
  Reserved: 'reserved',
  reserved: 'reserved',
  Occupied: 'occupied',
  occupied: 'occupied',
  Maintenance: 'maintenance',
  maintenance: 'maintenance',
  Unavailable: 'unavailable',
  unavailable: 'unavailable',
};

const SLOT_TYPE_TO_STRING: Record<number | string, SlotTypeFormat> = {
  0: 'car',
  3: 'ev',
  Standard: 'car',
  standard: 'car',
  EV: 'ev',
  ev: 'ev',
};

export function normalizeSlotStatus(status: number | string | undefined | null): SlotStatusType {
  if (status === undefined || status === null) return 'available';
  if (typeof status === 'number' || typeof status === 'string') {
    return STATUS_ENUM_TO_STRING[status] || (typeof status === 'string' ? STATUS_ENUM_TO_STRING[status.toLowerCase()] : undefined) || 'available';
  }
  return 'available';
}

export function normalizeSlotType(type: number | string | undefined | null): SlotTypeFormat {
  if (type === undefined || type === null) return 'car';
  if (typeof type === 'number' || typeof type === 'string') {
    return SLOT_TYPE_TO_STRING[type] || (typeof type === 'string' ? SLOT_TYPE_TO_STRING[type.toLowerCase()] : undefined) || 'car';
  }
  return 'car';
}

const PARKING_API_URL = import.meta.env.VITE_PARKING_API_URL || 'http://localhost:5002/api/v1';

export interface ParkingFloorSummaryDto {
  floorNumber: number;
  name: string;
  totalSlots: number;
  availableSlots: number;
}

export interface ParkingFacilityInfoDto {
  id: string;
  code: string;
  name: string;
  address: string;
  totalFloors: number;
  totalCapacity: number;
  availableSlots: number;
  occupiedSlots: number;
  reservedSlots: number;
  maintenanceSlots: number;
  unavailableSlots?: number;
  width: number;
  depth: number;
  floorHeight: number;
  floors: ParkingFloorSummaryDto[];
  imageUrl?: string;
  rating?: number;
  reviewCount?: number;
}

const FACILITY_CACHE_TTL_MS = import.meta.env.MODE === 'test' ? 0 : 15_000;

export class ParkingSpotService {
  private static inFlightFacilityRequests = new Map<string, Promise<ParkingFacilityInfoDto | null>>();
  private static inFlightBatchRequests = new Map<string, Promise<Record<string, ParkingFacilityInfoDto>>>();
  private static facilityCache = new Map<string, { data: ParkingFacilityInfoDto; cachedAt: number }>();

  /** Xóa cache tạm thời của facility-info (dùng khi có cập nhật cưỡng bức hoặc kiểm thử). */
  static clearFacilityCache(lotId?: string): void {
    if (!lotId) {
      this.facilityCache.clear();
      return;
    }
    this.facilityCache.delete(lotId.trim().toLowerCase());
  }

  private static cacheFacilityInfo(requestedKey: string, info: ParkingFacilityInfoDto): void {
    if (FACILITY_CACHE_TTL_MS <= 0) return;
    const entry = { data: info, cachedAt: Date.now() };
    if (requestedKey) this.facilityCache.set(requestedKey, entry);
    if (info.code) this.facilityCache.set(info.code.trim().toLowerCase(), entry);
    if (info.id) this.facilityCache.set(info.id.trim().toLowerCase(), entry);
  }

  static async getSlots(floorNumber?: number | null, lotId?: string | null): Promise<ParkingSlotApiDto[]> {
    try {
      let endpoint: string;
      if (lotId) {
        const params = new URLSearchParams();
        if (floorNumber !== undefined && floorNumber !== null) {
          params.append('floor', floorNumber.toString());
        }
        params.append('lotId', lotId);
        endpoint = `/slots?${params.toString()}`;
      } else if (floorNumber !== undefined && floorNumber !== null) {
        endpoint = `/slots/floor-number/${floorNumber}`;
      } else {
        endpoint = '/slots';
      }
      // Goes through the API client so signed-in staff send their token; the backend only returns plate numbers to them.
      const res = await parkingApiClient.get<ParkingSlotApiDto[]>(endpoint);
      return res.data || [];
    } catch (err) {
      console.warn('[ParkingSpotService] Lỗi khi tải dữ liệu từ Parking API:', err);
      return [];
    }
  }

  static async getFacilityInfo(
    lotId?: string | null,
    options?: { bypassCache?: boolean }
  ): Promise<ParkingFacilityInfoDto | null> {
    const key = (lotId ?? '').trim().toLowerCase();
    if (!options?.bypassCache && FACILITY_CACHE_TTL_MS > 0) {
      const cached = this.facilityCache.get(key);
      if (cached && Date.now() - cached.cachedAt < FACILITY_CACHE_TTL_MS) {
        return cached.data;
      }
    }

    const existing = this.inFlightFacilityRequests.get(key);
    if (existing) {
      return existing;
    }

    const pending = (async () => {
      try {
        const qs = lotId ? `?lotId=${encodeURIComponent(lotId)}` : '';
        const url = `${PARKING_API_URL}/slots/facility-info${qs}`;
        const res = await fetch(url);
        if (!res.ok) return null;
        const json = await res.json();
        const data: ParkingFacilityInfoDto | null = json.data || null;
        if (data) {
          this.cacheFacilityInfo(key, data);
        }
        return data;
      } catch (err) {
        console.warn('[ParkingSpotService] Lỗi khi tải thông tin bãi đỗ xe:', err);
        return null;
      }
    })().finally(() => {
      this.inFlightFacilityRequests.delete(key);
    });

    this.inFlightFacilityRequests.set(key, pending);
    return pending;
  }

  /** Tải thông tin tổng quan cho nhiều bãi đỗ xe trong 1 request gộp, tự fallback nếu cần. */
  static async getBatchFacilityInfo(
    lotIds: string[],
    options?: { bypassCache?: boolean }
  ): Promise<Record<string, ParkingFacilityInfoDto>> {
    const normalizedKeys: string[] = [];
    const seen = new Set<string>();
    for (const id of lotIds) {
      const trimmed = (id ?? '').trim();
      const lower = trimmed.toLowerCase();
      if (lower && !seen.has(lower)) {
        seen.add(lower);
        normalizedKeys.push(trimmed);
      }
    }
    if (normalizedKeys.length === 0) return {};

    const result: Record<string, ParkingFacilityInfoDto> = {};
    const missing: string[] = [];

    if (!options?.bypassCache && FACILITY_CACHE_TTL_MS > 0) {
      const now = Date.now();
      for (const raw of normalizedKeys) {
        const cached = this.facilityCache.get(raw.toLowerCase());
        if (cached && now - cached.cachedAt < FACILITY_CACHE_TTL_MS) {
          result[raw] = cached.data;
        } else {
          missing.push(raw);
        }
      }
    } else {
      missing.push(...normalizedKeys);
    }

    if (missing.length === 0) return result;

    const batchKey = `${options?.bypassCache ? 'fresh:' : ''}${missing.map((m) => m.toLowerCase()).sort().join(',')}`;
    let pending = this.inFlightBatchRequests.get(batchKey);
    if (!pending) {
      pending = (async () => {
        const fetchedMap: Record<string, ParkingFacilityInfoDto> = {};
        try {
          const url = `${PARKING_API_URL}/slots/facility-info/batch?lotIds=${encodeURIComponent(missing.join(','))}`;
          const res = await fetch(url);
          if (res.ok) {
            const json = await res.json();
            const list: ParkingFacilityInfoDto[] = Array.isArray(json?.data) ? json.data : [];
            const byLookup = new Map<string, ParkingFacilityInfoDto>();
            for (const item of list) {
              if (!item) continue;
              if (item.id) byLookup.set(item.id.trim().toLowerCase(), item);
              if (item.code) {
                const codeKey = item.code.trim().toLowerCase();
                byLookup.set(codeKey, item);
                if (codeKey === 'bai-xe-nguyen-hue') {
                  byLookup.set('lot-central', item);
                  byLookup.set('central', item);
                }
              }
            }
            for (const reqKey of missing) {
              const matched = byLookup.get(reqKey.toLowerCase());
              if (matched) {
                this.cacheFacilityInfo(reqKey.toLowerCase(), matched);
                fetchedMap[reqKey] = matched;
              }
            }
            return fetchedMap;
          }
        } catch (err) {
          console.warn('[ParkingSpotService] Batch facility-info unavailable, falling back:', err);
        }

        const fallbackResults = await Promise.allSettled(
          missing.map(async (id) => [id, await this.getFacilityInfo(id, options)] as const)
        );
        for (const entry of fallbackResults) {
          if (entry.status === 'fulfilled' && entry.value[1]) {
            fetchedMap[entry.value[0]] = entry.value[1];
          }
        }
        return fetchedMap;
      })().finally(() => {
        this.inFlightBatchRequests.delete(batchKey);
      });
      this.inFlightBatchRequests.set(batchKey, pending);
    }

    const fetched = await pending;
    return { ...result, ...fetched };
  }

  static async updateSlotStatus(
    slotCode: string,
    status: number | string,
    plateNumber?: string,
    options?: {
      lotId?: string;
      reason?: string;
    }
  ) {
    let endpoint = `/slots/${slotCode}/status`;
    if (options?.lotId) {
      endpoint += `?lotId=${encodeURIComponent(options.lotId)}`;
    }
    const body: Record<string, unknown> = { status, plateNumber };
    if (options?.reason !== undefined) body.reason = options.reason;

    // Authenticated client (token + refresh); errors propagate so the caller can tell the user.
    return parkingApiClient.patch<unknown>(endpoint, body);
  }
}
