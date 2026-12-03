import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { SessionImage } from './SessionImage';
import { LostTicketDocumentsSection } from './LostTicketDocumentsSection';
import {
  X,
  Clock,
  Car,
  MapPin,
  Calendar,
  UserCheck,
  Banknote,
  RefreshCw,
  ZoomIn,
  Ticket,
  Copy,
  Check,
} from 'lucide-react';
import {
  checkinService,
  resolveSessionImageUrl,
  SessionDetailData,
  SessionHistoryItem,
  SlotViolationRecord,
  peakSurchargeNote,
} from '@/services/api/checkin.service';
import { formatPeakLines, formatPenaltySurchargeLabel } from '@/services/api/pricing.types';
import { formatVnDateTime } from '@/utils/dateTime';
import { useUserStore } from '@/stores/useUserStore';

export interface SessionDetailModalProps {
  session: SessionHistoryItem | null;
  onClose: () => void;
}

export const SessionDetailModal: React.FC<SessionDetailModalProps> = ({
  session,
  onClose,
}) => {
  const { fullName, userName } = useUserStore();
  const [detail, setDetail] = useState<SessionDetailData | null>(null);
  const [violations, setViolations] = useState<SlotViolationRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [entryFullError, setEntryFullError] = useState(false);
  const [entryPlateError, setEntryPlateError] = useState(false);
  const [exitFullError, setExitFullError] = useState(false);
  const [exitPlateError, setExitPlateError] = useState(false);
  const [zoomImage, setZoomImage] = useState<{ sessionId: string; src: string; title: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setCopied(false);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    if (!session) {
      setDetail(null);
      setViolations([]);
      return;
    }

    setEntryFullError(false);
    setEntryPlateError(false);
    setExitFullError(false);
    setExitPlateError(false);

    let isMounted = true;
    setIsLoading(true);

    checkinService.getSessionViolations?.(session.id)?.then((list) => {
      if (isMounted) setViolations(list);
    });

    checkinService
      .getSessionDetail(session.id)
      .then((data) => {
        if (isMounted) {
          if (data) {
            setDetail(data);
          } else {
            // Fallback to basic session info from list
            setDetail({
              id: session.id,
              sessionCode: session.sessionCode,
              parkingLotId: '',
              slotId: '',
              slotCode: session.slotCode,
              vehicleType: session.vehicleType,
              status: session.status,
              entryLicensePlate: session.entryLicensePlate,
              entryConfidence: session.entryConfidence,
              entryDate: session.checkInDate,
              entryTime: session.checkInTime,
              entryFullImageUrl: session.entryFullImageUrl,
              entryCroppedPlateUrl: session.entryCroppedPlateUrl,
              checkInStaffName: session.checkInStaffName,
              exitLicensePlate: session.exitLicensePlate,
              exitConfidence: session.exitConfidence,
              exitDate: session.checkOutDate,
              exitTime: session.checkOutTime,
              exitFullImageUrl: session.exitFullImageUrl,
              exitCroppedPlateUrl: session.exitCroppedPlateUrl,
              checkOutStaffName: session.checkOutStaffName,
              isPlateMatched: session.isPlateMatched,
              totalDuration: session.totalDuration,
              totalFeeVnd: session.totalFee,
              reservationId: session.reservationId,
              ticketType: session.ticketType,
              peakSurchargeVnd: session.peakSurchargeVnd,
              penaltySurchargeVnd: session.penaltySurchargeVnd,
              penaltyStartUtc: session.penaltyStartUtc,
            });
          }
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [session]);

  // Handle ESC key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!session) return null;

  const activeZoomImage = zoomImage?.sessionId === session.id ? zoomImage : null;

  const data = detail || {
    id: session.id,
    sessionCode: session.sessionCode,
    parkingLotId: '',
    slotId: '',
    slotCode: session.slotCode,
    vehicleType: session.vehicleType,
    status: session.status,
    entryLicensePlate: session.entryLicensePlate,
    entryConfidence: session.entryConfidence,
    entryDate: session.checkInDate,
    entryTime: session.checkInTime,
    entryFullImageUrl: session.entryFullImageUrl,
    entryCroppedPlateUrl: session.entryCroppedPlateUrl,
    checkInStaffName: session.checkInStaffName,
    exitLicensePlate: session.exitLicensePlate,
    exitConfidence: session.exitConfidence,
    exitDate: session.checkOutDate,
    exitTime: session.checkOutTime,
    exitFullImageUrl: session.exitFullImageUrl,
    exitCroppedPlateUrl: session.exitCroppedPlateUrl,
    checkOutStaffName: session.checkOutStaffName,
    isPlateMatched: session.isPlateMatched,
    totalDuration: session.totalDuration,
    totalFeeVnd: session.totalFee,
    reservationId: session.reservationId,
    ticketType: session.ticketType,
    peakSurchargeVnd: session.peakSurchargeVnd,
    penaltySurchargeVnd: session.penaltySurchargeVnd,
    penaltyStartUtc: session.penaltyStartUtc,
  };

  const isActive = data.status.toLowerCase() === 'active';
  const peakSurchargeVnd = isActive ? 0 : Math.max(0, data.peakSurchargeVnd ?? 0);
  const penaltySurchargeVnd = isActive ? 0 : Math.max(0, data.penaltySurchargeVnd ?? 0);
  const peakNote = isActive ? null : peakSurchargeNote({ ...data, fee: data.totalFeeVnd ?? 0 });
  // Lines exist only for completed sessions; the list item carries the amount alone.
  const peakRows = peakNote && 'peakLines' in data ? formatPeakLines(data.peakLines ?? []) : [];
  const currentStaffFullName =
    fullName ||
    (userName && userName !== 'Khách hàng' && userName !== 'Khách vãng lai'
      ? userName
      : '');
  const displayCheckInStaff =
    data.checkInStaffName || currentStaffFullName || 'Nhân viên trực ca';
  const displayCheckOutStaff = isActive
    ? '--'
    : data.checkOutStaffName || currentStaffFullName || 'Nhân viên trực ca';

  const entryFullSrc = resolveSessionImageUrl(data.entryFullImageUrl);
  const entryPlateSrc = resolveSessionImageUrl(data.entryCroppedPlateUrl);
  const exitFullSrc = resolveSessionImageUrl(data.exitFullImageUrl);
  const exitPlateSrc = resolveSessionImageUrl(data.exitCroppedPlateUrl);

  const handleCopyTicketCode = async () => {
    const code = data.sessionCode?.trim();
    if (!code) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      } else {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (!ok) throw new Error('copy_failed');
      }
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
      toast.success(`Đã sao chép mã vé ${code}`);
    } catch {
      toast.error('Không thể sao chép mã vé.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-session-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs transition-opacity"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-main)] shadow-xl overflow-hidden transition-all">
        {/* Header Modal - Màu xanh dương khi đang đỗ trong bãi, xanh lá khi đã ra bãi */}
        <div
          className={`flex items-center justify-between px-4 sm:px-6 py-3 border-b border-[var(--border-main)] ${
            isActive ? 'bg-blue-600' : 'bg-[var(--primary)]'
          } text-white shrink-0`}
        >
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <span
              className="text-sm sm:text-base font-semibold tracking-tight text-white truncate"
              id="modal-session-title"
            >
              {isActive ? 'Đang đỗ trong bãi' : 'Đã ra bãi'}
            </span>
            {isLoading && (
              <RefreshCw className="size-3.5 animate-spin text-white/80" />
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết phiên"
            className="p-1.5 rounded-md hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="size-4 sm:size-5" />
          </button>
        </div>

        {/* Nội dung Modal - Scroll được */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 flex flex-col gap-5">
          {/* 1. KHUNG ĐỐI CHIẾU 4 ẢNH (2 CỘT CỐ ĐỊNH KÍCH THƯỚC, OBJECT-CONTAIN) */}
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Hình ảnh đối chiếu AI
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              {/* CỘT TRÁI: LÚC VÀO */}
              <div className="flex flex-col gap-2 p-2.5 sm:p-3 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface-2)]">
                <div className="flex items-center justify-between pb-1.5 border-b border-[var(--border-main)]/60">
                  <span className="text-xs font-semibold text-[var(--text-main)]">
                    Hình ảnh lúc vào
                  </span>
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    Độ tin cậy: {data.entryConfidence ? `${data.entryConfidence}%` : '--'}
                  </span>
                </div>

                <div className="flex flex-col gap-2 h-[260px] sm:h-[300px]">
                  {/* Ảnh toàn xe vào (flex-[2]) */}
                  <div
                    className={`relative flex-[2] w-full min-h-0 border border-[var(--border-main)] bg-[var(--bg-page)] rounded-none overflow-hidden flex items-center justify-center ${
                      entryFullSrc && !entryFullError ? 'cursor-zoom-in group/img' : ''
                    }`}
                    onClick={() => {
                      if (entryFullSrc && !entryFullError) {
                        setZoomImage({ sessionId: session.id, src: entryFullSrc, title: 'Ảnh toàn xe lúc vào' });
                      }
                    }}
                  >
                    {entryFullSrc && !entryFullError ? (
                      <>
                        <SessionImage
                          src={entryFullSrc}
                          alt="Toàn xe lúc vào"
                          onError={() => setEntryFullError(true)}
                          className="absolute inset-0 w-full h-full object-contain group-hover/img:scale-105 transition-transform duration-200"
                        />
                        <div className="absolute inset-0 bg-black/0 group-hover/img:bg-black/25 flex items-center justify-center opacity-0 group-hover/img:opacity-100 transition-all pointer-events-none">
                          <span className="px-2.5 py-1 rounded-full bg-black/70 text-white text-[11px] font-semibold flex items-center gap-1 shadow-md">
                            <ZoomIn size={12} /> Phóng to
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-[var(--text-muted)] text-xs text-center px-2">
                        <Car className="size-6 stroke-1" />
                        <span>Chưa có ảnh toàn xe vào</span>
                      </div>
                    )}
                  </div>

                  {/* Ảnh cắt biển số xe vào (flex-[1] - cao bằng 1/2) */}
                  <div
                    className={`relative flex-[1] w-full min-h-0 border border-[var(--border-main)] bg-[var(--bg-page)] rounded-none overflow-hidden flex items-center justify-center ${
                      entryPlateSrc && !entryPlateError ? 'cursor-zoom-in group/img' : ''
                    }`}
                    onClick={() => {
                      if (entryPlateSrc && !entryPlateError) {
                        setZoomImage({ sessionId: session.id, src: entryPlateSrc, title: `Ảnh biển số lúc vào (${data.entryLicensePlate || ''})` });
                      }
                    }}
                  >
                    {entryPlateSrc && !entryPlateError ? (
                      <>
                        <SessionImage
                          src={entryPlateSrc}
                          alt="Cắt biển số lúc vào"
                          onError={() => setEntryPlateError(true)}
                          className="absolute inset-0 w-full h-full object-contain group-hover/img:scale-105 transition-transform duration-200"
                        />
                        <div className="absolute inset-0 bg-black/0 group-hover/img:bg-black/25 flex items-center justify-center opacity-0 group-hover/img:opacity-100 transition-all pointer-events-none">
                          <span className="px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-semibold flex items-center gap-1 shadow-md">
                            <ZoomIn size={11} /> Phóng to
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="flex items-center gap-1 text-[var(--text-muted)] text-xs text-center px-2">
                        <span>Biển số vào: {data.entryLicensePlate || '--'}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* CỘT PHẢI: LÚC RA */}
              <div className="flex flex-col gap-2 p-2.5 sm:p-3 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface-2)]">
                <div className="flex items-center justify-between pb-1.5 border-b border-[var(--border-main)]/60">
                  <span className="text-xs font-semibold text-[var(--text-main)]">
                    Hình ảnh lúc ra
                  </span>
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    {isActive
                      ? 'Chưa check-out'
                      : data.exitConfidence
                        ? `Độ tin cậy: ${data.exitConfidence}%`
                        : '--'}
                  </span>
                </div>

                <div className="flex flex-col gap-2 h-[260px] sm:h-[300px]">
                  {isActive ? (
                    /* Xe chưa ra bãi */
                    <div className="w-full h-full border border-dashed border-[var(--border-main)] bg-[var(--bg-page)] flex flex-col items-center justify-center gap-2 p-4 text-center">
                      <Clock className="size-8 text-[var(--text-muted)] stroke-1" />
                      <span className="text-xs font-semibold text-[var(--text-main)]">
                        Xe đang đỗ trong bãi
                      </span>
                    </div>
                  ) : (
                    /* Xe đã ra bãi */
                    <>
                      {/* Ảnh toàn xe ra (flex-[2]) */}
                      <div
                        className={`relative flex-[2] w-full min-h-0 border border-[var(--border-main)] bg-[var(--bg-page)] rounded-none overflow-hidden flex items-center justify-center ${
                          exitFullSrc && !exitFullError ? 'cursor-zoom-in group/img' : ''
                        }`}
                        onClick={() => {
                          if (exitFullSrc && !exitFullError) {
                            setZoomImage({ sessionId: session.id, src: exitFullSrc, title: 'Ảnh toàn xe lúc ra' });
                          }
                        }}
                      >
                        {exitFullSrc && !exitFullError ? (
                          <>
                            <SessionImage
                              src={exitFullSrc}
                              alt="Toàn xe lúc ra"
                              onError={() => setExitFullError(true)}
                              className="absolute inset-0 w-full h-full object-contain group-hover/img:scale-105 transition-transform duration-200"
                            />
                            <div className="absolute inset-0 bg-black/0 group-hover/img:bg-black/25 flex items-center justify-center opacity-0 group-hover/img:opacity-100 transition-all pointer-events-none">
                              <span className="px-2.5 py-1 rounded-full bg-black/70 text-white text-[11px] font-semibold flex items-center gap-1 shadow-md">
                                <ZoomIn size={12} /> Phóng to
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="flex flex-col items-center gap-1 text-[var(--text-muted)] text-xs text-center px-2">
                            <Car className="size-6 stroke-1" />
                            <span>Chưa có ảnh toàn xe ra</span>
                          </div>
                        )}
                      </div>

                      {/* Ảnh cắt biển số xe ra (flex-[1] - cao bằng 1/2) */}
                      <div
                        className={`relative flex-[1] w-full min-h-0 border border-[var(--border-main)] bg-[var(--bg-page)] rounded-none overflow-hidden flex items-center justify-center ${
                          exitPlateSrc && !exitPlateError ? 'cursor-zoom-in group/img' : ''
                        }`}
                        onClick={() => {
                          if (exitPlateSrc && !exitPlateError) {
                            setZoomImage({ sessionId: session.id, src: exitPlateSrc, title: `Ảnh biển số lúc ra (${data.exitLicensePlate || ''})` });
                          }
                        }}
                      >
                        {exitPlateSrc && !exitPlateError ? (
                          <>
                            <SessionImage
                              src={exitPlateSrc}
                              alt="Cắt biển số lúc ra"
                              onError={() => setExitPlateError(true)}
                              className="absolute inset-0 w-full h-full object-contain group-hover/img:scale-105 transition-transform duration-200"
                            />
                            <div className="absolute inset-0 bg-black/0 group-hover/img:bg-black/25 flex items-center justify-center opacity-0 group-hover/img:opacity-100 transition-all pointer-events-none">
                              <span className="px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-semibold flex items-center gap-1 shadow-md">
                                <ZoomIn size={11} /> Phóng to
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="flex items-center gap-1 text-[var(--text-muted)] text-xs text-center px-2">
                            <span>Biển số ra: {data.exitLicensePlate || '--'}</span>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 2. BẢNG THÔNG TIN CHI TIẾT PHIÊN GỬI XE (TIÊU ĐỀ Ở NGOÀI, BÊN TRONG CHỈ CHỨA NỘI DUNG) */}
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Thông số chi tiết phiên
            </h3>

            {/* Khung nội dung chi tiết phiên gửi xe (hỗ trợ Dark Mode trên màn hình, giữ nền trắng khi in) */}
            <div className="p-3.5 sm:p-5 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-main)] print:border-black print:bg-white print:text-slate-900 shadow-xs">
              {/* Mã vé & nút sao chép nhanh */}
              <div className="flex flex-col gap-1.5 mb-3.5 sm:mb-4">
                <span className="text-[11px] font-semibold text-[var(--text-muted)] print:text-slate-700 flex items-center gap-1.5 uppercase tracking-wide">
                  <Ticket className="size-3.5 text-[var(--primary)] print:text-black shrink-0" aria-hidden="true" />
                  Mã vé
                </span>
                <div className="h-11 px-3 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] print:border-black print:bg-white flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm sm:text-base text-[var(--text-main)] print:text-black tracking-wider tabular-nums truncate">
                    {data.sessionCode || '--'}
                  </span>
                  {data.sessionCode && (
                    <button
                      type="button"
                      onClick={() => void handleCopyTicketCode()}
                      aria-label="Sao chép mã vé"
                      title="Sao chép mã vé"
                      className="p-1.5 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-main)] print:hidden transition-colors cursor-pointer shrink-0"
                    >
                      {copied ? (
                        <Check className="size-4 text-[var(--primary)]" aria-hidden="true" />
                      ) : (
                        <Copy className="size-4" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
                {/* 1. Biển số xe vào */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-[var(--text-muted)] print:text-slate-700 flex items-center gap-1.5 uppercase tracking-wide">
                    <Car className="size-3.5 text-[var(--primary)] print:text-black shrink-0" />
                    Biển số xe vào
                  </span>
                  <div className="h-11 px-3 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] print:border-black print:bg-white flex items-center">
                    <span className="font-semibold text-sm sm:text-base text-[var(--text-main)] print:text-black tracking-wider">
                      {data.entryLicensePlate || '--'}
                    </span>
                  </div>
                </div>

                {/* 2. Biển số xe ra */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-[var(--text-muted)] print:text-slate-700 flex items-center gap-1.5 uppercase tracking-wide">
                    <Car className="size-3.5 text-[var(--primary)] print:text-black shrink-0" />
                    Biển số xe ra
                  </span>
                  <div className="h-11 px-3 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] print:border-black print:bg-white flex items-center">
                    <span className="font-semibold text-sm sm:text-base text-[var(--text-main)] print:text-black tracking-wider">
                      {isActive ? '--' : (data.exitLicensePlate || '--')}
                    </span>
                  </div>
                </div>

                {/* 3. Vị trí ô đỗ */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-[var(--text-muted)] print:text-slate-700 flex items-center gap-1.5 uppercase tracking-wide">
                    <MapPin className="size-3.5 text-[var(--primary)] print:text-black shrink-0" />
                    Vị trí ô đỗ
                  </span>
                  <div className="h-11 px-3 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] print:border-black print:bg-white flex items-center">
                    <span className="font-semibold text-sm sm:text-base text-[var(--text-main)] print:text-black">
                      {data.slotCode || 'Bị phạt · Chưa gán ô'}
                    </span>
                  </div>
                </div>

                {/* 4. Thời điểm xe vào */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-[var(--text-muted)] print:text-slate-700 flex items-center gap-1.5 uppercase tracking-wide">
                    <Calendar className="size-3.5 text-[var(--primary)] print:text-black shrink-0" />
                    Thời điểm xe vào
                  </span>
                  <div className="h-11 px-3 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] print:border-black print:bg-white flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs sm:text-sm text-[var(--text-main)] print:text-black">
                      {data.entryTime}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--text-muted)] print:text-slate-600">
                      {data.entryDate}
                    </span>
                  </div>
                </div>

                {/* 5. Thời điểm xe ra */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-[var(--text-muted)] print:text-slate-700 flex items-center gap-1.5 uppercase tracking-wide">
                    <Calendar className="size-3.5 text-[var(--primary)] print:text-black shrink-0" />
                    Thời điểm xe ra
                  </span>
                  <div className="h-11 px-3 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] print:border-black print:bg-white flex items-center justify-between gap-2">
                    {!isActive && data.exitTime && data.exitDate ? (
                      <>
                        <span className="font-semibold text-xs sm:text-sm text-[var(--text-main)] print:text-black">
                          {data.exitTime}
                        </span>
                        <span className="text-[11px] font-medium text-[var(--text-muted)] print:text-slate-600">
                          {data.exitDate}
                        </span>
                      </>
                    ) : (
                      <span className="font-medium text-xs sm:text-sm text-[var(--text-dim)] print:text-slate-500">
                        --
                      </span>
                    )}
                  </div>
                </div>

                {violations.length > 0 && (
                  <div className="sm:col-span-2 flex flex-col gap-1.5 pt-1">
                    <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wide">
                      Lịch sử di dời (Đậu sai vị trí)
                    </span>
                    <div className="flex flex-col gap-2">
                      {violations.map((v) => (
                        <div
                          key={v.id}
                          className="p-2.5 rounded-md border border-amber-500/30 bg-amber-500/10 text-xs flex flex-col gap-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span>
                              Ô gốc <strong>{v.originalSlotCode}</strong> ·{' '}
                              {v.type === 'Overstay' ? (
                                <>Quá giờ tại <strong>{v.misplacedSlotCode || v.originalSlotCode}</strong></>
                              ) : (
                                <>Đậu sai tại <strong>{v.misplacedSlotCode}</strong></>
                              )}
                              {Boolean(v.targetPenaltySlotCode) && (
                                <> → Ô phạt <strong>{v.targetPenaltySlotCode}</strong></>
                              )}
                            </span>
                            <span className="font-semibold">
                              {v.status === 'Penalized'
                                ? 'Bị phạt · Chưa gán ô'
                                : v.status === 'PendingSlotRelease'
                                ? 'Đang xử lý gỡ ô'
                                : v.status === 'Relocated'
                                ? 'Đã di dời'
                                : v.status === 'PendingRelocation'
                                  ? 'Chờ di dời'
                                  : 'Đã hủy'}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                            {v.reportedAtUtc && <span>{formatVnDateTime(v.reportedAtUtc, { showSeconds: false })}</span>}
                            {v.reportedByStaffName && <span>· {v.reportedByStaffName}</span>}
                            {v.notes && <span>· Lý do: {v.notes}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 6. Tổng thời gian đỗ */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-[var(--text-muted)] print:text-slate-700 flex items-center gap-1.5 uppercase tracking-wide">
                    <Clock className="size-3.5 text-[var(--primary)] print:text-black shrink-0" />
                    Tổng thời gian đỗ
                  </span>
                  <div className="h-11 px-3 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] print:border-black print:bg-white flex items-center">
                    <span className="font-semibold text-xs sm:text-sm text-[var(--text-main)] print:text-black">
                      {data.totalDuration || '--'}
                    </span>
                  </div>
                </div>

                {/* 7. Nhân viên trực Làn Vào */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-[var(--text-muted)] print:text-slate-700 flex items-center gap-1.5 uppercase tracking-wide">
                    <UserCheck className="size-3.5 text-[var(--primary)] print:text-black shrink-0" />
                    Nhân viên trực Làn Vào
                  </span>
                  <div className="h-11 px-3 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] print:border-black print:bg-white flex items-center">
                    <span className="font-semibold text-xs sm:text-sm text-[var(--text-main)] print:text-black truncate" title={displayCheckInStaff}>
                      {displayCheckInStaff}
                    </span>
                  </div>
                </div>

                {/* 8. Nhân viên trực Làn Ra */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold text-[var(--text-muted)] print:text-slate-700 flex items-center gap-1.5 uppercase tracking-wide">
                    <UserCheck className="size-3.5 text-[var(--primary)] print:text-black shrink-0" />
                    Nhân viên trực Làn Ra
                  </span>
                  <div className="h-11 px-3 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] print:border-black print:bg-white flex items-center">
                    <span className="font-semibold text-xs sm:text-sm text-[var(--text-main)] print:text-black truncate" title={displayCheckOutStaff}>
                      {displayCheckOutStaff}
                    </span>
                  </div>
                </div>

                {/* 9. Tổng phí gửi xe */}
                <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-1">
                  <span className="text-[11px] font-semibold text-[var(--text-muted)] print:text-slate-700 flex items-center gap-1.5 uppercase tracking-wide">
                    <Banknote className="size-3.5 text-[var(--primary)] print:text-black shrink-0" />
                    Tổng phí gửi xe
                  </span>
                  <div className="h-11 px-3 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] print:border-black print:bg-white flex items-center">
                    <span className="font-semibold text-sm sm:text-base text-[var(--text-main)] print:text-black">
                      {isActive || data.feePendingReconciliation ? '--' : `${(data.totalFeeVnd ?? 0).toLocaleString('vi-VN')} ₫`}
                    </span>
                  </div>
                  {data.checkoutPaymentStatus === 'Wallet' && (
                    <p className="text-xs text-[var(--status-avail-text)]">Đã thanh toán bằng SPACEIN</p>
                  )}
                  {data.checkoutPaymentStatus === 'Pending' && (
                    <p className="text-xs text-[var(--warning-card-title)]">Đang kiểm tra thanh toán. Vui lòng chờ trước khi thu tiền.</p>
                  )}
                  {peakNote && (
                    <div data-testid="session-peak-surcharge" className="text-[11px] text-[var(--text-muted)] print:text-slate-700">
                      <span className="block font-semibold">
                        {peakNote === 'wholeStay'
                          ? `Phí theo thời gian cả lượt (trước khi trừ trả trước) gồm phụ thu ${peakSurchargeVnd.toLocaleString('vi-VN')} ₫`
                          : `Gồm phụ thu: ${peakSurchargeVnd.toLocaleString('vi-VN')} ₫`}
                      </span>
                      {peakRows.map((row) => (
                        <span key={row.key} data-testid="session-peak-line" className="block">
                          {row.label}: {row.amount.toLocaleString('vi-VN')} ₫
                        </span>
                      ))}
                    </div>
                  )}
                  {penaltySurchargeVnd > 0 && (
                    <div
                      data-testid="session-penalty-surcharge"
                      className="text-[11px] text-[var(--danger-text)] print:text-slate-700"
                    >
                      <span className="block font-semibold tabular-nums">
                        {formatPenaltySurchargeLabel(data.penaltyStartUtc)}: {penaltySurchargeVnd.toLocaleString('vi-VN')} ₫
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 3. ẢNH GIẤY TỜ MẤT VÉ (chỉ hiển thị khi phiên có ảnh hoặc lỗi tải) */}
          <LostTicketDocumentsSection
            sessionId={session.id}
            onPreviewImage={(img) => setZoomImage({ sessionId: session.id, ...img })}
          />
        </div>
      </div>

      {/* Modal phóng to ảnh (Lightbox Zoom) */}
      {activeZoomImage && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
          onClick={() => setZoomImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[92vh] w-full bg-[var(--bg-surface)] rounded-2xl overflow-hidden border border-[var(--border-main)] shadow-2xl p-3 sm:p-4 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--border-main)] shrink-0">
              <span className="text-sm sm:text-base font-bold text-[var(--text-main)] flex items-center gap-2">
                <ZoomIn size={16} className="text-[var(--primary)]" />
                {activeZoomImage.title}
              </span>
              <button
                type="button"
                onClick={() => setZoomImage(null)}
                className="p-1.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] border border-[var(--border-main)] transition-colors cursor-pointer"
                title="Đóng xem ảnh"
                aria-label="Đóng phóng to ảnh"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 min-h-0 flex items-center justify-center bg-black/10 rounded-xl p-2 overflow-hidden">
              <SessionImage
                src={activeZoomImage.src}
                alt={activeZoomImage.title}
                className="max-w-full max-h-[78vh] object-contain rounded-lg shadow-sm"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SessionDetailModal;
