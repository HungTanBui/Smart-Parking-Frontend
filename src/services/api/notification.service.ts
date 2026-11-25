import { createApiClient } from './apiClient';

/** Notification Service is only reached through the Gateway (REST and hub share one origin). */
export const NOTIFICATION_API_URL = import.meta.env.VITE_NOTIFICATION_API_URL || 'http://localhost:8080/api/v1';

const notificationApi = createApiClient(NOTIFICATION_API_URL);

export type NotificationCategory = 'Booking' | 'Payment' | 'Session';

export interface NotificationDto {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  linkUrl?: string | null;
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
    return { emailEnabled: res.data?.emailEnabled ?? true };
  },

  async updatePreferences(preferences: NotificationPreferences): Promise<NotificationPreferences> {
    const res = await notificationApi.put<NotificationPreferences>('/notifications/preferences', preferences);
    return { emailEnabled: res.data?.emailEnabled ?? preferences.emailEnabled };
  },
};

/** Only same-site relative paths are followed; "//host" would leave the app, and browsers read "\" as "/". */
export const isInternalLink = (url?: string | null): url is string =>
  !!url && url.startsWith('/') && !url.startsWith('//') && !url.includes('\\');
