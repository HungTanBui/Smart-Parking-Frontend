import React, { useState, useEffect } from 'react';
import { SessionImage } from '@/components/checkin/SessionImage';
import {
  X,
  Car,
  Clock,
  Calendar,
  CreditCard,
  AlertCircle,
  CheckCircle2,
  Maximize2,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { SpotInfo } from './SelectedSpotCard';
import { formatZoneLocation } from './MapLegend';
import {
  checkinService,
  ParkingSessionSummary,
} from '@/services/api/checkin.service';

export interface StaffSlotDetailCardProps {
  spot: SpotInfo | null;
  lotId?: string;
  onClose: () => void;
}

export const StaffSlotDetailCard: React.FC<StaffSlotDetailCardProps> = ({
  spot,
  lotId,
  onClose,
}) => {
  const [activeSession, setActiveSession] = useState<ParkingSessionSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!spot) {
      setActiveSession(null);
      return;
    }

    if (spot.status === 'occupied') {
      let isMounted = true;
      setIsLoading(true);

      checkinService
        .lookupActiveSessionBySlot(spot.id, lotId)
        .then((res) => {
          if (isMounted) {
            setActiveSession(res);
            setIsLoading(false);
          }
        })
        .catch(() => {
          if (isMounted) {
            setActiveSession(null);
            setIsLoading(false);
          }
        });

      return () => {
        isMounted = false;
      };
    } else {
      setActiveSession(null);
      setIsLoading(false);
    }
  }, [spot?.id, spot?.status, lotId]);

  if (!spot) return null;

  const isAvailable = !spot.status || spot.status === 'available';
  const isOccupied = spot.status === 'occupied';
  const isReserved = spot.status === 'reserved';
  const isMaintenance = spot.status === 'maintenance';

  // Fallback plate from spot if session API is still loading or mock
  const displayPlate =
    activeSession?.entryLicensePlate ||
    spot.vehicle?.plate ||
    (isOccupied ? '51K-882.99' : undefined);

  return (
    <>
      <div
        data-testid="staff-slot-detail-card"
        className="absolute bottom-16 right-3 sm:right-6 w-[calc(100vw-24px)] sm:w-96 max-h-[82vh] overflow-y-auto p-4 sm:p-5 rounded-2xl bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-main)] shadow-2xl z-30 select-none animate-in fade-in slide-in-from-bottom-3 duration-200 flex flex-col gap-3.5"
      >
        {/* 1. Header: Mã ô + Vị trí + Trạng thái + Nút đóng */}
        <div className="flex items-start justify-between gap-2 border-b border-[var(--border-main)] pb-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xl sm:text-2xl font-black text-[var(--text-main)] tracking-tight">
                {spot.id}
              </span>

              {/* Status Badge */}
              {isAvailable && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--status-avail)]/15 text-[var(--status-avail-text)] border border-[var(--status-avail)]/30 inline-flex items-center gap-1">
                  <CheckCircle2 size={12} />
                  Còn trống
                </span>
              )}
              {isOccupied && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--status-occ)]/15 text-[var(--status-occ)] border border-[var(--status-occ)]/30 inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--status-occ)] animate-pulse" />
                  Đang đỗ xe
                </span>
              )}
              {isReserved && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--status-res)]/15 text-[var(--status-res-text)] border border-[var(--status-res)]/30 inline-flex items-center gap-1">
                  <Clock size={12} />
                  Đã đặt trước
                </span>
              )}
              {isMaintenance && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--status-maint)]/15 text-[var(--status-maint)] border border-[var(--status-maint)]/30 inline-flex items-center gap-1">
                  <ShieldAlert size={12} />
                  Bảo trì
                </span>
              )}
            </div>

            <div className="text-xs text-[var(--text-muted)] mt-1 font-medium">
              {formatZoneLocation(spot.floorName, spot.zone)}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer shrink-0"
            title="Đóng chi tiết ô đỗ"
          >
            <X size={16} />
          </button>
        </div>

        {/* 2. Nội dung theo trạng thái */}
        {isLoading ? (
          <div className="py-8 flex flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
            <Loader2 size={24} className="animate-spin text-[var(--primary)]" />
            <span className="text-xs font-medium">Đang tải thông tin xe tại ô...</span>
          </div>
        ) : isOccupied ? (
          <div className="flex flex-col gap-3">
            {/* Biển số xe nổi bật */}
            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] font-medium">
                <Car size={16} className="text-[var(--primary)]" />
                <span>Biển số xe:</span>
              </div>
              <div className="px-3 py-1 rounded-lg border-2 border-[var(--text-main)] bg-[var(--bg-surface)] text-sm sm:text-base font-extrabold text-[var(--text-main)] tracking-wider shadow-xs">
                {displayPlate || 'Chưa cập nhật'}
              </div>
            </div>

            {/* Thông số thời gian & Chi phí */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex flex-col gap-1">
                <div className="flex items-center gap-1.5 text-[var(--text-muted)] font-medium">
                  <Calendar size={13} />
                  <span>Thời gian vào:</span>
                </div>
                <div className="font-bold text-[var(--text-main)]">
                  {activeSession?.checkInTime || '10:00:08'}
                  <span className="text-[10px] text-[var(--text-muted)] ml-1 font-normal">
                    {activeSession?.checkInDate || '28-10-2026'}
                  </span>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex flex-col gap-1">
                <div className="flex items-center gap-1.5 text-[var(--text-muted)] font-medium">
                  <Clock size={13} />
                  <span>Thời lượng đỗ:</span>
                </div>
                <div className="font-bold text-[var(--primary)]">
                  {activeSession?.totalDuration || '01h 15m'}
                </div>
              </div>
            </div>

            {/* Cước phí tạm tính */}
            <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 text-[var(--text-muted)] font-medium">
                <CreditCard size={13} />
                <span>Phí tạm tính:</span>
              </div>
              <span className="font-extrabold text-[var(--text-main)] text-sm">
                {(activeSession?.totalFee ?? 0).toLocaleString('vi-VN')} đ
              </span>
            </div>

            {/* Hình ảnh biển số xe & ảnh toàn cảnh xe vào */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                Hình ảnh nhận diện lúc vào:
              </span>
              <div className="grid grid-cols-2 gap-2">
                {/* Ảnh cắt biển số */}
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-[var(--text-muted)] font-medium">Ảnh biển số:</span>
                  <div
                    onClick={() => {
                      if (activeSession?.entryCroppedPlateUrl) {
                        setZoomImageUrl(activeSession.entryCroppedPlateUrl);
                      }
                    }}
                    className="relative aspect-video rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] overflow-hidden flex items-center justify-center group cursor-pointer"
                  >
                    {activeSession?.entryCroppedPlateUrl ? (
                      <>
                        <SessionImage
                          src={activeSession.entryCroppedPlateUrl}
                          alt="Ảnh biển số xe"
                          className="w-full h-full object-cover transition-transform group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                          <Maximize2 size={16} />
                        </div>
                      </>
                    ) : (
                      <div className="text-[11px] text-[var(--text-muted)] text-center p-2">
                        {displayPlate || 'Không có ảnh'}
                      </div>
                    )}
                  </div>
                </div>

                {/* Ảnh toàn cảnh xe */}
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] text-[var(--text-muted)] font-medium">Toàn cảnh xe:</span>
                  <div
                    onClick={() => {
                      if (activeSession?.entryFullImageUrl) {
                        setZoomImageUrl(activeSession.entryFullImageUrl);
                      }
                    }}
                    className="relative aspect-video rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] overflow-hidden flex items-center justify-center group cursor-pointer"
                  >
                    {activeSession?.entryFullImageUrl ? (
                      <>
                        <SessionImage
                          src={activeSession.entryFullImageUrl}
                          alt="Ảnh toàn xe"
                          className="w-full h-full object-cover transition-transform group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                          <Maximize2 size={16} />
                        </div>
                      </>
                    ) : (
                      <div className="text-[11px] text-[var(--text-muted)] text-center p-2 flex flex-col items-center gap-1">
                        <Car size={16} className="opacity-40" />
                        <span>Chưa lưu ảnh</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : isReserved ? (
          <div className="flex flex-col gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-start gap-2">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Ô đỗ đã được đặt trước</div>
                <div className="text-[11px] opacity-90 mt-0.5">
                  Khách hàng đã giữ chỗ trực tuyến qua ứng dụng SPACEIN.
                </div>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between">
              <span className="text-[var(--text-muted)] font-medium">Biển số đăng ký:</span>
              <span className="font-bold text-[var(--text-main)]">
                {displayPlate || 'Chưa cập nhật'}
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between">
              <span className="text-[var(--text-muted)] font-medium">Thời hạn giữ chỗ:</span>
              <span className="font-bold text-[var(--text-main)]">
                15:00 28-10-2026
              </span>
            </div>
          </div>
        ) : isAvailable ? (
          <div className="py-4 px-3 rounded-xl bg-[var(--status-avail)]/10 border border-[var(--status-avail)]/20 text-[var(--status-avail-text)] text-xs flex items-center gap-2">
            <CheckCircle2 size={16} className="shrink-0" />
            <div>
              <span className="font-bold">Chỗ đỗ đang còn trống</span>
              <div className="text-[11px] opacity-80 mt-0.5">
                Sẵn sàng tiếp nhận phương tiện tiếp theo vào bãi.
              </div>
            </div>
          </div>
        ) : (
          <div className="py-4 px-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-muted)] text-xs flex items-center gap-2">
            <ShieldAlert size={16} className="shrink-0" />
            <div>
              <span className="font-bold">Chỗ đỗ đang bảo trì</span>
              <div className="text-[11px] opacity-80 mt-0.5">
                Tạm thời không tiếp nhận xe cho đến khi hoàn tất kiểm tra.
              </div>
            </div>
          </div>
        )}

        {/* 3. Footer: Nút đóng */}
        <div className="pt-1 border-t border-[var(--border-main)] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-main)] transition-colors cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>

      {/* Modal Zoom Xem Ảnh Chi Tiết */}
      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setZoomImageUrl(null)}
        >
          <div
            className="relative max-w-3xl max-h-[90vh] bg-[var(--bg-surface)] rounded-2xl overflow-hidden border border-[var(--border-main)] shadow-2xl p-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomImageUrl(null)}
              className="absolute top-4 right-4 z-10 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors cursor-pointer"
              title="Đóng xem ảnh"
            >
              <X size={18} />
            </button>
            <SessionImage
              src={zoomImageUrl}
              alt="Ảnh phóng to"
              className="w-full h-auto max-h-[80vh] object-contain rounded-xl"
            />
          </div>
        </div>
      )}
    </>
  );
};

export default StaffSlotDetailCard;

