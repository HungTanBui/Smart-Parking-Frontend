import React, { useState, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  RefreshCw,
  Building2,
  User,
  UserX,
  MapPin,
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
    if (a && a.staffUserId) {
      currentAssignmentMap.set(String(a.staffUserId).toLowerCase(), a);
    }
  });

  const selectedStaffObj = activeStaffList.find(
    (s) => s && s.userId && String(s.userId).toLowerCase() === String(effectiveStaffUserId).toLowerCase()
  );
  const selectedStaffCurrentAssignment = effectiveStaffUserId
    ? currentAssignmentMap.get(String(effectiveStaffUserId).toLowerCase())
    : undefined;

  const currentLotId = selectedStaffCurrentAssignment?.parkingLotId;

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

  // Detect changes in parking lot assignment
  const isLotChanged = Boolean(
    targetLotId && targetLotId !== selectedStaffCurrentAssignment?.parkingLotId
  );

  const canSave = !isSubmitting && Boolean(effectiveStaffUserId) && isLotChanged;

  const handleSubmitTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveStaffUserId.trim()) {
      toast.error('Vui lòng chọn nhân viên cần thao tác.');
      return;
    }

    if (!targetLotId) {
      toast.error('Vui lòng chọn bãi làm việc cho nhân viên.');
      return;
    }

    if (!canSave) {
      toast.info('Nhân viên đã được phân công tại bãi này.');
      onClose();
      return;
    }

    setIsSubmitting(true);
    try {
      if (selectedStaffCurrentAssignment) {
        const transferRes = await staffAssignmentService.transferStaff({
          staffUserId: effectiveStaffUserId.trim(),
          targetLotId,
        });

        if (transferRes.success) {
          toast.success('Đã điều chuyển nhân viên sang bãi mới!');
          onSuccess?.();
          onClose();
        } else {
          toast.error(transferRes.message || 'Không thể điều chuyển nhân viên.');
        }
      } else {
        const assignRes = await staffAssignmentService.assignStaff({
          staffUserId: effectiveStaffUserId.trim(),
          parkingLotId: targetLotId,
        });

        if (assignRes.success) {
          toast.success('Đã phân công bãi làm việc cho nhân viên!');
          onSuccess?.();
          onClose();
        } else {
          toast.error(assignRes.message || 'Không thể phân công bãi.');
        }
      }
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
        toast.success('Đã hủy phân bãi cho nhân viên!');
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
      <div className="w-full max-w-xl max-h-[90vh] rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-main)] shadow-2xl overflow-hidden flex flex-col">
        {/* 1. Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-main)] bg-[var(--bg-surface-2)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">
              <Building2 size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[var(--text-main)] truncate">
                Hồ sơ nhân sự
              </h2>
              <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                {selectedStaffObj ? (
                  <>
                    Chỉ định bãi làm việc cho: <strong className="text-[var(--text-main)]">{selectedStaffObj.fullName}</strong> ({selectedStaffObj.email})
                  </>
                ) : (
                  'Chỉ định bãi làm việc trực tiếp cho nhân viên vận hành'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer shrink-0 ml-3"
            title="Đóng"
          >
            <X size={16} />
          </button>
        </div>

        {/* 2. Modal Body: Only Lot Assignment Information */}
        <form onSubmit={handleSubmitTransfer} className="flex-1 overflow-y-auto p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between pb-2 border-b border-[var(--border-main)]">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Chỉ định bãi làm việc
              </h3>
              <div className="text-xs text-[var(--text-muted)] mt-0.5">
                {selectedStaffCurrentAssignment ? (
                  <span>{`Bãi hiện tại: ${selectedStaffCurrentAssignment.lotName}`}</span>
                ) : (
                  <span className="text-amber-500 font-medium">Bãi hiện tại: Chưa phân bãi</span>
                )}
              </div>
            </div>
            {selectedStaffCurrentAssignment && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Đang trực
              </span>
            )}
          </div>

          {/* Lot Radio Cards List */}
          {lots.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--text-muted)] border border-dashed border-[var(--border-main)] rounded-2xl">
              Không tìm thấy dữ liệu bãi xe trong hệ thống.
            </div>
          ) : (
            <div className="max-h-[50vh] overflow-y-auto space-y-2.5 pr-1">
              {lots.map((lot) => {
                const isSelected = targetLotId === lot.id;
                const isCurrent = lot.id === selectedStaffCurrentAssignment?.parkingLotId;

                return (
                  <div
                    key={lot.id}
                    onClick={() => setTargetLotId(lot.id)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] shadow-xs'
                        : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs'
                            : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-main)]'
                        }`}
                      >
                        <Building2 size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-xs sm:text-sm text-[var(--text-main)] truncate">
                            {lot.name}
                          </span>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)]">
                              Đang trực
                            </span>
                          )}
                          {lot.status && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              {lot.status === 'Open' || lot.status === 'active' ? 'Hoạt động' : lot.status}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-[11px] text-[var(--text-muted)] flex-wrap">
                          {lot.address && (
                            <div className="flex items-center gap-1 min-w-0 max-w-[280px] sm:max-w-[360px]">
                              <MapPin size={11} className="shrink-0 text-[var(--text-muted)]" />
                              <span className="truncate">{lot.address}</span>
                            </div>
                          )}
                          {typeof lot.totalCapacity === 'number' && lot.totalCapacity > 0 && (
                            <div className="flex items-center gap-1 shrink-0 font-['JetBrains_Mono',monospace] text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-main)]">
                              <span>{lot.totalCapacity} chỗ</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center justify-center pl-2">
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

          {/* 3. Modal Footer */}
          <div className="flex items-center justify-between pt-4 border-t border-[var(--border-main)] mt-auto">
            <div>
              {selectedStaffCurrentAssignment && (
                <button
                  type="button"
                  onClick={handleRevokeCurrent}
                  disabled={isSubmitting}
                  className="px-3.5 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5"
                >
                  <UserX size={14} />
                  <span>Gỡ khỏi bãi hiện tại</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl border border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] text-xs font-semibold transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !canSave}
                className="px-5 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed text-[var(--on-primary)] text-xs font-bold transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5"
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
