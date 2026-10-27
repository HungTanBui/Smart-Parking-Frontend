import React, { useState, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  RefreshCw,
  Building2,
  Mail,
  Phone,
  Clock,
  User,
  Lock,
  Eye,
  EyeOff,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  staffAssignmentService,
  StaffAssignmentItem,
} from '@/services/api/staff-assignment.service';
import { userService, StaffUserItem } from '@/services/api/user.service';

export interface StaffTransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  lots: Array<{ id: string; name: string; code?: string }>;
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
  const [showPassword, setShowPassword] = useState(true);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [assignRes, staffRes] = await Promise.allSettled([
        staffAssignmentService.getAssignments({ activeOnly: true }),
        userService.getStaffUsers(),
      ]);

      if (assignRes.status === 'fulfilled' && assignRes.value.data) {
        setAssignments(assignRes.value.data);
      }

      if (staffRes.status === 'fulfilled' && staffRes.value.data) {
        setStaffUsers(staffRes.value.data);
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

  const activeStaffList = staffList && staffList.length > 0 ? staffList : staffUsers;
  const activeAssignments =
    assignmentsProp && assignmentsProp.length > 0 ? assignmentsProp : assignments;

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

  const currentLotId = selectedStaffCurrentAssignment?.parkingLotId;

  // Initialize editable inputs when staff is selected or modal opens
  useEffect(() => {
    if (isOpen && selectedStaffObj) {
      setEditFullName(selectedStaffObj.fullName || '');
      setEditPhoneNumber(selectedStaffObj.phoneNumber || '');
      setEditEmail(selectedStaffObj.email || '');
      setEditPassword(selectedStaffObj.password || 'Staff@123456');
      setShowPassword(true);
    }
  }, [isOpen, selectedStaffObj]);

  // Initialize target lot when modal opens or current lot changes
  useEffect(() => {
    if (isOpen && lots.length > 0) {
      if (currentLotId) {
        setTargetLotId(currentLotId);
      } else {
        setTargetLotId(lots[0].id);
      }
    }
  }, [isOpen, lots, currentLotId]);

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
  const isLotChanged = Boolean(
    targetLotId && targetLotId !== selectedStaffCurrentAssignment?.parkingLotId
  );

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
      let lotTransferred = false;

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

      // 2. Điều chuyển bãi nếu có thay đổi
      if (isLotChanged && targetLotId) {
        const transferRes = await staffAssignmentService.transferStaff({
          staffUserId: effectiveStaffUserId.trim(),
          targetLotId,
        });

        if (transferRes.success) {
          lotTransferred = true;
        } else {
          toast.error(transferRes.message || 'Không thể điều chuyển nhân viên.');
          if (!profileUpdated) {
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
      <div className="w-full max-w-4xl max-h-[90vh] rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-main)] shadow-2xl overflow-hidden flex flex-col">
        {/* 1. Modal Header: Tiêu đề chỉ đơn giản là Hồ sơ nhân sự, bỏ chú thích */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-main)] bg-[var(--bg-surface-2)]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center">
              <User size={18} />
            </div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--text-main)]">
              Hồ sơ nhân sự
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
            title="Đóng"
          >
            <X size={16} />
          </button>
        </div>

        {/* 2. Modal Body: 2 Columns Layout (Personnel Profile & Lot Assignment) */}
        <form onSubmit={handleSubmitTransfer} className="flex-1 overflow-y-auto p-6 flex flex-col gap-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: Hồ Sơ Nhân Viên (Personnel File with Editable Text Inputs) */}
            <div className="md:col-span-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Thông tin nhân viên
                </h3>
              </div>

              {selectedStaffObj ? (
                <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] flex flex-col gap-4 shadow-xs">
                  {/* Hero Identity: Avatar + Role + Status */}
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)] font-bold text-sm flex items-center justify-center shrink-0 border border-[var(--border-main)] shadow-xs overflow-hidden">
                      {selectedStaffObj.avatarUrl ? (
                        <img
                          src={selectedStaffObj.avatarUrl}
                          alt={editFullName || selectedStaffObj.fullName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        (editFullName || selectedStaffObj.fullName).slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs text-[var(--text-main)] truncate">
                        {editFullName || selectedStaffObj.fullName}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                          {selectedStaffObj.roleName || 'Staff'}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Hoạt động
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Editable Form Inputs in clean text boxes */}
                  <div className="border-t border-[var(--border-main)] pt-3.5 space-y-3">
                    {/* 1. Họ và tên */}
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--text-main)] mb-1">
                        Họ và tên <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <User size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
                        <input
                          type="text"
                          value={editFullName}
                          onChange={(e) => setEditFullName(e.target.value)}
                          placeholder="Nhập họ và tên..."
                          className="w-full pl-8 pr-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] font-medium transition-colors"
                          required
                        />
                      </div>
                    </div>

                    {/* 2. Số điện thoại */}
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--text-main)] mb-1">
                        Số điện thoại
                      </label>
                      <div className="relative">
                        <Phone size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
                        <input
                          type="tel"
                          value={editPhoneNumber}
                          onChange={(e) => setEditPhoneNumber(e.target.value)}
                          placeholder="Nhập số điện thoại..."
                          className="w-full pl-8 pr-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] font-medium transition-colors"
                        />
                      </div>
                    </div>

                    {/* 3. Email liên hệ */}
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--text-main)] mb-1">
                        Email tài khoản <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Mail size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
                        <input
                          type="email"
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          placeholder="name@example.com"
                          className="w-full pl-8 pr-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] font-medium transition-colors"
                          required
                        />
                      </div>
                    </div>

                    {/* 4. Mật khẩu tài khoản (Hiển thị trực tiếp) */}
                    <div>
                      <label className="block text-[11px] font-semibold text-[var(--text-main)] mb-1">
                        Mật khẩu
                      </label>
                      <div className="relative">
                        <Lock size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={editPassword}
                          onChange={(e) => setEditPassword(e.target.value)}
                          placeholder="Nhập mật khẩu..."
                          className="w-full pl-8 pr-9 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] font-medium transition-colors"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer p-0.5"
                          title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        >
                          {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    </div>

                    {/* 5. Thời gian làm việc (không bg) & Ngày tạo hiển thị sát bên phải */}
                    <div className="pt-2.5 border-t border-[var(--border-main)]/60 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5">
                        <Clock size={13} className="text-[var(--text-muted)] shrink-0" />
                        <span className="text-[11px] font-medium text-[var(--text-muted)]">
                          Thời gian làm việc:
                        </span>
                        <span className="text-xs font-bold text-[var(--text-main)]" title="Thời gian làm việc">
                          {formatWorkDuration(selectedStaffObj.createdAt)}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                        <span>Ngày tạo:</span>
                        <span className="font-semibold text-[var(--text-main)]">
                          {formatDateOnly(selectedStaffObj.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]">
                  <label className="block text-xs font-semibold text-[var(--text-main)] mb-1.5">
                    Chọn nhân viên
                  </label>
                  <select
                    value={effectiveStaffUserId}
                    onChange={(e) => setSelectedStaffUserId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] font-medium cursor-pointer"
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
            </div>

            {/* RIGHT COLUMN: Phân Công & Điều Chuyển Bãi (Assignment & Transfer) */}
            <div className="md:col-span-7 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Chỉ định bãi làm việc
                  </h3>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    {selectedStaffCurrentAssignment ? (
                      <span>{`Bãi hiện tại: ${selectedStaffCurrentAssignment.lotName}`}</span>
                    ) : (
                      <span className="text-amber-500 font-medium">Bãi hiện tại: Chưa phân bãi</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Lot Radio Cards List (Gọn gàng, không ghi chú thừa) */}
              {lots.length === 0 ? (
                <div className="p-8 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-main)] rounded-2xl">
                  Không tìm thấy dữ liệu bãi xe trong hệ thống.
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto space-y-2.5 pr-1">
                  {lots.map((lot) => {
                    const isSelected = targetLotId === lot.id;
                    const isCurrent = lot.id === selectedStaffCurrentAssignment?.parkingLotId;

                    return (
                      <div
                        key={lot.id}
                        onClick={() => setTargetLotId(lot.id)}
                        className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${isSelected
                            ? 'border-[var(--primary)] bg-[var(--primary-soft)] shadow-xs'
                            : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)]'
                          }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isSelected
                                ? 'bg-[var(--primary)] text-[var(--on-primary)]'
                                : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-main)]'
                              }`}
                          >
                            <Building2 size={16} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-xs text-[var(--text-main)] truncate">
                                {lot.name}
                              </span>
                              {isCurrent && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-main)]">
                                  Đang trực
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 flex items-center justify-center">
                          {isSelected ? (
                            <CheckCircle2 size={19} className="text-[var(--primary)]" />
                          ) : (
                            <span className="w-4 h-4 rounded-full border border-[var(--border-main)]" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* 3. Modal Footer: Chữ Lưu phân công đổi thành Lưu */}
          <div className="flex items-center justify-between pt-4 border-t border-[var(--border-main)] mt-auto">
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

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl border border-[var(--border-main)] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={!canSave}
                className="px-5 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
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
