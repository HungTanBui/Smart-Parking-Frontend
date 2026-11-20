import * as signalR from '@microsoft/signalr';
import { bus } from '@/three-engine/building/core/EventBus.js';
import type { ParkingSlotApiDto } from '../api/parking-spot.service';

const HUB_URL = import.meta.env.VITE_PARKING_HUB_URL || 'http://localhost:5002/hubs/parking';

type SlotStatusListener = (slot: ParkingSlotApiDto) => void;
type FloorCapacityListener = (floorId: string, availableCount: number, totalCount: number) => void;

export interface StaffAssignmentNotification {
  staffUserId: string;
  parkingLotId: string;
  lotName: string;
  lotCode: string;
  note?: string;
  effectiveTime: string;
}

type StaffAssignmentListener = (notification: StaffAssignmentNotification) => void;

export class SignalRService {
  private static connection: signalR.HubConnection | null = null;
  private static slotListeners = new Set<SlotStatusListener>();
  private static capacityListeners = new Set<FloorCapacityListener>();
  private static reconnectListeners = new Set<() => void>();
  private static staffListeners = new Set<StaffAssignmentListener>();
  private static isConnecting = false;

  /**
   * Khởi động kết nối SignalR Hub nếu chưa kết nối
   */
  public static async startConnection(): Promise<signalR.HubConnection | null> {
    if (this.connection && this.connection.state === signalR.HubConnectionState.Connected) {
      return this.connection;
    }

    if (this.isConnecting) {
      return this.connection;
    }

    this.isConnecting = true;

    try {
      if (!this.connection) {
        this.connection = new signalR.HubConnectionBuilder()
          .withUrl(HUB_URL, {
            skipNegotiation: false,
            transport: signalR.HttpTransportType.WebSockets | signalR.HttpTransportType.LongPolling,
          })
          .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
          .configureLogging(signalR.LogLevel.Warning)
          .build();

        // Lắng nghe sự kiện thay đổi trạng thái ô đỗ
        this.connection.on('SlotStatusChanged', (slot: ParkingSlotApiDto) => {
          this.slotListeners.forEach((listener) => {
            try {
              listener(slot);
            } catch (err) {
              console.error('[SignalRService] Lỗi trong slot listener:', err);
            }
          });

          // Phát ra EventBus toàn cục để 3D engine và các component nhận được
          bus.emit('slot:realtime-updated', slot);
        });

        // Lắng nghe sự kiện thay đổi sức chứa tầng
        this.connection.on('FloorCapacityChanged', (floorId: string, availableCount: number, totalCount: number) => {
          this.capacityListeners.forEach((listener) => {
            try {
              listener(floorId, availableCount, totalCount);
            } catch (err) {
              console.error('[SignalRService] Lỗi trong capacity listener:', err);
            }
          });

          bus.emit('floor:capacity-updated', { floorId, availableCount, totalCount });
        });

        // Lắng nghe sự kiện điều chuyển / phân công nhân viên (Live Transfer)
        this.connection.on('StaffAssignmentChanged', (notification: StaffAssignmentNotification) => {
          this.staffListeners.forEach((listener) => {
            try {
              listener(notification);
            } catch (err) {
              console.error('[SignalRService] Lỗi trong staff listener:', err);
            }
          });
        });

        this.connection.onreconnected((connectionId) => {
          console.info('[SignalRService] Đã kết nối lại thành công, connectionId:', connectionId);
          this.reconnectListeners.forEach((listener) => listener());
        });

        this.connection.onclose((err) => {
          if (err) {
            console.warn('[SignalRService] Kết nối bị ngắt:', err);
          }
        });
      }

      if (this.connection.state === signalR.HubConnectionState.Disconnected) {
        await this.connection.start();
        console.info('[SignalRService] Kết nối SignalR thành công tới:', HUB_URL);
      }

      return this.connection;
    } catch (err) {
      console.warn('[SignalRService] Không thể kết nối tới SignalR Hub (Backend có thể chưa chạy):', err);
      return null;
    } finally {
      this.isConnecting = false;
    }
  }

  /**
   * Đăng ký lắng nghe sự kiện SlotStatusChanged
   * Trả về hàm huỷ đăng ký
   */
  public static onSlotStatusChanged(listener: SlotStatusListener): () => void {
    this.slotListeners.add(listener);
    // Tự động đảm bảo kết nối đã được mở
    this.startConnection();
    return () => {
      this.slotListeners.delete(listener);
    };
  }

  /**
   * Đăng ký lắng nghe sự kiện FloorCapacityChanged
   */
  public static onFloorCapacityChanged(listener: FloorCapacityListener): () => void {
    this.capacityListeners.add(listener);
    this.startConnection();
    return () => {
      this.capacityListeners.delete(listener);
    };
  }

  public static onReconnected(listener: () => void): () => void {
    this.reconnectListeners.add(listener);
    return () => {
      this.reconnectListeners.delete(listener);
    };
  }

  /**
   * Đăng ký lắng nghe sự kiện điều chuyển / phân công nhân viên (StaffAssignmentChanged)
   */
  public static onStaffAssignmentChanged(listener: StaffAssignmentListener): () => void {
    this.staffListeners.add(listener);
    this.startConnection();
    return () => {
      this.staffListeners.delete(listener);
    };
  }

  public static async joinStaffGroup(staffUserId: string) {
    if (this.connection?.state === signalR.HubConnectionState.Connected) {
      try {
        await this.connection.invoke('JoinStaffGroup', staffUserId);
      } catch (err) {
        console.warn(`[SignalRService] Lỗi khi joinStaffGroup ${staffUserId}:`, err);
      }
    }
  }

  public static async leaveStaffGroup(staffUserId: string) {
    if (this.connection?.state === signalR.HubConnectionState.Connected) {
      try {
        await this.connection.invoke('LeaveStaffGroup', staffUserId);
      } catch (err) {
        console.warn(`[SignalRService] Lỗi khi leaveStaffGroup ${staffUserId}:`, err);
      }
    }
  }

  public static async joinLotGroup(lotId: string) {
    if (this.connection?.state === signalR.HubConnectionState.Connected) {
      try {
        await this.connection.invoke('JoinLotGroup', lotId);
      } catch (err) {
        console.warn(`[SignalRService] Lỗi khi joinLotGroup ${lotId}:`, err);
      }
    }
  }

  public static async leaveLotGroup(lotId: string) {
    if (this.connection?.state === signalR.HubConnectionState.Connected) {
      try {
        await this.connection.invoke('LeaveLotGroup', lotId);
      } catch (err) {
        console.warn(`[SignalRService] Lỗi khi leaveLotGroup ${lotId}:`, err);
      }
    }
  }

  public static async joinFloorGroup(floorId: string) {
    if (this.connection?.state === signalR.HubConnectionState.Connected) {
      try {
        await this.connection.invoke('JoinFloorGroup', floorId);
      } catch (err) {
        console.warn(`[SignalRService] Lỗi khi joinFloorGroup ${floorId}:`, err);
      }
    }
  }

  public static async leaveFloorGroup(floorId: string) {
    if (this.connection?.state === signalR.HubConnectionState.Connected) {
      try {
        await this.connection.invoke('LeaveFloorGroup', floorId);
      } catch (err) {
        console.warn(`[SignalRService] Lỗi khi leaveFloorGroup ${floorId}:`, err);
      }
    }
  }
}

