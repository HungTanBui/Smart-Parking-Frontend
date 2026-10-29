import React, { useState, useEffect } from 'react';
import {
  X,
  RefreshCw,
  Clock,
  User,
  Eye,
  EyeOff,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  staffAssignmentService,
  StaffAssignmentItem,
} from '@/services/api/staff-assignment.service';
import { userService, StaffUserItem } from '@/services/api/user.service';

export interface StaffTransferModalLotItem {
  id: string;
  name: string;
  code?: string;
  address?: string;
  totalCapacity?: number;
  status?: string;
}

export interface StaffTransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  lots: StaffTransferModalLotItem[];
  initialStaffUserId?: string;
  onSuccess?: () => void;
  staffList?: StaffUserItem[];
  assignments?: StaffAssignmentItem[];
}

/**
 * Calculates work tenure in days since account creation
 */
const formatWorkDuration = (createdAt?: string): string => {
  if (!createdAt) return 'Chưa có thông tin';
  const start = new Date(createdAt);
  if (isNaN(start.getTime())) return '3 ngày';
  const now = new Date();
  const diffMs = Math.max(0, now.getTime() - start.getTime());
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  return `${diffDays} ngày`;
};

/**
 * Formats ISO date to Vietnamese dd/MM/yyyy
 */
const formatDateOnly = (dateString?: string): string => {
  if (!dateString) return '--';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return '--';
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

export const StaffTransferModal: React.FC<StaffTransferModalProps> = ({
  isOpen,
  onClose,
  lots,
  initialStaffUserId,
  onSuccess,
  staffList,
  assignments: assignmentsProp,
}) => {
  const [assignments, setAssignments] = useState<StaffAssignmentItem[]>(assignmentsProp || []);
  const [staffUsers, setStaffUsers] = useState<StaffUserItem[]>(staffList || []);
  const [, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form states
  const [selectedStaffUserId, setSelectedStaffUserId] = useState(initialStaffUserId || '');
  const [targetLotId, setTargetLotId] = useState('');

  // Editable personnel fields
  const [editFullName, setEditFullName] = useState('');
  const [editPhoneNumber, setEditPhoneNumber] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPassword, setEditPassword] = useState('Staff@123456');
  const [showPassword, setShowPassword] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [assignRes, staffRes] = await Promise.allSettled([
        staffAssignmentService.getAssignments({ activeOnly: true }),
        userService.getStaffUsers({ pageSize: 500 }),
      ]);

      if (assignRes.status === 'fulfilled' && assignRes.value) {
        const rawAssign = assignRes.value.data;
        const assignList = Array.isArray(rawAssign)
          ? rawAssign
          : Array.isArray((rawAssign as any)?.items)
          ? (rawAssign as any).items
          : Array.isArray(assignRes.value)
          ? (assignRes.value as any)
          : [];
        setAssignments(assignList);
      }

      if (staffRes.status === 'fulfilled' && staffRes.value) {
        const rawStaff = staffRes.value.data;
        const staffListItems = Array.isArray(rawStaff)
          ? rawStaff
          : Array.isArray((rawStaff as any)?.items)
          ? (rawStaff as any).items
          : Array.isArray(staffRes.value)
          ? (staffRes.value as any)
          : [];
        setStaffUsers(staffListItems);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      if (!staffList || staffList.length === 0 || !assignmentsProp || assignmentsProp.length === 0) {
        loadData();
      }
      setSelectedStaffUserId(initialStaffUserId || '');
    }
  }, [isOpen, initialStaffUserId, staffList, assignmentsProp]);

  const rawStaffList = staffList && staffList.length > 0 ? staffList : staffUsers;
  const activeStaffList = Array.isArray(rawStaffList) ? rawStaffList : [];
  const rawAssignments =
    assignmentsProp && assignmentsProp.length > 0 ? assignmentsProp : assignments;
  const activeAssignments = Array.isArray(rawAssignments) ? rawAssignments : [];

  const effectiveStaffUserId = initialStaffUserId || selectedStaffUserId || '';

  const currentAssignmentMap = new Map<string, StaffAssignmentItem>();
  activeAssignments.forEach((a) => {
    currentAssignmentMap.set(a.staffUserId.toLowerCase(), a);
  });

  const selectedStaffObj = activeStaffList.find(
    (s) => s.userId.toLowerCase() === effectiveStaffUserId.toLowerCase()
  );
  const selectedStaffCurrentAssignment = currentAssignmentMap.get(
    effectiveStaffUserId.toLowerCase()
  );

  const currentLotId = selectedStaffCurrentAssignment?.parkingLotId || '';

  // Initialize editable inputs when staff is selected or modal opens
  useEffect(() => {
    if (isOpen && selectedStaffObj) {
      setEditFullName(selectedStaffObj.fullName || '');
      setEditPhoneNumber(selectedStaffObj.phoneNumber || '');
      setEditEmail(selectedStaffObj.email || '');
      setEditPassword(selectedStaffObj.password || 'Staff@123456');
      setShowPassword(false);
    }
  }, [isOpen, selectedStaffObj]);

  // Initialize target lot when modal opens or current lot changes
  useEffect(() => {
    if (isOpen) {
      setTargetLotId(currentLotId);
    }
  }, [isOpen, currentLotId]);

  if (!isOpen) return null;

  // Detect changes in profile
  const isProfileChanged = Boolean(
    selectedStaffObj &&
    (editFullName.trim() !== (selectedStaffObj.fullName || '').trim() ||
      editPhoneNumber.trim() !== (selectedStaffObj.phoneNumber || '').trim() ||
      editEmail.trim() !== (selectedStaffObj.email || '').trim() ||
      (editPassword && editPassword !== (selectedStaffObj.password || 'Staff@123456')))
  );

  // Detect changes in parking lot assignment
  const isLotChanged = targetLotId !== currentLotId;

  const canSave = !isSubmitting && effectiveStaffUserId && (isProfileChanged || isLotChanged);

  const handleSubmitTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveStaffUserId.trim()) {
      toast.error('Vui lòng chọn nhân viên cần thao tác.');
      return;
    }

    if (!canSave) {
      return;
    }

    if (isProfileChanged && !editFullName.trim()) {
      toast.error('Họ và tên nhân viên không được để trống.');
      return;
    }

    if (isProfileChanged && !editEmail.trim()) {
      toast.error('Email nhân viên không được để trống.');
      return;
    }

    setIsSubmitting(true);
    try {
      let profileUpdated = false;

      // 1. Cập nhật hồ sơ nhân viên nếu có thay đổi
      if (isProfileChanged) {
        try {
          const profileRes = await userService.updateStaffUser(effectiveStaffUserId.trim(), {
            fullName: editFullName.trim(),
            phoneNumber: editPhoneNumber.trim() || undefined,
            email: editEmail.trim(),
            password: editPassword.trim() || undefined,
          });
          if (profileRes.success !== false) {
            profileUpdated = true;
          }
        } catch (err: any) {
          toast.error(err?.message || 'Có lỗi xảy ra khi cập nhật thông tin nhân viên.');
          if (!isLotChanged) {
            setIsSubmitting(false);
            return;
          }
        }
      }

      // 2. Điều chuyển bãi hoặc gỡ bãi nếu có thay đổi
      if (isLotChanged) {
        if (!targetLotId) {
          if (selectedStaffCurrentAssignment) {
            const revokeRes = await staffAssignmentService.revokeAssignment(
              selectedStaffCurrentAssignment.id,
              'Gỡ khỏi bãi khi chỉnh sửa hồ sơ'
            );
            if (!revokeRes.success && !profileUpdated) {
              toast.error(revokeRes.message || 'Không thể gỡ bãi đỗ xe.');
              setIsSubmitting(false);
              return;
            }
          }
        } else if (selectedStaffCurrentAssignment) {
          const transferRes = await staffAssignmentService.transferStaff({
            staffUserId: effectiveStaffUserId.trim(),
            targetLotId,
          });
          if (!transferRes.success && !profileUpdated) {
            toast.error(transferRes.message || 'Không thể điều chuyển nhân viên.');
            setIsSubmitting(false);
            return;
          }
        } else {
          const assignRes = await staffAssignmentService.assignStaff({
            staffUserId: effectiveStaffUserId.trim(),
            parkingLotId: targetLotId,
            note: 'Chỉ định bãi trực',
          });
          if (!assignRes.success && !profileUpdated) {
            toast.error(assignRes.message || 'Không thể chỉ định bãi trực.');
            setIsSubmitting(false);
            return;
          }
        }
      }

      toast.success('Đã cập nhật thông tin nhân sự!');
      onSuccess?.();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || 'Có lỗi xảy ra khi lưu dữ liệu.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevokeCurrent = async () => {
    if (!selectedStaffCurrentAssignment) return;
    setIsSubmitting(true);
    try {
      const res = await staffAssignmentService.revokeAssignment(
        selectedStaffCurrentAssignment.id,
        'Gỡ khỏi bãi hiện tại'
      );
      if (res.success) {
        toast.success('Đã cập nhật thông tin nhân sự!');
        onSuccess?.();
        onClose();
      } else {
        toast.error(res.message || 'Không thể gỡ phân công.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Có lỗi xảy ra khi gỡ phân công.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200 font-['Be_Vietnam_Pro',sans-serif]">
      <div className="w-full max-w-lg rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-main)] shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
        {/* 1. Modal Header: Thiết kế đồng bộ hoàn hảo với modal Thêm nhân viên */}
        <div className="px-6 py-4 border-b border-[var(--border-main)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center">
              <User size={18} />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-[var(--text-main)]">
                Hồ sơ nhân sự
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Thông tin tài khoản nhân viên vận hành và phân công bãi trực
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
            title="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* 2. Modal Body: Bố cục form gọn gàng chuẩn form Thêm nhân viên + Chỉ định bãi & Thời gian */}
        <form onSubmit={handleSubmitTransfer} className="p-6 flex flex-col gap-4 text-xs sm:text-sm">
          {!initialStaffUserId && activeStaffList.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                Chọn nhân viên <span className="text-rose-500">*</span>
              </label>
              <select
                value={effectiveStaffUserId}
                onChange={(e) => setSelectedStaffUserId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[var(--bg-page)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] focus:outline-hidden focus:border-[var(--primary)] font-medium cursor-pointer"
                required
              >
                <option value="">-- Chọn nhân viên Staff --</option>
                {activeStaffList.map((s) => (
                  <option key={s.userId} value={s.userId}>
                    {s.fullName} ({s.email})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 1. Họ và tên */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
              Họ và tên <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={editFullName}
              onChange={(e) => setEditFullName(e.target.value)}
              placeholder="Ví dụ: Nguyễn Văn A"
              className="w-full px-3.5 py-2.5 bg-[var(--bg-page)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary)] transition-all font-medium"
              required
            />
          </div>

          {/* 2. Email đăng nhập */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
              Email đăng nhập <span className="text-rose-500">*</span>
            </label>
            <input
              type="email"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              placeholder="nhanvien@spacein.vn"
              className="w-full px-3.5 py-2.5 bg-[var(--bg-page)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary)] transition-all font-medium"
              required
            />
          </div>

          {/* 3. Số điện thoại & Mật khẩu khởi tạo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                Số điện thoại
              </label>
              <input
                type="tel"
                value={editPhoneNumber}
                onChange={(e) => setEditPhoneNumber(e.target.value)}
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
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full pl-3.5 pr-10 py-2.5 bg-[var(--bg-page)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary)] transition-all font-medium"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                  title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
          </div>

          {/* 4. Chỉ định bãi làm việc (Select Dropdown) */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-[var(--text-main)]">
                Chỉ định bãi trực
              </label>
              <span className="text-[11px] text-[var(--text-muted)]">
                {selectedStaffCurrentAssignment
                  ? `Bãi hiện tại: ${selectedStaffCurrentAssignment.lotName}`
                  : 'Bãi hiện tại: Chưa phân bãi'}
              </span>
            </div>
            <select
              value={targetLotId}
              onChange={(e) => setTargetLotId(e.target.value)}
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

          {/* 5. Quãng thời gian kể từ khi tạo tài khoản */}
          <div>
            <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
              Thời gian làm việc
            </label>
            <div className="w-full px-3.5 py-2.5 bg-[var(--bg-page)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock size={15} className="text-[var(--text-muted)] shrink-0" />
                <span className="text-[11px] text-[var(--text-muted)] font-medium">Thời gian kể từ khi tạo:</span>
                <span className="font-bold text-[var(--text-main)]" title="Thời gian làm việc">
                  {formatWorkDuration(selectedStaffObj?.createdAt)}
                </span>
              </div>
              {selectedStaffObj?.createdAt && (
                <div className="text-[11px] text-[var(--text-muted)]">
                  Ngày tạo: <span className="font-semibold text-[var(--text-main)]">{formatDateOnly(selectedStaffObj.createdAt)}</span>
                </div>
              )}
            </div>
          </div>

          {/* 3. Modal Footer: Nút Hủy và Nút Lưu đồng bộ CreateStaffModal */}
          <div className="mt-2 pt-4 border-t border-[var(--border-main)] flex items-center justify-between">
            <div>
              {selectedStaffCurrentAssignment && (
                <button
                  type="button"
                  onClick={handleRevokeCurrent}
                  disabled={isSubmitting}
                  className="text-xs font-semibold text-rose-500 hover:text-rose-600 hover:underline cursor-pointer disabled:opacity-50 transition-colors"
                >
                  Gỡ khỏi bãi hiện tại
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl border border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={!canSave || isSubmitting}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] hover:brightness-110 font-bold text-xs shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <span>Lưu</span>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default StaffTransferModal;
