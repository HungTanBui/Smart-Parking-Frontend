import React, { useState, useRef } from 'react';
import {
  Car,
  X,
  Camera,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Plus,
  ImagePlus,
} from 'lucide-react';
import {
  VehicleType,
  validateVietnamesePlate,
  formatPlateDisplay,
} from '@/domain/entities/vehicle.entity';
import { vehicleService, RegisterVehicleDto } from '@/services/api/vehicle.service';
import LicensePlateBlockInput from './LicensePlateBlockInput';
import {
  MAX_VEHICLE_IMAGE_SIZE,
  EngineTypeField,
  BrandAndColorFields,
  NicknameField,
  AutoPaymentToggleField,
} from './VehicleFormFields';

interface AddVehicleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (dto: RegisterVehicleDto) => Promise<void> | void;
  isMaxLimit?: boolean;
}

const MAX_CERTIFICATE_SIZE = MAX_VEHICLE_IMAGE_SIZE; // Tối đa 5MB

export const AddVehicleModal: React.FC<AddVehicleModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  isMaxLimit = false,
}) => {
  const [plateInput, setPlateInput] = useState('');
  const [brand, setBrand] = useState('');
  const [nickname, setNickname] = useState('');
  const [color, setColor] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('gas/oil');
  const [autoPayment, setAutoPayment] = useState<boolean>(true);

  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isUploadingCert, setIsUploadingCert] = useState(false);
  const [certSuccessNotice, setCertSuccessNotice] = useState<string | null>(null);
  const [reviewFields, setReviewFields] = useState<string[]>([]);

  const [vehicleImageFile, setVehicleImageFile] = useState<File | null>(null);
  const [vehicleImagePreview, setVehicleImagePreview] = useState<string | null>(null);
  const [vehicleImageError, setVehicleImageError] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const vehicleImageInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_CERTIFICATE_SIZE) {
      setFileError('Ảnh tải lên cần nhỏ hơn hoặc bằng 5MB.');
      setUploadedFile(null);
      setFilePreview(null);
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setFileError('Vui lòng chọn ảnh định dạng JPG, PNG hoặc WebP.');
      setUploadedFile(null);
      setFilePreview(null);
      return;
    }

    setFileError(null);
    setCertSuccessNotice(null);
    setReviewFields([]);
    setUploadedFile(file);

    const reader = new FileReader();
    reader.onload = () => setFilePreview(reader.result as string);
    reader.readAsDataURL(file);

    setIsUploadingCert(true);
    try {
      const res = await vehicleService.addVehicleCertificate(file);

      if (res.error) {
        const cleanMsg = res.error.replace(/\(\d{3}\)[:\s]*/g, '').trim();
        setFileError(cleanMsg || 'Không đọc được thông tin từ ảnh, bạn hãy nhập tay bên dưới nhé.');
        setReviewFields([]);
      } else if (res.data) {
        const { licensePlate, vehicleBrand, vehicleColor, needsReview } = res.data;
        if (licensePlate) setPlateInput(formatPlateDisplay(licensePlate));
        if (vehicleBrand) setBrand(vehicleBrand);
        if (vehicleColor) setColor(vehicleColor);

        const flaggedFields = (Array.isArray(needsReview) ? needsReview : []).filter(
          (f) => f !== 'vehicleModel'
        );
        setReviewFields(flaggedFields);

        if (flaggedFields.length > 0) {
          setCertSuccessNotice('Đã tự động điền thông tin. Bạn vui lòng kiểm tra lại các mục đánh dấu nhé.');
        } else {
          setCertSuccessNotice('Đã tự động điền thông tin từ ảnh thành công.');
        }
      }
    } catch (err: any) {
      const cleanMsg = (err.message || 'Không thể tải ảnh lên.').replace(/\(\d{3}\)[:\s]*/g, '').trim();
      setFileError(cleanMsg || 'Không thể tải ảnh lên.');
      setReviewFields([]);
    } finally {
      setIsUploadingCert(false);
    }
  };

  const handleVehicleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_CERTIFICATE_SIZE) {
      setVehicleImageError('Ảnh xe cần nhỏ hơn hoặc bằng 5MB.');
      setVehicleImageFile(null);
      setVehicleImagePreview(null);
      return;
    }

    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setVehicleImageError('Vui lòng chọn ảnh xe định dạng JPG hoặc PNG.');
      setVehicleImageFile(null);
      setVehicleImagePreview(null);
      return;
    }

    setVehicleImageError(null);
    setVehicleImageFile(file);

    const reader = new FileReader();
    reader.onload = () => setVehicleImagePreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const resetFormState = () => {
    setPlateInput('');
    setBrand('');
    setNickname('');
    setColor('');
    setVehicleType('gas/oil');
    setAutoPayment(true);
    setUploadedFile(null);
    setFilePreview(null);
    setCertSuccessNotice(null);
    setFileError(null);
    setReviewFields([]);
    setVehicleImageFile(null);
    setVehicleImagePreview(null);
    setVehicleImageError(null);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isMaxLimit) {
      setFormError('Bạn đã thêm tối đa 10 xe cho tài khoản này.');
      return;
    }

    const formattedPlate = formatPlateDisplay(plateInput);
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
      await onSubmit({
        licensePlate: formattedPlate,
        vehicleType: 'Car',
        engineType: vehicleType,
        vehicleBrand: brand.trim(),
        vehicleModel: undefined,
        customName: nickname.trim() || undefined,
        vehicleColor: color.trim(),
        autoPayment,
        registrationCertificate: uploadedFile,
        vehicleImage: vehicleImageFile,
      });

      resetFormState();
      onClose();
    } catch (err: any) {
      setFormError(err.message || 'Không thể thêm xe, vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-sm animate-in fade-in duration-200 font-sans"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting && !isUploadingCert) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg max-h-[92vh] rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl flex flex-col overflow-hidden text-[var(--text-main)]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-main)] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center border border-[var(--border-accent)] shrink-0">
              <Car className="size-4.5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-[var(--text-main)] leading-snug">
                Thêm xe mới
              </h3>
              <p className="text-xs font-normal text-[var(--text-muted)] truncate">
                Nhập thông tin để xe ra vào bãi tự động và nhanh chóng
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer shrink-0"
          >
            <X className="size-4.5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
            {/* 1. Vehicle Photos: Registration Certificate (OCR auto-fill) & Vehicle Photo */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-[var(--text-main)] flex items-center gap-1.5">
                <ImagePlus className="size-3.5 text-[var(--primary)]" />
                <span>Hình ảnh xe</span>
              </label>

              <input
                type="file"
                ref={fileInputRef}
                data-testid="vehicle-cert-input"
                onChange={handleFileChange}
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
              />
              <input
                type="file"
                ref={vehicleImageInputRef}
                data-testid="vehicle-image-input"
                onChange={handleVehicleImageChange}
                accept="image/jpeg,image/png"
                className="hidden"
              />

              <div className="space-y-2">
                {/* Cà vẹt xe */}
                {!uploadedFile ? (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    className="px-3 py-2.5 rounded-xl bg-[var(--bg-surface-2)]/50 border border-dashed border-[var(--border-main)] hover:border-[var(--primary)] transition-all flex items-center justify-between gap-2.5 cursor-pointer group hover:bg-[var(--bg-surface-hover)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">
                        <Camera className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-medium text-[var(--text-main)] block truncate">
                          Ảnh cà vẹt
                        </span>
                        <span className="text-[11px] font-normal text-[var(--text-muted)] block leading-snug">
                          Tự điền nhanh với tính năng nhận diện cà vẹt xe
                        </span>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-main)] text-xs font-medium text-[var(--text-main)] group-hover:border-[var(--border-accent)] group-hover:text-[var(--primary)] transition-colors shrink-0">
                      Chọn ảnh
                    </span>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {filePreview && (
                        <img
                          src={filePreview}
                          alt="Ảnh giấy đăng ký xe"
                          className="w-10 h-10 object-cover rounded-lg border border-[var(--border-main)] shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[var(--text-main)] truncate">
                          {uploadedFile.name}
                        </p>
                        <p className="text-[11px] font-normal text-[var(--text-muted)]">
                          {(uploadedFile.size / (1024 * 1024)).toFixed(2)} MB
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-medium transition-colors cursor-pointer"
                      >
                        Đổi ảnh
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUploadedFile(null);
                          setFilePreview(null);
                          setCertSuccessNotice(null);
                          setFileError(null);
                          setReviewFields([]);
                        }}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        aria-label="Xóa ảnh cà vẹt"
                        title="Xóa ảnh cà vẹt"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Ảnh xe */}
                {!vehicleImageFile ? (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => vehicleImageInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        vehicleImageInputRef.current?.click();
                      }
                    }}
                    className="px-3 py-2.5 rounded-xl bg-[var(--bg-surface-2)]/50 border border-dashed border-[var(--border-main)] hover:border-[var(--primary)] transition-all flex items-center justify-between gap-2.5 cursor-pointer group hover:bg-[var(--bg-surface-hover)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">
                        <ImagePlus className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-medium text-[var(--text-main)] block truncate">
                          Ảnh xe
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
                  <div className="p-2.5 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {vehicleImagePreview && (
                        <img
                          src={vehicleImagePreview}
                          alt="Ảnh xe"
                          className="w-10 h-10 object-cover rounded-lg border border-[var(--border-main)] shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[var(--text-main)] truncate">
                          {vehicleImageFile.name}
                        </p>
                        <p className="text-[11px] font-normal text-[var(--text-muted)]">
                          {(vehicleImageFile.size / (1024 * 1024)).toFixed(2)} MB
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => vehicleImageInputRef.current?.click()}
                        className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-medium transition-colors cursor-pointer"
                      >
                        Đổi ảnh
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setVehicleImageFile(null);
                          setVehicleImagePreview(null);
                          setVehicleImageError(null);
                        }}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        aria-label="Xóa ảnh xe"
                        title="Xóa ảnh xe"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {isUploadingCert && (
                <div className="p-2 rounded-lg bg-[var(--primary-soft)] border border-[var(--border-accent)] flex items-center gap-2 text-xs text-[var(--primary)] font-medium">
                  <Loader2 className="size-3.5 animate-spin shrink-0" />
                  <span>Đang đọc thông tin từ ảnh...</span>
                </div>
              )}

              {certSuccessNotice && (
                <div
                  className={`p-2 rounded-lg border text-xs flex items-center gap-2 font-medium ${
                    reviewFields.length > 0
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-500 dark:text-amber-300'
                      : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {reviewFields.length > 0 ? (
                    <AlertTriangle className="size-3.5 shrink-0" />
                  ) : (
                    <CheckCircle2 className="size-3.5 shrink-0" />
                  )}
                  <span>{certSuccessNotice}</span>
                </div>
              )}

              {fileError && (
                <p className="text-xs text-rose-500 flex items-center gap-1.5 font-medium">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{fileError}</span>
                </p>
              )}

              {vehicleImageError && (
                <p className="text-xs text-rose-500 flex items-center gap-1.5 font-medium">
                  <AlertCircle className="size-3.5 shrink-0" />
                  <span>{vehicleImageError}</span>
                </p>
              )}
            </div>

            {/* 2. License Plate */}
            <div>
              {reviewFields.includes('licensePlate') && (
                <div className="flex items-center gap-1.5 text-xs text-amber-500 font-medium mb-1.5 px-0.5">
                  <AlertTriangle className="size-3.5 shrink-0" />
                  <span>Bạn kiểm tra lại biển số vừa tự điền nhé</span>
                </div>
              )}
              <LicensePlateBlockInput
                value={plateInput}
                onChange={(conducted) => {
                  setPlateInput(conducted);
                  setFormError(null);
                  if (reviewFields.includes('licensePlate')) {
                    setReviewFields((prev) => prev.filter((f) => f !== 'licensePlate'));
                  }
                }}
              />
            </div>

            {/* 3. Engine Type */}
            <EngineTypeField value={vehicleType} onChange={setVehicleType} />

            {/* 4. Brand & Color */}
            <BrandAndColorFields
              idPrefix="add-vehicle"
              brand={brand}
              color={color}
              reviewFields={reviewFields}
              onBrandChange={(nextBrand) => {
                setBrand(nextBrand);
                setFormError(null);
                if (reviewFields.includes('vehicleBrand')) {
                  setReviewFields((prev) => prev.filter((f) => f !== 'vehicleBrand'));
                }
              }}
              onColorChange={(nextColor) => {
                setColor(nextColor);
                setFormError(null);
                if (reviewFields.includes('vehicleColor')) {
                  setReviewFields((prev) => prev.filter((f) => f !== 'vehicleColor'));
                }
              }}
            />

            {/* 5. Custom Nickname (Optional) */}
            <NicknameField id="add-vehicle-nickname" value={nickname} onChange={setNickname} />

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
              disabled={isSubmitting || isUploadingCert}
              className="px-4 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs sm:text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isUploadingCert}
              className="px-5 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs sm:text-sm font-semibold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <Plus className="size-4" />
                  <span>Thêm xe</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddVehicleModal;
