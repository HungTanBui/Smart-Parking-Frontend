import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  CalendarClock,
  ChevronDown,
  FlaskConical,
  Lock,
  LogIn,
  LogOut,
  ScanFace,
  ShieldAlert,
  SkipForward,
} from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import UploadZone, { UploadZoneHandle } from '@/components/checkin/UploadZone';
import ImageResultPair from '@/components/checkin/ImageResultPair';
import VehicleInfoForm from '@/components/checkin/VehicleInfoForm';
import ActionBar from '@/components/checkin/ActionBar';
import { ConfirmDialog } from '@/components/admin/AdminUi';
import { BookingDetailModal } from '@/components/booking/BookingDetailModal';
import { ReservationLookupPanel } from '@/components/checkin/ReservationLookupPanel';
import { GateCameraSimulatorBar } from '@/components/checkin/GateCameraSimulatorBar';
import { WALK_IN, WalkInTicketDialog } from '@/components/checkin/WalkInTicket';
import { ExitCodeField, LostTicketDialog, needsExitCode } from '@/components/checkin/ExitCodeCheck';
import ClockDialog from '@/components/staff/shifts/ClockDialog';
import StaffShiftGateModal from '@/components/staff/shifts/StaffShiftGateModal';
import {
  describeShiftError,
  formatTime,
  pendingReviewReasons,
  vnToday,
} from '@/components/staff/shifts/shiftFormat';
import { BookingReservation } from '@/domain/entities/booking.entity';
import type { ShiftAssignment } from '@/domain/entities/shift.entity';
import {
  checkinService,
  CheckoutPaymentStatus,
  lotAccessErrorMessage,
  RecognitionResult,
  RecognitionState,
} from '@/services/api/checkin.service';
import { ShiftService } from '@/services/api/shift.service';
import { useUserStore } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import { SignalRService, StaffAssignmentNotification } from '@/services/realtime/signalr.service';
import { isStaffDemoBypassEnabled, setStaffDemoBypassEnabled } from '@/utils/staffDemoBypass';

const readDemoBypass = isStaffDemoBypassEnabled;
const writeDemoBypass = setStaffDemoBypassEnabled;

const isCheckedInShift = (shift: ShiftAssignment | null | undefined): boolean =>
  Boolean(
    shift &&
      (shift.phase === 'Working' ||
        shift.phase === 'MissingClockOut' ||
        (shift.attendance?.clockInAt && !shift.attendance?.clockOutAt)),
  );


const EMPTY_RESULT: RecognitionResult = {
  licensePlate: '',
  entryLicensePlate: '',
  confidence: 0,
  fullImageUrl: '',
  croppedPlateUrl: '',
  entryFullImageUrl: '',
  entryCroppedPlateUrl: '',
  checkInDate: '',
  checkInTime: '',
  assignedSlot: '',
  ticketType: 'Vãng lai',
  checkOutDate: '',
  checkOutTime: '',
  totalDuration: '',
  estimatedFee: 0,
  status: 'processing',
};

// Shown instead of invented sample data when recognition fails: the staff types the plate by hand.
function recognitionFailure(localUrl: string, errorMessage: string): RecognitionResult {
  return {
    ...EMPTY_RESULT,
    fullImageUrl: localUrl,
    croppedPlateUrl: localUrl,
    status: 'needs_review',
    errorMessage,
  };
}

async function urlToFile(url: string, fileName: string): Promise<File | null> {
  if (!url) return null;
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    return new File([blob], fileName, { type: blob.type || 'image/jpeg' });
  } catch {
    return null;
  }
}

function formatOtherLotMessage(plate: string, lotName?: string | null, slotCode?: string | null): string {
  const slotSuffix = slotCode ? ` (Ô ${slotCode})` : '';
  return lotName
    ? `Xe ${plate} hiện đang đỗ ở bãi khác: ${lotName}${slotSuffix}.`
    : `Xe ${plate} hiện đang đỗ ở bãi khác${slotSuffix}.`;
}

function normalizePlateKey(plate?: string | null): string {
  return (plate || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
}

const EARLY_ENTRY_GRACE_MINUTES = 15;

function parseBookingStartMs(booking: BookingReservation): number | null {
  if (booking.startTimeIso) {
    const parsed = Date.parse(booking.startTimeIso);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (booking.startDate && booking.startTime) {
    const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(booking.startDate.trim());
    const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(booking.startDate.trim());
    const hm = /^(\d{2}):(\d{2})/.exec(booking.startTime.trim());
    if ((dmy || ymd) && hm) {
      const yyyy = ymd ? ymd[1] : dmy![3];
      const mm = ymd ? ymd[2] : dmy![2];
      const dd = ymd ? ymd[3] : dmy![1];
      const parsed = Date.parse(`${yyyy}-${mm}-${dd}T${hm[1]}:${hm[2]}:00+07:00`);
      if (!Number.isNaN(parsed)) return parsed;
    }
  }
  return null;
}

function formatVnDateTimeLabel(ms: number): string {
  const d = new Date(ms);
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
  return `${time} ${date}`;
}

function isBookingTooEarlyForCheckIn(booking: BookingReservation, nowMs = Date.now()): string | null {
  const startMs = parseBookingStartMs(booking);
  if (startMs === null) return null;
  if (startMs - nowMs <= EARLY_ENTRY_GRACE_MINUTES * 60_000) return null;
  return `Đặt chỗ ${booking.bookingCode} bắt đầu lúc ${formatVnDateTimeLabel(startMs)}; xe chỉ được vào sớm tối đa ${EARLY_ENTRY_GRACE_MINUTES} phút.`;
}

function isTooEarlyCheckInData(data: Pick<RecognitionResult, 'bookingWarningCode' | 'bookingMessage'>): boolean {
  return (
    data.bookingWarningCode === 'TOO_EARLY' ||
    Boolean(data.bookingMessage && data.bookingMessage.toLowerCase().includes('chỉ được vào sớm'))
  );
}

function formatNowVnDateTime(): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return {
    date: `${part('day')}-${part('month')}-${part('year')}`,
    time: `${part('hour')}:${part('minute')}:${part('second')}`,
  };
}

export interface StaffCheckInOutPageProps {
  initialCheckInState?: RecognitionState;
  initialCheckInData?: RecognitionResult;
  initialCheckOutState?: RecognitionState;
  initialCheckOutData?: RecognitionResult;
  initialActivePlates?: Set<string>;
}

export const StaffCheckInOutPage: React.FC<StaffCheckInOutPageProps> = ({
  initialCheckInState = 'empty',
  initialCheckInData = EMPTY_RESULT,
  initialCheckOutState = 'empty',
  initialCheckOutData = EMPTY_RESULT,
  initialActivePlates = new Set(),
}) => {
  const uploadZoneInRef = useRef<UploadZoneHandle>(null);
  const uploadZoneOutRef = useRef<UploadZoneHandle>(null);
  const laneCheckInRef = useRef<HTMLElement>(null);
  const laneCheckOutRef = useRef<HTMLElement>(null);

  const { isLoggedIn, role, userId, assignedLots, fetchProfile, fetchAssignedLots } = useUserStore();
  const { activeLotId, setActiveLot } = useParkingLotStore();

  const isGateSimulatorEnabled = import.meta.env.PROD
    ? import.meta.env.VITE_ENABLE_GATE_SIMULATOR === 'true'
    : import.meta.env.VITE_ENABLE_GATE_SIMULATOR !== 'false';

  const isStaff = role === 'staff';
  const effectiveLotId = (isStaff ? (activeLotId || assignedLots[0]?.id) : activeLotId) || undefined;
  const isStaffWithoutLot = isStaff && (!assignedLots || assignedLots.length === 0);
  const currentLot = assignedLots.find((l) => l.id === effectiveLotId) || assignedLots[0];
  const shouldEnforceShiftGate = isLoggedIn && isStaff && !isStaffWithoutLot;

  const [demoBypassed, setDemoBypassed] = useState<boolean>(() => readDemoBypass());
  const [gateModalDismissed, setGateModalDismissed] = useState(false);
  const [shiftGateTick, setShiftGateTick] = useState(0);
  const [clockInTarget, setClockInTarget] = useState<ShiftAssignment | null>(null);
  const [shiftGateState, setShiftGateState] = useState<{
    checkedKey: string | null;
    currentShift: ShiftAssignment | null;
    todayShifts: ShiftAssignment[];
    error: string | null;
  }>({
    checkedKey: null,
    currentShift: null,
    todayShifts: [],
    error: null,
  });

  const gateKey = shouldEnforceShiftGate && !demoBypassed ? `${userId ?? 'staff'}:${shiftGateTick}` : null;
  const shiftGateLoading = gateKey !== null && shiftGateState.checkedKey !== gateKey;
  const hasCheckedInShift =
    shiftGateState.checkedKey !== null &&
    (gateKey === null || shiftGateState.checkedKey === gateKey) &&
    (isCheckedInShift(shiftGateState.currentShift) || shiftGateState.todayShifts.some(isCheckedInShift));
  const isShiftGateBlocked = shouldEnforceShiftGate && !demoBypassed && !hasCheckedInShift;
  const isGateModalOpen = isShiftGateBlocked && !gateModalDismissed && !clockInTarget;
  const openGateShift =
    shiftGateState.currentShift?.phase === 'Open'
      ? shiftGateState.currentShift
      : shiftGateState.todayShifts.find((s) => s.phase === 'Open') ?? null;

  useEffect(() => {
    if (!gateKey) return;
    let cancelled = false;
    const today = vnToday();

    Promise.all([ShiftService.getCurrentShift(), ShiftService.getMyShifts(today, today)])
      .then(([currentShift, todayShifts]) => {
        if (cancelled) return;
        setShiftGateState({
          checkedKey: gateKey,
          currentShift,
          todayShifts,
          error: null,
        });
      })
      .catch((error) => {
        if (cancelled) return;
        setShiftGateState({
          checkedKey: gateKey,
          currentShift: null,
          todayShifts: [],
          error: describeShiftError(error, 'Không tải được trạng thái ca làm hôm nay.').message,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [gateKey]);

  const handleDemoBypass = () => {
    writeDemoBypass(true);
    setDemoBypassed(true);
    setGateModalDismissed(false);
    toast.info('Đã bỏ qua kiểm tra check-in ca làm (Chế độ Demo).');
  };

  const handleReenableShiftGate = () => {
    writeDemoBypass(false);
    setDemoBypassed(false);
    setGateModalDismissed(false);
    setShiftGateTick((tick) => tick + 1);
  };

  const handleGateClockInDone = (result: ShiftAssignment) => {
    const reasons = pendingReviewReasons(result, 'clockIn');
    const base = `Đã vào ca lúc ${formatTime(result.attendance?.clockInAt)}.`;
    const message =
      result.attendance?.reviewStatus === 'PendingReview'
        ? `${base} Chờ quản lý duyệt${reasons.length > 0 ? ` (${reasons.join('; ')})` : ''}.`
        : `${base} Bạn có thể bắt đầu soát vé.`;
    toast.success(message);
    setClockInTarget(null);
    setShiftGateState((prev) => ({
      ...prev,
      checkedKey: gateKey ?? prev.checkedKey,
      currentShift: result,
      todayShifts: prev.todayShifts.some((s) => s.id === result.id)
        ? prev.todayShifts.map((s) => (s.id === result.id ? result : s))
        : [result, ...prev.todayShifts],
      error: null,
    }));
  };

  const [isLotMenuOpen, setIsLotMenuOpen] = useState(false);
  const lotMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (lotMenuRef.current && !lotMenuRef.current.contains(e.target as Node)) {
        setIsLotMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // State độc lập cho LÀN VÀO (Check-in) - Mặc định 'empty' chờ xe đến
  const [checkInState, setCheckInState] = useState<RecognitionState>(initialCheckInState);
  const [checkInData, setCheckInData] = useState<RecognitionResult>(initialCheckInData);
  const [checkInFile, setCheckInFile] = useState<string | null>(null);
  const [checkInRawFile, setCheckInRawFile] = useState<File | null>(null);
  const [submittingIn, setSubmittingIn] = useState(false);
  const [earlyBookingConfirmOpen, setEarlyBookingConfirmOpen] = useState(false);
  const [earlyBookingPreview, setEarlyBookingPreview] = useState<BookingReservation | null>(null);
  const [earlyBookingDetailTarget, setEarlyBookingDetailTarget] = useState<{
    reservationId?: string;
    booking?: BookingReservation | null;
  } | null>(null);

  // State độc lập cho LÀN RA (Check-out) - Mặc định 'empty' chờ xe đến
  const [checkOutState, setCheckOutState] = useState<RecognitionState>(initialCheckOutState);
  const [checkOutData, setCheckOutData] = useState<RecognitionResult>(initialCheckOutData);
  const [checkOutFile, setCheckOutFile] = useState<string | null>(null);
  const [checkOutRawFile, setCheckOutRawFile] = useState<File | null>(null);
  const [submittingOut, setSubmittingOut] = useState(false);
  const [checkoutPayment, setCheckoutPayment] = useState<{ id: string; fee: number | null; status?: CheckoutPaymentStatus } | null>(null);
  const [plateMismatchPrompt, setPlateMismatchPrompt] = useState(false);
  // US-5.5: số vé / mã vé tháng khách đưa ở làn ra, tìm trực tiếp bằng số vé và hộp thoại Khách mất vé.
  const [exitCode, setExitCode] = useState('');
  const [lookingUpTicket, setLookingUpTicket] = useState(false);
  const [ticketLookupError, setTicketLookupError] = useState<string | null>(null);
  const [lostTicketOpen, setLostTicketOpen] = useState(false);
  const [lostTicketError, setLostTicketError] = useState<string | null>(null);
  // Giữ lý do mất vé và mã ảnh giấy tờ khi phải xác nhận thêm biển số không khớp.
  const lostTicketReasonRef = useRef<string | undefined>(undefined);
  const lostTicketDocumentIdsRef = useRef<string[] | undefined>(undefined);
  // Bumped after a confirmed check-in; the effect below then moves focus to the lane's first control.
  const [laneResetTick, setLaneResetTick] = useState(0);
  const lookupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ticketLookupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const checkoutRequestRef = useRef(0);
  const lotGenerationRef = useRef(0);
  const checkInLookupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestCheckInPlateRef = useRef<string>('');

  useEffect(() => {
    return () => {
      if (lookupTimerRef.current) clearTimeout(lookupTimerRef.current);
      if (ticketLookupTimerRef.current) clearTimeout(ticketLookupTimerRef.current);
      if (checkInLookupTimerRef.current) clearTimeout(checkInLookupTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (checkoutPayment?.status !== 'Pending') return;
    const id = checkoutPayment.id;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      const detail = await checkinService.getSessionDetail(id).catch(() => null);
      if (cancelled) return;
      if (detail && detail.checkoutPaymentStatus !== 'Pending' && !detail.feePendingReconciliation) {
        setCheckoutPayment({ id, fee: detail.totalFeeVnd, status: detail.checkoutPaymentStatus });
      } else {
        timer = setTimeout(refresh, 3_000);
      }
    };
    timer = setTimeout(refresh, 2_000);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [checkoutPayment]);

  const clearCheckOutLane = useCallback(() => {
    setCheckoutPayment(null);
    checkoutRequestRef.current += 1;
    if (lookupTimerRef.current) clearTimeout(lookupTimerRef.current);
    if (ticketLookupTimerRef.current) clearTimeout(ticketLookupTimerRef.current);
    setCheckOutState('empty');
    setCheckOutFile(null);
    setCheckOutRawFile(null);
    setCheckOutData(EMPTY_RESULT);
    setExitCode('');
    setLookingUpTicket(false);
    setTicketLookupError(null);
    setLostTicketOpen(false);
    setLostTicketError(null);
    lostTicketReasonRef.current = undefined;
    lostTicketDocumentIdsRef.current = undefined;
  }, []);

  const clearCheckInLane = () => {
    if (checkInLookupTimerRef.current) clearTimeout(checkInLookupTimerRef.current);
    latestCheckInPlateRef.current = '';
    setAutoCreatedSession(null);
    setCheckInAlreadyInLot(false);
    setEarlyBookingConfirmOpen(false);
    setEarlyBookingPreview(null);
    setEarlyBookingDetailTarget(null);
    setCheckInState('empty');
    setCheckInFile(null);
    setCheckInRawFile(null);
    setCheckInData(EMPTY_RESULT);
  };

  useEffect(() => {
    if (laneResetTick === 0) return;
    // The focused confirm button is unmounted by the reset; without this focus falls to <body>.
    laneCheckInRef.current?.querySelector<HTMLElement>('[role="button"],button,input:not([type="file"])')?.focus();
  }, [laneResetTick]);

  // Danh sách các xe đang ở trong bãi (để tự động đổi trạng thái thành "Đã ở trong bãi")
  const [activePlatesInLot, setActivePlatesInLot] = useState<Set<string>>(
    () => new Set(Array.from(initialActivePlates, normalizePlateKey).filter(Boolean))
  );
  const [checkInAlreadyInLot, setCheckInAlreadyInLot] = useState(false);
  const [autoCreatedSession, setAutoCreatedSession] = useState<{ sessionId: string; plate: string } | null>(null);
  // US-5.5: hộp thoại xuất/in vé vãng lai sau khi check-in.
  const [ticketDialog, setTicketDialog] = useState<{ sessionId: string; onlyWalkIn: boolean } | null>(null);
  const issueWalkInTicket = (sessionId: string) => {
    setTicketDialog({ sessionId, onlyWalkIn: true });
  };
  const [simulatorRefreshTick, setSimulatorRefreshTick] = useState(0);

  // Lưu lại phiên vừa check-in thành công trên trình duyệt để phòng trường hợp tra cứu nhanh
  const lastConfirmedEntryRef = useRef<{
    lotId: string;
    plate: string;
    fullImageUrl: string;
    croppedPlateUrl: string;
  } | null>(null);

  const resetLanesAndLotCache = useCallback(() => {
    lotGenerationRef.current += 1;
    if (checkInLookupTimerRef.current) clearTimeout(checkInLookupTimerRef.current);
    latestCheckInPlateRef.current = '';
    lastConfirmedEntryRef.current = null;
    setActivePlatesInLot(new Set());
    setAutoCreatedSession(null);
    setCheckInAlreadyInLot(false);
    setEarlyBookingConfirmOpen(false);
    setEarlyBookingPreview(null);
    setEarlyBookingDetailTarget(null);
    setPlateMismatchPrompt(false);
    setCheckInState('empty');
    setCheckInFile(null);
    setCheckInRawFile(null);
    setCheckInData(EMPTY_RESULT);
    clearCheckOutLane();
  }, [clearCheckOutLane]);

  // Lắng nghe sự kiện điều chuyển nhân viên Real-time (SignalR Live Transfer)
  useEffect(() => {
    if (!userId) return;

    SignalRService.joinStaffGroup(userId);

    const unsub = SignalRService.onStaffAssignmentChanged((notification: StaffAssignmentNotification) => {
      if (notification.staffUserId.toLowerCase() === userId.toLowerCase()) {
        toast.info(`Điều chuyển phân công: Bạn vừa được chuyển sang bãi đỗ '${notification.lotName}'`, {
          duration: 6000,
        });

        setActiveLot({
          id: notification.parkingLotId,
          name: notification.lotName,
          code: notification.lotCode,
        });

        fetchProfile();
        fetchAssignedLots();
        resetLanesAndLotCache();
      }
    });

    return () => {
      unsub();
      SignalRService.leaveStaffGroup(userId);
    };
  }, [userId, setActiveLot, fetchProfile, fetchAssignedLots, resetLanesAndLotCache]);

  // Reset dữ liệu 2 làn và cache theo bãi khi bãi trực thay đổi
  const prevLotIdRef = useRef<string | undefined>(effectiveLotId);
  useEffect(() => {
    if (prevLotIdRef.current && prevLotIdRef.current !== effectiveLotId) {
      resetLanesAndLotCache();
    }
    prevLotIdRef.current = effectiveLotId;
  }, [effectiveLotId, resetLanesAndLotCache]);

  // Tự động kiểm tra xe vào xem đã tồn tại phiên đang đỗ trong bãi hay chưa
  useEffect(() => {
    const plate = checkInData.licensePlate?.trim();
    if (!plate || checkInState === 'empty' || checkInState === 'processing') {
      setCheckInAlreadyInLot(false);
      return;
    }

    const normalizedPlate = normalizePlateKey(plate);
    // US-5.5: If this scan just auto-created a walk-in session, do not flag it as "Đã ở trong bãi".
    if (autoCreatedSession && normalizePlateKey(autoCreatedSession.plate) === normalizedPlate) {
      setCheckInAlreadyInLot(false);
      return;
    }

    let isMounted = true;
    const capturedGen = lotGenerationRef.current;
    const capturedLotId = effectiveLotId || '';
    const checkLot = async () => {
      try {
        const active = await checkinService.lookupActiveSessionByPlate(
          plate,
          effectiveLotId,
          { throwOnError: true }
        );
        if (!isMounted || capturedGen !== lotGenerationRef.current) return;
        if (active) {
          setCheckInAlreadyInLot(true);
          return;
        }
        // Backend confirmed 404 (no active session in lot): evict any stale local cache so car can re-enter immediately.
        setCheckInAlreadyInLot(false);
        if (
          lastConfirmedEntryRef.current &&
          normalizePlateKey(lastConfirmedEntryRef.current.plate) === normalizedPlate
        ) {
          lastConfirmedEntryRef.current = null;
        }
        setActivePlatesInLot((prev) => {
          if (!prev.has(normalizedPlate) && !prev.has(plate.toUpperCase())) {
            return prev;
          }
          const next = new Set(prev);
          next.delete(normalizedPlate);
          next.delete(plate.toUpperCase());
          return next;
        });
      } catch {
        if (!isMounted || capturedGen !== lotGenerationRef.current) return;
        // Fallback to lot-scoped local cache only on transient lookup failure (network/5xx), never overriding a 404.
        const inLocal =
          (lastConfirmedEntryRef.current?.lotId === capturedLotId &&
            normalizePlateKey(lastConfirmedEntryRef.current?.plate) === normalizedPlate) ||
          activePlatesInLot.has(normalizedPlate) ||
          activePlatesInLot.has(plate.toUpperCase());
        setCheckInAlreadyInLot(inLocal);
      }
    };

    const timer = setTimeout(checkLot, 200);
    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [checkInData.licensePlate, checkInState, activePlatesInLot, effectiveLotId, autoCreatedSession]);


  // Upload ảnh Làn Vào -> [POST /api/v1/sessions/recognize]
  const handleUploadCheckIn = async (file: File) => {
    const capturedGen = lotGenerationRef.current;
    const localUrl = URL.createObjectURL(file);
    setCheckInFile(file.name);
    setCheckInRawFile(file);
    setAutoCreatedSession(null);
    setCheckInAlreadyInLot(false);
    setEarlyBookingPreview(null);
    setCheckInState('processing');
    setCheckInData({
      ...EMPTY_RESULT,
      fullImageUrl: localUrl,
      croppedPlateUrl: localUrl,
    });

    try {
      const res = await checkinService.recognizeVehiclePlate(file, 'checkin', effectiveLotId);
      if (capturedGen !== lotGenerationRef.current) return;
      const isTooEarlyBooking = isTooEarlyCheckInData(res);
      const resolvedTicketType =
        res.ticketType ||
        (isTooEarlyBooking
          ? (res.bookingMessage?.toLowerCase().startsWith('vé tháng') ? 'Vé tháng' : 'Đặt trước')
          : 'Vãng lai');
      latestCheckInPlateRef.current = res.licensePlate?.trim() || '';
      setCheckInData({
        ...res,
        ticketType: resolvedTicketType,
        fullImageUrl: localUrl,
        croppedPlateUrl: res.croppedPlateUrl || localUrl,
      });
      if (res.bookingMessage?.trim() && resolvedTicketType === 'Vãng lai') {
        toast.warning(res.bookingMessage, { id: 'checkin-booking-reason', duration: 8000 });
      }

      const isWalkInAutoCreated = Boolean(res.barrierOpened && res.sessionId && resolvedTicketType === 'Vãng lai');
      if (isWalkInAutoCreated && res.licensePlate) {
        const normPlate = normalizePlateKey(res.licensePlate);
        setAutoCreatedSession({ sessionId: res.sessionId!, plate: normPlate });
        issueWalkInTicket(res.sessionId!);
        setActivePlatesInLot((prev) => new Set(prev).add(normPlate));
        setSimulatorRefreshTick((t) => t + 1);
      }

      const isLowConfidence = res.confidence > 0
        ? res.confidence < 80
        : !res.autoAccepted && res.status !== 'valid';

      if (!res.licensePlate) {
        setCheckInState('error');
        toast.warning(
          res.errorMessage ||
          'Chưa đọc rõ biển số tự động, vui lòng kiểm tra hoặc nhập biển số.'
        );
      } else if (res.isParkedInOtherLot) {
        setCheckInState(isLowConfidence ? 'low_confidence' : 'success');
        toast.error(
          res.errorMessage || formatOtherLotMessage(res.licensePlate, res.activeLotName),
          { duration: 6000 }
        );
      } else if (isTooEarlyBooking) {
        setCheckInState('low_confidence');
        toast.warning('Xe chưa đến giờ booking', {
          description: res.bookingMessage || 'Xe này đến quá sớm so với giờ đặt chỗ.',
          duration: 6000,
        });
      } else if (res.barrierOpened === true) {
        setCheckInState('success');
        if (res.errorMessage) {
          toast.warning(res.errorMessage);
        } else {
          toast.success(res.barrierMessage || 'Đã mở barrier', {
            description: `Xe ${res.licensePlate} được phép vào bãi.`,
          });
        }
      } else if (isLowConfidence) {
        setCheckInState('low_confidence');
        toast.warning(
          res.errorMessage || 'Độ tin cậy thấp, vui lòng kiểm tra lại biển số.'
        );
      } else {
        setCheckInState('success');
        if (res.errorMessage) {
          toast.warning(res.errorMessage);
        } else if (res.barrierOpened === false && res.barrierMessage) {
          toast.info(res.barrierMessage, {
            description: `Xe ${res.licensePlate}${res.assignedSlot ? ` (Ô ${res.assignedSlot})` : ''}`,
          });
        } else if (resolvedTicketType === 'Đặt trước' || resolvedTicketType === 'Vé tháng') {
          const ticketLabel = resolvedTicketType === 'Đặt trước' ? 'đặt trước' : 'vé tháng';
          toast.success(
            `Đã nhận diện xe ${ticketLabel}: ${res.licensePlate}${res.assignedSlot ? ` (Ô ${res.assignedSlot})` : ''}`
          );
        } else {
          toast.success(`Đã nhận diện xe vào: ${res.licensePlate}`);
        }
      }
    } catch (err) {
      if (capturedGen !== lotGenerationRef.current) return;
      const lotMessage = lotAccessErrorMessage(err);
      if (lotMessage) {
        setCheckInState('empty');
        setCheckInFile(null);
        setCheckInRawFile(null);
        setCheckInData(EMPTY_RESULT);
        toast.error(lotMessage);
        return;
      }
      setCheckInState('error');
      setCheckInData(recognitionFailure(localUrl, 'Không nhận diện được biển số xe vào.'));
      toast.error('Không nhận diện được biển số xe vào. Vui lòng nhập biển số bằng tay hoặc thử lại.');
    }
  };

  // Xử lý lại ảnh Làn Vào hiện tại
  const handleReprocessCheckIn = async () => {
    if (checkInRawFile) {
      await handleUploadCheckIn(checkInRawFile);
      return;
    }
    const file = await urlToFile(
      checkInData.fullImageUrl,
      checkInFile || 'cam-vao.jpg'
    );
    if (file) {
      await handleUploadCheckIn(file);
    }
  };

  // Upload ảnh Làn Ra -> [POST /api/v1/sessions/recognize]
  // Chỉ hiện ảnh ở phần xe vào nếu phiên xe vào thật sự có tồn tại trong hệ thống
  const handleUploadCheckOut = async (file: File) => {
    setCheckoutPayment(null);
    if (lookupTimerRef.current) clearTimeout(lookupTimerRef.current);
    if (ticketLookupTimerRef.current) clearTimeout(ticketLookupTimerRef.current);
    const requestId = ++checkoutRequestRef.current;
    const capturedGen = lotGenerationRef.current;
    const localUrl = URL.createObjectURL(file);
    setCheckOutFile(file.name);
    setCheckOutRawFile(file);
    setTicketLookupError(null);
    setCheckOutState('processing');
    setCheckOutData({
      ...EMPTY_RESULT,
      fullImageUrl: localUrl,
      croppedPlateUrl: localUrl,
      entryFullImageUrl: '',
      entryCroppedPlateUrl: '',
    });

    try {
      const res = await checkinService.recognizeVehiclePlate(file, 'checkout', effectiveLotId);
      if (requestId !== checkoutRequestRef.current || capturedGen !== lotGenerationRef.current) return;

      setCheckOutData({
        ...res,
        fullImageUrl: localUrl,
        croppedPlateUrl: res.croppedPlateUrl || localUrl,
        // Chỉ giữ ảnh xe vào khi thật sự có dữ liệu trả về từ phiên đã lưu
        entryFullImageUrl: res.entryFullImageUrl || '',
        entryCroppedPlateUrl: res.entryCroppedPlateUrl || '',
      });

      const isOutLowConfidence = res.confidence > 0
        ? res.confidence < 80
        : !res.autoAccepted && res.status !== 'valid';

      if (!res.licensePlate) {
        setCheckOutState('error');
        toast.warning(
          res.errorMessage ||
          'Chưa nhận diện được biển số xe ra, vui lòng nhập biển số để đối chiếu.'
        );
      } else if (res.isParkedInOtherLot) {
        setCheckOutState('low_confidence');
        toast.error(
          res.errorMessage || formatOtherLotMessage(res.licensePlate, res.activeLotName),
          { duration: 6000 }
        );
      } else if (!res.entryFullImageUrl) {
        setCheckOutState('low_confidence');
        toast.warning(
          res.errorMessage ||
          `Không tìm thấy dữ liệu xe vào trong bãi cho biển số ${res.licensePlate}.`
        );
      } else if (isOutLowConfidence) {
        setCheckOutState('low_confidence');
        toast.warning(
          res.errorMessage || 'Cần kiểm tra đối chiếu biển số xe ra.'
        );
      } else {
        setCheckOutState('success');
        toast.success(`Đã đối chiếu khớp biển số xe ra: ${res.licensePlate}`);
      }
    } catch (err) {
      if (requestId !== checkoutRequestRef.current || capturedGen !== lotGenerationRef.current) return;
      const lotMessage = lotAccessErrorMessage(err);
      if (lotMessage) {
        clearCheckOutLane();
        toast.error(lotMessage);
        return;
      }
      setCheckOutState('error');
      setCheckOutData(recognitionFailure(localUrl, 'Không nhận diện được biển số xe ra.'));
      toast.error('Không nhận diện được biển số xe ra. Vui lòng nhập biển số bằng tay hoặc thử lại.');
    }
  };

  // Xử lý lại ảnh Làn Ra hiện tại
  const handleReprocessCheckOut = async () => {
    if (checkOutRawFile) {
      await handleUploadCheckOut(checkOutRawFile);
      return;
    }
    const file = await urlToFile(
      checkOutData.fullImageUrl,
      checkOutFile || 'cam-ra.jpg'
    );
    if (file) {
      await handleUploadCheckOut(file);
    }
  };

  // Khi nhân viên sửa biển số ở Làn Ra -> tự động tra cứu xem xe đó có thật sự tồn tại trong bãi không
  const handleCheckOutFormChange = (patch: Partial<RecognitionResult>) => {
    const plate = (patch.licensePlate ?? patch.entryLicensePlate)?.trim();
    if (plate === undefined) {
      setCheckOutData((curr) => ({ ...curr, ...patch }));
      return;
    }

    if (patch.licensePlate !== undefined) {
      setTicketLookupError(null);
      if (ticketLookupTimerRef.current) clearTimeout(ticketLookupTimerRef.current);
    }
    setCheckoutPayment(null);
    const becomingActive = checkOutState === 'empty' && Boolean(plate);
    const nowVn = becomingActive ? formatNowVnDateTime() : null;
    if (becomingActive) {
      setCheckOutState('low_confidence');
    }

    if (lookupTimerRef.current) clearTimeout(lookupTimerRef.current);
    const requestId = ++checkoutRequestRef.current;
    setCheckOutData((curr) => ({
      ...curr,
      ...patch,
      ...(nowVn
        ? {
            checkOutDate: curr.checkOutDate && curr.checkOutDate !== '--' ? curr.checkOutDate : nowVn.date,
            checkOutTime: curr.checkOutTime && curr.checkOutTime !== '--:--:--' ? curr.checkOutTime : nowVn.time,
          }
        : {}),
      sessionId: undefined,
      reservationId: undefined,
      ticketType: undefined,
      entryFullImageUrl: '',
      entryCroppedPlateUrl: '',
      checkInDate: '--',
      checkInTime: '--:--:--',
      assignedSlot: '--',
      totalDuration: '--',
      estimatedFee: 0,
      autoPayEligible: undefined,
      feeUnavailable: false,
      isParkedInOtherLot: false,
      penaltySurchargeVnd: undefined,
      penaltyStartUtc: null,
    }));

    if (plate.length < 5) return;
    const capturedGen = lotGenerationRef.current;
    lookupTimerRef.current = setTimeout(async () => {
      const found = await checkinService.lookupActiveSessionByPlate(plate, effectiveLotId);
      if (!found || requestId !== checkoutRequestRef.current || capturedGen !== lotGenerationRef.current) return;
      setCheckOutData((curr) => ({
        ...curr,
        sessionId: found.id,
        reservationId: found.reservationId,
        ticketType: found.ticketType,
        entryLicensePlate: found.entryLicensePlate,
        entryFullImageUrl: found.entryFullImageUrl,
        entryCroppedPlateUrl: found.entryCroppedPlateUrl,
        checkInDate: found.checkInDate,
        checkInTime: found.checkInTime,
        assignedSlot: found.assignedSlotCode,
        totalDuration: found.totalDuration,
        penaltySurchargeVnd: found.penaltySurchargeVnd ?? undefined,
        penaltyStartUtc: found.penaltyStartUtc ?? null,
        // Active lookup has no amount due. Use the checkout result when there is no recognition quote.
        feeUnavailable: true,
      }));
    }, 350);
  };

  const hasVehicleInCheckOut = Boolean(
    checkOutData.sessionId ||
    checkOutData.entryLicensePlate.trim() ||
    checkOutData.licensePlate.trim()
  );

  // US-5.5: Tra cứu trực tiếp tại Làn Ra bằng số vé (6 ký tự cuối hoặc cả mã SES-...)
  const handleLookupCheckOutByTicket = async (overrideCode?: string) => {
    if (ticketLookupTimerRef.current) clearTimeout(ticketLookupTimerRef.current);
    const code = (overrideCode ?? exitCode).trim();
    if (!code) return;
    if (!effectiveLotId) {
      setTicketLookupError('Chưa chọn bãi đỗ đang trực.');
      return;
    }

    setCheckoutPayment(null);
    if (lookupTimerRef.current) clearTimeout(lookupTimerRef.current);
    const requestId = ++checkoutRequestRef.current;
    const capturedGen = lotGenerationRef.current;
    setLookingUpTicket(true);
    setTicketLookupError(null);

    try {
      const found = await checkinService.lookupActiveSessionByTicket(code, effectiveLotId);
      if (requestId !== checkoutRequestRef.current || capturedGen !== lotGenerationRef.current) return;
      if (!found) {
        setTicketLookupError('Không có xe nào đang gửi với số vé này. Kiểm tra lại số vé, hoặc gõ đủ cả mã SES-...');
        return;
      }

      const nowVn = formatNowVnDateTime();
      if (checkOutState === 'empty' || checkOutState === 'error') {
        setCheckOutState('low_confidence');
      }
      setCheckOutData((curr) => ({
        ...curr,
        sessionId: found.id,
        reservationId: found.reservationId,
        ticketType: found.ticketType || WALK_IN,
        licensePlate: found.entryLicensePlate,
        entryLicensePlate: found.entryLicensePlate,
        entryFullImageUrl: found.entryFullImageUrl,
        entryCroppedPlateUrl: found.entryCroppedPlateUrl,
        checkInDate: found.checkInDate,
        checkInTime: found.checkInTime,
        checkOutDate: curr.checkOutDate && curr.checkOutDate !== '--' ? curr.checkOutDate : nowVn.date,
        checkOutTime: curr.checkOutTime && curr.checkOutTime !== '--:--:--' ? curr.checkOutTime : nowVn.time,
        assignedSlot: found.assignedSlotCode,
        totalDuration: found.totalDuration,
        penaltySurchargeVnd: found.penaltySurchargeVnd ?? undefined,
        penaltyStartUtc: found.penaltyStartUtc ?? null,
        feeUnavailable: true,
        autoPayEligible: undefined,
        isParkedInOtherLot: false,
        status: 'needs_review',
      }));
      if (found.sessionCode) {
        setExitCode(found.sessionCode);
      }
      toast.info(`Đã tìm thấy xe ${found.entryLicensePlate} (${found.assignedSlotCode ? `Ô ${found.assignedSlotCode}` : 'Bị phạt · Chưa gán ô'}). Đối chiếu biển số thật của xe trước khi xác nhận.`);
    } catch (err) {
      if (requestId !== checkoutRequestRef.current || capturedGen !== lotGenerationRef.current) return;
      setTicketLookupError(
        err instanceof Error && err.message ? err.message : 'Không tìm được xe theo số vé.'
      );
    } finally {
      if (requestId === checkoutRequestRef.current && capturedGen === lotGenerationRef.current) {
        setLookingUpTicket(false);
      }
    }
  };

  const handleExitCodeChange = (val: string) => {
    setExitCode(val);
    setTicketLookupError(null);
    if (ticketLookupTimerRef.current) clearTimeout(ticketLookupTimerRef.current);

    if (hasVehicleInCheckOut || checkOutState === 'processing') return;
    const trimmed = val.trim();
    if (trimmed.length < 6 || !effectiveLotId) return;

    ticketLookupTimerRef.current = setTimeout(() => {
      void handleLookupCheckOutByTicket(trimmed);
    }, 300);
  };

  // Khi nhân viên sửa biển số ở Làn Vào -> tự động tra cứu xem xe có Booking / Vé tháng đang hiệu lực không
  const handleCheckInFormChange = (patch: Partial<RecognitionResult>) => {
    if (patch.licensePlate !== undefined) {
      setEarlyBookingPreview(null);
    }
    const clearOtherLot = patch.licensePlate !== undefined
      ? {
          isParkedInOtherLot: undefined,
          activeLotName: undefined,
          bookingWarningCode: undefined,
          bookingMessage: undefined,
        }
      : {};
    const hasDirectEntry = Boolean(patch.licensePlate?.trim() || patch.assignedSlot?.trim());
    const becomingActive = checkInState === 'empty' && hasDirectEntry;
    const nowVn = becomingActive ? formatNowVnDateTime() : null;
    if (becomingActive) {
      setCheckInState('low_confidence');
    }
    setCheckInData((prev) => ({
      ...prev,
      ...patch,
      ...clearOtherLot,
      ...(nowVn
        ? {
            checkInDate: prev.checkInDate && prev.checkInDate !== '--' ? prev.checkInDate : nowVn.date,
            checkInTime: prev.checkInTime && prev.checkInTime !== '--:--:--' ? prev.checkInTime : nowVn.time,
            ticketType: prev.ticketType || WALK_IN,
          }
        : {}),
    }));
    if (patch.licensePlate === undefined) return;

    if (checkInLookupTimerRef.current) clearTimeout(checkInLookupTimerRef.current);
    const trimmed = patch.licensePlate.trim();
    latestCheckInPlateRef.current = trimmed;
    if (trimmed.length < 5) {
      setCheckInData((curr) => ({
        ...curr,
        ticketType: 'Vãng lai',
        reservationId: undefined,
        bookingWarningCode: undefined,
        bookingMessage: undefined,
      }));
      return;
    }
    if (!effectiveLotId || typeof checkinService.lookupBookingForCheckIn !== 'function') {
      return;
    }

    const capturedGen = lotGenerationRef.current;
    checkInLookupTimerRef.current = setTimeout(async () => {
      const lookup = await checkinService.lookupBookingForCheckIn(trimmed, effectiveLotId);
      if (!lookup || capturedGen !== lotGenerationRef.current || latestCheckInPlateRef.current !== trimmed) return;

      if (lookup.isParkedInOtherLot) {
        setCheckInData((curr) => ({
          ...curr,
          isParkedInOtherLot: true,
          activeLotName: lookup.activeLotName || undefined,
          ticketType: 'Vãng lai',
          reservationId: undefined,
          bookingWarningCode: undefined,
          bookingMessage: undefined,
        }));
        toast.error(
          formatOtherLotMessage(trimmed, lookup.activeLotName, lookup.activeSlotCode),
          { duration: 6000 }
        );
      } else if (lookup.hasActiveBooking) {
        setCheckInData((curr) => ({
          ...curr,
          ticketType: lookup.ticketType || 'Đặt trước',
          assignedSlot: lookup.slotCode || curr.assignedSlot,
          reservationId: lookup.reservationId || undefined,
          isParkedInOtherLot: false,
          activeLotName: undefined,
          bookingWarningCode: undefined,
          bookingMessage: undefined,
        }));
      } else {
        const isTooEarly =
          lookup.bookingWarningCode === 'TOO_EARLY' ||
          Boolean(lookup.bookingMessage && lookup.bookingMessage.toLowerCase().includes('chỉ được vào sớm'));
        const earlyTicketType =
          lookup.ticketType ||
          (lookup.bookingMessage?.toLowerCase().startsWith('vé tháng') ? 'Vé tháng' : 'Đặt trước');
        setCheckInData((curr) => ({
          ...curr,
          ticketType: isTooEarly ? earlyTicketType : 'Vãng lai',
          assignedSlot: isTooEarly && lookup.slotCode ? lookup.slotCode : curr.assignedSlot,
          reservationId: isTooEarly ? (lookup.reservationId || undefined) : undefined,
          isParkedInOtherLot: false,
          activeLotName: undefined,
          bookingWarningCode: isTooEarly ? 'TOO_EARLY' : lookup.bookingWarningCode || undefined,
          bookingMessage: lookup.bookingMessage || undefined,
        }));
        if (isTooEarly) {
          setCheckInState('low_confidence');
          toast.warning('Xe chưa đến giờ booking', {
            description: lookup.bookingMessage || 'Xe này đến quá sớm so với giờ đặt chỗ.',
            duration: 6000,
          });
        } else if (lookup.bookingMessage?.trim()) {
          toast.warning(lookup.bookingMessage, { id: 'checkin-booking-reason', duration: 8000 });
        }
      }
    }, 300);
  };

  // Prefill the check-in lane from a looked-up paid booking; the staff still reviews and confirms.
  const handleUseBookingForCheckIn = (b: BookingReservation) => {
    const nowVn = formatNowVnDateTime();
    const earlyMsg = isBookingTooEarlyForCheckIn(b);
    setCheckInFile(null);
    setCheckInRawFile(null);
    setEarlyBookingConfirmOpen(false);
    setEarlyBookingPreview(b);
    setCheckInState('low_confidence');
    setCheckInData({
      ...EMPTY_RESULT,
      licensePlate: b.licensePlate,
      assignedSlot: b.slotCode,
      ticketType: b.bookingType === 'monthly' ? 'Vé tháng' : 'Đặt trước',
      reservationId: b.id,
      isParkedInOtherLot: undefined,
      activeLotName: undefined,
      bookingWarningCode: earlyMsg ? 'TOO_EARLY' : undefined,
      bookingMessage: earlyMsg ?? undefined,
      checkInDate: nowVn.date,
      checkInTime: nowVn.time,
      status: 'needs_review',
    });
    if (earlyMsg) {
      toast.warning('Xe chưa đến giờ booking', {
        description: `${earlyMsg} Hãy xác nhận kỹ nếu vẫn muốn cho xe vào sớm.`,
        duration: 6000,
      });
    } else {
      toast.info(`Đã điền sẵn biển số và ô đỗ từ vé ${b.bookingCode}. Kiểm tra rồi xác nhận check-in.`);
    }
  };

  // Xác nhận Check-in -> [POST /api/v1/sessions/check-in] -> Thông báo Sonner & quay về trạng thái upload ảnh
  const handleConfirmCheckIn = async (bypassEarlyWarning = false) => {
    if (!checkInData.licensePlate.trim()) return;
    if (!checkInData.assignedSlot.trim()) {
      toast.error('Vui lòng chọn hoặc nhập ô đỗ hợp lệ trước khi xác nhận.');
      return;
    }
    if (!bypassEarlyWarning && isTooEarlyCheckInData(checkInData)) {
      setEarlyBookingConfirmOpen(true);
      return;
    }
    setEarlyBookingConfirmOpen(false);

    const plateTrimmed = checkInData.licensePlate.trim();
    const plateNorm = normalizePlateKey(plateTrimmed);
    const capturedLotId = effectiveLotId || '';
    const capturedGen = lotGenerationRef.current;
    // US-5.5: Walk-in session was already persisted during recognize; avoid duplicate /check-in (409 Conflict).
    if (autoCreatedSession && normalizePlateKey(autoCreatedSession.plate) === plateNorm) {
      lastConfirmedEntryRef.current = {
        lotId: capturedLotId,
        plate: plateTrimmed,
        fullImageUrl: checkInData.fullImageUrl,
        croppedPlateUrl: checkInData.croppedPlateUrl,
      };
      setActivePlatesInLot((prev) => new Set(prev).add(plateNorm));
      setSimulatorRefreshTick((t) => t + 1);
      toast.success(`Xe ${plateTrimmed} đã vào bãi (Ô ${checkInData.assignedSlot}). Sẵn sàng đón xe tiếp theo.`);
      clearCheckInLane();
      setLaneResetTick((n) => n + 1);
      return;
    }

    setSubmittingIn(true);
    const { fullName, userName } = useUserStore.getState();
    const staffFullName = fullName || (userName && userName !== 'Khách hàng' && userName !== 'Khách vãng lai' ? userName : undefined);
    try {
      const res = await checkinService.confirmCheckIn({
        licensePlate: plateTrimmed,
        checkInTime: `${checkInData.checkInDate} ${checkInData.checkInTime}`,
        assignedSlot: checkInData.assignedSlot.trim(),
        confidence: checkInData.confidence,
        imageUrl: checkInData.fullImageUrl,
        croppedPlateUrl: checkInData.croppedPlateUrl,
        fullImageFile: checkInRawFile,
        staffName: staffFullName,
        lotId: effectiveLotId,
      });
      if (capturedGen !== lotGenerationRef.current) return;
      if (res.success) {
        const confirmedPlate = res.session?.entryLicensePlate || plateTrimmed;
        if (res.session?.id && !checkInData.reservationId && (checkInData.ticketType || WALK_IN) === WALK_IN) {
          issueWalkInTicket(res.session.id);
        }
        lastConfirmedEntryRef.current = {
          lotId: capturedLotId,
          plate: confirmedPlate,
          fullImageUrl:
            res.session?.entryFullImageUrl || checkInData.fullImageUrl,
          croppedPlateUrl:
            res.session?.entryCroppedPlateUrl || checkInData.croppedPlateUrl,
        };
        setActivePlatesInLot((prev) =>
          new Set(prev).add(normalizePlateKey(confirmedPlate) || plateNorm)
        );
        setSimulatorRefreshTick((t) => t + 1);
        setCheckInAlreadyInLot(true);
        toast.success(res.message);
        // Quay trở lại trạng thái upload ảnh ban đầu
        setCheckInState('empty');
        setCheckInFile(null);
        setCheckInRawFile(null);
        setCheckInData(EMPTY_RESULT);
        setLaneResetTick((n) => n + 1);
      } else {
        toast.error(res.message);
      }
    } finally {
      setSubmittingIn(false);
    }
  };

  // Xác nhận Check-out -> [POST /api/v1/sessions/check-out] -> Thông báo Sonner & quay về trạng thái upload ảnh
  const handleConfirmCheckOut = async (
    confirmPlateMismatch = false,
    lostTicketReason?: string,
    lostTicketDocumentIds?: string[],
    sessionIdOverride?: string
  ) => {
    if (!checkOutData.licensePlate.trim()) return;
    const exitPlateRaw = checkOutData.licensePlate.trim().toUpperCase();
    const entryPlateRaw = checkOutData.entryLicensePlate.trim().toUpperCase();
    const exitPlateNorm = normalizePlateKey(checkOutData.licensePlate);
    const entryPlateNorm = normalizePlateKey(checkOutData.entryLicensePlate);
    const capturedGen = lotGenerationRef.current;
    setPlateMismatchPrompt(false);
    if (lostTicketReason) {
      setLostTicketOpen(false);
      setLostTicketError(null);
    }
    lostTicketReasonRef.current = lostTicketReason;
    lostTicketDocumentIdsRef.current = lostTicketDocumentIds;
    setSubmittingOut(true);
    const { fullName, userName } = useUserStore.getState();
    const staffFullName = fullName || (userName && userName !== 'Khách hàng' && userName !== 'Khách vãng lai' ? userName : undefined);
    try {
      const res = await checkinService.confirmCheckOut({
        sessionId: sessionIdOverride ?? checkOutData.sessionId,
        entryLicensePlate:
          checkOutData.entryLicensePlate.trim() ||
          checkOutData.licensePlate.trim(),
        exitLicensePlate: checkOutData.licensePlate.trim(),
        checkInTime: `${checkOutData.checkInDate} ${checkOutData.checkInTime}`,
        checkOutTime: `${checkOutData.checkOutDate} ${checkOutData.checkOutTime}`,
        assignedSlot: checkOutData.assignedSlot.trim() || undefined,
        confidence: checkOutData.confidence,
        imageUrl: checkOutData.fullImageUrl,
        croppedPlateUrl: checkOutData.croppedPlateUrl,
        fullImageFile: checkOutRawFile,
        staffName: staffFullName,
        lotId: effectiveLotId,
        confirmPlateMismatch,
        exitTicketCode: lostTicketReason ? undefined : exitCode,
        lostTicketReason,
        lostTicketDocumentIds,
      });
      if (capturedGen !== lotGenerationRef.current) return;
      if (res.plateMismatch) {
        setPlateMismatchPrompt(true);
        return;
      }
      if (res.success) {
        const matchesCheckedOut = (candidate?: string | null) => {
          const norm = normalizePlateKey(candidate);
          return Boolean(norm && (norm === exitPlateNorm || norm === entryPlateNorm));
        };
        setActivePlatesInLot((prev) => {
          const next = new Set(prev);
          if (exitPlateRaw) next.delete(exitPlateRaw);
          if (entryPlateRaw) next.delete(entryPlateRaw);
          if (exitPlateNorm) next.delete(exitPlateNorm);
          if (entryPlateNorm) next.delete(entryPlateNorm);
          return next;
        });
        if (lastConfirmedEntryRef.current && matchesCheckedOut(lastConfirmedEntryRef.current.plate)) {
          lastConfirmedEntryRef.current = null;
        }
        setAutoCreatedSession((curr) => (curr && matchesCheckedOut(curr.plate) ? null : curr));
        if (matchesCheckedOut(checkInData.licensePlate)) {
          setCheckInAlreadyInLot(false);
        }
        setSimulatorRefreshTick((t) => t + 1);
        const session = res.session;
        if (session?.feePendingReconciliation || session?.slotReleased === false) {
          toast.warning(res.message);
        } else {
          toast.success(res.message);
        }
        clearCheckOutLane();
        if (session?.checkoutPaymentStatus) {
          setCheckoutPayment({
            id: session.id,
            fee: session.feePendingReconciliation ? null : session.totalFee,
            status: session.checkoutPaymentStatus,
          });
        }
      } else {
        toast.error(res.message);
      }
    } finally {
      setSubmittingOut(false);
    }
  };

  // Khách mất vé: tải ảnh CCCD/cà vẹt lên trước, có mã ảnh rồi mới gọi check-out.
  const handleConfirmLostTicket = async (reason: string, files: File[]) => {
    if (!checkOutData.licensePlate.trim()) return;
    const capturedGen = lotGenerationRef.current;
    setLostTicketError(null);
    setSubmittingOut(true);
    try {
      let sessionId = checkOutData.sessionId;
      if (!sessionId) {
        const plate = checkOutData.entryLicensePlate.trim() || checkOutData.licensePlate.trim();
        const active = await checkinService.lookupActiveSessionByPlate(plate, effectiveLotId);
        if (capturedGen !== lotGenerationRef.current) return;
        sessionId = active?.id;
      }
      if (!sessionId) {
        const msg = 'Không tìm thấy phiên gửi xe đang hoạt động để tải ảnh giấy tờ.';
        setLostTicketError(msg);
        toast.error(msg);
        return;
      }
      const uploadRes = await checkinService.uploadLostTicketDocuments(sessionId, files);
      if (capturedGen !== lotGenerationRef.current) return;
      if (!uploadRes.success || !uploadRes.documentIds?.length) {
        setLostTicketError(uploadRes.message);
        toast.error(uploadRes.message);
        return;
      }
      await handleConfirmCheckOut(false, reason, uploadRes.documentIds, sessionId);
    } finally {
      setSubmittingOut(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] transition-colors overflow-y-auto">
      {/* Giữ Header SPACEIN chung của hệ thống */}
      <LotDetailHeader activeTab="home" />

      <main
        aria-hidden={isGateModalOpen || undefined}
        className="flex-1 min-h-0 w-full px-2.5 sm:px-4 py-2 sm:py-2.5 pb-20 md:pb-2.5 flex flex-col gap-2 sm:gap-2.5"
      >
        {isStaffWithoutLot ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-xl m-2 sm:m-4 shadow-sm animate-in fade-in duration-200">
            <div className="w-16 h-16 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 mb-4 shadow-xs">
              <ShieldAlert className="size-8" />
            </div>
            <h2 className="text-xl font-bold text-[var(--text-main)] mb-2">Chưa Được Phân Công Bãi Trực</h2>
            <p className="text-sm text-[var(--text-muted)] max-w-md mb-6 leading-relaxed">
              Tài khoản nhân viên của bạn hiện tại chưa được gán vào bất kỳ bãi đỗ xe nào trong hệ thống. Vui lòng liên hệ Quản trị viên (Admin) hoặc Trưởng ca để được phân công trước khi tiếp nhận và xử lý xe vào/ra.
            </p>
          </div>
        ) : (
          <>
            {isShiftGateBlocked && gateModalDismissed && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-3 py-2.5 text-xs shadow-xs"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[var(--status-warning-border)] bg-[var(--bg-surface)] text-[var(--status-res-text)]"
                    aria-hidden="true"
                  >
                    <Lock className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold text-[var(--text-main)]">
                      Trang soát vé đang bị vô hiệu hóa
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Hãy check-in vào ca làm để mở khóa thao tác soát vé. Bạn vẫn có thể chuyển tab hoặc đăng xuất trên thanh điều hướng.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {openGateShift ? (
                    <button
                      type="button"
                      onClick={() => setClockInTarget(openGateShift)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-bold text-[var(--on-primary)] transition-colors hover:bg-[var(--primary-hover)] shadow-xs"
                    >
                      <ScanFace className="size-3.5" aria-hidden="true" />
                      Check-in
                    </button>
                  ) : (
                    <Link
                      to="/staff/shifts"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 py-1.5 text-xs font-bold text-[var(--on-primary)] transition-colors hover:bg-[var(--primary-hover)] shadow-xs"
                    >
                      <ScanFace className="size-3.5" aria-hidden="true" />
                      Check-in
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => setGateModalDismissed(false)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-main)] transition-colors hover:bg-[var(--bg-surface-hover)]"
                  >
                    <CalendarClock className="size-3.5 text-[var(--primary)]" aria-hidden="true" />
                    Xem thông báo
                  </button>
                  <button
                    type="button"
                    onClick={handleDemoBypass}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-[var(--status-warning-border)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold text-[var(--status-res-text)] transition-colors hover:bg-[var(--bg-surface-2)]"
                  >
                    <SkipForward className="size-3.5" aria-hidden="true" />
                    Bỏ qua (Demo)
                  </button>
                </div>
              </div>
            )}

            {shouldEnforceShiftGate && demoBypassed && !hasCheckedInShift && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2 text-[var(--text-main)]">
                  <span className="inline-flex items-center gap-1 rounded-md border border-[var(--status-warning-border)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--status-res-text)]">
                    <FlaskConical className="size-3" aria-hidden="true" />
                    DEMO
                  </span>
                  <span>
                    Đang sử dụng trang soát vé ở chế độ Demo (bỏ qua kiểm tra check-in ca làm).
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleReenableShiftGate}
                  className="cursor-pointer rounded-lg border border-[var(--status-warning-border)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--status-res-text)] transition-colors hover:bg-[var(--bg-surface-2)]"
                >
                  Bật lại kiểm tra ca
                </button>
              </div>
            )}

            <div
              aria-disabled={isShiftGateBlocked || undefined}
              data-testid="ticket-gate-workspace"
              className={`flex flex-col gap-2 sm:gap-2.5 flex-1 min-h-0 ${
                isShiftGateBlocked ? 'pointer-events-none select-none opacity-40' : ''
              }`}
            >
              {currentLot && (
                <div className="flex items-center justify-between px-1 py-0.5 shrink-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[var(--text-muted)]">Bãi trực:</span>
                    <div className="flex items-center gap-2 px-3 py-1 rounded-xl border border-[var(--text-muted)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-main)]">
                      <span className="text-xs sm:text-sm font-bold tracking-tight">{currentLot.name}</span>
                    </div>
                  </div>
                  {assignedLots && assignedLots.length > 1 && (
                    <div className="relative" ref={lotMenuRef}>
                      <button
                        type="button"
                        onClick={() => setIsLotMenuOpen(!isLotMenuOpen)}
                        aria-haspopup="menu"
                        aria-expanded={isLotMenuOpen}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-main)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                        title="Chọn bãi xe trực ca"
                      >
                        <span>Đổi bãi trực</span>
                        <ChevronDown size={13} className={`transition-transform ${isLotMenuOpen ? 'rotate-180' : ''}`} />
                      </button>
                      {isLotMenuOpen && (
                        <div className="absolute right-0 top-full mt-1.5 w-60 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xl p-1.5 z-50 animate-in fade-in slide-in-from-top-1">
                          <div className="px-2 py-1 text-[11px] font-semibold text-[var(--text-muted)] border-b border-[var(--border-main)] mb-1">
                            Chọn bãi trực ca ({assignedLots.length})
                          </div>
                          {assignedLots.map((lot) => (
                            <button
                              key={lot.id}
                              type="button"
                              onClick={() => {
                                setActiveLot(lot);
                                setIsLotMenuOpen(false);
                              }}
                              className={`w-full text-left px-2 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${lot.id === effectiveLotId
                                ? 'bg-[var(--primary)]/10 text-[var(--primary)] font-bold'
                                : 'text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                                }`}
                            >
                              <span className="truncate">{lot.name}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              <ReservationLookupPanel lotId={effectiveLotId} onUseForCheckIn={handleUseBookingForCheckIn} />
              {isGateSimulatorEnabled && (
                <GateCameraSimulatorBar
                  lotId={effectiveLotId}
                  lotName={currentLot?.name}
                  activePlatesInLot={Array.from(activePlatesInLot)}
                  refreshTrigger={simulatorRefreshTick}
                  isBusyIn={checkInState === 'processing' || submittingIn}
                  isBusyOut={checkOutState === 'processing' || submittingOut}
                  onSimulateCheckInFile={handleUploadCheckIn}
                  onSimulateCheckOutFile={handleUploadCheckOut}
                />
              )}
            {/* Thanh chuyển nhanh giữa 2 làn trên thiết bị di động / máy tính bảng (< lg) */}
            <div className="flex lg:hidden items-center justify-center gap-2 p-1.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-main)] shrink-0 shadow-xs">
              <button
                type="button"
                onClick={() =>
                  laneCheckInRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start',
                  })
                }
                className="flex-1 py-1.5 px-3 rounded-md bg-[var(--status-avail)]/10 hover:bg-[var(--status-avail)]/20 border border-[var(--status-avail)]/30 text-[var(--status-avail-text)] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogIn className="size-3.5" />
                <span>Làn Vào (Check-in)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  laneCheckOutRef.current?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start',
                  })
                }
                className="flex-1 py-1.5 px-3 rounded-md bg-[var(--status-res)]/10 hover:bg-[var(--status-res)]/20 border border-[var(--status-res)]/30 text-[var(--status-res-text)] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="size-3.5" />
                <span>Làn Ra (Check-out)</span>
              </button>
            </div>

            {/* FULL CHIỀU RỘNG & CHIỀU CAO: 2 CỘT CÂN BẰNG, NÚT XÁC NHẬN LUÔN CỐ ĐỊNH NGANG NHAU */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-3.5 flex-1 min-h-0 items-stretch">
              {/* CỘT TRÁI: LÀN VÀO (CHECK-IN) */}
              <section
                ref={laneCheckInRef}
                aria-label="Làn Vào Check-in"
                className="h-full bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-md shadow-xs flex flex-col overflow-hidden min-h-0"
              >
                {/* Thanh tiêu đề LÀN VÀO tràn sát 2 bên và tràn bên trên */}
                <div className="w-full py-1.5 px-3 bg-[var(--primary)] text-[var(--on-primary)] font-bold text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-xs shrink-0">
                  <LogIn className="size-4" />
                  <span>LÀN VÀO</span>
                </div>

                <div className="flex-1 min-h-0 p-2.5 sm:p-3.5 flex flex-col gap-2 sm:gap-2.5 overflow-hidden">
                  {/* Vùng ảnh cố định kích thước khung theo chiều cao màn hình */}
                  <div className="w-full flex-1 min-h-[210px] sm:min-h-[250px] lg:min-h-0 overflow-hidden flex flex-col gap-1.5">
                    <UploadZone
                      ref={uploadZoneInRef}
                      laneLabel="Ảnh Làn Vào"
                      previewUrl={
                        checkInState === 'empty' || !checkInData.fullImageUrl
                          ? null
                          : checkInData.fullImageUrl
                      }
                      fileName={checkInFile}
                      isProcessing={checkInState === 'processing'}
                      onFileSelect={handleUploadCheckIn}
                      onReprocess={handleReprocessCheckIn}
                      onClear={clearCheckInLane}
                    />

                    {checkInState !== 'empty' && Boolean(checkInData.fullImageUrl) && (
                      <ImageResultPair
                        mode="checkin"
                        uiState={checkInState}
                        fullImageUrl={checkInData.fullImageUrl}
                        croppedPlateUrl={checkInData.croppedPlateUrl}
                        confidence={checkInData.confidence}
                      />
                    )}
                  </div>

                  <VehicleInfoForm
                    mode="checkin"
                    uiState={checkInState}
                    data={checkInData}
                    onChange={handleCheckInFormChange}
                    fileName={checkInFile}
                    onReprocess={handleReprocessCheckIn}
                    onSelectNew={() => uploadZoneInRef.current?.triggerPicker()}
                    onClear={clearCheckInLane}
                    isAlreadyInLot={checkInAlreadyInLot}
                    onViewEarlyBookingDetail={
                      isTooEarlyCheckInData(checkInData) && (checkInData.reservationId || earlyBookingPreview)
                        ? () =>
                            setEarlyBookingDetailTarget({
                              reservationId: checkInData.reservationId || earlyBookingPreview?.id,
                              booking: earlyBookingPreview,
                            })
                        : undefined
                    }
                  />

                  <ActionBar
                    mode="checkin"
                    uiState={checkInState}
                    canConfirm={Boolean(checkInData.licensePlate.trim()) && !checkInAlreadyInLot && !checkInData.isParkedInOtherLot}
                    isSubmitting={submittingIn}
                    confirmLabelOverride={
                      autoCreatedSession &&
                      normalizePlateKey(checkInData.licensePlate) === normalizePlateKey(autoCreatedSession.plate)
                        ? 'Hoàn tất & Đón xe tiếp theo'
                        : undefined
                    }
                    onConfirm={() => void handleConfirmCheckIn()}
                    onCancel={clearCheckInLane}
                  />
                </div>
              </section>

              {/* CỘT PHẢI: LÀN RA (CHECK-OUT) */}
              <section
                ref={laneCheckOutRef}
                aria-label="Làn Ra Check-out"
                className="h-full bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-md shadow-xs flex flex-col overflow-hidden min-h-0"
              >
                {/* Thanh tiêu đề LÀN RA tràn sát 2 bên và tràn bên trên */}
                <div className="w-full py-1.5 px-3 bg-[var(--staff-exit-lane-bg)] text-[var(--on-primary)] font-bold text-xs sm:text-sm uppercase tracking-wider flex items-center justify-center gap-2 shadow-xs shrink-0">
                  <LogOut className="size-4" />
                  <span>LÀN RA</span>
                </div>

                <div className="flex-1 min-h-0 p-2.5 sm:p-3.5 flex flex-col gap-2 sm:gap-2.5 overflow-hidden">
                  {/* Vùng ảnh cố định kích thước khung theo chiều cao màn hình */}
                  {(() => {
                    const hasCheckOutVisual =
                      checkOutState !== 'empty' &&
                      (Boolean(checkOutData.fullImageUrl) ||
                        Boolean(checkOutData.entryFullImageUrl) ||
                        Boolean(checkOutData.croppedPlateUrl));
                    return (
                      <div className="w-full flex-1 min-h-[210px] sm:min-h-[250px] lg:min-h-0 overflow-hidden flex flex-col gap-1.5">
                        <UploadZone
                          ref={uploadZoneOutRef}
                          laneLabel="Ảnh Làn Ra"
                          previewUrl={
                            hasCheckOutVisual
                              ? checkOutData.fullImageUrl ||
                                checkOutData.entryFullImageUrl ||
                                checkOutData.croppedPlateUrl ||
                                null
                              : null
                          }
                          fileName={checkOutFile}
                          isProcessing={checkOutState === 'processing'}
                          onFileSelect={handleUploadCheckOut}
                          onReprocess={handleReprocessCheckOut}
                          onClear={clearCheckOutLane}
                        />

                        {hasCheckOutVisual && (
                          <ImageResultPair
                            mode="checkout"
                            uiState={checkOutState}
                            fullImageUrl={checkOutData.fullImageUrl}
                            croppedPlateUrl={checkOutData.croppedPlateUrl}
                            entryFullImageUrl={checkOutData.entryFullImageUrl}
                            entryCroppedPlateUrl={checkOutData.entryCroppedPlateUrl}
                            confidence={checkOutData.confidence}
                          />
                        )}
                      </div>
                    );
                  })()}

                  <VehicleInfoForm
                    mode="checkout"
                    uiState={checkOutState}
                    data={checkOutData}
                    checkoutPayment={checkoutPayment ?? undefined}
                    onChange={handleCheckOutFormChange}
                    fileName={checkOutFile}
                    onReprocess={handleReprocessCheckOut}
                    onSelectNew={() => uploadZoneOutRef.current?.triggerPicker()}
                    onClear={clearCheckOutLane}
                  />

                  <ExitCodeField
                    ticketType={checkOutState === 'empty' ? undefined : checkOutData.ticketType}
                    value={exitCode}
                    onChange={handleExitCodeChange}
                    onLookupTicket={!hasVehicleInCheckOut ? () => void handleLookupCheckOutByTicket() : undefined}
                    lookingUp={lookingUpTicket}
                    lookupError={ticketLookupError}
                    onLostTicket={() => {
                      setLostTicketError(null);
                      setLostTicketOpen(true);
                    }}
                    disabled={submittingOut || checkOutState === 'processing'}
                    lostTicketDisabled={
                      submittingOut ||
                      checkOutState === 'empty' ||
                      checkOutState === 'processing' ||
                      !checkOutData.licensePlate.trim()
                    }
                  />
                  <ActionBar
                    mode="checkout"
                    uiState={checkOutState}
                    canConfirm={Boolean(checkOutData.licensePlate.trim()) && (!needsExitCode(checkOutData.ticketType) || Boolean(exitCode.trim()))}
                    isSubmitting={submittingOut}
                    onConfirm={() => handleConfirmCheckOut()}
                    onCancel={clearCheckOutLane}
                  />
                </div>
              </section>
            </div>
            </div>
          </>
        )}
      </main>
      {ticketDialog && (
        <WalkInTicketDialog
          key={ticketDialog.sessionId}
          sessionId={ticketDialog.sessionId}
          onlyWalkIn={ticketDialog.onlyWalkIn}
          onClose={() => setTicketDialog(null)}
        />
      )}
      {lostTicketOpen && (
        <LostTicketDialog
          plate={checkOutData.licensePlate.trim()}
          busy={submittingOut}
          error={lostTicketError}
          onConfirm={(reason, files) => void handleConfirmLostTicket(reason, files)}
          onClose={() => {
            setLostTicketError(null);
            setLostTicketOpen(false);
          }}
        />
      )}
      <BookingDetailModal
        isOpen={Boolean(earlyBookingDetailTarget)}
        viewerRole="staff"
        booking={earlyBookingDetailTarget?.booking}
        bookingId={earlyBookingDetailTarget?.reservationId}
        onClose={() => setEarlyBookingDetailTarget(null)}
      />
      {earlyBookingConfirmOpen && (
        <ConfirmDialog
          title="Xe chưa đến giờ booking"
          message={
            checkInData.bookingMessage
              ? `${checkInData.bookingMessage} Bạn có chắc chắn muốn check-in cho xe này không?`
              : 'Xe này chưa đến giờ booking. Bạn có chắc chắn muốn check-in cho xe này không?'
          }
          confirmLabel="Vẫn check-in"
          danger
          busy={submittingIn}
          onConfirm={() => {
            setEarlyBookingConfirmOpen(false);
            void handleConfirmCheckIn(true);
          }}
          onClose={() => setEarlyBookingConfirmOpen(false)}
        />
      )}
      {plateMismatchPrompt && (
        <ConfirmDialog
          title="Biển số không khớp"
          message="Biển số ra khác biển số vào. Vẫn cho xe ra?"
          confirmLabel="Vẫn cho xe ra"
          danger
          busy={submittingOut}
          onConfirm={() =>
            handleConfirmCheckOut(true, lostTicketReasonRef.current, lostTicketDocumentIdsRef.current)
          }
          onClose={() => setPlateMismatchPrompt(false)}
        />
      )}
      {isGateModalOpen && (
        <StaffShiftGateModal
          loading={shiftGateLoading}
          error={shiftGateState.error}
          currentShift={shiftGateState.currentShift}
          todayShifts={shiftGateState.todayShifts}
          onRetry={() => setShiftGateTick((tick) => tick + 1)}
          onStartCheckIn={(shift) => setClockInTarget(shift)}
          onDemoBypass={handleDemoBypass}
          onClose={() => setGateModalDismissed(true)}
        />
      )}
      {clockInTarget && (
        <ClockDialog
          assignment={clockInTarget}
          action="clockIn"
          onClose={() => setClockInTarget(null)}
          onDone={handleGateClockInDone}
        />
      )}
    </div>
  );
};

export default StaffCheckInOutPage;
