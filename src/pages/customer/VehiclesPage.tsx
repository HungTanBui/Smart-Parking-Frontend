import React, { useState, useEffect, useRef, useMemo } from 'react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import AdminHeader from '@/components/admin/AdminHeader';
import AddVehicleModal from '@/components/vehicle/AddVehicleModal';
import OwnershipConflictModal from '@/components/vehicle/OwnershipConflictModal';
import DeleteVehicleModal from '@/components/vehicle/DeleteVehicleModal';
import ShareVehicleModal from '@/components/vehicle/ShareVehicleModal';
import EditNicknameModal, { EditVehiclePayload } from '@/components/vehicle/EditNicknameModal';
import {
  Vehicle,
  VehicleType,
  formatPlateDisplay,
  getVehicleTypeLabel,
  getVehicleCategoryLabel
} from '@/domain/entities/vehicle.entity';
import {
  vehicleService,
  RegisterVehicleDto
} from '@/services/api/vehicle.service';
import { useUserStore, extractRoleFromJwt } from '@/stores/useUserStore';
import { bookingService } from '@/services/api/booking.service';
import { BookingReservation } from '@/domain/entities/booking.entity';
import { formatToDdMmYy } from '@/components/booking/DateTimeCombinedBlockPicker';
import StaffVehicleLookupView from '@/components/vehicle/StaffVehicleLookupView';
import ManagerVehicleApprovalView from '@/components/vehicle/ManagerVehicleApprovalView';

export const VehiclesPage: React.FC = () => {
  const navigate = useNavigate();
  const { role: storeRole, accessToken, isLoggedIn } = useUserStore();
  const role = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : storeRole;

  // Active view determination
  const isStaffView = role === 'staff';
  const isManagerView = role === 'manager';

  // State
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'mine' | 'shared'>('mine');
  const [notice, setNotice] = useState<{ text: string; type: 'info' | 'warning' } | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [vehicleImageMap, setVehicleImageMap] = useState<Record<string, string>>({});
  const [hasCopiedCode, setHasCopiedCode] = useState(false);
  const [isUpdatingAutoPayment, setIsUpdatingAutoPayment] = useState(false);

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isConflictModalOpen, setIsConflictModalOpen] = useState(false);
  const [conflictPlate, setConflictPlate] = useState('');
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  

  const [userBookings, setUserBookings] = useState<BookingReservation[]>([]);

  useEffect(() => {
    bookingService.getMyBookings({ pageSize: 50 }).then((res) => {
      setUserBookings(res.items || []);
    }).catch(() => {
      setUserBookings([]);
    });
  }, []);

  // Synchronized bookings for selected vehicle from booking service (only succeed bookings)
  const vehicleBookings = useMemo(() => {
    if (!selectedVehicleId) return [];
    const target = vehicles.find((v) => v.id === selectedVehicleId);
    if (!target) return [];
    const cleanPlate = target.licensePlate?.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    return userBookings.filter((b) => {
      const bPlate = b.licensePlate?.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
      const matchesVehicle = b.vehicleId === target.id || (cleanPlate && bPlate === cleanPlate);
      const isSucceed =
        (b.paymentStatus === 'paid' ||
          b.status === 'confirmed' ||
          b.status === 'active' ||
          b.status === 'expired') &&
        b.status !== 'canceled' &&
        b.status !== 'cancelled' &&
        b.paymentStatus !== 'unpaid';
      return matchesVehicle && isSucceed;
    });
  }, [vehicles, selectedVehicleId, userBookings]);

  // Hidden quick file upload ref
  const quickFileInputRef = useRef<HTMLInputElement>(null);

  // Show auto-dismiss toast
  const showToast = (msg: string, type?: 'success' | 'error' | 'info') => {
    if (type === 'error' || /lỗi|thất bại|không thể|vượt quá|phải/i.test(msg)) {
      toast.error(msg);
    } else if (type === 'info') {
      toast.info(msg);
    } else {
      toast.success(msg);
    }
  };

  // Fetch vehicles via GET /api/vehicles
  const loadVehicles = async () => {
    setIsLoading(true);
    try {
      const res = await vehicleService.getMyVehicles();
      if (res.vehicles && res.vehicles.length > 0) {
        setVehicles(res.vehicles);
        setSelectedVehicleId((prev) => {
          if (res.vehicles.some((v) => v.id === prev)) return prev;
          return res.vehicles[0].id;
        });
      } else if (res.vehicles && res.vehicles.length === 0) {
        setVehicles([]);
      }
    } catch (err: any) {
      console.error('Error fetching vehicles:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Initial load
  useEffect(() => {
    loadVehicles();
  }, []);

  // Pre-load images for vehicles that have images
  useEffect(() => {
    vehicles.forEach((v) => {
      if (v.hasImage && !vehicleImageMap[v.id]) {
        vehicleService.getVehicleImageBlobUrl(v.id).then((url) => {
          if (url) {
            setVehicleImageMap((prev) => ({ ...prev, [v.id]: url }));
          }
        });
      }
    });
  }, [vehicles]);

  // Filtered vehicles
  const personalVehicles = vehicles.filter((v) => !v.isShared);
  const sharedVehicles = vehicles.filter((v) => v.isShared);
  const displayedVehicles = activeTab === 'mine' ? personalVehicles : sharedVehicles;

  // Selected vehicle
  const selectedVehicle =
    vehicles.find((v) => v.id === selectedVehicleId) || displayedVehicles[0] || vehicles[0] || null;

  // Auto-switch selected vehicle if current tab doesn't contain it
  useEffect(() => {
    if (displayedVehicles.length > 0 && !displayedVehicles.some((v) => v.id === selectedVehicleId)) {
      setSelectedVehicleId(displayedVehicles[0].id);
    }
  }, [activeTab, displayedVehicles, selectedVehicleId]);

  // Load shares for selected vehicle if owned
  useEffect(() => {
    if (!selectedVehicle || selectedVehicle.isShared) return;
    let isCancelled = false;
    vehicleService.getVehicleShares(selectedVehicle.id).then((res) => {
      if (isCancelled || !res.success || !res.shares) return;
      setVehicles((prev) =>
        prev.map((v) =>
          v.id === selectedVehicle.id
            ? { ...v, sharedUsers: res.shares }
            : v
        )
      );
    });
    return () => {
      isCancelled = true;
    };
  }, [selectedVehicle?.id, selectedVehicle?.isShared]);

  // Handle vehicle registration (POST /api/vehicles)
  const handleRegisterVehicle = async (dto: RegisterVehicleDto) => {
    const res = await vehicleService.registerVehicle(vehicles, dto);
    if (!res.success) {
      if (res.conflict) {
        setConflictPlate(dto.licensePlate);
        setIsConflictModalOpen(true);
        throw new Error(res.error);
      }
      throw new Error(res.error);
    }

    if (res.vehicle) {
      const updated = [res.vehicle, ...vehicles];
      setVehicles(updated);
      setSelectedVehicleId(res.vehicle.id);
      setActiveTab('mine');
      showToast(`Đã thêm thành công phương tiện ${res.vehicle.licensePlate}!`);
    }
  };

  // Handle vehicle deletion (DELETE /api/vehicles/{id})
  const handleDeleteVehicle = async (vehicleId: string) => {
    const target = vehicles.find((v) => v.id === vehicleId);
    if (!target) return;

    if (target.isShared) {
      showToast('Người dùng được chia sẻ không thể xóa xe.');
      return;
    }

    const check = vehicleService.canDeleteVehicle(target);
    if (!check.canDelete) {
      toast.error(check.reason);
      throw new Error(check.reason);
    }

    const res = await vehicleService.removeVehicle(vehicleId);
    if (!res.success) {
      throw new Error(res.error || 'Lỗi khi gỡ phương tiện khỏi tài khoản.');
    }

    const updated = vehicles.filter((v) => v.id !== vehicleId);
    setVehicles(updated);
    if (updated.length > 0) {
      setSelectedVehicleId(updated[0].id);
    }
    showToast(`Đã gỡ phương tiện ${target.licensePlate} khỏi tài khoản.`);
  };

  // Handle edit custom name, color and vehicle engine type (PUT /api/vehicles/{id})
  const handleSaveNickname = async (
    vehicleId: string,
    payload: EditVehiclePayload
  ) => {
    const target = vehicles.find((v) => v.id === vehicleId);
    if (target?.isShared) {
      showToast('Người dùng được chia sẻ không thể chỉnh sửa thông tin xe.');
      return;
    }

    const res = await vehicleService.editVehicle(vehicleId, payload);

    if (!res.success) {
      throw new Error(res.error || 'Lỗi khi cập nhật thông tin phương tiện.');
    }

    if (res.vehicle) {
      const updated = res.vehicle;
      setVehicles((prev) =>
        prev.map((v) => (v.id === vehicleId ? { ...v, ...updated } : v))
      );
    }
    showToast('Đã cập nhật thông tin phương tiện thành công.');
  };

  // Toggle Auto-Payment
  const handleToggleAutoPayment = async (vehicle: Vehicle) => {
    if (isUpdatingAutoPayment) return;
    if (vehicle.isShared) {
      showToast('Tính năng Tự động thanh toán chỉ dành cho chủ sở hữu phương tiện.');
      return;
    }
    setIsUpdatingAutoPayment(true);
    const newStatus = !vehicle.autoPayment;
    try {
      const res = await vehicleService.editVehicle(vehicle.id, {
        autoPayment: newStatus,
      });
      if (res.success && res.vehicle) {
        setVehicles((prev) =>
          prev.map((v) => (v.id === vehicle.id ? { ...v, ...res.vehicle } : v))
        );
        showToast(
          newStatus
            ? `Đã kích hoạt Tự động thanh toán (Auto-Pay) cho xe ${vehicle.licensePlate}!`
            : `Đã tắt Tự động thanh toán cho xe ${vehicle.licensePlate}.`
        );
      } else {
        showToast(res.error || 'Không thể cập nhật cấu hình thanh toán.');
      }
    } catch (err: any) {
      showToast(err.message || 'Lỗi kết nối khi cập nhật cài đặt.');
    } finally {
      setIsUpdatingAutoPayment(false);
    }
  };

  // Copy Vehicle Code
  const handleCopyCode = (code: string) => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setHasCopiedCode(true);
    setTimeout(() => setHasCopiedCode(false), 2000);
    showToast(`Đã sao chép mã xe "${code}" vào bộ nhớ tạm!`);
  };

  // Quick Photo Upload (PUT /api/vehicles/{id}/image) - Owner only
  const handleQuickImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedVehicle || selectedVehicle.isShared) return;

    if (file.size > 5 * 1024 * 1024) {
      showToast('Kích thước ảnh xe phải nhỏ hơn hoặc bằng 5MB theo quy định backend.');
      return;
    }

    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      showToast('Chỉ hỗ trợ ảnh định dạng JPG hoặc PNG.');
      return;
    }

    try {
      const res = await vehicleService.uploadVehicleImage(selectedVehicle.id, file);
      if (res.success && res.vehicle) {
        const freshUrl = await vehicleService.getVehicleImageBlobUrl(selectedVehicle.id);
        if (freshUrl) {
          setVehicleImageMap((prev) => ({ ...prev, [selectedVehicle.id]: freshUrl }));
        }
        setVehicles((prev) =>
          prev.map((v) => (v.id === selectedVehicle.id ? { ...v, ...res.vehicle } : v))
        );
        showToast('Tải lên ảnh xe thành công!');
      } else {
        showToast(res.error || 'Không thể tải ảnh xe lên máy chủ.');
      }
    } catch (err: any) {
      showToast(err.message || 'Lỗi khi tải ảnh xe.');
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  // Quick Photo Delete (DELETE /api/vehicles/{id}/image) - Owner only
  const handleQuickImageDelete = async () => {
    if (!selectedVehicle || selectedVehicle.isShared) return;
    if (!confirm('Bạn có chắc muốn gỡ ảnh đại diện của xe này?')) return;

    try {
      const res = await vehicleService.deleteVehicleImage(selectedVehicle.id);
      if (res.success && res.vehicle) {
        setVehicleImageMap((prev) => {
          const next = { ...prev };
          delete next[selectedVehicle.id];
          return next;
        });
        setVehicles((prev) =>
          prev.map((v) => (v.id === selectedVehicle.id ? { ...v, ...res.vehicle } : v))
        );
        showToast('Đã xóa ảnh phương tiện.');
      } else {
        showToast(res.error || 'Không thể xóa ảnh xe.');
      }
    } catch (err: any) {
      showToast(err.message || 'Lỗi khi xóa ảnh xe.');
    }
  };

  // Handle share invite (BR-VEH-03: Email-only, Entry-only)
  const handleInviteUser = async (data: { email: string; name?: string }) => {
    if (!selectedVehicle) return;
    try {
      const res = await vehicleService.shareVehicle(selectedVehicle.id, {
        recipientEmail: data.email,
        recipientName: data.name,
      });

      if (!res.success || !res.data) {
        showToast(res.error || 'Không thể chia sẻ xe.');
        return { success: false, error: res.error };
      }

      const newUser = res.data;
      setVehicles((prev) =>
        prev.map((v) =>
          v.id === selectedVehicle.id
            ? { ...v, sharedUsers: [...(v.sharedUsers || []), newUser] }
            : v
        )
      );
      showToast(`Đã gửi lời mời chia sẻ xe ${selectedVehicle.licensePlate} đến ${data.email}!`);
      return { success: true };
    } catch (err: any) {
      const msg = err?.message || 'Lỗi khi chia sẻ xe.';
      showToast(msg);
      return { success: false, error: msg };
    }
  };

  // Revoke user access
  const handleRevokeUser = async (userId: string, userName: string) => {
    if (!selectedVehicle) return;
    if (!confirm(`Bạn có chắc muốn thu hồi quyền sử dụng xe của ${userName}?`)) return;
    try {
      const res = await vehicleService.revokeVehicleShare(selectedVehicle.id, userId);
      if (!res.success) {
        showToast(res.error || 'Không thể thu hồi quyền sử dụng xe.');
        return;
      }
      setVehicles((prev) =>
        prev.map((v) =>
          v.id === selectedVehicle.id
            ? { ...v, sharedUsers: (v.sharedUsers || []).filter((u) => u.id !== userId) }
            : v
        )
      );
      showToast(`Đã thu hồi quyền sử dụng xe của ${userName}.`);
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi thu hồi quyền sử dụng xe.');
    }
  };

  // Resend invitation
  const handleResendInvite = async (userId: string, userName: string) => {
    if (!selectedVehicle) return;
    try {
      const res = await vehicleService.resendVehicleShare(selectedVehicle.id, userId);
      if (!res.success) {
        showToast(res.error || 'Không thể gửi lại lời mời.');
        return;
      }
      showToast(`Đã gửi lại lời mời tới ${userName}`);
    } catch (err: any) {
      showToast(err?.message || 'Lỗi khi gửi lại lời mời.');
    }
  };

  // Checkout parking
  const handleCheckoutParking = () => {
    if (!selectedVehicle || !selectedVehicle.activeParking) return;
    const feeStr = selectedVehicle.activeParking.currentFee.toLocaleString('vi-VN');
    if (
      confirm(
        `Xác nhận thanh toán ${feeStr} ₫ qua Ví Smart Parking và mở barie cổng xuất ${selectedVehicle.activeParking.gateLpr}?`
      )
    ) {
      const updated = vehicleService.checkoutParking(selectedVehicle);
      setVehicles((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
      showToast('Thanh toán thành công! Barie cổng xuất đã tự động nâng lên.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] transition-colors selection:bg-[var(--primary)] selection:text-[var(--on-primary)]">

      {/* 1. Global Header Navigation */}
      {isManagerView ? <AdminHeader /> : <LotDetailHeader activeTab="vehicles" />}

      {/* Hidden file input for quick photo upload */}
      <input
        type="file"
        ref={quickFileInputRef}
        onChange={handleQuickImageUpload}
        accept="image/jpeg,image/png"
        className="hidden"
      />

      {/* Main Container */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-6">

        {isStaffView ? (
          <StaffVehicleLookupView />
        ) : isManagerView ? (
          <ManagerVehicleApprovalView />
        ) : (
          <>
            {/* Notice Banner */}
            {notice && (
              <div className={`w-full mb-6 p-4 rounded-2xl shadow-sm flex items-center justify-between border ${notice.type === 'warning'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                : 'bg-[var(--bg-surface-2)] border-[var(--border-main)] text-[var(--text-main)]'
                }`}>
                <div className="flex items-center gap-3">
                  <span className={`material-symbols-outlined text-[22px] ${notice.type === 'warning' ? 'text-amber-500' : 'text-[var(--primary)]'
                    }`}>
                    {notice.type === 'warning' ? 'warning' : 'info'}
                  </span>
                  <span className="text-xs sm:text-sm font-medium">{notice.text}</span>
                </div>
                <button
                  onClick={() => setNotice(null)}
                  className="text-[var(--text-muted)] hover:text-[var(--text-main)] p-1 rounded-lg"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
            )}

            {/* EMPTY STATE VIEW */}
            {vehicles.length === 0 ? (
              <div className="w-full flex flex-col items-center justify-center py-20 px-4 bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-3xl shadow-sm text-center">
            <div className="w-20 h-20 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] flex items-center justify-center mb-5 shadow-[0_0_30px_rgba(16,185,129,0.25)]">
              <span className="material-symbols-outlined text-[42px]">directions_car</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-bold text-[var(--text-main)] mb-2">
              Chưa có phương tiện nào
            </h3>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-md mb-6 leading-relaxed">
              Đăng ký biển số xe để bắt đầu tự động quét bãi, đặt chỗ thông minh và thanh toán không dừng trên toàn quốc.
            </p>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-6 py-3 rounded-2xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-bold text-sm transition-all shadow-[0_0_20px_rgba(16,185,129,0.35)] flex items-center gap-2 cursor-pointer hover:scale-105"
            >
              <span className="material-symbols-outlined text-[20px]">add_circle</span>
              <span>Thêm xe đầu tiên ngay</span>
            </button>
          </div>
        ) : (
          /* TWO-COLUMN WORKSPACE */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

            {/* LEFT COLUMN: Vehicle List Dock (4 cols) */}
            <aside className="lg:col-span-4 flex flex-col gap-5">

              {/* Dock Header Card */}
              <div className="bg-[var(--bg-surface)] p-5 rounded-2xl border border-[var(--border-main)] shadow-xs flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-lg font-bold text-[var(--text-main)]">Xe của tôi</h2>
                    <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
                      <span className="w-2 h-2 rounded-full bg-[var(--primary)] animate-pulse" />
                      <span className="text-xs font-bold text-[var(--text-main)]">
                        {vehicles.length}/10 xe
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={loadVehicles}
                      disabled={isLoading}
                      className="p-1.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer disabled:opacity-50"
                      title="Làm mới danh sách xe từ máy chủ"
                    >
                      <span className={`material-symbols-outlined text-[18px] block ${isLoading ? 'animate-spin text-[var(--primary)]' : ''}`}>
                        refresh
                      </span>
                    </button>

                    <button
                      onClick={() => {
                        if (personalVehicles.length >= 10) {
                          toast.error('Tài khoản đã đạt mức tối đa 10/10 xe (Theo quy định BR-VEH-01).');
                          return;
                        }
                        setIsAddModalOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold transition-all shadow-xs flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <span className="material-symbols-outlined text-[16px]">add</span>
                      <span>Thêm xe</span>
                    </button>
                  </div>
                </div>

                {/* Tab Selection Pills */}
                <div className="grid grid-cols-2 p-1 bg-[var(--bg-surface-2)] rounded-xl border border-[var(--border-main)]">
                  <button
                    onClick={() => setActiveTab('mine')}
                    className={`py-1.5 rounded-lg text-xs font-bold transition-all text-center cursor-pointer ${activeTab === 'mine'
                      ? 'bg-[var(--bg-surface)] text-[var(--primary)] shadow-xs border border-[var(--border-main)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                  >
                    Xe cá nhân ({personalVehicles.length})
                  </button>
                  <button
                    onClick={() => setActiveTab('shared')}
                    className={`py-1.5 rounded-lg text-xs font-bold transition-all text-center cursor-pointer ${activeTab === 'shared'
                      ? 'bg-[var(--bg-surface)] text-[var(--primary)] shadow-xs border border-[var(--border-main)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                      }`}
                  >
                    Được chia sẻ ({sharedVehicles.length})
                  </button>
                </div>
              </div>

              {/* Vehicle Cards Stack */}
              <div className="flex flex-col gap-3">
                {displayedVehicles.map((vehicle) => {
                  const isSelected = selectedVehicle?.id === vehicle.id;
                  const isParked = vehicle.status === 'parked';
                  const isReserved = vehicle.status === 'reserved';
                  const vehicleImg = vehicleImageMap[vehicle.id];

                  return (
                    <div
                      key={vehicle.id}
                      onClick={() => setSelectedVehicleId(vehicle.id)}
                      className={`cursor-pointer p-4 rounded-2xl border transition-all relative overflow-hidden group select-none ${isSelected
                        ? 'bg-[var(--bg-surface-2)] border-[var(--primary)] shadow-md'
                        : 'bg-[var(--bg-surface)] border-[var(--border-main)] hover:border-[var(--primary)]/50 hover:bg-[var(--bg-surface-2)]/60'
                        }`}
                    >
                      {/* Left accent bar if selected */}
                      {isSelected && (
                        <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[var(--primary)]" />
                      )}

                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          {vehicleImg ? (
                            <img
                              src={vehicleImg}
                              alt={vehicle.model}
                              className="w-12 h-12 rounded-xl object-cover border border-[var(--border-main)] shrink-0 shadow-xs"
                            />
                          ) : (
                            <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border ${isSelected
                              ? 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--border-accent)]'
                              : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]'
                              }`}>
                              <span className="material-symbols-outlined text-[24px]">
                                {getVehicleCategoryLabel(vehicle.vehicleType) === 'Xe máy'
                                  ? (vehicle.type === 'ev' ? 'electric_moped' : 'two_wheeler')
                                  : (vehicle.type === 'ev' ? 'electric_car' : vehicle.type === 'diesel' ? 'oil_barrel' : vehicle.type === 'hybrid' ? 'eco' : vehicle.isShared ? 'swap_horiz' : 'directions_car')}
                              </span>
                            </div>
                          )}

                          <div className="min-w-0">
                            <span className="font-bold tracking-wider text-sm text-[var(--text-main)] uppercase font-sans block leading-none">
                              {vehicle.licensePlate}
                            </span>
                            <p className="text-xs text-[var(--text-muted)] truncate max-w-[170px] mt-1">
                              {vehicle.brand} {vehicle.model} • {vehicle.color}
                            </p>
                            <p className="text-[11px] font-semibold text-[var(--primary)] truncate max-w-[170px]">
                              {vehicle.nickname || vehicle.customName || `${vehicle.brand} ${vehicle.model}`}
                            </p>
                          </div>
                        </div>

                        {/* Right: Vehicle Type & Auto-Pay (+ Status Pills) */}
                        <div className="shrink-0 flex flex-col items-end gap-1.5">
                          <div className="flex items-center gap-1.5 flex-wrap justify-end">
                            <span className="inline-flex items-center h-5 px-1.5 rounded text-[10px] font-bold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] leading-none whitespace-nowrap">
                              {getVehicleCategoryLabel(vehicle.vehicleType)} • {getVehicleTypeLabel(vehicle.type)}
                            </span>
                            {vehicle.autoPayment && (
                              <span className="inline-flex items-center gap-0.5 h-5 px-1.5 rounded text-[9px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 leading-none whitespace-nowrap" title="Đã kích hoạt tự động thanh toán qua Ví">
                                <span className="material-symbols-outlined text-[11px] leading-none">bolt</span>
                                <span>Auto-Pay</span>
                              </span>
                            )}
                          </div>

                          {isParked && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] text-[10px] font-bold border border-[var(--border-accent)]">
                              <span className="w-1.5 h-1.5 rounded-full bg-[var(--primary)] animate-ping" />
                              <span>Đang đỗ</span>
                            </span>
                          )}

                          {isReserved && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 text-[10px] font-bold border border-amber-500/20">
                              <span className="material-symbols-outlined text-[12px]">schedule</span>
                              <span>Đặt chỗ • 14:00</span>
                            </span>
                          )}

                          {vehicle.isShared && !isParked && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--bg-surface-3)] text-[var(--text-muted)] text-[10px] font-semibold border border-[var(--border-main)]">
                              <span>Được chia sẻ</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Sub-details row with Vehicle Code */}
                      <div className="mt-2.5 pt-2 border-t border-[var(--border-main)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span className="font-sans text-[10px] text-[var(--text-muted)] truncate max-w-[150px]">
                          {vehicle.vehicleCode || `veh-${vehicle.id.slice(0, 8)}`}
                        </span>
                        <span className="text-[10px] font-semibold text-[var(--text-main)]">
                          {vehicle.accessRole === 'Owner' || !vehicle.isShared ? 'Chủ sở hữu' : 'Được chia sẻ'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Quick Telemetry & e-Mobility Widget */}
              <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[var(--primary)] text-[18px]">bolt</span>
                    <span>Hệ sinh thái Smart Parking</span>
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--primary-soft)] text-[var(--primary)] font-bold">
                    LPR &amp; Auto-Pay
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  Nhận diện biển số tự động qua camera AI và mở barie không dừng với dịch vụ trừ ví trực tiếp.
                </p>
              </div>
            </aside>

            {/* RIGHT COLUMN: Vehicle Profile Detail (8 cols) */}
            {selectedVehicle ? (
              <section className="lg:col-span-8 flex flex-col gap-6">

                {/* 1. Header & Profile Identity Card (Redesigned with Photo & Dataset attributes) */}
                <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-main)] shadow-xs overflow-hidden flex flex-col">

                  {/* Vehicle Hero / Photo Showcase Banner */}
                  {selectedVehicle.hasImage && vehicleImageMap[selectedVehicle.id] ? (
                    <div className="relative w-full h-56 sm:h-64 bg-slate-900 overflow-hidden group">
                      <img
                        src={vehicleImageMap[selectedVehicle.id]}
                        alt={selectedVehicle.model}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[var(--bg-surface)] via-transparent to-black/40" />

                      {/* Photo action controls (Owner only) */}
                      {!selectedVehicle.isShared && (
                        <div className="absolute top-4 right-4 flex items-center gap-2">
                          <button
                            onClick={() => quickFileInputRef.current?.click()}
                            className="px-3 py-1.5 rounded-xl bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/20 text-white text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shadow-lg"
                            title="Thay đổi ảnh xe"
                          >
                            <span className="material-symbols-outlined text-[16px]">photo_camera</span>
                            <span>Đổi ảnh</span>
                          </button>
                          <button
                            onClick={handleQuickImageDelete}
                            className="p-1.5 rounded-xl bg-black/60 hover:bg-red-500/80 backdrop-blur-md border border-white/20 text-white hover:text-white text-xs transition-all cursor-pointer shadow-lg"
                            title="Xóa ảnh"
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : !selectedVehicle.isShared ? (
                    <div className="w-full p-6 bg-gradient-to-r from-[var(--bg-surface-2)] via-[var(--bg-surface)] to-[var(--bg-surface-2)] border-b border-[var(--border-main)] flex items-center justify-between gap-4 flex-wrap">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] flex items-center justify-center">
                          <span className="material-symbols-outlined text-[28px]">directions_car</span>
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-[var(--text-main)]">Ảnh phương tiện</h3>
                          <p className="text-xs text-[var(--text-muted)]">Tải ảnh xe lên để nhận diện trực quan trong danh mục và quản lý</p>
                        </div>
                      </div>

                      <button
                        onClick={() => quickFileInputRef.current?.click()}
                        className="px-4 py-2 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-bold text-[var(--primary)] transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">add_photo_alternate</span>
                        <span>+ Thêm ảnh xe</span>
                      </button>
                    </div>
                  ) : null}

                  {/* Main Identity Information Row */}
                  <div className="p-6 flex flex-col gap-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4">

                        {/* Authentic Vietnamese License Plate Mockup */}
                        <div className="px-4 py-2 rounded-xl bg-slate-50 text-slate-950 border-2 border-slate-900 shadow-md flex items-center gap-2.5 select-none ring-1 ring-slate-200">
                          <div className="w-2 h-2 rounded-full border border-slate-400 bg-slate-300 shrink-0" title="Đinh tán biển số" />
                          <span className="text-lg sm:text-xl font-black tracking-widest uppercase font-sans">
                            {selectedVehicle.licensePlate}
                          </span>
                          <div className="w-2 h-2 rounded-full border border-slate-400 bg-slate-300 shrink-0" title="Đinh tán biển số" />
                        </div>

                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="inline-flex items-center px-3 py-1 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] text-base sm:text-lg font-bold shadow-sm leading-none">
                              {selectedVehicle.brand} {selectedVehicle.model}
                            </h1>
                            <span className="inline-flex items-center h-6 px-2.5 rounded-md text-[11px] font-bold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] gap-1 leading-none">
                              <span className="material-symbols-outlined text-[15px] leading-none">
                                {getVehicleCategoryLabel(selectedVehicle.vehicleType) === 'Xe máy' ? 'two_wheeler' : 'directions_car'}
                              </span>
                              <span>{getVehicleCategoryLabel(selectedVehicle.vehicleType)}</span>
                              <span>•</span>
                              <span>{selectedVehicle.typeLabel || getVehicleTypeLabel(selectedVehicle.type)}</span>
                            </span>
                            <span className={`inline-flex items-center h-6 px-2.5 rounded-md text-[11px] font-bold border leading-none ${selectedVehicle.accessRole === 'Owner' || !selectedVehicle.isShared
                                ? 'bg-blue-500/10 text-blue-400 border-blue-500/20'
                                : 'bg-purple-500/10 text-purple-400 border-purple-500/20'
                              }`}>
                              {selectedVehicle.accessRole === 'Owner' || !selectedVehicle.isShared ? 'Chủ sở hữu' : 'Được chia sẻ'}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-muted)] mt-1 font-medium flex items-center gap-2">
                            <span>{selectedVehicle.nickname || selectedVehicle.customName || `${selectedVehicle.brand} ${selectedVehicle.model}`}</span>
                            <span>•</span>
                            <span>{selectedVehicle.color || 'Màu tiêu chuẩn'}</span>
                          </p>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center gap-2">
                        {selectedVehicle.isShared ? (
                          <div className="px-3.5 py-2 rounded-xl bg-purple-500/10 border border-purple-500/20 text-xs text-purple-300 font-medium flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-[16px]">share</span>
                            <span>Được chia sẻ bởi {selectedVehicle.sharedBy || 'chủ sở hữu'}</span>
                          </div>
                        ) : (
                          <button
                            onClick={() => setIsEditModalOpen(true)}
                            className="px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold transition-all flex items-center gap-1.5 shadow-md cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[16px]">edit_note</span>
                            <span>Chỉnh sửa thông tin</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* DATASET SPECIFICATION GRID (Mapped from Backend VehicleResponse) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-[var(--border-main)]">

                      {/* 1. Vehicle Code */}
                      <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex flex-col justify-between gap-2">
                        <span className="text-[11px] text-[var(--text-muted)] flex items-center justify-between">
                          <span>Mã định danh xe</span>
                          <span className="material-symbols-outlined text-[16px] text-[var(--text-muted)]">tag</span>
                        </span>
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-sans text-xs font-bold text-[var(--text-main)] truncate">
                            {selectedVehicle.vehicleCode || `veh-${selectedVehicle.id.slice(0, 8)}`}
                          </span>
                          <button
                            onClick={() => handleCopyCode(selectedVehicle.vehicleCode || selectedVehicle.id)}
                            className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--primary)] hover:bg-[var(--bg-surface-3)] transition-colors cursor-pointer"
                            title="Sao chép mã xe"
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              {hasCopiedCode ? 'check' : 'content_copy'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* 2. License Plate & Province */}
                      <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex flex-col justify-between gap-2">
                        <span className="text-[11px] text-[var(--text-muted)] flex items-center justify-between">
                          <span>Biển số xe &amp; Khu vực</span>
                          <span className="material-symbols-outlined text-[16px] text-[var(--text-muted)]">pin</span>
                        </span>
                        <div>
                          <span className="font-sans text-sm font-black text-[var(--text-main)] block">
                            {selectedVehicle.licensePlate}
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)] block mt-0.5">
                            {selectedVehicle.provinceName || 'Việt Nam'}
                          </span>
                        </div>
                      </div>

                      {/* 3. Auto Payment Interactive Box */}
                      <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex flex-col justify-between gap-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-[var(--text-muted)]">Tự động thanh toán</span>
                          <button
                            type="button"
                            disabled={isUpdatingAutoPayment || selectedVehicle.isShared}
                            onClick={() => handleToggleAutoPayment(selectedVehicle)}
                            className={`w-9 h-5 rounded-full transition-colors relative p-0.5 shrink-0 ${
                              selectedVehicle.isShared
                                ? 'bg-slate-300 dark:bg-slate-700 cursor-not-allowed opacity-50'
                                : selectedVehicle.autoPayment
                                ? 'bg-[var(--primary)] cursor-pointer'
                                : 'bg-slate-700 cursor-pointer'
                            }`}
                            title={
                              selectedVehicle.isShared
                                ? 'Chỉ chủ sở hữu xe mới có quyền cấu hình Tự động thanh toán'
                                : 'Nhấp để bật/tắt tự động thanh toán qua ví'
                            }
                          >
                            <div
                              className={`w-4 h-4 rounded-full bg-white transition-transform ${
                                !selectedVehicle.isShared && selectedVehicle.autoPayment ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                        <div>
                          <span
                            className={`text-xs font-bold flex items-center gap-1 ${
                              !selectedVehicle.isShared && selectedVehicle.autoPayment
                                ? 'text-emerald-400'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              {!selectedVehicle.isShared && selectedVehicle.autoPayment
                                ? 'check_circle'
                                : 'do_not_disturb_on'}
                            </span>
                            <span>
                              {selectedVehicle.isShared
                                ? 'Tắt (Không áp dụng)'
                                : selectedVehicle.autoPayment
                                ? 'Đang bật (Auto-Pay)'
                                : 'Tắt (Thủ công)'}
                            </span>
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)] block mt-0.5">
                            {selectedVehicle.isShared
                              ? 'Không áp dụng cho người dùng được chia sẻ'
                              : selectedVehicle.autoPayment
                              ? 'Tự động trừ ví qua cổng'
                              : 'Cần xác nhận thanh toán'}
                          </span>
                        </div>
                      </div>

                      {/* 4. Engine & Vehicle Type */}
                      <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex flex-col justify-between gap-2">
                        <span className="text-[11px] text-[var(--text-muted)] flex items-center justify-between">
                          <span>Phân loại &amp; Động cơ</span>
                          <span className="material-symbols-outlined text-[16px] text-[var(--text-muted)]">
                            {getVehicleCategoryLabel(selectedVehicle.vehicleType) === 'Xe máy' ? 'two_wheeler' : 'directions_car'}
                          </span>
                        </span>
                        <div>
                          <span className="text-xs font-bold text-[var(--text-main)] block">
                            {getVehicleCategoryLabel(selectedVehicle.vehicleType)} • {getVehicleTypeLabel(selectedVehicle.type)}
                          </span>
                          <span className="text-[10px] text-[var(--text-muted)] block mt-0.5">
                            Màu sơn: {selectedVehicle.color || 'Màu tiêu chuẩn'}
                          </span>
                        </div>
                      </div>

                      {/* 5. Custom Name */}
                      <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex flex-col justify-between gap-2">
                        <span className="text-[11px] text-[var(--text-muted)]">Tên gợi nhớ</span>
                        <span className="text-xs font-bold text-[var(--text-main)] truncate">
                          {selectedVehicle.nickname || selectedVehicle.customName || 'Chưa đặt tên gợi nhớ'}
                        </span>
                      </div>

                      {/* 6. Access Role */}
                      <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex flex-col justify-between gap-2">
                        <span className="text-[11px] text-[var(--text-muted)]">Quyền hạn tài khoản</span>
                        <span className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[16px] text-[var(--primary)]">verified_user</span>
                          <span>{selectedVehicle.accessRole === 'Owner' || !selectedVehicle.isShared ? 'Chủ sở hữu (Owner)' : 'Được chia sẻ (Shared)'}</span>
                        </span>
                      </div>

                      {/* 7. Registration Date */}
                      <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex flex-col justify-between gap-2">
                        <span className="text-[11px] text-[var(--text-muted)]">Ngày tạo trên hệ thống</span>
                        <span className="text-xs font-bold text-[var(--text-main)]">
                          {selectedVehicle.createdAt ? new Date(selectedVehicle.createdAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : selectedVehicle.registrationDate}
                        </span>
                      </div>

                      {/* 8. Last Updated */}
                      <div className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex flex-col justify-between gap-2">
                        <span className="text-[11px] text-[var(--text-muted)]">Cập nhật lần cuối</span>
                        <span className="text-xs font-bold text-[var(--text-muted)]">
                          {selectedVehicle.updatedAt ? new Date(selectedVehicle.updatedAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : 'Chưa chỉnh sửa'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. REALTIME ACTIVE PARKING LIVE CARD (When parked) */}
                {selectedVehicle.activeParking && (
                  <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-accent)] shadow-[0_0_24px_-4px_rgba(16,185,129,0.25)] flex flex-col gap-5 relative overflow-hidden">
                    <div className="absolute -right-8 -top-8 w-40 h-40 rounded-full bg-[var(--primary)]/10 blur-3xl pointer-events-none" />
                    <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-[10px] font-bold">
                      UNIMPLEMENTED
                    </span>
                    {/* Live Header */}
                    <div className="flex flex-wrap items-center justify-between gap-3 relative z-10">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center font-black text-lg border border-[var(--border-accent)]">
                          P
                        </div>
                        <div>
                          <span className="text-[10px] font-bold text-[var(--primary)] uppercase tracking-wider block">
                            PHIÊN ĐỖ ĐANG DIỄN RA
                          </span>
                          <h3 className="text-lg font-bold text-[var(--text-main)]">
                            {selectedVehicle.activeParking.lotName}
                          </h3>
                        </div>
                      </div>

                      <div className="px-3.5 py-1.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center gap-2">
                        <span className="text-xs text-[var(--text-muted)]">Vị trí đỗ:</span>
                        <span className="text-sm font-black text-[var(--primary)] tracking-wide">
                          {selectedVehicle.activeParking.slotCode}
                        </span>
                      </div>
                    </div>

                    {/* Live Telemetry Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 relative z-10">
                      <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
                        <span className="text-[11px] text-[var(--text-muted)] block">Thời gian vào</span>
                        <span className="text-xs font-bold text-[var(--text-main)] mt-1 block">
                          {selectedVehicle.activeParking.entryTime}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
                        <span className="text-[11px] text-[var(--text-muted)] block">Thời lượng đỗ</span>
                        <span className="text-xs font-extrabold text-[var(--primary)] mt-1 block">
                          {selectedVehicle.activeParking.durationFormatted}
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
                        <span className="text-[11px] text-[var(--text-muted)] block">Phí tạm tính</span>
                        <span className="text-xs font-black text-[var(--text-main)] mt-1 block">
                          {selectedVehicle.activeParking.currentFee.toLocaleString('vi-VN')} ₫
                        </span>
                      </div>

                      <div className="p-3 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
                        <span className="text-[11px] text-[var(--text-muted)] block">Cổng nhận diện</span>
                        <span className="text-xs font-bold text-[var(--text-main)] mt-1 block">
                          {selectedVehicle.activeParking.gateLpr}
                        </span>
                      </div>
                    </div>

                    {/* Footer Row */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-main)] relative z-10">
                      <span className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px] text-[var(--primary)]">verified_user</span>
                        <span>{selectedVehicle.activeParking.securityNote}</span>
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => navigate('/lots/lot-central/map')}
                          className="px-3.5 py-2 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-bold text-[var(--text-main)] transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">navigation</span>
                          <span>Tìm xe trong bãi</span>
                        </button>

                        <button
                          onClick={handleCheckoutParking}
                          className="px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">exit_to_app</span>
                          <span>Thanh toán &amp; Ra bãi</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. SHARING MANAGER SECTION (BR-VEH-03) */}
                {!selectedVehicle.isShared && (
                  <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-[var(--text-main)]">
                          Người dùng được cấp quyền
                        </h3>
                        <p className="text-xs text-[var(--text-muted)]">
                          Cho phép thành viên gia đình sử dụng xe và tự động mở barie
                        </p>
                      </div>
                      <button
                        onClick={() => setIsShareModalOpen(true)}
                        className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-bold text-[var(--primary)] transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">person_add</span>
                        <span>+ Chia sẻ cho người khác</span>
                      </button>
                    </div>

                    {/* Shared members list */}
                    <div className="flex flex-col gap-2.5">
                      {selectedVehicle.sharedUsers.length === 0 ? (
                        <p className="text-xs text-[var(--text-muted)] py-3 text-center">
                          Chưa có ai được chia sẻ xe này. Bấm nút trên để thêm người thân hoặc tài xế.
                        </p>
                      ) : (
                        selectedVehicle.sharedUsers.map((user) => (
                          <div
                            key={user.id}
                            className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-[var(--bg-surface-3)] text-[var(--primary)] border border-[var(--border-main)] flex items-center justify-center font-bold text-xs">
                                {user.avatarInitials}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-[var(--text-main)]">{user.name}</span>
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${user.status === 'active'
                                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20'
                                    : 'bg-amber-500/15 text-amber-400 border border-amber-500/20'
                                    }`}>
                                    {user.status === 'active' ? 'Đang hoạt động' : 'Đang chờ xác nhận'}
                                  </span>
                                </div>
                                <span className="text-[11px] text-[var(--text-muted)] block mt-0.5">
                                  {user.email} • {user.permissions || 'Quyền ra/vào bãi'}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {user.status === 'pending' && (
                                <button
                                  onClick={() => handleResendInvite(user.id, user.name)}
                                  className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface-3)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[11px] text-[var(--text-main)] font-semibold cursor-pointer"
                                >
                                  Gửi lại
                                </button>
                              )}
                              <button
                                onClick={() => handleRevokeUser(user.id, user.name)}
                                className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                                title="Hủy quyền"
                              >
                                <span className="material-symbols-outlined text-[18px]">close</span>
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {/* 4. LỊCH SỬ ĐẶT CHỖ & ĐỖ GẦN NHẤT (LC-05, BR-PAY) */}
                <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-[var(--text-main)]">
                      Lịch sử đặt chỗ &amp; đỗ gần nhất
                    </h3>

                    <button
                      onClick={() => navigate('/profile?tab=transactions')}
                      className="text-xs font-bold text-[var(--primary)] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>Xem tất cả biên lai</span>
                      <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                    </button>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    {vehicleBookings.length === 0 && selectedVehicle.parkingHistory.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)] py-3 text-center">
                        Chưa có lượt đặt chỗ hoặc gửi xe nào được ghi nhận cho xe này.
                      </p>
                    ) : (
                      <>
                        {/* Synchronized booking reservations */}
                        {vehicleBookings.map((b) => (
                          <div
                            key={b.id}
                            className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] transition-colors flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center font-bold text-xs border border-emerald-500/20">
                                <span className="material-symbols-outlined text-[18px]">bookmark</span>
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold text-[var(--text-main)]">
                                    {b.lotName} • Ô {b.slotCode}
                                  </span>
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-surface-3)] text-[var(--text-muted)]">
                                    {b.bookingCode}
                                  </span>
                                </div>
                                <span className="text-[11px] text-[var(--text-muted)] block mt-0.5">
                                  {b.startDate} {b.startTime} - {b.endDate || b.startDate} {b.endTime}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <div className="text-right">
                                <span className="text-xs font-extrabold text-[var(--text-main)] block">
                                  {b.totalFee.toLocaleString('vi-VN')} ₫
                                </span>
                                <span
                                  className={`text-[10px] font-semibold block ${
                                    b.status === 'confirmed' || b.paymentStatus === 'paid'
                                      ? 'text-emerald-500'
                                      : b.status === 'canceled' || b.status === 'cancelled'
                                      ? 'text-rose-500'
                                      : 'text-amber-500'
                                  }`}
                                >
                                  {b.status === 'confirmed' || b.paymentStatus === 'paid'
                                    ? 'Đã thanh toán (VietQR)'
                                    : b.status === 'canceled' || b.status === 'cancelled'
                                    ? 'Đã hủy'
                                    : 'Chờ thanh toán'}
                                </span>
                              </div>

                              <button
                                onClick={() => navigate('/booking?tab=history')}
                                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-3)] transition-colors cursor-pointer"
                                title="Xem lịch sử đặt chỗ & giao dịch"
                              >
                                <span className="material-symbols-outlined text-[18px]">receipt_long</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </>
                    )}
                    {selectedVehicle.parkingHistory.length > 0 &&
                      selectedVehicle.parkingHistory.map((item) => (
                        <div
                          key={item.id}
                          className="p-3.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] transition-colors flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center font-bold text-xs border border-[var(--border-accent)]">
                              P
                            </div>
                            <div>
                              <span className="text-xs font-bold text-[var(--text-main)] block">
                                {item.lotName}
                              </span>
                              <span className="text-[11px] text-[var(--text-muted)] block mt-0.5">
                                {item.timeRange} ({item.duration})
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-3">
                            <div className="text-right">
                              <span className="text-xs font-extrabold text-[var(--text-main)] block">
                                {item.fee.toLocaleString('vi-VN')} ₫
                              </span>
                              <span className="text-[10px] text-[var(--primary)] font-semibold block">
                                {item.paymentStatus} ({item.paymentMethod})
                              </span>
                            </div>

                            {item.hasVatInvoice && (
                              <button
                                onClick={() => toast.info(`Đang mở hóa đơn điện tử VAT cho giao dịch ${item.id}`)}
                                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-3)] transition-colors cursor-pointer"
                                title="Xem hóa đơn VAT"
                              >
                                <span className="material-symbols-outlined text-[18px]">receipt_long</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    }
                  </div>
                </div>

                {/* 5. DANGER ZONE FOOTER CARD (OR-USER-08) */}
                {!selectedVehicle.isShared && (
                  <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <span className="text-sm font-bold text-red-400 block">Khu vực quản lý xóa</span>
                      <span className="text-xs text-[var(--text-muted)]">
                        Gỡ phương tiện khỏi tài khoản cá nhân. Không ảnh hưởng đến dữ liệu hóa đơn cũ.
                      </span>
                    </div>

                    <button
                      onClick={() => setIsDeleteModalOpen(true)}
                      className="px-4 py-2 rounded-xl bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white border border-red-500/20 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete_forever</span>
                      <span>Xóa xe khỏi tài khoản</span>
                    </button>
                  </div>
                )}
              </section>
            ) : null}
          </div>
        )}
            {/* Mobile Floating Action Button (FAB) Thêm xe */}
            {!isStaffView && !isManagerView && (
              <div className="md:hidden fixed bottom-20 right-4 z-30">
                <button
                  type="button"
                  onClick={() => {
                    if (personalVehicles.length >= 10) {
                      toast.error('Tài khoản đã đạt mức tối đa 10/10 xe (Theo quy định BR-VEH-01).');
                      return;
                    }
                    setIsAddModalOpen(true);
                  }}
                  className="flex items-center gap-2 px-4 py-3 rounded-full bg-[var(--primary)] text-[var(--on-primary)] shadow-2xl font-bold text-sm transition-all active:scale-95 cursor-pointer"
                  title="Thêm xe mới"
                >
                  <span className="material-symbols-outlined text-[20px]">add</span>
                  <span>Thêm xe</span>
                </button>
              </div>
            )}
        </>
      )}
      </main>

      {/* MODALS */}
      <AddVehicleModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSubmit={handleRegisterVehicle}
        isMaxLimit={personalVehicles.length >= 10}
      />

      <OwnershipConflictModal
        isOpen={isConflictModalOpen}
        onClose={() => setIsConflictModalOpen(false)}
        plate={conflictPlate}
        onRequestShare={() => {
          showToast(`Đã gửi lời mời xin quyền chia sẻ biển số ${conflictPlate}`);
        }}
        onClaimOwnership={(file, note) => {
          showToast(`Đã nộp hồ sơ khiếu nại chính chủ cho biển số ${conflictPlate}`);
        }}
      />

      <DeleteVehicleModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        vehicle={selectedVehicle}
        onConfirmDelete={handleDeleteVehicle}
        onNavigateToPayment={handleCheckoutParking}
      />

      <ShareVehicleModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        vehicle={selectedVehicle}
        onInvite={handleInviteUser}
      />

      <EditNicknameModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        vehicle={selectedVehicle}
        onSave={handleSaveNickname}
        onImageUpdated={(updated) => {
          setVehicles((prev) =>
            prev.map((v) => (v.id === updated.id ? { ...v, ...updated } : v))
          );
        }}
      />
    </div>
  );
};

export default VehiclesPage;
