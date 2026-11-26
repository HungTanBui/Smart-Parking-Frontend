import React, { useState, useEffect, useRef } from 'react';
import {
  Pencil,
  X,
  Trash2,
  Loader2,
  AlertCircle,
  Check,
  ImagePlus,
} from 'lucide-react';
import {
  Vehicle,
  VehicleType,
  validateVietnamesePlate,
  formatPlateDisplay,
} from '@/domain/entities/vehicle.entity';
import { vehicleService } from '@/services/api/vehicle.service';
import LicensePlateBlockInput from './LicensePlateBlockInput';
import {
  MAX_VEHICLE_IMAGE_SIZE,
  EngineTypeField,
  BrandAndColorFields,
  NicknameField,
  AutoPaymentToggleField,
} from './VehicleFormFields';

export interface EditVehiclePayload {
  customName: string;
  vehicleColor: string;
  engineType: VehicleType;
  autoPayment: boolean;
  vehicleBrand?: string;
  vehicleModel?: string;
  licensePlate?: string;
  vehicleType?: string;
}

interface EditNicknameModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle: Vehicle | null;
  onSave: (vehicleId: string, payload: EditVehiclePayload) => Promise<void> | void;
  onImageUpdated?: (updatedVehicle: Vehicle) => void;
}

export const EditNicknameModal: React.FC<EditNicknameModalProps> = ({
  isOpen,
  onClose,
  vehicle,
  onSave,
  onImageUpdated,
}) => {
  const [plate, setPlate] = useState('');
  const [nickname, setNickname] = useState('');
  const [color, setColor] = useState('');
  const [brand, setBrand] = useState('');
  const [engineType, setEngineType] = useState<VehicleType>('gas/oil');
  const [autoPayment, setAutoPayment] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isDeletingImage, setIsDeletingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen || !vehicle) return;

    setPlate(vehicle.licensePlate || '');
    setNickname(vehicle.nickname || '');
    setColor(vehicle.color || '');
    setBrand(vehicle.brand || '');
    setEngineType(vehicle.type || 'gas/oil');
    setAutoPayment(vehicle.autoPayment ?? true);
    setFormError(null);
    setImageError(null);
    setIsSubmitting(false);

    let cancelled = false;
    if (vehicle.hasImage && typeof vehicleService.getVehicleImageBlobUrl === 'function') {
      vehicleService
        .getVehicleImageBlobUrl(vehicle.id)
        .then((url) => {
          if (!cancelled) setImagePreview(url);
        })
        .catch(() => {
          if (!cancelled) setImagePreview(null);
        });
    } else {
      setImagePreview(null);
    }

    return () => {
      cancelled = true;
    };
  }, [vehicle, isOpen]);

  if (!isOpen || !vehicle || vehicle.isShared) return null;

  const isBusy = isSubmitting || isUploadingImage || isDeletingImage;

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_VEHICLE_IMAGE_SIZE) {
      setImageError('Ảnh xe cần nhỏ hơn hoặc bằng 5MB.');
      return;
    }

    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setImageError('Vui lòng chọn ảnh xe định dạng JPG hoặc PNG.');
      return;
    }

    setIsUploadingImage(true);
    setImageError(null);
    try {
      const res = await vehicleService.uploadVehicleImage(vehicle.id, file);
      if (!res.success || !res.vehicle) {
        setImageError(res.error || 'Không thể tải ảnh xe lên máy chủ.');
      } else {
        const freshUrl = await vehicleService.getVehicleImageBlobUrl(vehicle.id);
        setImagePreview(freshUrl);
        onImageUpdated?.(res.vehicle);
      }
    } catch (err: any) {
      setImageError(err.message || 'Lỗi khi tải ảnh xe lên máy chủ.');
    } finally {
      setIsUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleDeleteImage = async () => {
    setIsDeletingImage(true);
    setImageError(null);
    try {
      const res = await vehicleService.deleteVehicleImage(vehicle.id);
      if (!res.success || !res.vehicle) {
        setImageError(res.error || 'Không thể xóa ảnh xe.');
      } else {
        setImagePreview(null);
        onImageUpdated?.(res.vehicle);
      }
    } catch (err: any) {
      setImageError(err.message || 'Lỗi khi xóa ảnh xe.');
    } finally {
      setIsDeletingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const formattedPlate = formatPlateDisplay(plate);
    const validation = validateVietnamesePlate(formattedPlate);
    if (!validation.isValid) {
      setFormError(validation.message || 'Biển số xe chưa đúng định dạng.');
      return;
    }

    if (!brand.trim()) {
      setFormError('Vui lòng nhập hoặc chọn hãng xe.');
      return;
    }

    if (!color.trim()) {
      setFormError('Vui lòng nhập hoặc chọn màu sắc xe.');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    try {
      await onSave(vehicle.id, {
        customName: nickname.trim(),
        vehicleColor: color.trim(),
        engineType,
        autoPayment,
        vehicleBrand: brand.trim(),
        vehicleModel: vehicle.model || undefined,
        licensePlate: formattedPlate,
        vehicleType: 'Car',
      });
      onClose();
    } catch (err: any) {
      setFormError(err.message || 'Không thể lưu thay đổi thông tin xe.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-sm animate-in fade-in duration-200 font-sans"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg max-h-[92vh] rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl flex flex-col overflow-hidden text-[var(--text-main)]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-main)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center border border-[var(--border-accent)] shrink-0">
              <Pencil className="size-4.5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-[var(--text-main)] leading-snug">
                Chỉnh sửa thông tin xe
              </h3>
              <p className="text-xs font-normal text-[var(--text-muted)] truncate">
                Cập nhật thông tin để xe ra vào bãi chính xác hơn
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="size-4.5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
            {/* 1. License Plate */}
            <LicensePlateBlockInput
              value={plate}
              onChange={(conducted) => {
                setPlate(conducted);
                setFormError(null);
              }}
            />

            {/* 2. Engine Type */}
            <EngineTypeField value={engineType} onChange={setEngineType} />

            {/* 3. Brand & Color */}
            <BrandAndColorFields
              idPrefix="edit-vehicle"
              brand={brand}
              color={color}
              onBrandChange={(nextBrand) => {
                setBrand(nextBrand);
                setFormError(null);
              }}
              onColorChange={(nextColor) => {
                setColor(nextColor);
                setFormError(null);
              }}
            />

            {/* 4. Custom Nickname (Optional) */}
            <NicknameField id="edit-vehicle-nickname" value={nickname} onChange={setNickname} />

            {/* 5. Vehicle Photo (Optional) */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-main)] flex items-center gap-1.5">
                <ImagePlus className="size-3.5 text-[var(--primary)]" />
                <span>Ảnh xe</span>
                <span className="text-[11px] font-normal text-[var(--text-muted)]">(Tùy chọn)</span>
              </label>

              <input
                type="file"
                ref={fileInputRef}
                data-testid="edit-vehicle-image-input"
                onChange={handleImageFileChange}
                accept="image/jpeg,image/png"
                className="hidden"
              />

              {!imagePreview ? (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => !isUploadingImage && fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !isUploadingImage) {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className="px-3 py-2.5 rounded-xl bg-[var(--bg-surface-2)]/50 border border-dashed border-[var(--border-main)] hover:border-[var(--primary)] transition-all flex items-center justify-between gap-3 cursor-pointer group hover:bg-[var(--bg-surface-hover)]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">
                      {isUploadingImage ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <ImagePlus className="size-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-medium text-[var(--text-main)] block truncate">
                        {isUploadingImage ? 'Đang tải ảnh lên...' : 'Thêm ảnh xe của bạn'}
                      </span>
                      <span className="text-[11px] font-normal text-[var(--text-muted)] block truncate">
                        JPG, PNG (tối đa 5MB)
                      </span>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-main)] text-xs font-medium text-[var(--text-main)] group-hover:border-[var(--border-accent)] group-hover:text-[var(--primary)] transition-colors shrink-0">
                    Chọn ảnh
                  </span>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      src={imagePreview}
                      alt={brand || vehicle.brand || 'Ảnh xe'}
                      className="w-12 h-10 object-cover rounded-lg border border-[var(--border-main)] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[var(--text-main)] truncate">
                        Ảnh xe hiện tại
                      </p>
                      <p className="text-[11px] font-normal text-[var(--text-muted)] truncate">
                        {isUploadingImage ? 'Đang cập nhật...' : 'JPG, PNG (tối đa 5MB)'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isUploadingImage || isDeletingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isUploadingImage ? 'Đang đổi...' : 'Đổi ảnh'}
                    </button>
                    <button
                      type="button"
                      disabled={isUploadingImage || isDeletingImage}
                      onClick={handleDeleteImage}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer disabled:opacity-50"
                      aria-label="Xóa ảnh xe"
                      title="Xóa ảnh xe"
                    >
                      {isDeletingImage ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Trash2 className="size-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {imageError && (
                <p className="text-xs text-rose-500 flex items-center gap-1.5 font-medium">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{imageError}</span>
                </p>
              )}
            </div>

            {/* 6. Auto Payment Switch */}
            <AutoPaymentToggleField
              checked={autoPayment}
              onToggle={() => setAutoPayment((prev) => !prev)}
            />

            {/* Form error alert */}
            {formError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2 font-medium">
                <AlertCircle className="size-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
          </div>

          {/* Footer CTAs */}
          <div className="px-5 py-3.5 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)]/40 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isBusy}
              className="px-4 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs sm:text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="px-5 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs sm:text-sm font-semibold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <Check className="size-4" />
                  <span>Lưu thay đổi</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditNicknameModal;
