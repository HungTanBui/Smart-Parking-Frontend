import React, { useState, useRef } from 'react';
import { 
  VehicleType, 
  validateVietnamesePlate, 
  formatPlateDisplay,
  VIETNAMESE_PROVINCES 
} from '@/domain/entities/vehicle.entity';
import { RegisterVehicleDto } from '@/services/api/vehicle.service';

interface AddVehicleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (dto: RegisterVehicleDto) => Promise<void> | void;
  isMaxLimit?: boolean;
}

const POPULAR_BRANDS = [
  'VinFast', 'Toyota', 'Mazda', 'Hyundai', 'Honda', 
  'Kia', 'Mercedes-Benz', 'BMW', 'Porsche', 'Ford', 'Lexus'
];

export const AddVehicleModal: React.FC<AddVehicleModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  isMaxLimit = false,
}) => {
  const [plateInput, setPlateInput] = useState('');
  const [brand, setBrand] = useState('VinFast');
  const [model, setModel] = useState('VF 8');
  const [nickname, setNickname] = useState('');
  const [color, setColor] = useState('Đen Obsidian');
  const [vehicleType, setVehicleType] = useState<VehicleType>('ev');
  const [ePassSynced, setEPassSynced] = useState(true);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  // Live formatting & province detection
  const detectedProvinceCode = plateInput.replace(/[^A-Z0-9]/gi, '').slice(0, 2);
  const detectedProvince = VIETNAMESE_PROVINCES[detectedProvinceCode];
  const plateValidation = plateInput.length >= 6 ? validateVietnamesePlate(plateInput) : null;

  const handlePlateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const formatted = formatPlateDisplay(raw);
    setPlateInput(formatted);
    setFormError(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setFileError('Kích thước tệp vượt quá 5MB. Vui lòng chọn tệp nhỏ hơn.');
      return;
    }

    if (!['image/jpeg', 'image/png', 'application/pdf'].includes(file.type)) {
      setFileError('Chỉ hỗ trợ định dạng JPG, PNG hoặc PDF.');
      return;
    }

    setFileError(null);
    setUploadedFile(file);

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => setFilePreview(reader.result as string);
      reader.readAsDataURL(file);
    } else {
      setFilePreview(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isMaxLimit) {
      setFormError('Tài khoản đã đạt mức tối đa 10/10 xe theo quy định BR-VEH-01.');
      return;
    }

    const validation = validateVietnamesePlate(plateInput);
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
        licensePlate: plateInput,
        brand,
        model,
        nickname: nickname.trim() || `Xe ${brand} ${model}`,
        color: color.trim() || 'Màu tiêu chuẩn',
        type: vehicleType,
        ePassSynced,
        registrationCertificate: uploadedFile,
      });
      // Reset form on success
      setPlateInput('');
      setNickname('');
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
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl p-6 flex flex-col gap-5 text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif]">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[var(--border-main)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center border border-[var(--border-accent)]">
              <span className="material-symbols-outlined text-[24px]">directions_car</span>
            </div>
            <div>
              <h3 className="text-lg font-bold text-[var(--text-main)]">Thêm phương tiện mới</h3>
              <p className="text-xs text-[var(--text-muted)]">
                Đăng ký biển số xe để tự động nhận diện LPR và mở barie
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
          
          {/* License Plate Field */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                <span>Biển số xe (Việt Nam) *</span>
                <span className="text-[10px] text-[var(--text-muted)] font-normal">
                  (Theo Thông tư 79/2024/TT-BCA)
                </span>
              </label>
              {detectedProvince && (
                <span className="text-[11px] font-semibold text-[var(--primary)] bg-[var(--primary-soft)] px-2 py-0.5 rounded-full border border-[var(--border-accent)]">
                  {detectedProvince}
                </span>
              )}
            </div>

            <div className="relative">
              <input
                type="text"
                value={plateInput}
                onChange={handlePlateChange}
                maxLength={11}
                placeholder="VD: 51H-123.45 hoặc 29A-1234"
                className="w-full h-13 bg-[var(--bg-surface-2)] rounded-xl px-4 text-center font-bold tracking-widest text-lg text-[var(--primary)] placeholder:text-[var(--text-dim)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)] uppercase transition-all shadow-inner"
                required
              />
              <span className="absolute right-3.5 top-3.5 text-[var(--text-muted)] material-symbols-outlined text-[20px] pointer-events-none">
                pin
              </span>
            </div>

            {/* Validation indicator */}
            {plateValidation && !plateValidation.isValid && (
              <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">error</span>
                {plateValidation.message}
              </p>
            )}
            <p className="text-[11px] text-[var(--text-muted)] mt-1">
              Hệ thống tự động chuẩn hóa định dạng. Nhập <code className="text-[var(--primary)]">51H92811</code> để thử nghiệm kịch bản xung đột sở hữu.
            </p>
          </div>

          {/* Vehicle Type Selector */}
          <div>
            <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
              Loại động cơ / Năng lượng *
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { id: 'ev' as VehicleType, label: 'Thuần Điện (EV)', icon: 'electric_car', desc: 'Ưu tiên trạm sạc' },
                { id: 'gasoline' as VehicleType, label: 'Động cơ Xăng', icon: 'local_gas_station', desc: 'Tiêu chuẩn' },
                { id: 'hybrid' as VehicleType, label: 'Hybrid Xăng-Điện', icon: 'eco', desc: 'Tiết kiệm' },
                { id: 'diesel' as VehicleType, label: 'Động cơ Dầu', icon: 'oil_barrel', desc: 'Xe tải/SUV lớn' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setVehicleType(t.id)}
                  className={`p-2.5 rounded-xl border text-left flex flex-col items-center gap-1 transition-all cursor-pointer ${
                    vehicleType === t.id
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] shadow-xs'
                      : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[22px]">{t.icon}</span>
                  <span className="text-xs font-bold text-center">{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Brand & Model */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
                Hãng xe *
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="VD: VinFast, Mazda..."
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
                Dòng xe (Model) *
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

          {/* Nickname & Color */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
                Tên gợi nhớ (Tùy chọn)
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
                Màu sắc ngoại thất
              </label>
              <input
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="VD: Đen Obsidian, Trắng Polar"
                className="w-full h-11 bg-[var(--bg-surface-2)] rounded-xl px-3.5 text-sm text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none"
              />
            </div>
          </div>

          {/* Registration Certificate Upload Zone (BR-SUB-03, LC-04) */}
          <div>
            <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
              Ảnh giấy đăng ký xe (Cà-vẹt) • Khuyên dùng
            </label>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/jpeg,image/png,application/pdf"
              className="hidden"
            />

            {!uploadedFile ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                className="p-4 rounded-xl bg-[var(--bg-surface-2)] border-2 border-dashed border-[var(--border-main)] hover:border-[var(--primary)] transition-colors flex flex-col items-center justify-center text-center cursor-pointer group"
              >
                <div className="w-10 h-10 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-[24px]">cloud_upload</span>
                </div>
                <span className="text-xs font-bold text-[var(--text-main)]">
                  Bấm hoặc kéo thả ảnh giấy đăng ký xe vào đây
                </span>
                <span className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Định dạng: JPG, PNG, PDF (Tối đa 5MB) • Dùng để xác minh quyền sở hữu nhanh chóng
                </span>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {filePreview ? (
                    <img
                      src={filePreview}
                      alt="Cà vẹt"
                      className="w-12 h-12 object-cover rounded-lg border border-[var(--border-main)]"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-[var(--bg-surface-3)] flex items-center justify-center text-[var(--primary)]">
                      <span className="material-symbols-outlined text-[24px]">picture_as_pdf</span>
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--text-main)] truncate">
                      {uploadedFile.name}
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)]">
                      {(uploadedFile.size / (1024 * 1024)).toFixed(2)} MB • Đã sẵn sàng tải lên
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUploadedFile(null);
                    setFilePreview(null);
                  }}
                  className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                  title="Xóa tệp"
                >
                  <span className="material-symbols-outlined text-[18px]">delete</span>
                </button>
              </div>
            )}
            {fileError && (
              <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">error</span>
                {fileError}
              </p>
            )}
          </div>

          {/* ePass / VETC Auto sync checkbox */}
          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors">
            <input
              type="checkbox"
              checked={ePassSynced}
              onChange={(e) => setEPassSynced(e.target.checked)}
              className="w-4 h-4 rounded text-[var(--primary)] accent-[var(--primary)]"
            />
            <div className="text-xs">
              <span className="font-bold text-[var(--text-main)]">Tự động đồng bộ tài khoản e-Pass / VETC</span>
              <p className="text-[11px] text-[var(--text-muted)]">
                Cho phép thanh toán tự động khi qua trạm thu phí bãi đỗ thông minh
              </p>
            </div>
          </label>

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
              disabled={isSubmitting}
              className="px-4 py-2.5 rounded-xl border border-[var(--border-main)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-[var(--on-primary)] border-t-transparent rounded-full animate-spin" />
                  <span>Đang xử lý...</span>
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
