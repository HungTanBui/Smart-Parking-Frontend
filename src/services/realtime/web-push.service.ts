export interface WebPushSubscriptionPayload {
  endpoint: string;
  p256dh: string;
  auth: string;
}

const SW_PUSH_URL = '/sw-push.js';

/** Checks whether the current browser supports Web Push notifications. */
export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

/** Converts a base64url-encoded VAPID public key into a Uint8Array for PushManager.subscribe. */
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

/** Returns the current Notification permission state, or 'unsupported' if Web Push is unavailable. */
export function getBrowserPushPermission(): NotificationPermission | 'unsupported' {
  if (!isWebPushSupported()) return 'unsupported';
  return Notification.permission;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return '';
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Registers the push service worker, requests permission if needed, and returns the subscription keys. */
export async function subscribeWebPush(vapidPublicKey: string): Promise<WebPushSubscriptionPayload> {
  if (!isWebPushSupported()) {
    throw new Error('Trình duyệt của bạn không hỗ trợ thông báo đẩy (Web Push).');
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    throw new Error('Bạn chưa cấp quyền hiển thị thông báo trên trình duyệt. Vui lòng cho phép trong cài đặt trình duyệt.');
  }

  await navigator.serviceWorker.register(SW_PUSH_URL);
  const registration = await navigator.serviceWorker.ready;

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }

  return {
    endpoint: subscription.endpoint,
    p256dh: arrayBufferToBase64Url(subscription.getKey('p256dh')),
    auth: arrayBufferToBase64Url(subscription.getKey('auth')),
  };
}

/** Unsubscribes the current browser push subscription (if any) and returns its endpoint. */
export async function unsubscribeWebPush(): Promise<string | null> {
  if (!isWebPushSupported()) return null;

  const registration =
    (await navigator.serviceWorker.getRegistration(SW_PUSH_URL)) ??
    (await navigator.serviceWorker.getRegistration());
  if (!registration?.pushManager) return null;

  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return null;

  const { endpoint } = subscription;
  await subscription.unsubscribe();
  return endpoint;
}
