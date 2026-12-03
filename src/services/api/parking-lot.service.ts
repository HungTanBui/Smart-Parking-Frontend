import { parkingApiClient, createApiClient } from './apiClient';
import {
  ParkingLot,
  ParkingLotDto,
  CreateParkingLotRequest,
  UpdateParkingLotRequest,
  ChangeParkingLotStatusRequest,
  ParkingLotListResponse,
  ParkingLotStatus,
} from '@/domain/entities/parking-lot.entity';
import {
  ParkingFloor,
  ParkingZone,
  CreateFloorRequest,
  UpdateFloorRequest,
  CreateZoneRequest,
  UpdateZoneRequest,
} from '@/domain/entities/zone-floor.entity';
import {
  ManagedSlotDto,
  BulkCreateSlotsRequest,
  BulkCreateSlotsResult,
  UpdateSlotRequest,
} from '@/domain/entities/parking-spot.entity';
import {
  DynamicPricingStatus,
  LotPricingPolicy,
  UpdatePricingRequest,
} from '@/domain/entities/pricing-policy.entity';
import type { LotDashboard } from '@/domain/entities/lot-dashboard.entity';
import type { AvailableStaff, LotStaff, LotStaffMember } from '@/domain/entities/lot-staff.entity';
import type {
  BulkSlotsResult,
  BulkSlotsValues,
  FloorFormValues,
  LotFloor,
  LotFormValues,
  LotListQuery,
  LotSlot,
  LotStatus,
  LotZone,
  ManagedParkingLot,
  PagedResult,
  SlotFormValues,
  ZoneFormValues,
} from '@/domain/entities/parking-lot-management.entity';

/** Chủ bãi (Manager) quản lý bãi của mình: sửa thông tin, tầng/khu/ô, bảng giá, dashboard. */
const MANAGER_LOTS = '/manager/parking-lots';
/** Admin: tạo bãi, giao Manager, ngừng / mở lại. */
const ADMIN_LOTS = '/admin/parking-lots';

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KNOWN_LOT_CODES = new Set([
  'lot-outdoor',
  'lot-underground',
  'lot-diagonal',
  'lot-outdoor-d',
  'bai-xe-nguyen-hue',
  'lot-central',
  'lot-a',
  'lot-b',
  'lot-c',
  'lot-d',
]);

const _lotCodeToIdCache = new Map<string, string>();

function cacheLotItems(items: Array<{ id?: string; code?: string; name?: string }>) {
  for (const item of items) {
    if (!item?.id || !GUID_RE.test(item.id)) continue;
    const guid = item.id;
    _lotCodeToIdCache.set(guid.toLowerCase(), guid);
    const code = item.code?.trim().toLowerCase();
    if (code) {
      _lotCodeToIdCache.set(code, guid);
      if (code === 'bai-xe-nguyen-hue') {
        _lotCodeToIdCache.set('lot-central', guid);
        _lotCodeToIdCache.set('lot-a', guid);
      } else if (code === 'lot-outdoor') {
        _lotCodeToIdCache.set('lot-b', guid);
      } else if (code === 'lot-underground') {
        _lotCodeToIdCache.set('lot-c', guid);
      } else if (code === 'lot-diagonal') {
        _lotCodeToIdCache.set('lot-outdoor-d', guid);
        _lotCodeToIdCache.set('lot-d', guid);
      }
    }
  }
}

export interface ParkingLotListParams {
  search?: string;
  status?: ParkingLotStatus | string;
  includeInactive?: boolean;
  page?: number;
  pageSize?: number;
  userLat?: number;
  userLng?: number;
  radiusMeters?: number;
  minPrice?: number;
  maxPrice?: number;
  hasAvailableSlots?: boolean;
  hasEvCharging?: boolean;
  sortBy?: 'distance' | 'price' | 'available' | 'name' | string;
  sortOrder?: 'asc' | 'desc' | string;
}

/**
 * Service quản lý Bãi đỗ xe và Cấu trúc Bãi (ParkingLotService)
 * Tương ứng các Controllers trên Backend SmartParking.Parking.API:
 * - /api/v1/parking-lots/... : đọc công khai (danh sách, chi tiết, giá hiện hành)
 * - /api/v1/manager/parking-lots/... : chủ bãi (Manager) quản lý bãi của mình
 * - /api/v1/admin/parking-lots/... : Admin tạo bãi, giao Manager, ngừng / mở lại
 */
const _publicFloorsCache = new Map<string, { data: ParkingFloor[]; cachedAt: number }>();
const _inFlightPublicFloors = new Map<string, Promise<ParkingFloor[]>>();
const PUBLIC_FLOORS_TTL_MS = import.meta.env.MODE === 'test' ? 0 : 5 * 60_000;
const _currentPricingCache = new Map<string, { data: LotPricingPolicy | null; cachedAt: number }>();
const _inFlightPricing = new Map<string, Promise<LotPricingPolicy | null>>();
const PRICING_CACHE_TTL_MS = import.meta.env.MODE === 'test' ? 0 : 60_000;

export class ParkingLotService {
  // ==========================================
  // 1. QUẢN LÝ BÃI ĐỖ XE (ParkingLotsController)
  // ==========================================

  /**
   * Lấy danh sách bãi đỗ xe có phân trang và bộ lọc nâng cao (US-3.2)
   */
  static async getParkingLots(params?: ParkingLotListParams, options?: { throwOnError: boolean }): Promise<ParkingLotListResponse> {
    return this.fetchLotList('/parking-lots', params, options?.throwOnError);
  }

  /** Bãi do tài khoản Manager đang đăng nhập quản lý (kể cả bãi đã bị Admin ngừng hoạt động). Backend cho tối đa 50 / trang; mặc định ném lỗi để trang hiển thị thông báo thay vì nhầm là chưa có bãi. */
  static async getMyLots(params?: ParkingLotListParams, options?: { throwOnError?: boolean }): Promise<ParkingLotListResponse> {
    return this.fetchLotList(MANAGER_LOTS, { pageSize: 50, ...params }, options?.throwOnError ?? true);
  }

  private static async fetchLotList(base: string, params?: ParkingLotListParams, throwOnError = false): Promise<ParkingLotListResponse> {
    try {
      const queryParams = new URLSearchParams();
      if (params?.search) queryParams.set('search', params.search);
      if (params?.status && params.status !== 'all') queryParams.set('status', params.status);
      if (params?.includeInactive !== undefined) queryParams.set('includeInactive', String(params.includeInactive));
      if (params?.page) queryParams.set('page', String(params.page));
      if (params?.pageSize) queryParams.set('pageSize', String(params.pageSize));

      // US-3.2 params
      if (params?.userLat !== undefined) queryParams.set('userLat', String(params.userLat));
      if (params?.userLng !== undefined) queryParams.set('userLng', String(params.userLng));
      if (params?.radiusMeters !== undefined) queryParams.set('radiusMeters', String(params.radiusMeters));
      if (params?.minPrice !== undefined) queryParams.set('minPrice', String(params.minPrice));
      if (params?.maxPrice !== undefined) queryParams.set('maxPrice', String(params.maxPrice));
      if (params?.hasAvailableSlots !== undefined) queryParams.set('hasAvailableSlots', String(params.hasAvailableSlots));
      if (params?.hasEvCharging !== undefined) queryParams.set('hasEvCharging', String(params.hasEvCharging));
      if (params?.sortBy) queryParams.set('sortBy', params.sortBy);
      if (params?.sortOrder) queryParams.set('sortOrder', params.sortOrder);

      const queryStr = queryParams.toString();
      const endpoint = queryStr ? `${base}?${queryStr}` : base;

      const res = await parkingApiClient.get<ParkingLotListResponse | ParkingLotDto[]>(endpoint);
      
      // Xử lý dữ liệu trả về theo chuẩn phân trang hoặc mảng thuần
      if (res.data && 'items' in res.data) {
        const listRes = res.data as ParkingLotListResponse;
        if (Array.isArray(listRes.items)) {
          cacheLotItems(listRes.items);
        }
        return listRes;
      } else if (Array.isArray(res.data)) {
        cacheLotItems(res.data);
        return {
          items: res.data,
          page: 1,
          pageSize: res.data.length,
          totalCount: res.data.length,
          totalPages: 1,
        };
      }

      return { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 };
    } catch (err) {
      if (throwOnError) throw err;
      console.warn('[ParkingLotService] getParkingLots error:', err);
      return { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 };
    }
  }

  /**
   * Xóa bộ nhớ đệm ánh xạ mã bãi xe -> Guid (phục vụ kiểm thử)
   */
  static clearLotCodeCache(): void {
    _lotCodeToIdCache.clear();
  }

  /**
   * Quy đổi mã bãi đỗ (VD: 'lot-outdoor', 'lot-underground', 'bai-xe-nguyen-hue') sang Guid thực tế của Backend.
   * Nếu đầu vào đã là Guid hợp lệ thì trả về ngay không cần gọi API.
   */
  static async resolveLotId(lotIdOrCode: string): Promise<string> {
    const trimmed = (lotIdOrCode || '').trim();
    if (!trimmed) {
      throw new Error('Không tìm thấy bãi đỗ xe trên hệ thống. Vui lòng chọn lại bãi.');
    }
    if (GUID_RE.test(trimmed)) {
      return trimmed;
    }

    const cleanCode = trimmed.toLowerCase();
    const cached = _lotCodeToIdCache.get(cleanCode);
    if (cached && GUID_RE.test(cached)) {
      return cached;
    }

    const list = await this.getParkingLots({ pageSize: 50 });
    const afterFetchCached = _lotCodeToIdCache.get(cleanCode);
    if (afterFetchCached && GUID_RE.test(afterFetchCached)) {
      return afterFetchCached;
    }

    const matched = (list.items || []).find((item) => {
      const itemCode = item.code?.trim().toLowerCase();
      const itemName = item.name?.trim().toLowerCase() || '';
      if (itemCode === cleanCode || item.id?.trim().toLowerCase() === cleanCode) return true;
      if ((cleanCode === 'lot-outdoor' || cleanCode === 'lot-b') && itemName.includes('ngoài trời') && !itemName.includes('ngoài trời d')) return true;
      if ((cleanCode === 'lot-underground' || cleanCode === 'lot-c') && itemName.includes('ngầm')) return true;
      if ((cleanCode === 'lot-diagonal' || cleanCode === 'lot-outdoor-d' || cleanCode === 'lot-d') && (itemName.includes('ngoài trời d') || itemName.includes('diagonal'))) return true;
      if (
        (cleanCode === 'bai-xe-nguyen-hue' || cleanCode === 'lot-central' || cleanCode === 'lot-a') &&
        (itemName.includes('nhiều tầng') || itemName.includes('nguyễn huệ'))
      ) {
        return true;
      }
      return false;
    });

    if (matched?.id && GUID_RE.test(matched.id)) {
      _lotCodeToIdCache.set(cleanCode, matched.id);
      return matched.id;
    }

    throw new Error('Không tìm thấy bãi đỗ xe trên hệ thống. Vui lòng chọn lại bãi.');
  }

  /**
   * Lấy thông tin chi tiết một bãi đỗ xe kèm thống kê ô đỗ trực tiếp
   */
  static async getLotById(lotId: string): Promise<ParkingLot | null> {
    try {
      const res = await parkingApiClient.get<ParkingLot>(`/parking-lots/${lotId}`);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] getLotById(${lotId}) error:`, err);
      return null;
    }
  }

  /**
   * Tạo mới một cơ sở bãi đỗ xe (Admin only)
   * Tự động khởi tạo phiên bản 1 của bảng giá mặc định
   */
  static async createLot(data: CreateParkingLotRequest | Partial<ParkingLot>): Promise<ParkingLot | null> {
    try {
      const res = await parkingApiClient.post<ParkingLot>(ADMIN_LOTS, data);
      return res.data || null;
    } catch (err) {
      console.warn('[ParkingLotService] createLot error:', err);
      return null;
    }
  }

  /**
   * Cập nhật thông tin chi tiết bãi đỗ xe (Admin only, code là bất biến).
   * PUT là cập nhật toàn bộ: gửi đủ mọi trường, trường thiếu sẽ bị xóa / về mặc định.
   * Lỗi được ném ra (ApiError: message tiếng Việt + errors theo trường) để form hiển thị.
   */
  static async updateLot(lotId: string, data: UpdateParkingLotRequest): Promise<ParkingLot | null> {
    const res = await parkingApiClient.put<ParkingLot>(`${MANAGER_LOTS}/${lotId}`, data);
    return res.data || null;
  }

  /**
   * Đổi trạng thái vận hành của bãi xe (Open, Closed, Maintenance) kèm lý do (Admin only)
   */
  static async changeLotStatus(
    lotId: string,
    status: ParkingLotStatus,
    reason?: string | null,
    options?: { throwOnError?: boolean }
  ): Promise<ParkingLot | null> {
    try {
      const payload: ChangeParkingLotStatusRequest = { status, reason };
      const res = await parkingApiClient.patch<ParkingLot>(`${MANAGER_LOTS}/${lotId}/status`, payload);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] changeLotStatus(${lotId}, ${status}) error:`, err);
      if (options?.throwOnError) throw err;
      return null;
    }
  }

  /**
   * Ngưng hoạt động bãi đỗ (Soft-deactivate) (Admin only)
   */
  static async deactivateLot(lotId: string): Promise<ParkingLot | null> {
    try {
      const res = await parkingApiClient.post<ParkingLot>(`${ADMIN_LOTS}/${lotId}/deactivate`);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] deactivateLot(${lotId}) error:`, err);
      return null;
    }
  }

  /**
   * Kích hoạt lại bãi đỗ đã ngưng hoạt động (Admin only)
   */
  static async activateLot(lotId: string): Promise<ParkingLot | null> {
    try {
      const res = await parkingApiClient.post<ParkingLot>(`${ADMIN_LOTS}/${lotId}/activate`);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] activateLot(${lotId}) error:`, err);
      return null;
    }
  }

  /** Manager xem bãi của mình (kể cả khi bãi đã ngừng hoạt động). Bãi của người khác → null (backend trả 404). */
  static async getManagedLot(lotId: string): Promise<ParkingLot | null> {
    try {
      const res = await parkingApiClient.get<ParkingLot>(`${MANAGER_LOTS}/${lotId}`);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] getManagedLot(${lotId}) error:`, err);
      return null;
    }
  }

  /**
   * Số liệu dashboard của một bãi (Manager). from/to dạng 'yyyy-MM-dd' theo giờ VN; bỏ trống = 7 ngày gần nhất.
   * Lỗi được ném ra (ApiError) để trang hiển thị.
   */
  static async getDashboard(lotId: string, from?: string, to?: string): Promise<LotDashboard | null> {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const qs = params.toString();
    const res = await parkingApiClient.get<LotDashboard>(`${MANAGER_LOTS}/${lotId}/dashboard${qs ? `?${qs}` : ''}`);
    return res.data || null;
  }

  /**
   * Lấy danh sách năm và tháng (yyyy-MM) có dữ liệu hoạt động / doanh thu để lọc khi xuất báo cáo Excel.
   */
  static async getDashboardExportOptions(
    lotId: string
  ): Promise<{ availableYears: number[]; availableMonths: string[] }> {
    const res = await parkingApiClient.get<{ availableYears?: number[]; availableMonths?: string[] }>(
      `${MANAGER_LOTS}/${lotId}/dashboard/export-options`
    );
    return {
      availableYears: res.data?.availableYears ?? [],
      availableMonths: res.data?.availableMonths ?? [],
    };
  }

  /**
   * Tải báo cáo tổng hợp doanh thu, lưu lượng & vận hành bãi đỗ dạng tệp Excel (.xlsx) theo toàn thời gian, năm hoặc tháng.
   * Lỗi được ném ra (ApiError) để hộp thoại xuất báo cáo hiển thị.
   */
  static async exportDashboardExcel(
    lotId: string,
    options: { scope: 'all' | 'year' | 'month'; year?: number; month?: number }
  ): Promise<Blob> {
    const params = new URLSearchParams();
    params.set('scope', options.scope);
    if (options.year !== undefined) params.set('year', String(options.year));
    if (options.month !== undefined) params.set('month', String(options.month));
    const res = await parkingApiClient.get<Blob>(`${MANAGER_LOTS}/${lotId}/dashboard/export?${params.toString()}`, {
      responseType: 'blob',
    });
    return res.data as Blob;
  }

  /** Staff on duty at one of the manager's lots (read-only). Errors are thrown (ApiError) for the page to show. */
  static async getLotStaff(lotId: string): Promise<LotStaff> {
    const res = await parkingApiClient.get<LotStaff>(`${MANAGER_LOTS}/${encodeURIComponent(lotId)}/staff`);
    return res.data ?? { lotId, staff: [], directoryAvailable: true };
  }

  /** Staff the manager can assign (active, on duty at no lot). 503 when Identity is down. */
  static async getAvailableStaff(): Promise<AvailableStaff[]> {
    const res = await parkingApiClient.get<AvailableStaff[]>('/manager/staff/available');
    return res.data ?? [];
  }

  /** Puts a staff member on duty at one of the manager's lots. 409 = already on duty somewhere, 422 = not an active Staff. */
  static async assignLotStaff(lotId: string, staffUserId: string, note: string | null): Promise<LotStaffMember | null> {
    const res = await parkingApiClient.post<LotStaffMember>(`${MANAGER_LOTS}/${encodeURIComponent(lotId)}/staff`, { staffUserId, note });
    return res.data ?? null;
  }

  /** Changes the shift note of a staff member on duty at the lot (empty clears it). */
  static async updateLotStaffNote(lotId: string, staffUserId: string, note: string | null): Promise<LotStaffMember | null> {
    const res = await parkingApiClient.patch<LotStaffMember>(
      `${MANAGER_LOTS}/${encodeURIComponent(lotId)}/staff/${encodeURIComponent(staffUserId)}`,
      { note }
    );
    return res.data ?? null;
  }

  /** Takes a staff member off duty at the lot (history is kept on the server). */
  static async unassignLotStaff(lotId: string, staffUserId: string): Promise<void> {
    await parkingApiClient.delete(`${MANAGER_LOTS}/${encodeURIComponent(lotId)}/staff/${encodeURIComponent(staffUserId)}`);
  }

  // ==========================================
  // 2. CẤU TRÚC TẦNG (ParkingFloors)
  // ==========================================

  /**
   * Lấy danh sách các tầng trong bãi đỗ (sắp xếp theo floorNumber)
   */
  static async getFloors(lotId: string): Promise<ParkingFloor[]> {
    try {
      const res = await parkingApiClient.get<ParkingFloor[]>(`${MANAGER_LOTS}/${lotId}/floors`);
      return res.data || [];
    } catch (err) {
      console.warn(`[ParkingLotService] getFloors(${lotId}) error:`, err);
      return [];
    }
  }

  /** Loads floor labels through the public read endpoint for customer-facing views. */
  static async getPublicFloors(lotId: string): Promise<ParkingFloor[]> {
    const cacheKey = (lotId || '').trim().toLowerCase();
    const cached = _publicFloorsCache.get(cacheKey);
    if (PUBLIC_FLOORS_TTL_MS > 0 && cached && Date.now() - cached.cachedAt < PUBLIC_FLOORS_TTL_MS) {
      return cached.data;
    }
    const existing = _inFlightPublicFloors.get(cacheKey);
    if (existing) {
      return existing;
    }
    const pending = (async () => {
      try {
        const res = await parkingApiClient.get<ParkingFloor[]>(
          `/parking-lots/${encodeURIComponent(lotId)}/floors`
        );
        const floors = res.data || [];
        if (floors.length > 0 && PUBLIC_FLOORS_TTL_MS > 0) {
          _publicFloorsCache.set(cacheKey, { data: floors, cachedAt: Date.now() });
        }
        return floors;
      } catch (err) {
        console.warn(`[ParkingLotService] getPublicFloors(${lotId}) error:`, err);
        return [];
      }
    })().finally(() => {
      _inFlightPublicFloors.delete(cacheKey);
    });
    _inFlightPublicFloors.set(cacheKey, pending);
    return pending;
  }

  /**
   * Lấy thông tin một tầng theo ID
   */
  static async getFloorById(lotId: string, floorId: string): Promise<ParkingFloor | null> {
    try {
      const res = await parkingApiClient.get<ParkingFloor>(`${MANAGER_LOTS}/${lotId}/floors/${floorId}`);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] getFloorById error:`, err);
      return null;
    }
  }

  /**
   * Thêm tầng mới vào bãi xe (Admin only)
   */
  static async createFloor(lotId: string, data: CreateFloorRequest): Promise<ParkingFloor | null> {
    try {
      const res = await parkingApiClient.post<ParkingFloor>(`${MANAGER_LOTS}/${lotId}/floors`, data);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] createFloor error:`, err);
      return null;
    }
  }

  /**
   * Cập nhật thông tin tầng (Admin only, slotPrefix là bất biến)
   */
  static async updateFloor(lotId: string, floorId: string, data: UpdateFloorRequest): Promise<ParkingFloor | null> {
    try {
      const res = await parkingApiClient.put<ParkingFloor>(`${MANAGER_LOTS}/${lotId}/floors/${floorId}`, data);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] updateFloor error:`, err);
      return null;
    }
  }

  /**
   * Xóa tầng (Admin only). Từ chối nếu tầng còn ô đỗ.
   */
  static async deleteFloor(lotId: string, floorId: string): Promise<boolean> {
    try {
      await parkingApiClient.delete(`${MANAGER_LOTS}/${lotId}/floors/${floorId}`);
      return true;
    } catch (err) {
      console.warn(`[ParkingLotService] deleteFloor error:`, err);
      return false;
    }
  }

  // ==========================================
  // 3. CẤU TRÚC KHU VỰC (ParkingZones)
  // ==========================================

  /**
   * Lấy danh sách khu vực trên một tầng
   */
  static async getZones(lotId: string, floorId: string): Promise<ParkingZone[]> {
    try {
      const res = await parkingApiClient.get<ParkingZone[]>(`${MANAGER_LOTS}/${lotId}/floors/${floorId}/zones`);
      return res.data || [];
    } catch (err) {
      console.warn(`[ParkingLotService] getZones error:`, err);
      return [];
    }
  }

  /**
   * Lấy thông tin một khu vực theo ID
   */
  static async getZoneById(lotId: string, zoneId: string): Promise<ParkingZone | null> {
    try {
      const res = await parkingApiClient.get<ParkingZone>(`${MANAGER_LOTS}/${lotId}/zones/${zoneId}`);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] getZoneById error:`, err);
      return null;
    }
  }

  /**
   * Thêm khu vực mới vào tầng (Admin only)
   */
  static async createZone(lotId: string, floorId: string, data: CreateZoneRequest): Promise<ParkingZone | null> {
    try {
      const res = await parkingApiClient.post<ParkingZone>(`${MANAGER_LOTS}/${lotId}/floors/${floorId}/zones`, data);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] createZone error:`, err);
      return null;
    }
  }

  /**
   * Cập nhật thông tin khu vực (Admin only, zoneCode là bất biến)
   */
  static async updateZone(lotId: string, zoneId: string, data: UpdateZoneRequest): Promise<ParkingZone | null> {
    try {
      const res = await parkingApiClient.put<ParkingZone>(`${MANAGER_LOTS}/${lotId}/zones/${zoneId}`, data);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] updateZone error:`, err);
      return null;
    }
  }

  /**
   * Xóa khu vực (Admin only). Từ chối nếu khu vực còn ô đỗ.
   */
  static async deleteZone(lotId: string, zoneId: string): Promise<boolean> {
    try {
      await parkingApiClient.delete(`${MANAGER_LOTS}/${lotId}/zones/${zoneId}`);
      return true;
    } catch (err) {
      console.warn(`[ParkingLotService] deleteZone error:`, err);
      return false;
    }
  }

  // ==========================================
  // 4. QUẢN LÝ Ô ĐỖ CẤU TRÚC (ParkingSlots)
  // ==========================================

  /**
   * Lấy danh sách ô đỗ trong một khu vực
   */
  static async getSlotsByZone(lotId: string, zoneId: string): Promise<ManagedSlotDto[]> {
    try {
      const res = await parkingApiClient.get<ManagedSlotDto[]>(`${MANAGER_LOTS}/${lotId}/zones/${zoneId}/slots`);
      return res.data || [];
    } catch (err) {
      console.warn(`[ParkingLotService] getSlotsByZone error:`, err);
      return [];
    }
  }

  /**
   * Lấy chi tiết ô đỗ theo ID
   */
  static async getSlotById(lotId: string, slotId: string): Promise<ManagedSlotDto | null> {
    try {
      const res = await parkingApiClient.get<ManagedSlotDto>(`${MANAGER_LOTS}/${lotId}/slots/${slotId}`);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] getSlotById error:`, err);
      return null;
    }
  }

  /**
   * Tạo hàng loạt ô đỗ trong khu vực (Admin only)
   * Tự động sinh mã ô "{floor.SlotPrefix}-{zone.ZoneCode}{number:D2}"
   */
  static async bulkCreateSlots(
    lotId: string,
    zoneId: string,
    data: BulkCreateSlotsRequest
  ): Promise<BulkCreateSlotsResult | null> {
    try {
      const res = await parkingApiClient.post<BulkCreateSlotsResult>(
        `${MANAGER_LOTS}/${lotId}/zones/${zoneId}/slots/bulk`,
        data
      );
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] bulkCreateSlots error:`, err);
      return null;
    }
  }

  /**
   * Cập nhật loại ô đỗ, trạng thái gần thang máy và tọa độ 3D (Admin only)
   */
  static async updateSlot(
    lotId: string,
    slotId: string,
    data: UpdateSlotRequest,
    options?: { throwOnError?: boolean }
  ): Promise<ManagedSlotDto | null> {
    try {
      const res = await parkingApiClient.put<ManagedSlotDto>(`${MANAGER_LOTS}/${lotId}/slots/${slotId}`, data);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] updateSlot error:`, err);
      if (options?.throwOnError) throw err;
      return null;
    }
  }

  static async updateSelectedSlots(lotId: string, request: {
    slotIds: string[];
    slotType?: 'EV' | 'Standard';
    status?: 'Available' | 'Maintenance' | 'Unavailable';
  }) {
    const response = await parkingApiClient.patch<{ updatedCount: number; safetySwitchArmedCount: number }>(
      `${MANAGER_LOTS}/${lotId}/slots/batch`,
      { ...request, applySafetySwitch: true }
    );
    if (!response.data) throw new Error('Không nhận được kết quả cập nhật ô đỗ.');
    return response.data;
  }

  /**
   * Xóa mềm ô đỗ (Admin only). Từ chối nếu ô đang Occupied hoặc Reserved.
   */
  static async deleteSlot(lotId: string, slotId: string): Promise<boolean> {
    try {
      await parkingApiClient.delete(`${MANAGER_LOTS}/${lotId}/slots/${slotId}`);
      return true;
    } catch (err) {
      console.warn(`[ParkingLotService] deleteSlot error:`, err);
      return false;
    }
  }

  // ==========================================
  // 5. QUẢN LÝ BẢNG GIÁ DỊCH VỤ (LotPricingPolicies)
  // ==========================================

  /**
   * Lấy biểu phí hiện hành của bãi xe
   */
  static async getCurrentPricing(lotId: string): Promise<LotPricingPolicy | null> {
    try {
      let targetId = (lotId || '').trim();
      if (!targetId) return null;
      if (!GUID_RE.test(targetId) && KNOWN_LOT_CODES.has(targetId.toLowerCase())) {
        try {
          targetId = await this.resolveLotId(targetId);
        } catch {
          return null;
        }
      }
      const cacheKey = targetId.toLowerCase();
      if (PRICING_CACHE_TTL_MS > 0) {
        const cached = _currentPricingCache.get(cacheKey);
        if (cached && Date.now() - cached.cachedAt < PRICING_CACHE_TTL_MS) {
          return cached.data;
        }
      }

      const existing = _inFlightPricing.get(cacheKey);
      if (existing) {
        return existing;
      }

      const pending = (async () => {
        try {
          const res = await parkingApiClient.get<LotPricingPolicy>(`/parking-lots/${targetId}/pricing`);
          const data = res.data || null;
          if (PRICING_CACHE_TTL_MS > 0) {
            _currentPricingCache.set(cacheKey, { data, cachedAt: Date.now() });
          }
          return data;
        } catch (err) {
          console.warn(`[ParkingLotService] getCurrentPricing(${lotId}) error:`, err);
          return null;
        }
      })().finally(() => {
        _inFlightPricing.delete(cacheKey);
      });

      _inFlightPricing.set(cacheKey, pending);
      return pending;
    } catch (err) {
      console.warn(`[ParkingLotService] getCurrentPricing(${lotId}) error:`, err);
      return null;
    }
  }

  /**
   * Dynamic pricing in force right now (public). Errors give null so the lot page keeps working without the notice.
   */
  static async getDynamicPricing(lotId: string): Promise<DynamicPricingStatus | null> {
    try {
      const res = await parkingApiClient.get<DynamicPricingStatus>(`/parking-lots/${lotId}/dynamic-pricing`);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] getDynamicPricing(${lotId}) error:`, err);
      return null;
    }
  }

  /**
   * Lấy toàn bộ lịch sử các phiên bản bảng giá của bãi xe (Admin only)
   */
  static async getPricingHistory(lotId: string): Promise<LotPricingPolicy[]> {
    try {
      const res = await parkingApiClient.get<LotPricingPolicy[]>(`${MANAGER_LOTS}/${lotId}/pricing/history`);
      return res.data || [];
    } catch (err) {
      console.warn(`[ParkingLotService] getPricingHistory(${lotId}) error:`, err);
      return [];
    }
  }

  /**
   * Tạo phiên bản bảng giá mới cho bãi xe (Admin only, append-only không ghi đè).
   * Backend yêu cầu gửi đủ mọi trường. Lỗi được ném ra (ApiError: message tiếng Việt + errors theo trường)
   * để form hiển thị, không trả null như các hàm đọc.
   */
  static async updatePricing(lotId: string, data: UpdatePricingRequest): Promise<LotPricingPolicy | null> {
    const res = await parkingApiClient.put<LotPricingPolicy>(`${MANAGER_LOTS}/${lotId}/pricing`, data);
    _currentPricingCache.delete(lotId.trim().toLowerCase());
    return res.data || null;
  }

  // ==========================================
  // 6. PHƯƠNG THỨC HỖ TRỢ TƯƠNG THÍCH NGƯỢC
  // ==========================================

  /**
   * Lấy danh sách bãi xe lân cận (cho trang Customer và test case cũ)
   */
  static async getNearbyLots(params?: { lat?: number; lng?: number; query?: string }): Promise<ParkingLot[]> {
    try {
      const result = await this.getParkingLots({ search: params?.query });
      return result.items || [];
    } catch {
      return [];
    }
  }

  /**
   * Lưu sơ đồ bố cục bãi xe [POST /floors/{floorId}/layout]
   */
  static async saveLayout(
    lotId: string,
    floorId: string,
    layoutData: any
  ): Promise<{ success: boolean; isImplemented: boolean; message: string }> {
    try {
      await parkingApiClient.post(`${MANAGER_LOTS}/${lotId}/floors/${floorId}/layout`, layoutData);
      return { success: true, isImplemented: true, message: 'Đã lưu sơ đồ thành công.' };
    } catch {
      return {
        success: false,
        isImplemented: false,
        message: 'Chức năng lưu sơ đồ toàn bộ tầng chưa được triển khai trên backend API (Backend quản lý theo Zone/Slot).',
      };
    }
  }
}

// ── Quản lý bãi đỗ (Manager quản lý bãi của mình; Admin tạo / ngừng / mở lại) ──
// Gọi thẳng Parking service qua VITE_PARKING_API_URL (giống parking-spot.service), hợp đồng API:
// PARKING_LOT_API_CONTRACT.md. Lỗi ném ApiError (message tiếng Việt + errors theo từng trường).

const PARKING_API_URL = import.meta.env.VITE_PARKING_API_URL || 'http://localhost:5002/api/v1';
const parkingApi = createApiClient(PARKING_API_URL);

const LOTS = MANAGER_LOTS;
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
  // ── Admin: tất cả bãi (kể cả đã ngừng, có managerId), giao chủ bãi ──
  async getAdminLots(query: LotListQuery = {}): Promise<PagedResult<ManagedParkingLot>> {
    return unwrap(await parkingApi.get<PagedResult<ManagedParkingLot>>(`${ADMIN_LOTS}${buildLotListQuery(query)}`));
  },

  /** managerId = null → bỏ chủ bãi. */
  async assignManager(lotId: string, managerId: string | null): Promise<ManagedParkingLot> {
    return unwrap(await parkingApi.put<ManagedParkingLot>(`${ADMIN_LOTS}/${encodeURIComponent(lotId)}/manager`, { managerId }));
  },

  // ── Bãi đỗ (chủ bãi) ──
  async getLots(query: LotListQuery = {}): Promise<PagedResult<ManagedParkingLot>> {
    return unwrap(await parkingApi.get<PagedResult<ManagedParkingLot>>(`${LOTS}${buildLotListQuery(query)}`));
  },

  async getLot(lotId: string): Promise<ManagedParkingLot> {
    return unwrap(await parkingApi.get<ManagedParkingLot>(lotUrl(lotId)));
  },

  async createLot(values: LotFormValues): Promise<ManagedParkingLot> {
    return unwrap(await parkingApi.post<ManagedParkingLot>(ADMIN_LOTS, toLotRequestBody(values, true)));
  },

  async updateLot(lotId: string, values: LotFormValues): Promise<ManagedParkingLot> {
    return unwrap(await parkingApi.put<ManagedParkingLot>(lotUrl(lotId), toLotRequestBody(values, false)));
  },

  async changeStatus(lotId: string, status: LotStatus, reason?: string | null): Promise<ManagedParkingLot> {
    return unwrap(await parkingApi.patch<ManagedParkingLot>(`${lotUrl(lotId)}/status`, { status, reason: blankToNull(reason) }));
  },

  async deactivateLot(lotId: string): Promise<ManagedParkingLot> {
    return unwrap(await parkingApi.post<ManagedParkingLot>(`${ADMIN_LOTS}/${encodeURIComponent(lotId)}/deactivate`));
  },

  async activateLot(lotId: string): Promise<ManagedParkingLot> {
    return unwrap(await parkingApi.post<ManagedParkingLot>(`${ADMIN_LOTS}/${encodeURIComponent(lotId)}/activate`));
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
      isPenaltyZone: values.isPenaltyZone ?? false,
    }));
  },

  async updateZone(lotId: string, zoneId: string, values: ZoneFormValues): Promise<LotZone> {
    return unwrap(await parkingApi.put<LotZone>(`${lotUrl(lotId)}/zones/${encodeURIComponent(zoneId)}`, {
      zoneName: values.zoneName.trim(),
      description: blankToNull(values.description),
      ...(values.isPenaltyZone !== undefined ? { isPenaltyZone: values.isPenaltyZone } : {}),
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
      ...(values.isPenaltySlot !== undefined ? { isPenaltySlot: values.isPenaltySlot } : {}),
    }));
  },

  async deleteSlot(lotId: string, slotId: string): Promise<void> {
    await parkingApi.delete(`${lotUrl(lotId)}/slots/${encodeURIComponent(slotId)}`);
  },
};

export default parkingLotAdminService;
