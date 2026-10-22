import { parkingApiClient } from './apiClient';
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
  LotPricingPolicy,
  UpdatePricingRequest,
} from '@/domain/entities/pricing-policy.entity';

/**
 * Service quản lý Bãi đỗ xe và Cấu trúc Bãi (ParkingLotService)
 * Tương ứng các Controllers trên Backend SmartParking.Parking.API:
 * - /api/v1/parking-lots (ParkingLotsController)
 * - /api/v1/parking-lots/{lotId}/... (ParkingStructureController)
 * - /api/v1/parking-lots/{lotId}/pricing (ParkingLotPricingController)
 */
export class ParkingLotService {
  // ==========================================
  // 1. QUẢN LÝ BÃI ĐỖ XE (ParkingLotsController)
  // ==========================================

  /**
   * Lấy danh sách bãi đỗ xe có phân trang và bộ lọc
   */
  static async getParkingLots(params?: {
    search?: string;
    status?: ParkingLotStatus | string;
    includeInactive?: boolean;
    page?: number;
    pageSize?: number;
  }): Promise<ParkingLotListResponse> {
    try {
      const queryParams = new URLSearchParams();
      if (params?.search) queryParams.set('search', params.search);
      if (params?.status && params.status !== 'all') queryParams.set('status', params.status);
      if (params?.includeInactive !== undefined) queryParams.set('includeInactive', String(params.includeInactive));
      if (params?.page) queryParams.set('page', String(params.page));
      if (params?.pageSize) queryParams.set('pageSize', String(params.pageSize));

      const queryStr = queryParams.toString();
      const endpoint = queryStr ? `/parking-lots?${queryStr}` : '/parking-lots';

      const res = await parkingApiClient.get<ParkingLotListResponse | ParkingLotDto[]>(endpoint);
      
      // Xử lý dữ liệu trả về theo chuẩn phân trang hoặc mảng thuần
      if (res.data && 'items' in res.data) {
        return res.data as ParkingLotListResponse;
      } else if (Array.isArray(res.data)) {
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
      console.warn('[ParkingLotService] getParkingLots error:', err);
      return { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0 };
    }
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
      const res = await parkingApiClient.post<ParkingLot>('/parking-lots', data);
      return res.data || null;
    } catch (err) {
      console.warn('[ParkingLotService] createLot error:', err);
      return null;
    }
  }

  /**
   * Cập nhật thông tin chi tiết bãi đỗ xe (Admin only, code là bất biến)
   */
  static async updateLot(lotId: string, data: UpdateParkingLotRequest | Partial<ParkingLot>): Promise<ParkingLot | null> {
    try {
      const res = await parkingApiClient.put<ParkingLot>(`/parking-lots/${lotId}`, data);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] updateLot(${lotId}) error:`, err);
      return null;
    }
  }

  /**
   * Đổi trạng thái vận hành của bãi xe (Open, Closed, Maintenance) kèm lý do (Admin only)
   */
  static async changeLotStatus(
    lotId: string,
    status: ParkingLotStatus,
    reason?: string | null
  ): Promise<ParkingLot | null> {
    try {
      const payload: ChangeParkingLotStatusRequest = { status, reason };
      const res = await parkingApiClient.patch<ParkingLot>(`/parking-lots/${lotId}/status`, payload);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] changeLotStatus(${lotId}, ${status}) error:`, err);
      return null;
    }
  }

  /**
   * Ngưng hoạt động bãi đỗ (Soft-deactivate) (Admin only)
   */
  static async deactivateLot(lotId: string): Promise<ParkingLot | null> {
    try {
      const res = await parkingApiClient.post<ParkingLot>(`/parking-lots/${lotId}/deactivate`);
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
      const res = await parkingApiClient.post<ParkingLot>(`/parking-lots/${lotId}/activate`);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] activateLot(${lotId}) error:`, err);
      return null;
    }
  }

  // ==========================================
  // 2. CẤU TRÚC TẦNG (ParkingFloors)
  // ==========================================

  /**
   * Lấy danh sách các tầng trong bãi đỗ (sắp xếp theo floorNumber)
   */
  static async getFloors(lotId: string): Promise<ParkingFloor[]> {
    try {
      const res = await parkingApiClient.get<ParkingFloor[]>(`/parking-lots/${lotId}/floors`);
      return res.data || [];
    } catch (err) {
      console.warn(`[ParkingLotService] getFloors(${lotId}) error:`, err);
      return [];
    }
  }

  /**
   * Lấy thông tin một tầng theo ID
   */
  static async getFloorById(lotId: string, floorId: string): Promise<ParkingFloor | null> {
    try {
      const res = await parkingApiClient.get<ParkingFloor>(`/parking-lots/${lotId}/floors/${floorId}`);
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
      const res = await parkingApiClient.post<ParkingFloor>(`/parking-lots/${lotId}/floors`, data);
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
      const res = await parkingApiClient.put<ParkingFloor>(`/parking-lots/${lotId}/floors/${floorId}`, data);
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
      await parkingApiClient.delete(`/parking-lots/${lotId}/floors/${floorId}`);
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
      const res = await parkingApiClient.get<ParkingZone[]>(`/parking-lots/${lotId}/floors/${floorId}/zones`);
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
      const res = await parkingApiClient.get<ParkingZone>(`/parking-lots/${lotId}/zones/${zoneId}`);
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
      const res = await parkingApiClient.post<ParkingZone>(`/parking-lots/${lotId}/floors/${floorId}/zones`, data);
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
      const res = await parkingApiClient.put<ParkingZone>(`/parking-lots/${lotId}/zones/${zoneId}`, data);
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
      await parkingApiClient.delete(`/parking-lots/${lotId}/zones/${zoneId}`);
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
      const res = await parkingApiClient.get<ManagedSlotDto[]>(`/parking-lots/${lotId}/zones/${zoneId}/slots`);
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
      const res = await parkingApiClient.get<ManagedSlotDto>(`/parking-lots/${lotId}/slots/${slotId}`);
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
        `/parking-lots/${lotId}/zones/${zoneId}/slots/bulk`,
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
    data: UpdateSlotRequest
  ): Promise<ManagedSlotDto | null> {
    try {
      const res = await parkingApiClient.put<ManagedSlotDto>(`/parking-lots/${lotId}/slots/${slotId}`, data);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] updateSlot error:`, err);
      return null;
    }
  }

  /**
   * Xóa mềm ô đỗ (Admin only). Từ chối nếu ô đang Occupied hoặc Reserved.
   */
  static async deleteSlot(lotId: string, slotId: string): Promise<boolean> {
    try {
      await parkingApiClient.delete(`/parking-lots/${lotId}/slots/${slotId}`);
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
      const res = await parkingApiClient.get<LotPricingPolicy>(`/parking-lots/${lotId}/pricing`);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] getCurrentPricing(${lotId}) error:`, err);
      return null;
    }
  }

  /**
   * Lấy toàn bộ lịch sử các phiên bản bảng giá của bãi xe (Admin only)
   */
  static async getPricingHistory(lotId: string): Promise<LotPricingPolicy[]> {
    try {
      const res = await parkingApiClient.get<LotPricingPolicy[]>(`/parking-lots/${lotId}/pricing/history`);
      return res.data || [];
    } catch (err) {
      console.warn(`[ParkingLotService] getPricingHistory(${lotId}) error:`, err);
      return [];
    }
  }

  /**
   * Tạo phiên bản bảng giá mới cho bãi xe (Admin only, append-only không ghi đè)
   */
  static async updatePricing(lotId: string, data: UpdatePricingRequest): Promise<LotPricingPolicy | null> {
    try {
      const res = await parkingApiClient.put<LotPricingPolicy>(`/parking-lots/${lotId}/pricing`, data);
      return res.data || null;
    } catch (err) {
      console.warn(`[ParkingLotService] updatePricing(${lotId}) error:`, err);
      return null;
    }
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
   * Lưu sơ đồ bố cục bãi xe
   * @unimplemented Backend chưa cung cấp endpoint lưu sơ đồ nguyên tầng (/floors/{floorId}/layout).
   * Backend hiện tại quản lý vị trí ô đỗ theo Phân khu (Zones) và Ô đỗ (Slots).
   */
  static async saveLayout(
    lotId: string,
    floorId: string,
    layoutData: any
  ): Promise<{ success: boolean; isImplemented: boolean; message: string }> {
    console.warn(
      `[ParkingLotService] saveLayout(${lotId}, ${floorId}) - [UNIMPLEMENTED]: Backend chưa hỗ trợ endpoint lưu toàn bộ tầng.`
    );
    try {
      await parkingApiClient.post(`/parking-lots/${lotId}/floors/${floorId}/layout`, layoutData);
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

