import React, { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { LogIn, LogOut, ShieldAlert, ChevronDown } from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import { CashRefundPanel } from '@/components/checkin/CashRefundPanel';
import UploadZone, { UploadZoneHandle } from '@/components/checkin/UploadZone';
import ImageResultPair from '@/components/checkin/ImageResultPair';
import VehicleInfoForm from '@/components/checkin/VehicleInfoForm';
import ActionBar from '@/components/checkin/ActionBar';
import { ConfirmDialog } from '@/components/admin/AdminUi';
import { CashPaymentButton } from '@/components/checkin/CashPaymentButton';
import { ReservationLookupPanel } from '@/components/checkin/ReservationLookupPanel';
import { GateCameraSimulatorBar } from '@/components/checkin/GateCameraSimulatorBar';
import { WALK_IN, WalkInTicketDialog, WalkInTicketPanel, type IssuedTicket } from '@/components/checkin/WalkInTicket';
import { ExitCodeField, LostTicketDialog, needsExitCode } from '@/components/checkin/ExitCodeCheck';
import { BookingReservation } from '@/domain/entities/booking.entity';
import {
  checkinService,
  lotAccessErrorMessage,
  RecognitionResult,
  RecognitionState,
} from '@/services/api/checkin.service';
import { useUserStore } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import { SignalRService, StaffAssignmentNotification } from '@/services/realtime/signalr.service';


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

  const { role, userId, assignedLots, fetchProfile, fetchAssignedLots } = useUserStore();
  const { activeLotId, setActiveLot } = useParkingLotStore();

  const isStaff = role === 'staff';
  const effectiveLotId = (isStaff ? (activeLotId || assignedLots[0]?.id) : activeLotId) || undefined;
  const isStaffWithoutLot = isStaff && (!assignedLots || assignedLots.length === 0);
  const currentLot = assignedLots.find((l) => l.id === effectiveLotId) || assignedLots[0];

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

  // State độc lập cho LÀN RA (Check-out) - Mặc định 'empty' chờ xe đến
  const [checkOutState, setCheckOutState] = useState<RecognitionState>(initialCheckOutState);
  const [checkOutData, setCheckOutData] = useState<RecognitionResult>(initialCheckOutData);
  const [checkOutFile, setCheckOutFile] = useState<string | null>(null);
  const [checkOutRawFile, setCheckOutRawFile] = useState<File | null>(null);
  const [submittingOut, setSubmittingOut] = useState(false);
  const [plateMismatchPrompt, setPlateMismatchPrompt] = useState(false);
  // US-5.5: số vé / mã vé tháng khách đưa ở làn ra, và hộp thoại Khách mất vé.
  const [exitCode, setExitCode] = useState('');
  const [lostTicketOpen, setLostTicketOpen] = useState(false);
  // Giữ lý do mất vé khi phải xác nhận thêm biển số không khớp.
  const lostTicketReasonRef = useRef<string | undefined>(undefined);
  const [checkoutReceipt, setCheckoutReceipt] = useState<{
    sessionId: string;
    plate: string;
    amount: number;
    lotId?: string;
    paid: boolean;
  } | null>(null);
  const receiptAtCurrentLot = checkoutReceipt?.lotId === effectiveLotId ? checkoutReceipt : null;
  // Bumped after a confirmed check-in; the effect below then moves focus to the lane's first control.
  const [laneResetTick, setLaneResetTick] = useState(0);
  const lookupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const checkoutRequestRef = useRef(0);
  const checkInLookupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestCheckInPlateRef = useRef<string>('');

  useEffect(() => {
    return () => {
      if (lookupTimerRef.current) clearTimeout(lookupTimerRef.current);
      if (checkInLookupTimerRef.current) clearTimeout(checkInLookupTimerRef.current);
    };
  }, []);

  const clearCheckOutLane = useCallback(() => {
    checkoutRequestRef.current += 1;
    if (lookupTimerRef.current) clearTimeout(lookupTimerRef.current);
    setCheckOutState('empty');
    setCheckOutFile(null);
    setCheckOutRawFile(null);
    setCheckOutData(EMPTY_RESULT);
    setExitCode('');
    setLostTicketOpen(false);
  }, []);

  const clearCheckInLane = () => {
    if (checkInLookupTimerRef.current) clearTimeout(checkInLookupTimerRef.current);
    latestCheckInPlateRef.current = '';
    setAutoCreatedSession(null);
    setCheckInAlreadyInLot(false);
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
  const [activePlatesInLot, setActivePlatesInLot] = useState<Set<string>>(initialActivePlates);
  const [checkInAlreadyInLot, setCheckInAlreadyInLot] = useState(false);
  const [autoCreatedSession, setAutoCreatedSession] = useState<{ sessionId: string; plate: string } | null>(null);
  // US-5.5: vé xuất cho xe vãng lai trong ca này (mới nhất trước) và vé đang mở để xem / in.
  const [issuedTickets, setIssuedTickets] = useState<IssuedTicket[]>([]);
  const [ticketDialog, setTicketDialog] = useState<{ sessionId: string; onlyWalkIn: boolean } | null>(null);
  const issueWalkInTicket = (sessionId: string, plate: string) => {
    setIssuedTickets((prev) => [{ sessionId, plate }, ...prev.filter((t) => t.sessionId !== sessionId)].slice(0, 5));
    setTicketDialog({ sessionId, onlyWalkIn: true });
  };
  const [simulatorRefreshTick, setSimulatorRefreshTick] = useState(0);

  // Lưu lại phiên vừa check-in thành công trên trình duyệt để phòng trường hợp tra cứu nhanh
  const lastConfirmedEntryRef = useRef<{
    plate: string;
    fullImageUrl: string;
    croppedPlateUrl: string;
  } | null>(null);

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

        setCheckInState('empty');
        setCheckInFile(null);
        setCheckInRawFile(null);
        setCheckInData(EMPTY_RESULT);

        clearCheckOutLane();
      }
    });

    return () => {
      unsub();
      SignalRService.leaveStaffGroup(userId);
    };
  }, [userId, setActiveLot, fetchProfile, fetchAssignedLots, clearCheckOutLane]);

  // Reset dữ liệu 2 làn khi bãi trực thay đổi
  const prevLotIdRef = useRef<string | undefined>(effectiveLotId);
  useEffect(() => {
    if (prevLotIdRef.current && prevLotIdRef.current !== effectiveLotId) {
      setCheckInState('empty');
      setCheckInFile(null);
      setCheckInRawFile(null);
      setCheckInData(EMPTY_RESULT);

      clearCheckOutLane();
    }
    prevLotIdRef.current = effectiveLotId;
  }, [effectiveLotId, clearCheckOutLane]);

  // Tự động kiểm tra xe vào xem đã tồn tại phiên đang đỗ trong bãi hay chưa
  useEffect(() => {
    const plate = checkInData.licensePlate?.trim();
    if (!plate || checkInState === 'empty' || checkInState === 'processing') {
      setCheckInAlreadyInLot(false);
      return;
    }

    // US-5.5: If this scan just auto-created a walk-in session, do not flag it as "Đã ở trong bãi".
    if (autoCreatedSession && autoCreatedSession.plate.toUpperCase() === plate.toUpperCase()) {
      setCheckInAlreadyInLot(false);
      return;
    }

    let isMounted = true;
    const checkLot = async () => {
      try {
        const active = await checkinService.lookupActiveSessionByPlate(plate, effectiveLotId);
        if (isMounted && active) {
          setCheckInAlreadyInLot(true);
          return;
        }
      } catch {
        // ignore
      }

      if (isMounted) {
        const inLocal =
          lastConfirmedEntryRef.current?.plate.toUpperCase() ===
          plate.toUpperCase() ||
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
    const localUrl = URL.createObjectURL(file);
    setCheckInFile(file.name);
    setCheckInRawFile(file);
    setAutoCreatedSession(null);
    setCheckInAlreadyInLot(false);
    setCheckInState('processing');
    setCheckInData({
      ...EMPTY_RESULT,
      fullImageUrl: localUrl,
      croppedPlateUrl: localUrl,
    });

    try {
      const res = await checkinService.recognizeVehiclePlate(file, 'checkin', effectiveLotId);
      const resolvedTicketType = res.ticketType || 'Vãng lai';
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
        const normPlate = res.licensePlate.trim().toUpperCase();
        setAutoCreatedSession({ sessionId: res.sessionId!, plate: normPlate });
        issueWalkInTicket(res.sessionId!, normPlate);
        setActivePlatesInLot((prev) => new Set(prev).add(normPlate));
        setSimulatorRefreshTick((t) => t + 1);
      }

      if (!res.licensePlate || res.confidence === 0) {
        setCheckInState('error');
        toast.warning(
          res.errorMessage ||
          'Chưa đọc rõ biển số tự động, vui lòng kiểm tra hoặc nhập biển số.'
        );
      } else if (res.isParkedInOtherLot) {
        setCheckInState(res.confidence < 80 ? 'low_confidence' : 'success');
        toast.error(
          res.errorMessage || formatOtherLotMessage(res.licensePlate, res.activeLotName),
          { duration: 6000 }
        );
      } else if (res.barrierOpened) {
        setCheckInState('success');
        if (res.errorMessage) {
          toast.warning(res.errorMessage);
        } else {
          toast.success(res.barrierMessage || 'Đã mở barrier', {
            description: `Xe ${res.licensePlate} được phép vào bãi.`,
          });
        }
      } else if (res.confidence < 80) {
        setCheckInState('low_confidence');
        toast.warning(
          res.errorMessage || 'Độ tin cậy thấp, vui lòng kiểm tra lại biển số.'
        );
      } else {
        setCheckInState('success');
        if (res.errorMessage) {
          toast.warning(res.errorMessage);
        } else if (resolvedTicketType === 'Đặt trước' || resolvedTicketType === 'Vé tháng') {
          const ticketLabel = resolvedTicketType === 'Đặt trước' ? 'Booking' : 'Vé tháng';
          toast.success(
            `Đã nhận diện xe ${ticketLabel}: ${res.licensePlate}${res.assignedSlot ? ` (Ô ${res.assignedSlot})` : ''}`
          );
        } else {
          toast.success(`Đã nhận diện xe vào: ${res.licensePlate}`);
        }
      }
    } catch (err) {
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
    if (lookupTimerRef.current) clearTimeout(lookupTimerRef.current);
    const requestId = ++checkoutRequestRef.current;
    const localUrl = URL.createObjectURL(file);
    setCheckOutFile(file.name);
    setCheckOutRawFile(file);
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
      if (requestId !== checkoutRequestRef.current) return;

      setCheckOutData({
        ...res,
        fullImageUrl: localUrl,
        croppedPlateUrl: res.croppedPlateUrl || localUrl,
        // Chỉ giữ ảnh xe vào khi thật sự có dữ liệu trả về từ phiên đã lưu
        entryFullImageUrl: res.entryFullImageUrl || '',
        entryCroppedPlateUrl: res.entryCroppedPlateUrl || '',
      });

      if (!res.licensePlate || res.confidence === 0) {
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
      } else if (res.confidence < 80) {
        setCheckOutState('low_confidence');
        toast.warning(
          res.errorMessage || 'Cần kiểm tra đối chiếu biển số xe ra.'
        );
      } else {
        setCheckOutState('success');
        toast.success(`Đã đối chiếu khớp biển số xe ra: ${res.licensePlate}`);
      }
    } catch (err) {
      if (requestId !== checkoutRequestRef.current) return;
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

    if (lookupTimerRef.current) clearTimeout(lookupTimerRef.current);
    const requestId = ++checkoutRequestRef.current;
    setCheckOutData((curr) => ({
      ...curr,
      ...patch,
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
      feeUnavailable: false,
      isParkedInOtherLot: false,
    }));

    if (plate.length < 5) return;
    lookupTimerRef.current = setTimeout(async () => {
      const found = await checkinService.lookupActiveSessionByPlate(plate, effectiveLotId);
      if (!found || requestId !== checkoutRequestRef.current) return;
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
        // Active lookup has no amount due. Use the checkout result when there is no recognition quote.
        feeUnavailable: true,
      }));
    }, 350);
  };

  // US-5.5: xe tìm được bằng số vé -> đưa biển số lúc vào sang làn ra (khi AI đọc sai hoặc chưa chụp ảnh làn ra).
  const handleUseTicketForCheckOut = (plate: string, ticketNumber?: string) => {
    if (checkOutState === 'empty' || checkOutState === 'error') {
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
      setCheckOutState('low_confidence');
      setCheckOutData((curr) => ({
        ...curr,
        checkOutDate: `${part('day')}-${part('month')}-${part('year')}`,
        checkOutTime: `${part('hour')}:${part('minute')}:${part('second')}`,
      }));
    }
    handleCheckOutFormChange({ licensePlate: plate });
    if (ticketNumber) setExitCode(ticketNumber);
    laneCheckOutRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast.info(`Đã đưa xe ${plate} sang làn ra. Đối chiếu biển số thật của xe trước khi xác nhận.`);
  };

  // Khi nhân viên sửa biển số ở Làn Vào -> tự động tra cứu xem xe có Booking / Vé tháng đang hiệu lực không
  const handleCheckInFormChange = (patch: Partial<RecognitionResult>) => {
    const clearOtherLot = patch.licensePlate !== undefined
      ? { isParkedInOtherLot: undefined, activeLotName: undefined }
      : {};
    setCheckInData((prev) => ({ ...prev, ...patch, ...clearOtherLot }));
    if (patch.licensePlate === undefined) return;

    if (checkInLookupTimerRef.current) clearTimeout(checkInLookupTimerRef.current);
    const trimmed = patch.licensePlate.trim();
    latestCheckInPlateRef.current = trimmed;
    if (trimmed.length < 5) {
      setCheckInData((curr) => ({
        ...curr,
        ticketType: 'Vãng lai',
        reservationId: undefined,
      }));
      return;
    }
    if (!effectiveLotId || typeof checkinService.lookupBookingForCheckIn !== 'function') {
      return;
    }

    checkInLookupTimerRef.current = setTimeout(async () => {
      const lookup = await checkinService.lookupBookingForCheckIn(trimmed, effectiveLotId);
      if (!lookup || latestCheckInPlateRef.current !== trimmed) return;

      if (lookup.isParkedInOtherLot) {
        setCheckInData((curr) => ({
          ...curr,
          isParkedInOtherLot: true,
          activeLotName: lookup.activeLotName || undefined,
          ticketType: 'Vãng lai',
          reservationId: undefined,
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
        }));
      } else {
        setCheckInData((curr) => ({
          ...curr,
          ticketType: 'Vãng lai',
          reservationId: undefined,
          isParkedInOtherLot: false,
          activeLotName: undefined,
        }));
        if (lookup.bookingMessage?.trim()) {
          toast.warning(lookup.bookingMessage, { id: 'checkin-booking-reason', duration: 8000 });
        }
      }
    }, 300);
  };

  // Prefill the check-in lane from a looked-up paid booking; the staff still reviews and confirms.
  const handleUseBookingForCheckIn = (b: BookingReservation) => {
    const now = new Date();
    const p2 = (n: number) => String(n).padStart(2, '0');
    setCheckInFile(null);
    setCheckInRawFile(null);
    setCheckInState('low_confidence');
    setCheckInData({
      ...EMPTY_RESULT,
      licensePlate: b.licensePlate,
      assignedSlot: b.slotCode,
      ticketType: b.bookingType === 'monthly' ? 'Vé tháng' : 'Đặt trước',
      reservationId: b.id,
      isParkedInOtherLot: undefined,
      activeLotName: undefined,
      checkInDate: `${p2(now.getDate())}-${p2(now.getMonth() + 1)}-${now.getFullYear()}`,
      checkInTime: `${p2(now.getHours())}:${p2(now.getMinutes())}:${p2(now.getSeconds())}`,
      status: 'needs_review',
    });
    toast.info(`Đã điền sẵn biển số và ô đỗ từ vé ${b.bookingCode}. Kiểm tra rồi xác nhận check-in.`);
  };

  // Xác nhận Check-in -> [POST /api/v1/sessions/check-in] -> Thông báo Sonner & quay về trạng thái upload ảnh
  const handleConfirmCheckIn = async () => {
    if (!checkInData.licensePlate.trim()) return;
    if (!checkInData.assignedSlot.trim()) {
      toast.error('Vui lòng chọn hoặc nhập ô đỗ hợp lệ trước khi xác nhận.');
      return;
    }

    const plateTrimmed = checkInData.licensePlate.trim();
    // US-5.5: Walk-in session was already persisted during recognize; avoid duplicate /check-in (409 Conflict).
    if (autoCreatedSession && autoCreatedSession.plate.toUpperCase() === plateTrimmed.toUpperCase()) {
      lastConfirmedEntryRef.current = {
        plate: plateTrimmed,
        fullImageUrl: checkInData.fullImageUrl,
        croppedPlateUrl: checkInData.croppedPlateUrl,
      };
      setActivePlatesInLot((prev) => new Set(prev).add(plateTrimmed.toUpperCase()));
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
      if (res.success) {
        if (res.session?.id && !checkInData.reservationId && (checkInData.ticketType || WALK_IN) === WALK_IN) {
          issueWalkInTicket(res.session.id, res.session.entryLicensePlate || plateTrimmed);
        }
        lastConfirmedEntryRef.current = {
          plate:
            res.session?.entryLicensePlate || plateTrimmed,
          fullImageUrl:
            res.session?.entryFullImageUrl || checkInData.fullImageUrl,
          croppedPlateUrl:
            res.session?.entryCroppedPlateUrl || checkInData.croppedPlateUrl,
        };
        setActivePlatesInLot((prev) =>
          new Set(prev).add(plateTrimmed.toUpperCase())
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
  const handleConfirmCheckOut = async (confirmPlateMismatch = false, lostTicketReason?: string) => {
    if (!checkOutData.licensePlate.trim()) return;
    setPlateMismatchPrompt(false);
    if (lostTicketReason) setLostTicketOpen(false);
    lostTicketReasonRef.current = lostTicketReason;
    setSubmittingOut(true);
    const { fullName, userName } = useUserStore.getState();
    const staffFullName = fullName || (userName && userName !== 'Khách hàng' && userName !== 'Khách vãng lai' ? userName : undefined);
    try {
      const res = await checkinService.confirmCheckOut({
        sessionId: checkOutData.sessionId,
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
      });
      if (res.plateMismatch) {
        setPlateMismatchPrompt(true);
        return;
      }
      if (res.success) {
        setActivePlatesInLot((prev) => {
          const next = new Set(prev);
          next.delete(checkOutData.licensePlate.trim().toUpperCase());
          next.delete(checkOutData.entryLicensePlate.trim().toUpperCase());
          return next;
        });
        setSimulatorRefreshTick((t) => t + 1);
        toast.success(res.message);
        const session = res.session;
        setCheckoutReceipt(session && session.totalFee > 0 ? {
          sessionId: session.id,
          plate: checkOutData.licensePlate,
          amount: session.totalFee,
          lotId: effectiveLotId,
          paid: false,
        } : null);
        clearCheckOutLane();
      } else {
        toast.error(res.message);
      }
    } finally {
      setSubmittingOut(false);
    }
  };

  return (
    <div className="min-h-screen lg:h-screen w-full flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] transition-colors overflow-y-auto lg:overflow-hidden">
      {/* Giữ Header SPACEIN chung của hệ thống */}
      <LotDetailHeader activeTab="home" />

      <main className="flex-1 min-h-0 w-full px-2.5 sm:px-4 py-2 sm:py-2.5 pb-20 md:pb-2.5 flex flex-col gap-2 sm:gap-2.5">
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
            {/* Tên bãi xe hiển thị ở trên đầu tab Soát vé */}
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
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-main)] transition-colors cursor-pointer"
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
            <WalkInTicketPanel
              lotId={effectiveLotId}
              issued={issuedTickets}
              onOpenTicket={(sessionId) => setTicketDialog({ sessionId, onlyWalkIn: false })}
              onUseForCheckOut={handleUseTicketForCheckOut}
            />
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
            <CashRefundPanel lotId={effectiveLotId} />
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
                  />

                  <ActionBar
                    mode="checkin"
                    uiState={checkInState}
                    canConfirm={Boolean(checkInData.licensePlate.trim()) && !checkInAlreadyInLot && !checkInData.isParkedInOtherLot}
                    isSubmitting={submittingIn}
                    confirmLabelOverride={
                      autoCreatedSession &&
                      checkInData.licensePlate?.trim().toUpperCase() === autoCreatedSession.plate
                        ? 'Hoàn tất & Đón xe tiếp theo'
                        : undefined
                    }
                    onConfirm={handleConfirmCheckIn}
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
                  <div className="w-full flex-1 min-h-[210px] sm:min-h-[250px] lg:min-h-0 overflow-hidden flex flex-col gap-1.5">
                    <UploadZone
                      ref={uploadZoneOutRef}
                      laneLabel="Ảnh Làn Ra"
                      previewUrl={
                        checkOutState === 'empty' || !checkOutData.fullImageUrl
                          ? null
                          : checkOutData.fullImageUrl
                      }
                      fileName={checkOutFile}
                      isProcessing={checkOutState === 'processing'}
                      onFileSelect={handleUploadCheckOut}
                      onReprocess={handleReprocessCheckOut}
                      onClear={clearCheckOutLane}
                    />

                    {checkOutState !== 'empty' &&
                      (Boolean(checkOutData.fullImageUrl) ||
                        Boolean(checkOutData.entryFullImageUrl) ||
                        Boolean(checkOutData.croppedPlateUrl)) && (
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

                  <VehicleInfoForm
                    mode="checkout"
                    uiState={checkOutState}
                    data={checkOutData}
                    onChange={handleCheckOutFormChange}
                    fileName={checkOutFile}
                    onReprocess={handleReprocessCheckOut}
                    onSelectNew={() => uploadZoneOutRef.current?.triggerPicker()}
                    onClear={clearCheckOutLane}
                  />

                  {checkOutState === 'empty' && receiptAtCurrentLot ? (
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 shrink-0">
                      <span role="status" className="text-xs font-semibold text-[var(--text-main)]">
                        {receiptAtCurrentLot.plate} · {receiptAtCurrentLot.paid ? 'Đã thu tiền mặt' : 'Phí gửi xe'}{' '}
                        {receiptAtCurrentLot.amount.toLocaleString('vi-VN')} ₫
                      </span>
                      {!receiptAtCurrentLot.paid && (
                        <CashPaymentButton
                          key={receiptAtCurrentLot.sessionId}
                          orderReferenceId={receiptAtCurrentLot.sessionId}
                          paymentType="SessionFee"
                          amount={receiptAtCurrentLot.amount}
                          lotId={receiptAtCurrentLot.lotId}
                          description={`phí gửi xe ${receiptAtCurrentLot.plate}`}
                          onPaid={() => setCheckoutReceipt((current) =>
                            current && current.sessionId === receiptAtCurrentLot.sessionId
                              ? { ...current, paid: true }
                              : current
                          )}
                        />
                      )}
                    </div>
                  ) : (
                    <>
                    {checkOutState !== 'empty' && (
                      <ExitCodeField
                        ticketType={checkOutData.ticketType}
                        value={exitCode}
                        onChange={setExitCode}
                        onLostTicket={() => setLostTicketOpen(true)}
                        disabled={submittingOut || !checkOutData.licensePlate.trim()}
                      />
                    )}
                    <ActionBar
                      mode="checkout"
                      uiState={checkOutState}
                      canConfirm={Boolean(checkOutData.licensePlate.trim()) && (!needsExitCode(checkOutData.ticketType) || Boolean(exitCode.trim()))}
                      isSubmitting={submittingOut}
                      onConfirm={() => handleConfirmCheckOut()}
                      onCancel={clearCheckOutLane}
                    />
                    </>
                  )}
                </div>
              </section>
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
          onConfirm={(reason) => handleConfirmCheckOut(false, reason)}
          onClose={() => setLostTicketOpen(false)}
        />
      )}
      {plateMismatchPrompt && (
        <ConfirmDialog
          title="Biển số không khớp"
          message="Biển số ra khác biển số vào. Vẫn cho xe ra?"
          confirmLabel="Vẫn cho xe ra"
          danger
          busy={submittingOut}
          onConfirm={() => handleConfirmCheckOut(true, lostTicketReasonRef.current)}
          onClose={() => setPlateMismatchPrompt(false)}
        />
      )}
    </div>
  );
};

export default StaffCheckInOutPage;
