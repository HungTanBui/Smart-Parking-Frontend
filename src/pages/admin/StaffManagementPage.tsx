import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Users,
  Search,
  AlertCircle,
  RefreshCw,
  UserCheck,
  X,
  Pencil,
  UserPlus,
  History,
  ChevronDown,
  UserX,
} from 'lucide-react';
import { toast } from 'sonner';
import AdminHeader from '@/components/admin/AdminHeader';
import { Pagination } from '@/components/admin/AdminUi';
import StaffTransferModal, { StaffTransferModalLotItem } from '@/components/admin/StaffTransferModal';
import CreateStaffModal from '@/components/admin/CreateStaffModal';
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
const formatAssignmentDate = (dateString?: string | null): string | null => {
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
  const [lots, setLots] = useState<StaffTransferModalLotItem[]>([]);
  const [historyAssignments, setHistoryAssignments] = useState<StaffAssignmentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Search & Filter (Active Staff)
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedLotFilter, setSelectedLotFilter] = useState<string>('all');

  // Pagination (6 staff members per page)
  const PAGE_SIZE = 6;
  const [currentPage, setCurrentPage] = useState(1);

  // Reset to first page when filtering or searching
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedLotFilter]);

  // Search, Filter & Pagination (History)
  const [historySearchTerm, setHistorySearchTerm] = useState('');
  const [historyLotFilter, setHistoryLotFilter] = useState<string>('all');
  const [historySortOrder, setHistorySortOrder] = useState<'latest' | 'earliest'>('latest');
  const [historyPage, setHistoryPage] = useState(1);
  const HISTORY_PAGE_SIZE = 6;

  // Modal state
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isCreateStaffModalOpen, setIsCreateStaffModalOpen] = useState(false);
  const [selectedStaffForModal, setSelectedStaffForModal] = useState<string | undefined>(undefined);

  // Load all staff, active assignments, and parking lots
  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [staffRes, assignRes, historyRes, lotsRes] = await Promise.allSettled([
        userService.getStaffUsers({ pageSize: 500 }),
        staffAssignmentService.getAssignments({ activeOnly: true }),
        staffAssignmentService.getAssignments({ activeOnly: false }),
        ParkingLotService.getParkingLots(),
      ]);

      if (staffRes.status === 'fulfilled' && staffRes.value) {
        const rawData = staffRes.value.data;
        const staffList: StaffUserItem[] = Array.isArray(rawData)
          ? rawData
          : Array.isArray((rawData as any)?.items)
          ? (rawData as any).items
          : Array.isArray(staffRes.value)
          ? (staffRes.value as any)
          : [];
        setStaffUsers(staffList);
      } else {
        setStaffUsers([]);
      }

      if (assignRes.status === 'fulfilled' && assignRes.value) {
        const rawAssign = assignRes.value.data;
        const assignList: StaffAssignmentItem[] = Array.isArray(rawAssign)
          ? rawAssign
          : Array.isArray((rawAssign as any)?.items)
          ? (rawAssign as any).items
          : Array.isArray(assignRes.value)
          ? (assignRes.value as any)
          : [];
        setAssignments(assignList);
      } else {
        setAssignments([]);
      }

      if (historyRes.status === 'fulfilled' && historyRes.value) {
        const rawHistory = historyRes.value.data;
        const histList: StaffAssignmentItem[] = Array.isArray(rawHistory)
          ? rawHistory
          : Array.isArray((rawHistory as any)?.items)
          ? (rawHistory as any).items
          : Array.isArray(historyRes.value)
          ? (historyRes.value as any)
          : [];
        setHistoryAssignments(histList);
      } else {
        setHistoryAssignments([]);
      }

      if (lotsRes.status === 'fulfilled' && lotsRes.value) {
        const lotItems = lotsRes.value.items || [];
        setLots(
          lotItems.map((l) => ({
            id: l.id,
            name: l.name,
            code: l.code,
            address: l.address,
            totalCapacity: l.slots?.total ?? l.totalCapacity,
            status: l.status,
          }))
        );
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
    const safeAssignments = Array.isArray(assignments) ? assignments : [];
    safeAssignments.forEach((a) => {
      map.set(a.staffUserId.toLowerCase(), a);
    });
    return map;
  }, [assignments]);

  // Lookup map: staffUserId -> StaffUserItem
  const staffMap = useMemo(() => {
    const map = new Map<string, StaffUserItem>();
    const safeUsers = Array.isArray(staffUsers) ? staffUsers : [];
    safeUsers.forEach((u) => {
      map.set(u.userId.toLowerCase(), u);
    });
    return map;
  }, [staffUsers]);

  // Filtered assignment history
  const filteredHistory = useMemo(() => {
    const safeHistory = Array.isArray(historyAssignments) ? historyAssignments : [];
    const list = safeHistory.filter((item) => {
      // Filter lot
      if (historyLotFilter !== 'all' && item.parkingLotId !== historyLotFilter) {
        return false;
      }

      // Filter search term (staff name, staff email, lot name, note)
      if (historySearchTerm.trim()) {
        const term = historySearchTerm.toLowerCase();
        const staff = staffMap.get(item.staffUserId.toLowerCase());
        const matchName = staff?.fullName.toLowerCase().includes(term);
        const matchEmail = staff?.email.toLowerCase().includes(term);
        const matchLot = (item.lotName || '').toLowerCase().includes(term);
        const matchNote = (item.note || '').toLowerCase().includes(term);
        return matchName || matchEmail || matchLot || matchNote;
      }

      return true;
    });

    list.sort((a, b) => {
      const timeA = a.assignedFrom ? new Date(a.assignedFrom).getTime() : 0;
      const timeB = b.assignedFrom ? new Date(b.assignedFrom).getTime() : 0;
      return historySortOrder === 'earliest' ? timeA - timeB : timeB - timeA;
    });

    return list;
  }, [historyAssignments, historyLotFilter, historySearchTerm, historySortOrder, staffMap]);

  // Reset history pagination when filter changes
  useEffect(() => {
    setHistoryPage(1);
  }, [historySearchTerm, historyLotFilter, historySortOrder]);

  const totalHistoryPages = Math.ceil(filteredHistory.length / HISTORY_PAGE_SIZE) || 1;
  const paginatedHistory = useMemo(() => {
    const start = (historyPage - 1) * HISTORY_PAGE_SIZE;
    return filteredHistory.slice(start, start + HISTORY_PAGE_SIZE);
  }, [filteredHistory, historyPage]);


  // Statistics
  const safeStaffUsers = Array.isArray(staffUsers) ? staffUsers : [];
  const totalStaff = safeStaffUsers.length;
  const assignedCount = safeStaffUsers.filter((s) => assignmentMap.has(s.userId.toLowerCase())).length;
  const unassignedCount = totalStaff - assignedCount;

  // Filtered staff list
  const filteredStaff = useMemo(() => {
    const safeList = Array.isArray(staffUsers) ? staffUsers : [];
    return safeList.filter((staff) => {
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

  // Client-side pagination calculations
  const totalStaffCount = filteredStaff.length;
  const totalPages = Math.max(1, Math.ceil(totalStaffCount / PAGE_SIZE));
  const pagedStaff = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredStaff.slice(start, start + PAGE_SIZE);
  }, [filteredStaff, currentPage]);

  // Open modal with preselected staff
  const handleOpenAssignModal = (staffUserId: string) => {
    setSelectedStaffForModal(staffUserId);
    setIsTransferModalOpen(true);
  };

  // Revoke/unassign staff member from parking lot
  const handleUnassignStaff = async (assignment: StaffAssignmentItem, staffName: string) => {
    if (!window.confirm(`Bạn có chắc chắn muốn hủy phân bãi nhân viên "${staffName}" khỏi "${assignment.lotName}"?`)) {
      return;
    }
    try {
      const res = await staffAssignmentService.revokeAssignment(assignment.id, 'Hủy phân bãi');
      if (res.success) {
        toast.success(`Đã hủy phân bãi cho nhân viên ${staffName}!`);
        loadData();
      } else {
        toast.error(res.message || 'Không thể hủy phân bãi.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Có lỗi xảy ra khi hủy phân bãi.');
    }
  };

  const isFiltering = searchTerm.trim().length > 0 || selectedLotFilter !== 'all';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif]">
      {/* 1. Header Navigation */}
      <AdminHeader activeTab="staff" />

      {/* 2. Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 sm:p-6 lg:p-8 flex flex-col gap-6">
        {/* Title Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">

            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-main)]">
                Quản lý Nhân sự
              </h1>

            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsCreateStaffModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] hover:brightness-110 font-bold text-xs sm:text-sm shadow-xs transition-all cursor-pointer self-start sm:self-auto"
          >
            <UserPlus size={16} />
            <span>Thêm nhân viên</span>
          </button>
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
            <div className="relative inline-block">
              <select
                aria-label="Lọc theo bãi xe"
                value={selectedLotFilter}
                onChange={(e) => setSelectedLotFilter(e.target.value)}
                className="appearance-none pl-3.5 pr-8 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--primary)]/50 focus:border-[var(--primary)] text-xs font-semibold text-[var(--text-main)] shadow-2xs transition-all cursor-pointer outline-none"
              >
                <option value="all">Tất cả bãi xe</option>
                {lots.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
                <option value="unassigned">Chưa phân bãi</option>
              </select>
              <ChevronDown
                size={14}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[var(--text-muted)]"
              />
            </div>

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
        <div data-testid="staff-table" className="flex-1 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs overflow-hidden flex flex-col justify-between min-h-[480px]">
          {isLoading ? (
            <div className="p-16 text-center flex-1 flex flex-col items-center justify-center gap-3">
              <RefreshCw size={24} className="animate-spin text-[var(--primary)]" />
              <span className="text-xs text-[var(--text-muted)]">Đang tải danh sách nhân sự...</span>
            </div>
          ) : filteredStaff.length === 0 ? (
            <div className="p-16 text-center flex-1 flex flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
              <Users size={32} className="opacity-40" />
              <span className="text-sm font-semibold">Không tìm thấy nhân viên nào phù hợp.</span>
              <span className="text-xs">Vui lòng thay đổi từ khóa tìm kiếm hoặc bộ lọc bãi xe.</span>
            </div>
          ) : (
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)]/40 text-[var(--text-muted)] font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3.5 px-5">Nhân viên</th>
                    <th className="py-3.5 px-5">Số điện thoại</th>
                    <th className="py-3.5 px-5">Bãi làm việc</th>
                    <th className="py-3.5 px-5">Thay đổi gần nhất</th>
                    <th className="py-3.5 px-5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-main)]">
                  {pagedStaff.map((staff) => {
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

                        {/* 3. Bãi làm việc: Chỉ hiển thị chữ tên bãi hoặc Chưa phân bãi */}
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

                        {/* 5. Thao tác: Phân bãi (xanh lá) nếu chưa phân, Hủy phân bãi (đỏ) nếu đã phân (Synced width: w-32) */}
                        <td className="py-4 px-5 text-right whitespace-nowrap">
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
          )}

          {/* Table Pagination Footer */}
          {!isLoading && filteredStaff.length > 0 && (
            <Pagination
              page={currentPage}
              totalPages={totalPages}
              totalCount={totalStaffCount}
              pageSize={PAGE_SIZE}
              unitLabel="nhân sự"
              onChange={setCurrentPage}
            />
          )}
        </div>

        {/* 6. Lịch sử phân bãi trực (Staff Assignment History) */}
        <section className="flex flex-col gap-4 pt-4 mt-2 border-t border-[var(--border-main)]" aria-labelledby="assignment-history-title">
          {/* Header & Subtitle */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">

              <div>
                <h2 id="assignment-history-title" className="text-base sm:text-lg font-bold tracking-tight text-[var(--text-main)]">
                  Lịch sử phân bãi trực
                </h2>

              </div>
            </div>

            <div className="text-xs text-[var(--text-muted)] font-medium">
              Tổng số lượt phân công:{' '}
              <span className="font-bold text-[var(--text-main)]">{filteredHistory.length}</span>
            </div>
          </div>

          {/* Thanh lọc cho Lịch sử */}
          <div className="p-3.5 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--text-muted)] pointer-events-none" />
              <input
                type="text"
                placeholder="Tìm theo nhân viên, bãi xe, ghi chú..."
                value={historySearchTerm}
                onChange={(e) => setHistorySearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)] transition-all font-medium"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* Filter by Lot */}
              <select
                aria-label="Lọc theo bãi xe"
                value={historyLotFilter}
                onChange={(e) => setHistoryLotFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] font-medium cursor-pointer"
              >
                <option value="all">Tất cả bãi xe</option>
                {lots.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>

              {/* Sort by Date: Trễ nhất / Sớm nhất */}
              <select
                aria-label="Sắp xếp thời gian phân bãi"
                value={historySortOrder}
                onChange={(e) => setHistorySortOrder(e.target.value as 'latest' | 'earliest')}
                className="px-3 py-1.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--primary)] font-medium cursor-pointer"
              >
                <option value="latest">Trễ nhất</option>
                <option value="earliest">Sớm nhất</option>
              </select>

              {/* Clear filter button */}
              {(historySearchTerm || historyLotFilter !== 'all' || historySortOrder !== 'latest') && (
                <button
                  type="button"
                  onClick={() => {
                    setHistorySearchTerm('');
                    setHistoryLotFilter('all');
                    setHistorySortOrder('latest');
                  }}
                  className="px-2.5 py-1.5 rounded-xl text-xs text-[var(--primary)] hover:bg-[var(--primary-soft)] font-semibold transition-colors cursor-pointer flex items-center gap-1"
                  title="Xóa bộ lọc lịch sử"
                >
                  <X size={13} />
                  <span>Xóa lọc</span>
                </button>
              )}
            </div>
          </div>

          {/* Bảng Lịch sử */}
          {isLoading ? (
            <div className="p-12 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center justify-center gap-3">
              <RefreshCw size={20} className="animate-spin text-[var(--primary)]" />
              <span className="text-xs text-[var(--text-muted)]">Đang tải lịch sử phân bãi...</span>
            </div>
          ) : paginatedHistory.length === 0 ? (
            <div className="p-12 rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
              <History size={28} className="opacity-40" />
              <span className="text-sm font-semibold">Không có bản ghi lịch sử phân bãi nào</span>
              <span className="text-xs">
                {historySearchTerm || historyLotFilter !== 'all' || historySortOrder !== 'latest'
                  ? 'Thử thay đổi điều kiện tìm kiếm hoặc bộ lọc.'
                  : 'Lịch sử chỉ định nhân viên vào bãi trực sẽ hiển thị tại đây.'}
              </span>
            </div>
          ) : (
            <div data-testid="history-table" className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] font-bold uppercase tracking-wider">
                      <th className="py-3 px-5">Nhân viên</th>
                      <th className="py-3 px-5">Bãi đỗ xe</th>
                      <th className="py-3 px-5">Bắt đầu trực</th>
                      <th className="py-3 px-5">Kết thúc trực</th>
                      <th className="py-3 px-5">Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-main)]">
                    {paginatedHistory.map((item) => {
                      const staff = staffMap.get(item.staffUserId.toLowerCase());
                      const assignedByStaff = item.assignedBy ? staffMap.get(item.assignedBy.toLowerCase()) : null;
                      const fromDate = formatAssignmentDate(item.assignedFrom);
                      const toDate = formatAssignmentDate(item.assignedTo);

                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-[var(--bg-surface-hover)] transition-colors"
                        >
                          {/* 1. Nhân viên */}
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden border border-[var(--border-main)]">
                                {staff?.avatarUrl ? (
                                  <img
                                    src={staff.avatarUrl}
                                    alt={staff.fullName}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  (staff?.fullName || 'NV').slice(0, 2).toUpperCase()
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="font-semibold text-xs text-[var(--text-main)] truncate">
                                  {staff?.fullName || item.staffUserId.slice(0, 8)}
                                </div>
                                <div className="text-[11px] text-[var(--text-muted)] truncate">
                                  {staff?.email || '--'}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* 2. Bãi đỗ xe (không hiển thị lot-code) */}
                          <td className="py-3.5 px-5">
                            <span className="font-medium text-xs text-[var(--text-main)]">
                              {item.lotName || 'Bãi đỗ xe'}
                            </span>
                          </td>

                          {/* 3. Bắt đầu trực */}
                          <td className="py-3.5 px-5">
                            <span className="font-medium text-xs text-[var(--text-main)]">
                              {fromDate || '--'}
                            </span>
                          </td>

                          {/* 4. Kết thúc trực */}
                          <td className="py-3.5 px-5">
                            {item.isActive ? (
                              <span className="inline-flex items-center text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                Hiện tại
                              </span>
                            ) : (
                              <span className="text-xs text-[var(--text-muted)] font-medium">
                                {toDate || '--'}
                              </span>
                            )}
                          </td>

                          {/* 5. Ghi chú */}
                          <td className="py-3.5 px-5 max-w-[200px]">
                            <span className="text-xs text-[var(--text-muted)] truncate block" title={item.note || ''}>
                              {item.note || '--'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Phân trang lịch sử */}
              <Pagination
                page={historyPage}
                totalPages={totalHistoryPages}
                totalCount={filteredHistory.length}
                pageSize={HISTORY_PAGE_SIZE}
                unitLabel="lượt phân bãi"
                onChange={setHistoryPage}
              />
            </div>
          )}
        </section>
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

      {/* 7. Create Staff Modal */}
      <CreateStaffModal
        isOpen={isCreateStaffModalOpen}
        onClose={() => setIsCreateStaffModalOpen(false)}
        lots={lots}
        onSuccess={loadData}
      />
    </div>
  );
};

export default StaffManagementPage;
