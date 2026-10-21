import { createApiClient } from './apiClient';
import type {
  BulkSlotsResult,
  BulkSlotsValues,
  FloorFormValues,
  LotFloor,
  LotFormValues,
  LotListQuery,
  LotPricing,
  LotSlot,
  LotStatus,
  LotZone,
  ManagedParkingLot,
  PagedResult,
  PricingFormValues,
  SlotFormValues,
  ZoneFormValues,
} from '@/domain/entities/parking-lot-management.entity';

// GET /api/v1/parking-lots (Tìm kiếm bãi gần nhất GPS) — phần tìm bãi cho KHÁCH, làm ở task riêng
export class ParkingLotService {
  static async getNearbyLots(params?: { lat?: number; lng?: number; query?: string }) {
    // TODO: Implement GET /api/v1/parking-lots
    return [];
  }

  static async getLotById(lotId: string) {
    // TODO: Implement GET /api/v1/parking-lots/{lotId}
    return null;
  }
}

// ── Quản lý bãi đỗ (Admin / Manager) ────────────────────────────────────
// Gọi thẳng Parking service qua VITE_PARKING_API_URL (giống parking-spot.service), hợp đồng API:
// PARKING_LOT_API_CONTRACT.md. Lỗi ném ApiError (message tiếng Việt + errors theo từng trường).

const PARKING_API_URL = import.meta.env.VITE_PARKING_API_URL || 'http://localhost:5002/api/v1';
const parkingApi = createApiClient(PARKING_API_URL);

const LOTS = '/parking-lots';
const lotUrl = (lotId: string) => `${LOTS}/${encodeURIComponent(lotId)}`;

const unwrap = <T>(response: { data?: T }): T => response.data as T;

/** Bỏ khoảng trắng đầu/cuối; chuỗi rỗng → null (backend hiểu là không nhập). */
const blankToNull = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

export const toLotRequestBody = (values: LotFormValues, includeCode: boolean) => ({
  ...(includeCode ? { code: blankToNull(values.code) } : {}),
  name: values.name.trim(),
  address: values.address.trim(),
  description: blankToNull(values.description),
  latitude: values.latitude,
  longitude: values.longitude,
  entranceLatitude: values.entranceLatitude ?? null,
  entranceLongitude: values.entranceLongitude ?? null,
  is24Hours: values.is24Hours,
  openTime: values.is24Hours ? null : blankToNull(values.openTime),
  closeTime: values.is24Hours ? null : blankToNull(values.closeTime),
  contactPhone: blankToNull(values.contactPhone),
  heightLimitMeters: values.heightLimitMeters ?? null,
  isCovered: values.isCovered,
  amenities: values.amenities,
  searchRadiusMeters: values.searchRadiusMeters ?? null,
  supportedVehicleTypes: ['Car'],
});

export const buildLotListQuery = (query: LotListQuery = {}): string => {
  const params = new URLSearchParams();
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.status) params.set('status', query.status);
  if (query.includeInactive) params.set('includeInactive', 'true');
  params.set('page', String(query.page ?? 1));
  params.set('pageSize', String(query.pageSize ?? 20));
  return `?${params.toString()}`;
};

export const parkingLotAdminService = {
  // ── Bãi đỗ ──
  async getLots(query: LotListQuery = {}): Promise<PagedResult<ManagedParkingLot>> {
    return unwrap(await parkingApi.get<PagedResult<ManagedParkingLot>>(`${LOTS}${buildLotListQuery(query)}`));
  },

  async getLot(lotId: string): Promise<ManagedParkingLot> {
    return unwrap(await parkingApi.get<ManagedParkingLot>(lotUrl(lotId)));
  },

  async createLot(values: LotFormValues): Promise<ManagedParkingLot> {
    return unwrap(await parkingApi.post<ManagedParkingLot>(LOTS, toLotRequestBody(values, true)));
  },

  async updateLot(lotId: string, values: LotFormValues): Promise<ManagedParkingLot> {
    return unwrap(await parkingApi.put<ManagedParkingLot>(lotUrl(lotId), toLotRequestBody(values, false)));
  },

  async changeStatus(lotId: string, status: LotStatus, reason?: string | null): Promise<ManagedParkingLot> {
    return unwrap(await parkingApi.patch<ManagedParkingLot>(`${lotUrl(lotId)}/status`, { status, reason: blankToNull(reason) }));
  },

  async deactivateLot(lotId: string): Promise<ManagedParkingLot> {
    return unwrap(await parkingApi.post<ManagedParkingLot>(`${lotUrl(lotId)}/deactivate`));
  },

  async activateLot(lotId: string): Promise<ManagedParkingLot> {
    return unwrap(await parkingApi.post<ManagedParkingLot>(`${lotUrl(lotId)}/activate`));
  },

  // ── Tầng ──
  async getFloors(lotId: string): Promise<LotFloor[]> {
    return unwrap(await parkingApi.get<LotFloor[]>(`${lotUrl(lotId)}/floors`)) ?? [];
  },

  async createFloor(lotId: string, values: FloorFormValues): Promise<LotFloor> {
    return unwrap(await parkingApi.post<LotFloor>(`${lotUrl(lotId)}/floors`, {
      floorNumber: values.floorNumber,
      name: values.name.trim(),
      shortName: blankToNull(values.shortName),
      slotPrefix: blankToNull(values.slotPrefix)?.toUpperCase() ?? null,
      elevation: values.elevation ?? null,
      isRooftop: values.isRooftop,
    }));
  },

  async updateFloor(lotId: string, floorId: string, values: FloorFormValues): Promise<LotFloor> {
    return unwrap(await parkingApi.put<LotFloor>(`${lotUrl(lotId)}/floors/${encodeURIComponent(floorId)}`, {
      floorNumber: values.floorNumber,
      name: values.name.trim(),
      shortName: blankToNull(values.shortName),
      elevation: values.elevation ?? null,
      isRooftop: values.isRooftop,
    }));
  },

  async deleteFloor(lotId: string, floorId: string): Promise<void> {
    await parkingApi.delete(`${lotUrl(lotId)}/floors/${encodeURIComponent(floorId)}`);
  },

  // ── Khu ──
  async getZones(lotId: string, floorId: string): Promise<LotZone[]> {
    return unwrap(await parkingApi.get<LotZone[]>(`${lotUrl(lotId)}/floors/${encodeURIComponent(floorId)}/zones`)) ?? [];
  },

  async createZone(lotId: string, floorId: string, values: ZoneFormValues): Promise<LotZone> {
    return unwrap(await parkingApi.post<LotZone>(`${lotUrl(lotId)}/floors/${encodeURIComponent(floorId)}/zones`, {
      zoneCode: values.zoneCode?.trim().toUpperCase(),
      zoneName: values.zoneName.trim(),
      description: blankToNull(values.description),
    }));
  },

  async updateZone(lotId: string, zoneId: string, values: ZoneFormValues): Promise<LotZone> {
    return unwrap(await parkingApi.put<LotZone>(`${lotUrl(lotId)}/zones/${encodeURIComponent(zoneId)}`, {
      zoneName: values.zoneName.trim(),
      description: blankToNull(values.description),
    }));
  },

  async deleteZone(lotId: string, zoneId: string): Promise<void> {
    await parkingApi.delete(`${lotUrl(lotId)}/zones/${encodeURIComponent(zoneId)}`);
  },

  // ── Ô đỗ ──
  async getZoneSlots(lotId: string, zoneId: string): Promise<LotSlot[]> {
    return unwrap(await parkingApi.get<LotSlot[]>(`${lotUrl(lotId)}/zones/${encodeURIComponent(zoneId)}/slots`)) ?? [];
  },

  async bulkCreateSlots(lotId: string, zoneId: string, values: BulkSlotsValues): Promise<BulkSlotsResult> {
    return unwrap(await parkingApi.post<BulkSlotsResult>(`${lotUrl(lotId)}/zones/${encodeURIComponent(zoneId)}/slots/bulk`, {
      count: values.count,
      startNumber: values.startNumber ?? null,
      slotType: values.slotType,
    }));
  },

  /** Sửa loại ô và "gần thang máy"; tọa độ 3D không gửi → backend giữ nguyên. */
  async updateSlot(lotId: string, slotId: string, values: SlotFormValues): Promise<LotSlot> {
    return unwrap(await parkingApi.put<LotSlot>(`${lotUrl(lotId)}/slots/${encodeURIComponent(slotId)}`, {
      slotType: values.slotType,
      isNearElevator: values.isNearElevator,
    }));
  },

  async deleteSlot(lotId: string, slotId: string): Promise<void> {
    await parkingApi.delete(`${lotUrl(lotId)}/slots/${encodeURIComponent(slotId)}`);
  },

  // ── Bảng giá ──
  async getPricing(lotId: string): Promise<LotPricing> {
    return unwrap(await parkingApi.get<LotPricing>(`${lotUrl(lotId)}/pricing`));
  },

  async getPricingHistory(lotId: string): Promise<LotPricing[]> {
    return unwrap(await parkingApi.get<LotPricing[]>(`${lotUrl(lotId)}/pricing/history`)) ?? [];
  },

  async updatePricing(lotId: string, values: PricingFormValues): Promise<LotPricing> {
    return unwrap(await parkingApi.put<LotPricing>(`${lotUrl(lotId)}/pricing`, values));
  },
};

export default parkingLotAdminService;
