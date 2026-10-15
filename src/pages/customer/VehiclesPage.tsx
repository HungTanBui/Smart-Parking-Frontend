import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import LotDetailHeader from '@/components/lot-detail/LotDetailHeader';
import VehicleScenarioBar, { VehicleScenarioType } from '@/components/vehicle/VehicleScenarioBar';
import AddVehicleModal from '@/components/vehicle/AddVehicleModal';
import OwnershipConflictModal from '@/components/vehicle/OwnershipConflictModal';
import DeleteVehicleModal from '@/components/vehicle/DeleteVehicleModal';
import ShareVehicleModal from '@/components/vehicle/ShareVehicleModal';
import EditNicknameModal from '@/components/vehicle/EditNicknameModal';
import {
  Vehicle,
  formatPlateDisplay
} from '@/domain/entities/vehicle.entity';
import {
  vehicleService,
  RegisterVehicleDto
} from '@/services/api/vehicle.service';

export const VehiclesPage: React.FC = () => {
  const navigate = useNavigate();

  // State
  const [scenario, setScenario] = useState<VehicleScenarioType>('default');
  const [vehicles, setVehicles] = useState<Vehicle[]>(() => vehicleService.getDefaultVehicles());
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('veh-51h-12345');
  const [activeTab, setActiveTab] = useState<'mine' | 'shared'>('mine');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string; type: 'info' | 'warning' } | null>(null);

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isConflictModalOpen, setIsConflictModalOpen] = useState(false);
  const [conflictPlate, setConflictPlate] = useState('51H-928.11');
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Show auto-dismiss toast
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Switch scenarios
  const handleScenarioChange = (newScenario: VehicleScenarioType) => {
    setScenario(newScenario);
    setIsMenuOpen(false);

    if (newScenario === 'default') {
      const def = vehicleService.getDefaultVehicles();
      setVehicles(def);
      setSelectedVehicleId('veh-51h-12345');
      setActiveTab('mine');
      setNotice(null);
    } else if (newScenario === 'shared') {
      const def = vehicleService.getDefaultVehicles();
      setVehicles(def);
      setSelectedVehicleId('veh-30a-67890');
      setActiveTab('shared');
      setNotice({
        type: 'info',
        text: 'Chế độ xem phương tiện được chia sẻ. Bạn được cấp quyền lái và tự động mở barie bằng vé của chủ sở hữu.',
      });
    } else if (newScenario === 'modal_add') {
      setIsAddModalOpen(true);
    } else if (newScenario === 'conflict') {
      setConflictPlate('51H-928.11');
      setIsConflictModalOpen(true);
    } else if (newScenario === 'delete_dialog') {
      setIsDeleteModalOpen(true);
    } else if (newScenario === 'empty') {
      setVehicles([]);
      setNotice(null);
    } else if (newScenario === 'max_limit') {
      const maxList = vehicleService.getMaxLimitVehicles();
      setVehicles(maxList);
      setSelectedVehicleId(maxList[0].id);
      setActiveTab('mine');
      setNotice({
        type: 'warning',
        text: 'Tài khoản đã đạt mức giới hạn tối đa 10/10 xe (Theo quy định BR-VEH-01). Bạn không thể thêm xe mới trừ khi gỡ bớt xe hiện có.',
      });
    }
  };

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

  // Handle vehicle registration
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

  // Handle vehicle deletion
  const handleDeleteVehicle = (vehicleId: string) => {
    const target = vehicles.find((v) => v.id === vehicleId);
    if (!target) return;

    const check = vehicleService.canDeleteVehicle(target);
    if (!check.canDelete) {
      alert(check.reason);
      return;
    }

    const updated = vehicles.filter((v) => v.id !== vehicleId);
    setVehicles(updated);
    if (updated.length > 0) {
      setSelectedVehicleId(updated[0].id);
    }
    showToast(`Đã gỡ phương tiện ${target.licensePlate} khỏi tài khoản.`);
  };

  // Handle edit nickname
  const handleSaveNickname = (vehicleId: string, nickname: string, color: string) => {
    setVehicles((prev) =>
      prev.map((v) => (v.id === vehicleId ? { ...v, nickname, color: color || v.color } : v))
    );
    showToast('Đã cập nhật tên gợi nhớ cho phương tiện.');
  };

  // Handle share invite
  const handleInviteUser = (data: { name: string; contact: string; permission: string }) => {
    if (!selectedVehicle) return;
    const newUser = {
      id: `shared-${Date.now()}`,
      name: data.name,
      email: data.contact.includes('@') ? data.contact : '',
      phone: !data.contact.includes('@') ? data.contact : '',
      status: 'pending' as const,
      permissions: data.permission,
      avatarInitials: data.name.slice(0, 2).toUpperCase(),
      invitedAt: 'Vừa xong',
    };

    setVehicles((prev) =>
      prev.map((v) =>
        v.id === selectedVehicle.id
          ? { ...v, sharedUsers: [...(v.sharedUsers || []), newUser] }
          : v
      )
    );
    showToast(`Đã gửi lời mời chia sẻ xe ${selectedVehicle.licensePlate} đến ${data.contact}!`);
  };

  // Revoke user access
  const handleRevokeUser = (userId: string, userName: string) => {
    if (!confirm(`Bạn có chắc muốn thu hồi quyền sử dụng xe của ${userName}?`)) return;
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === selectedVehicle?.id
          ? { ...v, sharedUsers: v.sharedUsers.filter((u) => u.id !== userId) }
          : v
      )
    );
    showToast(`Đã thu hồi quyền sử dụng xe của ${userName}.`);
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
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] transition-colors selection:bg-[var(--primary)] selection:text-[var(--on-primary)]">

      {/* 1. Global Header Navigation */}
      <LotDetailHeader activeTab="vehicles" />

      {/* 2. Interactive Scenario Switcher Bar */}
      <VehicleScenarioBar
        currentScenario={scenario}
        onScenarioChange={handleScenarioChange}
      />

      {/* Main Container */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">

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

        {/* EMPTY STATE VIEW (Scenario 6) */}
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
          /* TWO-COLUMN WORKSPACE (Matching Concept Screen) */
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

                  <button
                    onClick={() => {
                      if (personalVehicles.length >= 10) {
                        alert('Tài khoản đã đạt mức tối đa 10/10 xe (Theo quy định BR-VEH-01).');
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

                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border ${isSelected
                            ? 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--border-accent)]'
                            : 'bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-[var(--border-main)]'
                            }`}>
                            <span className="material-symbols-outlined text-[24px]">
                              {vehicle.type === 'ev' ? 'electric_car' : vehicle.isShared ? 'swap_horiz' : 'directions_car'}
                            </span>
                          </div>

                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold tracking-wider text-sm text-[var(--text-main)] uppercase">
                                {vehicle.licensePlate}
                              </span>
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)]">
                                {vehicle.type === 'ev' ? 'EV' : vehicle.type === 'hybrid' ? 'Hybrid' : 'Xăng'}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--text-muted)] truncate max-w-[180px]">
                              {vehicle.brand} {vehicle.model} • {vehicle.color}
                            </p>
                          </div>
                        </div>

                        {/* Status Pills */}
                        <div className="shrink-0 text-right">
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

                      {/* Sub-details row */}
                      <div className="mt-2.5 pt-2 border-t border-[var(--border-main)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        {isParked ? (
                          <>
                            <span className="flex items-center gap-1 text-[var(--primary)]">
                              <span className="material-symbols-outlined text-[13px]">local_parking</span>
                              <span className="truncate max-w-[170px]">{vehicle.activeParking?.lotName}</span>
                            </span>
                            <span className="font-semibold text-[var(--primary)]">
                              {vehicle.activeParking?.durationFormatted}
                            </span>
                          </>
                        ) : isReserved ? (
                          <>
                            <span className="flex items-center gap-1 text-amber-400">
                              <span className="material-symbols-outlined text-[13px]">event</span>
                              <span>Dự kiến: {vehicle.activeReservation?.scheduledTime}</span>
                            </span>
                            <span className="truncate max-w-[120px]">{vehicle.activeReservation?.lotName}</span>
                          </>
                        ) : vehicle.isShared ? (
                          <>
                            <span>Chủ xe: {vehicle.sharedBy}</span>
                            <span className="text-[var(--primary)] font-semibold">Quyền lái</span>
                          </>
                        ) : (
                          <>
                            <span>Tổng chi phí đỗ:</span>
                            <span className="font-semibold text-[var(--text-main)]">
                              {vehicle.totalSpent.toLocaleString('vi-VN')} ₫
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Quick Telemetry & Battery / e-Mobility Widget */}
              <div className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[var(--primary)] text-[18px]">bolt</span>
                    <span>Hệ sinh thái e-Mobility</span>
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--primary-soft)] text-[var(--primary)] font-bold">
                    DC 60kW
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  Tất cả xe điện được tự động tìm trụ sạc nhanh DC 60kW khả dụng khi vào bãi thuộc hệ thống SPACEIN.
                </p>
              </div>
            </aside>

            {/* RIGHT COLUMN: Vehicle Profile Detail (8 cols) */}
            {selectedVehicle ? (
              <section className="lg:col-span-8 flex flex-col gap-6">

                {/* 1. Header & Profile Identity Card */}
                <div className="bg-[var(--bg-surface)] p-6 rounded-2xl border border-[var(--border-main)] shadow-xs flex flex-col gap-6 relative overflow-hidden">

                  {/* Top Row: Plate Mockup, Model Title, Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">

                      {/* Physical Plate Mockup */}
                      <div className="px-4 py-2 rounded-xl bg-black border-2 border-slate-700 shadow-md flex items-center gap-2.5">
                        <span className="w-2 h-2 rounded-full bg-[var(--primary)] animate-pulse" />
                        <span className="text-base sm:text-lg font-black tracking-widest text-white uppercase font-mono">
                          {selectedVehicle.licensePlate}
                        </span>
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-600" />
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <h1 className="text-xl sm:text-2xl font-black text-[var(--text-main)] tracking-tight">
                            {selectedVehicle.brand} {selectedVehicle.model}
                          </h1>
                          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-[var(--primary-soft)] text-[var(--primary)] border border-[var(--border-accent)]">
                            {selectedVehicle.typeLabel}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)] mt-0.5">
                          {selectedVehicle.isPrimary ? 'Phương tiện chính • ' : ''}
                          Đăng ký ngày {selectedVehicle.registrationDate} • Mã RFID:{' '}
                          <span className="font-mono text-[var(--text-main)] font-semibold">
                            {selectedVehicle.rfidTag}
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setIsEditModalOpen(true)}
                        className="px-3.5 py-2 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-xs font-bold text-[var(--text-main)] transition-all flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">edit</span>
                        <span>Đổi tên gợi nhớ</span>
                      </button>

                      {/* Dropdown More Menu */}
                      <div className="relative">
                        <button
                          onClick={() => setIsMenuOpen(!isMenuOpen)}
                          className="p-2 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[20px]">more_vert</span>
                        </button>

                        {isMenuOpen && (
                          <div className="absolute right-0 mt-2 w-52 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xl p-1.5 z-30 flex flex-col gap-1">
                            <button
                              onClick={() => {
                                setIsMenuOpen(false);
                                alert(`Mã vạch RFID ${selectedVehicle.rfidTag} đã được đồng bộ với camera LPR.`);
                              }}
                              className="w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--bg-surface-2)] text-xs font-medium text-[var(--text-main)] flex items-center gap-2 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[16px] text-[var(--primary)]">qr_code_2</span>
                              <span>Mã vạch ra/vào</span>
                            </button>
                            <button
                              onClick={() => {
                                setIsMenuOpen(false);
                                alert('Đã bật tính năng cảnh báo khi sắp hết thời lượng đặt đỗ.');
                              }}
                              className="w-full text-left px-3 py-2 rounded-xl hover:bg-[var(--bg-surface-2)] text-xs font-medium text-[var(--text-main)] flex items-center gap-2 cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[16px] text-amber-500">notifications_active</span>
                              <span>Cảnh báo đỗ quá giờ</span>
                            </button>

                            {!selectedVehicle.isShared && (
                              <>
                                <div className="h-px bg-[var(--border-main)] my-1" />
                                <button
                                  onClick={() => {
                                    setIsMenuOpen(false);
                                    setIsDeleteModalOpen(true);
                                  }}
                                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-red-500/10 text-xs font-bold text-red-400 flex items-center gap-2 cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[16px]">delete</span>
                                  <span>Xóa xe này</span>
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>


                </div>

                {/* 2. REALTIME ACTIVE PARKING LIVE CARD (When parked) */}
                {selectedVehicle.activeParking && (
                  <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-accent)] shadow-[0_0_24px_-4px_rgba(16,185,129,0.25)] flex flex-col gap-5 relative overflow-hidden">
                    <div className="absolute -right-8 -top-8 w-40 h-40 rounded-full bg-[var(--primary)]/10 blur-3xl pointer-events-none" />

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
                    <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-[10px] font-bold">
                      UNIMPLEMENTED
                    </span>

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
                                  {user.email || user.phone} • {user.permissions}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {user.status === 'pending' && (
                                <button
                                  onClick={() => showToast(`Đã gửi lại lời mời tới ${user.name}`)}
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

                {/* 4. LỊCH SỬ ĐỖ GẦN NHẤT (LC-05, BR-PAY) */}
                <div className="p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-xs flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-[var(--text-main)]">
                      Lịch sử đỗ gần nhất
                    </h3>

                    <button
                      onClick={() => navigate('/profile')}
                      className="text-xs font-bold text-[var(--primary)] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>Xem tất cả biên lai</span>
                      <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                    </button>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 text-[10px] font-bold">
                    UNIMPLEMENTED
                  </span>
                  <div className="flex flex-col gap-2.5">
                    {selectedVehicle.parkingHistory.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)] py-3 text-center">
                        Chưa có lượt đỗ nào được ghi nhận cho xe này.
                      </p>
                    ) : (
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
                                onClick={() => alert(`Đang mở hóa đơn điện tử VAT cho giao dịch ${item.id}`)}
                                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-3)] transition-colors cursor-pointer"
                                title="Xem hóa đơn VAT"
                              >
                                <span className="material-symbols-outlined text-[18px]">receipt_long</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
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
      </main>

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-accent)] shadow-2xl text-xs font-bold text-[var(--text-main)] flex items-center gap-2 animate-in slide-in-from-bottom-4">
          <span className="material-symbols-outlined text-[var(--primary)] text-[18px]">check_circle</span>
          <span>{toastMessage}</span>
        </div>
      )}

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
      />
    </div>
  );
};

export default VehiclesPage;
