import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { hub } = vi.hoisted(() => {
  const hub = {
    url: '',
    options: {} as { accessTokenFactory?: () => Promise<string> },
    handlers: {} as Record<string, (...args: any[]) => void>,
    reconnected: null as null | (() => void),
    closed: null as null | (() => void),
    builds: 0,
    connection: {
      state: 'Disconnected',
      start: vi.fn(),
      stop: vi.fn(),
      on: vi.fn(),
      onreconnected: vi.fn(),
      onclose: vi.fn(),
    },
  };
  return { hub };
});

vi.mock('@microsoft/signalr', () => ({
  HubConnectionState: { Connected: 'Connected', Disconnected: 'Disconnected' },
  LogLevel: { Information: 2, Warning: 3, Error: 4 },
  HubConnectionBuilder: class {
    withUrl(url: string, options: typeof hub.options) {
      hub.url = url;
      hub.options = options;
      return this;
    }
    withAutomaticReconnect() {
      return this;
    }
    configureLogging() {
      return this;
    }
    build() {
      hub.builds++;
      return hub.connection;
    }
  },
}));

vi.mock('../../api/notification.service', () => ({
  notificationService: { getUnreadCount: vi.fn() },
}));

import { notificationService } from '../../api/notification.service';
import { startNotificationHub, stopNotificationHub, isTokenExpired, hubLogger } from '../notification-hub.service';

const jwt = (exp: number) => `h.${btoa(JSON.stringify({ exp })).replace(/=+$/, '')}.s`;

describe('notification-hub.service', () => {
  const handlers = { onReceived: vi.fn(), onResync: vi.fn() };

  beforeEach(async () => {
    await stopNotificationHub();
    hub.builds = 0;
    hub.connection.state = 'Disconnected';
    hub.connection.start.mockImplementation(async () => {
      hub.connection.state = 'Connected';
    });
    hub.connection.stop.mockResolvedValue(undefined);
    hub.connection.on.mockImplementation((event: string, cb: (...args: any[]) => void) => {
      hub.handlers[event] = cb;
    });
    hub.connection.onreconnected.mockImplementation((cb: () => void) => {
      hub.reconnected = cb;
    });
    hub.connection.onclose.mockImplementation((cb: () => void) => {
      hub.closed = cb;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('start_ShouldConnectToHubOnceAndForwardEvents', async () => {
    // Act
    await startNotificationHub(handlers);
    await startNotificationHub(handlers);

    // Assert
    expect(hub.url).toBe('http://localhost:8080/hubs/notifications');
    expect(hub.builds).toBe(1);
    expect(hub.connection.start).toHaveBeenCalledTimes(1);
    hub.handlers.NotificationReceived({ id: 'n1' });
    expect(handlers.onReceived).toHaveBeenCalledWith({ id: 'n1' });
    hub.reconnected?.();
    expect(handlers.onResync).toHaveBeenCalled();
  });

  it('accessTokenFactory_WhenTokenValid_ShouldReturnStoredToken', async () => {
    const token = jwt(Math.floor(Date.now() / 1000) + 600);
    localStorage.setItem('spacein_access_token', token);
    await startNotificationHub(handlers);

    expect(await hub.options.accessTokenFactory!()).toBe(token);
    expect(notificationService.getUnreadCount).not.toHaveBeenCalled();
  });

  it('accessTokenFactory_WhenTokenExpired_ShouldTriggerRefreshAndReturnNewToken', async () => {
    localStorage.setItem('spacein_access_token', jwt(1));
    vi.mocked(notificationService.getUnreadCount).mockImplementation(async () => {
      localStorage.setItem('spacein_access_token', 'fresh');
      return 0;
    });
    await startNotificationHub(handlers);

    expect(await hub.options.accessTokenFactory!()).toBe('fresh');
  });

  it('accessTokenFactory_WhenRefreshFailsOrNoToken_ShouldNotThrow', async () => {
    localStorage.setItem('spacein_access_token', jwt(1));
    vi.mocked(notificationService.getUnreadCount).mockRejectedValue(new Error('401'));
    await startNotificationHub(handlers);

    expect(await hub.options.accessTokenFactory!()).toBe(jwt(1));
    localStorage.clear();
    expect(await hub.options.accessTokenFactory!()).toBe('');
  });

  it('hubLogger_ShouldDropOnlyStopDuringNegotiation_AndForwardWarningPlus', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});

    hubLogger.log(4, 'Failed to start the connection: Error: The connection was stopped during negotiation.');
    hubLogger.log(2, 'Connection started.');
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();

    hubLogger.log(4, 'Failed to start the connection: Error: 401 Unauthorized');
    hubLogger.log(3, 'Connection lost, reconnecting.');
    expect(error).toHaveBeenCalledWith('[NotificationHub] Failed to start the connection: Error: 401 Unauthorized');
    expect(warn).toHaveBeenCalledWith('[NotificationHub] Connection lost, reconnecting.');

    error.mockRestore();
    warn.mockRestore();
    info.mockRestore();
  });

  it('isTokenExpired_ShouldHandleMalformedAndMissingExp', () => {
    expect(isTokenExpired('garbage')).toBe(false);
    expect(isTokenExpired(`h.${btoa('{}')}.s`)).toBe(false);
    expect(isTokenExpired(jwt(100), 100_000)).toBe(true);
    expect(isTokenExpired(jwt(101), 100_000)).toBe(false);
  });

  it('start_WhenConnectFails_ShouldRetryLater', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    hub.connection.start.mockRejectedValueOnce(new Error('down'));

    await startNotificationHub(handlers);
    expect(hub.connection.state).toBe('Disconnected');

    await vi.advanceTimersByTimeAsync(5000);
    expect(hub.connection.start).toHaveBeenCalledTimes(2);
    expect(hub.connection.state).toBe('Connected');
  });

  it('onclose_WhileWanted_ShouldRestart_ButNotAfterStop', async () => {
    vi.useFakeTimers();
    await startNotificationHub(handlers);
    hub.connection.state = 'Disconnected';

    hub.closed?.();
    hub.closed?.();
    await vi.advanceTimersByTimeAsync(5000);
    expect(hub.connection.start).toHaveBeenCalledTimes(2);

    await stopNotificationHub();
    hub.connection.state = 'Disconnected';
    hub.closed?.();
    await vi.advanceTimersByTimeAsync(5000);
    expect(hub.connection.start).toHaveBeenCalledTimes(2);
    expect(hub.connection.stop).toHaveBeenCalled();
  });

  it('start_WhenStoppedBeforeStartRejects_ShouldNotWarnOrRestart', async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let rejectStart: (err: Error) => void = () => {};
    hub.connection.start.mockImplementationOnce(() => new Promise((_, rej) => (rejectStart = rej)));

    // StrictMode: mount starts, unmount stops before the negotiation settles
    const starting = startNotificationHub(handlers);
    await stopNotificationHub();
    rejectStart(new Error('stopped during negotiation'));
    await starting;
    await vi.advanceTimersByTimeAsync(5000);

    expect(warn).not.toHaveBeenCalled();
    expect(hub.connection.start).toHaveBeenCalledTimes(1);
  });

  it('stop_ShouldCancelPendingRestartAndIgnoreStopErrors', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    hub.connection.start.mockRejectedValueOnce(new Error('down'));
    hub.connection.stop.mockRejectedValueOnce(new Error('already closed'));
    await startNotificationHub(handlers);

    await stopNotificationHub();
    await vi.advanceTimersByTimeAsync(5000);

    expect(hub.connection.start).toHaveBeenCalledTimes(1);
  });
});
