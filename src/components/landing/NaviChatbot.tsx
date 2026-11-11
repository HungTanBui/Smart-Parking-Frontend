import React, { useState, useRef, useEffect, useCallback, useSyncExternalStore, lazy, Suspense } from 'react';
import {
  X,
  Send,
  ChevronRight,
  ChevronDown,
  Trash2,
  Check,
  Phone,
  Mic,
  Square,
  RotateCcw,
  Maximize2,
  Minimize2,
  MapPin,
  Box,
} from 'lucide-react';
import { motion, AnimatePresence, useMotionValue, useDragControls } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '@/services/api/apiClient';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import { useUserStore } from '@/stores/useUserStore';
import { NaviPriceCard, parsePriceReply } from './NaviPriceCard';
import {
  assistantService,
  type AssistantAction,
  type ChatReply,
  type GeoLocation,
  type PendingAction,
} from '@/services/api/assistant.service';
import { isSttSupported, listen, speak, stopSpeaking, unlockAudio } from '@/services/voice/naviVoice';
import {
  OPEN_NAVI_CHAT,
  selectSlotOnPage,
  slotLink,
  slotOf,
  type OpenNaviChatDetail,
} from '@/components/lot-detail/naviSlot';

// three.js is heavy: load it only when Navi has to show up
const Navi = lazy(() => import('@/components/mascot/navi/Navi'));

type Channel = 'text' | 'voice';

interface Message {
  id: string;
  sender: 'navi' | 'user';
  text: string;
  timestamp: string;
  actions?: AssistantAction[];
  pendingActions?: PendingAction[];
  degraded?: boolean;
  isError?: boolean;
  isNote?: boolean;
  retry?: { query: string; channel: Channel; noLocation?: boolean };
}

/** Result of a quiet question, shown next to the launcher while the chat stays closed. */
interface Notice {
  title: string;
  detail?: string;
  busy?: boolean;
  /** Label of the button that opens the chat; defaults to "Xem lý do". */
  action?: string;
}

/** First sentence of a reply without markdown, short enough for the notice bubble. */
const firstSentence = (text: string) => {
  const sentence = text.replace(/\*\*/g, '').split(/(?<=[.!?])\s|\n/)[0].trim();
  return sentence.length > 120 ? `${sentence.slice(0, 117)}…` : sentence;
};

const INITIAL_MESSAGES: Message[] = [
  {
    id: '1',
    sender: 'navi',
    text: 'Xin chào! Mình là Navi 🤖 — Trợ lý thông minh của SPACEIN. Bạn cần mình tìm bãi đỗ gần bạn, xem bảng giá hay chọn giúp chỗ đỗ tốt nhất không?',
    timestamp: 'Vừa xong',
  },
];

// Every Navi feature (Khôi, 22/10); `pending` = the Backend API is not there yet, shown as "Đang cập nhật" and not sendable.
// Drop `pending` when the API lands (HybridParkingBackendClient stops throwing BackendFeatureUnavailableException for it).
// `lotQuery` asks about the lot on screen; elsewhere `query` names no lot and Navi asks which one (no lot is assumed)
const SUGGESTED_QUESTIONS: { label: string; query: string; lotQuery?: (lot: string) => string; pending?: boolean }[] = [
  { label: '📍 Bãi gần tôi', query: 'Bãi nào gần đây còn chỗ trống?' },
  { label: '✨ Chỗ đỗ tối ưu', query: 'Gợi ý chỗ đỗ tối ưu cho mình', lotQuery: (lot) => `Gợi ý chỗ đỗ tối ưu cho mình ở ${lot}` },
  { label: '💰 Bảng giá', query: 'Bảng giá các bãi', lotQuery: (lot) => `Bảng giá ${lot}` },
  { label: '🧭 Đường đi', query: 'Đi tới bãi gần mình nhất mất bao lâu?', lotQuery: (lot) => `Đi tới ${lot} mất bao lâu?` },
  { label: '🏢 Tầng còn nhiều chỗ', query: 'Tầng nào còn nhiều chỗ nhất?', lotQuery: (lot) => `Tầng nào ở ${lot} còn nhiều chỗ nhất?` },
  { label: '⚡ Ô sạc xe điện', query: 'Bãi nào có trụ sạc xe điện?', lotQuery: (lot) => `${lot} có trụ sạc xe điện không?` },
  { label: '🚙 Xe của tôi', query: 'Tôi có những xe nào?' },
  { label: '📅 Đặt chỗ trước', query: 'Đặt chỗ trước giúp mình' },
  { label: '🗑️ Huỷ chỗ đã đặt', query: 'Huỷ chỗ mình đã đặt' },
  { label: '⏱️ Giữ chỗ 15 phút', query: 'Đặt chỗ rồi bao lâu phải thanh toán?' },
  { label: '🚗 Xe tôi đang đỗ ở đâu', query: 'Xe của tôi đang đỗ ở đâu?' },
  { label: '💳 Số dư ví của tôi', query: 'Số dư ví của tôi là bao nhiêu?' },
  { label: '🧾 Lịch sử thanh toán', query: 'Cho mình xem lịch sử thanh toán' },
  { label: '🔔 Tôi có thông báo mới không?', query: 'Tôi có thông báo mới không?' },
  { label: '🎫 Vé tháng', query: 'Vé tháng của tôi còn hạn không?', pending: true },
];

// Fixed internal route: the pending reservation's pay button lives in the booking history tab; never trust a URL from the AI here
const PAYMENT_PATH = '/booking?tab=history';

// Action links come from the assistant; only plain https links are opened so a javascript:/data: URL can never run
export const safeUrl = (url?: string | null): string | undefined => {
  if (!url) return undefined;
  try {
    return new URL(url).protocol === 'https:' ? url : undefined;
  } catch {
    return undefined;
  }
};

const MAX_INPUT_HEIGHT = 112;

// Where the user dragged the launcher (offset from its bottom-right corner), kept across pages; per browser only
const LAUNCHER_POSITION_KEY = 'navi_launcher_offset';

// Chat history per account (guest separately) in this browser only, so another account on the same device never sees it.
// Pending drafts are dropped: the server forgets them after 15 minutes. Capped so storage stays small.
const HISTORY_KEY_PREFIX = 'navi_history:';
const MAX_SAVED_MESSAGES = 100;

export const loadHistory = (key: string): Message[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    return Array.isArray(saved) && saved.length > 0 ? saved : INITIAL_MESSAGES;
  } catch {
    return INITIAL_MESSAGES;
  }
};

export const saveHistory = (key: string, messages: Message[]) => {
  try {
    const kept = messages.slice(-MAX_SAVED_MESSAGES).map(({ pendingActions: _drafts, ...m }) => m);
    localStorage.setItem(key, JSON.stringify(kept));
  } catch {
    // storage full or blocked: the chat still works, it just is not kept
  }
};

const savedLauncherOffset = (): { x: number; y: number } => {
  try {
    const saved = JSON.parse(localStorage.getItem(LAUNCHER_POSITION_KEY) ?? 'null');
    // A smaller window than when it was saved could leave the launcher off screen: start from the corner then
    if (typeof saved?.x === 'number' && typeof saved?.y === 'number'
      && Math.abs(saved.x) < window.innerWidth - 80 && Math.abs(saved.y) < window.innerHeight - 80) return saved;
  } catch {
    // storage blocked or corrupt: the default corner is fine
  }
  return { x: 0, y: 0 };
};

const now = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const toNaviMessage = (data: ChatReply): Message => ({
  id: newId(),
  sender: 'navi',
  text: data.reply,
  timestamp: now(),
  actions: data.actions ?? undefined,
  pendingActions: data.pendingActions ?? undefined,
  degraded: data.degraded,
});

const errorText = (err: unknown) =>
  // 4xx carries the server's Vietnamese message (e.g. message too long); 5xx/network/timeout get a generic one
  err instanceof ApiError && err.status && err.status < 500
    ? err.message
    : 'Navi chưa kết nối được tới máy chủ trợ lý. Bạn thử lại sau ít phút nhé!';

/** **bold** */
const renderInline = (line: string) =>
  line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.length > 4 && part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i} className="font-bold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  );

/** The model answers in light markdown: paragraphs, **bold**, "-" and "1." lists. */
const RichText: React.FC<{ text: string }> = ({ text }) => {
  const blocks: React.ReactNode[] = [];
  let items: string[] = [];
  let ordered = false;
  const flush = () => {
    if (!items.length) return;
    const Tag = ordered ? 'ol' : 'ul';
    blocks.push(
      <Tag key={blocks.length} className={`${ordered ? 'list-decimal' : 'list-disc'} pl-4 space-y-1 marker:text-[#10b981]`}>
        {items.map((item, i) => (
          <li key={i}>{renderInline(item)}</li>
        ))}
      </Tag>,
    );
    items = [];
  };

  for (const line of text.split('\n')) {
    const item = line.match(/^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/);
    if (item) {
      if (items.length && ordered !== !!item[1]) flush();
      ordered = !!item[1];
      items.push(item[2]);
      continue;
    }
    flush();
    if (line.trim()) blocks.push(<p key={blocks.length}>{renderInline(line)}</p>);
  }
  flush();
  return <div className="space-y-1.5">{blocks}</div>;
};

/** Navi thinks in the middle of the chat, inside the scroll area so older messages stay readable. */
const ThinkingStage: React.FC<{ onCancel: () => void }> = ({ onCancel }) => {
  const [startedAt] = useState(() => Date.now());
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center gap-1.5 py-2 text-center"
    >
      <Suspense fallback={<img src="/mascot/pbot_waving.png" alt="" className="w-24 h-24 object-contain animate-bounce" />}>
        <Navi state="think" size={130} fidget={false} className="navi-pop" />
      </Suspense>
      <span className="text-xs font-semibold text-[#0b3b2c]">
        {/* aria-hidden: screen readers would read the counter out every second */}
        Navi đang suy nghĩ… <span className="tabular-nums text-gray-600" aria-hidden="true">{seconds}s</span>
      </span>
      {seconds >= 20 && (
        <span className="max-w-[260px] text-[11px] leading-snug text-gray-500">
          Câu cần tra cứu bãi đỗ có thể mất 1–3 phút. Bạn cứ lướt xem tin nhắn cũ trong lúc chờ nhé.
        </span>
      )}
      <button
        onClick={onCancel}
        className="mt-0.5 px-3 py-1 rounded-full border border-gray-300 bg-white text-[11px] font-semibold text-gray-600 hover:bg-gray-50 cursor-pointer"
      >
        Huỷ câu hỏi
      </button>
    </motion.div>
  );
};

// Below Tailwind's `sm` the chat covers the whole screen, so it behaves as a modal dialog there
const PHONE_QUERY = '(max-width: 639px)';
const subscribePhone = (onChange: () => void) => {
  const mql = window.matchMedia(PHONE_QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
};
const isPhoneWidth = () => window.matchMedia(PHONE_QUERY).matches;

const FOCUSABLE = 'button:not([disabled]), textarea:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/** launcherLifted: the page has a bar at the bottom (lot map legend) that the launcher would cover. */
export const NaviChatbot: React.FC<{ launcherLifted?: boolean }> = ({ launcherLifted = false }) => {
  // Lot chips ask about the lot the page shows; with none on screen they name no lot
  const activeLotName = useParkingLotStore((st) => st.activeLotName);
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();
  const [notice, setNotice] = useState<Notice | null>(null);
  // Always in the DOM: a live region mounted together with its text is often not read out
  const [announcement, setAnnouncement] = useState('');
  // ask() outlives the render it started in: the user may open the chat while a quiet question is running
  const isOpenRef = useRef(false);
  const isPhone = useSyncExternalStore(subscribePhone, isPhoneWidth);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [input, setInput] = useState('');
  const userId = useUserStore((st) => (st.isLoggedIn ? st.userId : null));
  const historyKey = `${HISTORY_KEY_PREFIX}${userId ?? 'guest'}`;
  const [messages, setMessages] = useState<Message[]>(() => loadHistory(historyKey));
  // Signing in or out switches to that account's history
  const [loadedKey, setLoadedKey] = useState(historyKey);
  if (loadedKey !== historyKey) {
    setLoadedKey(historyKey);
    setMessages(loadHistory(historyKey));
  }
  useEffect(() => saveHistory(loadedKey, messages), [loadedKey, messages]);
  const [isThinking, setIsThinking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [hasUnseen, setHasUnseen] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const atBottom = useRef(true);
  const abortRef = useRef<AbortController | null>(null);
  const stopListening = useRef<(() => void) | null>(null);
  const conversationId = useRef<string | undefined>(undefined);
  const location = useRef<Promise<GeoLocation | undefined> | undefined>(undefined);

  // Draggable launcher: a drag must not count as a click that opens the chat
  const dragArea = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);
  // The open chat window moves by its header only, so text in the messages can still be selected
  const chatDrag = useDragControls();
  const startChatDrag = (e: React.PointerEvent) => {
    // Full screen on phones: nothing to move. Header buttons keep their click.
    if (window.matchMedia('(min-width: 640px)').matches && !(e.target as HTMLElement).closest('button')) chatDrag.start(e);
  };
  const [launcherStart] = useState(savedLauncherOffset);
  const launcherX = useMotionValue(launcherStart.x);
  const launcherY = useMotionValue(launcherStart.y);
  const openChat = () => {
    setNotice(null);
    setIsOpen(true);
  };
  const openFromLauncher = () => {
    if (dragged.current) return;
    openChat();
  };
  const saveLauncherOffset = () => {
    try {
      localStorage.setItem(LAUNCHER_POSITION_KEY, JSON.stringify({ x: launcherX.get(), y: launcherY.get() }));
    } catch {
      // not remembered across pages, still draggable
    }
  };

  // The listener below is registered once, so it reaches the latest handleSend through this ref
  const sendRef = useRef<(text: string, quiet?: boolean) => void>(() => { });

  useEffect(() => {
    // Listen for custom event to open chatbot from anywhere; a message in the event is sent as a question
    const handleOpenChat = (e: Event) => {
      const detail = (e as CustomEvent<OpenNaviChatDetail | undefined>).detail;
      if (!detail?.quiet) openChat();
      if (detail?.message) sendRef.current(detail.message, detail.quiet);
    };
    window.addEventListener(OPEN_NAVI_CHAT, handleOpenChat);
    return () => window.removeEventListener(OPEN_NAVI_CHAT, handleOpenChat);
  }, []);

  // Follow new content only when the user is already at the bottom; never yank them away from older messages
  useEffect(() => {
    if (!isOpen) return;
    const last = messages[messages.length - 1];
    if (atBottom.current || last?.sender === 'user') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, isOpen, isThinking]);

  useEffect(() => {
    if (!isOpen) return;
    atBottom.current = true;
    messagesEndRef.current?.scrollIntoView({ block: 'end' });
    // Desktop only: on phones focusing pops the keyboard over the chat
    if (window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setIsOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen]);

  // Closing unmounts the dialog: hand focus back to the launcher so keyboard users don't restart from the top of the page
  useEffect(() => {
    isOpenRef.current = isOpen;
    if (isOpen) wasOpen.current = true;
    else if (wasOpen.current) launcherRef.current?.focus();
  }, [isOpen]);

  // Full-screen chat on phones: keep Tab inside it, the page behind is covered
  const trapTab = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !isPhone) return;
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => el.checkVisibility?.() ?? true,
    );
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (atBottom.current) setHasUnseen(false);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    setHasUnseen(false);
  };

  const push = (...items: Message[]) => {
    setMessages((prev) => [...prev, ...items]);
    if (!atBottom.current && items.every((m) => m.sender === 'navi')) setHasUnseen(true);
  };

  // Shared promise: a question sent while the permission prompt is open waits for the answer instead of going without GPS
  const getLocation = useCallback(() => {
    location.current ??= new Promise<GeoLocation | undefined>((resolve) => {
      if (!navigator.geolocation) return resolve(undefined);
      const giveUp = setTimeout(() => resolve(undefined), 20_000); // prompt left unanswered
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          clearTimeout(giveUp);
          resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        },
        () => {
          clearTimeout(giveUp);
          location.current = undefined; // retry on the next question, e.g. after the user allows it in site settings
          resolve(undefined);
        },
        { timeout: 10_000, maximumAge: 300_000 },
      );
    });
    return location.current;
  }, []);

  useEffect(() => {
    if (isOpen) getLocation();
  }, [isOpen, getLocation]);

  const ask = async (
    call: (signal: AbortSignal) => Promise<{ data?: ChatReply }>,
    options: { readAloud?: boolean; retry?: Message['retry']; quiet?: boolean } = {},
  ) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setIsThinking(true);
    try {
      const res = await call(controller.signal);
      if (res.data) {
        const data = res.data;
        conversationId.current = data.conversationId;
        // A degraded reply (model starting or down) can be asked again once the model is back
        push({ ...toNaviMessage(data), retry: data.degraded ? options.retry : undefined });
        // Navi picked a slot: the open map page of that lot selects it right away (2D: Navi walks there, 3D: the camera flies)
        const slot = data.actions?.map(slotOf).find((s) => s !== null);
        if (slot) selectSlotOnPage(slot);
        // Chat opened meanwhile: the answer is already in front of the user, a notice would show up again after closing
        if (options.quiet && !isOpenRef.current) {
          const detail = firstSentence(data.reply);
          setAnnouncement(slot ? `Navi chọn ô ${slot.slotCode}. ${detail}` : detail);
          // A draft to confirm or a Retry button is only usable inside the chat; never act on the user's behalf
          if (data.pendingActions?.length || data.degraded) openChat();
          else setNotice(slot ? { title: `Navi chọn ô ${slot.slotCode}`, detail } : { title: detail });
        }
        if (options.readAloud) {
          setIsSpeaking(true);
          speak(data.reply, data.speechId ? assistantService.speechUrl(data.speechId) : null).finally(() =>
            setIsSpeaking(false),
          );
        }
      }
    } catch (err) {
      const failure: Message =
        controller.signal.aborted && !(err instanceof ApiError && err.status)
          ? { id: newId(), sender: 'navi', text: 'Đã huỷ câu hỏi.', timestamp: now(), isNote: true, retry: options.retry }
          : { id: newId(), sender: 'navi', text: errorText(err), timestamp: now(), isError: true, retry: options.retry };
      push(failure);
      if (options.quiet && !isOpenRef.current) {
        setAnnouncement(failure.text);
        openChat();
      }
    } finally {
      abortRef.current = null;
      setIsThinking(false);
      // No answer and no error (empty response): don't leave "Navi đang chọn chỗ…" up for good
      if (options.quiet) setNotice((n) => (n?.busy ? null : n));
    }
  };

  const sendQuery = (query: string, channel: Channel, options: { quiet?: boolean; noLocation?: boolean } = {}) => {
    if (options.quiet) {
      setNotice({ title: 'Navi đang chọn chỗ…', busy: true });
      setAnnouncement('Navi đang chọn chỗ…');
    }
    // Spoken questions get spoken answers; the voice channel also makes the server keep replies short
    ask(
      async (signal) =>
        assistantService.chat(
          query,
          conversationId.current,
          options.noLocation ? undefined : await getLocation(),
          channel,
          signal,
        ),
      { readAloud: channel === 'voice', retry: { query, channel, noLocation: options.noLocation }, quiet: options.quiet },
    );
  };

  /** quiet: the question names the lot, so no GPS is asked for; with the chat closed the answer goes to the notice. */
  const handleSend = (textToSend?: string, channel: Channel = 'text', quiet = false) => {
    const query = (textToSend || input).trim();
    if (quiet && isThinking && !isOpen) {
      // The button would otherwise do nothing visible while the previous question is still running
      setNotice({ title: 'Navi đang trả lời câu hỏi trước', detail: 'Bạn mở chat để xem hoặc huỷ câu đó nhé.', action: 'Mở chat' });
      setAnnouncement('Navi đang trả lời câu hỏi trước.');
      return;
    }
    if (!query || isThinking) return;

    stopSpeaking();
    push({ id: newId(), sender: 'user', text: query, timestamp: now() });
    setInput('');
    if (inputRef.current) inputRef.current.style.height = '';
    sendQuery(query, channel, { quiet: quiet && !isOpen, noLocation: quiet });
  };

  useEffect(() => {
    sendRef.current = (text: string, quiet?: boolean) => handleSend(text, 'text', quiet);
  });

  const handleRetry = (messageId: string, retry: NonNullable<Message['retry']>) => {
    if (isThinking) return;
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
    sendQuery(retry.query, retry.channel, { noLocation: retry.noLocation });
  };

  const handleMic = () => {
    unlockAudio();
    if (isListening) {
      stopListening.current?.();
      return;
    }
    stopSpeaking(); // talking over Navi interrupts it
    if (!isSttSupported()) {
      push({
        id: newId(),
        sender: 'navi',
        text: 'Trình duyệt này chưa hỗ trợ hỏi bằng giọng nói. Bạn dùng Chrome hoặc Edge, hoặc gõ câu hỏi nhé!',
        timestamp: now(),
        isError: true,
      });
      return;
    }
    setIsListening(true);
    stopListening.current = listen({
      onInterim: setInput,
      onFinal: (text) => handleSend(text, 'voice'),
      onError: (text) => push({ id: newId(), sender: 'navi', text, timestamp: now(), isError: true }),
      onEnd: () => {
        setIsListening(false);
        stopListening.current = null;
      },
    });
  };

  const stopVoice = () => {
    stopListening.current?.();
    stopSpeaking();
  };

  useEffect(() => {
    if (!isOpen) stopVoice();
  }, [isOpen]);

  useEffect(
    () => () => {
      stopVoice();
      abortRef.current?.abort();
    },
    [],
  );

  const handleResolve = (messageId: string, action: PendingAction, confirm: boolean) => {
    if (!conversationId.current || isThinking) return;
    const convId = conversationId.current;
    // Each draft can be answered once
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, pendingActions: m.pendingActions?.filter((p) => p.id !== action.id) } : m,
      ),
    );
    push({ id: newId(), sender: 'user', text: confirm ? 'Xác nhận' : 'Huỷ', timestamp: now() });
    ask((signal) => assistantService.resolveAction(convId, action.id, confirm, signal));
  };

  // Two clicks: the first only arms the button for 3 s, so one stray click does not wipe the chat (team audit 29/10)
  const [clearArmed, setClearArmed] = useState(false);
  useEffect(() => {
    if (!clearArmed) return;
    const t = setTimeout(() => setClearArmed(false), 3000);
    return () => clearTimeout(t);
  }, [clearArmed]);

  const handleClearHistory = () => {
    if (!clearArmed) {
      setClearArmed(true);
      setAnnouncement('Bấm lần nữa để xóa đoạn chat.');
      return;
    }
    setClearArmed(false);
    stopVoice();
    if (conversationId.current) {
      assistantService.endConversation(conversationId.current).catch(() => { });
      conversationId.current = undefined;
    }
    setMessages(INITIAL_MESSAGES);
    try {
      localStorage.removeItem(historyKey);
    } catch {
      // storage blocked: nothing was saved either
    }
    setHasUnseen(false);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, MAX_INPUT_HEIGHT)}px`;
  };

  const statusText = isThinking
    ? 'Navi đang suy nghĩ…'
    : isListening
      ? 'Navi đang nghe…'
      : isSpeaking
        ? 'Navi đang trả lời…'
        : 'Hỗ trợ tìm bãi & giải đáp dịch vụ';

  // The "still answering" notice carries its own action and is not an answer
  const hasNewReply = !!notice && !notice.busy && !notice.action;

  const micLabel = isSpeaking ? 'Dừng đọc' : isListening ? 'Dừng nghe' : 'Hỏi bằng giọng nói';

  return (
    <div>
      {/* Bounds of the draggable launcher: the whole viewport */}
      <div ref={dragArea} className="fixed inset-0 pointer-events-none" aria-hidden="true" />

      {/* Floating Navi Avatar Trigger (Bottom-Right), draggable anywhere on screen */}
      {!isOpen && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.3 }}
          drag
          dragMomentum={false}
          dragElastic={0}
          dragConstraints={dragArea}
          style={{ x: launcherX, y: launcherY, touchAction: 'none' }}
          onPointerDown={() => {
            dragged.current = false;
          }}
          onDragStart={() => {
            dragged.current = true;
          }}
          onDragEnd={saveLauncherOffset}
          title="Kéo để di chuyển Navi"
          className={`fixed ${launcherLifted ? 'bottom-24' : 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-6'} right-4 md:right-6 z-40 flex items-center gap-3 cursor-grab active:cursor-grabbing`}
        >
          {notice && (
            // Clicks inside the bubble must not start a launcher drag
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-full right-0 mb-3 w-72 rounded-2xl border border-[#c6f6d5] bg-white p-3 text-left shadow-xl cursor-default"
            >
              <p className="text-sm font-bold text-[#0b3b2c]">{notice.title}</p>
              {notice.detail && <p className="mt-1 text-xs leading-snug text-gray-600">{notice.detail}</p>}
              <div className="mt-2 flex items-center justify-between gap-2">
                {notice.busy ? (
                  <span />
                ) : (
                  <button
                    onClick={openChat}
                    className="px-3 py-1.5 rounded-lg bg-[#047857] hover:bg-[#065f46] text-white text-xs font-semibold cursor-pointer"
                  >
                    {notice.action ?? 'Xem lý do'}
                  </button>
                )}
                <button
                  onClick={() => setNotice(null)}
                  aria-label="Đóng thông báo của Navi"
                  className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          {/* Trigger Button with Navi Mascot Icon */}
          <button
            ref={launcherRef}
            onClick={openFromLauncher}
            className="relative w-15 h-15 rounded-full bg-gradient-to-b from-[#10b981] to-[#059669] hover:from-[#059669] hover:to-[#047857] p-1.5 shadow-[0_8px_30px_rgba(16,185,129,0.35)] hover:scale-105 active:scale-95 transition-all flex items-center justify-center cursor-pointer group"
            title="Mở Trợ lý ảo Navi"
            aria-label={hasNewReply ? 'Mở trợ lý Navi, có trả lời mới' : 'Mở trợ lý Navi'}
          >
            <img
              src="/mascot/pbot_waving.png"
              alt=""
              // the browser's own image drag would swallow the launcher drag
              draggable={false}
              className="w-11 h-11 object-contain drop-shadow-md select-none pointer-events-none group-hover:rotate-6 transition-transform"
            />
            {/* Only when an answer is waiting: a dot that always pulses reads as a notification that never clears */}
            {hasNewReply && (
              <span className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-emerald-300 border-2 border-white animate-pulse" />
            )}
          </button>
        </motion.div>
      )}

      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>

      {/* Interactive Chat Window Modal */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 25, transformOrigin: 'bottom right' }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 25 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            drag
            dragControls={chatDrag}
            dragListener={false}
            dragMomentum={false}
            dragElastic={0}
            dragConstraints={dragArea}
            // Lenis (smooth scroll on the landing page) swallows wheel events unless told to skip this subtree
            data-lenis-prevent
            role="dialog"
            aria-label="Trợ lý ảo Navi"
            aria-modal={isPhone || undefined}
            onKeyDown={trapTab}
            className={`fixed z-50 bg-white flex flex-col overflow-hidden shadow-[0_20px_60px_rgba(6,35,25,0.22)]
              inset-0 h-[100dvh] w-full
              sm:inset-auto sm:bottom-6 sm:right-6 sm:rounded-[24px] sm:border sm:border-emerald-500/25 sm:max-h-[calc(100dvh-3rem)]
              ${isExpanded ? 'sm:w-[min(720px,calc(100vw-3rem))] sm:h-[85vh]' : 'sm:w-[410px] sm:h-[620px]'}`}
          >
            {/* Header */}
            <div
              onPointerDown={startChatDrag}
              title="Kéo để di chuyển khung chat"
              className="bg-[#062319] p-4 sm:px-5 flex items-center justify-between text-white border-b border-emerald-500/30 shrink-0 sm:cursor-grab sm:active:cursor-grabbing sm:touch-none sm:select-none"
            >
              <div className="flex items-center gap-3">
                <div className="relative w-10 h-10 rounded-full bg-emerald-950 border border-emerald-500/40 p-1 flex items-center justify-center">
                  <img src="/mascot/pbot_waving.png" alt="Navi" draggable={false} className="w-8 h-8 object-contain" />
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#10b981] border border-[#062319]" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5 leading-none">
                    <h4 className="font-extrabold text-sm text-white">Trợ lý ảo Navi</h4>
                    <span className="text-[9px] font-bold uppercase tracking-wider text-[#6ee7b7] bg-emerald-900/80 px-1.5 py-0.5 rounded border border-emerald-500/30">
                      AI 24/7
                    </span>
                  </div>
                  <span className="text-[11px] text-[#a7f3d0]/80">
                    {statusText}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  onClick={handleClearHistory}
                  disabled={isThinking}
                  title={clearArmed ? 'Bấm lần nữa để xóa' : 'Xóa đoạn chat'}
                  aria-label={clearArmed ? 'Bấm lần nữa để xóa đoạn chat' : 'Xóa đoạn chat'}
                  className={`p-2 rounded-lg flex items-center gap-1 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 ${clearArmed ? 'bg-red-600 text-white' : 'text-emerald-200/70 hover:text-white hover:bg-white/10'}`}
                >
                  <Trash2 size={16} />
                  {clearArmed && <span>Xóa?</span>}
                </button>
                <button
                  onClick={() => setIsExpanded((v) => !v)}
                  title={isExpanded ? 'Thu nhỏ' : 'Phóng to'}
                  aria-label={isExpanded ? 'Thu nhỏ' : 'Phóng to'}
                  className="hidden sm:block p-2 rounded-lg text-emerald-200/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  {isExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  title="Đóng chat (Esc)"
                  aria-label="Đóng chat"
                  className="p-2 rounded-lg text-emerald-200/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="relative flex-1 min-h-0">
              <div
                ref={scrollRef}
                onScroll={handleScroll}
                // One spoken channel for messages (role=log is polite already); events go to the sr-only announcement. Team audit 29/10:
                // the header status and the thinking indicator were live regions too, so a reply could be read twice
                role="log"
                className="absolute inset-0 p-4 overflow-y-auto overscroll-contain space-y-3.5 bg-[#f7fdf9]"
              >
                {messages.map((msg) => {
                  const isNavi = msg.sender === 'navi';
                  if (msg.isNote) {
                    return (
                      <div key={msg.id} className="flex items-center justify-center gap-2 text-[11px] text-gray-600">
                        <span>{msg.text}</span>
                        {msg.retry && (
                          <button
                            onClick={() => handleRetry(msg.id, msg.retry!)}
                            disabled={isThinking}
                            className="font-semibold text-[#059669] hover:underline disabled:opacity-40 cursor-pointer"
                          >
                            Hỏi lại
                          </button>
                        )}
                      </div>
                    );
                  }
                  return (
                    <div key={msg.id} className={`flex items-start gap-2.5 ${isNavi ? 'justify-start' : 'justify-end'}`}>
                      {isNavi && (
                        <div className="w-7 h-7 rounded-full bg-[#e8f7ee] border border-[#c6f6d5] p-0.5 shrink-0 flex items-center justify-center mt-0.5">
                          <img src="/mascot/pbot_waving.png" alt="Navi" className="w-5 h-5 object-contain" />
                        </div>
                      )}

                      <div className={`max-w-[85%] space-y-1 ${isNavi ? 'text-left' : 'text-right'}`}>
                        <div
                          className={`inline-block text-left p-3.5 rounded-[16px] text-[13px] sm:text-sm leading-relaxed shadow-xs break-words ${isNavi
                            ? msg.isError
                              ? 'bg-red-50 text-red-700 border border-red-200 rounded-tl-sm'
                              : 'bg-white text-[#0b3b2c] border border-[#d1fae5] rounded-tl-sm'
                            : 'bg-gradient-to-r from-[#10b981] to-[#059669] text-white rounded-tr-sm font-medium whitespace-pre-line'
                            }`}
                        >
                          {isNavi ? (() => {
                            const price = msg.isError ? null : parsePriceReply(msg.text);
                            return price ? <NaviPriceCard price={price} /> : <RichText text={msg.text} />;
                          })() : msg.text}

                          {(msg.isError || msg.degraded) && msg.retry && (
                            <button
                              onClick={() => handleRetry(msg.id, msg.retry!)}
                              disabled={isThinking}
                              className={`mt-2 px-3 py-1.5 rounded-[8px] bg-white border disabled:opacity-40 font-bold text-xs flex items-center gap-1.5 cursor-pointer ${msg.isError
                                ? 'border-red-200 hover:bg-red-100 text-red-700'
                                : 'border-[#c6f6d5] hover:bg-[#e8f7ee] text-[#059669]'
                                }`}
                            >
                              <RotateCcw size={13} /> Thử lại
                            </button>
                          )}

                          {/* Server-built buttons (directions, support) – URLs come from the server, not the model */}
                          {msg.actions && msg.actions.length > 0 && (
                            <div className="pt-2.5 mt-2.5 border-t border-[#f0fbf5] flex flex-col gap-1.5">
                              {msg.actions.map((a, i) => {
                                const slot = slotOf(a);
                                if (slot) {
                                  if (!slotLink(slot)) return null;
                                  // On that lot's map page the slot is selected in place; elsewhere the link opens the page
                                  return (
                                    <div key={i} className="flex gap-1.5">
                                      {(['2d', '3d'] as const).map((view) => {
                                        const target = { ...slot, view };
                                        return (
                                          <a
                                            key={view}
                                            href={slotLink(target)!}
                                            onClick={(e) => {
                                              if (selectSlotOnPage(target)) e.preventDefault();
                                            }}
                                            className={`${view === '2d' ? 'flex-1' : ''} px-3 py-2 rounded-[10px] bg-[#047857] hover:bg-[#065f46] text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs`}
                                          >
                                            {view === '2d' ? <MapPin size={13} className="shrink-0" /> : <Box size={13} className="shrink-0" />}
                                            <span className="flex-1">{view === '2d' ? a.label : 'Xem 3D'}</span>
                                            <ChevronRight size={14} />
                                          </a>
                                        );
                                      })}
                                    </div>
                                  );
                                }
                                if (a.type === 'open_payment') {
                                  return (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={() => {
                                        navigate(PAYMENT_PATH);
                                        // A full-page link used to close the chat; keep that so the payment page is visible
                                        setIsOpen(false);
                                      }}
                                      className="px-3 py-2 rounded-[10px] bg-[#047857] hover:bg-[#065f46] text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer text-left"
                                    >
                                      <span className="flex-1">{a.label}</span>
                                      <ChevronRight size={14} />
                                    </button>
                                  );
                                }
                                return safeUrl(a.url) ? (
                                  <a
                                    key={i}
                                    href={safeUrl(a.url)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-2 rounded-[10px] bg-[#047857] hover:bg-[#065f46] text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs"
                                  >
                                    <span className="flex-1">{a.label}</span>
                                    <ChevronRight size={14} />
                                  </a>
                                ) : (
                                  <div
                                    key={i}
                                    className="px-3 py-2 rounded-[10px] bg-[#e8f7ee] text-[#0b3b2c] font-semibold text-xs flex items-center gap-1.5"
                                  >
                                    <Phone size={13} className="shrink-0" />
                                    <span>
                                      {a.label}
                                      {a.detail ? `: ${a.detail}` : ''}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Reservation/cancellation drafts run only after the user confirms */}
                          {msg.pendingActions?.map((p) => (
                            <div key={p.id} className="pt-2.5 mt-2.5 border-t border-[#f0fbf5] space-y-2">
                              <p className="font-semibold">{p.summary}</p>
                              <div className="flex gap-2">
                                <button
                                  onClick={() => handleResolve(msg.id, p, true)}
                                  disabled={isThinking}
                                  className="px-3 py-1.5 rounded-[8px] bg-[#10b981] hover:bg-[#059669] disabled:opacity-40 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                                >
                                  <Check size={14} /> Xác nhận
                                </button>
                                <button
                                  onClick={() => handleResolve(msg.id, p, false)}
                                  disabled={isThinking}
                                  className="px-3 py-1.5 rounded-[8px] bg-white border border-gray-300 hover:bg-gray-50 disabled:opacity-40 text-gray-700 font-bold text-xs flex items-center gap-1 cursor-pointer"
                                >
                                  <X size={14} /> Huỷ
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>

                        <span className="block text-[10px] text-gray-600 px-1">
                          {msg.timestamp}
                          {msg.degraded && ' · chế độ dự phòng'}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {isThinking && <ThinkingStage onCancel={() => abortRef.current?.abort()} />}

                <div ref={messagesEndRef} />
              </div>

              <AnimatePresence>
                {hasUnseen && (
                  <motion.button
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    onClick={scrollToBottom}
                    className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-[#062319] text-white text-[11px] font-semibold shadow-lg flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronDown size={14} /> Tin nhắn mới
                  </motion.button>
                )}
              </AnimatePresence>
            </div>

            {/* Quick suggestions: wrap instead of a horizontal strip a mouse wheel can't scroll; about 3 rows, the rest scrolls */}
            {!isThinking && (
              <div className="px-3 pt-2 pb-1.5 bg-white border-t border-[#e8f7ee] flex flex-wrap gap-1.5 shrink-0 max-h-[88px] overflow-y-auto">
                {SUGGESTED_QUESTIONS.map((s) => (s.lotQuery && activeLotName ? { ...s, query: s.lotQuery(activeLotName) } : s)).map((item) => (
                  <button
                    key={item.query}
                    disabled={item.pending}
                    title={item.pending ? 'Tính năng đang được hoàn thiện' : item.query}
                    onClick={() => {
                      unlockAudio();
                      handleSend(item.query);
                    }}
                    className="px-2.5 py-1 rounded-full bg-[#e8f7ee] enabled:hover:bg-[#10b981] text-[#0b3b2c] enabled:hover:text-white border border-[#c6f6d5] text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer disabled:bg-gray-50 disabled:text-gray-400 disabled:border-gray-200 disabled:cursor-not-allowed"
                  >
                    {item.label}
                    {item.pending && <span className="font-normal"> (Đang cập nhật)</span>}
                  </button>
                ))}
              </div>
            )}

            {/* Input */}
            <div className="p-3 bg-white border-t border-[#d1fae5] shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  unlockAudio();
                  handleSend();
                }}
                className="flex items-end gap-2"
              >
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  onChange={handleInputChange}
                  onKeyDown={(e) => {
                    // Enter sends, Shift+Enter breaks the line; ignore Enter while a Vietnamese IME is composing
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      unlockAudio();
                      handleSend();
                    }
                  }}
                  readOnly={isListening}
                  maxLength={2000}
                  aria-label="Câu hỏi cho Navi"
                  placeholder={isListening ? 'Đang nghe, bạn nói đi…' : 'Hỏi Navi về bãi đỗ, giá, đặt chỗ…'}
                  className="flex-1 resize-none px-3.5 py-2.5 rounded-[12px] bg-[#f8fefb] border border-[#d1fae5] focus:border-[#10b981] focus:bg-white text-sm text-[#0b3b2c] placeholder-gray-400 outline-none transition-colors leading-snug"
                  style={{ maxHeight: MAX_INPUT_HEIGHT }}
                />
                <button
                  type="button"
                  onClick={isSpeaking ? stopSpeaking : handleMic}
                  disabled={isThinking}
                  title={micLabel}
                  aria-label={micLabel}
                  className={`w-10 h-10 rounded-[12px] flex items-center justify-center transition-all cursor-pointer shrink-0 disabled:opacity-40 ${isListening
                    ? 'bg-red-500 text-white animate-pulse'
                    : 'bg-[#e8f7ee] text-[#059669] hover:bg-[#d1fae5] border border-[#c6f6d5]'
                    }`}
                >
                  {isSpeaking ? <Square size={14} /> : <Mic size={16} />}
                </button>
                <button
                  type="submit"
                  disabled={!input.trim() || isThinking || isListening}
                  title="Gửi (Enter)"
                  aria-label="Gửi"
                  className="w-10 h-10 rounded-[12px] bg-gradient-to-b from-[#10b981] to-[#059669] hover:from-[#059669] hover:to-[#047857] disabled:opacity-40 text-white flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-xs"
                >
                  <Send size={16} />
                </button>
              </form>

            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default NaviChatbot;
