import React, { useState, useEffect, useCallback } from 'react';
import { Navigate } from 'react-router-dom';
import {
  Users,
  UserPlus,
  ShieldCheck,
  UserCheck,
  UserX,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  RefreshCw,
  Mail,
  Phone,
  Calendar,
  Eye,
  Shield,
  Check,
  Lock,
  Trash2,
  User as UserIcon,
  ArrowRightLeft,
} from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import {
  ManagedUser,
  ManagedUserRole,
  CreateUserDto,
  UserManagementStats,
  MANAGED_ROLES,
  DEFAULT_USER_PAGE_SIZE,
} from '@/domain/entities/user-management.entity';
import { UserManagementService } from '@/services/api/user-management.service';
import { useUserStore, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';

const getInitials = (name?: string): string => {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const getRoleBadgeConfig = (role: ManagedUserRole) => {
  switch (role) {
    case 'admin':
      return {
        label: 'Admin',
        title: 'Quản trị viên',
        pill: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
        dot: 'bg-emerald-500',
      };
    case 'manager':
      return {
        label: 'Manager',
        title: 'Quản lý',
        pill: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
        dot: 'bg-blue-400',
      };
    case 'staff':
      return {
        label: 'Staff',
        title: 'Nhân viên',
        pill: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
        dot: 'bg-amber-400',
      };
    case 'user':
    default:
      return {
        label: 'User',
        title: 'Khách hàng',
        pill: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
        dot: 'bg-slate-400',
      };
  }
};

export const UserManagementPage: React.FC = () => {
  // Subscribe to user store so UI updates if profile loads asynchronously
  const { isLoggedIn, role: storeRole, accessToken } = useUserStore();
  const effectiveRole = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : storeRole;
  const isUnauthorizedLoggedIn = isLoggedIn && effectiveRole !== 'admin';

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [stats, setStats] = useState<UserManagementStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<'all' | ManagedUserRole>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Pagination state (7 users per page)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const pageSize = DEFAULT_USER_PAGE_SIZE;

  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedUserForDetail, setSelectedUserForDetail] = useState<ManagedUser | null>(null);
  const [selectedUserForRoleModal, setSelectedUserForRoleModal] = useState<ManagedUser | null>(null);
  const [activeDropdownUserId, setActiveDropdownUserId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Form state for creating user
  const [formData, setFormData] = useState<CreateUserDto>({
    fullName: '',
    email: '',
    phoneNumber: '',
    password: '',
    role: 'user',
    isActive: true,
  });

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  const isCurrentUser = useCallback((user: ManagedUser): boolean => {
    return UserManagementService.isCurrentLoggedInUser(user);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [pagedResult, statsData] = await Promise.all([
        UserManagementService.getUsers({
          search: searchQuery,
          role: selectedRoleFilter,
          status: selectedStatusFilter,
          page: currentPage,
          pageSize,
        }),
        UserManagementService.getStats(),
      ]);
      setUsers(pagedResult.items);
      setTotalCount(pagedResult.totalCount);
      setTotalPages(Math.max(1, pagedResult.totalPages));
      if (pagedResult.page !== currentPage && pagedResult.totalPages > 0) {
        setCurrentPage(pagedResult.page);
      }
      setStats(statsData);
    } catch (e: any) {
      console.error('Lỗi khi tải danh sách người dùng:', e);
      setUsers([]);
      setTotalCount(0);
      setTotalPages(1);
      setStats(null);
      showToast(e?.message || 'Không thể tải danh sách tài khoản từ máy chủ', 'error');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, selectedRoleFilter, selectedStatusFilter, currentPage, pageSize]);

  useEffect(() => {
    if (!isUnauthorizedLoggedIn) {
      loadData();
    }
  }, [loadData, isUnauthorizedLoggedIn]);

  // Click outside listener for role dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.role-dropdown-container')) {
        setActiveDropdownUserId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setCurrentPage(1);
  };

  const handleRoleFilterChange = (role: 'all' | ManagedUserRole) => {
    setSelectedRoleFilter(role);
    setCurrentPage(1);
  };

  const handleStatusFilterChange = (status: 'all' | 'active' | 'inactive') => {
    setSelectedStatusFilter(status);
    setCurrentPage(1);
  };

  const handleViewUserDetail = async (user: ManagedUser) => {
    try {
      const fresh = await UserManagementService.getUserById(user.id);
      setSelectedUserForDetail(fresh);
    } catch (e: any) {
      showToast(e?.message || 'Không thể tải chi tiết tài khoản từ máy chủ', 'error');
    }
  };

  const handleRoleChange = async (user: ManagedUser, newRole: ManagedUserRole) => {
    if (user.role === newRole) {
      setActiveDropdownUserId(null);
      return;
    }

    if (isCurrentUser(user) && newRole !== 'admin') {
      setActiveDropdownUserId(null);
      showToast('Không thể tự hạ quyền của tài khoản Admin đang đăng nhập!', 'error');
      return;
    }

    try {
      const updated = await UserManagementService.updateUserRole(user.id, newRole);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
      if (selectedUserForDetail && selectedUserForDetail.id === user.id) {
        setSelectedUserForDetail(updated);
      }
      const newStats = await UserManagementService.getStats();
      setStats(newStats);
      setActiveDropdownUserId(null);
      showToast(`Đã chuyển vai trò của "${user.fullName}" thành ${getRoleBadgeConfig(newRole).title}`);
    } catch (e: any) {
      console.error(e);
      showToast(e?.message || 'Có lỗi xảy ra khi đổi vai trò', 'error');
    }
  };

  const handleToggleStatus = async (user: ManagedUser) => {
    // Safeguard: Admin cannot deactivate their currently using account
    const isSelf = isCurrentUser(user);

    if (isSelf) {
      showToast('Không thể vô hiệu hóa tài khoản của chính bạn!', 'error');
      return;
    }

    try {
      const targetStatus = !user.isActive;
      const updated = await UserManagementService.toggleUserStatus(user.id, targetStatus);
      setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
      if (selectedUserForDetail && selectedUserForDetail.id === user.id) {
        setSelectedUserForDetail(updated);
      }
      const newStats = await UserManagementService.getStats();
      setStats(newStats);
      showToast(
        targetStatus
          ? `Đã kích hoạt tài khoản "${user.fullName}"`
          : `Đã vô hiệu hóa tài khoản "${user.fullName}"`
      );
    } catch (e: any) {
      console.error(e);
      showToast(e?.message || 'Có lỗi xảy ra khi thay đổi trạng thái', 'error');
    }
  };

  const handleDeleteUser = async (user: ManagedUser) => {
    if (isCurrentUser(user)) {
      showToast('Không thể xóa tài khoản bạn đang trực tiếp đăng nhập!', 'error');
      return;
    }

    setIsDeleting(true);
    try {
      await UserManagementService.deleteUser(user.id);
      if (selectedUserForDetail && selectedUserForDetail.id === user.id) {
        setSelectedUserForDetail(null);
      }
      await loadData();
      showToast(`Đã xóa tài khoản "${user.fullName}" thành công`);
    } catch (e: any) {
      console.error(e);
      showToast(e?.message || 'Không thể xóa tài khoản người dùng', 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.fullName.trim() || !formData.email.trim()) {
      showToast('Vui lòng điền đầy đủ họ tên và email', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      await UserManagementService.createUser(formData);
      setIsCreateModalOpen(false);
      const createdName = formData.fullName;
      const createdRole = formData.role;
      setFormData({
        fullName: '',
        email: '',
        phoneNumber: '',
        password: '',
        role: 'user',
        isActive: true,
      });
      setCurrentPage(1);
      await loadData();
      showToast(`Đã tạo thành công tài khoản "${createdName}" (${getRoleBadgeConfig(createdRole).title})`);
    } catch (e: any) {
      console.error(e);
      showToast(e?.message || 'Lỗi khi tạo tài khoản mới', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Compute display range for current page
  const startItemIndex = totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItemIndex = Math.min(currentPage * pageSize, totalCount);

  // Generate page numbers to display
  const pageNumbers = Array.from({ length: totalPages }, (_, idx) => idx + 1);

  if (isUnauthorizedLoggedIn) {
    return <Navigate to={homePathForRole(effectiveRole)} replace />;
  }

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] flex flex-col transition-colors">
      <AdminHeader activeTab="users" />

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 sm:p-6 lg:p-8 flex flex-col gap-6">
        {/* Toast Alert */}
        {toastMessage && (
          <div
            className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl border shadow-lg flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200 ${
              toastMessage.type === 'error'
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-500'
                : toastMessage.type === 'info'
                ? 'bg-blue-500/10 border-blue-500/30 text-blue-400'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
            }`}
          >
            {toastMessage.type === 'error' ? (
              <AlertCircle size={18} />
            ) : (
              <CheckCircle2 size={18} />
            )}
            <span className="text-sm font-semibold">{toastMessage.text}</span>
            <button
              onClick={() => setToastMessage(null)}
              className="ml-2 hover:opacity-75 transition-opacity"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Top Control Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[var(--border-main)]">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-main)]">
                Quản lý Người dùng & Phân quyền
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-500">
                <ShieldCheck size={12} />
                Root Admin
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
              Tra cứu thông tin, phân quyền vai trò (Admin, Manager, Staff, User), kích hoạt/khóa tài khoản và tạo tài khoản mới.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Refresh Data Button */}
            <button
              onClick={() => loadData()}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-main)] transition-all cursor-pointer shadow-xs disabled:opacity-50"
              title="Làm mới danh sách tài khoản từ máy chủ"
            >
              <RefreshCw size={14} className={`text-[var(--primary)] ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>

            {/* Add User Button */}
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs sm:text-sm font-bold transition-all cursor-pointer shadow-md shadow-emerald-500/20"
            >
              <UserPlus size={16} />
              <span>Thêm tài khoản</span>
            </button>
          </div>
        </div>

        {/* 1. KPI Statistics Cards */}
        <section className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
          {/* Card 1: Total Users */}
          <div className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  Tổng tài khoản
                </span>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-2xl font-extrabold text-[var(--text-main)] tracking-tight">
                    {stats?.totalUsers ?? 0}
                  </span>
                </div>
              </div>
              <div className="w-9 h-9 rounded-xl bg-slate-500/10 text-slate-400 flex items-center justify-center">
                <Users size={18} />
              </div>
            </div>
            <div className="mt-3 pt-2 border-t border-[var(--border-main)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span>Đã đăng ký</span>
              <span className="font-semibold text-[var(--text-main)]">
                {stats && stats.totalUsers > 0 ? '100%' : '0%'}
              </span>
            </div>
          </div>

          {/* Card 2: Active */}
          <div className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  Đang hoạt động
                </span>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-2xl font-extrabold text-emerald-500 tracking-tight">
                    {stats?.activeUsers ?? 0}
                  </span>
                </div>
              </div>
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                <UserCheck size={18} />
              </div>
            </div>
            <div className="mt-3 pt-2 border-t border-[var(--border-main)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span>Trạng thái mở</span>
              <span className="font-semibold text-emerald-500">
                {stats && stats.totalUsers > 0
                  ? `${Math.round((stats.activeUsers / stats.totalUsers) * 100)}%`
                  : '0%'}
              </span>
            </div>
          </div>

          {/* Card 3: Inactive */}
          <div className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  Đã vô hiệu
                </span>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-2xl font-extrabold text-rose-500 tracking-tight">
                    {stats?.inactiveUsers ?? 0}
                  </span>
                </div>
              </div>
              <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center">
                <UserX size={18} />
              </div>
            </div>
            <div className="mt-3 pt-2 border-t border-[var(--border-main)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span>Tạm khóa</span>
              <span className="font-semibold text-rose-500">
                {stats && stats.totalUsers > 0
                  ? `${Math.round((stats.inactiveUsers / stats.totalUsers) * 100)}%`
                  : '0%'}
              </span>
            </div>
          </div>

          {/* Card 4: Operation Team (Admin + Manager + Staff) */}
          <div className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  Vận hành & QTV
                </span>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-2xl font-extrabold text-blue-400 tracking-tight">
                    {(stats?.adminCount ?? 0) + (stats?.managerCount ?? 0) + (stats?.staffCount ?? 0)}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">nhân sự</span>
                </div>
              </div>
              <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center">
                <ShieldCheck size={18} />
              </div>
            </div>
            <div className="mt-3 pt-2 border-t border-[var(--border-main)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span>Admin: {stats?.adminCount ?? 0}</span>
              <span>QL/NV: {(stats?.managerCount ?? 0) + (stats?.staffCount ?? 0)}</span>
            </div>
          </div>

          {/* Card 5: Customers */}
          <div className="col-span-2 sm:col-span-1 p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col justify-between">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[11px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                  Khách hàng
                </span>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-2xl font-extrabold text-[var(--text-main)] tracking-tight">
                    {stats?.customerCount ?? 0}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">người dùng</span>
                </div>
              </div>
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center">
                <UserIcon size={18} />
              </div>
            </div>
            <div className="mt-3 pt-2 border-t border-[var(--border-main)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span>Khách gửi xe</span>
              <span className="font-semibold text-emerald-500">Chủ xe</span>
            </div>
          </div>
        </section>

        {/* 2. Search & Filter Bar */}
        <div className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Tìm theo tên, email, số điện thoại, ID..."
              className="w-full pl-10 pr-4 py-2 bg-[var(--bg-page)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary)] transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => handleSearchChange('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)]"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Role Filter Pills */}
            <div className="flex items-center gap-1 p-1 bg-[var(--bg-page)] border border-[var(--border-main)] rounded-xl text-xs">
              <button
                onClick={() => handleRoleFilterChange('all')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                  selectedRoleFilter === 'all'
                    ? 'bg-[var(--bg-surface)] text-[var(--primary)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                Tất cả vai trò
              </button>
              <button
                onClick={() => handleRoleFilterChange('admin')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                  selectedRoleFilter === 'admin'
                    ? 'bg-[var(--bg-surface)] text-emerald-500 shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                Admin
              </button>
              <button
                onClick={() => handleRoleFilterChange('manager')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                  selectedRoleFilter === 'manager'
                    ? 'bg-[var(--bg-surface)] text-blue-400 shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                Quản lý
              </button>
              <button
                onClick={() => handleRoleFilterChange('staff')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                  selectedRoleFilter === 'staff'
                    ? 'bg-[var(--bg-surface)] text-amber-400 shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                Nhân viên
              </button>
              <button
                onClick={() => handleRoleFilterChange('user')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                  selectedRoleFilter === 'user'
                    ? 'bg-[var(--bg-surface)] text-slate-300 shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                Khách hàng
              </button>
            </div>

            {/* Status Filter */}
            <div className="relative inline-block">
              <select
                aria-label="Lọc theo trạng thái tài khoản"
                value={selectedStatusFilter}
                onChange={(e) => handleStatusFilterChange(e.target.value as any)}
                className="appearance-none pl-3.5 pr-8 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--primary)]/50 focus:border-[var(--primary)] text-xs font-semibold text-[var(--text-main)] shadow-2xs transition-all cursor-pointer outline-none"
              >
                <option value="all">Tất cả</option>
                <option value="active">Hoạt động</option>
                <option value="inactive">Vô hiệu hóa</option>
              </select>
              <ChevronDown
                size={14}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[var(--text-muted)]"
              />
            </div>
          </div>
        </div>

        {/* 3. Paginated User Table (6 users per page) */}
        <div className="flex-1 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs overflow-hidden flex flex-col justify-between min-h-[480px]">
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-main)] bg-[var(--bg-surface-2)]/40 text-[var(--text-muted)] text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-4 font-semibold">Tài khoản & Email</th>
                  <th className="py-3 px-4 font-semibold hidden md:table-cell">Số điện thoại</th>
                  <th className="py-3 px-4 font-semibold">Phân quyền vai trò</th>
                  <th className="py-3 px-4 font-semibold">Trạng thái (Active)</th>
                  <th className="py-3 px-4 font-semibold hidden lg:table-cell">Ngày tạo</th>
                  <th className="py-3 px-4 font-semibold text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-main)]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[var(--text-muted)]">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw size={20} className="animate-spin text-[var(--primary)]" />
                        <span>Đang tải danh sách tài khoản (Trang {currentPage})...</span>
                      </div>
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-[var(--text-muted)]">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <UserX size={28} className="opacity-40" />
                        <span className="font-semibold">Không tìm thấy tài khoản phù hợp</span>
                        <p className="text-xs">Thử thay đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  users.map((user) => {
                    const roleCfg = getRoleBadgeConfig(user.role);
                    const isSelf = isCurrentUser(user);
                    const isDropdownOpen = activeDropdownUserId === user.id;

                    return (
                      <tr
                        key={user.id}
                        className={`hover:bg-[var(--bg-surface-hover)]/50 transition-colors ${
                          !user.isActive ? 'opacity-70 bg-rose-500/5' : ''
                        }`}
                      >
                        {/* 1. Account details */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 font-bold flex items-center justify-center text-xs shrink-0">
                              {getInitials(user.fullName)}
                            </div>
                            <div className="flex flex-col min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-[var(--text-main)] truncate">
                                  {user.fullName}
                                </span>
                                {isSelf && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-500 border border-emerald-500/30">
                                    Đang sử dụng
                                  </span>
                                )}
                              </div>
                              <span className="text-xs text-[var(--text-muted)] truncate flex items-center gap-1">
                                <Mail size={11} />
                                {user.email}
                              </span>
                              <span className="text-[10px] text-[var(--text-dim)] font-['JetBrains_Mono',monospace]">
                                ID: {user.id}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* 2. Phone */}
                        <td className="py-3.5 px-4 hidden md:table-cell">
                          <span className="text-xs text-[var(--text-main)] font-['JetBrains_Mono',monospace]">
                            {user.phoneNumber || '—'}
                          </span>
                        </td>

                        {/* 3. Interactive Role Selector (Synced width: w-40, opens modal in screen middle) */}
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => setSelectedUserForRoleModal(user)}
                            className={`inline-flex items-center justify-between w-40 px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer shadow-2xs ${roleCfg.pill} hover:scale-102`}
                            title="Bấm để thay đổi vai trò tài khoản"
                          >
                            <div className="flex items-center gap-1.5 truncate">
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${roleCfg.dot}`} />
                              <span className="truncate">{roleCfg.title}</span>
                            </div>
                            <ArrowRightLeft size={11} className="shrink-0 opacity-75 ml-1" />
                          </button>
                        </td>

                        {/* 4. Active / Inactive Status Switch */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(user)}
                              disabled={isSelf}
                              aria-disabled={isSelf}
                              className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                                user.isActive
                                  ? 'bg-emerald-500 shadow-xs shadow-emerald-500/30'
                                  : 'bg-slate-600'
                              } ${isSelf ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                              title={
                                isSelf
                                  ? 'Không thể vô hiệu hóa tài khoản của chính bạn'
                                  : user.isActive
                                  ? 'Bấm để vô hiệu hóa tài khoản'
                                  : 'Bấm để kích hoạt tài khoản'
                              }
                            >
                              <span
                                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                                  user.isActive ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                            <span
                              className={`text-xs font-semibold flex items-center gap-1 ${
                                user.isActive ? 'text-emerald-500' : 'text-rose-500'
                              }`}
                            >
                              {user.isActive ? 'Hoạt động' : 'Vô hiệu'}
                              {isSelf && (
                                <span
                                  title="Tài khoản đang sử dụng được bảo vệ khỏi việc vô hiệu hóa"
                                  className="inline-flex items-center"
                                >
                                  <Lock size={11} className="text-[var(--text-muted)]" />
                                </span>
                              )}
                            </span>
                          </div>
                        </td>

                        {/* 5. Created Date */}
                        <td className="py-3.5 px-4 hidden lg:table-cell text-xs text-[var(--text-muted)]">
                          <div className="flex items-center gap-1 font-['JetBrains_Mono',monospace]">
                            <Calendar size={12} className="opacity-70" />
                            <span>{new Date(user.createdAt).toLocaleDateString('vi-VN')}</span>
                          </div>
                        </td>

                        {/* 6. Action buttons */}
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => handleViewUserDetail(user)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-main)] transition-colors cursor-pointer"
                            title="Xem chi tiết hồ sơ người dùng"
                          >
                            <Eye size={13} className="text-[var(--primary)]" />
                            <span className="hidden sm:inline">Hồ sơ</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Redesigned Table Footer with Pagination Controls (7 users / page) */}
          <div className="px-4 py-3.5 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)]/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
            <div className="flex items-center gap-2 flex-wrap">
              <span>
                Hiển thị{' '}
                <strong className="text-[var(--text-main)] font-['JetBrains_Mono',monospace]">
                  {startItemIndex}–{endItemIndex}
                </strong>{' '}
                trên tổng số{' '}
                <strong className="text-[var(--text-main)] font-['JetBrains_Mono',monospace]">
                  {totalCount}
                </strong>{' '}
                tài khoản
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[var(--bg-page)] border border-[var(--border-main)] text-[10px] font-['JetBrains_Mono',monospace] text-[var(--text-muted)]">
                {pageSize} tài khoản / trang
              </span>
            </div>

            {/* Pagination Navigation Bar */}
            <div className="flex items-center gap-1.5" role="navigation" aria-label="Phân trang danh sách tài khoản">
              {/* First Page */}
              <button
                type="button"
                onClick={() => setCurrentPage(1)}
                disabled={currentPage <= 1 || loading}
                className="p-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Trang đầu"
                aria-label="Trang đầu"
              >
                <ChevronsLeft size={14} />
              </button>

              {/* Previous Page */}
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1 || loading}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] font-semibold hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Trang trước"
              >
                <ChevronLeft size={14} />
                <span className="hidden sm:inline">Trước</span>
              </button>

              {/* Page Numbers */}
              <div className="flex items-center gap-1">
                {pageNumbers.map((pageNum) => {
                  const isActive = pageNum === currentPage;
                  return (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => setCurrentPage(pageNum)}
                      disabled={loading}
                      aria-current={isActive ? 'page' : undefined}
                      className={`min-w-7 h-7 px-2 rounded-lg text-xs font-bold font-['JetBrains_Mono',monospace] transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-xs shadow-emerald-500/20'
                          : 'border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)]'
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                })}
              </div>

              {/* Next Page */}
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages || loading}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] font-semibold hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Trang tiếp"
              >
                <span className="hidden sm:inline">Sau</span>
                <ChevronRight size={14} />
              </button>

              {/* Last Page */}
              <button
                type="button"
                onClick={() => setCurrentPage(totalPages)}
                disabled={currentPage >= totalPages || loading}
                className="p-1.5 rounded-lg border border-[var(--border-main)] bg-[var(--bg-page)] text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                title="Trang cuối"
                aria-label="Trang cuối"
              >
                <ChevronsRight size={14} />
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* MODAL 1: Create New User */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[var(--border-main)] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                  <UserPlus size={18} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--text-main)]">
                    Thêm tài khoản người dùng
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Khởi tạo và gán quyền trực tiếp cho tài khoản mới
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleCreateSubmit} className="p-6 flex flex-col gap-4">
              {/* Full Name */}
              <div>
                <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                  Họ và tên <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.fullName}
                  onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                  placeholder="Nhập họ và tên"
                  className="w-full px-3.5 py-2 bg-[var(--bg-page)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary)]"
                />
              </div>

              {/* Email & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                    Email đăng nhập <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="Nhập địa chỉ email"
                    className="w-full px-3.5 py-2 bg-[var(--bg-page)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                    Số điện thoại
                  </label>
                  <input
                    type="tel"
                    value={formData.phoneNumber}
                    onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
                    placeholder="Nhập số điện thoại"
                    className="w-full px-3.5 py-2 bg-[var(--bg-page)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary)] font-['JetBrains_Mono',monospace]"
                  />
                </div>
              </div>

              {/* Initial Password */}
              <div>
                <label className="block text-xs font-semibold text-[var(--text-main)] mb-1">
                  Mật khẩu khởi tạo
                </label>
                <input
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="Nhập mật khẩu khởi tạo"
                  className="w-full px-3.5 py-2 bg-[var(--bg-page)] border border-[var(--border-main)] rounded-xl text-xs sm:text-sm text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary)]"
                />
              </div>

              {/* Preferred Role Selection Cards */}
              <div>
                <label className="block text-xs font-semibold text-[var(--text-main)] mb-1.5">
                  Phân quyền vai trò <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {MANAGED_ROLES.map((r) => {
                    const isSelected = formData.role === r.value;
                    return (
                      <div
                        key={r.value}
                        onClick={() => setFormData({ ...formData, role: r.value })}
                        className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all flex flex-col justify-between ${
                          isSelected
                            ? 'border-[var(--primary)] bg-emerald-500/10 shadow-xs'
                            : 'border-[var(--border-main)] bg-[var(--bg-page)] hover:bg-[var(--bg-surface-hover)]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`text-xs font-bold ${
                              isSelected ? 'text-[var(--primary)]' : 'text-[var(--text-main)]'
                            }`}
                          >
                            {r.label.split('(')[0].trim()}
                          </span>
                          {isSelected && <Check size={14} className="text-[var(--primary)]" />}
                        </div>
                        <p className="text-[10px] text-[var(--text-muted)] mt-1 line-clamp-2">
                          {r.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Active Toggle */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--bg-page)] border border-[var(--border-main)]">
                <div>
                  <div className="text-xs font-bold text-[var(--text-main)]">
                    Kích hoạt tài khoản ngay
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Tài khoản có thể đăng nhập ngay sau khi tạo
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, isActive: !formData.isActive })}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                    formData.isActive ? 'bg-emerald-500' : 'bg-slate-600'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition duration-200 ease-in-out ${
                      formData.isActive ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Modal Actions */}
              <div className="pt-2 flex items-center justify-end gap-3 border-t border-[var(--border-main)]">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[var(--border-main)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-main)] transition-colors cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] text-xs font-bold transition-all cursor-pointer shadow-md shadow-emerald-500/20"
                >
                  {isSubmitting ? 'Đang tạo...' : 'Tạo tài khoản'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: User Profile Detail */}
      {selectedUserForDetail && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="px-6 py-4 border-b border-[var(--border-main)] flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-main)] flex items-center gap-2">
                <Shield size={16} className="text-[var(--primary)]" />
                Hồ sơ tài khoản
              </h3>
              <button
                onClick={() => setSelectedUserForDetail(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Profile Content */}
            <div className="p-6 flex flex-col gap-4">
              {/* Avatar + Main Identity */}
              <div className="flex items-center gap-4 pb-4 border-b border-[var(--border-main)]">
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 font-extrabold flex items-center justify-center text-lg shadow-sm">
                  {getInitials(selectedUserForDetail.fullName)}
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-lg font-bold text-[var(--text-main)]">
                      {selectedUserForDetail.fullName}
                    </span>
                    {isCurrentUser(selectedUserForDetail) && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-500 border border-emerald-500/30">
                        Đang sử dụng
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-[var(--text-muted)]">
                    {selectedUserForDetail.email}
                  </span>
                  <span className="text-[11px] font-['JetBrains_Mono',monospace] text-[var(--text-dim)] mt-0.5">
                    ID: {selectedUserForDetail.id}
                  </span>
                </div>
              </div>

              {/* Status & Role Badges */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-[var(--bg-page)] border border-[var(--border-main)]">
                  <span className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider block">
                    Vai trò hiện tại
                  </span>
                  <div className="mt-1">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                        getRoleBadgeConfig(selectedUserForDetail.role).pill
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          getRoleBadgeConfig(selectedUserForDetail.role).dot
                        }`}
                      />
                      <span>{getRoleBadgeConfig(selectedUserForDetail.role).title}</span>
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[var(--bg-page)] border border-[var(--border-main)]">
                  <span className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider block">
                    Trạng thái kích hoạt
                  </span>
                  <div className="mt-1 flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-bold ${
                        selectedUserForDetail.isActive ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {selectedUserForDetail.isActive ? (
                        <CheckCircle2 size={13} />
                      ) : (
                        <AlertCircle size={13} />
                      )}
                      {selectedUserForDetail.isActive ? 'Hoạt động' : 'Đã vô hiệu'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Detailed Fields */}
              <div className="flex flex-col gap-2.5 text-xs">
                <div className="flex items-center justify-between py-1.5 border-b border-[var(--border-main)]">
                  <span className="text-[var(--text-muted)] flex items-center gap-1.5">
                    <Phone size={13} /> Điện thoại
                  </span>
                  <span className="font-semibold text-[var(--text-main)] font-['JetBrains_Mono',monospace]">
                    {selectedUserForDetail.phoneNumber || 'Chưa cập nhật'}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1.5 border-b border-[var(--border-main)]">
                  <span className="text-[var(--text-muted)] flex items-center gap-1.5">
                    <Calendar size={13} /> Ngày tạo tài khoản
                  </span>
                  <span className="font-semibold text-[var(--text-main)] font-['JetBrains_Mono',monospace]">
                    {new Date(selectedUserForDetail.createdAt).toLocaleString('vi-VN')}
                  </span>
                </div>
              </div>

              {/* Quick Actions in Detail Modal */}
              <div className="pt-3 border-t border-[var(--border-main)] flex items-center justify-between gap-2">
                {isCurrentUser(selectedUserForDetail) ? (
                  <button
                    type="button"
                    disabled
                    className="flex-1 py-2 px-3 rounded-xl text-xs font-bold border border-[var(--border-main)] text-[var(--text-muted)] opacity-60 cursor-not-allowed flex items-center justify-center gap-1.5"
                    title="Không thể vô hiệu hóa tài khoản của chính bạn"
                  >
                    <Lock size={14} />
                    <span>Tài khoản đang sử dụng</span>
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => handleToggleStatus(selectedUserForDetail)}
                      className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                        selectedUserForDetail.isActive
                          ? 'border-amber-500/30 text-amber-500 hover:bg-amber-500/10'
                          : 'border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/10'
                      }`}
                    >
                      {selectedUserForDetail.isActive ? (
                        <>
                          <UserX size={14} />
                          <span>Vô hiệu hóa</span>
                        </>
                      ) : (
                        <>
                          <UserCheck size={14} />
                          <span>Kích hoạt lại</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => handleDeleteUser(selectedUserForDetail)}
                      className="py-2 px-3 rounded-xl text-xs font-bold border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                      title="Xóa tài khoản vĩnh viễn"
                    >
                      <Trash2 size={14} />
                      <span>{isDeleting ? 'Đang xóa...' : 'Xóa'}</span>
                    </button>
                  </>
                )}

                <button
                  onClick={() => setSelectedUserForDetail(null)}
                  className="px-4 py-2 rounded-xl bg-[var(--bg-surface-hover)] hover:bg-[var(--border-main)] text-xs font-semibold text-[var(--text-main)] transition-colors cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Change User Role Modal (Centered in screen middle) */}
      {selectedUserForRoleModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Phân quyền vai trò người dùng"
            className="w-full max-w-lg rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl text-[var(--text-main)] overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-main)]">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--text-main)]">
                    Phân quyền vai trò tài khoản
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate max-w-[320px]">
                    {selectedUserForRoleModal.fullName} ({selectedUserForRoleModal.email})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserForRoleModal(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                aria-label="Đóng"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-3 max-h-[70vh] overflow-y-auto">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Chọn vai trò mới cho tài khoản
              </div>

              {MANAGED_ROLES.map((r) => {
                const isCurrent = selectedUserForRoleModal.role === r.value;
                const isSelf = isCurrentUser(selectedUserForRoleModal);
                const isDisabledForSelf = isSelf && r.value !== 'admin';
                const rConfig = getRoleBadgeConfig(r.value);

                return (
                  <button
                    key={r.value}
                    disabled={isDisabledForSelf}
                    onClick={() => {
                      handleRoleChange(selectedUserForRoleModal, r.value);
                      setSelectedUserForRoleModal(null);
                    }}
                    className={`w-full flex items-start gap-3.5 p-3.5 rounded-xl border text-left text-xs transition-all ${
                      isCurrent
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--text-main)] ring-1 ring-[var(--primary)] font-medium'
                        : isDisabledForSelf
                        ? 'opacity-40 cursor-not-allowed border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]'
                        : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--primary)]/50 text-[var(--text-main)] cursor-pointer'
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {isCurrent ? (
                        <div className="w-4 h-4 rounded-full bg-[var(--primary)] text-[var(--on-primary)] flex items-center justify-center">
                          <Check size={12} />
                        </div>
                      ) : (
                        <div className="w-4 h-4 rounded-full border-2 border-[var(--border-main)]" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-[var(--text-main)]">{r.label}</span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${rConfig.pill}`}>
                          {rConfig.title}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                        {r.description}
                      </p>
                      {isDisabledForSelf && (
                        <span className="text-[10px] text-amber-500 font-medium block mt-1">
                          Không thể tự hạ vai trò Admin của tài khoản đang đăng nhập
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-[var(--border-main)] bg-[var(--bg-surface-2)]/30 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedUserForRoleModal(null)}
                className="px-4 py-2 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-semibold text-[var(--text-main)] transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserManagementPage;
