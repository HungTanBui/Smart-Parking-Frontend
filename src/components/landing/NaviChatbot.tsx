import React, { useState, useRef, useEffect, useCallback, useSyncExternalStore, lazy, Suspense } from 'react';
import { NaviPaymentCard } from './NaviPaymentCard';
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
  CalendarCheck,
} from 'lucide-react';
import { motion, AnimatePresence, useMotionValue, useDragControls } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '@/services/api/apiClient';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import { useUserStore, extractRoleFromJwt } from '@/stores/useUserStore';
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
  slotBookingLink,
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
  supersededActions?: PendingAction[];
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
    text: 'Xin chào, mình là Navi — trợ lý AI của SPACEIN. Mình có thể giúp gì cho bạn hôm nay?',
    timestamp: 'Vừa xong',
  },
];

// `lotQuery` asks about the lot on screen; elsewhere `query` names no lot and Navi asks which one (no lot is assumed)
const SUGGESTED_QUESTIONS: { label: string; query: string; lotQuery?: (lot: string) => string }[] = [
  { label: 'Bãi đỗ gần tôi', query: 'Bãi nào gần đây còn chỗ trống?' },
  { label: 'Gợi ý chỗ đỗ tối ưu', query: 'Gợi ý chỗ đỗ tối ưu cho mình', lotQuery: (lot) => `Gợi ý chỗ đỗ tối ưu cho mình ở ${lot}` },
  { label: 'Bảng giá gửi xe', query: 'Bảng giá các bãi', lotQuery: (lot) => `Bảng giá ${lot}` },
  { label: 'Đặt chỗ trước', query: 'Đặt chỗ trước giúp mình' },
];

// Fixed internal route: the pending reservation's pay button lives in the bookings page; never trust a URL from the AI here
const PAYMENT_PATH = '/bookings';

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
    const kept = messages.slice(-MAX_SAVED_MESSAGES).map(({ pendingActions: _drafts, supersededActions: _superseded, ...m }) => m);
    localStorage.setItem(key, JSON.stringify(kept));
  } catch {
    // storage full or blocked: the chat still works, it just is not kept
  }
};

const savedLauncherOffset = (): { x: number; y: number } => {
  try {
    const saved = JSON.parse(localStorage.getItem(LAUNCHER_POSITION_KEY) ?? 'null');
    const maxX = Math.max(0, window.innerWidth - 96);
    const maxY = Math.max(0, window.innerHeight - 160);
    // Keep the launcher within the current safe band between top header and bottom nav
    if (
      typeof saved?.x === 'number' &&
      typeof saved?.y === 'number' &&
      Math.abs(saved.x) <= maxX &&
      saved.y <= 0 &&
      Math.abs(saved.y) <= maxY
    ) {
      return saved;
    }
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

// Server supersedes older drafts of the same type; mark them inactive locally so stale buttons cannot be clicked.
const supersede = (prev: Message[], items: Message[]): Message[] => {
  const newTypes = new Set(items.flatMap((m) => m.pendingActions?.map((p) => p.type) ?? []));
  if (newTypes.size === 0) return prev;
  return prev.map((m) => {
    if (!m.pendingActions?.length) return m;
    const moved = m.pendingActions.filter((p) => newTypes.has(p.type));
    if (moved.length === 0) return m;
    const remaining = m.pendingActions.filter((p) => !newTypes.has(p.type));
    return {
      ...m,
      pendingActions: remaining,
      supersededActions: [...(m.supersededActions ?? []), ...moved],
    };
  });
};

/** A 4xx whose body still carries a reply (e.g. lot policy not accepted) is shown like an answer: text, buttons and the draft again. */
const errorReply = (err: unknown): Partial<ChatReply> | null => {
  const data = err instanceof ApiError && err.data && typeof err.data === 'object' ? (err.data as Partial<ChatReply>) : null;
  return data && (data.reply || data.actions?.length || data.pendingActions?.length) ? data : null;
};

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
      <Suspense fallback={<img src="/mascot/pbot_waving.png" alt="" className="w-24 h-24 object-contain motion-safe:animate-pulse" />}>
        <Navi state="think" size={130} fidget={false} className="navi-pop" />
      </Suspense>
      <span className="text-xs font-semibold text-[var(--text-main)]">
        {/* aria-hidden: screen readers would read the counter out every second */}
        Navi đang suy nghĩ… <span className="tabular-nums text-[var(--text-muted)]" aria-hidden="true">{seconds}s</span>
      </span>
      {seconds >= 20 && (
        <span className="max-w-[260px] text-[11px] leading-snug text-[var(--text-dim)]">
          Câu cần tra cứu bãi đỗ có thể mất 1–3 phút. Bạn cứ lướt xem tin nhắn cũ trong lúc chờ nhé.
        </span>
      )}
      <button
        onClick={onCancel}
        className="mt-0.5 px-3 py-1 rounded-full border border-[var(--border-main)] bg-[var(--bg-surface)] text-[11px] font-semibold text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-main)] cursor-pointer transition-colors"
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
export const NaviChatbot: React.FC<{ launcherLifted?: boolean; forceLightTheme?: boolean }> = ({
  launcherLifted = false,
  forceLightTheme,
}) => {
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
  const effectiveRole = useUserStore((st) => (st.isLoggedIn ? (extractRoleFromJwt(st.accessToken) ?? st.role) : 'guest'));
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
  useEffect(() => {
    const clampLauncherOnResize = () => {
      const minX = -Math.max(0, window.innerWidth - 96);
      const minY = -Math.max(0, window.innerHeight - 160);
      if (launcherX.get() < minX || launcherX.get() > 0) {
        launcherX.set(Math.min(0, Math.max(minX, launcherX.get())));
      }
      if (launcherY.get() < minY || launcherY.get() > 0) {
        launcherY.set(Math.min(0, Math.max(minY, launcherY.get())));
      }
    };
    window.addEventListener('resize', clampLauncherOnResize);
    return () => window.removeEventListener('resize', clampLauncherOnResize);
  }, [launcherX, launcherY]);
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
    setMessages((prev) => [...supersede(prev, items), ...items]);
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
          // A draft to confirm, quick-reply choices, or a Retry button is only usable inside the chat; never act on the user's behalf
          if (data.pendingActions?.length || data.degraded || data.actions?.some((a) => a.type === 'quick_reply')) openChat();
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
      const body = errorReply(err);
      const failure: Message = body
        ? {
          id: newId(), sender: 'navi', text: body.reply || errorText(err), timestamp: now(),
          actions: body.actions ?? undefined, pendingActions: body.pendingActions ?? undefined,
        }
        : controller.signal.aborted && !(err instanceof ApiError && err.status)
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

  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const isLandingRoute =
    forceLightTheme ??
    (pathname === '/landing' || (pathname === '/' && effectiveRole !== 'user'));
  const hasMobileBottomNav = !['/login', '/register', '/forgot-password', '/auth', '/payment', '/booking', '/landing'].some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
  const launcherBottomClass = launcherLifted
    ? 'bottom-[calc(7.25rem+env(safe-area-inset-bottom))] lg:bottom-24'
    : hasMobileBottomNav
      ? 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-6'
      : 'bottom-[calc(1rem+env(safe-area-inset-bottom))] lg:bottom-6';

  return (
    <div data-theme={isLandingRoute ? 'light' : undefined}>
      {/* Bounds of the draggable launcher: stays clear of top header and mobile bottom navigation */}
      <div
        ref={dragArea}
        className={`fixed inset-x-2 top-[4.5rem] lg:bottom-4 pointer-events-none ${
          hasMobileBottomNav
            ? 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))]'
            : 'bottom-[calc(1rem+env(safe-area-inset-bottom))]'
        }`}
        aria-hidden="true"
      />

      {/* Floating Navi Avatar Trigger (Bottom-Right), draggable within safe viewport bounds */}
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
          className={`fixed ${launcherBottomClass} right-4 lg:right-6 z-40 flex items-center gap-3 cursor-grab active:cursor-grabbing`}
        >
          {notice && (
            // Clicks inside the bubble must not start a launcher drag
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-full right-0 mb-3 w-72 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-3 text-left shadow-xl cursor-default"
            >
              <p className="text-sm font-bold text-[var(--text-main)]">{notice.title}</p>
              {notice.detail && <p className="mt-1 text-xs leading-snug text-[var(--text-muted)]">{notice.detail}</p>}
              <div className="mt-2 flex items-center justify-between gap-2">
                {notice.busy ? (
                  <span />
                ) : (
                  <button
                    onClick={openChat}
                    className="px-3 py-1.5 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-semibold cursor-pointer"
                  >
                    {notice.action ?? 'Xem lý do'}
                  </button>
                )}
                <button
                  onClick={() => setNotice(null)}
                  aria-label="Đóng thông báo của Navi"
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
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
              <span className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-emerald-300 border-2 border-[var(--bg-surface)] animate-pulse" />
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
            className={`fixed z-50 bg-[var(--bg-surface)] text-[var(--text-main)] flex flex-col overflow-hidden shadow-[0_20px_60px_rgba(6,35,25,0.22)] dark:shadow-[0_20px_60px_rgba(0,0,0,0.55)]
              inset-0 h-[100dvh] w-full
              sm:inset-auto sm:bottom-6 sm:right-6 sm:rounded-[24px] sm:border sm:border-[var(--border-main)] sm:max-h-[calc(100dvh-3rem)]
              ${isExpanded ? 'sm:w-[min(720px,calc(100vw-3rem))] sm:h-[85vh]' : 'sm:w-[410px] sm:h-[620px]'}`}
          >
            {/* Header */}
            <div
              onPointerDown={startChatDrag}
              title="Kéo để di chuyển khung chat"
              className="bg-[var(--bg-surface)] px-4 py-3 flex items-center justify-between text-[var(--text-main)] border-b border-[var(--border-main)] shrink-0 sm:cursor-grab sm:active:cursor-grabbing sm:touch-none sm:select-none"
            >
              <div className="flex items-center gap-2.5">
                <div className="relative w-8 h-8 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-main)] p-1 flex items-center justify-center shrink-0">
                  <img src="/mascot/pbot_waving.png" alt="Navi" draggable={false} className="w-6 h-6 object-contain" />
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#10b981] border-2 border-[var(--bg-surface)]" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm text-[var(--text-main)] leading-tight">Trợ lý ảo Navi</h4>
                  <span className="text-[11px] text-[var(--text-muted)] block leading-tight">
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
                  className={`p-1.5 rounded-lg flex items-center gap-1 text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 ${clearArmed ? 'bg-red-600 text-white' : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'}`}
                >
                  <Trash2 size={16} />
                  {clearArmed && <span>Xóa?</span>}
                </button>
                <button
                  onClick={() => setIsExpanded((v) => !v)}
                  title={isExpanded ? 'Thu nhỏ' : 'Phóng to'}
                  aria-label={isExpanded ? 'Thu nhỏ' : 'Phóng to'}
                  className="hidden sm:block p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                >
                  {isExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  title="Đóng chat (Esc)"
                  aria-label="Đóng chat"
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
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
                className="absolute inset-0 px-4 py-4 overflow-y-auto overscroll-contain space-y-4 bg-[var(--bg-surface)]"
              >
                {messages.map((msg, msgIndex) => {
                  const isNavi = msg.sender === 'navi';
                  if (msg.isNote) {
                    return (
                      <div key={msg.id} className="flex items-center justify-center gap-2 text-[11px] text-[var(--text-muted)]">
                        <span>{msg.text}</span>
                        {msg.retry && (
                          <button
                            onClick={() => handleRetry(msg.id, msg.retry!)}
                            disabled={isThinking}
                            className="font-semibold text-[var(--primary-text,var(--primary))] hover:underline disabled:opacity-40 cursor-pointer"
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
                        <div className="w-6 h-6 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-main)] p-0.5 shrink-0 flex items-center justify-center mt-0.5">
                          <img src="/mascot/pbot_waving.png" alt="Navi" className="w-4 h-4 object-contain" />
                        </div>
                      )}

                      <div className={`${isNavi ? 'flex-1 min-w-0 text-left' : 'max-w-[85%] text-right'}`}>
                        <div
                          className={
                            isNavi
                              ? msg.isError
                                ? 'inline-block text-left rounded-2xl bg-[var(--status-error-bg)] text-[var(--status-error)] border border-[var(--status-error-border)] px-3.5 py-2.5 text-[13.5px] leading-relaxed break-words'
                                : 'text-left text-[13.5px] leading-relaxed text-[var(--text-main)] break-words'
                              : 'inline-block text-left rounded-2xl rounded-tr-sm bg-[var(--primary)] text-[var(--on-primary)] font-medium px-3.5 py-2.5 text-[13.5px] leading-relaxed break-words whitespace-pre-line'
                          }
                        >
                          {isNavi ? (() => {
                            const price = msg.isError ? null : parsePriceReply(msg.text);
                            return price ? <NaviPriceCard price={price} /> : <RichText text={msg.text} />;
                          })() : msg.text}

                          {(msg.isError || msg.degraded) && msg.retry && (
                            <button
                              onClick={() => handleRetry(msg.id, msg.retry!)}
                              disabled={isThinking}
                              className={`mt-2.5 px-3 py-1.5 rounded-lg bg-[var(--bg-surface-2)] border disabled:opacity-40 font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors ${msg.isError
                                ? 'border-[var(--status-error-border)] hover:bg-[var(--status-error-bg)] text-[var(--status-error)]'
                                : 'border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] text-[var(--primary-text,var(--primary))]'
                                }`}
                            >
                              <RotateCcw size={13} /> Thử lại
                            </button>
                          )}

                          {/* "Ý bạn là …?" chips: tapping one sends its text; once answered (a later message exists) they are spent */}
                          {msg.actions?.some((a) => a.type === 'quick_reply') && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Gợi ý trả lời">
                              {msg.actions.filter((a) => a.type === 'quick_reply' && a.detail).map((a, i) => {
                                const answered = msgIndex < messages.length - 1;
                                return (
                                  <button
                                    key={i}
                                    type="button"
                                    disabled={answered || isThinking}
                                    onClick={() => handleSend(a.detail!)}
                                    aria-label={`Trả lời: ${a.label}`}
                                    className="px-3 py-1.5 rounded-full border border-[var(--primary)] text-[var(--primary-text,var(--primary))] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-xs text-left cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
                                  >
                                    {a.label}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* Server-built buttons (directions, support) – URLs come from the server, not the model */}
                          {msg.actions && msg.actions.some((a) => a.type !== 'quick_reply') && (
                            <div className="pt-2.5 mt-2.5 border-t border-[var(--border-main)] flex flex-col gap-1.5">
                              {msg.actions.map((a, i) => {
                                if (a.type === 'quick_reply') return null;
                                const slot = slotOf(a);
                                if (slot) {
                                  const mapHref = slotLink({ ...slot, view: '2d' });
                                  // On that lot's map page the slot is selected in place; elsewhere the link opens the page
                                  return (
                                    <div key={i} className="flex flex-col gap-1.5">
                                      {mapHref && (
                                        <div className="flex gap-1.5">
                                          {(['2d', '3d'] as const).map((view) => {
                                            const target = { ...slot, view };
                                            return (
                                              <a
                                                key={view}
                                                href={slotLink(target)!}
                                                onClick={(e) => {
                                                  if (selectSlotOnPage(target)) e.preventDefault();
                                                }}
                                                className={`${view === '2d' ? 'flex-1' : ''} px-3 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-semibold text-xs flex items-center gap-1.5 transition-colors`}
                                              >
                                                {view === '2d' ? <MapPin size={13} className="shrink-0" /> : <Box size={13} className="shrink-0" />}
                                                <span className="flex-1">{view === '2d' ? a.label : 'Xem 3D'}</span>
                                                <ChevronRight size={14} />
                                              </a>
                                            );
                                          })}
                                        </div>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          navigate(slotBookingLink(slot));
                                          setIsOpen(false);
                                        }}
                                        className="w-full px-3 py-2 rounded-xl border border-[var(--primary)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--primary-text,var(--primary))] font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer text-left"
                                      >
                                        <CalendarCheck size={13} className="shrink-0" aria-hidden="true" />
                                        <span className="flex-1">Đặt ô {slot.slotCode} ngay</span>
                                        <ChevronRight size={14} aria-hidden="true" />
                                      </button>
                                    </div>
                                  );
                                }
                                if (a.type === 'open_payment') {
                                  // Paid inside the chat (plan 27/11 GĐ 6); without a booking reference fall back to the bookings page
                                  return a.detail ? <NaviPaymentCard key={i} bookingRef={a.detail} /> : (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={() => {
                                        navigate(PAYMENT_PATH);
                                        setIsOpen(false);
                                      }}
                                      className="px-3 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer text-left"
                                    >
                                      <span className="flex-1">{a.label}</span>
                                      <ChevronRight size={14} />
                                    </button>
                                  );
                                }
                                if (a.type === 'open_lot_policy') {
                                  // The user reads and ticks the policy on the booking page; Navi never accepts it for them
                                  // Only the lot code: the booking page cannot resolve Navi's numeric lotId
                                  const lot = a.lotCode;
                                  return lot ? (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={() => {
                                        navigate(`/booking?lotId=${encodeURIComponent(lot)}`);
                                        setIsOpen(false);
                                      }}
                                      className="px-3 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer text-left"
                                    >
                                      <span className="flex-1">{a.label}</span>
                                      <ChevronRight size={14} aria-hidden="true" />
                                    </button>
                                  ) : null;
                                }
                                if (a.type === 'open_bookings') {
                                  return (
                                    <button
                                      key={i}
                                      type="button"
                                      onClick={() => {
                                        navigate('/bookings');
                                        setIsOpen(false);
                                      }}
                                      className="px-3 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer text-left"
                                    >
                                      <CalendarCheck size={13} className="shrink-0" aria-hidden="true" />
                                      <span className="flex-1">{a.label || 'Xem lịch sử đặt chỗ'}</span>
                                      <ChevronRight size={14} aria-hidden="true" />
                                    </button>
                                  );
                                }
                                return safeUrl(a.url) ? (
                                  <a
                                    key={i}
                                    href={safeUrl(a.url)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-semibold text-xs flex items-center gap-1.5 transition-colors"
                                  >
                                    <span className="flex-1">{a.label}</span>
                                    <ChevronRight size={14} />
                                  </a>
                                ) : (
                                  <div
                                    key={i}
                                    className="px-3 py-2 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] font-medium text-xs flex items-center gap-1.5"
                                  >
                                    <Phone size={13} className="shrink-0 text-[var(--primary-text,var(--primary))]" />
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
                            <div key={p.id} className="pt-2.5 mt-2.5 border-t border-[var(--border-main)] space-y-2">
                              <p className="font-semibold">{p.summary}</p>
                              <div className="flex gap-2">
                                <button
                                  onClick={() => handleResolve(msg.id, p, true)}
                                  disabled={isThinking}
                                  className="px-3 py-1.5 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-40 text-[var(--on-primary)] font-semibold text-xs flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Check size={14} /> Xác nhận
                                </button>
                                <button
                                  onClick={() => handleResolve(msg.id, p, false)}
                                  disabled={isThinking}
                                  className="px-3 py-1.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 text-[var(--text-main)] font-semibold text-xs flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <X size={14} /> Huỷ
                                </button>
                              </div>
                            </div>
                          ))}

                          {msg.supersededActions?.map((p) => (
                            <div key={p.id} className="pt-2.5 mt-2.5 border-t border-[var(--border-main)] space-y-2">
                              <p className="font-semibold text-[var(--text-muted)] opacity-60">{p.summary}</p>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled
                                  aria-describedby={`superseded-${p.id}`}
                                  className="px-3 py-1.5 rounded-lg bg-[var(--primary)] disabled:opacity-40 text-[var(--on-primary)] font-semibold text-xs flex items-center gap-1 cursor-not-allowed"
                                >
                                  <Check size={14} /> Xác nhận
                                </button>
                                <span id={`superseded-${p.id}`} className="text-[11px] text-[var(--text-muted)]">
                                  Đã thay bằng bản mới
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>

                        {msg.degraded && (
                          <span className="block text-[11px] text-[var(--text-muted)] mt-1">
                            Chế độ dự phòng
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Minimalist 2x2 starter prompt suggestions (shown only before conversation starts) */}
                {messages.length <= 1 && !isThinking && (
                  <div className="pt-1 grid grid-cols-2 gap-2">
                    {SUGGESTED_QUESTIONS.map((s) => (s.lotQuery && activeLotName ? { ...s, query: s.lotQuery(activeLotName) } : s)).map((item) => (
                      <button
                        key={item.query}
                        type="button"
                        title={item.query}
                        onClick={() => {
                          unlockAudio();
                          handleSend(item.query);
                        }}
                        className="px-3 py-2.5 rounded-xl bg-[var(--bg-surface-2)]/70 hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-left text-xs font-medium text-[var(--text-main)] transition-colors cursor-pointer leading-snug"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}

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
                    className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-[var(--bg-surface-2)] text-[var(--text-main)] border border-[var(--border-main)] text-[11px] font-semibold shadow-lg flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                  >
                    <ChevronDown size={14} /> Tin nhắn mới
                  </motion.button>
                )}
              </AnimatePresence>
            </div>

            {/* Unified Composer Input (ChatGPT / Gemini style) */}
            <div className="px-3 pb-3 pt-2 bg-[var(--bg-surface)] shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  unlockAudio();
                  handleSend();
                }}
                className="rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] focus-within:border-[var(--text-dim)] px-3 py-2 flex items-end gap-1.5 transition-colors"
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
                  className="flex-1 resize-none bg-transparent border-0 focus:outline-none focus:ring-0 px-1 py-1 text-sm text-[var(--text-main)] placeholder:text-[var(--text-placeholder)] leading-snug"
                  style={{ maxHeight: MAX_INPUT_HEIGHT }}
                />
                <button
                  type="button"
                  onClick={isSpeaking ? stopSpeaking : handleMic}
                  disabled={isThinking}
                  title={micLabel}
                  aria-label={micLabel}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-40 ${isListening
                    ? 'bg-red-500 text-white animate-pulse'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                    }`}
                >
                  {isSpeaking ? <Square size={14} /> : <Mic size={16} />}
                </button>
                <button
                  type="submit"
                  disabled={!input.trim() || isThinking || isListening}
                  title="Gửi (Enter)"
                  aria-label="Gửi"
                  className="w-8 h-8 rounded-full bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-30 text-[var(--on-primary)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <Send size={15} />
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
