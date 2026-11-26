import React, { useState, useEffect, useRef, useMemo } from 'react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import {
  Car,
  Zap,
  Leaf,
  Plus,
  RefreshCw,
  Camera,
  Trash2,
  Pencil,
  UserPlus,
  CheckCircle2,
  Ban,
  CalendarCheck,
  Receipt,
  ArrowRight,
  ShieldCheck,
  Navigation,
  LogOut,
  X,
  AlertTriangle,
  Info,
  Share2,
  Clock,
} from 'lucide-react';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import AdminHeader from '@/components/admin/AdminHeader';
import AddVehicleModal from '@/components/vehicle/AddVehicleModal';
import OwnershipConflictModal from '@/components/vehicle/OwnershipConflictModal';
import DeleteVehicleModal from '@/components/vehicle/DeleteVehicleModal';
import ShareVehicleModal from '@/components/vehicle/ShareVehicleModal';
import EditNicknameModal, { EditVehiclePayload } from '@/components/vehicle/EditNicknameModal';
import {
  Vehicle,
  getVehicleTypeLabel,
} from '@/domain/entities/vehicle.entity';
import {
  vehicleService,
  RegisterVehicleDto
} from '@/services/api/vehicle.service';
import { useUserStore, extractRoleFromJwt } from '@/stores/useUserStore';
import { bookingService } from '@/services/api/booking.service';
import { BookingReservation } from '@/domain/entities/booking.entity';
import StaffVehicleLookupView from '@/components/vehicle/StaffVehicleLookupView';
import ManagerVehicleApprovalView from '@/components/vehicle/ManagerVehicleApprovalView';

const renderEngineIcon = (type?: string, className = 'size-4') => {
  switch (type) {
    case 'ev':
      return <Zap className={className} />;
    case 'hybrid':
      return <Leaf className={className} />;
    default:
      return <Car className={className} />;
  }
};

const getVehiclePrimaryName = (v: Vehicle): string => {
  const brandModel = [v.brand, v.model].filter(Boolean).join(' ').trim();
  if (v.nickname && v.nickname !== brandModel) return v.nickname;
  return brandModel || 'Xe ô tô';
};

const getVehicleSecondaryMeta = (v: Vehicle): string => {
  const brandModel = [v.brand, v.model].filter(Boolean).join(' ').trim();
  const primary = getVehiclePrimaryName(v);
  const parts = primary === brandModel ? [v.color] : [brandModel, v.color];
  return parts.filter(Boolean).join(' · ');
};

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
  const [loadError, setLoadError] = useState<string | null>(null);
  const [vehicleImageMap, setVehicleImageMap] = useState<Record<string, string>>({});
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
    if (isStaffView || isManagerView) return;
    bookingService.getMyBookings({ pageSize: 50 }).then((res) => {
      setUserBookings(res.items || []);
    }).catch(() => {
      setUserBookings([]);
    });
  }, [isStaffView, isManagerView]);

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
  const requestedImageIdsRef = useRef<Set<string>>(new Set());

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
    setLoadError(null);
    try {
      const res = await vehicleService.getMyVehicles();
      requestedImageIdsRef.current.clear();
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
      setLoadError(err?.message || 'Không thể tải danh sách phương tiện. Vui lòng thử lại.');
    } finally {
      setIsLoading(false);
    }
  };

  // Initial load
  useEffect(() => {
    if (isStaffView || isManagerView) return;
    loadVehicles();
  }, [isStaffView, isManagerView]);

  // Pre-load images for vehicles that have images
  useEffect(() => {
    vehicles.forEach((v) => {
      if (v.hasImage && !vehicleImageMap[v.id] && !requestedImageIdsRef.current.has(v.id)) {
        requestedImageIdsRef.current.add(v.id);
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
      if (res.imageError) {
        toast.warning(res.imageError);
      }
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

  // Navigate to active booking / checkout guidance (real checkout occurs at exit gate or booking session)
  const handleCheckoutParking = () => {
    if (!selectedVehicle || !selectedVehicle.activeParking) return;
    setNotice({
      type: 'info',
      text: `Phiên đỗ xe tại ${selectedVehicle.activeParking.lotName} (cổng ${selectedVehicle.activeParking.gateLpr}) sẽ được thanh toán khi xe ra cổng hoặc tại trang Đặt chỗ.`,
    });
    navigate('/bookings');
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
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-24 lg:pb-10">

        {isStaffView ? (
          <StaffVehicleLookupView />
        ) : isManagerView ? (
          <ManagerVehicleApprovalView />
        ) : (
          <>
            {/* Notice Banner */}
            {notice && (
              <div className={`w-full mb-5 p-3.5 rounded-2xl flex items-center justify-between gap-3 border ${notice.type === 'warning'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-300'
                : 'bg-[var(--bg-surface)] border-[var(--border-main)] text-[var(--text-main)]'
                }`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  {notice.type === 'warning' ? (
                    <AlertTriangle className="size-4.5 text-amber-500 shrink-0" />
                  ) : (
                    <Info className="size-4.5 text-[var(--primary)] shrink-0" />
                  )}
                  <span className="text-xs sm:text-sm font-medium">{notice.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  className="text-[var(--text-muted)] hover:text-[var(--text-main)] p-1 rounded-lg cursor-pointer"
                  aria-label="Đóng thông báo"
                >
                  <X className="size-4" />
                </button>
              </div>
            )}

            {loadError && !isLoading && (
              <div
                role="alert"
                className="mb-4 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-between gap-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300"
              >
                <span>{loadError}</span>
                <button
                  type="button"
                  onClick={() => void loadVehicles()}
                  className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 font-semibold shrink-0 cursor-pointer"
                >
                  Thử lại
                </button>
              </div>
            )}

            {/* EMPTY STATE VIEW */}
            {vehicles.length === 0 ? (
              <div className="w-full flex flex-col items-center justify-center py-16 sm:py-20 px-4 bg-[var(--bg-surface)] border border-[var(--border-main)] rounded-2xl shadow-xs text-center">
                <div className="w-14 h-14 rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)] flex items-center justify-center mb-4">
                  <Car className="size-7" />
                </div>
                <h1 className="text-lg sm:text-xl font-semibold text-[var(--text-main)] mb-1.5">
                  Chưa có xe nào
                </h1>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-sm mb-6 leading-relaxed">
                  Thêm biển số xe để đặt chỗ nhanh và tự động thanh toán khi ra vào bãi.
                </p>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(true)}
                  className="px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-semibold text-sm transition-colors shadow-xs flex items-center gap-2 cursor-pointer"
                >
                  <Plus className="size-4" />
                  <span>Thêm xe đầu tiên ngay</span>
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Clean Page Header Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h1 className="text-xl sm:text-2xl font-semibold text-[var(--text-main)] tracking-tight">
                        Xe của tôi
                      </h1>
                      <span className="text-xs font-medium text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-main)] px-2.5 py-0.5 rounded-full tabular-nums">
                        {vehicles.length}/10 xe
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                      Quản lý thông tin xe, thanh toán tự động và chia sẻ quyền ra vào bãi
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={loadVehicles}
                      disabled={isLoading}
                      className="p-2 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer disabled:opacity-50"
                      title="Làm mới danh sách xe"
                      aria-label="Làm mới danh sách xe"
                    >
                      <RefreshCw className={`size-4 ${isLoading ? 'animate-spin text-[var(--primary)]' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (personalVehicles.length >= 10) {
                          toast.error('Tài khoản đã đạt mức tối đa 10/10 xe (Theo quy định BR-VEH-01).');
                          return;
                        }
                        setIsAddModalOpen(true);
                      }}
                      className="px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs sm:text-sm font-semibold transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Plus className="size-4" />
                      <span>Thêm xe</span>
                    </button>
                  </div>
                </div>

                {/* TWO-COLUMN WORKSPACE */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

                  {/* LEFT COLUMN: Filter Tabs + Vehicle List (4 cols) */}
                  <aside className="lg:col-span-4 flex flex-col gap-3">
                    <div className="grid grid-cols-2 p-1 bg-[var(--bg-surface)] rounded-xl border border-[var(--border-main)]">
                      <button
                        type="button"
                        onClick={() => setActiveTab('mine')}
                        className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-colors text-center cursor-pointer ${activeTab === 'mine'
                          ? 'bg-[var(--bg-surface-2)] text-[var(--text-main)] shadow-xs border border-[var(--border-main)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                          }`}
                      >
                        Xe cá nhân ({personalVehicles.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('shared')}
                        className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-colors text-center cursor-pointer ${activeTab === 'shared'
                          ? 'bg-[var(--bg-surface-2)] text-[var(--text-main)] shadow-xs border border-[var(--border-main)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                          }`}
                      >
                        Được chia sẻ ({sharedVehicles.length})
                      </button>
                    </div>

                    {displayedVehicles.length === 0 ? (
                      <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] text-center text-xs text-[var(--text-muted)]">
                        {activeTab === 'shared'
                          ? 'Chưa có xe nào được chia sẻ với bạn.'
                          : 'Bạn chưa có xe cá nhân nào.'}
                      </div>
                    ) : (
                      <div className="flex lg:flex-col overflow-x-auto lg:overflow-x-visible gap-2.5 pb-2 lg:pb-0 snap-x snap-mandatory filter-chip-scrollbar">
                        {displayedVehicles.map((vehicle) => {
                          const isSelected = selectedVehicle?.id === vehicle.id;
                          const isParked = vehicle.status === 'parked';
                          const isReserved = vehicle.status === 'reserved';
                          const vehicleImg = vehicleImageMap[vehicle.id];
                          const primaryName = getVehiclePrimaryName(vehicle);
                          const secondaryMeta = getVehicleSecondaryMeta(vehicle);

                          return (
                            <button
                              key={vehicle.id}
                              type="button"
                              onClick={() => setSelectedVehicleId(vehicle.id)}
                              className={`min-w-[235px] sm:min-w-[255px] lg:min-w-0 w-full text-left shrink-0 snap-start p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${isSelected
                                ? 'bg-[var(--bg-surface)] border-[var(--primary)] ring-1 ring-[var(--border-accent)] shadow-xs'
                                : 'bg-[var(--bg-surface)]/70 border-[var(--border-main)] hover:border-[var(--primary)]/40 hover:bg-[var(--bg-surface)]'
                                }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {vehicleImg ? (
                                  <img
                                    src={vehicleImg}
                                    alt={vehicle.model || vehicle.brand}
                                    className="w-11 h-11 rounded-xl object-cover border border-[var(--border-main)] shrink-0"
                                  />
                                ) : (
                                  <div
                                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border transition-colors ${isSelected
                                      ? 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--border-accent)]'
                                      : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]'
                                      }`}
                                  >
                                    {renderEngineIcon(vehicle.type, 'size-5')}
                                  </div>
                                )}

                                <div className="min-w-0">
                                  <span className="font-semibold tracking-wider text-sm text-[var(--text-main)] uppercase font-sans tabular-nums block leading-snug">
                                    {vehicle.licensePlate}
                                  </span>
                                  <p className="text-xs font-medium text-[var(--text-main)] truncate mt-0.5">
                                    {primaryName}
                                  </p>
                                  {secondaryMeta && (
                                    <p className="text-[11px] text-[var(--text-muted)] truncate">
                                      {secondaryMeta}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="shrink-0 flex flex-col items-end gap-1">
                                {isParked ? (
                                  <span className="px-2 py-0.5 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] text-[10px] font-semibold border border-[var(--border-accent)]">
                                    Đang đỗ
                                  </span>
                                ) : isReserved ? (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500 text-[10px] font-semibold border border-amber-500/20">
                                    Đã đặt chỗ
                                  </span>
                                ) : vehicle.isShared ? (
                                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface-2)] text-[var(--text-muted)] text-[10px] font-medium border border-[var(--border-main)]">
                                    Chia sẻ
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface-2)] text-[var(--text-muted)] text-[10px] font-medium">
                                    {getVehicleTypeLabel(vehicle.type)}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </aside>

                  {/* RIGHT COLUMN: Vehicle Detail (8 cols) */}
                  {selectedVehicle && (
                    <section className="lg:col-span-8 flex flex-col gap-5">

                      {/* 1. Primary Vehicle Card */}
                      <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-main)] shadow-xs overflow-hidden">
                        <div className="p-5 sm:p-6 flex flex-col sm:flex-row gap-5 items-start">

                          {/* Vehicle Photo Slot (Clean proportioned frame) */}
                          {selectedVehicle.hasImage && vehicleImageMap[selectedVehicle.id] ? (
                            <div className="relative w-full sm:w-52 h-44 sm:h-36 rounded-xl overflow-hidden border border-[var(--border-main)] bg-[var(--bg-surface-2)] shrink-0">
                              <img
                                src={vehicleImageMap[selectedVehicle.id]}
                                alt={selectedVehicle.model || selectedVehicle.brand}
                                className="w-full h-full object-cover"
                              />
                              {!selectedVehicle.isShared && (
                                <div className="absolute top-2 right-2 flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => quickFileInputRef.current?.click()}
                                    className="px-2.5 py-1 rounded-lg bg-black/65 hover:bg-black/80 backdrop-blur-sm border border-white/15 text-white text-[11px] font-medium flex items-center gap-1 transition-colors cursor-pointer"
                                    title="Thay đổi ảnh xe"
                                  >
                                    <Camera className="size-3.5" />
                                    <span>Đổi ảnh</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleQuickImageDelete}
                                    className="p-1.5 rounded-lg bg-black/65 hover:bg-rose-600 backdrop-blur-sm border border-white/15 text-white transition-colors cursor-pointer"
                                    title="Xóa ảnh"
                                  >
                                    <Trash2 className="size-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : !selectedVehicle.isShared ? (
                            <button
                              type="button"
                              onClick={() => quickFileInputRef.current?.click()}
                              className="w-full sm:w-44 h-32 rounded-xl border border-dashed border-[var(--border-main)] hover:border-[var(--primary)] bg-[var(--bg-surface-2)]/50 hover:bg-[var(--bg-surface-hover)] flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer shrink-0 p-3"
                            >
                              <div className="w-9 h-9 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-main)] flex items-center justify-center text-[var(--text-muted)]">
                                <Camera className="size-4.5" />
                              </div>
                              <span className="text-xs font-medium text-[var(--text-main)]">+ Thêm ảnh xe</span>
                              <span className="text-[10px] text-[var(--text-muted)]">JPG, PNG ≤ 5MB</span>
                            </button>
                          ) : (
                            <div className="w-full sm:w-36 h-28 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] flex items-center justify-center text-[var(--text-muted)] shrink-0">
                              {renderEngineIcon(selectedVehicle.type, 'size-8 opacity-60')}
                            </div>
                          )}

                          {/* Identity & Controls */}
                          <div className="flex-1 min-w-0 w-full flex flex-col justify-between gap-4">
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xl sm:text-2xl font-semibold tracking-wider text-[var(--text-main)] uppercase font-sans tabular-nums">
                                  {selectedVehicle.licensePlate}
                                </span>
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)]">
                                  {renderEngineIcon(selectedVehicle.type, 'size-3')}
                                  <span>{selectedVehicle.typeLabel || getVehicleTypeLabel(selectedVehicle.type)}</span>
                                </span>
                              </div>

                              <h2 className="text-sm sm:text-base font-semibold text-[var(--text-main)]">
                                {getVehiclePrimaryName(selectedVehicle)}
                              </h2>

                              <p className="text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span>{getVehicleSecondaryMeta(selectedVehicle) || selectedVehicle.color || 'Chưa cập nhật màu'}</span>
                                <span>•</span>
                                <span>{selectedVehicle.provinceName || 'Việt Nam'}</span>
                              </p>
                            </div>

                            {/* Action Row */}
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {selectedVehicle.isShared ? (
                                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-xs text-[var(--text-muted)] font-medium">
                                  <Share2 className="size-3.5 text-[var(--primary)]" />
                                  <span>Được chia sẻ bởi {selectedVehicle.sharedBy || 'chủ sở hữu'}</span>
                                </div>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setIsEditModalOpen(true)}
                                    className="px-3.5 py-1.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-medium text-[var(--text-main)] transition-colors flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Pencil className="size-3.5" />
                                    <span>Chỉnh sửa</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setIsShareModalOpen(true)}
                                    className="px-3.5 py-1.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-medium text-[var(--text-main)] transition-colors flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <UserPlus className="size-3.5" />
                                    <span>Chia sẻ xe</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setIsDeleteModalOpen(true)}
                                    className="px-3.5 py-1.5 rounded-xl hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 text-xs font-medium text-rose-500 transition-colors flex items-center gap-1.5 cursor-pointer sm:ml-auto"
                                  >
                                    <Trash2 className="size-3.5" />
                                    <span>Xóa xe</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Auto-Pay Strip + Secondary Metadata Footer */}
                        <div className="border-t border-[var(--border-main)] bg-[var(--bg-surface-2)]/35 px-5 sm:px-6 py-4 space-y-3.5">
                          <div className="flex items-center justify-between gap-4">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs sm:text-sm font-semibold text-[var(--text-main)]">
                                  Tự động thanh toán
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 text-xs font-medium ${
                                    !selectedVehicle.isShared && selectedVehicle.autoPayment
                                      ? 'text-[var(--primary)]'
                                      : 'text-[var(--text-muted)]'
                                  }`}
                                >
                                  {!selectedVehicle.isShared && selectedVehicle.autoPayment ? (
                                    <CheckCircle2 className="size-3.5" />
                                  ) : (
                                    <Ban className="size-3.5" />
                                  )}
                                  <span>
                                    {selectedVehicle.isShared
                                      ? 'Tắt (Không áp dụng)'
                                      : selectedVehicle.autoPayment
                                      ? 'Đang bật (Auto-Pay)'
                                      : 'Tắt (Thủ công)'}
                                  </span>
                                </span>
                              </div>
                              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                                {selectedVehicle.isShared
                                  ? 'Không áp dụng cho người dùng được chia sẻ'
                                  : selectedVehicle.autoPayment
                                  ? 'Tự động trừ tiền qua ví khi xe ra khỏi bãi'
                                  : 'Cần xác nhận thanh toán cho mỗi lượt gửi xe'}
                              </p>
                            </div>

                            <button
                              type="button"
                              disabled={isUpdatingAutoPayment || selectedVehicle.isShared}
                              onClick={() => handleToggleAutoPayment(selectedVehicle)}
                              className={`w-11 h-6 rounded-full transition-colors relative p-0.5 shrink-0 ${
                                selectedVehicle.isShared
                                  ? 'bg-slate-300 dark:bg-slate-700 cursor-not-allowed opacity-50'
                                  : selectedVehicle.autoPayment
                                  ? 'bg-[var(--primary)] cursor-pointer'
                                  : 'bg-slate-300 dark:bg-slate-700 cursor-pointer'
                              }`}
                              title={
                                selectedVehicle.isShared
                                  ? 'Chỉ chủ sở hữu xe mới có quyền cấu hình Tự động thanh toán'
                                  : 'Nhấp để bật/tắt tự động thanh toán qua ví'
                              }
                            >
                              <div
                                className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                                  !selectedVehicle.isShared && selectedVehicle.autoPayment ? 'translate-x-5' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </div>

                          <div className="pt-2.5 border-t border-[var(--border-main)]/70 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-[var(--text-muted)]">
                            <span>
                              Ngày thêm: <span className="font-medium text-[var(--text-main)]">{selectedVehicle.createdAt ? new Date(selectedVehicle.createdAt).toLocaleDateString('vi-VN') : selectedVehicle.registrationDate}</span>
                            </span>
                            {selectedVehicle.updatedAt && (
                              <span>
                                Cập nhật: <span className="font-medium text-[var(--text-main)]">{new Date(selectedVehicle.updatedAt).toLocaleDateString('vi-VN')}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* 2. ACTIVE PARKING SESSION (When parked) */}
                      {selectedVehicle.activeParking && (
                        <div className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-accent)] shadow-xs flex flex-col gap-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center border border-[var(--border-accent)]">
                                <Clock className="size-4.5" />
                              </div>
                              <div>
                                <span className="text-[11px] font-medium text-[var(--primary)] block">
                                  Đang gửi xe
                                </span>
                                <h3 className="text-base font-semibold text-[var(--text-main)]">
                                  {selectedVehicle.activeParking.lotName}
                                </h3>
                              </div>
                            </div>

                            <span className="px-3 py-1 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-xs text-[var(--text-muted)]">
                              Ô đỗ: <span className="font-semibold text-[var(--primary)]">{selectedVehicle.activeParking.slotCode}</span>
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/70 border border-[var(--border-main)]">
                              <span className="text-[11px] text-[var(--text-muted)] block">Giờ vào</span>
                              <span className="text-xs font-semibold text-[var(--text-main)] mt-0.5 block tabular-nums">
                                {selectedVehicle.activeParking.entryTime}
                              </span>
                            </div>

                            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/70 border border-[var(--border-main)]">
                              <span className="text-[11px] text-[var(--text-muted)] block">Thời lượng</span>
                              <span className="text-xs font-semibold text-[var(--primary)] mt-0.5 block tabular-nums">
                                {selectedVehicle.activeParking.durationFormatted}
                              </span>
                            </div>

                            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/70 border border-[var(--border-main)]">
                              <span className="text-[11px] text-[var(--text-muted)] block">Tạm tính</span>
                              <span className="text-xs font-semibold text-[var(--text-main)] mt-0.5 block tabular-nums">
                                {selectedVehicle.activeParking.currentFee.toLocaleString('vi-VN')} ₫
                              </span>
                            </div>

                            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/70 border border-[var(--border-main)]">
                              <span className="text-[11px] text-[var(--text-muted)] block">Cổng vào</span>
                              <span className="text-xs font-semibold text-[var(--text-main)] mt-0.5 block">
                                {selectedVehicle.activeParking.gateLpr}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--border-main)]">
                            <span className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                              <ShieldCheck className="size-4 text-[var(--primary)] shrink-0" />
                              <span>{selectedVehicle.activeParking.securityNote}</span>
                            </span>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => navigate('/find')}
                                className="px-3.5 py-2 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-medium text-[var(--text-main)] transition-colors flex items-center gap-1.5 cursor-pointer"
                              >
                                <Navigation className="size-3.5" />
                                <span>Tìm bãi đỗ</span>
                              </button>

                              <button
                                type="button"
                                onClick={handleCheckoutParking}
                                className="px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-semibold transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
                              >
                                <LogOut className="size-3.5" />
                                <span>Thanh toán &amp; Ra bãi</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* 3. SHARING MANAGER SECTION (BR-VEH-03) */}
                      {!selectedVehicle.isShared && (
                        <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs flex flex-col gap-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <h3 className="text-sm sm:text-base font-semibold text-[var(--text-main)]">
                                Người dùng được chia sẻ
                              </h3>
                              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                                Cho phép người thân hoặc tài xế ra vào bãi bằng xe này
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setIsShareModalOpen(true)}
                              className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-medium text-[var(--primary)] transition-colors flex items-center gap-1.5 cursor-pointer"
                            >
                              <UserPlus className="size-3.5" />
                              <span>Thêm người</span>
                            </button>
                          </div>

                          <div className="flex flex-col gap-2">
                            {selectedVehicle.sharedUsers.length === 0 ? (
                              <p className="text-xs text-[var(--text-muted)] py-3 text-center bg-[var(--bg-surface-2)]/40 rounded-xl border border-dashed border-[var(--border-main)]">
                                Chưa chia sẻ xe này cho ai.
                              </p>
                            ) : (
                              selectedVehicle.sharedUsers.map((user) => (
                                <div
                                  key={user.id}
                                  className="p-3 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)] flex items-center justify-between gap-3"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-8 h-8 rounded-full bg-[var(--bg-surface)] text-[var(--primary)] border border-[var(--border-main)] flex items-center justify-center font-semibold text-xs shrink-0">
                                      {user.avatarInitials}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-semibold text-[var(--text-main)] truncate">{user.name}</span>
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${user.status === 'active'
                                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                          : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                                          }`}>
                                          {user.status === 'active' ? 'Đang hoạt động' : 'Chờ xác nhận'}
                                        </span>
                                      </div>
                                      <span className="text-[11px] text-[var(--text-muted)] block truncate">
                                        {user.email} • {user.permissions || 'Quyền ra/vào bãi'}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {user.status === 'pending' && (
                                      <button
                                        type="button"
                                        onClick={() => handleResendInvite(user.id, user.name)}
                                        className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[11px] text-[var(--text-main)] font-medium cursor-pointer"
                                      >
                                        Gửi lại
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleRevokeUser(user.id, user.name)}
                                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                                      title="Hủy quyền"
                                      aria-label="Hủy quyền"
                                    >
                                      <X className="size-4" />
                                    </button>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      )}

                      {/* 4. RECENT BOOKINGS & PARKING HISTORY */}
                      <div className="p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs flex flex-col gap-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm sm:text-base font-semibold text-[var(--text-main)]">
                            Lịch sử đặt chỗ gần đây
                          </h3>

                          <button
                            type="button"
                            onClick={() => navigate('/bookings')}
                            className="text-xs font-medium text-[var(--primary)] hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <span>Xem tất cả</span>
                            <ArrowRight className="size-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-col gap-2">
                          {vehicleBookings.length === 0 && selectedVehicle.parkingHistory.length === 0 ? (
                            <p className="text-xs text-[var(--text-muted)] py-3 text-center bg-[var(--bg-surface-2)]/40 rounded-xl border border-dashed border-[var(--border-main)]">
                              Chưa có lượt đặt chỗ hoặc gửi xe nào cho xe này.
                            </p>
                          ) : (
                            <>
                              {vehicleBookings.map((b) => (
                                <div
                                  key={b.id}
                                  className="p-3 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] transition-colors flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-8 h-8 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center border border-[var(--border-accent)] shrink-0">
                                      <CalendarCheck className="size-4" />
                                    </div>
                                    <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-semibold text-[var(--text-main)]">
                                          {b.lotName} • Ô {b.slotCode}
                                        </span>
                                        <span className="text-[10px] font-sans tabular-nums px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-main)] text-[var(--text-muted)]">
                                          {b.bookingCode}
                                        </span>
                                      </div>
                                      <span className="text-[11px] text-[var(--text-muted)] block mt-0.5 tabular-nums">
                                        {b.startDate} {b.startTime} - {b.endDate || b.startDate} {b.endTime}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-3">
                                    <div className="text-right">
                                      <span className="text-xs font-semibold text-[var(--text-main)] block tabular-nums">
                                        {b.totalFee.toLocaleString('vi-VN')} ₫
                                      </span>
                                      <span
                                        className={`text-[10px] font-medium block ${
                                          b.status === 'confirmed' || b.paymentStatus === 'paid'
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : b.status === 'canceled' || b.status === 'cancelled'
                                            ? 'text-rose-500'
                                            : 'text-amber-500'
                                        }`}
                                      >
                                        {b.status === 'confirmed' || b.paymentStatus === 'paid'
                                          ? 'Đã thanh toán'
                                          : b.status === 'canceled' || b.status === 'cancelled'
                                          ? 'Đã hủy'
                                          : 'Chờ thanh toán'}
                                      </span>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => navigate('/bookings')}
                                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer"
                                      title="Xem chi tiết đặt chỗ"
                                    >
                                      <Receipt className="size-4" />
                                    </button>
                                  </div>
                                </div>
                              ))}

                              {selectedVehicle.parkingHistory.map((item) => (
                                <div
                                  key={item.id}
                                  className="p-3 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] transition-colors flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-8 h-8 rounded-lg bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center font-semibold text-xs border border-[var(--border-accent)] shrink-0">
                                      P
                                    </div>
                                    <div className="min-w-0">
                                      <span className="text-xs font-semibold text-[var(--text-main)] block">
                                        {item.lotName}
                                      </span>
                                      <span className="text-[11px] text-[var(--text-muted)] block mt-0.5 tabular-nums">
                                        {item.timeRange} ({item.duration})
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-3">
                                    <div className="text-right">
                                      <span className="text-xs font-semibold text-[var(--text-main)] block tabular-nums">
                                        {item.fee.toLocaleString('vi-VN')} ₫
                                      </span>
                                      <span className="text-[10px] text-[var(--primary)] font-medium block">
                                        {item.paymentStatus} ({item.paymentMethod})
                                      </span>
                                    </div>

                                    {item.hasVatInvoice && (
                                      <button
                                        type="button"
                                        onClick={() => toast.info(`Đang mở hóa đơn điện tử VAT cho giao dịch ${item.id}`)}
                                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer"
                                        title="Xem hóa đơn VAT"
                                      >
                                        <Receipt className="size-4" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </>
                          )}
                        </div>
                      </div>
                    </section>
                  )}
                </div>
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
