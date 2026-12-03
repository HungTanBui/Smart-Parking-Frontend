import * as signalR from '@microsoft/signalr';
import { bus } from '@/three-engine/building/core/EventBus.js';
import type { ParkingSlotApiDto } from '../api/parking-spot.service';

const HUB_URL = import.meta.env.VITE_PARKING_HUB_URL || 'http://localhost:5002/hubs/parking';

type SlotStatusListener = (slot: ParkingSlotApiDto) => void;
type SlotsBatchListener = (lotId: string, floorId: string, slots: ParkingSlotApiDto[]) => void;
type FloorCapacityListener = (floorId: string, availableCount: number, totalCount: number) => void;
type FloorLayoutListener = (lotId: string, floorId: string) => void;
type DashboardUpdatedListener = (lotId: string, reason: string) => void;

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
  private static slotsBatchListeners = new Set<SlotsBatchListener>();
  private static capacityListeners = new Set<FloorCapacityListener>();
  private static floorLayoutListeners = new Set<FloorLayoutListener>();
  private static dashboardUpdatedListeners = new Set<DashboardUpdatedListener>();
  private static reconnectListeners = new Set<() => void>();
  private static staffListeners = new Set<StaffAssignmentListener>();
  private static isConnecting = false;
  private static startPromise: Promise<signalR.HubConnection | null> | null = null;
  private static joinedStaffGroups = new Set<string>();
  private static joinedLotGroups = new Set<string>();
  private static joinedFloorGroups = new Set<string>();

  /**
   * Khởi động kết nối SignalR Hub nếu chưa kết nối
   */
  public static async startConnection(): Promise<signalR.HubConnection | null> {
    if (this.connection && this.connection.state === signalR.HubConnectionState.Connected) {
      return this.connection;
    }

    if (this.isConnecting) {
      return this.startPromise ?? this.connection;
    }

    this.isConnecting = true;

    const connectTask = (async (): Promise<signalR.HubConnection | null> => {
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
          this.connection.on('SlotStatusChanged', (slot: ParkingSlotApiDto) => this.publishSlotUpdate(slot));

          // Lắng nghe sự kiện cập nhật hàng loạt ô đỗ
          this.connection.on('SlotsBatchUpdated', (lotId: string, floorId: string, slots: ParkingSlotApiDto[]) => {
            slots.forEach((slot) => this.publishSlotUpdate(slot));
            this.slotsBatchListeners.forEach((listener) => {
              try {
                listener(lotId, floorId, slots);
              } catch (err) {
                console.error('[SignalRService] Lỗi trong slots batch listener:', err);
              }
            });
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

          // Lắng nghe sự kiện cập nhật sơ đồ / sức chứa tầng
          this.connection.on('FloorLayoutUpdated', (lotId: string, floorId: string) => {
            this.floorLayoutListeners.forEach((listener) => {
              try {
                listener(lotId, floorId);
              } catch (err) {
                console.error('[SignalRService] Lỗi trong floor layout listener:', err);
              }
            });
          });

          // Lắng nghe sự kiện làm mới số liệu dashboard theo bãi (doanh thu, trạng thái tầng...)
          this.connection.on('DashboardUpdated', (lotId: string, reason: string) => {
            this.dashboardUpdatedListeners.forEach((listener) => {
              try {
                listener(lotId, reason);
              } catch (err) {
                console.error('[SignalRService] Lỗi trong dashboard listener:', err);
              }
            });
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
            void this.rejoinDesiredGroups();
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
        this.startPromise = null;
      }
    })();

    this.startPromise = connectTask;
    return connectTask;
  }

  /**
   * Trả về true nếu kết nối SignalR hiện đang ở trạng thái Connected.
   */
  public static isConnected(): boolean {
    return this.connection?.state === signalR.HubConnectionState.Connected;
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

  private static publishSlotUpdate(slot: ParkingSlotApiDto) {
    this.slotListeners.forEach((listener) => {
      try {
        listener(slot);
      } catch (err) {
        console.error('[SignalRService] Lỗi trong slot listener:', err);
      }
    });
    bus.emit('slot:realtime-updated', slot);
  }

  /**
   * Đăng ký lắng nghe sự kiện SlotsBatchUpdated
   */
  public static onSlotsBatchUpdated(listener: SlotsBatchListener): () => void {
    this.slotsBatchListeners.add(listener);
    this.startConnection();
    return () => {
      this.slotsBatchListeners.delete(listener);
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

  /**
   * Đăng ký lắng nghe sự kiện FloorLayoutUpdated
   */
  public static onFloorLayoutUpdated(listener: FloorLayoutListener): () => void {
    this.floorLayoutListeners.add(listener);
    this.startConnection();
    return () => {
      this.floorLayoutListeners.delete(listener);
    };
  }

  /**
   * Đăng ký lắng nghe sự kiện DashboardUpdated (thay đổi doanh thu, giao dịch, trạng thái bãi)
   */
  public static onDashboardUpdated(listener: DashboardUpdatedListener): () => void {
    this.dashboardUpdatedListeners.add(listener);
    this.startConnection();
    return () => {
      this.dashboardUpdatedListeners.delete(listener);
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

  private static async rejoinDesiredGroups() {
    if (this.connection?.state !== signalR.HubConnectionState.Connected) return;
    await Promise.allSettled([
      ...[...this.joinedStaffGroups].map((id) => this.connection!.invoke('JoinStaffGroup', id)),
      ...[...this.joinedLotGroups].map((id) => this.connection!.invoke('JoinLotGroup', id)),
      ...[...this.joinedFloorGroups].map((id) => this.connection!.invoke('JoinFloorGroup', id)),
    ]);
  }

  private static async ensureGroupJoined(set: Set<string>, hubMethod: string, groupId: string, logName: string) {
    if (!groupId) return;
    set.add(groupId);
    const conn = this.connection?.state === signalR.HubConnectionState.Connected
      ? this.connection
      : await this.startConnection();
    if (!set.has(groupId)) return;
    if (conn?.state === signalR.HubConnectionState.Connected) {
      try {
        await conn.invoke(hubMethod, groupId);
      } catch (err) {
        console.warn(`[SignalRService] Lỗi khi ${logName} ${groupId}:`, err);
      }
    }
  }

  private static async leaveGroup(set: Set<string>, hubMethod: string, groupId: string, logName: string) {
    set.delete(groupId);
    if (this.connection?.state === signalR.HubConnectionState.Connected) {
      try {
        await this.connection.invoke(hubMethod, groupId);
      } catch (err) {
        console.warn(`[SignalRService] Lỗi khi ${logName} ${groupId}:`, err);
      }
    }
  }

  public static async joinStaffGroup(staffUserId: string) {
    await this.ensureGroupJoined(this.joinedStaffGroups, 'JoinStaffGroup', staffUserId, 'joinStaffGroup');
  }

  public static async leaveStaffGroup(staffUserId: string) {
    await this.leaveGroup(this.joinedStaffGroups, 'LeaveStaffGroup', staffUserId, 'leaveStaffGroup');
  }

  public static async joinLotGroup(lotId: string) {
    await this.ensureGroupJoined(this.joinedLotGroups, 'JoinLotGroup', lotId, 'joinLotGroup');
  }

  public static async leaveLotGroup(lotId: string) {
    await this.leaveGroup(this.joinedLotGroups, 'LeaveLotGroup', lotId, 'leaveLotGroup');
  }

  public static async joinFloorGroup(floorId: string) {
    await this.ensureGroupJoined(this.joinedFloorGroups, 'JoinFloorGroup', floorId, 'joinFloorGroup');
  }

  public static async leaveFloorGroup(floorId: string) {
    await this.leaveGroup(this.joinedFloorGroups, 'LeaveFloorGroup', floorId, 'leaveFloorGroup');
  }
}

