import React, { useState, useEffect } from 'react';
import { AlertCircle, AlertTriangle, Ban, Car, CreditCard, Info, Trash2, X } from 'lucide-react';
import { Vehicle } from '@/domain/entities/vehicle.entity';

interface DeleteVehicleModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle: Vehicle | null;
  onConfirmDelete: (vehicleId: string) => Promise<void> | void;
  onNavigateToPayment?: (vehicle: Vehicle) => void;
}

export const DeleteVehicleModal: React.FC<DeleteVehicleModalProps> = ({
  isOpen,
  onClose,
  vehicle,
  onConfirmDelete,
  onNavigateToPayment,
}) => {
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setIsDeleting(false);
      setDeleteError(null);
    }
  }, [isOpen, vehicle]);

  if (!isOpen || !vehicle) return null;

  const handleConfirm = async () => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await onConfirmDelete(vehicle.id);
      onClose();
    } catch (err: any) {
      setDeleteError(err.message || 'Lỗi khi gỡ phương tiện khỏi tài khoản.');
    } finally {
      setIsDeleting(false);
    }
  };

  const isParked = vehicle.status === 'parked' || !!vehicle.activeParking;
  const isReserved = vehicle.status === 'reserved' || !!vehicle.activeReservation;
  const isShared = vehicle.isShared;
  const isBlocked = isParked || isReserved || isShared;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl p-4 sm:p-6 flex flex-col gap-5 text-[var(--text-main)]">

        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border-main)]">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${isBlocked ? 'bg-red-500/15 text-red-500 border-red-500/30' : 'bg-red-500/10 text-red-400 border-red-500/20'
              }`}>
              {isBlocked ? <Ban className="size-6" aria-hidden="true" /> : <Trash2 className="size-6" aria-hidden="true" />}
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-main)]">
                {isBlocked ? 'Không thể gỡ phương tiện' : 'Xác nhận gỡ phương tiện'}
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                Quy định hệ thống OR-USER-08
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        {/* Vehicle Badge */}
        <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Car className="size-[18px] text-[var(--text-muted)]" aria-hidden="true" />
            <span className="text-xs text-[var(--text-muted)]">{vehicle.brand} {vehicle.model}</span>
          </div>
          <span className="font-bold tracking-widest text-xs uppercase px-2.5 py-1 rounded bg-[var(--bg-surface-3)] text-[var(--primary)] border border-[var(--border-main)]">
            {vehicle.licensePlate}
          </span>
        </div>

        {/* BLOCKED STATE (OR-USER-08) */}
        {isBlocked ? (
          <div className="flex flex-col gap-4">
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex flex-col gap-2">
              <div className="flex items-center gap-1.5 font-bold text-red-400">
                <AlertTriangle className="size-[18px]" aria-hidden="true" />
                <span>Hành động bị chặn theo điều khoản OR-USER-08</span>
              </div>

              {isParked && (
                <p className="leading-relaxed">
                  Phương tiện đang có phiên đỗ xe diễn ra tại <strong>{vehicle.activeParking?.lotName}</strong>{' '}
                  {vehicle.activeParking?.slotCode ? (
                    <>(Vị trí ô <strong>{vehicle.activeParking.slotCode}</strong>)</>
                  ) : (
                    <>(chưa gán ô - bị phạt)</>
                  )}
                  . Bạn bắt buộc phải thanh toán và cho xe rời bãi trước khi có thể gỡ xe khỏi tài khoản.
                </p>
              )}

              {isReserved && (
                <p className="leading-relaxed">
                  Phương tiện đang có phiên đặt chỗ trước tại <strong>{vehicle.activeReservation?.lotName}</strong> (Giữ chỗ lúc {vehicle.activeReservation?.scheduledTime}). Vui lòng hủy hoặc hoàn tất phiên đặt trước khi gỡ xe.
                </p>
              )}

              {isShared && (
                <p className="leading-relaxed">
                  Phương tiện này được chia sẻ từ <strong>{vehicle.sharedBy}</strong>. Bạn không có quyền sở hữu để xóa xe này.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border-main)]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-[var(--border-main)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
              >
                Đóng
              </button>
              {isParked && onNavigateToPayment && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToPayment(vehicle);
                  }}
                  className="px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] text-xs font-bold shadow-md hover:bg-[var(--primary-hover)] transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <CreditCard className="size-4" aria-hidden="true" />
                  <span>Đi tới thanh toán &amp; ra bãi</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          /* ALLOWED STATE */
          <div className="flex flex-col gap-4">
            {deleteError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-center gap-2">
                <AlertCircle className="size-[18px] shrink-0" aria-hidden="true" />
                <span>{deleteError}</span>
              </div>
            )}

            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Bạn có chắc chắn muốn gỡ phương tiện <strong className="text-[var(--text-main)] font-sans">{vehicle.licensePlate}</strong> khỏi tài khoản cá nhân?
            </p>
            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] text-[11px] text-[var(--text-muted)] border border-[var(--border-main)] flex items-start gap-2">
              <Info className="size-4 text-[var(--primary)] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Toàn bộ lịch sử hóa đơn đỗ xe cũ và biên lai điện tử VAT của phương tiện này vẫn được lưu trữ vĩnh viễn trên hệ thống theo Luật Giao dịch điện tử.
              </span>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--border-main)]">
              <button
                type="button"
                disabled={isDeleting}
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-[var(--border-main)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirm}
                className="px-4.5 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-bold shadow-md transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Đang gỡ...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="size-4" aria-hidden="true" />
                    <span>Xác nhận xóa xe</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default DeleteVehicleModal;
