import { useEffect } from 'react';
import { toast } from 'sonner';
import { useUserStore } from '@/stores/useUserStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { notificationService } from '@/services/api/notification.service';
import { stripHighlight } from './notificationText';
import { startNotificationHub, stopNotificationHub } from '@/services/realtime/notification-hub.service';

/** Keeps the unread count and the realtime connection in step with the session; renders nothing. */
export const NotificationListener: React.FC = () => {
  const isLoggedIn = useUserStore((s) => s.isLoggedIn);

  useEffect(() => {
    const store = useNotificationStore.getState();
    if (!isLoggedIn) {
      store.reset();
      return;
    }

    let active = true;
    const sync = () => {
      notificationService
        .getUnreadCount()
        .then((count) => active && store.setUnreadCount(count))
        .catch(() => undefined);
    };
    sync();
    void startNotificationHub({
      onReceived: (notification) => {
        store.received(notification);
        const toastFn = notification.priority === 'High' ? toast.warning : toast.info;
        toastFn(stripHighlight(notification.title), { description: stripHighlight(notification.body) });
      },
      onResync: sync,
    });

    return () => {
      active = false;
      void stopNotificationHub();
    };
  }, [isLoggedIn]);

  return null;
};

export default NotificationListener;
