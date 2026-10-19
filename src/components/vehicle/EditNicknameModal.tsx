import React, { useState, useEffect, useRef } from 'react';
import { Vehicle, VehicleType, getVehicleTypeLabel, ENGINE_TYPE_OPTIONS } from '@/domain/entities/vehicle.entity';
import { vehicleService } from '@/services/api/vehicle.service';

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
  const [vehicleCategory, setVehicleCategory] = useState<'Car' | 'Motorbike'>('Car');
  const [nickname, setNickname] = useState('');
  const [color, setColor] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [engineType, setEngineType] = useState<VehicleType>('unspecify');
  const [autoPayment, setAutoPayment] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Image handling
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isDeletingImage, setIsDeletingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (vehicle) {
      setPlate(vehicle.licensePlate || '');
      setNickname(vehicle.nickname || '');
      setColor(vehicle.color || '');
      setBrand(vehicle.brand || '');
      setModel(vehicle.model || '');
      setEngineType(vehicle.type || 'unspecify');
      setAutoPayment(vehicle.autoPayment ?? true);
      
      const isBike = vehicle.vehicleType === 'Motorbike' || vehicle.vehicleType === 'motorcycle';
      setVehicleCategory(isBike ? 'Motorbike' : 'Car');

      setErrorMsg(null);
      setIsSubmitting(false);

      if (vehicle.hasImage) {
        vehicleService.getVehicleImageBlobUrl(vehicle.id).then((url) => {
          setImagePreview(url);
        });
      } else {
        setImagePreview(null);
      }
    }
  }, [vehicle, isOpen]);

  if (!isOpen || !vehicle) return null;

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Ảnh xe phải nhỏ hơn hoặc bằng 5MB theo quy định backend.');
      return;
    }

    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      setErrorMsg('Chỉ hỗ trợ ảnh định dạng JPG hoặc PNG.');
      return;
    }

    setIsUploadingImage(true);
    setErrorMsg(null);
    try {
      const res = await vehicleService.uploadVehicleImage(vehicle.id, file);
      if (!res.success || !res.vehicle) {
        setErrorMsg(res.error || 'Không thể tải ảnh xe lên máy chủ.');
      } else {
        const freshUrl = await vehicleService.getVehicleImageBlobUrl(vehicle.id);
        setImagePreview(freshUrl);
        if (onImageUpdated) onImageUpdated(res.vehicle);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi khi tải ảnh xe lên máy chủ.');
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleDeleteImage = async () => {
    if (!confirm('Bạn có chắc muốn xóa ảnh đại diện của xe này?')) return;
    setIsDeletingImage(true);
    setErrorMsg(null);
    try {
      const res = await vehicleService.deleteVehicleImage(vehicle.id);
      if (!res.success || !res.vehicle) {
        setErrorMsg(res.error || 'Không thể xóa ảnh xe.');
      } else {
        setImagePreview(null);
        if (onImageUpdated) onImageUpdated(res.vehicle);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi khi xóa ảnh xe.');
    } finally {
      setIsDeletingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await onSave(vehicle.id, {
        customName: nickname.trim() || `${brand || vehicle.brand} ${model || vehicle.model}`,
        vehicleColor: color.trim() || 'Màu tiêu chuẩn',
        engineType,
        autoPayment,
        vehicleBrand: brand.trim() || vehicle.brand,
        vehicleModel: model.trim() || vehicle.model,
        licensePlate: plate.trim() || vehicle.licensePlate,
        vehicleType: vehicleCategory,
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Không thể lưu thay đổi thông tin xe.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl p-6 flex flex-col gap-5 text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif]">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-[var(--border-main)]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">edit_note</span>
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-main)]">Chỉnh sửa thông tin xe</h3>
              <p className="text-[11px] text-[var(--text-muted)]">Cập nhật thông tin chi tiết phương tiện đồng bộ với máy chủ</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Vehicle Summary Badge */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] flex items-center justify-center font-bold">
              <span className="material-symbols-outlined text-[22px]">directions_car</span>
            </div>
            <div>
              <span className="text-xs font-bold text-[var(--text-main)] block">
                {vehicle.brand} {vehicle.model}
              </span>
              <span className="text-[10px] text-[var(--text-muted)]">
                Mã xe: <strong className="font-mono text-[var(--text-main)]">{vehicle.vehicleCode || `veh-${vehicle.id.slice(0, 8)}`}</strong>
              </span>
            </div>
          </div>
          <span className="font-bold tracking-widest text-xs uppercase px-2.5 py-1 rounded bg-[var(--bg-surface-3)] text-[var(--primary)] border border-[var(--border-main)] font-mono">
            {vehicle.licensePlate}
          </span>
        </div>

        {/* Error alert if any */}
        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Vehicle Image Upload / Management */}
        <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px] text-[var(--primary)]">add_photo_alternate</span>
              <span>Ảnh phương tiện</span>
            </label>
            <span className="text-[10px] text-[var(--text-muted)]">Tối đa 5MB • JPG, PNG</span>
          </div>

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleImageFileChange}
            accept="image/jpeg,image/png"
            className="hidden"
          />

          {imagePreview ? (
            <div className="flex items-center justify-between gap-3 p-2 bg-[var(--bg-surface)] rounded-xl border border-[var(--border-main)]">
              <div className="flex items-center gap-3">
                <img
                  src={imagePreview}
                  alt={vehicle.model}
                  className="w-16 h-12 object-cover rounded-lg border border-[var(--border-main)] shadow-xs"
                />
                <div>
                  <span className="text-xs font-bold text-[var(--text-main)] block">Đã có ảnh phương tiện</span>
                  <span className="text-[10px] text-emerald-400 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[12px]">check_circle</span>
                    <span>Đã đồng bộ với máy chủ</span>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isUploadingImage || isDeletingImage}
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-semibold text-[var(--text-main)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isUploadingImage ? 'Đang đổi...' : 'Đổi ảnh'}
                </button>
                <button
                  type="button"
                  disabled={isUploadingImage || isDeletingImage}
                  onClick={handleDeleteImage}
                  className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer disabled:opacity-50"
                  title="Xóa ảnh"
                >
                  <span className="material-symbols-outlined text-[18px]">delete</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={isUploadingImage}
              onClick={() => fileInputRef.current?.click()}
              className="p-3 rounded-xl border-2 border-dashed border-[var(--border-main)] hover:border-[var(--primary)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] transition-all flex items-center justify-center gap-2 cursor-pointer text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)]"
            >
              <span className="material-symbols-outlined text-[20px] text-[var(--primary)]">upload</span>
              <span>{isUploadingImage ? 'Đang tải ảnh...' : 'Tải lên ảnh xe (tối đa 5MB)'}</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          
          {/* License Plate & Vehicle Category */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
            <div>
              <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
                Biển số đăng ký xe
              </label>
              <input
                type="text"
                value={plate}
                onChange={(e) => setPlate(e.target.value)}
                placeholder="VD: 51H-123.45 hoặc 12-A6 1123..."
                className="w-full h-10 bg-[var(--bg-surface)] rounded-xl px-3.5 text-xs text-[var(--text-main)] font-mono font-bold uppercase border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none transition-all"
                required
              />
              <span className="text-[10px] text-[var(--text-muted)] mt-1 block">
                Định dạng chuẩn ô tô hoặc xe máy
              </span>
            </div>

            <div>
              <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
                Phân loại phương tiện
              </label>
              <div className="grid grid-cols-2 gap-1.5 h-10">
                <button
                  type="button"
                  onClick={() => setVehicleCategory('Car')}
                  className={`rounded-xl border flex items-center justify-center gap-1.5 text-xs font-bold transition-all cursor-pointer ${
                    vehicleCategory === 'Car'
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] shadow-xs'
                      : 'border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">directions_car</span>
                  <span>Ô tô</span>
                </button>

                <button
                  type="button"
                  onClick={() => setVehicleCategory('Motorbike')}
                  className={`rounded-xl border flex items-center justify-center gap-1.5 text-xs font-bold transition-all cursor-pointer ${
                    vehicleCategory === 'Motorbike'
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] shadow-xs'
                      : 'border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">two_wheeler</span>
                  <span>Xe máy</span>
                </button>
              </div>
            </div>
          </div>

          {/* Custom Name */}
          <div>
            <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
              Tên gợi nhớ cho xe
            </label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="VD: Xe gia đình, Xe đi làm, Xe công tác..."
              className="w-full h-10 bg-[var(--bg-surface-2)] rounded-xl px-3.5 text-xs text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none transition-all placeholder:text-[var(--text-muted)]/50"
              required
            />
          </div>

          {/* Brand & Model */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
                Hãng xe
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="VD: VinFast, Mazda..."
                className="w-full h-10 bg-[var(--bg-surface-2)] rounded-xl px-3.5 text-xs text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none transition-all"
                required
              />
            </div>
            <div>
              <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
                Dòng xe
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="VD: VF 8, CX-5..."
                className="w-full h-10 bg-[var(--bg-surface-2)] rounded-xl px-3.5 text-xs text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none transition-all"
                required
              />
            </div>
          </div>

          {/* Engine Type */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[var(--primary)]">bolt</span>
                <span>Loại động cơ / Năng lượng</span>
              </label>
              <span className="text-[10px] text-[var(--text-muted)]">
                Đang chọn: <strong>{getVehicleTypeLabel(engineType)}</strong>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ENGINE_TYPE_OPTIONS.map((opt) => {
                const isSelected = engineType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setEngineType(opt.value)}
                    className={`p-2.5 rounded-xl border text-left flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${isSelected
                      ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] shadow-xs'
                      : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                      }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">{opt.icon}</span>
                    <span className="text-[11px] font-bold text-center leading-tight">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Vehicle Color */}
          <div>
            <label className="text-xs font-bold text-[var(--text-main)] block mb-1.5">
              Màu sắc xe
            </label>
            <input
              type="text"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="VD: Đen Obsidian, Trắng Ngọc Trai, Đỏ Ruby, Xám Xi Măng..."
              className="w-full h-10 bg-[var(--bg-surface-2)] rounded-xl px-3.5 text-xs text-[var(--text-main)] border border-[var(--border-main)] focus:border-[var(--primary)] focus:outline-none transition-all placeholder:text-[var(--text-muted)]/50"
            />
          </div>

          {/* Auto Payment Toggle */}
          <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0 border border-[var(--border-accent)]">
                <span className="material-symbols-outlined text-[18px]">account_balance_wallet</span>
              </div>
              <div>
                <span className="text-xs font-bold text-[var(--text-main)] block">
                  Tự động thanh toán qua ví (Auto-Payment)
                </span>
                <span className="text-[10px] text-[var(--text-muted)] block">
                  Tự động trừ tiền và mở barie khi quét biển số ra bãi
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAutoPayment(!autoPayment)}
              className={`w-11 h-6 rounded-full transition-colors relative cursor-pointer p-0.5 shrink-0 ${
                autoPayment ? 'bg-[var(--primary)]' : 'bg-slate-700'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white transition-transform ${
                  autoPayment ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--border-main)]">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[var(--border-main)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4.5 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] font-bold text-xs shadow-md hover:bg-[var(--primary-hover)] transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[16px]">check</span>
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
