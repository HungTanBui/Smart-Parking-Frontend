import { createApiClient } from './apiClient';

const ASSISTANT_URL = import.meta.env.VITE_ASSISTANT_API_URL || 'http://localhost:8080/api/assistant';
const TIMEOUT_MS = 300_000;
const assistantClient = createApiClient(ASSISTANT_URL);

export interface AssistantAction {
  /** quick_reply: a "Ý bạn là …?" chip; tapping it sends `detail` as the next message. open_lot_policy: go read the lot policy of lotCode. */
  type: 'navigate' | 'start_navigation' | 'route_map' | 'contact_support' | 'select_slot' | 'open_payment' | 'open_lot_policy' | 'open_bookings' | 'quick_reply' | string;
  label: string;
  url?: string | null;
  lotId?: number | null;
  detail?: string | null;
  /** select_slot: Backend lot code, slot code and floor number of the slot Navi picked. */
  lotCode?: string | null;
  slotCode?: string | null;
  floorNumber?: number | null;
}

export interface PendingAction {
  id: string;
  type: string;
  summary: string;
  expiresAt: string;
}

export interface ChatReply {
  conversationId: string;
  reply: string;
  isAiGenerated: boolean;
  degraded: boolean;
  actions?: AssistantAction[] | null;
  pendingActions?: PendingAction[] | null;
  escalation?: { category: string; reason: string; supportContact: string } | null;
  speechId?: string | null;
}

export interface GeoLocation {
  latitude: number;
  longitude: number;
}

// The caller's signal lets the user cancel a long wait
const timeout = (signal?: AbortSignal) => ({
  signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]) : AbortSignal.timeout(TIMEOUT_MS),
});

export const assistantService = {
  chat: (
    message: string,
    conversationId?: string,
    location?: GeoLocation,
    channel: 'text' | 'voice' = 'text',
    signal?: AbortSignal,
  ) =>
    assistantClient.post<ChatReply>(
      '/chat',
      { message, conversationId, channel, location },
      timeout(signal),
    ),

  // Spoken reply (PCM stream) for the speechId returned by /chat
  speechUrl: (speechId: string) => `${ASSISTANT_URL}/speech/${speechId}`,

  resolveAction: (conversationId: string, actionId: string, confirm: boolean, signal?: AbortSignal) =>
    assistantClient.post<ChatReply>(
      `/conversations/${conversationId}/actions/${actionId}/confirm`,
      { confirm },
      timeout(signal),
    ),

  endConversation: (conversationId: string) =>
    assistantClient.delete(`/conversations/${conversationId}`),
};
