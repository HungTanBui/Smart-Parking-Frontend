import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  isWebPushSupported,
  urlBase64ToUint8Array,
  getBrowserPushPermission,
  subscribeWebPush,
  unsubscribeWebPush,
} from '../web-push.service';

describe('web-push.service', () => {
  const originalNotification = globalThis.Notification;
  const originalPushManager = (globalThis as Record<string, unknown>).PushManager;
  const originalServiceWorker = navigator.serviceWorker;

  const setPushSupport = (opts: {
    hasNotification?: boolean;
    hasPushManager?: boolean;
    hasServiceWorker?: boolean;
    permission?: NotificationPermission;
    requestPermission?: ReturnType<typeof vi.fn>;
    serviceWorker?: Partial<ServiceWorkerContainer>;
  }) => {
    const {
      hasNotification = true,
      hasPushManager = true,
      hasServiceWorker = true,
      permission = 'granted',
      requestPermission = vi.fn().mockResolvedValue('granted'),
      serviceWorker,
    } = opts;

    if (hasNotification) {
      Object.defineProperty(window, 'Notification', {
        configurable: true,
        writable: true,
        value: { permission, requestPermission },
      });
    } else {
      delete (window as unknown as Record<string, unknown>).Notification;
    }

    if (hasPushManager) {
      Object.defineProperty(window, 'PushManager', {
        configurable: true,
        writable: true,
        value: function PushManager() {},
      });
    } else {
      delete (window as unknown as Record<string, unknown>).PushManager;
    }

    if (hasServiceWorker) {
      Object.defineProperty(navigator, 'serviceWorker', {
        configurable: true,
        writable: true,
        value: serviceWorker ?? {
          register: vi.fn(),
          ready: Promise.resolve({} as ServiceWorkerRegistration),
          getRegistration: vi.fn(),
        },
      });
    } else {
      delete (navigator as unknown as Record<string, unknown>).serviceWorker;
    }
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (originalNotification) {
      Object.defineProperty(window, 'Notification', {
        configurable: true,
        writable: true,
        value: originalNotification,
      });
    } else {
      delete (window as unknown as Record<string, unknown>).Notification;
    }

    if (originalPushManager !== undefined) {
      Object.defineProperty(window, 'PushManager', {
        configurable: true,
        writable: true,
        value: originalPushManager,
      });
    } else {
      delete (window as unknown as Record<string, unknown>).PushManager;
    }

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      writable: true,
      value: originalServiceWorker,
    });
  });

  it('isWebPushSupported checks Notification, serviceWorker, and PushManager', () => {
    setPushSupport({});
    expect(isWebPushSupported()).toBe(true);

    setPushSupport({ hasNotification: false });
    expect(isWebPushSupported()).toBe(false);

    setPushSupport({ hasPushManager: false });
    expect(isWebPushSupported()).toBe(false);

    setPushSupport({ hasServiceWorker: false });
    expect(isWebPushSupported()).toBe(false);
  });

  it('getBrowserPushPermission returns unsupported or current Notification.permission', () => {
    setPushSupport({ hasPushManager: false });
    expect(getBrowserPushPermission()).toBe('unsupported');

    setPushSupport({ permission: 'default' });
    expect(getBrowserPushPermission()).toBe('default');

    setPushSupport({ permission: 'denied' });
    expect(getBrowserPushPermission()).toBe('denied');
  });

  it('urlBase64ToUint8Array converts base64url strings with and without padding', () => {
    // "Hello" -> base64 "SGVsbG8=" -> base64url "SGVsbG8"
    const bytes = urlBase64ToUint8Array('SGVsbG8');
    expect(Array.from(bytes)).toEqual([72, 101, 108, 108, 111]);

    // 0xfb, 0xff -> base64 "+/8=" -> base64url "-_8"
    const urlSafe = urlBase64ToUint8Array('-_8');
    expect(Array.from(urlSafe)).toEqual([0xfb, 0xff]);
  });

  it('subscribeWebPush throws when browser does not support Web Push', async () => {
    setPushSupport({ hasNotification: false });
    await expect(subscribeWebPush('SGVsbG8')).rejects.toThrow(/không hỗ trợ thông báo đẩy/);
  });

  it('subscribeWebPush requests permission when default and throws when denied', async () => {
    const requestPermission = vi.fn().mockResolvedValue('denied');
    setPushSupport({ permission: 'default', requestPermission });

    await expect(subscribeWebPush('SGVsbG8')).rejects.toThrow(/chưa cấp quyền/);
    expect(requestPermission).toHaveBeenCalledTimes(1);
  });

  it('subscribeWebPush throws immediately when permission is already denied', async () => {
    const requestPermission = vi.fn();
    setPushSupport({ permission: 'denied', requestPermission });

    await expect(subscribeWebPush('SGVsbG8')).rejects.toThrow(/chưa cấp quyền/);
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it('subscribeWebPush reuses existing subscription and encodes keys as base64url', async () => {
    const p256dhBuf = new Uint8Array([0xfb, 0xff, 0x01]).buffer;
    const authBuf = new Uint8Array([0x0a, 0x0b]).buffer;
    const existingSub = {
      endpoint: 'https://push.example/sub/1',
      getKey: vi.fn((name: string) => (name === 'p256dh' ? p256dhBuf : authBuf)),
    };
    const pushManager = {
      getSubscription: vi.fn().mockResolvedValue(existingSub),
      subscribe: vi.fn(),
    };
    const register = vi.fn().mockResolvedValue({});
    setPushSupport({
      permission: 'granted',
      serviceWorker: {
        register,
        ready: Promise.resolve({ pushManager } as unknown as ServiceWorkerRegistration),
      },
    });

    const result = await subscribeWebPush('SGVsbG8');

    expect(register).toHaveBeenCalledWith('/sw-push.js');
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(result).toEqual({
      endpoint: 'https://push.example/sub/1',
      p256dh: '-_8B',
      auth: 'Cgs',
    });
  });

  it('subscribeWebPush requests permission when default, creates new subscription, and handles null keys', async () => {
    const newSub = {
      endpoint: 'https://push.example/sub/2',
      getKey: vi.fn().mockReturnValue(null),
    };
    const pushManager = {
      getSubscription: vi.fn().mockResolvedValue(null),
      subscribe: vi.fn().mockResolvedValue(newSub),
    };
    const requestPermission = vi.fn().mockResolvedValue('granted');
    setPushSupport({
      permission: 'default',
      requestPermission,
      serviceWorker: {
        register: vi.fn().mockResolvedValue({}),
        ready: Promise.resolve({ pushManager } as unknown as ServiceWorkerRegistration),
      },
    });

    const result = await subscribeWebPush('SGVsbG8');

    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(pushManager.subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: expect.any(Uint8Array),
    });
    expect(result).toEqual({
      endpoint: 'https://push.example/sub/2',
      p256dh: '',
      auth: '',
    });
  });

  it('unsubscribeWebPush returns null when unsupported, unregistered, or not subscribed', async () => {
    setPushSupport({ hasServiceWorker: false });
    expect(await unsubscribeWebPush()).toBeNull();

    const getRegistration = vi.fn().mockResolvedValue(undefined);
    setPushSupport({ serviceWorker: { getRegistration } });
    expect(await unsubscribeWebPush()).toBeNull();
    expect(getRegistration).toHaveBeenNthCalledWith(1, '/sw-push.js');
    expect(getRegistration).toHaveBeenNthCalledWith(2);

    getRegistration.mockResolvedValue({
      pushManager: { getSubscription: vi.fn().mockResolvedValue(null) },
    });
    expect(await unsubscribeWebPush()).toBeNull();
  });

  it('unsubscribeWebPush unsubscribes via fallback registration and returns endpoint', async () => {
    const unsubscribe = vi.fn().mockResolvedValue(true);
    const getRegistration = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({
        pushManager: {
          getSubscription: vi.fn().mockResolvedValue({
            endpoint: 'https://push.example/sub/99',
            unsubscribe,
          }),
        },
      });
    setPushSupport({ serviceWorker: { getRegistration } });

    const endpoint = await unsubscribeWebPush();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(endpoint).toBe('https://push.example/sub/99');
  });
});
