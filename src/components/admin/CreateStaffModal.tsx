import React, { useState } from 'react';
import { X, UserPlus, Eye, EyeOff, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { UserManagementService } from '@/services/api/user-management.service';
import { staffAssignmentService } from '@/services/api/staff-assignment.service';

interface CreateStaffModalProps {
  isOpen: boolean;
  onClose: () => void;
  lots: Array<{ id: string; name: string; code?: string }>;
  onSuccess: () => void;
}

export const CreateStaffModal: React.FC<CreateStaffModalProps> = ({
  isOpen,
  onClose,
  lots,
  onSuccess,
}) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [selectedLotId, setSelectedLotId] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const resetForm = () => {
    setFullName('');
    setEmail('');
    setPassword('');
    setPhoneNumber('');
    setSelectedLotId('');
    setShowPassword(false);
    setErrorMessage(null);
  };

  const handleClose = () => {
    if (isSubmitting) return;
    resetForm();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!fullName.trim()) {
      setErrorMessage('Vui lòng nhập họ và tên nhân viên.');
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMessage('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    if (!password || password.length < 6) {
      setErrorMessage('Mật khẩu khởi tạo phải có tối thiểu 6 ký tự.');
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Create staff user
      const createdUser = await UserManagementService.createUser({
        fullName: fullName.trim(),
        email: email.trim(),
        password: password.trim(),
        phoneNumber: phoneNumber.trim() || undefined,
        role: 'staff',
        isActive: true,
      });

      // 2. If a parking lot is chosen, assign immediately
      if (selectedLotId && createdUser.id) {
        try {
          await staffAssignmentService.assignStaff({
            staffUserId: createdUser.id,
            parkingLotId: selectedLotId,
            note: 'Phân công trực khi tạo tài khoản nhân viên',
          });
        } catch (assignErr: any) {
          console.warn('Tạo nhân viên thành công nhưng phân công bãi gặp sự cố:', assignErr);
        }
      }

      resetForm();
      onSuccess();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Không thể tạo tài khoản nhân viên.');
      setErrorMessage(err.message || 'Không thể tạo tài khoản nhân viên.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-lg rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--border-main)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center">
              <UserPlus size={18} />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-[var(--text-main)]">
                Thêm nhân viên mới
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Tạo tài khoản nhân viên vận hành và phân công bãi trực
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4 text-xs sm:text-sm">
          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-medium">
              {errorMessage}
            </div>
          )}

          {/* Full Name */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
              Họ và tên <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ví dụ: Nguyễn Văn A"
              className="w-full px-3.5 py-2.5 bg-[var(--bg-page)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary)] transition-all"
              required
            />
          </div>

          {/* Email */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
              Email đăng nhập <span className="text-rose-500">*</span>
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nhanvien@spacein.vn"
              className="w-full px-3.5 py-2.5 bg-[var(--bg-page)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary)] transition-all"
              required
            />
          </div>

          {/* Phone & Password */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                Số điện thoại
              </label>
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="0912 345 678"
                className="w-full px-3.5 py-2.5 bg-[var(--bg-page)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary)] transition-all font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                Mật khẩu khởi tạo <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full pl-3.5 pr-10 py-2.5 bg-[var(--bg-page)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary)] transition-all"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)]"
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
          </div>

          {/* Parking Lot Assignment */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
              Phân công bãi trực ban đầu
            </label>
            <select
              value={selectedLotId}
              onChange={(e) => setSelectedLotId(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-[var(--bg-page)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] focus:outline-hidden focus:border-[var(--primary)] font-medium cursor-pointer"
            >
              <option value="">Chưa phân bãi (chờ chỉ định sau)</option>
              {lots.map((lot) => (
                <option key={lot.id} value={lot.id}>
                  {lot.name}
                </option>
              ))}
            </select>
          </div>

          {/* Buttons */}
          <div className="mt-2 pt-4 border-t border-[var(--border-main)] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl border border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] font-semibold text-xs transition-colors cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] hover:brightness-110 font-bold text-xs shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Đang tạo...</span>
                </>
              ) : (
                <>
                  <UserPlus size={14} />
                  <span>Tạo nhân viên</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateStaffModal;

