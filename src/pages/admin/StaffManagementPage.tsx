import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Users,
  Search,
  AlertCircle,
  RefreshCw,
  UserCheck,
  X,
  Pencil,
} from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import StaffTransferModal from '@/components/admin/StaffTransferModal';
import { userService, StaffUserItem } from '@/services/api/user.service';
import {
  staffAssignmentService,
  StaffAssignmentItem,
} from '@/services/api/staff-assignment.service';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { SignalRService } from '@/services/realtime/signalr.service';

/**
 * Helper to format ISO date string to Vietnamese dd/MM/yyyy HH:mm
 */
const formatAssignmentDate = (dateString?: string): string | null => {
  if (!dateString) return null;
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return null;
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  const day = pad(d.getDate());
  const month = pad(d.getMonth() + 1);
  const year = d.getFullYear();
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  return `${day}/${month}/${year} ${hours}:${minutes}`;
};

export const StaffManagementPage: React.FC = () => {
  const [staffUsers, setStaffUsers] = useState<StaffUserItem[]>([]);
  const [assignments, setAssignments] = useState<StaffAssignmentItem[]>([]);
  const [lots, setLots] = useState<Array<{ id: string; name: string; code?: string }>>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Search & Filter
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLotFilter, setSelectedLotFilter] = useState<string>('all');

  // Modal state
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [selectedStaffForModal, setSelectedStaffForModal] = useState<string | undefined>(undefined);

  // Load all staff, active assignments, and parking lots
  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [staffRes, assignRes, lotsRes] = await Promise.allSettled([
        userService.getStaffUsers(),
        staffAssignmentService.getAssignments({ activeOnly: true }),
        ParkingLotService.getParkingLots(),
      ]);

      if (staffRes.status === 'fulfilled' && staffRes.value.data) {
        setStaffUsers(staffRes.value.data);
      } else {
        setStaffUsers([]);
      }

      if (assignRes.status === 'fulfilled' && assignRes.value.data) {
        setAssignments(assignRes.value.data);
      } else {
        setAssignments([]);
      }

      if (lotsRes.status === 'fulfilled' && lotsRes.value) {
        const lotItems = lotsRes.value.items || [];
        setLots(lotItems.map((l) => ({ id: l.id, name: l.name, code: l.code })));
      } else {
        setLots([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();

    // SignalR real-time event listener when assignments change
    const unsub = SignalRService.onStaffAssignmentChanged(() => {
      loadData();
    });

    return () => {
      unsub();
    };
  }, [loadData]);

  // Map staffUserId -> active StaffAssignment
  const assignmentMap = useMemo(() => {
    const map = new Map<string, StaffAssignmentItem>();
    assignments.forEach((a) => {
      map.set(a.staffUserId.toLowerCase(), a);
    });
    return map;
  }, [assignments]);


  // Statistics
  const totalStaff = staffUsers.length;
  const assignedCount = staffUsers.filter((s) => assignmentMap.has(s.userId.toLowerCase())).length;
  const unassignedCount = totalStaff - assignedCount;

  // Filtered staff list
  const filteredStaff = useMemo(() => {
    return staffUsers.filter((staff) => {
      const assignment = assignmentMap.get(staff.userId.toLowerCase());
      const hasAssignment = !!assignment;

      // Filter by lot or unassigned
      if (selectedLotFilter !== 'all') {
        if (selectedLotFilter === 'unassigned') {
          if (hasAssignment) return false;
        } else if (assignment?.parkingLotId !== selectedLotFilter) {
          return false;
        }
      }

      // Search term (name, email, phone, lot name, lot code)
      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchName = staff.fullName.toLowerCase().includes(term);
        const matchEmail = staff.email.toLowerCase().includes(term);
        const matchPhone = (staff.phoneNumber || '').toLowerCase().includes(term);
        const matchLot = (assignment?.lotName || '').toLowerCase().includes(term);
        const matchCode = (assignment?.lotCode || '').toLowerCase().includes(term);
        return matchName || matchEmail || matchPhone || matchLot || matchCode;
      }

      return true;
    });
  }, [staffUsers, assignmentMap, selectedLotFilter, searchTerm]);

  // Open modal with preselected staff
  const handleOpenAssignModal = (staffUserId: string) => {
    setSelectedStaffForModal(staffUserId);
    setIsTransferModalOpen(true);
  };

  const isFiltering = searchTerm.trim().length > 0 || selectedLotFilter !== 'all';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif]">
      {/* 1. Header Navigation */}
      <AdminHeader activeTab="staff" />

      {/* 2. Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-6">
        {/* Title Bar (Gọn gàng, không nút thừa) */}
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center">
              <Users size={20} />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-main)]">
                Quản lý Nhân sự
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
                Danh sách nhân viên vận hành và phân công trực bãi đỗ xe thời gian thực.
              </p>
            </div>
          </div>
        </div>

        {/* 3. Dải Thống kê 3 chỉ số (Compact Summary Strip) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)] font-medium">
              <span>Tổng số nhân sự</span>
              <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center">
                <Users size={15} />
              </div>
            </div>
            <div className="mt-3">
              <span className="text-2xl sm:text-3xl font-extrabold text-[var(--text-main)]">
                {totalStaff}
              </span>
              <span className="text-xs text-[var(--text-muted)] ml-1.5">nhân viên vận hành</span>
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)] font-medium">
              <span>Đang làm việc tại bãi</span>
              <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                <UserCheck size={15} />
              </div>
            </div>
            <div className="mt-3">
              <span className="text-2xl sm:text-3xl font-extrabold text-emerald-500">
                {assignedCount}
              </span>
              <span className="text-xs text-[var(--text-muted)] ml-1.5">đã phân công bãi</span>
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)] font-medium">
              <span>Chưa phân bãi</span>
              <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center">
                <AlertCircle size={15} />
              </div>
            </div>
            <div className="mt-3">
              <span className="text-2xl sm:text-3xl font-extrabold text-amber-500">
                {unassignedCount}
              </span>
              <span className="text-xs text-[var(--text-muted)] ml-1.5">chờ phân bãi</span>
            </div>
          </div>
        </div>

        {/* 4. Thanh Công cụ: Ô Tìm kiếm + Bộ lọc theo Bãi xe */}
        <div className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--text-muted)] pointer-events-none" />
            <input
              type="text"
              placeholder="Tìm theo họ tên nhân viên, email, số điện thoại hoặc tên bãi..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)] transition-all font-medium"
            />
          </div>

          <div className="flex items-center gap-2.5">
            {/* Filter by Lot Dropdown */}
            <select
              value={selectedLotFilter}
              onChange={(e) => setSelectedLotFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] font-medium cursor-pointer"
            >
              <option value="all">Tất cả bãi xe</option>
              {lots.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
              <option value="unassigned">Chưa phân bãi</option>
            </select>

            {/* Clear filter button */}
            {isFiltering && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setSelectedLotFilter('all');
                }}
                className="px-2.5 py-2 rounded-xl text-xs text-[var(--primary)] hover:bg-[var(--primary-soft)] font-semibold transition-colors cursor-pointer flex items-center gap-1"
                title="Xóa bộ lọc"
              >
                <X size={13} />
                <span>Xóa lọc</span>
              </button>
            )}
          </div>
        </div>

        {/* 5. Bảng Danh sách Nhân viên (Data Table) */}
        {isLoading ? (
          <div className="p-16 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-[var(--primary)]" />
            <span className="text-xs text-[var(--text-muted)]">Đang tải danh sách nhân sự...</span>
          </div>
        ) : filteredStaff.length === 0 ? (
          <div className="p-16 rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
            <Users size={32} className="opacity-40" />
            <span className="text-sm font-semibold">Không tìm thấy nhân viên nào phù hợp.</span>
            <span className="text-xs">Vui lòng thay đổi từ khóa tìm kiếm hoặc bộ lọc bãi xe.</span>
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-bold uppercase tracking-wider">
                    <th className="py-3.5 px-5">Nhân viên</th>
                    <th className="py-3.5 px-5">Số điện thoại</th>
                    <th className="py-3.5 px-5">Bãi làm việc</th>
                    <th className="py-3.5 px-5">Thay đổi gần nhất</th>
                    <th className="py-3.5 px-5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-main)]">
                  {filteredStaff.map((staff) => {
                    const assignment = assignmentMap.get(staff.userId.toLowerCase());
                    const isAssigned = !!assignment;
                    const formattedDate = formatAssignmentDate(assignment?.assignedFrom);

                    return (
                      <tr
                        key={staff.userId}
                        className="hover:bg-[var(--bg-surface-hover)] transition-colors"
                      >
                        {/* 1. Nhân viên: Avatar tròn + Họ tên đậm + Email muted bên dưới */}
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden border border-[var(--border-main)]">
                              {staff.avatarUrl ? (
                                <img
                                  src={staff.avatarUrl}
                                  alt={staff.fullName}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                staff.fullName.slice(0, 2).toUpperCase()
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-sm text-[var(--text-main)] truncate">
                                {staff.fullName}
                              </div>
                              <div className="text-xs text-[var(--text-muted)] truncate">
                                {staff.email}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* 2. Số điện thoại: Be Vietnam Pro font-medium */}
                        <td className="py-4 px-5">
                          <span className="font-medium text-xs text-[var(--text-main)]">
                            {staff.phoneNumber || '--'}
                          </span>
                        </td>

                        {/* 3. Bãi làm việc: Chữ bình thường, không hiện lot-id */}
                        <td className="py-4 px-5">
                          {isAssigned ? (
                            <span className="font-medium text-xs text-[var(--text-main)]">
                              {assignment.lotName || 'Bãi đỗ xe'}
                            </span>
                          ) : (
                            <span className="text-xs text-[var(--text-muted)]">
                              Chưa phân bãi
                            </span>
                          )}
                        </td>

                        {/* 4. Thay đổi gần nhất */}
                        <td className="py-4 px-5">
                          {isAssigned && formattedDate ? (
                            <span className="text-xs text-[var(--text-main)] font-medium">
                              {formattedDate}
                            </span>
                          ) : (
                            <span className="text-[var(--text-muted)] text-xs">--</span>
                          )}
                        </td>

                        {/* 5. Thao tác: Nút Chỉnh sửa (admin vào phân bãi hoặc cập nhật thông tin) */}
                        <td className="py-4 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => handleOpenAssignModal(staff.userId)}
                            className="p-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors inline-flex items-center justify-center cursor-pointer shadow-xs"
                            title="Chỉnh sửa"
                            aria-label="Chỉnh sửa"
                          >
                            <Pencil size={15} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* 6. Staff Transfer / Assignment Modal */}
      <StaffTransferModal
        isOpen={isTransferModalOpen}
        onClose={() => {
          setIsTransferModalOpen(false);
          setSelectedStaffForModal(undefined);
        }}
        lots={lots}
        initialStaffUserId={selectedStaffForModal}
        staffList={staffUsers}
        assignments={assignments}
        onSuccess={loadData}
      />
    </div>
  );
};

export default StaffManagementPage;
