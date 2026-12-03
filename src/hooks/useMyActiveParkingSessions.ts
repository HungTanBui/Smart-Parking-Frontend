import { useEffect, useState } from 'react';
import { checkinService, type MyActiveParkingSession } from '@/services/api/checkin.service';

export function useMyActiveParkingSessions(enabled: boolean, account: string | null) {
  const [snapshot, setSnapshot] = useState<{ account: string | null; sessions: MyActiveParkingSession[] } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    const refresh = async () => {
      try {
        const sessions = await checkinService.getMyActiveSessions(controller.signal);
        if (!controller.signal.aborted) setSnapshot({ account, sessions });
      } catch {
        // Keep the last successful snapshot on a temporary network failure.
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, 15_000);
      }
    };

    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [account, enabled]);

  return enabled && snapshot?.account === account ? snapshot.sessions : null;
}
