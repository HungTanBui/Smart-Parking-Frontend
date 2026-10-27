import { parkingApiClient, ApiResponse } from './apiClient';

export interface AssignedLotItem {
  lotId: string;
  lotName: string;
  lotCode: string;
  lotAddress: string;
  totalCapacity: number;
  availableSlots: number;
  assignedFrom: string;
  isActive: boolean;
  note?: string;
}

export interface StaffMyLotsResponse {
  staffUserId: string;
  role: string;
  isFullAccess: boolean;
  assignedLots: AssignedLotItem[];
}

export interface StaffAssignmentItem {
  id: string;
  staffUserId: string;
  parkingLotId: string;
  lotName: string;
  lotCode: string;
  assignedFrom: string;
  assignedTo?: string | null;
  isActive: boolean;
  assignedBy?: string | null;
  note?: string | null;
}

export interface AssignStaffRequest {
  staffUserId: string;
  parkingLotId: string;
  note?: string;
}

export interface TransferStaffRequest {
  staffUserId: string;
  targetLotId: string;
  note?: string;
}

export const staffAssignmentService = {
  /**
   * Lấy danh sách các bãi xe mà nhân viên hiện tại được phân công trực (Role Staff).
   * Nếu là Admin/Manager, backend trả về tất cả bãi kèm cờ isFullAccess = true.
   */
  async getMyAssignedLots(): Promise<ApiResponse<StaffMyLotsResponse>> {
    return parkingApiClient.get<StaffMyLotsResponse>('/staff-assignments/my-lots');
  },

  /**
   * Lấy lịch sử/danh sách phân công nhân viên vào các bãi xe (Dành cho Admin/Manager).
   */
  async getAssignments(params?: {
    parkingLotId?: string;
    staffUserId?: string;
    activeOnly?: boolean;
  }): Promise<ApiResponse<StaffAssignmentItem[]>> {
    const q = new URLSearchParams();
    if (params?.parkingLotId) q.append('parkingLotId', params.parkingLotId);
    if (params?.staffUserId) q.append('staffUserId', params.staffUserId);
    if (params?.activeOnly !== undefined) q.append('activeOnly', String(params.activeOnly));
    const query = q.toString() ? `?${q.toString()}` : '';
    return parkingApiClient.get<StaffAssignmentItem[]>(`/staff-assignments${query}`);
  },

  /**
   * Phân công một nhân viên vào bãi đỗ mới (Admin/Manager).
   */
  async assignStaff(data: AssignStaffRequest): Promise<ApiResponse<StaffAssignmentItem>> {
    return parkingApiClient.post<StaffAssignmentItem>('/staff-assignments/assign', data);
  },

  /**
   * Điều chuyển nhân viên từ bãi hiện tại sang bãi đích mới (Live Transfer).
   */
  async transferStaff(data: TransferStaffRequest): Promise<ApiResponse<StaffAssignmentItem>> {
    return parkingApiClient.post<StaffAssignmentItem>('/staff-assignments/transfer', data);
  },

  /**
   * Thu hồi phân công bãi trực của nhân viên.
   */
  async revokeAssignment(assignmentId: string, note?: string): Promise<ApiResponse<boolean>> {
    return parkingApiClient.post<boolean>(`/staff-assignments/${assignmentId}/revoke`, { note });
  },
};
