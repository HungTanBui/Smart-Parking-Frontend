import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  ScanLine,
  RefreshCw,
  Trash2,
  Info,
} from 'lucide-react';
import {
  CheckInOutMode,
  CheckoutPaymentStatus,
  RecognitionResult,
  RecognitionState,
  peakSurchargeNote,
} from '@/services/api/checkin.service';
import { formatPeakLines, formatPenaltySurchargeLabel } from '@/services/api/pricing.types';

export interface VehicleInfoFormProps {
  mode: CheckInOutMode;
  uiState: RecognitionState;
  data: RecognitionResult;
  onChange: (updated: Partial<RecognitionResult>) => void;
  fileName?: string | null;
  onReprocess?: () => void;
  onSelectNew?: () => void;
  onClear?: () => void;
  isAlreadyInLot?: boolean;
  onViewEarlyBookingDetail?: () => void;
  checkoutPayment?: { fee: number | null; status?: CheckoutPaymentStatus };
}

export const VehicleInfoForm: React.FC<VehicleInfoFormProps> = ({
  mode,
  uiState,
  data,
  onChange,
  onReprocess,
  onSelectNew,
  onClear,
  isAlreadyInLot = false,
  onViewEarlyBookingDetail,
  checkoutPayment,
}) => {
  const isProcessing = uiState === 'processing';
  const isEmpty = uiState === 'empty';
  const isLowConfidence = uiState === 'low_confidence';
  const isError = uiState === 'error';
  const [feeDetailKey, setFeeDetailKey] = useState<string | null>(null);
  const feePopoverRef = useRef<HTMLDivElement>(null);
  const isTooEarly =
    mode === 'checkin' &&
    !isEmpty &&
    !isProcessing &&
    (data.bookingWarningCode === 'TOO_EARLY' ||
      Boolean(data.bookingMessage && data.bookingMessage.toLowerCase().includes('chỉ được vào sớm')));
  const earlyBookingTime = (() => {
    if (!isTooEarly || !data.bookingMessage) return null;
    const match = /bắt đầu lúc\s+(\d{1,2}:\d{2})(?:\s+(\d{2}\/\d{2}\/\d{4}))?/i.exec(data.bookingMessage);
    if (!match) return null;
    const [, hm, dmy] = match;
    return dmy ? `${hm} ${dmy}` : hm;
  })();
  const showFeeUnavailable = mode === 'checkout' && !isEmpty && !isProcessing && Boolean(data.feeUnavailable);

  const isPlateMatched =
    mode === 'checkin'
      ? Boolean(data.licensePlate.trim())
      : Boolean(
        data.licensePlate.trim() &&
        data.entryLicensePlate.trim() &&
        data.licensePlate.trim() === data.entryLicensePlate.trim()
      );

  // Helper tính styling ô nhập: Có dữ liệu -> nền trắng, chữ đậm; Chưa có / Disabled -> xám mờ
  const getInputClass = (hasValue: boolean, isDisabled?: boolean) => {
    if (isDisabled || !hasValue) {
      return (
        'w-full h-8 px-2 sm:px-2.5 rounded-md bg-[var(--bg-surface-2)] border border-[var(--border-main)]/60 text-xs sm:text-sm font-medium ' +
        'text-[var(--text-muted)] cursor-not-allowed placeholder:text-[var(--text-muted)] focus:outline-none transition-colors'
      );
    }
    return (
      'w-full h-8 px-2 sm:px-2.5 rounded-md bg-[var(--bg-surface)] border border-[var(--border-main)] text-xs sm:text-sm font-semibold ' +
      'text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)] transition-colors'
    );
  };

  const hasInDate = Boolean(!isEmpty && !isProcessing && data.checkInDate && data.checkInDate !== '--');
  const hasOutDate = Boolean(mode === 'checkout' && !isEmpty && !isProcessing && data.checkOutDate && data.checkOutDate !== '--');
  const hasSlot = Boolean(!isEmpty && !isProcessing && data.assignedSlot && data.assignedSlot !== '--');
  const hasInTime = Boolean(!isEmpty && !isProcessing && data.checkInTime && data.checkInTime !== '--:--:--');
  const hasOutTime = Boolean(mode === 'checkout' && !isEmpty && !isProcessing && data.checkOutTime && data.checkOutTime !== '--:--:--');
  const hasFee = mode === 'checkout' && !isEmpty && !isProcessing && !showFeeUnavailable &&
    (Boolean(data.sessionId) || data.estimatedFee > 0);
  const peakSurchargeVnd = hasFee ? Math.max(0, data.peakSurchargeVnd ?? 0) : 0;
  const penaltySurchargeVnd = hasFee ? Math.max(0, data.penaltySurchargeVnd ?? 0) : 0;
  // Prepaid and monthly tickets get the surcharge of the whole stay, before the prepaid part is taken off.
  const peakNote = hasFee ? peakSurchargeNote({ ...data, fee: data.estimatedFee }) : null;
  const peakRows = peakNote ? formatPeakLines(data.peakLines ?? []) : [];
  const currentFeeKey = hasFee ? `${data.sessionId || 'active'}:${data.estimatedFee}` : null;
  const isFeeDetailOpen = Boolean(currentFeeKey && feeDetailKey === currentFeeKey);

  useEffect(() => {
    if (!isFeeDetailOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (feePopoverRef.current && !feePopoverRef.current.contains(e.target as Node)) {
        setFeeDetailKey(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFeeDetailKey(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFeeDetailOpen]);
  const hasPlateIn = Boolean(!isEmpty && !isProcessing && data.licensePlate?.trim());
  const hasPlateEntry = Boolean(!isEmpty && !isProcessing && data.entryLicensePlate?.trim());
  const hasResolvedTicket = !isEmpty && !isProcessing &&
    (mode === 'checkin' ? hasPlateIn : Boolean(data.sessionId));
  const reportedTicketType = (data.ticketType || (data.reservationId ? 'Đặt trước' : 'Vãng lai')).trim();
  const normalizedTicketLower = reportedTicketType.toLowerCase();
  const ticketType =
    normalizedTicketLower === 'booking' || normalizedTicketLower === 'hourly'
      ? 'Đặt trước'
      : normalizedTicketLower === 'monthly'
        ? 'Vé tháng'
        : normalizedTicketLower === 'walkin' || normalizedTicketLower === 'walk-in'
          ? 'Vãng lai'
          : reportedTicketType;
  const displayedTicketType = mode === 'checkout' && !hasResolvedTicket ? '' : ticketType;
  const ticketFieldStyle =
    ticketType === 'Đặt trước'
      ? 'bg-emerald-100 border-emerald-500 text-emerald-950 dark:bg-emerald-700 dark:border-emerald-400 dark:text-white focus:border-emerald-600'
      : ticketType === 'Vé tháng'
        ? 'bg-sky-100 border-sky-500 text-sky-950 dark:bg-sky-700 dark:border-sky-400 dark:text-white focus:border-sky-600'
        : 'bg-white border-slate-300 text-slate-900 dark:bg-white dark:border-slate-300 dark:text-slate-900 focus:border-[var(--primary)]';

  return (
    <div className="rounded-md border border-[var(--border-main)] bg-[var(--bg-surface-2)] p-2.5 flex flex-col gap-2 shrink-0">
      {/* Hàng 1: Nút xử lý ảnh (bên trái) + Trạng thái xe (bên phải) - Chỗ cũ của chữ Làn Vào / Làn Ra */}
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-main)]">
        {/* Nút xử lý ảnh */}
        <div className="flex items-center gap-1.5 shrink-0">


          {onReprocess && (
            <button
              type="button"
              disabled={isProcessing || isEmpty || !data.fullImageUrl}
              onClick={onReprocess}
              className="px-2.5 py-1 rounded-md bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-medium text-[var(--text-main)] inline-flex items-center gap-1 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <ScanLine className="size-3" />
              <span>Xử lý</span>
            </button>
          )}

          {onSelectNew && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={onSelectNew}
              className="px-2.5 py-1 rounded-md bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-medium text-[var(--text-main)] inline-flex items-center gap-1 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <RefreshCw className="size-3" />
              <span>Chọn lại</span>
            </button>
          )}

          {onClear && (
            <button
              type="button"
              disabled={isProcessing || isEmpty}
              onClick={onClear}
              className="px-2.5 py-1 rounded-md bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-medium text-[var(--status-occ)] inline-flex items-center gap-1 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Trash2 className="size-3" />
              <span>Xóa</span>
            </button>
          )}
        </div>

        {/* Trạng thái xe */}
        <div className="text-xs sm:text-sm font-semibold">
          {isEmpty ? (
            <span className="text-[var(--text-muted)]">Chờ xe...</span>
          ) : isProcessing ? (
            <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
              <Loader2 className="size-3.5 animate-spin text-[var(--primary)]" />
              <span>Đang đọc...</span>
            </span>
          ) : isError ? (
            <span className="text-[var(--status-occ)]">Lỗi đọc biển</span>
          ) : data.isParkedInOtherLot ? (
            <span className="px-2 py-0.5 text-[var(--status-occ)] font-bold inline-flex items-center gap-1">
              <span>{data.activeLotName ? `Đang ở ${data.activeLotName}` : 'Đang ở bãi khác'}</span>
            </span>
          ) : !isPlateMatched ? (
            <span className="text-[var(--status-occ)]">Sai lệch biển số</span>
          ) : isTooEarly ? (
            <span className="inline-flex items-center gap-1.5 flex-wrap justify-end text-[var(--status-res-text)]">
              <span>
                {earlyBookingTime ? `Chưa đến giờ đã đặt: ${earlyBookingTime}` : 'Chưa đến giờ đã đặt'}
              </span>
              {onViewEarlyBookingDetail && (
                <button
                  type="button"
                  onClick={onViewEarlyBookingDetail}
                  className="bg-transparent border-0 p-0 text-xs font-medium italic text-[var(--primary)] hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
                >
                  chi tiết
                </button>
              )}
            </span>
          ) : isLowConfidence ? (
            <span className="text-[var(--status-res-text)]">Cần kiểm tra</span>
          ) : mode === 'checkin' && isAlreadyInLot ? (
            <span className="px-2 py-0.5 text-[var(--status-occ)] font-bold inline-flex items-center gap-1 ">
              <span>Đã ở trong bãi</span>
            </span>
          ) : mode === 'checkin' && data.barrierOpened === true ? (
            <span className="text-[var(--status-avail-text)] font-semibold inline-flex items-center gap-1">
              <CheckCircle2 className="size-3.5" />
              <span>{data.barrierMessage || 'Đã mở barrier'}</span>
            </span>
          ) : mode === 'checkin' && data.barrierOpened === false && data.barrierMessage ? (
            <span className="text-[var(--status-res-text)] font-semibold inline-flex items-center gap-1">
              <AlertTriangle className="size-3.5" />
              <span>{data.barrierMessage}</span>
            </span>
          ) : (
            <span className="text-[var(--status-avail-text)] font-semibold">
              {mode === 'checkin' ? 'Mời Xe Vào' : 'Mời Xe Ra'}
            </span>
          )}
        </div>
      </div>

      {/* Hàng 2: KHU VỰC BIỂN SỐ */}
      <div className="p-2 rounded-md bg-[var(--bg-surface)] border border-[var(--border-main)] min-h-[58px] flex flex-col justify-center">
        {mode === 'checkin' ? (
          <div className="grid grid-cols-11 gap-1.5 sm:gap-2 items-end">
            <div className="col-span-6 flex flex-col gap-0.5">
              <label
                htmlFor="plate-in-checkin"
                className={`text-[10px] sm:text-[11px] font-medium ${!isProcessing ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'
                  }`}
              >
                Biển Số Xe Vào
              </label>
              <input
                id="plate-in-checkin"
                type="text"
                disabled={isProcessing}
                value={isProcessing ? '' : data.licensePlate}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  onChange({
                    licensePlate: val,
                    entryLicensePlate: val,
                    status: isEmpty ? 'needs_review' : (val.trim() ? 'valid' : 'needs_review'),
                  });
                }}
                placeholder="Nhập biển số..."
                className={`w-full h-8 sm:h-8.5 px-2 sm:px-2.5 rounded-md border text-xs sm:text-sm md:text-base font-semibold uppercase transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${isProcessing
                  ? 'bg-[var(--bg-surface-2)] border-[var(--border-main)]/60 text-[var(--text-muted)] cursor-not-allowed'
                  : `bg-[var(--bg-surface)] border-[var(--border-main)] focus:border-[var(--primary)] ${isError ? 'text-[var(--status-occ)]' : 'text-[var(--text-main)]'}`
                  }`}
              />
            </div>

            <div className="col-span-1 h-8 sm:h-8.5 flex items-center justify-center">
              {!isEmpty && !isProcessing && (
                <>
                  {isError || !data.licensePlate.trim() ? (
                    <XCircle
                      className="size-4 sm:size-5 text-[var(--status-occ)]"
                      aria-label="Lỗi biển số"
                    />
                  ) : (
                    <CheckCircle2
                      className="size-4 sm:size-5 text-[var(--status-avail-text)]"
                      aria-label="Hợp lệ"
                    />
                  )}
                </>
              )}
            </div>

            <div className="col-span-4 flex flex-col gap-0.5">
              <span
                className={`text-[10px] sm:text-[11px] font-medium truncate ${!isEmpty && !isProcessing && (data.confidence > 0 || Boolean(data.licensePlate.trim()))
                  ? 'text-[var(--text-main)]'
                  : 'text-[var(--text-muted)]'
                  }`}
              >
                Độ tin cậy nhận diện
              </span>
              <div
                className={`h-8 sm:h-8.5 px-1.5 sm:px-2.5 rounded-md border flex items-center justify-center text-xs sm:text-sm font-semibold transition-colors ${!isEmpty && !isProcessing && (data.confidence > 0 || data.autoAccepted || data.status === 'valid')
                  ? 'bg-[var(--bg-surface)] border-[var(--border-main)] text-[var(--status-avail-text)]'
                  : !isEmpty && !isProcessing && data.licensePlate.trim()
                    ? 'bg-[var(--bg-surface)] border-[var(--border-main)] text-[var(--status-res-text)]'
                    : 'bg-[var(--bg-surface-2)] border-[var(--border-main)]/60 text-[var(--text-muted)]'
                  }`}
              >
                {isEmpty || isProcessing
                  ? '--'
                  : data.confidence > 0
                    ? `${data.confidence}%`
                    : data.licensePlate.trim()
                      ? (data.autoAccepted || data.status === 'valid' ? 'Tự động chấp nhận' : 'Cần duyệt tay')
                      : '--'}
              </div>
            </div>
          </div>
        ) : (
          /* Làn Ra: Trích xuất đồng thời Biển Số Xe Vào & Biển Số Xe Ra để so sánh trực tiếp */
          <div className="grid grid-cols-11 gap-1.5 sm:gap-2 items-end">
            <div className="col-span-5 flex flex-col gap-0.5">
              <label
                htmlFor="plate-in-checkout"
                className={`text-[10px] sm:text-[11px] font-medium truncate ${hasPlateEntry ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'
                  }`}
              >
                Biển Số Xe Vào
              </label>
              <input
                id="plate-in-checkout"
                type="text"
                disabled={isProcessing || isEmpty}
                value={isEmpty || isProcessing ? '' : data.entryLicensePlate}
                onChange={(e) =>
                  onChange({ entryLicensePlate: e.target.value.toUpperCase() })
                }
                placeholder="--"
                className={`w-full h-8 sm:h-8.5 px-2 sm:px-2.5 rounded-md border text-xs sm:text-sm md:text-base font-semibold uppercase transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${hasPlateEntry
                  ? `bg-[var(--bg-surface)] border-[var(--border-main)] focus:border-[var(--primary)] ${isError || !isPlateMatched ? 'text-[var(--status-occ)]' : 'text-[var(--text-main)]'}`
                  : 'bg-[var(--bg-surface-2)] border-[var(--border-main)]/60 text-[var(--text-muted)] cursor-not-allowed'
                  }`}
              />
            </div>

            <div className="col-span-1 h-8 sm:h-8.5 flex items-center justify-center">
              {!isEmpty && !isProcessing && (
                <>
                  {isError || !data.licensePlate.trim() ? (
                    <XCircle
                      className="size-4 sm:size-5 text-[var(--status-occ)]"
                      aria-label="Lỗi biển số"
                    />
                  ) : !isPlateMatched || isLowConfidence ? (
                    <AlertTriangle
                      className="size-4 sm:size-5 text-[var(--status-res-text)]"
                      aria-label="Biển số không khớp"
                    />
                  ) : (
                    <CheckCircle2
                      className="size-4 sm:size-5 text-[var(--status-avail-text)]"
                      aria-label="Khớp biển số"
                    />
                  )}
                </>
              )}
            </div>

            <div className="col-span-5 flex flex-col gap-0.5">
              <label
                htmlFor="plate-out-checkout"
                className={`text-[10px] sm:text-[11px] font-medium truncate ${!isProcessing ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'
                  }`}
              >
                Biển Số Xe Ra
              </label>
              <input
                id="plate-out-checkout"
                type="text"
                disabled={isProcessing}
                value={isProcessing ? '' : data.licensePlate}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  onChange({
                    licensePlate: val,
                    status: isEmpty ? 'needs_review' : (val.trim() ? 'valid' : 'needs_review'),
                  });
                }}
                placeholder="Nhập biển số..."
                className={`w-full h-8 sm:h-8.5 px-2 sm:px-2.5 rounded-md border text-xs sm:text-sm md:text-base font-semibold uppercase transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${isProcessing
                  ? 'bg-[var(--bg-surface-2)] border-[var(--border-main)]/60 text-[var(--text-muted)] cursor-not-allowed'
                  : `bg-[var(--bg-surface)] border-[var(--border-main)] focus:border-[var(--primary)] ${isError ? 'text-[var(--status-occ)]' : 'text-[var(--text-main)]'}`
                  }`}
              />
            </div>
          </div>
        )}
      </div>

      {/* Hàng 3: Lưới thông tin Ngày/Giờ Vào - Ra - Slot - Giá Vé */}
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
        <div className="flex flex-col gap-0.5">
          <span className={`text-[10px] font-medium ${hasInDate ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'}`}>
            Ngày Vào
          </span>
          <input
            type="text"
            aria-label={`Ngày vào ${mode}`}
            disabled={isProcessing || isEmpty}
            value={isEmpty || isProcessing ? '' : data.checkInDate}
            onChange={(e) => onChange({ checkInDate: e.target.value })}
            placeholder="--"
            className={getInputClass(hasInDate, isProcessing || isEmpty)}
          />
        </div>

        <div className="flex flex-col gap-0.5">
          <span className={`text-[10px] font-medium ${hasOutDate ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'}`}>
            Ngày Ra
          </span>
          <input
            type="text"
            aria-label={`Ngày ra ${mode}`}
            disabled={isProcessing || isEmpty || mode === 'checkin'}
            value={
              isEmpty || isProcessing || mode === 'checkin'
                ? ''
                : data.checkOutDate
            }
            onChange={(e) => onChange({ checkOutDate: e.target.value })}
            placeholder="--"
            className={getInputClass(hasOutDate, isProcessing || isEmpty || mode === 'checkin')}
          />
        </div>

        {mode === 'checkin' && (
          <div className="flex flex-col gap-0.5">
            <span className={`text-[10px] font-medium ${!isProcessing || hasSlot ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'}`}>
              Ô đỗ
            </span>
            <input
              type="text"
              aria-label={`Slot ${mode}`}
              disabled={isProcessing}
              value={isProcessing ? '' : data.assignedSlot}
              onChange={(e) =>
                onChange({ assignedSlot: e.target.value.toUpperCase() })
              }
              placeholder="Nhập ô..."
              className={`${getInputClass(true, isProcessing)} uppercase`}
            />
          </div>
        )}

        <div className="flex flex-col gap-0.5">
          <span className={`text-[10px] font-medium ${hasInTime ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'}`}>
            Giờ Vào
          </span>
          <input
            type="text"
            aria-label={`Giờ vào ${mode}`}
            disabled={isProcessing || isEmpty}
            value={isEmpty || isProcessing ? '' : data.checkInTime}
            onChange={(e) => onChange({ checkInTime: e.target.value })}
            placeholder="--:--:--"
            className={getInputClass(hasInTime, isProcessing || isEmpty)}
          />
        </div>

        <div className="flex flex-col gap-0.5">
          <span className={`text-[10px] font-medium ${hasOutTime ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'}`}>
            Giờ Ra
          </span>
          <input
            type="text"
            aria-label={`Giờ ra ${mode}`}
            disabled={isProcessing || isEmpty || mode === 'checkin'}
            value={
              isEmpty || isProcessing || mode === 'checkin'
                ? ''
                : data.checkOutTime
            }
            onChange={(e) => onChange({ checkOutTime: e.target.value })}
            placeholder="--:--:--"
            className={getInputClass(hasOutTime, isProcessing || isEmpty || mode === 'checkin')}
          />
        </div>

        <div className={`flex min-w-0 flex-col gap-0.5 ${mode === 'checkout' ? 'col-start-3 row-start-1' : ''}`}>
          <span className={`text-[10px] font-medium ${!isEmpty && !isProcessing ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'}`}>
            Loại Vé
          </span>
          <select
            aria-label={`Loại vé ${mode}`}
            data-ticket-type={displayedTicketType || undefined}
            disabled
            value={displayedTicketType}
            title={hasResolvedTicket ? 'Loại vé được hệ thống tự động xác định theo biển số' : undefined}
            className={`w-full h-8 px-2 rounded-md border text-xs font-semibold transition-colors focus:outline-none appearance-none cursor-not-allowed ${hasResolvedTicket
              ? `${ticketFieldStyle} disabled:opacity-100`
              : 'bg-[var(--bg-surface-2)] border-[var(--border-main)]/60 text-[var(--text-muted)]'
              }`}
          >
            {mode === 'checkout' && <option value="">--</option>}
            <option value="Vãng lai" className="bg-white text-slate-900">Vãng lai</option>
            <option value="Đặt trước" className="bg-white text-slate-900">Đặt trước</option>
            <option value="Vé tháng" className="bg-white text-slate-900">Vé tháng</option>
          </select>
        </div>

        {mode === 'checkout' && (
          <div className="min-w-0 flex flex-col gap-0.5">
            <label
              htmlFor="checkout-fee-input"
              className={`text-[10px] font-medium ${hasFee ? 'text-[var(--text-main)]' : 'text-[var(--text-muted)]'
                }`}
            >
              Phí gửi xe
            </label>
            <div ref={feePopoverRef} className="relative">
              <input
                id="checkout-fee-input"
                type="text"
                readOnly
                aria-label="Phí gửi xe checkout"
                aria-describedby={showFeeUnavailable ? `fee-unavailable-${mode}` : undefined}
                disabled={isProcessing || (isEmpty && !checkoutPayment)}
                value={checkoutPayment?.fee != null ? `${checkoutPayment.fee.toLocaleString('vi-VN')} ₫` : hasFee ? `${data.estimatedFee.toLocaleString('vi-VN')} ₫` : ''}
                placeholder="--"
                className={`${getInputClass(hasFee, isProcessing || isEmpty)} ${hasFee ? '!text-[var(--primary)] font-semibold pr-7' : ''
                  }`}
              />
              {hasFee && (
                <button
                  type="button"
                  onClick={() =>
                    setFeeDetailKey((prev) =>
                      prev === currentFeeKey ? null : currentFeeKey
                    )
                  }
                  aria-label="Chi tiết phí gửi xe"
                  aria-expanded={isFeeDetailOpen}
                  title="Xem chi tiết phí gửi xe"
                  className="absolute right-1 top-1/2 -translate-y-1/2 size-6 rounded flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                >
                  <Info className="size-3.5" aria-hidden="true" />
                </button>
              )}
              {!checkoutPayment && hasFee && data.autoPayEligible && (
                <p role="status" className="mt-0.5 text-xs text-[var(--status-avail-text)]">Thanh toán bằng SPACEIN</p>
              )}
              {checkoutPayment?.status === 'Wallet' && (
                <p role="status" className="mt-0.5 text-xs text-[var(--status-avail-text)]">Đã thanh toán bằng SPACEIN</p>
              )}
              {checkoutPayment?.status === 'Pending' && (
                <p role="status" className="mt-0.5 text-xs text-[var(--warning-card-title)]">Đang kiểm tra thanh toán. Vui lòng chờ trước khi thu tiền.</p>
              )}
              {showFeeUnavailable && (
                <span id={`fee-unavailable-${mode}`} role="status" className="mt-0.5 block text-[11px] text-[var(--text-muted)]">
                  Phí sẽ được tính khi xác nhận check-out
                </span>
              )}
              {hasFee && (
                <span className="sr-only">
                  {data.estimatedFee.toLocaleString('vi-VN')} ₫
                </span>
              )}
              {hasFee && isFeeDetailOpen && (
                <div
                  role="dialog"
                  aria-label="Chi tiết phí gửi xe"
                  className="absolute right-0 bottom-full mb-1.5 z-40 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] p-3 shadow-xl text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-main)] font-bold text-[var(--text-main)]">
                    <span>Chi tiết phí gửi xe</span>
                    <span className="text-[var(--primary)] tabular-nums">
                      {data.estimatedFee.toLocaleString('vi-VN')} ₫
                    </span>
                  </div>
                  <div className="space-y-1 text-[11px] text-[var(--text-muted)]">
                    <div className="flex justify-between gap-2">
                      <span>Loại vé:</span>
                      <span className="font-semibold text-[var(--text-main)]">{ticketType}</span>
                    </div>
                    {data.totalDuration && data.totalDuration !== '--' && (
                      <div className="flex justify-between gap-2">
                        <span>Thời gian gửi:</span>
                        <span className="font-semibold text-[var(--text-main)] tabular-nums">{data.totalDuration}</span>
                      </div>
                    )}
                    {peakNote && (
                      <div id="checkout-peak-surcharge" data-testid="checkout-peak-surcharge" className="pt-1 border-t border-dashed border-[var(--border-main)] space-y-0.5">
                        <div className="text-[var(--text-main)] font-medium">
                          {peakNote === 'wholeStay'
                            ? `Phí theo thời gian cả lượt (trước khi trừ trả trước) gồm phụ thu ${peakSurchargeVnd.toLocaleString('vi-VN')} ₫`
                            : `Gồm phụ thu ${peakSurchargeVnd.toLocaleString('vi-VN')} ₫`}
                        </div>
                        {peakRows.map((row) => (
                          <span key={row.key} data-testid="checkout-peak-line" className="block">
                            {row.label}: {row.amount.toLocaleString('vi-VN')} ₫
                          </span>
                        ))}
                      </div>
                    )}
                    {penaltySurchargeVnd > 0 && (
                      <div
                        data-testid="checkout-penalty-surcharge"
                        className="pt-1 border-t border-dashed border-[var(--border-main)] flex items-center justify-between gap-2 text-[var(--danger-text)] font-medium"
                      >
                        <span>{formatPenaltySurchargeLabel(data.penaltyStartUtc)}</span>
                        <span className="tabular-nums font-semibold">
                          {penaltySurchargeVnd.toLocaleString('vi-VN')} ₫
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VehicleInfoForm;
