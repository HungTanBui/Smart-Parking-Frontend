import React, { useState, useRef } from 'react';
import {
  VehicleType,
  ENGINE_TYPE_OPTIONS,
  validateVietnamesePlate,
  formatPlateDisplay
} from '@/domain/entities/vehicle.entity';
import { vehicleService, RegisterVehicleDto } from '@/services/api/vehicle.service';
import LicensePlateBlockInput from './LicensePlateBlockInput';

interface AddVehicleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (dto: RegisterVehicleDto) => Promise<void> | void;
  isMaxLimit?: boolean;
}

const POPULAR_BRANDS = [
  'Toyota', 'Hyundai', 'Kia', 'VinFast', 'Mazda',
  'Honda', 'Ford', 'Mercedes-Benz', 'BMW', 'Mitsubishi'
];

const POPULAR_COLORS = ['Trắng', 'Đen', 'Xám', 'Đỏ', 'Bạc', 'Xanh'];

const MAX_CERTIFICATE_SIZE = 5 * 1024 * 1024; // Tối đa 5MB

export const AddVehicleModal: React.FC<AddVehicleModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  isMaxLimit = false,
}) => {
  // Form fields
  const [plateInput, setPlateInput] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [nickname, setNickname] = useState('');
  const [color, setColor] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('unspecify');
  const [autoPayment, setAutoPayment] = useState<boolean>(true);

  // Certificate upload & OCR state
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isUploadingCert, setIsUploadingCert] = useState(false);
  const [certSuccessNotice, setCertSuccessNotice] = useState<string | null>(null);
  const [reviewFields, setReviewFields] = useState<string[]>([]);

  // Form submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  /**
   * Handles certificate upload (picture of back side of VRC, size <= 5MB)
   * Calls POST /api/vehicles/certificate/ocr with single file
   * Updates all form fields with the received OCR infos
   */
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate size <= 5MB
    if (file.size > MAX_CERTIFICATE_SIZE) {
      setFileError('Kích thước ảnh phải nhỏ hơn hoặc bằng 5MB.');
      setUploadedFile(null);
      setFilePreview(null);
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setFileError('Chỉ hỗ trợ ảnh định dạng JPG, PNG hoặc WebP.');
      setUploadedFile(null);
      setFilePreview(null);
      return;
    }

    setFileError(null);
    setCertSuccessNotice(null);
    setReviewFields([]);
    setUploadedFile(file);

    // Create thumbnail preview
    const reader = new FileReader();
    reader.onload = () => setFilePreview(reader.result as string);
    reader.readAsDataURL(file);

    // Call POST /api/vehicles/certificate/ocr (single file)
    setIsUploadingCert(true);
    try {
      const res = await vehicleService.addVehicleCertificate(file);

      if (res.error) {
        // Clean and simple error notice without status/error codes
        const cleanMsg = res.error.replace(/\(\d{3}\)[:\s]*/g, '').trim();
        setFileError(cleanMsg || 'Không thể trích xuất thông tin từ ảnh cà-vẹt, vui lòng nhập tay.');
        setReviewFields([]);
      } else if (res.data) {
        // Automatically update/refresh all the fields with received infos
        const { licensePlate, vehicleBrand, vehicleModel, vehicleColor, needsReview } = res.data;
        if (licensePlate) setPlateInput(formatPlateDisplay(licensePlate));
        if (vehicleBrand) setBrand(vehicleBrand);
        if (vehicleModel) setModel(vehicleModel);
        if (vehicleColor) setColor(vehicleColor);

        const flaggedFields = Array.isArray(needsReview) ? needsReview : [];
        setReviewFields(flaggedFields);

        if (flaggedFields.length > 0) {
          setCertSuccessNotice(
            'Đã trích xuất thông tin. Vui lòng đối chiếu và xác nhận lại các trường được đánh dấu cần kiểm tra.'
          );
        } else {
          setCertSuccessNotice('Đã trích xuất thông tin từ Cà-vẹt thành công.');
        }
      }
    } catch (err: any) {
      const cleanMsg = (err.message || 'Không thể tải lên ảnh Cà-vẹt xe.').replace(/\(\d{3}\)[:\s]*/g, '').trim();
      setFileError(cleanMsg || 'Không thể tải lên ảnh Cà-vẹt xe.');
      setReviewFields([]);
    } finally {
      setIsUploadingCert(false);
    }
  };

  /**
   * Handles registering the new vehicle
   * Calls POST api/user/vehicle/add-vehicle
   */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isMaxLimit) {
      setFormError('Tài khoản đã đạt mức tối đa 10/10 xe theo quy định BR-VEH-01.');
      return;
    }

    const formattedPlate = formatPlateDisplay(plateInput);
    const validation = validateVietnamesePlate(formattedPlate);
    if (!validation.isValid) {
      setFormError(validation.message || 'Biển số xe không đúng định dạng chuẩn.');
      return;
    }

    if (!brand.trim() || !model.trim()) {
      setFormError('Vui lòng nhập đầy đủ hãng xe và dòng xe.');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    try {
      await onSubmit({
        licensePlate: formattedPlate,
        // Hệ thống chỉ hỗ trợ ô tô (OR-LOT-10): Vehicle API từ chối loại xe khác
        vehicleType: 'Car',
        engineType: vehicleType,
        vehicleBrand: brand.trim(),
        vehicleModel: model.trim(),
        customName: nickname.trim() || undefined,
        vehicleColor: color.trim() || undefined,
        autoPayment,
        registrationCertificate: uploadedFile,
      });

      // Reset form on success
      setPlateInput('');
      setBrand('');
      setModel('');
      setNickname('');
      setColor('');
      setVehicleType('unspecify');
      setAutoPayment(true);
      setUploadedFile(null);
      setFilePreview(null);
      setCertSuccessNotice(null);
      setFileError(null);
      setReviewFields([]);
      onClose();
    } catch (err: any) {
      setFormError(err.message || 'Có lỗi xảy ra khi thêm phương tiện.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl p-6 flex flex-col gap-5 text-[var(--text-main)]">

        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-[var(--border-main)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center border border-[var(--border-accent)]">
              <span className="material-symbols-outlined text-[24px]">directions_car</span>
            </div>
            <div>
              <h3 className="text-lg font-bold text-[var(--text-main)]">Đăng ký phương tiện mới</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Đăng ký biển số xe để tự động nhận diện LPR và mở barie bãi đỗ
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">

          {/* 1. Upload Vehicle Registration Certificate (VRC) - Back Side, size < 1MB */}
          <div className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-[var(--primary)]">document_scanner</span>
                <span>Ảnh mặt sau Giấy đăng ký xe (Cà-vẹt)</span>
              </label>
              <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                Tối đa 5MB • Quét OCR tự động
              </span>
            </div>

            <p className="text-[11px] text-[var(--text-muted)]">
              Tải ảnh chụp rõ nét <strong>mặt sau Cà-vẹt xe</strong> (chứa thông tin biển số, nhãn hiệu, số loại, màu sơn). Hệ thống sẽ tự động quét OCR và điền các trường bên dưới.
            </p>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
            />

            {!uploadedFile ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                className="p-4 rounded-xl bg-[var(--bg-surface)] border-2 border-dashed border-[var(--border-main)] hover:border-[var(--primary)] transition-all flex flex-col items-center justify-center text-center cursor-pointer group hover:bg-[var(--bg-surface-hover)]"
              >
                <div className="w-10 h-10 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center mb-1.5 group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-[24px]">cloud_upload</span>
                </div>
                <span className="text-xs font-bold text-[var(--text-main)]">
                  Bấm hoặc kéo thả ảnh mặt sau Cà-vẹt vào đây
                </span>
                <span className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Định dạng: JPG, PNG, WebP (Dung lượng tối đa <strong>5MB</strong>)
                </span>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-main)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {filePreview && (
                    <img
                      src={filePreview}
                      alt="Mặt sau Cà vẹt"
                      className="w-14 h-14 object-cover rounded-lg border border-[var(--border-main)]"
                    />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--text-main)] truncate">
                      {uploadedFile.name}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {(uploadedFile.size / (1024 * 1024)).toFixed(2)} MB • Ảnh mặt sau Cà-vẹt
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface-2)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-medium transition-colors cursor-pointer"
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
                    className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                    title="Xóa tệp"
                  >
                    <span className="material-symbols-outlined text-[18px]">delete</span>
                  </button>
                </div>
              </div>
            )}

            {/* OCR Progress or Status */}
            {isUploadingCert && (
              <div className="p-2.5 rounded-xl bg-[var(--primary-soft)] border border-[var(--border-accent)] flex items-center gap-2.5 text-xs text-[var(--primary)] font-semibold animate-pulse">
                <div className="w-4 h-4 border-2 border-[var(--primary)] border-t-transparent rounded-full animate-spin shrink-0" />
                <span>Đang tải ảnh và trích xuất thông tin mặt sau Cà-vẹt qua API (OCR)...</span>
              </div>
            )}

            {certSuccessNotice && (
              <div
                className={`p-2.5 rounded-xl border text-xs flex items-center gap-2 font-medium ${
                  reviewFields.length > 0
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                }`}
              >
                <span className="material-symbols-outlined text-[18px] shrink-0">
                  {reviewFields.length > 0 ? 'warning' : 'check_circle'}
                </span>
                <span>{certSuccessNotice}</span>
              </div>
            )}

            {fileError && (
              <p className="text-xs text-red-400 flex items-center gap-1 font-medium">
                <span className="material-symbols-outlined text-[16px]">error</span>
                <span>{fileError}</span>
              </p>
            )}
          </div>

          {/* 2. License Plate Field - 3-Block Design [Province] - [Series] - [Numbers] */}
          <div>
            {reviewFields.includes('licensePlate') && (
              <div className="flex items-center gap-1.5 text-xs text-amber-400 font-medium mb-1.5 px-0.5">
                <span className="material-symbols-outlined text-[15px]">warning</span>
                <span>Biển số nhận diện tự động cần được bạn đối chiếu và xác nhận lại</span>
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

          {/* 3. Engine Type Selector (Optional, default unspecify, options: gas/oil, hybrid, ev, unspecify) */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[17px] text-[var(--primary)]">bolt</span>
                <span>Loại động cơ / Năng lượng</span>
                <span className="text-[11px] font-normal text-[var(--text-muted)]">(Tùy chọn)</span>
              </label>
              <span className="text-[10px] font-medium text-[var(--text-muted)] bg-[var(--bg-surface-3)]/60 px-2 py-0.5 rounded-full border border-[var(--border-main)]">
                Mặc định: <strong className="font-semibold text-[var(--text-main)]">Không xác định</strong>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {ENGINE_TYPE_OPTIONS.map((opt) => {
                const isSelected = vehicleType === opt.value;
                const isUnspecified = opt.value === 'unspecify';
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setVehicleType(opt.value)}
                    className={`p-2.5 rounded-xl border text-center flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer relative group ${
                      isUnspecified ? 'col-span-2 sm:col-span-1' : ''
                    } ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 font-bold shadow-xs ring-1 ring-emerald-500/30'
                        : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                        isSelected
                          ? 'bg-emerald-500/20 text-emerald-500 dark:text-emerald-400'
                          : 'bg-[var(--bg-surface-3)]/70 text-[var(--text-muted)] group-hover:text-[var(--text-main)]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[19px]">{opt.icon}</span>
                    </div>
                    <span className="text-[11px] leading-tight font-semibold">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Brand & Model */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <div className="flex items-center justify-between min-h-[26px] mb-1.5">
                <label className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1">
                  <span>Hãng xe</span>
                  <span className="text-red-500">*</span>
                </label>
                {reviewFields.includes('vehicleBrand') && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-500 dark:text-amber-400 border border-amber-500/30 animate-in fade-in duration-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 animate-pulse" />
                    <span>Cần kiểm tra</span>
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => {
                    setBrand(e.target.value);
                    if (reviewFields.includes('vehicleBrand')) {
                      setReviewFields((prev) => prev.filter((f) => f !== 'vehicleBrand'));
                    }
                  }}
                  placeholder="VD: VinFast, Mazda, Toyota..."
                  className={`w-full h-11 rounded-xl px-3.5 text-sm text-[var(--text-main)] border focus:outline-none transition-all ${
                    reviewFields.includes('vehicleBrand')
                      ? 'border-amber-500/60 bg-amber-500/[0.03] focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20'
                      : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-soft)]'
                  }`}
                  required
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                <span className="text-[10px] text-[var(--text-muted)] mr-0.5 select-none">Gợi ý:</span>
                {POPULAR_BRANDS.slice(0, 5).map((b) => {
                  const isActive = brand.trim().toLowerCase() === b.toLowerCase();
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => {
                        setBrand(b);
                        if (reviewFields.includes('vehicleBrand')) {
                          setReviewFields((prev) => prev.filter((f) => f !== 'vehicleBrand'));
                        }
                      }}
                      className={`text-[11px] px-2 py-0.5 rounded-lg border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500 dark:text-emerald-400 font-bold shadow-xs'
                          : 'bg-[var(--bg-surface-3)]/60 text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border-[var(--border-main)]'
                      }`}
                    >
                      {b}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between min-h-[26px] mb-1.5">
                <label className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1">
                  <span>Dòng xe (Số loại)</span>
                  <span className="text-red-500">*</span>
                </label>
                {reviewFields.includes('vehicleModel') && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-500 dark:text-amber-400 border border-amber-500/30 animate-in fade-in duration-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 animate-pulse" />
                    <span>Cần kiểm tra</span>
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type="text"
                  value={model}
                  onChange={(e) => {
                    setModel(e.target.value);
                    if (reviewFields.includes('vehicleModel')) {
                      setReviewFields((prev) => prev.filter((f) => f !== 'vehicleModel'));
                    }
                  }}
                  placeholder="VD: VF 8, CX-5, Camry..."
                  className={`w-full h-11 rounded-xl px-3.5 text-sm text-[var(--text-main)] border focus:outline-none transition-all ${
                    reviewFields.includes('vehicleModel')
                      ? 'border-amber-500/60 bg-amber-500/[0.03] focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20'
                      : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-soft)]'
                  }`}
                  required
                />
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-2 flex items-center gap-1 min-h-[22px]">
                <span className="material-symbols-outlined text-[14px] text-[var(--text-muted)]">info</span>
                <span>Khớp mục "Số loại" mặt sau Cà-vẹt</span>
              </div>
            </div>
          </div>

          {/* 5. Custom Name & Vehicle Color */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <div className="flex items-center justify-between min-h-[26px] mb-1.5">
                <label className="text-xs font-bold text-[var(--text-main)]">
                  Tên gợi nhớ
                </label>
                <span className="text-[10px] text-[var(--text-muted)]">(Tùy chọn)</span>
              </div>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="VD: Xe gia đình, Xe công tác..."
                className="w-full h-11 rounded-xl px-3.5 text-sm text-[var(--text-main)] bg-[var(--bg-surface-2)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-soft)] focus:outline-none transition-all"
              />
            </div>

            <div>
              <div className="flex items-center justify-between min-h-[26px] mb-1.5">
                <label className="text-xs font-bold text-[var(--text-main)]">
                  Màu sắc xe
                </label>
                {reviewFields.includes('vehicleColor') && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-500 dark:text-amber-400 border border-amber-500/30 animate-in fade-in duration-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 animate-pulse" />
                    <span>Cần kiểm tra</span>
                  </span>
                )}
              </div>
              <input
                type="text"
                value={color}
                onChange={(e) => {
                  setColor(e.target.value);
                  if (reviewFields.includes('vehicleColor')) {
                    setReviewFields((prev) => prev.filter((f) => f !== 'vehicleColor'));
                  }
                }}
                placeholder="VD: Đen, Trắng, Đỏ Pha Lê..."
                className={`w-full h-11 rounded-xl px-3.5 text-sm text-[var(--text-main)] border focus:outline-none transition-all ${
                  reviewFields.includes('vehicleColor')
                    ? 'border-amber-500/60 bg-amber-500/[0.03] focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20'
                    : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary-soft)]'
                }`}
              />
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                <span className="text-[10px] text-[var(--text-muted)] mr-0.5 select-none">Gợi ý:</span>
                {POPULAR_COLORS.map((c) => {
                  const isActive = color.trim().toLowerCase() === c.toLowerCase();
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setColor(c);
                        if (reviewFields.includes('vehicleColor')) {
                          setReviewFields((prev) => prev.filter((f) => f !== 'vehicleColor'));
                        }
                      }}
                      className={`text-[11px] px-2 py-0.5 rounded-lg border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500 dark:text-emerald-400 font-bold shadow-xs'
                          : 'bg-[var(--bg-surface-3)]/60 text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border-[var(--border-main)]'
                      }`}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 6. Auto Payment Option */}
          <div
            onClick={() => setAutoPayment(!autoPayment)}
            className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
              autoPayment
                ? 'bg-emerald-500/[0.04] border-emerald-500/30 shadow-xs'
                : 'bg-[var(--bg-surface-2)] border-[var(--border-main)] hover:border-[var(--border-accent)]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${
                  autoPayment
                    ? 'bg-emerald-500/15 text-emerald-500 dark:text-emerald-400 border-emerald-500/30'
                    : 'bg-[var(--bg-surface-3)] text-[var(--text-muted)] border-[var(--border-main)]'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]">account_balance_wallet</span>
              </div>
              <div className="min-w-0">
                <span className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                  <span>Tự động thanh toán qua ví (Auto-Payment)</span>
                  {autoPayment && (
                    <span className="text-[10px] font-semibold text-emerald-500 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.2 rounded border border-emerald-500/20">
                      Đang bật
                    </span>
                  )}
                </span>
                <span className="text-[11px] text-[var(--text-muted)] block mt-0.5 truncate sm:whitespace-normal">
                  Tự động trừ phí qua Ví SpaceIn và mở barie không dừng khi quét biển số tại cổng ra
                </span>
              </div>
            </div>

            <div
              className={`w-12 h-6 rounded-full transition-colors relative p-0.5 shrink-0 ${
                autoPayment ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                  autoPayment ? 'translate-x-6' : 'translate-x-0'
                }`}
              />
            </div>
          </div>

          {/* Form error alert */}
          {formError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
              <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
              <span>{formError}</span>
            </div>
          )}

          {/* Footer CTAs */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--border-main)]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting || isUploadingCert}
              className="px-4 py-2.5 rounded-xl border border-[var(--border-main)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isUploadingCert}
              className="px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-[var(--on-primary)] border-t-transparent rounded-full animate-spin" />
                  <span>Đang đăng ký xe...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[18px]">add_circle</span>
                  <span>Xác nhận thêm xe</span>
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
