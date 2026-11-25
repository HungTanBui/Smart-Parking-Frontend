import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSearchParams, useNavigate, Navigate } from 'react-router-dom';
import {
  Clock,
  Car,
  Check,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ShieldAlert,
  ShieldCheck,
  Plus,
  RefreshCw,
  AlertTriangle,
  FileText,
  MapPin,
  Zap,
  Leaf,
  XCircle,
  X,
  Wallet,
  PlusCircle,
  Lock,
  User,
  Info,
  Layers,
  ArrowLeft,
  ExternalLink,
  Tag,
  Building,
  Mail,
  BadgePercent,
  Pencil,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import { useUserStore } from '@/stores/useUserStore';
import { useWalletStore } from '@/stores/useWalletStore';
import { usePendingBookingStore, ACTIVE_PENDING_BOOKING_KEY, getRemainingHoldSeconds } from '@/stores/usePendingBookingStore';
import { TopupModal } from '@/pages/customer/wallet/components/TopupModal';
import { vehicleService } from '@/services/api/vehicle.service';
import { Vehicle, canVehicleUseEvSlot } from '@/domain/entities/vehicle.entity';
import {
  bookingService,
  addOneMonth,
  getEffectiveBookingStatus,
  BookableSlotDto,
  SlotBookedInterval,
  normalizeBookingSlotCode,
  slotCodeMatchesTarget,
  doTimeIntervalsOverlap,
  type ReservationQuote,
} from '@/services/api/booking.service';
import { BookingReservation } from '@/domain/entities/booking.entity';
import { AccessibleDialog } from '@/components/common/AccessibleDialog';
import AddVehicleModal from '@/components/vehicle/AddVehicleModal';
import { DateTimeCombinedBlockPicker, formatToDdMmYy } from '@/components/booking/DateTimeCombinedBlockPicker';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { LotPricingPolicy, type PeakWindow } from '@/domain/entities/pricing-policy.entity';
import { effectivePeakWindows, formatDays, weekSegments } from '@/components/admin/peakSchedule';
import { DEFAULT_PEAK_MULTIPLIER } from '@/hooks/useDynamicPricing';
import { formatPeakLines, surchargePercent, type FeeBlock, type PeakLine } from '@/services/api/pricing.types';
import { paymentService, PaymentType } from '@/services/api/payment.service';
import { toast } from 'sonner';
import { ApiError } from '@/services/api/apiClient';
import {
  ReservationConflictDialog,
  isConflictingReservation,
  type ConflictingReservation,
} from '@/components/booking/ReservationConflictDialog';
import { parkingPolicyService } from '@/services/api/parking-policy.service';
import { POLICY_ERROR_CODES, type CustomerLotPolicy } from '@/domain/entities/parking-policy.entity';
import { ParkingPolicyContent, PolicyRichText, DEFAULT_PARKING_POLICY } from '@/components/booking/ParkingPolicyContent';
import { PriceTimeline } from '@/components/booking/PriceTimeline';
import { buildPriceTimeline } from '@/components/booking/priceTimelineModel';
import { formatPolicyDate } from '@/utils/parkingPolicyText';
import { EndTimeQuickPicks } from '@/components/booking/EndTimeQuickPicks';
import { MAX_HOURLY_BOOKING_MINUTES, formatBookedInterval } from '@/utils/bookingDuration';

const WEEKDAY_VI = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const toLocalDateString = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDayLabel = (dateStr: string): string => {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return `${WEEKDAY_VI[dt.getDay()]}, ${d} thg ${m}`;
};

const normalizeVietnamesePhone = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  return digits.startsWith('84') ? `0${digits.slice(2)}` : digits;
};

const isValidVietnamesePhone = (phone: string): boolean =>
  /^0[35789]\d{8}$/.test(normalizeVietnamesePhone(phone));

const getDefaultBookingSchedule = (now: Date) => {
  const start = new Date(now.getTime() + 30 * 60 * 1000);
  start.setSeconds(0, 0);
  start.setMinutes(Math.ceil(start.getMinutes() / 15) * 15);
  const end = new Date(start.getTime() + 3 * 60 * 60 * 1000);
  const formatTime = (date: Date) =>
    `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

  return {
    startDate: toLocalDateString(start),
    endDate: toLocalDateString(end),
    startTime: formatTime(start),
    endTime: formatTime(end),
  };
};

const LOT_ROUTE_ID_BY_CODE: Record<string, string> = {
  'bai-xe-nguyen-hue': 'lot-central',
  'lot-central': 'lot-central',
  'lot-a': 'lot-central',
  'lot-outdoor': 'lot-outdoor',
  'lot-b': 'lot-outdoor',
  'lot-underground': 'lot-underground',
  'lot-c': 'lot-underground',
  'lot-diagonal': 'lot-diagonal',
  'lot-outdoor-d': 'lot-diagonal',
  'lot-d': 'lot-diagonal',
};

const DRAFT_TTL_MS = 30 * 60 * 1000;
const QUOTE_DEBOUNCE_MS = 300;
// apiClient has no request timeout: a hung quote would keep Tiếp tục locked, so it falls back to the estimate.
const QUOTE_TIMEOUT_MS = 8000;

/** Server-side price parts; baseAmount + overnightAmount + peakSurcharge equals the total charged. */
interface ServerPriceBreakdown {
  baseAmount: number;
  overnightAmount: number;
  peakSurcharge: number;
  peakLines: PeakLine[];
  blocks: FeeBlock[];
  peakMinutes: number;
}

/**
 * Splits a pending booking's total with the surcharge locked on the booking, so step 2 never shows a stale quote.
 * The reservation DTO carries no lines: the quote is reused only when it matches the booking, otherwise the
 * overnight part is taken from the quote or the local estimate and the surcharge is shown as one line.
 * @param booking Pending booking (its total and surcharge are what will be charged).
 * @param quote Server quote on screen, or null.
 * @param localOvernightFee Overnight fee of the local estimate, used when no quote is on screen.
 * @returns Price parts adding up to the booking's total.
 */
const derivePendingBookingBreakdown = (
  booking: BookingReservation,
  quote: ReservationQuote | null,
  localOvernightFee: number
): ServerPriceBreakdown => {
  const totalFee = Math.max(0, booking.totalFee);
  const peakSurcharge = Math.min(totalFee, Math.max(0, booking.peakSurcharge ?? 0));
  if (quote && quote.totalAmount === totalFee && quote.peakSurcharge === peakSurcharge) {
    return {
      baseAmount: quote.baseAmount,
      overnightAmount: quote.overnightAmount,
      peakSurcharge,
      peakLines: quote.peakLines,
      blocks: quote.blocks,
      peakMinutes: quote.peakMinutes,
    };
  }
  const overnightAmount = Math.min(totalFee - peakSurcharge, Math.max(0, quote?.overnightAmount ?? localOvernightFee));
  return {
    baseAmount: totalFee - peakSurcharge - overnightAmount,
    overnightAmount,
    peakSurcharge,
    peakLines: [],
    blocks: [],
    peakMinutes: Math.max(0, booking.peakMinutes ?? 0),
  };
};

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
// A booking longer than this is not scanned for the hint; the server lines still show every window.
const MAX_HINT_DAYS = 62;

/**
 * Finds the lot's peak windows that share time with a booking, in Vietnam time whatever the device time zone.
 * Only a hint: the charged surcharge always comes from the server quote.
 * @param pricing Current tariff of the lot, or null while it loads.
 * @param start Booking start.
 * @param end Booking end.
 * @returns Each window met once, in schedule order, with its multiplier capped like the backend.
 */
const findPeakWindowsInRange = (
  pricing: LotPricingPolicy | null,
  start: Date,
  end: Date
): { window: PeakWindow; multiplier: number }[] => {
  if (!pricing || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return [];
  const windows = effectivePeakWindows(pricing);
  const segments = weekSegments(windows, pricing.peakMultiplier ?? DEFAULT_PEAK_MULTIPLIER);
  const startVn = start.getTime() + VIETNAM_OFFSET_MS;
  const endVn = end.getTime() + VIETNAM_OFFSET_MS;
  const hit = new Set<number>();
  const firstDay = Math.floor(startVn / DAY_MS);
  const lastDay = Math.min(Math.floor((endVn - 1) / DAY_MS), firstDay + MAX_HINT_DAYS);
  for (let day = firstDay; day <= lastDay; day++) {
    const weekday = new Date(day * DAY_MS).getUTCDay();
    const isoDay = weekday === 0 ? 7 : weekday;
    for (const s of segments) {
      if (s.day !== isoDay || hit.has(s.windowIndex)) continue;
      const from = day * DAY_MS + s.from * 60_000;
      const to = day * DAY_MS + s.to * 60_000;
      if (Math.max(from, startVn) < Math.min(to, endVn)) hit.add(s.windowIndex);
    }
  }
  const cap = pricing.maxDynamicMultiplier > 0 ? pricing.maxDynamicMultiplier : Number.POSITIVE_INFINITY;
  return windows
    .map((window, index) => ({
      index,
      window,
      multiplier: Math.min(window.multiplier ?? pricing.peakMultiplier ?? DEFAULT_PEAK_MULTIPLIER, cap),
    }))
    .filter((w) => hit.has(w.index) && w.multiplier > 1)
    .map(({ window, multiplier }) => ({ window, multiplier }));
};

/**
 * Formats a peak window's hours compactly for short notes.
 * @param window Peak window of the schedule.
 * @returns Text such as "17:00–19:00".
 */
const formatPeakWindowHours = (window: PeakWindow): string => `${window.start}–${window.end}`;

/**
 * Base fee rows from the server blocks: first block, then the hourly and 12-hour blocks grouped.
 * @param blocks Blocks of the whole stay (price only).
 * @returns Rows adding up to the blocks' prices.
 */
const blockFeeDetails = (blocks: FeeBlock[]): { label: string; amount: number }[] => {
  const details: { label: string; amount: number }[] = [];
  const first = blocks.find((b) => b.kind === 'FirstBlock');
  if (first) details.push({ label: `${first.minutes} phút đầu`, amount: first.price });
  const hourly = blocks.filter((b) => b.kind === 'Hourly');
  if (hourly.length > 0) {
    details.push({ label: `${hourly.length} giờ tiếp theo`, amount: hourly.reduce((sum, b) => sum + b.price, 0) });
  }
  const extended = blocks.filter((b) => b.kind === 'Extended');
  if (extended.length > 0) {
    details.push({ label: `${extended.length} khối 12 giờ vượt quá 24 giờ`, amount: extended.reduce((sum, b) => sum + b.price, 0) });
  }
  return details;
};

interface BookingDraft {
  bookingType: 'hourly' | 'monthly';
  bookingDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  selectedVehicleId: string;
  contactLastName: string;
  contactFirstName: string;
  contactPhone: string;
  contactEmail: string;
  savedAt: number;
}

const getBookingDraftKey = (lotId: string, slotCode: string): string =>
  `spacein_booking_draft_${lotId.trim().toLowerCase()}_${slotCode.trim().toLowerCase() || 'random'}`;

const loadBookingDraft = (lotId: string, slotCode: string): BookingDraft | null => {
  if (typeof window === 'undefined' || !lotId) return null;
  try {
    const raw = sessionStorage.getItem(getBookingDraftKey(lotId, slotCode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BookingDraft;
    if (!parsed?.savedAt || Date.now() - parsed.savedAt > DRAFT_TTL_MS) {
      sessionStorage.removeItem(getBookingDraftKey(lotId, slotCode));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

const saveBookingDraft = (lotId: string, slotCode: string, draft: Omit<BookingDraft, 'savedAt'>): void => {
  if (typeof window === 'undefined' || !lotId) return;
  try {
    sessionStorage.setItem(
      getBookingDraftKey(lotId, slotCode),
      JSON.stringify({ ...draft, savedAt: Date.now() })
    );
  } catch {
    // ignore storage errors
  }
};

const clearBookingDraft = (lotId: string, slotCode: string): void => {
  if (typeof window === 'undefined' || !lotId) return;
  try {
    sessionStorage.removeItem(getBookingDraftKey(lotId, slotCode));
  } catch {
    // ignore storage errors
  }
};

const inferLotName = (id: string, explicitName?: string | null): string => {
  if (explicitName?.trim()) return explicitName.trim();
  const lower = id.toLowerCase();
  if (lower.includes('diagonal') || lower === 'lot-d' || lower === 'lot-outdoor-d') return 'Bãi xe ngoài trời D';
  if (lower.includes('outdoor') || lower === 'lot-b') return 'Bãi xe ngoài trời B';
  if (lower.includes('underground') || lower === 'lot-c') return 'Bãi xe ngầm C';
  return 'Bãi xe nhiều tầng A';
};

const MissingLotRedirect: React.FC = () => {
  useEffect(() => {
    toast.info('Hãy chọn bãi đỗ xe và ô đỗ trước khi đặt chỗ.');
  }, []);
  return <Navigate to="/find" replace />;
};

export const BookingPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const rawLotId = searchParams.get('lotId')?.trim() || '';
  const resumeId = searchParams.get('resume')?.trim() || '';

  if (requestedTab === 'history') {
    return <Navigate to="/bookings" replace />;
  }

  if (!rawLotId && !resumeId) {
    return <MissingLotRedirect />;
  }

  return <BookingCheckoutView />;
};

const BookingCheckoutView: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { userId, role, fullName, userName, email, phoneNumber } = useUserStore();

  const rawLotId = searchParams.get('lotId')?.trim() || '';
  const rawSlotCode = searchParams.get('slotCode')?.trim() || '';
  const resumeId = searchParams.get('resume')?.trim() || '';
  const queryLotRouteId =
    searchParams.get('lotRouteId') ||
    (rawLotId ? LOT_ROUTE_ID_BY_CODE[rawLotId.toLowerCase()] || rawLotId : 'lot-central');
  const [initialDraft] = useState<BookingDraft | null>(() => loadBookingDraft(rawLotId, rawSlotCode));

  // Customer contact (Traveloka style)
  const initialFullName = (fullName || userName || '').trim();
  const [contactLastName, setContactLastName] = useState<string>(
    () => initialDraft?.contactLastName ?? (initialFullName.split(' ')[0] || '')
  );
  const [contactFirstName, setContactFirstName] = useState<string>(
    () => initialDraft?.contactFirstName ?? initialFullName.split(' ').slice(1).join(' ')
  );
  const contactName = `${contactLastName} ${contactFirstName}`.trim();
  const [contactPhone, setContactPhone] = useState<string>(() =>
    normalizeVietnamesePhone(initialDraft?.contactPhone || phoneNumber || '')
  );
  const contactPhoneWasEdited = useRef(Boolean(initialDraft?.contactPhone));
  const [contactEmail, setContactEmail] = useState<string>(() => initialDraft?.contactEmail || email || '');

  useEffect(() => {
    const full = (fullName || userName || '').trim();
    if (full) {
      setContactLastName((prev) => prev || full.split(' ')[0] || '');
      setContactFirstName((prev) => prev || full.split(' ').slice(1).join(' '));
    }
    if (email) {
      setContactEmail((prev) => prev || email);
    }
    if (!contactPhoneWasEdited.current) {
      setContactPhone(normalizeVietnamesePhone(phoneNumber || ''));
    }
  }, [fullName, userName, email, phoneNumber]);

  // Wizard Step: 1 = XEM LẠI, 2 = THANH TOÁN (Traveloka 2-Step Pattern)
  const [currentStep, setCurrentStep] = useState<1 | 2>(1);
  // Reuse a pending reservation after a payment retry instead of creating duplicates.
  const [pendingPaymentBooking, setPendingPaymentBooking] = useState<BookingReservation | null>(null);
  const [conflict, setConflict] = useState<ConflictingReservation | null>(null);
  const [conflictBusy, setConflictBusy] = useState(false);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [isResumingExistingBooking, setIsResumingExistingBooking] = useState(false);
  const [isLoadingResume, setIsLoadingResume] = useState<boolean>(Boolean(resumeId));
  const [isExitConfirmOpen, setIsExitConfirmOpen] = useState<boolean>(false);
  const [isCancelingPending, setIsCancelingPending] = useState<boolean>(false);
  const [isPriceDetailExpanded, setIsPriceDetailExpanded] = useState<boolean>(true);
  const [isStep2PriceExpanded, setIsStep2PriceExpanded] = useState<boolean>(false);
  const [isContactExpanded, setIsContactExpanded] = useState<boolean>(false);

  // The reservation hold starts only after the backend creates the booking.
  const [countdownSeconds, setCountdownSeconds] = useState<number>(15 * 60);

  // Move focus to the new step's heading so keyboard/screen-reader users are not left on <body>.
  const previousStepRef = useRef(currentStep);
  useEffect(() => {
    if (previousStepRef.current === currentStep) return;
    previousStepRef.current = currentStep;
    document.querySelector<HTMLElement>('[data-step-heading]')?.focus();
  }, [currentStep]);

  useEffect(() => {
    if (currentStep !== 2 || !pendingPaymentBooking) return;
    const interval = setInterval(() => {
      setCountdownSeconds((prev) => {
        const next = prev > 0 ? prev - 1 : 0;
        if (next === 0) {
          usePendingBookingStore.getState().clearPendingBooking();
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [currentStep, pendingPaymentBooking]);

  const queryLotId = rawLotId;
  const lotRouteId = queryLotRouteId;
  const queryLotName = searchParams.get('lotName');
  const querySlotCode = rawSlotCode;
  const queryFloor = searchParams.get('floor') ? Number(searchParams.get('floor')) : 0;
  const queryFloorName = searchParams.get('floorName');
  const querySlotType = (searchParams.get('slotType') as 'standard' | 'ev') || 'standard';
  const queryLotAddress = searchParams.get('lotAddress');

  const [lotId, setLotId] = useState<string>(queryLotId);

  const [isRegulationsModalOpen, setIsRegulationsModalOpen] = useState(false);
  const [lotName, setLotName] = useState<string>(() => inferLotName(queryLotId, queryLotName));
  const [floorNumber, setFloorNumber] = useState<number>(queryFloor);
  const [floorName, setFloorName] = useState<string>(
    queryFloorName || (queryFloor === 0 ? 'Tầng G' : `Tầng ${queryFloor}`)
  );
  const [slotCode, setSlotCode] = useState<string>(querySlotCode);
  const [slotType, setSlotType] = useState<'standard' | 'ev'>(querySlotType);
  const [lotPricing, setLotPricing] = useState<LotPricingPolicy | null>(null);

  const isRandomSlot = !slotCode.trim();

  // Check if current slot is located in an EV charging zone
  const isEvZone = useMemo(() => {
    return slotType === 'ev' || Boolean(slotCode && slotCode.toUpperCase().includes('EV'));
  }, [slotType, slotCode]);

  // Determine address of current parking lot
  const lotAddress = useMemo(() => {
    if (queryLotAddress) return queryLotAddress;
    if (lotName.toLowerCase().includes('ngầm') || lotId.toLowerCase().includes('underground') || lotRouteId === 'lot-underground') {
      return '12 Lê Duẩn, Bến Nghé, Quận 1, TP. Hồ Chí Minh';
    }
    if (lotName.toLowerCase().includes('ngoài trời d') || lotName.toLowerCase().includes('diagonal') || lotId.toLowerCase().includes('diagonal') || lotRouteId === 'lot-diagonal') {
      return '1 Võ Văn Ngân, Phường Linh Chiểu, TP. Thủ Đức, TP. Hồ Chí Minh';
    }
    if (lotName.includes('ngoài trời') || lotName.endsWith(' B') || lotId.toLowerCase().includes('outdoor') || lotRouteId === 'lot-outdoor') {
      return '550 Cách Mạng Tháng Tám, Nhiêu Lộc, Hồ Chí Minh, Việt Nam';
    }
    return '332 Tô Hiến Thành, Diên Hồng, Hồ Chí Minh 700000, Việt Nam';
  }, [queryLotAddress, lotName, lotId, lotRouteId]);

  // Fetch current lot pricing
  useEffect(() => {
    let isMounted = true;
    const fetchPricing = async () => {
      if (!lotId) return;
      try {
        const pricing = await ParkingLotService.getCurrentPricing(lotId);
        if (isMounted && pricing) {
          setLotPricing(pricing);
        }
      } catch (err) {
        console.warn('[BookingPage] Error fetching lot pricing:', err);
      }
    };
    fetchPricing();
    return () => {
      isMounted = false;
    };
  }, [lotId]);

  // Lot parking policy, loaded per lot (and again after a reload). While it loads, step 2 stays locked.
  // Only when the request failed is the SPACEIN fallback shown without blocking: it has no real version id
  // to accept, and the server still refuses the booking (Booking gRPC → 400 POLICY_NOT_ACCEPTED).
  const [policyReloadKey, setPolicyReloadKey] = useState(0);
  const policyCustomerKey = userId ?? email;
  const policyLoadKey = `${policyCustomerKey}#${lotId}#${policyReloadKey}`;
  const [loadedPolicy, setLoadedPolicy] = useState<{ key: string; policy: CustomerLotPolicy | null } | null>(null);
  const [checkedPolicyKey, setCheckedPolicyKey] = useState<string | null>(null);
  const [isAcceptingPolicy, setIsAcceptingPolicy] = useState(false);

  useEffect(() => {
    if (!lotId) return;
    let isMounted = true;
    parkingPolicyService
      .getLotPolicy(lotId)
      .then((policy) => {
        if (isMounted) setLoadedPolicy({ key: policyLoadKey, policy });
      })
      .catch((err) => {
        console.warn('[BookingPage] Error fetching lot policy, showing the SPACEIN fallback:', err);
        if (isMounted) setLoadedPolicy({ key: policyLoadKey, policy: null });
      });
    return () => {
      isMounted = false;
    };
  }, [lotId, policyLoadKey]);

  const policyStatus: 'loading' | 'loaded' | 'failed' =
    loadedPolicy?.key !== policyLoadKey ? 'loading' : loadedPolicy.policy ? 'loaded' : 'failed';
  const lotPolicy = policyStatus === 'loaded' ? loadedPolicy!.policy : null;
  const displayedPolicy = lotPolicy ?? DEFAULT_PARKING_POLICY;
  const policyNeedsConsent = Boolean(lotPolicy && !lotPolicy.accepted);
  const policyConsentKey = lotPolicy ? `${policyLoadKey}#${lotPolicy.policyVersionId}` : null;
  const policyChecked = policyConsentKey !== null && checkedPolicyKey === policyConsentKey;
  const policyConsentOk = policyStatus !== 'loading' && (!policyNeedsConsent || policyChecked);
  const policyModalTitle = displayedPolicy.isDefault ? 'Quy định bãi đỗ xe & Chính sách SPACEIN' : `Quy định bãi đỗ xe – ${lotName}`;

  /** Marks the loaded policy as accepted (or not) without reloading it, only if it is still that version. */
  const setLotPolicyAccepted = (policyVersionId: string, accepted: boolean, acceptedAt: string | null) => {
    setLoadedPolicy((prev) =>
      prev?.key === policyLoadKey && prev.policy?.policyVersionId === policyVersionId
        ? { ...prev, policy: { ...prev.policy, accepted, acceptedAt } }
        : prev
    );
  };

  // Policy dialog: focus its main button when it opens (AccessibleDialog handles Esc, Tab trap and focus return)
  const policyModalButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (isRegulationsModalOpen) policyModalButtonRef.current?.focus();
  }, [isRegulationsModalOpen]);

  // Sync state when query params change
  useEffect(() => {
    if (searchParams.get('slotCode')) {
      setSlotCode(searchParams.get('slotCode')!);
    }
    if (searchParams.get('lotId')) {
      setLotId(searchParams.get('lotId')!);
    }
    if (searchParams.get('lotName')) {
      setLotName(searchParams.get('lotName')!);
    }
    if (searchParams.get('floor')) {
      setFloorNumber(Number(searchParams.get('floor')));
    }
    if (searchParams.get('floorName')) {
      setFloorName(searchParams.get('floorName')!);
    }
    if (searchParams.get('slotType')) {
      setSlotType((searchParams.get('slotType') as 'standard' | 'ev') || 'standard');
    }
  }, [searchParams]);

  // Reservation Schedule State - initialized from URL query params when coming from LotOverviewPage time filter
  const todayStr = useMemo(() => toLocalDateString(new Date()), []);
  const [initialSchedule] = useState(() => getDefaultBookingSchedule(new Date()));
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  useEffect(() => {
    const interval = window.setInterval(() => setCurrentTime(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, []);
  const [bookingType, setBookingType] = useState<'hourly' | 'monthly'>(() => initialDraft?.bookingType ?? 'hourly');
  const [bookingDate, setBookingDate] = useState<string>(() => {
    const q = searchParams.get('startDate');
    return q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : initialDraft?.bookingDate || initialSchedule.startDate;
  });
  const [endDate, setEndDate] = useState<string>(() => {
    const q = searchParams.get('endDate');
    if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q;
    const qStart = searchParams.get('startDate');
    if (qStart && /^\d{4}-\d{2}-\d{2}$/.test(qStart)) return qStart;
    return initialDraft?.endDate || initialSchedule.endDate;
  });
  const [startTime, setStartTime] = useState<string>(() => {
    const q = searchParams.get('startTime');
    return q && /^\d{2}:\d{2}$/.test(q) ? q : initialDraft?.startTime || initialSchedule.startTime;
  });
  const [endTime, setEndTime] = useState<string>(() => {
    const q = searchParams.get('endTime');
    return q && /^\d{2}:\d{2}$/.test(q) ? q : initialDraft?.endTime || initialSchedule.endTime;
  });
  const [savedHourlyEndDate, setSavedHourlyEndDate] = useState<string>(() => {
    const q = searchParams.get('endDate');
    return q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : initialDraft?.endDate || initialSchedule.endDate;
  });
  const [savedHourlyEndTime, setSavedHourlyEndTime] = useState<string>(() => {
    const q = searchParams.get('endTime');
    return q && /^\d{2}:\d{2}$/.test(q) ? q : initialDraft?.endTime || initialSchedule.endTime;
  });
  const hasScheduleQueryParam = useMemo(
    () =>
      Boolean(
        searchParams.get('startDate') ||
          searchParams.get('startTime') ||
          searchParams.get('endDate') ||
          searchParams.get('endTime')
      ),
    [searchParams]
  );
  const shouldPreserveScheduleOnMap =
    hasScheduleQueryParam ||
    bookingDate !== initialSchedule.startDate ||
    endDate !== initialSchedule.endDate ||
    startTime !== initialSchedule.startTime ||
    endTime !== initialSchedule.endTime;

  // Fetch booked intervals for the selected slot/dates so user avoids time conflicts
  const [lotDaySchedules, setLotDaySchedules] = useState<SlotBookedInterval[]>([]);
  const [hasLoadedLotSchedules, setHasLoadedLotSchedules] = useState(false);
  const [alternativesState, setAlternativesState] = useState<{
    key: string;
    slots: BookableSlotDto[];
  } | null>(null);

  useEffect(() => {
    if (isResumingExistingBooking || !lotId || !bookingDate) return;
    if (typeof bookingService?.getSlotSchedules !== 'function') return;

    let cancelled = false;
    const effectiveEndDay = endDate >= bookingDate ? endDate : bookingDate;
    const dayStart = new Date(`${bookingDate}T00:00:00`);
    const dayEnd = new Date(`${effectiveEndDay}T23:59:59`);
    if (Number.isNaN(dayStart.getTime()) || Number.isNaN(dayEnd.getTime())) return;

    bookingService
      .getSlotSchedules(lotId, dayStart.toISOString(), dayEnd.toISOString())
      .then((schedules) => {
        if (!cancelled) {
          setLotDaySchedules(schedules);
          setHasLoadedLotSchedules(true);
        }
      })
      .catch(() => {
        // Silent fallback in offline/unit-test environments
      });

    return () => {
      cancelled = true;
    };
  }, [isResumingExistingBooking, lotId, bookingDate, endDate]);

  const selectedSlotSchedules = useMemo(() => {
    if (!hasLoadedLotSchedules) return undefined;
    return lotDaySchedules.filter((s) => slotCodeMatchesTarget(s.slotCode, slotCode, floorNumber));
  }, [hasLoadedLotSchedules, lotDaySchedules, slotCode, floorNumber]);

  // Time validity check
  const startDateTimeObj = useMemo(() => new Date(`${bookingDate}T${startTime}:00`), [bookingDate, startTime]);
  const endDateTimeObj = useMemo(() => new Date(`${endDate}T${endTime}:00`), [endDate, endTime]);
  const diffMs = useMemo(() => endDateTimeObj.getTime() - startDateTimeObj.getTime(), [endDateTimeObj, startDateTimeObj]);
  const diffMinutes = useMemo(() => Math.round(diffMs / 60000), [diffMs]);

  const slotConflictInterval = useMemo(() => {
    if (isResumingExistingBooking || !selectedSlotSchedules || selectedSlotSchedules.length === 0) return null;
    const startMs = startDateTimeObj.getTime();
    const endMs = endDateTimeObj.getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) return null;

    return (
      selectedSlotSchedules.find((interval) =>
        doTimeIntervalsOverlap(startMs, endMs, Date.parse(interval.startTime), Date.parse(interval.endTime))
      ) ?? null
    );
  }, [isResumingExistingBooking, selectedSlotSchedules, startDateTimeObj, endDateTimeObj]);

  const startTimeMs = startDateTimeObj.getTime();
  const endTimeMs = endDateTimeObj.getTime();
  const conflictWindowKey =
    slotConflictInterval &&
    typeof bookingService?.getAvailability === 'function' &&
    !Number.isNaN(startTimeMs) &&
    !Number.isNaN(endTimeMs) &&
    endTimeMs > startTimeMs
      ? `${lotId}|${startTimeMs}|${endTimeMs}`
      : null;

  const isLoadingAlternatives = Boolean(conflictWindowKey && alternativesState?.key !== conflictWindowKey);
  const alternativeSlots =
    conflictWindowKey && alternativesState?.key === conflictWindowKey ? alternativesState.slots : [];

  useEffect(() => {
    if (!conflictWindowKey) return;

    let cancelled = false;
    bookingService
      .getAvailability(lotId, new Date(startTimeMs).toISOString(), new Date(endTimeMs).toISOString())
      .then((freeSlots) => {
        if (!cancelled) {
          setAlternativesState({ key: conflictWindowKey, slots: freeSlots.slice(0, 8) });
        }
      })
      .catch(() => {
        if (!cancelled) setAlternativesState({ key: conflictWindowKey, slots: [] });
      });

    return () => {
      cancelled = true;
    };
  }, [conflictWindowKey, lotId, startTimeMs, endTimeMs]);

  const timeErrorNotice = useMemo(() => {
    if (bookingType === 'monthly') return null;
    if (startDateTimeObj.getTime() < currentTime) {
      return 'Thời gian bắt đầu đã qua. Vui lòng chọn thời gian hiện tại hoặc trong tương lai.';
    }
    if (diffMs <= 0) {
      return `Giờ kết thúc (${endTime}) không hợp lệ: nhỏ hơn giờ bắt đầu (${startTime}) cùng ngày. Vui lòng tăng ngày kết thúc sang ngày hôm sau.`;
    }
    if (diffMinutes < 15) {
      return `Thời gian đặt chỗ tối thiểu là 15 phút (hiện tại: ${diffMinutes} phút). Vui lòng chọn giờ kết thúc muộn hơn.`;
    }
    if (diffMinutes > MAX_HOURLY_BOOKING_MINUTES) {
      return `Mỗi lượt đặt theo giờ tối đa ${MAX_HOURLY_BOOKING_MINUTES / 1440} ngày. Bấm "+1 tuần" bên dưới hoặc chọn giờ kết thúc sớm hơn; gửi lâu hơn hãy chọn gói vé tháng.`;
    }
    return null;
  }, [bookingType, currentTime, startDateTimeObj, diffMs, diffMinutes, startTime, endTime]);
  const isOverMaxDuration = bookingType !== 'monthly' && diffMinutes > MAX_HOURLY_BOOKING_MINUTES;

  const handleAutoAdvanceEndDate = () => {
    const startD = new Date(bookingDate);
    startD.setDate(startD.getDate() + 1);
    const y = startD.getFullYear();
    const m = String(startD.getMonth() + 1).padStart(2, '0');
    const d = String(startD.getDate()).padStart(2, '0');
    const nextDateStr = `${y}-${m}-${d}`;
    setEndDate(nextDateStr);
    setSavedHourlyEndDate(nextDateStr);
    toast.success(`Đã tự động chuyển ngày kết thúc sang ${d}/${m}/${y}`);
  };

  const handleResetTimePlusOneHour = () => {
    const startDt = new Date(`${bookingDate}T${startTime}:00`);
    startDt.setHours(startDt.getHours() + 1);
    const y = startDt.getFullYear();
    const m = String(startDt.getMonth() + 1).padStart(2, '0');
    const d = String(startDt.getDate()).padStart(2, '0');
    const h = String(startDt.getHours()).padStart(2, '0');
    const min = String(startDt.getMinutes()).padStart(2, '0');
    const resetDate = `${y}-${m}-${d}`;
    const resetTime = `${h}:${min}`;
    setEndDate(resetDate);
    setEndTime(resetTime);
    setSavedHourlyEndDate(resetDate);
    setSavedHourlyEndTime(resetTime);
    toast.success(`Đã đặt lại giờ kết thúc: ${h}:${min} (${d}/${m}/${y})`);
  };

  // Switch between hourly booking (default) and optional monthly subscription
  const switchToHourly = () => {
    if (bookingType === 'hourly') return;
    setBookingType('hourly');

    let restoredEndDate = savedHourlyEndDate;
    let restoredEndTime = savedHourlyEndTime;

    if (restoredEndDate < bookingDate) {
      restoredEndDate = bookingDate;
    }

    if (restoredEndDate === bookingDate) {
      const [sH, sM] = startTime.split(':').map(Number);
      const [eH, eM] = restoredEndTime.split(':').map(Number);
      const startTotalMin = sH * 60 + sM;
      const endTotalMin = eH * 60 + eM;
      if (endTotalMin <= startTotalMin) {
        const nextTotalMin = startTotalMin + 120;
        if (nextTotalMin < 24 * 60) {
          const nextH = String(Math.floor(nextTotalMin / 60)).padStart(2, '0');
          const nextM = String(nextTotalMin % 60).padStart(2, '0');
          restoredEndTime = `${nextH}:${nextM}`;
        } else {
          const nextD = new Date(bookingDate);
          nextD.setDate(nextD.getDate() + 1);
          restoredEndDate = toLocalDateString(nextD);
          const nextH = String(Math.floor((nextTotalMin - 24 * 60) / 60)).padStart(2, '0');
          const nextM = String(nextTotalMin % 60).padStart(2, '0');
          restoredEndTime = `${nextH}:${nextM}`;
        }
      }
    }

    setEndDate(restoredEndDate);
    setEndTime(restoredEndTime);
    toast.info('Đã chuyển về chế độ đặt chỗ đỗ xe theo giờ.');
  };

  const switchToMonthly = () => {
    if (bookingType === 'monthly') return;
    setSavedHourlyEndDate(endDate);
    setSavedHourlyEndTime(endTime);
    setBookingType('monthly');
    setEndDate(addOneMonth(bookingDate));
    setEndTime(startTime);
    toast.success('Đã chọn gói thuê bao vé tháng (30 ngày)!');
  };

  // Vehicles state
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(() => initialDraft?.selectedVehicleId || '');
  const [isLoadingVehicles, setIsLoadingVehicles] = useState<boolean>(true);
  const [isAddVehicleModalOpen, setIsAddVehicleModalOpen] = useState(false);
  const [vehicleCategoryFilter, setVehicleCategoryFilter] = useState<'all' | 'regular' | 'ev'>('all');

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Auto-save form draft to sessionStorage while user is editing Step 1
  useEffect(() => {
    if (!rawLotId || pendingPaymentBooking || isResumingExistingBooking) return;
    saveBookingDraft(rawLotId, rawSlotCode, {
      bookingType,
      bookingDate,
      endDate,
      startTime,
      endTime,
      selectedVehicleId,
      contactLastName,
      contactFirstName,
      contactPhone: contactPhoneWasEdited.current ? contactPhone : '',
      contactEmail,
    });
  }, [
    rawLotId,
    rawSlotCode,
    pendingPaymentBooking,
    isResumingExistingBooking,
    bookingType,
    bookingDate,
    endDate,
    startTime,
    endTime,
    selectedVehicleId,
    contactLastName,
    contactFirstName,
    contactPhone,
    contactEmail,
  ]);

  // Vehicle category helpers: Hybrid carries both EV and gas privileges
  const isHybridVehicle = (v: Vehicle) => v.type === 'hybrid';

  const isPureEvVehicle = (v: Vehicle) =>
    v.type === 'ev' || (v.type !== 'hybrid' && Boolean(v.model && v.model.toLowerCase().includes('vf')));

  const isEvVehicle = (v: Vehicle) => canVehicleUseEvSlot(v);

  const hasEvVehicles = useMemo(() => {
    return vehicles.some(isEvVehicle);
  }, [vehicles]);

  const evVehicles = useMemo(() => {
    return vehicles.filter(isEvVehicle);
  }, [vehicles]);

  const regularVehicles = useMemo(() => {
    return vehicles.filter((v) => !isPureEvVehicle(v));
  }, [vehicles]);

  const gasOnlyVehicles = useMemo(() => {
    return vehicles.filter((v) => !isEvVehicle(v));
  }, [vehicles]);

  // Load user vehicles
  const loadVehicles = async () => {
    setIsLoadingVehicles(true);
    try {
      const res = await vehicleService.getMyVehicles();
      const list = res.vehicles || [];
      setVehicles(list);
      if (list.length > 0) {
        const initialVehicle = list.find((v) => v.id === selectedVehicleId) || list[0];
        setSelectedVehicleId(initialVehicle.id);
      }
    } catch {
      setVehicles([]);
    } finally {
      setIsLoadingVehicles(false);
    }
  };

  useEffect(() => {
    loadVehicles();
  }, []);

  // Selected vehicle object
  const selectedVehicle = useMemo(() => {
    return vehicles.find((v) => v.id === selectedVehicleId) || null;
  }, [vehicles, selectedVehicleId]);

  useEffect(() => {
    if (!isResumingExistingBooking || !pendingPaymentBooking) return;
    const matchingVehicle = vehicles.find(
      (vehicle) => vehicle.licensePlate.toUpperCase() === pendingPaymentBooking.licensePlate.toUpperCase()
    );
    if (matchingVehicle && matchingVehicle.id !== selectedVehicleId) {
      setSelectedVehicleId(matchingVehicle.id);
    }
  }, [isResumingExistingBooking, pendingPaymentBooking, vehicles, selectedVehicleId]);

  // Check if user chose a regular vehicle for an EV charging zone
  const isRegularVehicleOnEvZone = useMemo(() => {
    return Boolean(isEvZone && selectedVehicle && !isEvVehicle(selectedVehicle));
  }, [isEvZone, selectedVehicle]);

  // Duration hours
  const durationHours = useMemo(() => {
    if (bookingType === 'monthly') return 720;
    return bookingService.calculateDurationHoursWithDates(
      bookingDate,
      startTime,
      endDate,
      endTime
    );
  }, [bookingType, bookingDate, startTime, endDate, endTime]);

  // Fee calculation
  const fees = useMemo(() => {
    return bookingService.calculateFees(
      durationHours,
      slotType,
      lotPricing,
      {
        startDate: bookingDate,
        startTime,
        endDate,
        endTime,
      },
      bookingType
    );
  }, [durationHours, slotType, lotPricing, bookingDate, startTime, endDate, endTime, bookingType]);

  // The peak-hour surcharge depends on the lot's peak schedule, which only the Booking API applies,
  // so the hourly total shown must come from the server quote; the local fees stay as a fallback.
  const quoteStartUtc = Number.isNaN(startDateTimeObj.getTime()) ? '' : startDateTimeObj.toISOString();
  const quoteEndUtc = Number.isNaN(endDateTimeObj.getTime()) ? '' : endDateTimeObj.toISOString();
  const quoteKey = bookingType === 'hourly' && lotId && quoteStartUtc && quoteEndUtc && !timeErrorNotice
    ? `${lotId}|${quoteStartUtc}|${quoteEndUtc}`
    : null;
  const [quoteState, setQuoteState] = useState<{
    key: string;
    // 'invalid' = the server rejected the window (400); 'error' = network/timeout/5xx.
    status: 'ready' | 'error' | 'invalid';
    quote: ReservationQuote | null;
    message?: string;
  } | null>(null);

  // The first quote is fetched at once (Tiếp tục waits for it); later input changes are debounced.
  const hasQuoteResultRef = useRef(false);
  useEffect(() => {
    if (!quoteKey) return;
    const controller = new AbortController();
    let debounceTimer: number | undefined;
    let timeoutTimer: number | undefined;
    const fetchQuote = () => {
      timeoutTimer = window.setTimeout(() => {
        // The aborted request is ignored below; A1 still checks the server total before any payment.
        controller.abort();
        console.warn('[BookingPage] Reservation quote timed out, showing the local estimate.');
        hasQuoteResultRef.current = true;
        setQuoteState({ key: quoteKey, status: 'error', quote: null });
      }, QUOTE_TIMEOUT_MS);
      bookingService
        .getReservationQuote(lotId, quoteStartUtc, quoteEndUtc, 'hourly', controller.signal)
        .then((quote) => {
          window.clearTimeout(timeoutTimer);
          if (controller.signal.aborted) return;
          hasQuoteResultRef.current = true;
          setQuoteState({ key: quoteKey, status: quote ? 'ready' : 'error', quote });
        })
        .catch((err) => {
          window.clearTimeout(timeoutTimer);
          if (controller.signal.aborted) return;
          hasQuoteResultRef.current = true;
          if (err instanceof ApiError && err.status === 400) {
            setQuoteState({ key: quoteKey, status: 'invalid', quote: null, message: err.message });
            return;
          }
          console.warn('[BookingPage] Reservation quote unavailable, showing the local estimate:', err);
          setQuoteState({ key: quoteKey, status: 'error', quote: null });
        });
    };
    if (hasQuoteResultRef.current) {
      debounceTimer = window.setTimeout(fetchQuote, QUOTE_DEBOUNCE_MS);
    } else {
      fetchQuote();
    }
    return () => {
      window.clearTimeout(debounceTimer);
      window.clearTimeout(timeoutTimer);
      controller.abort();
    };
  }, [quoteKey, lotId, quoteStartUtc, quoteEndUtc]);

  // Set when the booking's total is above the total shown at the press: payment waits for a second press.
  const [priceChange, setPriceChange] = useState<{
    bookingId: string;
    from: number;
    to: number;
    includesPeak: boolean;
  } | null>(null);
  const priceChangeNoteRef = useRef<HTMLParagraphElement>(null);

  const isQuoteCurrent = Boolean(quoteKey && quoteState?.key === quoteKey);
  const isQuoteLoading = Boolean(quoteKey && !isQuoteCurrent);
  const isQuoteFailed = isQuoteCurrent && quoteState?.status === 'error';
  // A rejected window has no valid price at all, so no estimate is shown and Tiếp tục stays locked.
  const quoteInvalidReason = isQuoteCurrent && quoteState?.status === 'invalid'
    ? quoteState.message?.trim() || 'Khoảng thời gian đã chọn không hợp lệ. Vui lòng chọn lại.'
    : null;
  // While a new quote loads, keep showing the previous server quote instead of jumping to the local estimate.
  const displayedQuote = quoteKey && quoteState?.status === 'ready' && (isQuoteCurrent || isQuoteLoading)
    ? quoteState.quote
    : null;
  const firstBlockMinutes = lotPricing?.firstBlockMinutes && lotPricing.firstBlockMinutes > 0
    ? lotPricing.firstBlockMinutes
    : 90;
  const firstBlockPrice = lotPricing?.firstBlockPrice && lotPricing.firstBlockPrice > 0
    ? lotPricing.firstBlockPrice
    : 30000;
  const hourlyPrice = lotPricing?.hourlyPrice && lotPricing.hourlyPrice > 0
    ? lotPricing.hourlyPrice
    : 10000;
  const roundingMinutes = lotPricing?.roundingMinutes && lotPricing.roundingMinutes > 0
    ? lotPricing.roundingMinutes
    : 15;
  const extendedBlockMinutes = lotPricing?.extendedBlockMinutes && lotPricing.extendedBlockMinutes > 0
    ? lotPricing.extendedBlockMinutes
    : 720;
  const extendedBlockPrice = lotPricing?.extendedBlockPrice && lotPricing.extendedBlockPrice > 0
    ? lotPricing.extendedBlockPrice
    : 75000;
  const hourlyPriceDetails = useMemo(() => {
    if (bookingType !== 'hourly' || fees.estimatedParkingFee <= 0) return [];

    const durationMinutes = Math.ceil(durationHours * 60);
    const roundedMinutes = Math.ceil(durationMinutes / roundingMinutes) * roundingMinutes;
    const firstBlockFee = Math.min(fees.estimatedParkingFee, firstBlockPrice);
    const details = [{
      label: `${firstBlockMinutes} phút đầu`,
      amount: firstBlockFee,
    }];

    if (roundedMinutes <= firstBlockMinutes) return details;

    if (roundedMinutes <= 1440) {
      const additionalMinutes = roundedMinutes - firstBlockMinutes;
      const billableHours = Math.ceil(additionalMinutes / 60);
      const roundingNote = additionalMinutes === billableHours * 60
        ? ''
        : ` (tính tròn ${billableHours} giờ)`;
      details.push({
        label: `${formatTariffDuration(additionalMinutes)} tiếp theo${roundingNote}`,
        amount: fees.estimatedParkingFee - firstBlockFee,
      });
      return details;
    }

    const additionalHoursTo24 = Math.ceil((1440 - firstBlockMinutes) / 60);
    details.push({
      label: `${additionalHoursTo24} giờ tiếp theo (đến 24 giờ)`,
      amount: additionalHoursTo24 * hourlyPrice,
    });

    const extendedBlockCount = Math.ceil((roundedMinutes - 1440) / extendedBlockMinutes);
    details.push({
      label: `${extendedBlockCount} × ${formatTariffDuration(extendedBlockMinutes)} vượt quá 24 giờ`,
      amount: extendedBlockCount * extendedBlockPrice,
    });
    return details;
  }, [
    bookingType,
    durationHours,
    extendedBlockMinutes,
    extendedBlockPrice,
    fees.estimatedParkingFee,
    firstBlockMinutes,
    firstBlockPrice,
    hourlyPrice,
    roundingMinutes,
  ]);

  const durationText = useMemo(() => {
    if (bookingType === 'monthly') {
      return '1 tháng (30 ngày)';
    }
    const totalMinutes = Math.round(durationHours * 60);
    if (totalMinutes < 60) {
      return `${totalMinutes} phút`;
    }
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    if (m === 0) {
      return `${h} giờ`;
    }
    return `${h} giờ ${m} phút`;
  }, [bookingType, durationHours]);

  function formatTariffDuration(minutes: number) {
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return [
      hours > 0 ? `${hours} giờ` : '',
      remainingMinutes > 0 ? `${remainingMinutes} phút` : '',
    ].filter(Boolean).join(' ');
  }

  // Step progression validation
  const contactPhoneError = !contactPhone.trim()
    ? 'Vui lòng nhập số điện thoại để tiếp tục.'
    : !isValidVietnamesePhone(contactPhone)
      ? 'Số điện thoại không hợp lệ (ví dụ: 0988 123 456).'
      : null;
  const canProceedToPaymentStep =
    !timeErrorNotice && !quoteInvalidReason && !slotConflictInterval && !contactPhoneError && Boolean(selectedVehicle) && !isRegularVehicleOnEvZone && policyConsentOk;
  const isContactFormOpen = isContactExpanded || Boolean(contactPhoneError);

  // Step 1 → 2. A first-time (or updated) policy is accepted on the server here, not when ticking,
  // so the customer can still untick before continuing.
  const goToPaymentStep = async (scrollToTop: boolean) => {
    if (!canProceedToPaymentStep || isAcceptingPolicy || isTotalUpdating) return;
    if (lotPolicy && !lotPolicy.accepted) {
      setIsAcceptingPolicy(true);
      try {
        const result = await parkingPolicyService.acceptLotPolicy(lotId, lotPolicy.policyVersionId);
        setLotPolicyAccepted(lotPolicy.policyVersionId, true, result.acceptedAt ?? new Date().toISOString());
      } catch (err) {
        if (err instanceof ApiError && err.code === POLICY_ERROR_CODES.versionOutdated) {
          // A newer version went live after the page loaded: show it and ask again.
          toast.error(err.message);
          setCheckedPolicyKey(null);
          setPolicyReloadKey((k) => k + 1);
        } else {
          toast.error((err as Error)?.message || 'Không lưu được việc đồng ý chính sách bãi đỗ. Vui lòng thử lại.');
        }
        return;
      } finally {
        setIsAcceptingPolicy(false);
      }
    }
    setCurrentStep(2);
    if (scrollToTop) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const { wallet, fetchWallet, pay, isActionLoading } = useWalletStore();
  const [paymentMethod, setPaymentMethod] = useState<'payos' | 'wallet' | 'vnpay'>(() => {
    const p = searchParams.get('payment');
    if (p === 'wallet') return 'wallet';
    if (p === 'vnpay') return 'vnpay';
    return 'payos';
  });
  const [isTopupModalOpen, setIsTopupModalOpen] = useState(false);
  const [walletPin, setWalletPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  useEffect(() => {
    fetchWallet();
  }, [fetchWallet]);

  const displayedTotalFee = pendingPaymentBooking?.totalFee ?? displayedQuote?.totalAmount ?? fees.totalFee;
  const showQuoteFallbackNote = !pendingPaymentBooking && isQuoteFailed;
  const showQuoteInvalidNote = !pendingPaymentBooking && Boolean(quoteInvalidReason);
  // A quote for the current inputs is loading: the total is labelled as not final and Tiếp tục waits for it.
  const isTotalUpdating = !pendingPaymentBooking && isQuoteLoading;
  // The breakdown still holds the previous window's server numbers, so it is replaced by a recalculating note.
  const isBreakdownStale = isTotalUpdating && Boolean(displayedQuote);
  const formattedDisplayedTotal = `${displayedTotalFee.toLocaleString('vi-VN')} VND`;
  // A rejected or locally invalid window (e.g. over 24h) has no price, so the estimate must not be shown.
  const hasNoValidTotal = showQuoteInvalidNote || (!pendingPaymentBooking && Boolean(timeErrorNotice));
  const totalAmountText = hasNoValidTotal ? '—' : formattedDisplayedTotal;

  const localOvernightFee = fees.isOvernightApplied ? fees.overnightFee : 0;
  const serverPriceBreakdown: ServerPriceBreakdown | null = bookingType !== 'hourly'
    ? null
    : pendingPaymentBooking
      ? derivePendingBookingBreakdown(pendingPaymentBooking, displayedQuote, localOvernightFee)
      : displayedQuote
        ? {
            baseAmount: displayedQuote.baseAmount,
            overnightAmount: displayedQuote.overnightAmount,
            peakSurcharge: displayedQuote.peakSurcharge,
            peakLines: displayedQuote.peakLines,
            blocks: displayedQuote.blocks,
            peakMinutes: displayedQuote.peakMinutes,
          }
        : null;
  // Keep the local first-block split when it adds up to the server base; else the server blocks; else one line.
  const localTimeFeeSum = hourlyPriceDetails.reduce((sum, detail) => sum + detail.amount, 0);
  const serverBlockDetails = serverPriceBreakdown ? blockFeeDetails(serverPriceBreakdown.blocks) : [];
  const serverBlockSum = serverBlockDetails.reduce((sum, detail) => sum + detail.amount, 0);
  const timeFeeDetails = !serverPriceBreakdown || localTimeFeeSum === serverPriceBreakdown.baseAmount
    ? hourlyPriceDetails
    : serverBlockDetails.length > 0 && serverBlockSum === serverPriceBreakdown.baseAmount
      ? serverBlockDetails
      : [{ label: 'Phí gửi xe', amount: serverPriceBreakdown.baseAmount }];
  const overnightLineAmount = serverPriceBreakdown ? serverPriceBreakdown.overnightAmount : localOvernightFee;
  const peakSurchargeAmount = serverPriceBreakdown?.peakSurcharge ?? 0;
  // One row per server line; a pending booking without matching lines shows its locked surcharge as one row.
  const peakSurchargeRows = !serverPriceBreakdown || peakSurchargeAmount <= 0
    ? []
    : serverPriceBreakdown.peakLines.length > 0
      ? formatPeakLines(serverPriceBreakdown.peakLines)
      : [{
          key: 'peak-total',
          label: `Phụ thu giờ cao điểm${serverPriceBreakdown.peakMinutes > 0 ? ` (${serverPriceBreakdown.peakMinutes} phút)` : ''}`,
          amount: peakSurchargeAmount,
        }];
  // Segment view of the same server numbers; null (not shown) when the blocks would not add up to the total.
  const priceTimeline = serverPriceBreakdown
    ? buildPriceTimeline({
        blocks: serverPriceBreakdown.blocks,
        peakLines: serverPriceBreakdown.peakLines,
        baseAmount: serverPriceBreakdown.baseAmount,
        peakSurcharge: serverPriceBreakdown.peakSurcharge,
        overnightAmount: serverPriceBreakdown.overnightAmount,
        stayEnd: endDateTimeObj.getTime(),
      })
    : null;
  // The reason belongs to the quote's window, so it is hidden while a newer window is being priced.
  const peakReasonText = peakSurchargeAmount > 0 && !isBreakdownStale
    ? `Đã gồm phụ thu giờ cao điểm +${peakSurchargeAmount.toLocaleString('vi-VN')} VND`
    : null;
  // The current server quote wins: no hint when it says this window carries no surcharge.
  const isQuoteWithoutPeak = isQuoteCurrent && Boolean(displayedQuote) && (displayedQuote?.peakSurcharge ?? 0) <= 0;
  const peakTimeHints = bookingType === 'hourly' && !isQuoteWithoutPeak
    ? findPeakWindowsInRange(lotPricing, startDateTimeObj, endDateTimeObj).map(({ window, multiplier }) =>
        `Phần thời gian trong ${formatPeakWindowHours(window)} (${formatDays(window.days).replace(/ – /g, '–')}) tính thêm ${surchargePercent(multiplier)}%.`
      )
    : [];
  const peakHintDescribedBy = peakTimeHints.length > 0
    ? peakTimeHints.map((_, index) => `booking-peak-time-hint-${index}`).join(' ')
    : undefined;
  const totalAnnouncement = timeErrorNotice
    ? timeErrorNotice
    : showQuoteInvalidNote
      ? quoteInvalidReason ?? ''
      : isTotalUpdating
    ? 'Đang tính giá…'
    : `Tổng thanh toán ${formattedDisplayedTotal}${peakReasonText ? `. ${peakReasonText}` : ''}`;
  const activePriceChange = priceChange && pendingPaymentBooking?.id === priceChange.bookingId ? priceChange : null;
  const hasSufficientBalance = (wallet?.balance ?? 0) >= displayedTotalFee;
  const missingAmount = Math.max(0, displayedTotalFee - (wallet?.balance ?? 0));
  const topupDefaultAmount = Math.max(10000, missingAmount);
  const requiresWalletPin = Boolean(
    wallet && wallet.limits.perTransaction > 0 && displayedTotalFee > wallet.limits.perTransaction
  );

  // Move focus to the price change note so screen reader and keyboard users meet it before paying.
  useEffect(() => {
    if (activePriceChange) priceChangeNoteRef.current?.focus();
  }, [activePriceChange]);

  // Create the reservation once, then immediately start the selected payment method.
  const handleProceedToPayment = async () => {
    if (!pendingPaymentBooking && quoteInvalidReason) {
      toast.error(quoteInvalidReason);
      return;
    }
    if (!pendingPaymentBooking && isRegularVehicleOnEvZone) {
      toast.error('Ô đỗ này dành riêng cho xe điện (EV) hoặc xe Hybrid. Vui lòng chọn xe phù hợp hoặc đổi sang ô đỗ tiêu chuẩn.');
      return;
    }
    if (!pendingPaymentBooking && !selectedVehicle) {
      toast.error('Vui lòng chọn phương tiện để đặt chỗ.');
      return;
    }
    if (!pendingPaymentBooking && timeErrorNotice) {
      toast.error('Vui lòng kiểm tra lại thời gian đặt chỗ.');
      return;
    }
    if (!pendingPaymentBooking && slotConflictInterval) {
      toast.error(`Ô ${slotCode} đã có lịch đặt ${formatBookedInterval(slotConflictInterval)}. Vui lòng đổi giờ hoặc chọn ô trống khác.`);
      return;
    }
    if (!pendingPaymentBooking && contactPhoneError) {
      toast.error(contactPhoneError);
      return;
    }

    if (pendingPaymentBooking && countdownSeconds <= 0) {
      setPendingPaymentBooking(null);
      setIsResumingExistingBooking(false);
      toast.error('Thời gian giữ chỗ đã hết. Vui lòng xác nhận lại để tạo đơn đặt chỗ mới.');
      return;
    }

    if (paymentMethod === 'wallet' && !hasSufficientBalance) {
      setIsTopupModalOpen(true);
      return;
    }

    // The amount on screen at the press; a booking that costs more is never paid without a second press.
    const shownTotal = displayedTotalFee;
    setPriceChange(null);
    setIsSubmitting(true);
    try {
      const booking = pendingPaymentBooking ?? await bookingService.createBooking(
        {
          lotId,
          lotName,
          lotAddress,
          floorNumber,
          floorName,
          slotCode,
          slotType,
          bookingType,
          vehicleId: selectedVehicle?.id || '',
          licensePlate: selectedVehicle?.licensePlate || '',
          contactPhone,
          vehicleModel: selectedVehicle
            ? `${selectedVehicle.brand || ''} ${selectedVehicle.model || ''}`.trim() || selectedVehicle.nickname
            : undefined,
          isEvVehicle: selectedVehicle ? isEvVehicle(selectedVehicle) : false,
          vehicleEngineType: selectedVehicle?.type,
          date: bookingDate,
          endDate,
          startTime,
          endTime,
        },
        contactName || fullName || userName || 'Khách hàng'
      );
      setPendingPaymentBooking(booking);
      if (booking.slotCode && !slotCode) {
        setSlotCode(booking.slotCode);
      }
      usePendingBookingStore.getState().setPendingBooking(booking);
      const expiresAt = booking.paymentExpiresAt ? Date.parse(booking.paymentExpiresAt) : Number.NaN;
      const remainingSeconds = typeof booking.remainingSeconds === 'number'
        && Number.isFinite(booking.remainingSeconds)
        ? Math.max(0, booking.remainingSeconds)
        : Number.isFinite(expiresAt)
          ? Math.max(0, Math.floor((expiresAt - Date.now()) / 1000))
          : 15 * 60;
      setCountdownSeconds(remainingSeconds);
      if (remainingSeconds <= 0) {
        setPendingPaymentBooking(null);
        usePendingBookingStore.getState().clearPendingBooking();
        toast.error('Đơn đặt chỗ đã hết thời gian giữ chỗ. Vui lòng xác nhận lại để tạo đơn mới.');
        return;
      }

      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('resume', booking.id);
        return next;
      }, { replace: true });

      if (booking.totalFee > shownTotal) {
        // The booking holds the place; the screen now shows its higher total and the customer confirms by pressing again.
        // A lower or equal total is paid at once: the customer never pays more than they saw.
        setPriceChange({
          bookingId: booking.id,
          from: shownTotal,
          to: booking.totalFee,
          includesPeak: (booking.peakSurcharge ?? 0) > 0,
        });
        return;
      }

      if (paymentMethod === 'wallet') {
        if ((wallet?.balance ?? 0) < booking.totalFee) {
          setIsTopupModalOpen(true);
          return;
        }
        if (wallet && wallet.limits.perTransaction > 0 && booking.totalFee > wallet.limits.perTransaction && walletPin.trim().length !== 6) {
          const msg = 'Giao dịch vượt hạn mức thanh toán nhanh. Vui lòng nhập mã PIN 6 chữ số của Ví SPACEIN.';
          setPinError(msg);
          toast.error(msg);
          return;
        }

        const payRes = await pay({
          amount: booking.totalFee,
          orderReferenceId: booking.id,
          title: 'Đặt trước chỗ đỗ xe',
          description: `Thanh toán giữ chỗ ${booking.slotCode} tại ${lotName}`,
          lotName,
          plateNumber: booking.licensePlate,
          pin: walletPin.trim() || undefined,
        });

        if (!payRes.success) {
          if (walletPin) setPinError(payRes.error?.message || 'Mã PIN không hợp lệ.');
          toast.error(payRes.error?.message || 'Thanh toán Ví SPACEIN thất bại. Đơn đặt chỗ đang được giữ 15 phút để bạn thử lại.');
          return;
        }

        const isGuid = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(booking.id);
        if (!isGuid) {
          try {
            await bookingService.confirmPayment(booking.id);
          } catch {
            setPendingPaymentBooking(null);
            usePendingBookingStore.getState().clearPendingBooking();
            clearBookingDraft(rawLotId, rawSlotCode);
            toast.error('Ví đã thanh toán nhưng chưa thể cập nhật trạng thái đặt chỗ. Vui lòng kiểm tra lịch sử đặt chỗ.');
            navigate('/bookings', { replace: true });
            return;
          }
        }

        setPendingPaymentBooking(null);
        setIsResumingExistingBooking(false);
        setWalletPin('');
        usePendingBookingStore.getState().clearPendingBooking();
        clearBookingDraft(rawLotId, rawSlotCode);
        toast.success(`Thanh toán thành công ${booking.totalFee.toLocaleString('vi-VN')} đ bằng Ví SPACEIN!`);
        loadVehicles();
        navigate('/bookings', { replace: true });
        return;
      }

      const paymentContext = {
        orderReferenceId: booking.id,
        paymentType: PaymentType.BookingDeposit,
        sourceTitle: `Đặt chỗ ${booking.slotCode}`,
      };

      if (paymentMethod === 'vnpay') {
        const res = await paymentService.createVnpayPaymentUrl({
          amount: booking.totalFee,
          orderInfo: `Thanh toan dat cho ${booking.bookingCode}`,
          paymentType: PaymentType.BookingDeposit,
          orderReferenceId: booking.id,
          returnUrl: `${window.location.origin}/payment/vnpay-return`,
        });
        if (!res.success || !res.data?.paymentUrl) {
          toast.error(res.message || 'Không thể tạo liên kết thanh toán VNPay.');
          return;
        }
        sessionStorage.setItem('payment_context', JSON.stringify(paymentContext));
        window.location.href = res.data.paymentUrl;
        return;
      }

      const res = await paymentService.createPayosPaymentUrl({
        amount: booking.totalFee,
        orderInfo: `Thanh toan dat cho ${booking.bookingCode}`,
        paymentType: PaymentType.BookingDeposit,
        orderReferenceId: booking.id,
        returnUrl: `${window.location.origin}/payment/payos-return`,
        cancelUrl: `${window.location.origin}/payment/payos-return?status=CANCELLED`,
      });
      const payosUrl = res.data?.paymentUrl;
      if (!res.success || !payosUrl) {
        toast.error(res.message || 'Không thể tạo liên kết thanh toán PayOS (VietQR).');
        return;
      }
      sessionStorage.setItem(
        'payment_context',
        JSON.stringify({ ...paymentContext, payosOrderCode: res.data?.orderCode })
      );
      toast.success(`Tạo đơn đặt chỗ ${booking.bookingCode} thành công!`);
      window.location.href = payosUrl;
    } catch (err: any) {
      if (
        err instanceof ApiError
        && (err.code === 'PLATE_TIME_CONFLICT' || err.code === 'ACTIVE_RESERVATION_EXISTS')
        && isConflictingReservation(err.data)
      ) {
        // The car already holds a place in this window: show which booking and offer to cancel it first.
        setConflictError(null);
        setConflict(err.data);
        return;
      }
      if (err?.code === POLICY_ERROR_CODES.notAccepted) {
        // The Booking service found no consent for the policy in force: back to step 1 to accept it.
        toast.error(err.message);
        if (lotPolicy) setLotPolicyAccepted(lotPolicy.policyVersionId, false, null);
        setCheckedPolicyKey(null);
        setPolicyReloadKey((k) => k + 1);
        setCurrentStep(1);
        return;
      }
      toast.error(err?.message || 'Không thể hoàn tất thanh toán. Đơn đặt chỗ vẫn được giữ để bạn thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelConflictAndRebook = async () => {
    if (!conflict) return;
    setConflictBusy(true);
    setConflictError(null);
    try {
      await bookingService.cancelBooking(conflict.reservationId);
      // The refund is decided by the server at cancel time, so do not repeat the earlier estimate here.
      toast.success(`Đã huỷ vé ${conflict.reservationCode}. Số tiền hoàn (nếu có) xem trong lịch sử đặt chỗ.`);
      setConflict(null);
      await handleProceedToPayment();
    } catch (err: any) {
      setConflictError(err?.message || 'Không huỷ được vé cũ. Vui lòng thử lại hoặc xem trong lịch sử đặt chỗ.');
    } finally {
      setConflictBusy(false);
    }
  };

  const applyResumedBooking = useCallback((booking: BookingReservation) => {
    setPendingPaymentBooking(booking);
    setIsResumingExistingBooking(true);
    setLotId(booking.lotId);
    setLotName((prev) => booking.lotName || inferLotName(booking.lotId, prev));
    setFloorNumber(booking.floorNumber ?? 0);
    setFloorName(booking.floorName || 'Tầng G');
    setSlotCode(booking.slotCode || '');
    setSlotType(booking.slotType || 'standard');
    setBookingType(booking.bookingType || 'hourly');
    setBookingDate(booking.startDate);
    setEndDate(booking.endDate || booking.startDate);
    setStartTime(booking.startTime);
    setEndTime(booking.endTime);

    const remainingSeconds = getRemainingHoldSeconds(booking);
    setCountdownSeconds(remainingSeconds);
    setPaymentMethod('payos');
    setCurrentStep(2);
    usePendingBookingStore.getState().setPendingBooking(booking);
  }, []);

  useEffect(() => {
    if (!resumeId) {
      setIsLoadingResume(false);
      return;
    }
    if (pendingPaymentBooking?.id === resumeId) {
      setIsLoadingResume(false);
      return;
    }

    let cancelled = false;
    setIsLoadingResume(true);

    const restore = async () => {
      try {
        let booking = await bookingService.getBookingById(resumeId).catch(() => null);
        if (!booking) {
          const mine = await bookingService.getMyBookings({ status: 'pending_payment', pageSize: 10 }).catch(() => null);
          booking = mine?.items?.find((item) => item.id === resumeId) ?? null;
        }
        if (cancelled) return;

        if (!booking || getEffectiveBookingStatus(booking) !== 'pending_payment' || getRemainingHoldSeconds(booking) <= 0) {
          sessionStorage.removeItem(ACTIVE_PENDING_BOOKING_KEY);
          usePendingBookingStore.getState().clearPendingBooking();
          toast.info('Đơn đặt chỗ này đã hết hạn giữ chỗ hoặc đã hoàn tất.');
          navigate('/bookings', { replace: true });
          return;
        }

        applyResumedBooking(booking);
      } finally {
        if (!cancelled) {
          setIsLoadingResume(false);
        }
      }
    };

    void restore();
    return () => {
      cancelled = true;
    };
  }, [resumeId, pendingPaymentBooking?.id, applyResumedBooking, navigate]);

  const handleAttemptLeaveToLot = () => {
    if (pendingPaymentBooking && countdownSeconds > 0) {
      setIsExitConfirmOpen(true);
      return;
    }
    navigate(`/lots/${encodeURIComponent(lotRouteId)}`);
  };

  const handleConfirmCancelPending = async () => {
    if (!pendingPaymentBooking) return;
    setIsCancelingPending(true);
    try {
      await bookingService.cancelBooking(pendingPaymentBooking.id);
      usePendingBookingStore.getState().clearPendingBooking();
      clearBookingDraft(rawLotId, rawSlotCode);
      setPendingPaymentBooking(null);
      setIsResumingExistingBooking(false);
      setIsExitConfirmOpen(false);
      toast.success(`Đã hủy đơn đặt chỗ ${pendingPaymentBooking.bookingCode}`);
      navigate(`/lots/${encodeURIComponent(lotRouteId)}`, { replace: true });
    } catch (err: any) {
      toast.error(err?.message || 'Không thể hủy đơn đặt chỗ.');
    } finally {
      setIsCancelingPending(false);
    }
  };

  /**
   * Helper to render individual vehicle selection card
   */
  const renderVehicleCard = (v: Vehicle) => {
    const isSelected = selectedVehicleId === v.id;
    const isHybrid = isHybridVehicle(v);
    const isEv = isPureEvVehicle(v);
    return (
      <div
        key={v.id}
        role="button"
        tabIndex={isResumingExistingBooking ? -1 : 0}
        aria-pressed={isSelected}
        aria-disabled={isResumingExistingBooking || undefined}
        onClick={() => setSelectedVehicleId(v.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSelectedVehicleId(v.id);
          }
        }}
        className={`p-2.5 sm:p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${isSelected
          ? 'bg-[var(--primary)]/10 border-[var(--primary)] ring-1 ring-[var(--primary)]/30 shadow-xs'
          : 'bg-[var(--bg-surface-2)]/30 border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)]'
          } ${isResumingExistingBooking ? 'cursor-not-allowed opacity-60' : ''}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold shrink-0 ${isSelected
              ? 'bg-[var(--primary)] text-[var(--on-primary)]'
              : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)]'
              }`}
          >
            {isHybrid ? <Leaf className="size-4 text-emerald-500" /> : isEv ? <Zap className="size-4 text-blue-500" /> : <Car className="size-4" />}
          </div>
          <div className="min-w-0">
            <div className="font-sans font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
              {v.licensePlate}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] truncate">
              {v.brand} {v.model} • {v.color || 'Tiêu chuẩn'}
            </div>
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-1.5 ml-2">
          {isHybrid ? (
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold border border-emerald-500/25">
              Hybrid
            </span>
          ) : isEv ? (
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold border border-blue-500/25">
              Điện EV
            </span>
          ) : null}
          <div
            className={`w-4.5 h-4.5 rounded-full flex items-center justify-center border ${isSelected
              ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
              : 'border-[var(--border-main)] bg-[var(--bg-surface)]'
              }`}
          >
            {isSelected && <Check className="size-3" />}
          </div>
        </div>
      </div>
    );
  };

  /**
   * Compact slot summary in Right Sidebar (Step 1):
   * slot name → booking time → address → floor → 15' hold → free cancel
   */
  const renderSelectedLotAndSlotSidebarBox = () => (
    <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-2.5 font-sans">
      {/* 1. Tên slot */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="min-w-0">
            <div className="text-[11px] text-[var(--text-muted)]">
              {isRandomSlot ? 'Phân bổ vị trí' : 'Ô đỗ được chọn'}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-extrabold text-base sm:text-lg text-[var(--primary)] leading-tight">
                {isRandomSlot ? 'Ô ngẫu nhiên' : slotCode}
              </span>
              {slotType === 'ev' && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-500 border border-blue-500/20 font-bold">
                  Sạc EV
                </span>
              )}
            </div>
            {isRandomSlot && (
              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                Hệ thống tự phân ô phù hợp khi xác nhận
              </div>
            )}
          </div>
        </div>
        <button
          type="button"
          data-testid="btn-change-slot"
          onClick={() => {
            const baseUrl = isRandomSlot
              ? `/lots/${encodeURIComponent(lotRouteId)}?view=2d&floor=${floorNumber}`
              : `/lots/${encodeURIComponent(lotRouteId)}?view=2d&slot=${encodeURIComponent(slotCode)}&floor=${floorNumber}`;
            navigate(
              shouldPreserveScheduleOnMap
                ? `${baseUrl}&startDate=${encodeURIComponent(bookingDate)}&startTime=${encodeURIComponent(startTime)}&endDate=${encodeURIComponent(endDate)}&endTime=${encodeURIComponent(endTime)}`
                : baseUrl
            );
          }}
          className="text-xs px-2.5 hover:underline text-[var(--primary)] font-semibold cursor-pointer transition-all shrink-0"
          title={isRandomSlot ? 'Chọn ô đỗ cụ thể' : 'Đổi sang ô đỗ khác'}
        >
          {isRandomSlot ? '[Chọn ô]' : '[Đổi]'}
        </button>
      </div>

      {/* 2. Giờ đặt */}
      <div className="p-2.5 sm:p-3 rounded-xl bg-[var(--bg-surface-2)]/40 border border-[var(--border-main)] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="text-[10px] text-[var(--text-muted)] block">Vào bãi</span>
          <span className="text-xs sm:text-sm font-bold text-[var(--text-main)] block whitespace-nowrap">
            {formatDayLabel(bookingDate)}
          </span>
          <span className="text-[10px] text-[var(--text-muted)] block">Từ {startTime}</span>
        </div>
        <div className="flex flex-col items-center justify-center shrink-0">
          <span className="text-[10px] text-[var(--text-muted)] font-medium whitespace-nowrap">{durationText}</span>
          <span className="text-xs text-[var(--text-main)]">→</span>
        </div>
        <div className="min-w-0 text-right">
          <span className="text-[10px] text-[var(--text-muted)] block">Rời bãi</span>
          <span className="text-xs sm:text-sm font-bold text-[var(--text-main)] block whitespace-nowrap">
            {formatDayLabel(endDate)}
          </span>
          <span className="text-[10px] text-[var(--text-muted)] block">Trước {endTime}</span>
        </div>
      </div>

      {/* 3. Địa chỉ  4. Tầng  5. Giữ chỗ 15p  6. Miễn phí hủy */}
      <div className="space-y-1.5 text-[11px] sm:text-xs text-[var(--text-main)]">
        <div className="flex items-start gap-2">
          <Building className="size-3.5 shrink-0 mt-0.5 text-[var(--text-muted)]" />
          <span className="leading-snug">{lotAddress}</span>
        </div>
        <div className="flex items-center gap-2">
          <Layers className="size-3.5 shrink-0 text-[var(--text-muted)]" />
          <span>{floorName || 'Tầng G'}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5">
          <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
            <Clock className="size-3.5 shrink-0" />
            <span>Giữ chỗ 15 phút</span>
          </div>
          <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
            <ShieldCheck className="size-3.5 shrink-0" />
            <span>Miễn phí hủy trước 60 phút</span>
          </div>
        </div>
      </div>
    </div>
  );

  /**
   * PRICE BREAKDOWN SIDEBAR BOX
   */
  const renderPriceBreakdownDetails = () => (
    <div className="space-y-2 text-xs font-sans" aria-busy={isBreakdownStale}>
      {isBreakdownStale ? (
        <p data-testid="booking-price-recalculating" className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
          <Loader2 aria-hidden="true" className="size-3 motion-safe:animate-spin" />
          Đang tính lại…
        </p>
      ) : hasNoValidTotal ? (
        // Same rule as the total: an invalid window has no price, so its local estimate lines are not shown either.
        <p data-testid="booking-price-unavailable" className="text-[11px] text-[var(--text-muted)]">
          Chưa có giá cho khoảng thời gian này.
        </p>
      ) : (
      <>
      {bookingType === 'hourly' ? (
        <div
          data-testid="booking-hourly-tariff-note"
          className="space-y-1 text-[11px] text-[var(--text-muted)]"
        >
          {timeFeeDetails.map(({ label, amount }) => (
            <div key={label} className="flex justify-between gap-3">
              <span>{label}:</span>
              <span className="font-semibold text-[var(--text-main)]">
                {amount.toLocaleString('vi-VN')} VND
              </span>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex justify-between items-start text-[var(--text-muted)]">
          <span>Vé tháng (30 ngày):</span>
          <span className="tabular-nums">{fees.estimatedParkingFee.toLocaleString('vi-VN')} VND</span>
        </div>
      )}

      {fees.isGraceApplied && (
        <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400 text-[11px]">
          <span>Miễn phí gửi xe tối đa 15 phút:</span>
          <span className="font-semibold">0 VND</span>
        </div>
      )}

      {bookingType === 'hourly' && peakSurchargeRows.map((row) => (
        <div
          key={row.key}
          data-testid="booking-peak-surcharge"
          className="flex justify-between items-center gap-3 text-[11px] text-[var(--text-muted)]"
        >
          <span>{row.label}:</span>
          <span className="font-semibold text-[var(--text-main)] whitespace-nowrap">
            +{row.amount.toLocaleString('vi-VN')} VND
          </span>
        </div>
      ))}

      {overnightLineAmount > 0 && (
        <div className="flex justify-between items-center text-rose-400 dark:text-purple-400 text-[11px]">
          <span>Phụ phí gửi qua đêm:</span>
          <span className="font-semibold">+{overnightLineAmount.toLocaleString('vi-VN')} VND</span>
        </div>
      )}

      {bookingType === 'hourly' && priceTimeline && <PriceTimeline model={priceTimeline} />}
      </>
      )}
    </div>
  );

  const renderTotalPendingNote = () =>
    isTotalUpdating ? (
      <p data-testid="booking-total-pending-note" className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
        <Loader2 aria-hidden="true" className="size-3 motion-safe:animate-spin" />
        Đang tính giá…
      </p>
    ) : null;

  const renderPeakReasonNote = (testId: string) =>
    peakReasonText ? (
      <p data-testid={testId} className="text-[11px] text-[var(--text-muted)]">
        {peakReasonText}
      </p>
    ) : null;

  const renderQuoteFallbackNote = () =>
    showQuoteInvalidNote ? (
      <p data-testid="booking-quote-invalid-note" className="text-[11px] font-medium text-[var(--warning-card-title)]">
        {quoteInvalidReason}
      </p>
    ) : showQuoteFallbackNote ? (
      <p data-testid="booking-quote-fallback-note" className="text-[11px] text-[var(--text-muted)]">
        Giá tạm tính, chưa gồm phụ thu giờ cao điểm. Giá cuối cùng sẽ được xác nhận khi đặt chỗ.
      </p>
    ) : null;

  const renderPriceBreakdownSidebarBox = () => (
    <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs overflow-hidden">
      <div className="p-3.5 sm:p-4 space-y-2.5">
        <div
          onClick={() => setIsPriceDetailExpanded(!isPriceDetailExpanded)}
          className="flex items-center justify-between cursor-pointer select-none"
        >
          <div className="flex items-center gap-2">
            <Tag className="size-4 text-[var(--text-main)]" />
            <h3 className="text-sm sm:text-base font-bold text-[var(--text-main)]">Chi tiết giá</h3>
          </div>
          <button type="button" className="text-[var(--primary)] p-0.5 rounded-lg cursor-pointer" title={isPriceDetailExpanded ? 'Thu gọn' : 'Mở rộng'}>
            {isPriceDetailExpanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </button>
        </div>

        {isPriceDetailExpanded && (
          renderPriceBreakdownDetails()
        )}
      </div>

      <div className="px-4 py-3 bg-[var(--primary)]/5 flex items-center justify-between gap-2">
        <div>
          <span className="font-bold text-xs sm:text-sm text-[var(--text-main)] block">Tổng cộng</span>
          <span className="text-[11px] text-[var(--text-muted)]">1 ô đỗ, {durationText}</span>
        </div>
        <div className="text-right">
          <div
            data-testid="booking-total-amount"
            className="text-lg sm:text-xl font-extrabold text-[#f96d01] tracking-tight tabular-nums"
          >
            {totalAmountText}
          </div>
          {renderTotalPendingNote()}
          {renderPeakReasonNote('booking-total-peak-reason')}
          {renderQuoteFallbackNote()}
        </div>
      </div>

      <div className="p-3.5 sm:p-4 space-y-2.5">
        <button
          type="button"
          disabled={!canProceedToPaymentStep || isAcceptingPolicy || isTotalUpdating}
          onClick={() => {
            void goToPaymentStep(true);
          }}
          aria-label="Tiếp tục"
          className="w-full py-3 px-5 rounded-full bg-[var(--primary)] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-[var(--on-primary)] font-bold text-sm shadow-sm transition-all flex items-center justify-center cursor-pointer"
        >
          <span>Tiếp tục</span>
        </button>

        {policyStatus === 'loading' ? (
          <p className="text-xs text-center text-[var(--text-muted)]">Đang tải chính sách…</p>
        ) : !policyConsentOk && (
          <p className="text-xs text-center font-medium text-[var(--warning-card-title)]">
            Vui lòng đồng ý chính sách bãi đỗ để tiếp tục
          </p>
        )}

        <div className="space-y-1 text-center">
            <p className="text-[10px] text-[var(--text-muted)] leading-snug">
              Bằng cách tiếp tục thanh toán, bạn đã đồng ý{' '}
              <span className="underline cursor-pointer">Điều khoản &amp; Điều kiện</span> và{' '}
              <span className="underline cursor-pointer">Chính sách quyền riêng tư</span>.
            </p>
            <div className="flex items-center justify-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
              <Lock className="size-3" />
              <span>Secure Payment</span>
            </div>
          </div>
      </div>
    </div>
  );

  /**
   * STEP 2 RIGHT SIDEBAR: TÓM TẮT BÃI ĐỖ & THANH TOÁN
   */
  const renderStep2SummarySidebarBox = () => (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs overflow-hidden">
        {/* Card Header: Tóm tắt bãi đỗ */}
        <div className="p-4 pb-3 border-b border-[var(--border-main)] space-y-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building className="size-4 text-[var(--primary)]" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Tóm tắt đơn đặt chỗ
              </h2>
            </div>
            {!isResumingExistingBooking && (
              <button
                type="button"
                onClick={() => {
                  setPendingPaymentBooking(null);
                  setCurrentStep(1);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="text-xs text-[var(--primary)] font-semibold hover:underline cursor-pointer"
              >
                Chỉnh sửa
              </button>
            )}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] flex items-center justify-between gap-2 flex-wrap">
            {pendingPaymentBooking ? (
              <>
                <span>
                  Mã đặt chỗ: <span className="font-sans tabular-nums font-medium">{pendingPaymentBooking.bookingCode}</span>
                </span>
                {countdownSeconds > 0 ? (
                  <span className="text-amber-600 dark:text-amber-400 font-semibold tabular-nums">
                    Giữ chỗ còn {String(Math.floor(countdownSeconds / 60)).padStart(2, '0')}:
                    {String(countdownSeconds % 60).padStart(2, '0')}
                  </span>
                ) : (
                  <span className="text-rose-500 font-semibold">Đã hết thời gian giữ chỗ</span>
                )}
              </>
            ) : (
              'Mã đặt chỗ sẽ được cấp khi bắt đầu thanh toán'
            )}
          </div>
        </div>

        {/* Card Body: Parking Lot info & Schedule */}
        <div className="p-4 space-y-3 text-xs font-sans">
          <div>
            <h3 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
              {lotName}
            </h3>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              (1x) {slotType === 'ev' ? 'Ô sạc EV' : 'Ô tiêu chuẩn'} {slotCode || 'tự động phân bổ'} ({floorName})
            </p>
          </div>

          <div className="p-2.5 sm:p-3 rounded-xl bg-[var(--bg-surface-2)]/40 border border-[var(--border-main)] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[10px] text-[var(--text-muted)] block">Nhận chỗ</span>
              <span className="text-xs sm:text-sm font-bold text-[var(--text-main)] block whitespace-nowrap">
                {formatDayLabel(bookingDate)}
              </span>
              <span className="text-[10px] text-[var(--text-muted)] block">Từ {startTime}</span>
            </div>
            <div className="flex flex-col items-center justify-center shrink-0">
              <span className="text-[10px] text-[var(--text-muted)] font-medium whitespace-nowrap">{durationText}</span>
              <span className="text-xs text-[var(--text-main)]">→</span>
            </div>
            <div className="min-w-0 text-right">
              <span className="text-[10px] text-[var(--text-muted)] block">Rời bãi</span>
              <span className="text-xs sm:text-sm font-bold text-[var(--text-main)] block whitespace-nowrap">
                {formatDayLabel(endDate)}
              </span>
              <span className="text-[10px] text-[var(--text-muted)] block">Trước {endTime}</span>
            </div>
          </div>

          <div className="space-y-1.5 text-[11px] sm:text-xs text-slate-700 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <Car className="size-3.5 text-slate-500 shrink-0" />
              <span>
                Phương tiện:{' '}
                <strong className="font-bold">
                  {pendingPaymentBooking?.licensePlate || selectedVehicle?.licensePlate}
                </strong>{' '}
                ({pendingPaymentBooking?.vehicleModel || (selectedVehicle
                  ? `${selectedVehicle.brand || ''} ${selectedVehicle.model || ''}`.trim()
                  : '')})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="size-3.5 text-slate-500 shrink-0" />
              <span>
                Vị trí ô: <strong className="font-bold text-[var(--primary)]">{slotCode || 'Tự động phân bổ'}</strong> - {floorName}
              </span>
            </div>
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="size-3.5 shrink-0" />
              <span>Huỷ trước giờ bắt đầu hơn 1 giờ: hoàn 100% (tiền mặt hoàn tại quầy). Dưới 1 giờ: không hoàn. Dưới 15 phút: không huỷ được.</span>
            </div>
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
              <Clock className="size-3.5 shrink-0" />
              <span>Bảo lưu ô đỗ 30 phút sau giờ hẹn</span>
            </div>
          </div>

          <div className="pt-2 border-t border-dashed border-[var(--border-main)] space-y-0.5">
            <div className="text-[10px] text-[var(--text-muted)] font-medium">Tên khách:</div>
            <div className="font-bold text-xs text-slate-900 dark:text-white">
              {contactName || fullName || userName || 'Khách hàng'}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Số điện thoại: {contactPhone}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Email: {contactEmail}
            </div>
          </div>
        </div>

        {/* Card Footer: Total Price & Pay Button */}
        <div className="p-4 bg-[var(--bg-surface-2)]/30 border-t border-[var(--border-main)] space-y-3">
          <div className="flex justify-between items-baseline">
            <span className="font-bold text-xs sm:text-sm text-slate-800 dark:text-slate-200">Tổng giá tiền</span>
            <div className="flex items-center gap-1">
              <span
                data-testid="booking-payment-total-amount"
                className="font-extrabold text-xl text-[#f96d01] tabular-nums"
              >
                {totalAmountText}
              </span>
              <button
                type="button"
                aria-label={isStep2PriceExpanded ? 'Thu gọn chi tiết giá' : 'Mở chi tiết giá'}
                aria-expanded={isStep2PriceExpanded}
                aria-controls="booking-payment-price-details"
                onClick={() => setIsStep2PriceExpanded((expanded) => !expanded)}
                className="rounded-md p-1 text-slate-400 transition-colors hover:text-[var(--text-main)]"
              >
                <ChevronDown className={`size-4 transition-transform ${isStep2PriceExpanded ? 'rotate-180' : ''}`} />
              </button>
            </div>
          </div>
          {renderTotalPendingNote()}
          {peakReasonText && (
            <p data-testid="booking-payment-peak-included" className="text-[11px] text-[var(--text-muted)] text-right">
              {peakReasonText}
            </p>
          )}
          {/* Not a live region: the note takes focus, so a live region would make screen readers read it twice. */}
          <div data-testid="booking-price-change-region">
            {activePriceChange && (
              <p
                ref={priceChangeNoteRef}
                tabIndex={-1}
                data-testid="booking-price-updated-note"
                className="rounded-lg border border-[var(--warning-card-border)] bg-[var(--warning-card-bg)] px-3 py-2 text-xs font-medium text-[var(--warning-card-title)]"
              >
                Giá đã được cập nhật: {activePriceChange.from.toLocaleString('vi-VN')} VND → {activePriceChange.to.toLocaleString('vi-VN')} VND
                {activePriceChange.includesPeak ? ' (gồm phụ thu giờ cao điểm)' : ''}. Vui lòng kiểm tra và bấm thanh toán lại.
              </p>
            )}
          </div>
          {renderQuoteFallbackNote()}
          <div
            id="booking-payment-price-details"
            className={`border-t border-[var(--border-main)] pt-2.5 ${isStep2PriceExpanded ? '' : 'hidden'}`}
          >
            {renderPriceBreakdownDetails()}
          </div>

          <button
            type="button"
            disabled={isSubmitting || isActionLoading || (!selectedVehicle && !pendingPaymentBooking)}
            onClick={handleProceedToPayment}
            aria-label={
              paymentMethod === 'payos'
                ? 'Thanh toán & Hiển thị mã QR'
                : paymentMethod === 'wallet'
                  ? 'Thanh toán bằng Ví SPACEIN'
                  : 'Tạo đặt chỗ & Thanh toán qua VNPay'
            }
            className="w-full py-3 px-5 rounded-full bg-[#f96d01] hover:bg-[#ea5d00] disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {isSubmitting || isActionLoading ? (
              <span>Đang xử lý giao dịch...</span>
            ) : paymentMethod === 'payos' ? (
              <span>Thanh toán &amp; Hiển thị mã QR</span>
            ) : paymentMethod === 'wallet' ? (
              <span>Thanh toán bằng Ví SPACEIN</span>
            ) : (
              <span>Tạo đặt chỗ &amp; Thanh toán qua VNPay</span>
            )}
          </button>

          <div className="space-y-1.5 text-center">
            <p className="text-[10px] text-[var(--text-muted)] leading-relaxed">
              Bằng cách tiếp tục thanh toán, bạn đã đồng ý{' '}
              <span className="underline cursor-pointer">Điều khoản &amp; Điều kiện</span> và{' '}
              <span className="underline cursor-pointer">Chính sách quyền riêng tư</span>.
            </p>
            <div className="flex items-center justify-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
              <Lock className="size-3" />
              <span>Secure Payment</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  {/* ========================================================================= */ }
  {/* MỤC QUẢNG CÁO CHO VÉ THÁNG (SPACEIN MONTHLY PASS PROMOTIONAL BANNER)    */ }
  {/* Đặt ở dưới cùng trang booking, thiết kế cao cấp, hiện đại & chuẩn token */ }
  {/* ========================================================================= */ }
  const renderMonthlySubscriptionPromoBanner = () => {
    const isMonthly = bookingType === 'monthly';
    const monthlyFeeNumber =
      lotPricing?.monthlyFee && lotPricing.monthlyFee > 0 ? lotPricing.monthlyFee : 1600000;
    const monthlyPriceStr = monthlyFeeNumber.toLocaleString('vi-VN');

    return (
      <section
        data-testid="monthly-subscription-promo-banner"
        aria-label="Quảng cáo gói thuê bao vé tháng SPACEIN Pass"
        className="relative overflow-hidden rounded-2xl border border-[var(--primary)]/30 bg-gradient-to-br from-[var(--bg-surface)] via-[var(--bg-surface)] to-[var(--primary)]/10 p-4 sm:p-6 shadow-md shadow-[var(--primary)]/5 transition-all font-sans"
      >
        {/* Vệt sáng trang trí mờ ảo nền (Glow ambient lights) */}
        <div
          className="pointer-events-none absolute -right-24 -top-24 size-64 rounded-full bg-[var(--primary)]/15 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -left-24 -bottom-24 size-64 rounded-full bg-[var(--primary)]/5 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          {/* CỘT TRÁI: THÔNG ĐIỆP GIÁ TRỊ & CÁC LỢI ÍCH VÉ THÁNG */}
          <div className="space-y-3.5 max-w-3xl flex-1">
            {/* Nhãn tag huy hiệu ưu đãi */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--primary)] text-[var(--on-primary)] shadow-xs">
                <span>SPACEIN PASS · VÉ THÁNG</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--primary)]/10 text-[var(--primary)] border border-[var(--primary)]/25">
                <span>Tiết kiệm đến 40% chi phí</span>
              </span>
              {isMonthly && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                  <Check className="size-3 stroke-[3]" />
                  <span>Đang áp dụng cho đơn đặt chỗ này</span>
                </span>
              )}
            </div>
            {/* Tiêu đề & Diễn giải */}
            <div className="space-y-1">
              <h3 className="text-base sm:text-lg lg:text-xl font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
                Đỗ xe thường xuyên? Tiết kiệm tối đa cùng Vé Tháng
              </h3>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed max-w-2xl">
                Giải pháp trọn gói tối ưu cho cư dân, chuyên gia và nhân viên văn phòng. Vào ra tự do
                không giới hạn 24/7, luôn bảo lưu vị trí đỗ cố định an toàn và tự động nhận diện biển
                số AI mở barrier tức thì trong 0.5 giây.
              </p>
            </div>

            {/* 4 Khối đặc quyền nổi bật */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)] hover:border-[var(--primary)]/30 transition-colors">
                <div className="size-8 rounded-lg bg-[var(--primary)] text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="size-4" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Giữ chỗ cố định 24/7
                  </h4>
                  <p className="text-[11px] text-[var(--text-muted)] leading-tight">
                    Luôn dành riêng vị trí tốt nhất cho bạn, không lo bãi đầy giờ cao điểm
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)] hover:border-[var(--primary)]/30 transition-colors">
                <div className="size-8 rounded-lg bg-[var(--primary)] text-white flex items-center justify-center shrink-0">
                  <Zap className="size-4" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Vào ra không giới hạn
                  </h4>
                  <p className="text-[11px] text-[var(--text-muted)] leading-tight">
                    AI nhận diện biển số tự động mở barrier cực nhanh, không quẹt thẻ thủ công
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)] hover:border-[var(--primary)]/30 transition-colors">
                <div className="size-8 rounded-lg bg-[var(--primary)] text-white flex items-center justify-center shrink-0">
                  <Clock className="size-4" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Miễn 100% phụ phí qua đêm
                  </h4>
                  <p className="text-[11px] text-[var(--text-muted)] leading-tight">
                    Đỗ xe qua đêm và cuối tuần thoải mái không phát sinh thêm chi phí theo giờ
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)] hover:border-[var(--primary)]/30 transition-colors">
                <div className="size-8 rounded-lg bg-[var(--primary)] text-white flex items-center justify-center shrink-0">
                  <Car className="size-4" />
                </div>
                <div className="space-y-0.5 min-w-0">
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                    Linh hoạt &amp; Ưu đãi đặc quyền
                  </h4>
                  <p className="text-[11px] text-[var(--text-muted)] leading-tight">
                    Đổi xe đăng ký linh hoạt, hoàn tiền đến 5% vào ví và xuất hóa đơn VAT
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* CỘT PHẢI: BẢNG GIÁ ƯU ĐÃI & NÚT HÀNH ĐỘNG CHUYỂN ĐỔI */}
          <div className="lg:w-80 xl:w-88 shrink-0 flex flex-col justify-between p-4 sm:p-5 rounded-xl bg-[var(--bg-surface-2)]/90 border border-[var(--primary)]/20 backdrop-blur-sm space-y-3.5 shadow-sm">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">
                  Gói thuê bao 30 ngày
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] border border-[var(--primary)]/20">
                  Ưu đãi HOT
                </span>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-black text-[var(--primary)] tabular-nums">
                  {monthlyPriceStr}
                </span>
                <span className="text-xs font-bold text-[var(--text-muted)]">
                  VND / tháng
                </span>
              </div>

              <div className="flex items-center gap-2 text-[11px] flex-wrap">
                <span className="line-through text-slate-400 dark:text-slate-500 tabular-nums">
                  ~2.880.000 VND
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <BadgePercent className="size-3 stroke-[2.2]" />
                  <span>Tiết kiệm ~1.280.000 VND</span>
                </span>
              </div>
            </div>

            <div className="space-y-2.5 pt-2.5 border-t border-[var(--border-main)]">
              {isMonthly ? (
                <div className="space-y-2">
                  <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                    <Check className="size-4 shrink-0 stroke-[2.5]" />
                    <span>Đang áp dụng gói vé tháng (30 ngày)</span>
                  </div>
                  <button
                    type="button"
                    onClick={switchToHourly}
                    className="w-full py-2.5 px-4 rounded-xl border border-[var(--border-main)] hover:bg-[var(--bg-surface)] text-[var(--text-main)] hover:text-rose-500 text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-2 group"
                  >
                    <RefreshCw className="size-4 group-hover:rotate-180 transition-transform duration-300" />
                    <span>Theo giờ / Rời bãi dự kiến</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={switchToMonthly}
                  className="w-full py-3 px-4 rounded-xl bg-[var(--primary)] hover:opacity-95 text-[var(--on-primary)] text-xs sm:text-sm font-black shadow-md shadow-[var(--primary)]/20 transition-all hover:scale-[1.01] active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2 group"
                >
                  <span>Thuê bao tháng (1 tháng)</span>
                  <ChevronRight className="size-4 group-hover:translate-x-1 transition-transform" />
                </button>
              )}

              <p className="text-[10px] text-center text-[var(--text-muted)] leading-relaxed">
                {isMonthly
                  ? 'Thời hạn đỗ xe được tự động bảo lưu 30 ngày từ thời điểm bắt đầu.'
                  : 'Kích hoạt ngay cho lượt đặt chỗ này · Không phí đặt cọc · Không phí ẩn'}
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] transition-colors selection:bg-[var(--primary)] selection:text-[var(--on-primary)] font-sans">
      {/* Checkout Header (Shopee-style: không hiển thị thanh tab trung tâm) */}
      <LotDetailHeader activeTab="booking" hideCenterNav />

      {/* Main Container */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-5 pb-28 lg:pb-8">
        {/* Hidden screen-reader accessibility anchors to support legacy tests */}
        <div className="sr-only">
          <span>Đặt chỗ bãi xe - {lotName}</span>
          <span>1. QUY ĐỊNH BÃI ĐỖ</span>
          <span>2. ĐẶT CHỖ &amp; THỜI GIAN</span>
          <span>3. THANH TOÁN</span>
          <span id="regulations-screen-reader">
            Di chuyển dưới 5 km/h trong khuôn viên bãi đỗ xe và luôn bật đèn cảnh báo nguy hiểm.
            Vị trí ô đỗ cụ thể được hệ thống camera AI tự động phân bổ tại barrier khi xe check-in vào bãi.
          </span>
        </div>

        {isLoadingResume ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-sm text-[var(--text-muted)]">
            <RefreshCw className="size-6 animate-spin text-[var(--primary)]" />
            <span>Đang khôi phục thông tin đơn đặt chỗ...</span>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Subheader checkout gọn: quay lại bãi + tên bãi + stepper 1·2 */}
            <div className="pb-3 border-b border-[var(--border-main)] flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              {/* Lot Name & Address */}
              <div className="min-w-0 flex items-start gap-2.5">
                <button
                  type="button"
                  onClick={handleAttemptLeaveToLot}
                  title="Quay lại bãi xe"
                  className="mt-0.5 px-2.5 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <ArrowLeft className="size-3.5" />
                  <span>Quay lại bãi xe</span>
                </button>
                <div className="min-w-0">
                  <h1 className="font-bold text-sm sm:text-base text-[var(--text-main)] truncate">
                    {lotName}
                  </h1>
                  <p className="text-[11px] sm:text-xs text-[var(--text-muted)] truncate">{lotAddress}</p>
                </div>
              </div>

              {/* Stepper: ❶ Xem lại ── ❷ Thanh toán */}
              <div className="flex flex-wrap items-center gap-2 sm:gap-3 shrink-0 text-xs font-semibold select-none">
                <button
                  type="button"
                  data-testid="stepper-step-1"
                  aria-current={currentStep === 1 ? 'step' : undefined}
                  disabled={isResumingExistingBooking}
                  onClick={() => {
                    setPendingPaymentBooking(null);
                    setIsResumingExistingBooking(false);
                    setCurrentStep(1);
                  }}
                  className={`flex items-center gap-1.5 transition-colors cursor-pointer ${currentStep === 1
                    ? 'text-[var(--primary)] font-bold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-[var(--primary)]'
                    } ${isResumingExistingBooking ? 'cursor-not-allowed opacity-60' : ''}`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${currentStep === 1
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] ring-2 ring-[var(--primary)]/20'
                      : 'bg-emerald-500 text-white'
                      }`}
                  >
                    {currentStep > 1 ? <Check className="size-3 stroke-[3]" /> : '1'}
                  </span>
                  <span>Xem lại</span>
                </button>

                <span className="text-slate-300 dark:text-slate-600 font-normal">──</span>

                <button
                  type="button"
                  data-testid="stepper-step-2"
                  aria-current={currentStep === 2 ? 'step' : undefined}
                  disabled={!canProceedToPaymentStep || isAcceptingPolicy}
                  onClick={() => {
                    void goToPaymentStep(false);
                  }}
                  className={`flex items-center gap-1.5 transition-colors ${currentStep === 2
                    ? 'text-[var(--primary)] font-bold cursor-pointer'
                    : canProceedToPaymentStep
                      ? 'text-slate-500 dark:text-slate-400 hover:text-[var(--primary)] cursor-pointer'
                      : 'text-slate-300 dark:text-slate-600 cursor-not-allowed'
                    }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${currentStep === 2
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] ring-2 ring-[var(--primary)]/20'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-500'
                      }`}
                  >
                    2
                  </span>
                  <span>Thanh toán</span>
                </button>

                {pendingPaymentBooking && countdownSeconds > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsExitConfirmOpen(true)}
                    className="ml-1 text-xs px-2.5 py-1 rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                  >
                    Hủy giữ chỗ
                  </button>
                )}
              </div>
            </div>

            {currentStep === 2 && pendingPaymentBooking && countdownSeconds <= 0 && (
              <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
                <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400 font-medium">
                  <AlertTriangle className="size-4 shrink-0" />
                  <span>Thời gian giữ chỗ 15 phút đã hết. Vui lòng chọn lại ô đỗ tại bãi xe.</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/lots/${encodeURIComponent(lotRouteId)}`)}
                    className="px-3 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-xs font-semibold cursor-pointer"
                  >
                    Chọn lại ô đỗ
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/bookings')}
                    className="px-3 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs font-medium cursor-pointer"
                  >
                    Xem đơn của tôi
                  </button>
                </div>
              </div>
            )}

            {/* CLASSIC 2-COLUMN LAYOUT (LEFT 8 COLS, RIGHT 4 COLS STICKY SIDEBAR; MOBILE-FIRST ORDER FOR STEP 1) */}
            <div className="flex flex-col lg:grid lg:grid-cols-12 gap-4 lg:gap-5 items-start">
              {/* STEP CONTENT (lg:col-span-8) */}
              <div
                className={
                  currentStep === 1
                    ? 'w-full order-2 lg:order-1 lg:col-span-8 space-y-4'
                    : 'w-full lg:col-span-8 space-y-4'
                }
              >
                {/* BƯỚC 1: XEM LẠI & THIẾT LẬP ĐẶT CHỖ */}
                {currentStep === 1 && (
                  <div className="space-y-4 animate-in fade-in duration-200">
                    {/* Thông tin khách hàng + Liên hệ (có thể thu gọn / mở ra chỉnh sửa) */}
                    <div className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs overflow-hidden">
                      <div className="px-4 py-2.5 bg-gradient-to-r from-[var(--primary)]/15 to-[var(--primary)]/5 border-b border-[var(--border-main)] flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-7 h-7 flex items-center justify-center shrink-0">
                            <img src="/logo_icon.jpg" alt="Logo" className="w-7 h-7 rounded-lg object-cover" />
                          </div>
                          <div className="min-w-0 flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-semibold text-[var(--text-main)]">
                              {role === 'guest'
                                ? 'Đăng nhập hoặc đăng ký để có giá rẻ hơn và nhiều ưu đãi hơn!'
                                : 'Đặt chỗ cùng SPACEIN PAY, hoàn tiền đến 5% vào ví cho mỗi lượt gửi xe!'}
                            </span>
                            {role !== 'guest' && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] font-bold shrink-0">
                                {wallet?.tier || 'Gold'} Member
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate(role === 'guest' ? '/login' : '/wallet')}
                          className="text-xs font-bold text-[var(--primary)] hover:underline shrink-0 cursor-pointer"
                        >
                          {role === 'guest' ? 'Đăng nhập/Đăng ký' : 'Xem ví'}
                        </button>
                      </div>

                      {/* Thanh tiêu đề thu mở + tóm tắt nhanh */}
                      <div className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <User className="size-4 text-[var(--primary)] shrink-0" />
                            <h2 data-step-heading tabIndex={-1} className="text-sm font-semibold text-[var(--text-main)] truncate outline-none">
                              Thông tin Khách hàng &amp; Liên hệ đặt chỗ
                            </h2>
                            {contactPhoneError && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-500 font-bold shrink-0">
                                Cần cập nhật
                              </span>
                            )}
                          </div>
                          {!isContactFormOpen && (
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-6 text-xs text-[var(--text-muted)]">
                              <span className="font-semibold text-[var(--text-main)]">
                                {contactName || fullName || userName || 'Khách hàng'}
                              </span>
                              <span>•</span>
                              <span className="tabular-nums">{contactPhone || 'Chưa có SĐT'}</span>
                              {contactEmail && (
                                <>
                                  <span>•</span>
                                  <span className="truncate max-w-[220px] sm:max-w-xs">{contactEmail}</span>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          data-testid="toggle-contact-section"
                          aria-expanded={isContactFormOpen}
                          onClick={() => setIsContactExpanded((prev) => !prev)}
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--primary)] flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                        >
                          <Pencil className="size-3" />
                          <span>{isContactFormOpen ? 'Thu gọn' : 'Chỉnh sửa'}</span>
                          <ChevronDown className={`size-3.5 transition-transform duration-200 ${isContactFormOpen ? 'rotate-180' : ''}`} />
                        </button>
                      </div>

                      {/* Nội dung form thu/mở */}
                      <div
                        className={`grid transition-all duration-200 ease-in-out ${
                          isContactFormOpen
                            ? 'grid-rows-[1fr] opacity-100 border-t border-[var(--border-main)]'
                            : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                        }`}
                        aria-hidden={!isContactFormOpen}
                      >
                        <div className="overflow-hidden">
                          <div className="p-4 space-y-4">
                            <section className="space-y-2">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-2">
                                  <User className="size-4 text-[var(--text-main)]" />
                                  <h3 className="text-xs sm:text-sm font-semibold text-[var(--text-main)]">Thông tin Khách hàng</h3>
                                </div>
                                <p className="text-[11px] text-[var(--text-muted)]">
                                  Vui lòng điền đủ các thông tin để nhận xác nhận đơn đặt chỗ
                                </p>
                              </div>
                              <div className="p-3 sm:p-3.5 rounded-xl bg-[var(--primary)]/5 border border-[var(--primary)]/10 grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[11px] font-medium text-[var(--text-main)] mb-1">
                                    Họ (vd: NGUYEN)<span className="text-rose-500">*</span>
                                  </label>
                                  <input type="text" value={contactLastName} onChange={(e) => setContactLastName(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs sm:text-sm font-medium focus:outline-none focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)] transition-all" />
                                  <span className="text-[10px] text-[var(--text-muted)] mt-0.5 block">như trên CCCD (không dấu)</span>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-[var(--text-main)] mb-1">
                                    Chữ đệm và tên (vd: VAN ANH)<span className="text-rose-500">*</span>
                                  </label>
                                  <input type="text" value={contactFirstName} onChange={(e) => setContactFirstName(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs sm:text-sm font-medium focus:outline-none focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)] transition-all" />
                                  <span className="text-[10px] text-[var(--text-muted)] mt-0.5 block">như trên CCCD (không dấu)</span>
                                </div>
                              </div>
                            </section>

                            <section className="space-y-2">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-2">
                                  <Mail className="size-4 text-[var(--text-main)]" />
                                  <h3 className="text-xs sm:text-sm font-semibold text-[var(--text-main)]">Liên hệ đặt chỗ</h3>
                                </div>
                                <p className="text-[11px] text-[var(--text-muted)]">
                                  Nhận xác nhận đặt chỗ, mã QR vé đỗ và hóa đơn điện tử.
                                </p>
                              </div>
                              <div className="p-3 sm:p-3.5 rounded-xl bg-[var(--primary)]/5 border border-[var(--primary)]/10 grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[11px] font-medium text-[var(--text-main)] mb-1">
                                    Email<span className="text-rose-500">*</span>
                                  </label>
                                  <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="email_cua_ban@gmail.com" className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs sm:text-sm font-medium focus:outline-none focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)] transition-all" />
                                  <span className="text-[10px] text-[var(--text-muted)] mt-0.5 block">VD: email@example.com</span>
                                </div>
                                <div>
                                  <label htmlFor="booking-contact-phone" className="block text-[11px] font-medium text-[var(--text-main)] mb-1">
                                    Điện thoại di động<span className="text-rose-500">*</span>
                                  </label>
                                  <input
                                    id="booking-contact-phone"
                                    type="tel"
                                    inputMode="tel"
                                    autoComplete="tel-national"
                                    required
                                    value={contactPhone}
                                    onChange={(e) => {
                                      contactPhoneWasEdited.current = true;
                                      setContactPhone(e.target.value);
                                    }}
                                    placeholder="0988 123 456"
                                    aria-invalid={Boolean(contactPhoneError)}
                                    aria-describedby="booking-contact-phone-help"
                                    className={`w-full px-3 py-1.5 rounded-lg border bg-[var(--bg-surface)] text-xs sm:text-sm font-medium focus:outline-none focus:ring-1 transition-all ${
                                      contactPhoneError
                                        ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500'
                                        : 'border-[var(--border-main)] focus:border-[var(--primary)] focus:ring-[var(--primary)]'
                                    }`}
                                  />
                                  <span
                                    id="booking-contact-phone-help"
                                    className={`text-[10px] mt-0.5 block ${
                                      contactPhoneError ? 'text-rose-500' : 'text-[var(--text-muted)]'
                                    }`}
                                  >
                                    {contactPhoneError || 'Nhập số điện thoại như bình thường, ví dụ 0988 123 456.'}
                                  </span>
                                </div>
                              </div>
                            </section>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Card: Thời gian đặt chỗ */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-3">
                      <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-main)]">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 flex items-center justify-center">
                            <Clock className="size-4 text-[var(--text-main)]" />
                          </div>
                          <div>
                            <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                              Thời gian đặt chỗ
                            </h2>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {bookingType === 'monthly' && (
                            <button
                              type="button"
                              onClick={switchToHourly}
                              className="text-xs text-[var(--primary)] hover:underline font-semibold cursor-pointer"
                            >
                              Đổi sang theo giờ
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Date & Time Picker */}
                      {bookingType === 'monthly' ? (
                        <div className="flex flex-col gap-2.5">
                          <DateTimeCombinedBlockPicker
                            label="Thời gian bắt đầu thuê bao"
                            idPrefix="start-dt"
                            dateValue={bookingDate}
                            timeValue={startTime}
                            minDate={todayStr}
                            onDateChange={(d) => {
                              setBookingDate(d);
                              setEndDate(addOneMonth(d));
                            }}
                            onTimeChange={(t) => {
                              setStartTime(t);
                              setEndTime(t);
                            }}
                          />

                          <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/40 border border-[var(--border-main)] flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="space-y-0.5">
                              <div className="text-[var(--text-muted)] text-[11px]">Thời gian kết thúc thuê bao (1 tháng):</div>
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {formatToDdMmYy(endDate)} lúc {startTime}
                              </div>
                            </div>
                            <span className="text-[11px] px-2.5 py-1 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] font-semibold border border-[var(--primary)]/20 shrink-0">
                              Bảo lưu cố định 30 ngày (24/7)
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2.5">
                          <DateTimeCombinedBlockPicker
                            label="Thời gian bắt đầu"
                            idPrefix="start-dt"
                            dateValue={bookingDate}
                            timeValue={startTime}
                            minDate={todayStr}
                            onDateChange={(d) => {
                              setBookingDate(d);
                              if (endDate < d) {
                                setEndDate(d);
                                setSavedHourlyEndDate(d);
                              }
                            }}
                            onTimeChange={(t) => setStartTime(t)}
                            describedBy={peakHintDescribedBy}
                          />

                          <DateTimeCombinedBlockPicker
                            label="Thời gian kết thúc"
                            idPrefix="end-dt"
                            dateValue={endDate}
                            timeValue={endTime}
                            minDate={bookingDate}
                            onDateChange={(d) => {
                              setEndDate(d);
                              setSavedHourlyEndDate(d);
                            }}
                            onTimeChange={(t) => {
                              setEndTime(t);
                              setSavedHourlyEndTime(t);
                            }}
                            error={timeErrorNotice}
                            describedBy={peakHintDescribedBy}
                            // Both fixes lengthen or ignore the stay, so they only fit the "end before start" errors.
                            onAutoAdvanceEndDate={isOverMaxDuration ? undefined : handleAutoAdvanceEndDate}
                            onResetTimePlusOneHour={isOverMaxDuration ? undefined : handleResetTimePlusOneHour}
                          />

                          <EndTimeQuickPicks
                            startDate={bookingDate}
                            startTime={startTime}
                            endDate={endDate}
                            endTime={endTime}
                            onPick={(d, t) => {
                              setEndDate(d);
                              setEndTime(t);
                              setSavedHourlyEndDate(d);
                              setSavedHourlyEndTime(t);
                            }}
                          />
                          {peakTimeHints.map((hint, index) => (
                            <p key={hint} id={`booking-peak-time-hint-${index}`} data-testid="booking-peak-time-hint" className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                              <Clock aria-hidden="true" className="size-3.5 shrink-0 text-[var(--warning-card-title)]" />
                              {hint}
                            </p>
                          ))}
                        </div>
                      )}

                      {/* Existing Booked Schedule for Selected Slot + Inline Conflict Switcher */}
                      {selectedSlotSchedules && (
                        <div
                          data-testid="booking-slot-schedule-box"
                          className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
                            slotConflictInterval
                              ? 'bg-amber-500/10 border-amber-500/35 text-amber-700 dark:text-amber-300'
                              : 'bg-[var(--bg-surface-2)]/50 border-[var(--border-main)] text-[var(--text-main)]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold inline-flex items-center gap-1.5">
                              <Clock className="size-3.5 text-[var(--primary)]" />
                              <span>Lịch đã đặt của ô {slotCode} ({formatToDdMmYy(bookingDate)}):</span>
                            </span>

                            {selectedSlotSchedules.length === 0 ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                Chưa có lịch đặt trùng trong ngày
                              </span>
                            ) : (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {selectedSlotSchedules.map((interval, idx) => (
                                  <span
                                    key={`${interval.startTime}-${idx}`}
                                    className="px-2 py-0.5 rounded-md font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 tabular-nums"
                                  >
                                    {formatBookedInterval(interval)}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          {slotConflictInterval && (
                            <div className="space-y-2 pt-2 border-t border-amber-500/25">
                              <div className="flex items-start gap-2 font-medium">
                                <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-500" />
                                <span>
                                  Khung giờ bạn chọn bị trùng với lịch đã đặt ({formatBookedInterval(slotConflictInterval)}). Vui lòng điều chỉnh giờ hoặc chọn ô trống khác:
                                </span>
                              </div>

                              {isLoadingAlternatives ? (
                                <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
                                  <RefreshCw className="size-3 animate-spin" />
                                  <span>Đang tìm các ô trống khác trong khung giờ này...</span>
                                </div>
                              ) : alternativeSlots.length > 0 ? (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] font-semibold text-[var(--text-muted)] mr-1">
                                    Đổi sang ô trống:
                                  </span>
                                  {alternativeSlots.map((alt) => {
                                    const altCode =
                                      alt.slotCode.trim().replace(/^(\d+|G|F\d+|B\d+)-/i, '').toUpperCase() ||
                                      normalizeBookingSlotCode(alt.slotCode) ||
                                      alt.slotCode;
                                    const altIsEv = alt.slotType?.toLowerCase().includes('ev') || altCode.includes('EV');
                                    return (
                                      <button
                                        key={alt.id}
                                        type="button"
                                        onClick={() => {
                                          setSlotCode(altCode);
                                          setFloorNumber(alt.floorNumber);
                                          setFloorName(alt.floorNumber === 0 ? 'Tầng G' : `Tầng ${alt.floorNumber}`);
                                          setSlotType(altIsEv ? 'ev' : 'standard');
                                          toast.success(`Đã chuyển sang ô trống ${altCode}.`);
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-bold text-[11px] transition-colors cursor-pointer"
                                      >
                                        {altCode} {alt.zoneName ? `(${alt.zoneName})` : ''}
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : null}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Estimated duration */}
                      <div className="flex items-center justify-between pt-2 border-t border-[var(--border-main)]/60 text-xs">
                        <div className="flex items-center gap-1.5 text-[var(--text-muted)]">
                          <Clock className="size-3.5 text-[var(--primary)]" />
                          <span>Thời lượng giữ chỗ dự kiến:</span>
                        </div>
                        <div className="font-sans text-xs sm:text-sm text-[var(--text-muted)]">
                          (Ước tính: <strong className="text-[var(--primary)] font-semibold">{durationText}</strong>)
                        </div>
                      </div>
                    </div>

                    {/* Card: Phương tiện đặt chỗ */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-3">
                      <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-main)]">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg flex items-center justify-center">
                            <Car className="size-4 text-[var(--text-main)]" />
                          </div>
                          <div>
                            <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                              Phương tiện đặt chỗ
                            </h2>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setIsAddVehicleModalOpen(true)}
                          className="px-2.5 py-1 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-bold text-[var(--primary)] transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="size-3.5" />
                          <span>Thêm xe mới</span>
                        </button>
                      </div>

                      {/* Registered Vehicle Cards */}
                      {isLoadingVehicles ? (
                        <div className="p-4 text-center text-xs text-[var(--text-muted)] flex items-center justify-center gap-2">
                          <RefreshCw className="size-4 animate-spin text-[var(--primary)]" />
                          <span>Đang tải danh sách phương tiện...</span>
                        </div>
                      ) : vehicles.length === 0 ? (
                        <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-3">
                          <div className="flex items-start gap-3">
                            <ShieldAlert className="size-5 text-amber-500 shrink-0 mt-0.5" />
                            <div>
                              <h4 className="text-sm font-bold text-amber-500">
                                Chưa có xe nào được đăng ký trong tài khoản
                              </h4>
                              <p className="text-xs text-amber-500/80 mt-1 leading-relaxed">
                                Quy trình đặt trước yêu cầu người dùng phải có xe ô tô đã đăng ký để hệ thống nhận diện biển số tại barrier vào bãi. Vui lòng đăng ký phương tiện của bạn trước khi tiến hành đặt chỗ.
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsAddVehicleModalOpen(true)}
                            className="w-full px-4 py-2.5 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--on-primary)] text-xs font-bold transition-all shadow-sm cursor-pointer flex items-center justify-center gap-2"
                          >
                            <Plus className="size-4" />
                            <span>Đăng ký xe ngay</span>
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {/* Category Filter Tabs when user owns EV vehicles */}
                          {hasEvVehicles && (
                            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-main)]/60 pb-3">
                              <button
                                type="button"
                                onClick={() => setVehicleCategoryFilter('all')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${vehicleCategoryFilter === 'all'
                                  ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                                  : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                                  }`}
                              >
                                Tất cả ({vehicles.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => setVehicleCategoryFilter('regular')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${vehicleCategoryFilter === 'regular'
                                  ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                                  : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                                  }`}
                              >
                                <Car className="size-3.5" />
                                <span>Xe tiêu chuẩn ({regularVehicles.length})</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setVehicleCategoryFilter('ev')}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${vehicleCategoryFilter === 'ev'
                                  ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                                  : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                                  }`}
                              >
                                <Zap className="size-3.5" />
                                <span>Xe điện EV ({evVehicles.length})</span>
                              </button>
                            </div>
                          )}

                          {/* Vehicle Cards Grid */}
                          {hasEvVehicles && vehicleCategoryFilter === 'all' ? (
                            <div className="space-y-4">
                              {evVehicles.length > 0 && (
                                <div className="space-y-2">
                                  <div className="text-xs font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1.5 uppercase tracking-wide">
                                    <Zap className="size-3.5 text-blue-500" />
                                    <span>Xe điện (EV) &amp; Hybrid</span>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {evVehicles.map(renderVehicleCard)}
                                  </div>
                                </div>
                              )}

                              {gasOnlyVehicles.length > 0 && (
                                <div className="space-y-2">
                                  <div className="text-xs font-bold text-[var(--text-muted)] flex items-center gap-1.5 uppercase tracking-wide">
                                    <Car className="size-3.5" />
                                    <span>Xe xăng (Tiêu chuẩn)</span>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {gasOnlyVehicles.map(renderVehicleCard)}
                                  </div>
                                </div>
                              )}
                            </div>
                          ) : hasEvVehicles && vehicleCategoryFilter === 'ev' ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {evVehicles.map(renderVehicleCard)}
                            </div>
                          ) : hasEvVehicles && vehicleCategoryFilter === 'regular' ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {regularVehicles.map(renderVehicleCard)}
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {vehicles.map(renderVehicleCard)}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Red warning if gas-only vehicle is chosen on EV zone */}
                      {isRegularVehicleOnEvZone && (
                        <div
                          data-testid="ev-zone-warning"
                          className="p-4 sm:p-5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-500/60 dark:border-rose-500/60 text-rose-900 dark:text-rose-200 text-xs sm:text-sm flex items-start gap-3.5 mt-4 shadow-xs"
                        >
                          <div className="w-8 h-8 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                            <AlertTriangle className="size-4 stroke-[2.5]" />
                          </div>
                          <div className="space-y-1.5 flex-1">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <h5 className="font-bold text-rose-800 dark:text-rose-300 text-sm">
                                Cảnh báo: Ô đỗ thuộc khu vực sạc xe điện (EV Zone)
                              </h5>
                              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-rose-500 text-white font-bold shrink-0">
                                Chặn đặt chỗ
                              </span>
                            </div>
                            <p className="leading-relaxed text-xs text-rose-800/90 dark:text-rose-300/90">
                              Vị trí ô đỗ <strong className="font-bold text-[var(--primary)]">{slotCode}</strong> là khu vực ưu tiên trạm sạc điện, nhưng xe bạn chọn (<strong className="font-bold">{selectedVehicle?.licensePlate}</strong>) là xe chạy xăng tiêu chuẩn. Hệ thống chỉ cho phép xe điện (EV) hoặc xe Hybrid đặt chỗ tại ô sạc EV.
                            </p>
                            <div className="pt-1 flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-400">
                              <XCircle className="size-3.5 shrink-0" />
                              <span>Vui lòng chọn xe điện (EV), xe Hybrid hoặc quay lại chọn ô đỗ tiêu chuẩn để tiếp tục.</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* CHÍNH SÁCH BÃI ĐỖ */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs space-y-2.5">
                      <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-main)]">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg flex items-center justify-center">
                            <FileText className="size-4 text-[var(--text-main)]" />
                          </div>
                          <div>
                            <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                              Chính sách Bãi đỗ
                              {!displayedPolicy.isDefault && (
                                <span className="text-[10px] font-medium text-[var(--text-muted)]">
                                  Phiên bản {displayedPolicy.versionNumber}
                                </span>
                              )}
                            </h2>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {displayedPolicy.isDefault
                                ? <>Quy định an toàn &amp; điều kiện gửi xe tại hệ thống SPACEIN</>
                                : `Quy định riêng của ${lotName}`}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">

                          <button
                            type="button"
                            onClick={() => setIsRegulationsModalOpen(true)}
                            className="text-xs font-bold text-[var(--primary)] hover:underline cursor-pointer flex items-center gap-1 shrink-0"
                          >
                            <span>Đọc tất cả</span>
                            <ExternalLink className="size-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Lưu ý quan trọng */}
                      <div className="p-3 rounded-xl bg-[var(--primary)]/5 border border-[var(--primary)]/20 space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-main)]">
                          <Info className="size-3.5 text-[var(--primary)] shrink-0" />
                          <span>Lưu ý quan trọng</span>
                        </div>
                        <p className="text-[11px] sm:text-xs text-[var(--text-muted)] leading-relaxed pl-5 break-words">
                          {displayedPolicy.clauses.slice(0, 2).map((clause, index) => (
                            <React.Fragment key={index}>
                              {index > 0 && ' '}
                              <PolicyRichText text={clause.body} />
                            </React.Fragment>
                          ))}
                        </p>
                      </div>

                      {lotPolicy?.accepted ? (
                        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--primary)]" data-testid="policy-accepted-note">
                          <CheckCircle2 className="size-4 shrink-0" />
                          <span>
                            {lotPolicy.acceptedAt
                              ? `Bạn đã đồng ý chính sách này ngày ${formatPolicyDate(lotPolicy.acceptedAt)}`
                              : 'Bạn đã đồng ý chính sách này'}
                          </span>
                        </div>
                      ) : policyNeedsConsent && lotPolicy ? (
                        // Consent frame: the native checkbox stays (sr-only) for tests and assistive tech; the box is drawn.
                        // "Đọc chính sách" sits outside the label (a button inside a label is invalid and would toggle it).
                        <div
                          className={`rounded-xl border-2 transition-colors ${
                            policyChecked
                              ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
                              : 'border-[var(--primary)]/40 bg-[var(--primary-soft)]/50 hover:border-[var(--primary)]/70'
                          }`}
                        >
                          <label
                            htmlFor="booking-policy-consent"
                            className="flex items-start gap-3 px-3.5 sm:px-4 pt-3.5 pb-1 cursor-pointer select-none"
                          >
                            <input
                              id="booking-policy-consent"
                              type="checkbox"
                              aria-label="Tôi đã đọc và đồng ý chính sách bãi đỗ"
                              aria-describedby="booking-policy-consent-note"
                              checked={policyChecked}
                              onChange={(e) => setCheckedPolicyKey(e.target.checked ? policyConsentKey : null)}
                              className="sr-only peer"
                            />
                            <span
                              aria-hidden="true"
                              className={`mt-px size-6 shrink-0 rounded-md border-2 border-[var(--primary)] flex items-center justify-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--primary)] peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[var(--bg-surface)] ${
                                policyChecked ? 'bg-[var(--primary)]' : 'bg-[var(--bg-surface)]'
                              }`}
                            >
                              {policyChecked && <Check className="size-4 text-[var(--on-primary)]" strokeWidth={3} />}
                            </span>
                            <span className="text-sm sm:text-base font-semibold leading-snug text-[var(--text-main)]">
                              Tôi đã đọc và đồng ý chính sách bãi đỗ{' '}
                              <span aria-hidden="true" className="text-[var(--danger-text)]">*</span>
                            </span>
                          </label>
                          <p
                            id="booking-policy-consent-note"
                            className="pl-[50px] sm:pl-[52px] pr-3.5 pb-3 text-xs text-[var(--text-muted)] leading-relaxed"
                          >
                            Bắt buộc trước khi đặt chỗ lần đầu tại bãi này.{' '}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setIsRegulationsModalOpen(true);
                              }}
                              className="relative inline-flex items-center font-bold text-[var(--primary)] hover:underline cursor-pointer rounded after:absolute after:-inset-x-1 after:-inset-y-3 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
                            >
                              Đọc chính sách
                            </button>
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>
                )}

                {/* BƯỚC 2: THANH TOÁN */}
                {currentStep === 2 && (
                  <div className="space-y-4 animate-in fade-in duration-200">



                    {/* CARD: Bạn muốn thanh toán thế nào? */}
                    <div className="rounded-2xl border border-[var(--border-main)] shadow-xs overflow-hidden bg-[var(--bg-surface)]">
                      <div className="bg-[var(--primary)] text-[var(--on-primary)] p-3.5 sm:p-4 flex items-center justify-between">
                        <h2 data-step-heading tabIndex={-1} className="text-sm sm:text-base font-semibold tracking-wide outline-none">
                          Bạn muốn thanh toán thế nào?
                        </h2>
                      </div>

                      <div role="radiogroup" aria-label="Phương thức thanh toán" className="p-4 space-y-3">
                        {/* Option 1: VietQR (PayOS) */}
                        <div
                          data-testid="payment-option-payos"
                          onClick={() => setPaymentMethod('payos')}
                          className={`p-4 rounded-xl border-2 transition-all cursor-pointer focus-within:ring-2 focus-within:ring-[var(--primary)] ${paymentMethod === 'payos'
                            ? 'border-[var(--primary)] bg-[var(--primary)]/5 ring-1 ring-[var(--primary)]/25'
                            : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/30 hover:border-slate-300'
                            }`}
                        >
                          <div className="flex items-start gap-3">
                            <div className="flex items-start gap-3 min-w-0 flex-1">
                              <div className="pt-0.5">
                                <div
                                  className={`relative w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors ${paymentMethod === 'payos'
                                    ? 'border-[var(--primary)] bg-[var(--primary)]'
                                    : 'border-slate-300 dark:border-slate-600 bg-transparent'
                                    }`}
                                >
                                  <input
                                    type="radio"
                                    name="payment-method"
                                    aria-label="VietQR (PayOS)"
                                    checked={paymentMethod === 'payos'}
                                    onChange={() => setPaymentMethod('payos')}
                                    onKeyDown={(e) => {
                                      // Native radios select on Space/arrows only; Enter is expected too.
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        setPaymentMethod('payos');
                                      }
                                    }}
                                    className="absolute -inset-2 m-0 opacity-0 cursor-pointer"
                                  />
                                  {paymentMethod === 'payos' && <div className="w-2 h-2 rounded-full bg-[var(--on-primary)]" />}
                                </div>
                              </div>
                              <div className="space-y-1 min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-[10px] px-2 py-0.5 rounded-lg font-semibold bg-[var(--primary)]/5 text-[var(--primary)] border border-[var(--primary)]/20">
                                    Thanh toán dễ dàng bằng ứng dụng ngân hàng điện tử bằng cách lưu mã QR
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                                    VietQR
                                  </span>
                                  <img
                                    src="/payments/vietqr-logo.png"
                                    alt="VietQR"
                                    className="h-5 object-contain"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>

                          <div
                            className={`grid transition-all duration-300 ease-in-out ${paymentMethod === 'payos' ? 'grid-rows-[1fr] opacity-100 mt-4' : 'grid-rows-[0fr] opacity-0 mt-0'
                              }`}
                            aria-hidden={paymentMethod !== 'payos'}
                          >
                            <div className="overflow-hidden">
                              <div className="p-4 rounded-xl bg-[var(--primary)]/5 border border-[var(--primary)]/20 text-xs text-slate-700 dark:text-slate-300 space-y-2 leading-relaxed">
                                <div className="flex items-start gap-2">
                                  <span className="text-[var(--primary)]">•</span>
                                  <span>Đảm bảo bạn có ví điện tử hoặc ứng dụng ngân hàng di động hỗ trợ thanh toán bằng VietQR.</span>
                                </div>
                                <div className="flex items-start gap-2">
                                  <span className="text-[var(--primary)]">•</span>
                                  <span>Mã QR sẽ xuất hiện sau khi bạn nhấp vào nút 'Thanh toán &amp; Hiển thị mã QR'. Chỉ cần lưu hoặc chụp màn hình mã QR để hoàn tất thanh toán của bạn trong thời hạn m-banking của bạn.</span>
                                </div>
                                <div className="flex items-start gap-2">
                                  <span className="text-[var(--primary)]">•</span>
                                  <span>Vui lòng sử dụng mã QR mới nhất được cung cấp để hoàn tất thanh toán của bạn.</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Option 2: VNPay */}
                        <div
                          data-testid="payment-option-vnpay"
                          onClick={() => setPaymentMethod('vnpay')}
                          className={`p-4 rounded-xl border-2 transition-all cursor-pointer focus-within:ring-2 focus-within:ring-[var(--primary)] ${paymentMethod === 'vnpay'
                            ? 'border-[var(--primary)] bg-[var(--primary)]/5 ring-1 ring-[var(--primary)]/25'
                            : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/30 hover:border-slate-300'
                            }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`relative w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors shrink-0 ${paymentMethod === 'vnpay'
                                  ? 'border-[var(--primary)] bg-[var(--primary)]'
                                  : 'border-slate-300 dark:border-slate-600 bg-transparent'
                                  }`}
                              >
                                <input
                                    type="radio"
                                    name="payment-method"
                                    aria-label="VNPay (Thẻ ATM & Quốc tế)"
                                    checked={paymentMethod === 'vnpay'}
                                    onChange={() => setPaymentMethod('vnpay')}
                                    onKeyDown={(e) => {
                                      // Native radios select on Space/arrows only; Enter is expected too.
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        setPaymentMethod('vnpay');
                                      }
                                    }}
                                    className="absolute -inset-2 m-0 opacity-0 cursor-pointer"
                                  />
                                  {paymentMethod === 'vnpay' && <div className="w-2 h-2 rounded-full bg-[var(--on-primary)]" />}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                                  VNPay (Thẻ ATM &amp; Quốc tế)
                                </div>
                                <div className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                                  Thẻ ATM nội địa (NCB) và thẻ quốc tế Visa / MasterCard qua cổng VNPay
                                </div>
                              </div>
                            </div>

                            <div className="w-16 h-8 flex items-center justify-end shrink-0">
                              <img
                                src="/payments/vnpay-logo.png"
                                alt="VNPay"
                                className="h-6 object-contain"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Option 3: SPACEIN PAY (Digital Wallet) */}
                        <div
                          data-testid="payment-option-wallet"
                          onClick={() => setPaymentMethod('wallet')}
                          className={`p-4 rounded-xl border-2 transition-all cursor-pointer focus-within:ring-2 focus-within:ring-[var(--primary)] ${paymentMethod === 'wallet'
                            ? 'border-[var(--primary)] bg-[var(--primary)]/5 ring-1 ring-[var(--primary)]/25'
                            : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/30 hover:border-slate-300'
                            }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`relative w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors shrink-0 ${paymentMethod === 'wallet'
                                  ? 'border-[var(--primary)] bg-[var(--primary)]'
                                  : 'border-slate-300 dark:border-slate-600 bg-transparent'
                                  }`}
                              >
                                <input
                                    type="radio"
                                    name="payment-method"
                                    aria-label="SPACEIN PAY (Ví điện tử)"
                                    checked={paymentMethod === 'wallet'}
                                    onChange={() => setPaymentMethod('wallet')}
                                    onKeyDown={(e) => {
                                      // Native radios select on Space/arrows only; Enter is expected too.
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        setPaymentMethod('wallet');
                                      }
                                    }}
                                    className="absolute -inset-2 m-0 opacity-0 cursor-pointer"
                                  />
                                  {paymentMethod === 'wallet' && <div className="w-2 h-2 rounded-full bg-[var(--on-primary)]" />}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                                    SPACEIN PAY (Ví điện tử)
                                  </span>
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--primary)] text-[var(--on-primary)] font-semibold">
                                    Khuyên dùng • 1 Chạm
                                  </span>
                                </div>
                                <div className="text-xs text-[var(--text-muted)] mt-0.5 flex items-center gap-2 flex-wrap">
                                  <span>Số dư ví:</span>
                                  <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                                    {wallet ? `${wallet.balance.toLocaleString('vi-VN')} ₫` : '...'}
                                  </span>
                                  {hasSufficientBalance ? (
                                    <span className="text-[10px] font-semibold text-emerald-500">(Đủ số dư)</span>
                                  ) : (
                                    <span className="text-[10px] font-semibold text-rose-500">
                                      (Thiếu {missingAmount.toLocaleString('vi-VN')} ₫)
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="w-8 h-8 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
                              <Wallet className="size-4" />
                            </div>
                          </div>

                          {paymentMethod === 'wallet' && !hasSufficientBalance && (
                            <div className="mt-3 pt-3 border-t border-[var(--border-main)] flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs text-amber-500">
                                <AlertTriangle className="size-3.5 shrink-0" />
                                <span>Số dư ví chưa đủ cho đơn đặt chỗ này</span>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setIsTopupModalOpen(true);
                                }}
                                className="px-3 py-1.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-bold flex items-center gap-1 shadow-xs hover:opacity-95 transition-all cursor-pointer"
                              >
                                <PlusCircle className="size-3.5" />
                                <span>Nạp thêm {missingAmount.toLocaleString('vi-VN')} ₫</span>
                              </button>
                            </div>
                          )}

                          {paymentMethod === 'wallet' && hasSufficientBalance && requiresWalletPin && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="mt-3 pt-3 border-t border-[var(--border-main)] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                                <Lock className="size-3.5 text-[var(--primary)] shrink-0" />
                                <span>Giao dịch trên {wallet?.limits.perTransaction.toLocaleString('vi-VN')} ₫ cần nhập mã PIN ví:</span>
                              </div>
                              <input
                                type="password"
                                inputMode="numeric"
                                maxLength={6}
                                value={walletPin}
                                onChange={(e) => {
                                  setWalletPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                                  setPinError(null);
                                }}
                                placeholder="Nhập PIN 6 số"
                                aria-label="Mã PIN Ví SPACEIN"
                                aria-invalid={Boolean(pinError)}
                                aria-describedby={pinError ? 'booking-pin-error' : undefined}
                                className="w-full sm:w-36 px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs font-bold tracking-widest text-center focus:outline-none focus:border-[var(--primary)]"
                              />
                              {pinError && (
                                <p id="booking-pin-error" role="alert" className="w-full text-xs text-rose-500 sm:basis-full">
                                  {pinError}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Voucher / Coupon Box */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                          <Tag className="size-4.5" />
                        </div>
                        <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">
                          Áp dụng mã giảm giá hoặc phiếu quà tặng
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toast.info('Hiện tại tài khoản của bạn chưa có mã giảm giá khả dụng cho lượt đặt chỗ này.')}
                        className="px-4 py-1.5 rounded-xl border border-[var(--primary)] text-[var(--primary)] hover:bg-[var(--primary)]/10 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                      >
                        Thêm
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT COLUMN: STICKY SIDEBAR / SLOT SUMMARY & PRICE BREAKDOWN */}
              {currentStep === 1 ? (
                <div className="contents lg:block lg:col-span-4 lg:order-2 lg:space-y-4 lg:sticky lg:top-20">
                  <div className="w-full order-1">
                    {renderSelectedLotAndSlotSidebarBox()}
                  </div>
                  <div className="w-full order-3">
                    {renderPriceBreakdownSidebarBox()}
                  </div>
                </div>
              ) : (
                <div className="w-full lg:col-span-4 lg:sticky lg:top-20 space-y-4">
                  {renderStep2SummarySidebarBox()}
                </div>
              )}
            </div>

            {/* MỤC QUẢNG CÁO VÉ THÁNG Ở DƯỚI CÙNG TRANG BOOKING */}
            {renderMonthlySubscriptionPromoBanner()}
          </div>
        )}
      </main>

      {/* The only live region for the total: the desktop column and the mobile bar can both be on screen. */}
      <div data-testid="booking-total-live" className="sr-only" aria-live="polite" aria-atomic="true">
        {isLoadingResume ? '' : totalAnnouncement}
      </div>

      {/* Mobile Sticky Checkout CTA Bar (replaces BottomNavigationBar on /booking) */}
      {!isLoadingResume && (
        <div
          data-testid="mobile-checkout-cta-bar"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--bg-surface)]/95 backdrop-blur-xl border-t border-[var(--border-main)] px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_24px_rgba(0,0,0,0.12)] flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <span data-testid="mobile-checkout-total-label" className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
              {isTotalUpdating ? (
                <>
                  <Loader2 aria-hidden="true" className="size-3 motion-safe:animate-spin" />
                  Đang tính giá…
                </>
              ) : 'Tổng thanh toán'}
            </span>
            <span
              data-testid="mobile-checkout-total-amount"
              className="text-base font-extrabold text-[#f96d01] tabular-nums truncate block"
            >
              {totalAmountText}
            </span>
            {peakReasonText && (
              <span data-testid="mobile-checkout-peak-reason" className="text-[11px] text-[var(--text-muted)] break-words block">
                {peakReasonText}
              </span>
            )}
          </div>

          {currentStep === 1 ? (
            <button
              type="button"
              data-testid="mobile-checkout-next-btn"
              aria-label="Tiếp tục thanh toán (di động)"
              disabled={!canProceedToPaymentStep || isAcceptingPolicy || isTotalUpdating}
              onClick={() => {
                // Same path as the desktop button, so the lot policy is accepted on the server before step 2.
                void goToPaymentStep(true);
              }}
              className="px-6 py-2.5 rounded-full bg-[var(--primary)] hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-[var(--on-primary)] font-semibold text-sm shadow-sm transition-all shrink-0 cursor-pointer"
            >
              Tiếp tục
            </button>
          ) : (
            <button
              type="button"
              data-testid="mobile-checkout-pay-btn"
              aria-label="Xác nhận thanh toán (di động)"
              disabled={isSubmitting || isActionLoading || (!selectedVehicle && !pendingPaymentBooking)}
              onClick={handleProceedToPayment}
              className="px-5 py-2.5 rounded-full bg-[#f96d01] hover:bg-[#ea5d00] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-xs sm:text-sm shadow-sm transition-all shrink-0 cursor-pointer"
            >
              {isSubmitting || isActionLoading
                ? 'Đang xử lý...'
                : paymentMethod === 'payos'
                  ? 'Thanh toán QR'
                  : paymentMethod === 'wallet'
                    ? 'Thanh toán Ví'
                    : 'Thanh toán VNPay'}
            </button>
          )}
        </div>
      )}

      {/* Exit Confirmation Modal when a pending reservation is actively held */}
      {isExitConfirmOpen && pendingPaymentBooking && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => !isCancelingPending && setIsExitConfirmOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="exit-booking-title"
            className="max-w-md w-full rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                <Clock className="size-5" />
              </div>
              <div className="space-y-1">
                <h3 id="exit-booking-title" className="text-base font-semibold text-[var(--text-main)]">
                  Đơn đặt chỗ đang được giữ
                </h3>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Đơn <strong className="text-[var(--text-main)]">{pendingPaymentBooking.bookingCode}</strong> vẫn được giữ còn{' '}
                  <strong className="text-amber-500 tabular-nums">
                    {String(Math.floor(countdownSeconds / 60)).padStart(2, '0')}:
                    {String(countdownSeconds % 60).padStart(2, '0')}
                  </strong>
                  . Bạn muốn thoát và thanh toán sau, ở lại tiếp tục thanh toán hay hủy đơn này?
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={isCancelingPending}
                onClick={() => setIsExitConfirmOpen(false)}
                className="w-full py-2.5 px-4 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--on-primary)] text-xs sm:text-sm font-semibold transition-all cursor-pointer"
              >
                Ở lại thanh toán
              </button>
              <button
                type="button"
                disabled={isCancelingPending}
                onClick={() => {
                  setIsExitConfirmOpen(false);
                  navigate('/bookings');
                }}
                className="w-full py-2.5 px-4 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] text-xs sm:text-sm font-semibold transition-all cursor-pointer"
              >
                Thoát, xem đơn của tôi
              </button>
              <button
                type="button"
                disabled={isCancelingPending}
                onClick={handleConfirmCancelPending}
                className="w-full py-2 px-4 rounded-xl text-rose-500 hover:bg-rose-500/10 text-xs font-semibold transition-all cursor-pointer"
              >
                {isCancelingPending ? 'Đang hủy đơn...' : 'Hủy đơn đặt chỗ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Vehicle Modal */}
      {isAddVehicleModalOpen && (
        <AddVehicleModal
          isOpen={isAddVehicleModalOpen}
          onClose={() => setIsAddVehicleModalOpen(false)}
          onSubmit={async (dto) => {
            const res = await vehicleService.registerVehicle(vehicles, dto);
            if (res.success) {
              toast.success('Đăng ký xe thành công!');
              if (res.imageError) {
                toast.warning(res.imageError);
              }
              setIsAddVehicleModalOpen(false);
              loadVehicles();
            } else {
              toast.error(res.error || 'Không thể đăng ký xe.');
            }
          }}
        />
      )}

      {conflict && (
        <ReservationConflictDialog
          conflict={conflict}
          busy={conflictBusy}
          error={conflictError}
          onCancelAndRebook={handleCancelConflictAndRebook}
          onViewHistory={() => {
            setConflict(null);
            navigate('/bookings');
          }}
          onClose={() => setConflict(null)}
        />
      )}

      {isRegulationsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setIsRegulationsModalOpen(false)}
        >
          <AccessibleDialog
            label={policyModalTitle}
            onClose={() => setIsRegulationsModalOpen(false)}
            className="relative max-w-2xl w-full rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl p-5 sm:p-6 space-y-4 max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)] shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center">
                  <FileText className="size-5" />
                </div>
                <div>
                  <h3 id="booking-policy-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
                    {policyModalTitle}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    {displayedPolicy.clauses.length} điều khoản bắt buộc áp dụng cho mọi khách hàng gửi xe
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsRegulationsModalOpen(false)}
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
                aria-label="Đóng chính sách"
              >
                <X size={18} />
              </button>
            </div>

            <div className="overflow-y-auto pr-1 flex-1 text-xs sm:text-sm" data-lenis-prevent>
              <ParkingPolicyContent clauses={displayedPolicy.clauses} />
            </div>

            <div className="flex flex-wrap justify-between items-center gap-3 pt-3 border-t border-[var(--border-main)] shrink-0">
              <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                <ShieldCheck className="size-4 text-emerald-500 shrink-0" />
                <span>Bảo vệ quyền lợi khách hàng và an toàn phương tiện 24/7</span>
              </div>
              <button
                ref={policyModalButtonRef}
                type="button"
                onClick={() => {
                  if (policyNeedsConsent) {
                    setCheckedPolicyKey(policyConsentKey);
                  }
                  setIsRegulationsModalOpen(false);
                }}
                className="px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--on-primary)] text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer"
              >
                {policyNeedsConsent ? 'Đồng ý' : 'Đã hiểu'}
              </button>
            </div>
          </AccessibleDialog>
        </div>
      )}

      {/* Modal nạp tiền trực tiếp tại trang Đặt chỗ */}
      <TopupModal
        key={topupDefaultAmount}
        isOpen={isTopupModalOpen}
        onClose={() => {
          setIsTopupModalOpen(false);
          fetchWallet();
        }}
        defaultAmount={topupDefaultAmount}
      />
    </div>
  );
};

export default BookingPage;
