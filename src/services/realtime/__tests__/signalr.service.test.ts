import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockConnection, MockHubConnectionBuilder, eventHandlers, getReconnectedCb, getCloseCb } =
  vi.hoisted(() => {
    const eventHandlers: Record<string, Function> = {};
    let reconnectedCb: Function | null = null;
    let closeCb: Function | null = null;

    const mockConnection = {
      state: 'Disconnected',
      start: vi.fn().mockImplementation(async () => {
        mockConnection.state = 'Connected';
      }),
      on: vi.fn((event: string, callback: Function) => {
        eventHandlers[event] = callback;
      }),
      onreconnected: vi.fn((cb: Function) => {
        reconnectedCb = cb;
      }),
      onclose: vi.fn((cb: Function) => {
        closeCb = cb;
      }),
      invoke: vi.fn().mockResolvedValue(true),
    };

    class MockHubConnectionBuilder {
      withUrl() {
        return this;
      }
      withAutomaticReconnect() {
        return this;
      }
      configureLogging() {
        return this;
      }
      build() {
        return mockConnection;
      }
    }

    return {
      mockConnection,
      MockHubConnectionBuilder,
      eventHandlers,
      getReconnectedCb: () => reconnectedCb,
      getCloseCb: () => closeCb,
    };
  });

vi.mock('@microsoft/signalr', () => ({
  HubConnectionState: {
    Connected: 'Connected',
    Disconnected: 'Disconnected',
    Connecting: 'Connecting',
    Reconnecting: 'Reconnecting',
  },
  HttpTransportType: {
    WebSockets: 1,
    LongPolling: 4,
  },
  LogLevel: {
    Warning: 2,
  },
  HubConnectionBuilder: MockHubConnectionBuilder,
}));

import { bus } from '@/three-engine/building/core/EventBus.js';
import { SignalRService } from '../signalr.service';

describe('SignalRService', () => {
  beforeEach(() => {
    mockConnection.state = 'Disconnected';
    mockConnection.start.mockClear();
    mockConnection.invoke.mockClear();

    // Reset static state
    (SignalRService as any).connection = null;
    (SignalRService as any).isConnecting = false;
    (SignalRService as any).startPromise = null;
    (SignalRService as any).slotListeners = new Set();
    (SignalRService as any).slotsBatchListeners = new Set();
    (SignalRService as any).capacityListeners = new Set();
    (SignalRService as any).floorLayoutListeners = new Set();
    (SignalRService as any).dashboardUpdatedListeners = new Set();
    (SignalRService as any).reconnectListeners = new Set();
    (SignalRService as any).staffListeners = new Set();
    (SignalRService as any).joinedStaffGroups = new Set();
    (SignalRService as any).joinedLotGroups = new Set();
    (SignalRService as any).joinedFloorGroups = new Set();
  });

  it('startConnection should build connection, bind events, and start successfully', async () => {
    // Arrange
    const busEmitSpy = vi.spyOn(bus, 'emit');

    // Act
    const conn = await SignalRService.startConnection();

    // Assert
    expect(conn).toBe(mockConnection);
    expect(mockConnection.start).toHaveBeenCalledTimes(1);
    expect(eventHandlers['SlotStatusChanged']).toBeDefined();
    expect(eventHandlers['SlotsBatchUpdated']).toBeDefined();
    expect(eventHandlers['FloorCapacityChanged']).toBeDefined();
    expect(eventHandlers['FloorLayoutUpdated']).toBeDefined();
    expect(eventHandlers['DashboardUpdated']).toBeDefined();
    expect(SignalRService.isConnected()).toBe(true);

    // Trigger reconnected & close callbacks to cover listeners
    getReconnectedCb()?.('conn-new-1');
    getCloseCb()?.(new Error('Network drop'));

    // Simulate SlotStatusChanged event
    const sampleSlot: any = { id: 's1', slotCode: 'A-01', status: 1 };
    eventHandlers['SlotStatusChanged'](sampleSlot);
    expect(busEmitSpy).toHaveBeenCalledWith('slot:realtime-updated', sampleSlot);

    // Simulate FloorCapacityChanged event
    eventHandlers['FloorCapacityChanged']('floor-1', 10, 50);
    expect(busEmitSpy).toHaveBeenCalledWith('floor:capacity-updated', {
      floorId: 'floor-1',
      availableCount: 10,
      totalCount: 50,
    });
  });

  it('startConnection should return existing connection if already Connected or Connecting', async () => {
    // Arrange
    (SignalRService as any).connection = mockConnection;
    mockConnection.state = 'Connected';

    // Act
    const conn1 = await SignalRService.startConnection();

    mockConnection.state = 'Disconnected';
    (SignalRService as any).isConnecting = true;
    const conn2 = await SignalRService.startConnection();

    // Assert
    expect(conn1).toBe(mockConnection);
    expect(conn2).toBe(mockConnection);
    expect(mockConnection.start).not.toHaveBeenCalled();
  });

  it('startConnection should catch connection errors and return null', async () => {
    // Arrange
    mockConnection.start.mockRejectedValueOnce(new Error('Connection failed'));

    // Act
    const result = await SignalRService.startConnection();

    // Assert
    expect(result).toBeNull();
    expect((SignalRService as any).isConnecting).toBe(false);
  });

  it('onSlotStatusChanged should register and unregister subscriber', async () => {
    // Arrange
    const listener = vi.fn();
    const unsubscribe = SignalRService.onSlotStatusChanged(listener);
    await SignalRService.startConnection();

    // Act
    const sampleSlot: any = { id: 's2', slotCode: 'A-02', status: 0 };
    eventHandlers['SlotStatusChanged'](sampleSlot);

    // Assert
    expect(listener).toHaveBeenCalledWith(sampleSlot);

    // Act: Unsubscribe
    unsubscribe();
    eventHandlers['SlotStatusChanged'](sampleSlot);
    expect(listener).toHaveBeenCalledTimes(1); // not called again
  });

  it('onFloorCapacityChanged should register and unregister subscriber', async () => {
    // Arrange
    const listener = vi.fn();
    const unsubscribe = SignalRService.onFloorCapacityChanged(listener);
    await SignalRService.startConnection();

    // Act
    eventHandlers['FloorCapacityChanged']('floor-2', 5, 20);

    // Assert
    expect(listener).toHaveBeenCalledWith('floor-2', 5, 20);

    // Act: Unsubscribe
    unsubscribe();
    eventHandlers['FloorCapacityChanged']('floor-2', 4, 20);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('listeners should safely catch errors thrown by subscribers without crashing', async () => {
    // Arrange
    const buggySlotListener = vi.fn().mockImplementation(() => {
      throw new Error('Bug in slot listener');
    });
    const buggyCapacityListener = vi.fn().mockImplementation(() => {
      throw new Error('Bug in capacity listener');
    });
    SignalRService.onSlotStatusChanged(buggySlotListener);
    SignalRService.onFloorCapacityChanged(buggyCapacityListener);
    await SignalRService.startConnection();

    // Act & Assert (Should not throw)
    expect(() => {
      eventHandlers['SlotStatusChanged']({ id: 's3', slotCode: 'C-01', status: 0 });
      eventHandlers['FloorCapacityChanged']('fl-3', 1, 10);
    }).not.toThrow();
  });

  it('group methods should invoke corresponding hub methods when connected', async () => {
    // Arrange
    await SignalRService.startConnection();
    mockConnection.state = 'Connected';

    // Act
    await SignalRService.joinLotGroup('lot-1');
    await SignalRService.leaveLotGroup('lot-1');
    await SignalRService.joinFloorGroup('fl-1');
    await SignalRService.leaveFloorGroup('fl-1');

    // Assert
    expect(mockConnection.invoke).toHaveBeenCalledWith('JoinLotGroup', 'lot-1');
    expect(mockConnection.invoke).toHaveBeenCalledWith('LeaveLotGroup', 'lot-1');
    expect(mockConnection.invoke).toHaveBeenCalledWith('JoinFloorGroup', 'fl-1');
    expect(mockConnection.invoke).toHaveBeenCalledWith('LeaveFloorGroup', 'fl-1');
  });

  it('group methods should gracefully catch errors when invoke fails', async () => {
    // Arrange
    await SignalRService.startConnection();
    mockConnection.state = 'Connected';
    mockConnection.invoke.mockRejectedValue(new Error('Hub disconnected'));

    // Act & Assert (should not throw)
    await expect(SignalRService.joinLotGroup('lot-1')).resolves.not.toThrow();
    await expect(SignalRService.leaveLotGroup('lot-1')).resolves.not.toThrow();
    await expect(SignalRService.joinFloorGroup('fl-1')).resolves.not.toThrow();
    await expect(SignalRService.leaveFloorGroup('fl-1')).resolves.not.toThrow();
  });

  it('onSlotsBatchUpdated, onFloorLayoutUpdated, and onDashboardUpdated subscribe, unsubscribe, and isolate errors', async () => {
    const batchListener = vi.fn();
    const layoutListener = vi.fn();
    const dashboardListener = vi.fn();
    const buggyDashboardListener = vi.fn(() => {
      throw new Error('Bug in dashboard listener');
    });

    const unsubBatch = SignalRService.onSlotsBatchUpdated(batchListener);
    const unsubLayout = SignalRService.onFloorLayoutUpdated(layoutListener);
    const unsubDash = SignalRService.onDashboardUpdated(dashboardListener);
    SignalRService.onDashboardUpdated(buggyDashboardListener);
    await SignalRService.startConnection();

    const slotsPayload = [{ id: 's1', slotCode: 'A-01' }] as any;
    eventHandlers['SlotsBatchUpdated']('lot-1', 'fl-1', slotsPayload);
    eventHandlers['FloorLayoutUpdated']('lot-1', 'fl-1');
    expect(() => eventHandlers['DashboardUpdated']('lot-1', 'revenue')).not.toThrow();

    expect(batchListener).toHaveBeenCalledWith('lot-1', 'fl-1', slotsPayload);
    expect(layoutListener).toHaveBeenCalledWith('lot-1', 'fl-1');
    expect(dashboardListener).toHaveBeenCalledWith('lot-1', 'revenue');

    unsubBatch();
    unsubLayout();
    unsubDash();

    eventHandlers['SlotsBatchUpdated']('lot-1', 'fl-1', slotsPayload);
    eventHandlers['FloorLayoutUpdated']('lot-1', 'fl-1');
    eventHandlers['DashboardUpdated']('lot-1', 'slot');

    expect(batchListener).toHaveBeenCalledTimes(1);
    expect(layoutListener).toHaveBeenCalledTimes(1);
    expect(dashboardListener).toHaveBeenCalledTimes(1);
  });

  it('handles onReconnected, onStaffAssignmentChanged, group rejoins, and edge guards', async () => {
    const reconnectListener = vi.fn();
    const unsubReconnect = SignalRService.onReconnected(reconnectListener);

    const staffListener = vi.fn();
    const buggyStaffListener = vi.fn(() => {
      throw new Error('staff err');
    });
    const unsubStaff = SignalRService.onStaffAssignmentChanged(staffListener);
    SignalRService.onStaffAssignmentChanged(buggyStaffListener);

    const buggyBatch = vi.fn(() => {
      throw new Error('batch err');
    });
    const buggyLayout = vi.fn(() => {
      throw new Error('layout err');
    });
    SignalRService.onSlotsBatchUpdated(buggyBatch);
    SignalRService.onFloorLayoutUpdated(buggyLayout);

    await SignalRService.startConnection();
    mockConnection.state = 'Connected';

    await SignalRService.joinStaffGroup('staff-1');
    await SignalRService.joinLotGroup('lot-1');
    await SignalRService.joinFloorGroup('fl-1');
    await SignalRService.joinLotGroup(''); // empty groupId ignored

    mockConnection.invoke.mockClear();
    getReconnectedCb()?.('conn-2');
    expect(reconnectListener).toHaveBeenCalledTimes(1);
    expect(mockConnection.invoke).toHaveBeenCalledWith('JoinStaffGroup', 'staff-1');
    expect(mockConnection.invoke).toHaveBeenCalledWith('JoinLotGroup', 'lot-1');
    expect(mockConnection.invoke).toHaveBeenCalledWith('JoinFloorGroup', 'fl-1');

    unsubReconnect();
    getReconnectedCb()?.('conn-3');
    expect(reconnectListener).toHaveBeenCalledTimes(1);

    const staffNote = {
      staffUserId: 'staff-1',
      parkingLotId: 'lot-1',
      lotName: 'A',
      lotCode: 'A',
      effectiveTime: '2026-11-26T00:00:00Z',
    };
    eventHandlers['StaffAssignmentChanged'](staffNote);
    expect(staffListener).toHaveBeenCalledWith(staffNote);
    unsubStaff();
    eventHandlers['StaffAssignmentChanged'](staffNote);
    expect(staffListener).toHaveBeenCalledTimes(1);

    expect(() => eventHandlers['SlotsBatchUpdated']('lot-1', 'fl-1', [])).not.toThrow();
    expect(() => eventHandlers['FloorLayoutUpdated']('lot-1', 'fl-1')).not.toThrow();
    expect(() => getCloseCb()?.()).not.toThrow();

    await SignalRService.leaveStaffGroup('staff-1');
    expect(mockConnection.invoke).toHaveBeenCalledWith('LeaveStaffGroup', 'staff-1');

    // Disconnected branches for rejoin and leaveGroup
    mockConnection.state = 'Disconnected';
    mockConnection.invoke.mockClear();
    await (SignalRService as any).rejoinDesiredGroups();
    await SignalRService.leaveLotGroup('lot-1');
    expect(mockConnection.invoke).not.toHaveBeenCalled();

    // Pending startPromise reuse and cancelled group join before connection resolves
    (SignalRService as any).connection = null;
    mockConnection.start.mockImplementationOnce(async () => {
      mockConnection.state = 'Connected';
    });
    const joinPromise = SignalRService.joinLotGroup('lot-cancel');
    await SignalRService.leaveLotGroup('lot-cancel');
    await joinPromise;
    expect(mockConnection.invoke).not.toHaveBeenCalledWith('JoinLotGroup', 'lot-cancel');

    // startPromise reuse when isConnecting is true
    (SignalRService as any).isConnecting = true;
    (SignalRService as any).startPromise = Promise.resolve(mockConnection);
    expect(await SignalRService.startConnection()).toBe(mockConnection);
    (SignalRService as any).isConnecting = false;
    (SignalRService as any).startPromise = null;

    // Reuses existing connection without rebuilding when disconnected, and skips start() when Reconnecting
    (SignalRService as any).connection = mockConnection;
    mockConnection.state = 'Disconnected';
    mockConnection.start.mockClear();
    await SignalRService.startConnection();
    expect(mockConnection.start).toHaveBeenCalledTimes(1);

    mockConnection.state = 'Reconnecting';
    mockConnection.start.mockClear();
    await SignalRService.startConnection();
    expect(mockConnection.start).not.toHaveBeenCalled();

    // ensureGroupJoined handles failed startConnection (conn === null) gracefully
    (SignalRService as any).connection = null;
    mockConnection.state = 'Disconnected';
    mockConnection.start.mockRejectedValueOnce(new Error('offline'));
    await expect(SignalRService.joinFloorGroup('fl-offline')).resolves.not.toThrow();
  });
});
