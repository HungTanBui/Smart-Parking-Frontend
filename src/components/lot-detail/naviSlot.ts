import type { AssistantAction } from '@/services/api/assistant.service';

// The Navi chat (on every page) and the lot map page talk through window events: neither renders the other.
export const OPEN_NAVI_CHAT = 'open-navi-chat';
const SELECT_SLOT = 'navi-select-slot';

export interface OpenNaviChatDetail {
  message?: string;
  /** Answer next to the launcher and keep the chat closed, so the map stays visible. */
  quiet?: boolean;
}

export interface SlotRequest {
  lotCode: string;
  slotCode: string;
  floorNumber: number;
  /** Switch the map to this view first; left out = keep the current view. */
  view?: '2d' | '3d';
}

/** Backend lot code → route of the lot's map page. Lots without a map page are not listed. */
const MAP_ROUTES: Record<string, string> = {
  'bai-xe-nguyen-hue': 'lot-central',
  'lot-outdoor': 'lot-outdoor',
  'lot-underground': 'lot-underground',
  'lot-diagonal': 'lot-diagonal',
};

/** Sends the question to Navi as if the user typed it; opens the chat unless `quiet`. */
export const askNavi = (message: string, options: { quiet?: boolean } = {}) =>
  window.dispatchEvent(new CustomEvent<OpenNaviChatDetail>(OPEN_NAVI_CHAT, { detail: { message, ...options } }));

/** The slot of a "select_slot" action from the assistant; null for any other action. */
export const slotOf = (action: AssistantAction): SlotRequest | null =>
  action.type === 'select_slot' && action.lotCode && action.slotCode
    ? { lotCode: action.lotCode, slotCode: action.slotCode, floorNumber: action.floorNumber ?? 0 }
    : null;

/** The lot's map page with the slot selected; null when the lot has no map page. */
export const slotLink = ({ lotCode, slotCode, floorNumber, view = '2d' }: SlotRequest): string | null => {
  const route = MAP_ROUTES[lotCode];
  return route ? `/lots/${route}?view=${view}&slot=${encodeURIComponent(slotCode)}&floor=${floorNumber}` : null;
};

/** Booking page URL prefilled with the suggested lot, slot and floor. */
export const slotBookingLink = ({ lotCode, slotCode, floorNumber }: SlotRequest): string =>
  `/booking?lotId=${encodeURIComponent(lotCode)}&slotCode=${encodeURIComponent(slotCode)}&floor=${floorNumber}`;

/** Asks the open map page to select the slot; true when the page of that lot took it. */
export const selectSlotOnPage = (slot: SlotRequest): boolean =>
  !window.dispatchEvent(new CustomEvent<SlotRequest>(SELECT_SLOT, { detail: slot, cancelable: true }));

/** Map page side: handles slot requests for its own lot only. Returns the unsubscribe function. */
export const listenForSlot = (lotCode: string, onSlot: (slot: SlotRequest) => void) => {
  const handler = (e: Event) => {
    const slot = (e as CustomEvent<SlotRequest>).detail;
    if (slot?.lotCode !== lotCode) return;
    e.preventDefault(); // tells the chat the page took it, so its link does not reload the page
    onSlot(slot);
  };
  window.addEventListener(SELECT_SLOT, handler);
  return () => window.removeEventListener(SELECT_SLOT, handler);
};
