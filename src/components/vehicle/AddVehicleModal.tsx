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
  'Honda', 'Yamaha', 'VinFast', 'Toyota', 'Mazda',
  'Hyundai', 'Kia', 'Mercedes-Benz', 'BMW', 'Ford'
];

const MAX_CERTIFICATE_SIZE = 10 * 1024 * 1024; // Tối đa 10MB theo chuẩn API backend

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
  const [vehicleCategory, setVehicleCategory] = useState<'Car' | 'Motorbike'>('Car');
  const [autoPayment, setAutoPayment] = useState<boolean>(true);

  // Certificate upload & OCR state
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isUploadingCert, setIsUploadingCert] = useState(false);
  const [certSuccessNotice, setCertSuccessNotice] = useState<string | null>(null);

  // Form submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  /**
   * Handles certificate upload (picture of back side of VRC, size < 1MB)
   * Calls POST api/user/vehicle/add-vehicle-certificate
   * Updates all form fields with the received OCR infos
   */
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate size <= 10MB
    if (file.size > MAX_CERTIFICATE_SIZE) {
      setFileError('Kích thước ảnh phải nhỏ hơn hoặc bằng 10MB theo quy định (kích thước hiện tại: ' + (file.size / (1024 * 1024)).toFixed(2) + 'MB).');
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
    setUploadedFile(file);

    // Create thumbnail preview
    const reader = new FileReader();
    reader.onload = () => setFilePreview(reader.result as string);
    reader.readAsDataURL(file);

    // Call POST api/user/vehicle/add-vehicle-certificate
    setIsUploadingCert(true);
    try {
      const res = await vehicleService.addVehicleCertificate(file);

      if (res.error) {
        setFileError(`Lỗi trích xuất Cà-vẹt (${res.status}): ${res.error}`);
      } else if (res.data) {
        // Automatically update/refresh all the fields with received infos
        const { licensePlate, vehicleBrand, vehicleModel, vehicleColor } = res.data;
        if (licensePlate) setPlateInput(formatPlateDisplay(licensePlate));
        if (vehicleBrand) setBrand(vehicleBrand);
        if (vehicleModel) setModel(vehicleModel);
        if (vehicleColor) setColor(vehicleColor);

        setCertSuccessNotice(
          `Đã quét OCR mặt sau Cà-vẹt thành công! Tự động cập nhật: Biển số (${licensePlate || 'N/A'}), Hãng (${vehicleBrand || 'N/A'}), Model (${vehicleModel || 'N/A'}), Màu (${vehicleColor || 'N/A'}).`
        );
      }
    } catch (err: any) {
      setFileError(err.message || 'Không thể tải lên ảnh Cà-vẹt xe.');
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
        vehicleType: vehicleCategory,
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
      setVehicleCategory('Car');
      setAutoPayment(true);
      setUploadedFile(null);
      setFilePreview(null);
      onClose();
    } catch (err: any) {
      setFormError(err.message || 'Có lỗi xảy ra khi thêm phương tiện.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl p-6 flex flex-col gap-5 text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif]">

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
                Tối đa 10MB • Quét OCR tự động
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
                  Định dạng: JPG, PNG, WebP (Dung lượng tối đa <strong>10MB</strong>)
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
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2 font-medium">
                <span className="material-symbols-outlined text-[18px] shrink-0">check_circle</span>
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
          <LicensePlateBlockInput
            value={plateInput}
            onChange={(conducted) => {
              setPlateInput(conducted);
              setFormError(null);
              // Auto-detect vehicle category from plate
              const val = validateVietnamesePlate(conducted);
              if (val.isValid && val.vehicleCategory) {
                setVehicleCategory(val.vehicleCategory === 'motorbike' ? 'Motorbike' : 'Car');
              }
            }}
          />

          {/* 2.5 Vehicle Category Selector (Ô tô / Xe máy) */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-[var(--text-main)] flex items-center justify-between">
              <span>Phân loại phương tiện</span>
              <span className="text-[10px] text-[var(--text-muted)]">
                Tự động nhận diện: <strong>{vehicleCategory === 'Motorbike' ? 'Xe máy' : 'Ô tô'}</strong>
              </span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setVehicleCategory('Car')}
                className={`py-2 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                  vehicleCategory === 'Car'
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] shadow-xs'
                    : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">directions_car</span>
                <span>Ô tô (Car)</span>
              </button>

              <button
                type="button"
                onClick={() => setVehicleCategory('Motorbike')}
                className={`py-2 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                  vehicleCategory === 'Motorbike'
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] shadow-xs'
                    : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">two_wheeler</span>
                <span>Xe máy / Mô tô (Motorbike)</span>
              </button>
            </div>
          </div>

          {/* 3. Engine Type Selector (Optional, default unspecify, options: gas/oil, hybrid, ev, unspecify) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                <span>Loại động cơ / Năng lượng</span>
                <span className="text-[11px] font-normal text-[var(--text-muted)]">(Tùy chọn)</span>
              </label>
              <span className="text-[10px] text-[var(--text-muted)]">
                Mặc định: <strong>Không xác định</strong>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {ENGINE_TYPE_OPTIONS.map((opt) => {
                const isSelected = vehicleType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setVehicleType(opt.value)}
                    className={`p-2.5 rounded-xl border text-left flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${isSelected
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] shadow-xs'
                      : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                      }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">{opt.icon}</span>
                    <span className="text-[11px] font-bold text-center leading-tight">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Brand & Model */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
                Hãng xe <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="VD: VinFast, Mazda, Toyota..."
                  className="w-full h-11 bg-[var(--bg-surface-2)] rounded-xl px-3.5 text-sm text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none"
                  required
                />
              </div>
              <div className="flex flex-wrap gap-1 mt-1.5">
                {POPULAR_BRANDS.slice(0, 4).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setBrand(b)}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-surface-3)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] transition-colors cursor-pointer"
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
                Dòng Xe <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="VD: VF 8, CX-5, Camry..."
                className="w-full h-11 bg-[var(--bg-surface-2)] rounded-xl px-3.5 text-sm text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none"
                required
              />
            </div>
          </div>

          {/* 5. Custom Name & Vehicle Color */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
                Tên gợi nhớ
              </label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="VD: Xe gia đình, Xe công tác"
                className="w-full h-11 bg-[var(--bg-surface-2)] rounded-xl px-3.5 text-sm text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
                Màu sắc xe
              </label>
              <input
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="VD: Đen, Trắng, Đỏ Pha Lê..."
                className="w-full h-11 bg-[var(--bg-surface-2)] rounded-xl px-3.5 text-sm text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none"
              />
            </div>
          </div>

          {/* 6. Auto Payment Option */}
          <div className="p-3.5 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0 border border-[var(--border-accent)]">
                <span className="material-symbols-outlined text-[20px]">account_balance_wallet</span>
              </div>
              <div>
                <span className="text-xs font-bold text-[var(--text-main)] block">
                  Tự động thanh toán qua ví (Auto-Payment)
                </span>
                <span className="text-[11px] text-[var(--text-muted)] block mt-0.5">
                  Tự động trừ phí qua Ví SpaceIn và mở barie không dừng khi quét biển số tại cổng ra
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAutoPayment(!autoPayment)}
              className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer p-0.5 shrink-0 ${
                autoPayment ? 'bg-[var(--primary)]' : 'bg-slate-700'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  autoPayment ? 'translate-x-6' : 'translate-x-0'
                }`}
              />
            </button>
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
