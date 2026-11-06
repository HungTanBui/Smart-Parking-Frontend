import * as signalR from '@microsoft/signalr';
import { notificationService, type NotificationDto } from '../api/notification.service';

const HUB_URL = import.meta.env.VITE_NOTIFICATION_HUB_URL || 'http://localhost:8080/hubs/notifications';
const ACCESS_TOKEN_KEY = 'spacein_access_token';
const RESTART_DELAY_MS = 5000;

export interface NotificationHubHandlers {
  onReceived: (notification: NotificationDto) => void;
  /** Called after a reconnect: events sent while offline were missed, so the caller re-reads the count. */
  onResync: () => void;
}

let connection: signalR.HubConnection | null = null;
let wanted = false;
let restartTimer: ReturnType<typeof setTimeout> | null = null;

export const isTokenExpired = (token: string, now = Date.now()): boolean => {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' && payload.exp * 1000 <= now;
  } catch {
    return false;
  }
};

async function currentAccessToken(): Promise<string> {
  const token = localStorage.getItem(ACCESS_TOKEN_KEY);
  if (token && isTokenExpired(token)) {
    // apiClient refreshes the token pair on a 401 and stores it; any authenticated call triggers that once
    await notificationService.getUnreadCount().catch(() => undefined);
  }
  return localStorage.getItem(ACCESS_TOKEN_KEY) ?? '';
}

/** Console logger at Warning+, minus the Error SignalR logs when stop() lands during negotiate (StrictMode, logout). */
export const hubLogger: signalR.ILogger = {
  log(level, message) {
    if (level < signalR.LogLevel.Warning) return;
    // expected and already handled by connect(); SignalR logs it at Error before rejecting start()
    if (message.includes('The connection was stopped during negotiation')) return;
    (level >= signalR.LogLevel.Error ? console.error : console.warn)(`[NotificationHub] ${message}`);
  },
};

async function connect(): Promise<void> {
  const c = connection;
  if (!c || c.state !== signalR.HubConnectionState.Disconnected) return;
  try {
    await c.start();
  } catch (err) {
    // A stop() during start (StrictMode double mount, logout) rejects this start; that connection is gone, so stay quiet
    if (c !== connection) return;
    console.warn('[NotificationHub] Could not connect:', err);
    scheduleRestart();
  }
}

function scheduleRestart() {
  if (!wanted || restartTimer) return;
  restartTimer = setTimeout(() => {
    restartTimer = null;
    void connect();
  }, RESTART_DELAY_MS);
}

/** Opens the user's notification connection (one per signed-in session). */
export async function startNotificationHub(handlers: NotificationHubHandlers): Promise<void> {
  wanted = true;
  if (!connection) {
    connection = new signalR.HubConnectionBuilder()
      .withUrl(HUB_URL, { accessTokenFactory: currentAccessToken })
      .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
      .configureLogging(hubLogger)
      .build();
    connection.on('NotificationReceived', handlers.onReceived);
    connection.onreconnected(() => handlers.onResync());
    // The server closes the connection when the token expires; reconnecting asks the factory for a fresh one
    connection.onclose(() => scheduleRestart());
  }
  await connect();
}

export async function stopNotificationHub(): Promise<void> {
  wanted = false;
  if (restartTimer) clearTimeout(restartTimer);
  restartTimer = null;
  const closing = connection;
  connection = null;
  await closing?.stop().catch(() => undefined);
}
