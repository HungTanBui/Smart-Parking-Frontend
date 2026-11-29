import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { notificationService, toNotificationPage, isInternalLink, NOTIFICATION_API_URL } from '../notification.service';

const okJson = (data: unknown) =>
  new Response(JSON.stringify({ success: true, message: 'OK', errorCode: null, data, timestamp: '2026-11-06T00:00:00Z' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

const sample = {
  id: 'n1',
  category: 'Booking' as const,
  title: 'Đặt chỗ thành công',
  body: 'Giữ chỗ 15 phút',
  linkUrl: '/booking',
  isRead: false,
  createdAt: '2026-11-06T08:00:00Z',
};

describe('notificationService', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const lastCall = () => fetchMock.mock.calls.at(-1) as [string, RequestInit];

  it('list_ShouldQueryGatewayWithPagingAndMapEnvelope', async () => {
    // Arrange
    fetchMock.mockResolvedValue(okJson({ items: [sample], page: 2, pageSize: 5, totalCount: 7 }));

    // Act
    const page = await notificationService.list({ page: 2, pageSize: 5, unreadOnly: true });

    // Assert
    expect(lastCall()[0]).toBe(`${NOTIFICATION_API_URL}/notifications?page=2&pageSize=5&unreadOnly=true`);
    expect(lastCall()[1].method).toBe('GET');
    expect(page).toEqual({ items: [sample], page: 2, pageSize: 5, totalCount: 7 });
  });

  it('list_WhenDataMissing_ShouldReturnEmptyPageWithDefaults', async () => {
    fetchMock.mockResolvedValue(okJson(null));

    const page = await notificationService.list();

    expect(lastCall()[0]).toContain('page=1&pageSize=20&unreadOnly=false');
    expect(page).toEqual({ items: [], page: 1, pageSize: 20, totalCount: 0 });
  });

  it('toNotificationPage_WhenTotalMissing_ShouldFallBackToItemCount', () => {
    expect(toNotificationPage({ items: [sample] }, { page: 1, pageSize: 20, unreadOnly: false }).totalCount).toBe(1);
  });

  it('getUnreadCount_ShouldReadCount_AndDefaultToZero', async () => {
    fetchMock.mockResolvedValueOnce(okJson({ count: 4 })).mockResolvedValueOnce(okJson(null));

    expect(await notificationService.getUnreadCount()).toBe(4);
    expect(lastCall()[0]).toBe(`${NOTIFICATION_API_URL}/notifications/unread-count`);
    expect(await notificationService.getUnreadCount()).toBe(0);
  });

  it('markRead_ShouldPatchEncodedId', async () => {
    fetchMock.mockResolvedValue(okJson(null));

    await notificationService.markRead('a/b');

    expect(lastCall()[0]).toBe(`${NOTIFICATION_API_URL}/notifications/a%2Fb/read`);
    expect(lastCall()[1].method).toBe('PATCH');
  });

  it('markAllRead_ShouldPatchReadAll', async () => {
    fetchMock.mockResolvedValue(okJson(null));

    await notificationService.markAllRead();

    expect(lastCall()[0]).toBe(`${NOTIFICATION_API_URL}/notifications/read-all`);
    expect(lastCall()[1].method).toBe('PATCH');
  });

  it('preferences_ShouldGetAndPutEmailAndPushEnabled', async () => {
    fetchMock
      .mockResolvedValueOnce(okJson({ emailEnabled: false, pushEnabled: false }))
      .mockResolvedValueOnce(okJson({ emailEnabled: true, pushEnabled: false }))
      .mockResolvedValueOnce(okJson(null))
      .mockResolvedValueOnce(okJson(null));

    expect(await notificationService.getPreferences()).toEqual({ emailEnabled: false, pushEnabled: false });
    expect(await notificationService.updatePreferences({ emailEnabled: true, pushEnabled: false })).toEqual({
      emailEnabled: true,
      pushEnabled: false,
    });
    expect(lastCall()[1]).toMatchObject({
      method: 'PUT',
      body: JSON.stringify({ emailEnabled: true, pushEnabled: false }),
    });
    expect(await notificationService.getPreferences()).toEqual({ emailEnabled: true, pushEnabled: true });
    expect(await notificationService.updatePreferences({ emailEnabled: false })).toEqual({
      emailEnabled: false,
      pushEnabled: undefined,
    });
  });

  it('pushConfigAndDevices_ShouldCallPushEndpoints', async () => {
    fetchMock
      .mockResolvedValueOnce(okJson({ webPushEnabled: true, vapidPublicKey: 'VAPID-KEY' }))
      .mockResolvedValueOnce(okJson(null))
      .mockResolvedValueOnce(
        okJson({
          id: 'dev-1',
          platform: 'WebPush',
          endpointOrToken: 'https://push.example/1',
          deviceName: 'Chrome',
          createdAt: '2026-11-29T00:00:00Z',
        })
      )
      .mockResolvedValueOnce(okJson(null))
      .mockResolvedValueOnce(okJson(null));

    expect(await notificationService.getPushConfig()).toEqual({
      webPushEnabled: true,
      vapidPublicKey: 'VAPID-KEY',
    });
    expect(lastCall()[0]).toBe(`${NOTIFICATION_API_URL}/notifications/push-config`);

    expect(await notificationService.getPushConfig()).toEqual({
      webPushEnabled: false,
      vapidPublicKey: null,
    });

    const payload = {
      platform: 'WebPush' as const,
      endpointOrToken: 'https://push.example/1',
      p256dh: 'key',
      auth: 'auth',
      deviceName: 'Chrome',
    };
    expect(await notificationService.registerPushDevice(payload)).toMatchObject({ id: 'dev-1' });
    expect(lastCall()[0]).toBe(`${NOTIFICATION_API_URL}/notifications/devices`);
    expect(lastCall()[1]).toMatchObject({ method: 'POST', body: JSON.stringify(payload) });

    expect(await notificationService.registerPushDevice(payload)).toBeNull();

    await notificationService.unregisterPushDevice('https://push.example/1');
    expect(lastCall()[0]).toBe(`${NOTIFICATION_API_URL}/notifications/devices/unregister`);
    expect(lastCall()[1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({ endpointOrToken: 'https://push.example/1' }),
    });
  });

  it('list_WhenServerFails_ShouldThrowApiError', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: false, message: 'Lỗi' }), { status: 500 }));

    await expect(notificationService.list()).rejects.toMatchObject({ name: 'ApiError', status: 500, message: 'Lỗi' });
  });

  it.each([
    ['/booking', true],
    ['/history?tab=1', true],
    ['//evil.example', false],
    ['/\\evil.example', false],
    ['/a\\b', false],
    ['https://evil.example', false],
    ['booking', false],
    [null, false],
    [undefined, false],
  ])('isInternalLink(%s) = %s', (url, expected) => {
    expect(isInternalLink(url)).toBe(expected);
  });
});
