import { createApiClient } from './apiClient';

/** Notification Service is only reached through the Gateway (REST and hub share one origin). */
export const NOTIFICATION_API_URL = import.meta.env.VITE_NOTIFICATION_API_URL || 'http://localhost:8080/api/v1';

const notificationApi = createApiClient(NOTIFICATION_API_URL);

export type NotificationCategory = 'Booking' | 'Payment' | 'Session' | 'Violation';

export interface NotificationDto {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  linkUrl?: string | null;
  priority?: 'Normal' | 'High';
  isRead: boolean;
  createdAt: string;
}

export interface NotificationPage {
  items: NotificationDto[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface NotificationPreferences {
  emailEnabled: boolean;
  pushEnabled?: boolean;
}

export interface PushConfigDto {
  webPushEnabled: boolean;
  vapidPublicKey?: string | null;
}

export interface RegisterPushDeviceRequest {
  platform: 'WebPush' | 'Fcm';
  endpointOrToken: string;
  p256dh?: string;
  auth?: string;
  deviceName?: string;
}

export interface PushDeviceDto {
  id: string;
  platform: 'WebPush' | 'Fcm';
  endpointOrToken: string;
  deviceName?: string | null;
  createdAt: string;
}

export interface NotificationListQuery {
  page?: number;
  pageSize?: number;
  unreadOnly?: boolean;
}

/** The one place that maps the BE paged body; adjust here if the contract shape changes. */
export const toNotificationPage = (
  data: Partial<NotificationPage> | null | undefined,
  query: Required<NotificationListQuery>
): NotificationPage => {
  const items = data?.items ?? [];
  return {
    items,
    page: data?.page ?? query.page,
    pageSize: data?.pageSize ?? query.pageSize,
    totalCount: data?.totalCount ?? items.length,
  };
};

export const notificationService = {
  async list(query: NotificationListQuery = {}): Promise<NotificationPage> {
    const q = { page: 1, pageSize: 20, unreadOnly: false, ...query };
    const params = new URLSearchParams({
      page: String(q.page),
      pageSize: String(q.pageSize),
      unreadOnly: String(q.unreadOnly),
    });
    const res = await notificationApi.get<NotificationPage>(`/notifications?${params}`);
    return toNotificationPage(res.data, q);
  },

  async getUnreadCount(): Promise<number> {
    const res = await notificationApi.get<{ count: number }>('/notifications/unread-count');
    return res.data?.count ?? 0;
  },

  async markRead(id: string): Promise<void> {
    await notificationApi.patch(`/notifications/${encodeURIComponent(id)}/read`);
  },

  async markAllRead(): Promise<void> {
    await notificationApi.patch('/notifications/read-all');
  },

  async getPreferences(): Promise<NotificationPreferences> {
    const res = await notificationApi.get<NotificationPreferences>('/notifications/preferences');
    return {
      emailEnabled: res.data?.emailEnabled ?? true,
      pushEnabled: res.data?.pushEnabled ?? true,
    };
  },

  async updatePreferences(preferences: NotificationPreferences): Promise<NotificationPreferences> {
    const res = await notificationApi.put<NotificationPreferences>('/notifications/preferences', preferences);
    return {
      emailEnabled: res.data?.emailEnabled ?? preferences.emailEnabled,
      pushEnabled: res.data?.pushEnabled ?? preferences.pushEnabled,
    };
  },

  async getPushConfig(): Promise<PushConfigDto> {
    const res = await notificationApi.get<PushConfigDto>('/notifications/push-config');
    return {
      webPushEnabled: res.data?.webPushEnabled ?? false,
      vapidPublicKey: res.data?.vapidPublicKey ?? null,
    };
  },

  async registerPushDevice(payload: RegisterPushDeviceRequest): Promise<PushDeviceDto | null> {
    const res = await notificationApi.post<PushDeviceDto>('/notifications/devices', payload);
    return res.data ?? null;
  },

  async unregisterPushDevice(endpointOrToken: string): Promise<void> {
    await notificationApi.post('/notifications/devices/unregister', { endpointOrToken });
  },
};

/** Only same-site relative paths are followed; "//host" would leave the app, and browsers read "\" as "/". */
export const isInternalLink = (url?: string | null): url is string =>
  !!url && url.startsWith('/') && !url.startsWith('//') && !url.includes('\\');
