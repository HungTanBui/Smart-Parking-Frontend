import React, { useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Building2, CheckCircle2, Plus, Search, UserX, Users, PowerOff, RotateCcw, MapPin, AlertTriangle } from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import {
  ActiveBadge,
  Card,
  ConfirmDialog,
  LotStatusBadge,
  Notice,
  Pagination,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  Spinner,
  TextInput,
} from '@/components/admin/AdminUi';
import { toApiErrorInfo, useApiQuery } from '@/components/admin/adminHelpers';
import LotFormModal from '@/components/admin/LotFormModal';
import type { LotFormValues, ManagedParkingLot } from '@/domain/entities/parking-lot-management.entity';
import { parkingLotAdminService } from '@/services/api/parking-lot.service';
import { userService } from '@/services/api/user.service';
import { useUserStore, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';

const PAGE_SIZE = 20;

const fetchLots = (search: string, page: number) => parkingLotAdminService.getAdminLots({ search, page, pageSize: PAGE_SIZE });
const fetchManagers = () => userService.getManagers();

const StatCard: React.FC<{ icon: React.ReactNode; label: string; value: number | string }> = ({ icon, label, value }) => (
  <Card className="p-4 flex items-center gap-3">
    <div className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">{icon}</div>
    <div>
      <div className="text-2xl font-bold leading-none">{value}</div>
      <div className="text-xs text-[var(--text-muted)] mt-1">{label}</div>
    </div>
  </Card>
);

/**
 * Admin quản lý bãi đỗ: tạo bãi, giao / đổi chủ bãi (Manager), ngừng hoạt động / mở lại.
 * Sửa thông tin, tầng / ô, bảng giá, doanh thu là việc của chủ bãi (/manager).
 */
export const AdminLotsPage: React.FC = () => {
  const { isLoggedIn, role: storeRole, accessToken } = useUserStore();
  const effectiveRole = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : storeRole;
  const isUnauthorizedLoggedIn = isLoggedIn && effectiveRole !== 'admin';

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);

  const lotsQuery = useApiQuery(
    isUnauthorizedLoggedIn ? null : [search, page],
    fetchLots,
    version,
    'Không tải được danh sách bãi đỗ.'
  );
  const managersQuery = useApiQuery(
    isUnauthorizedLoggedIn ? null : [],
    fetchManagers,
    0,
    'Không tải được danh sách chủ bãi.'
  );
  const managers = useMemo(() => managersQuery.data ?? [], [managersQuery.data]);
  const managerNames = useMemo(() => new Map(managers.map((m) => [m.userId, m.fullName || m.email])), [managers]);

  const [creating, setCreating] = useState(false);
  const [toggling, setToggling] = useState<ManagedParkingLot | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (isUnauthorizedLoggedIn) {
    return <Navigate to={homePathForRole(effectiveRole)} replace />;
  }

  const lots = lotsQuery.data?.items ?? [];
  const reload = () => setVersion((v) => v + 1);

  const handleCreate = async (values: LotFormValues) => {
    const created = await parkingLotAdminService.createLot(values);
    setCreating(false);
    setNotice({ type: 'success', text: `Đã tạo bãi "${created.name}". Chọn chủ bãi ở cột "Chủ bãi".` });
    reload();
  };

  const handleAssign = async (lot: ManagedParkingLot, managerId: string) => {
    setAssigningId(lot.id);
    setNotice(null);
    try {
      await parkingLotAdminService.assignManager(lot.id, managerId || null);
      setNotice({
        type: 'success',
        text: managerId ? `Đã giao "${lot.name}" cho ${managerNames.get(managerId) ?? 'chủ bãi'}.` : `Đã bỏ chủ bãi của "${lot.name}".`,
      });
      reload();
    } catch (error) {
      setNotice({ type: 'error', text: toApiErrorInfo(error, 'Không giao được bãi. Vui lòng thử lại.').message });
    } finally {
      setAssigningId(null);
    }
  };

  const handleToggleActive = async () => {
    if (!toggling) return;
    setBusy(true);
    setConfirmError(null);
    try {
      if (toggling.isActive) {
        await parkingLotAdminService.deactivateLot(toggling.id);
        setNotice({ type: 'success', text: `Đã ngừng hoạt động "${toggling.name}".` });
      } else {
        await parkingLotAdminService.activateLot(toggling.id);
        setNotice({ type: 'success', text: `"${toggling.name}" đã hoạt động lại.` });
      }
      setToggling(null);
      reload();
    } catch (error) {
      setConfirmError(toApiErrorInfo(error).message);
    } finally {
      setBusy(false);
    }
  };

  const activeCount = lots.filter((l) => l.isActive).length;
  const unassignedCount = lots.filter((l) => !l.managerId).length;

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] flex flex-col">
      <AdminHeader activeTab="lots" />

      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 sm:p-6 lg:p-8 flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold">Quản lý bãi đỗ</h1>
          </div>
          <PrimaryButton onClick={() => setCreating(true)}>
            <Plus size={16} />
            Tạo bãi
          </PrimaryButton>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard icon={<Building2 size={20} />} label="Tổng bãi" value={lotsQuery.data?.totalCount ?? '–'} />
          <StatCard icon={<CheckCircle2 size={20} />} label="Đang hoạt động" value={lotsQuery.data ? activeCount : '–'} />
          <StatCard icon={<UserX size={20} />} label="Chưa có chủ bãi" value={lotsQuery.data ? unassignedCount : '–'} />
          <StatCard icon={<Users size={20} />} label="Chủ bãi" value={managersQuery.data ? managers.length : '–'} />
        </div>

        {notice && <Notice type={notice.type} text={notice.text} onClose={() => setNotice(null)} />}
        {lotsQuery.error && <Notice type="error" text={lotsQuery.error} />}
        {managersQuery.error && <Notice type="error" text={`${managersQuery.error} Chưa giao được chủ bãi.`} />}

        <Card className="overflow-hidden">
          <form
            className="p-4 flex flex-wrap items-center gap-2 border-b border-[var(--border-main)]"
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setSearch(searchInput.trim());
            }}
          >
            <div className="relative flex-1 min-w-[220px]">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <TextInput
                aria-label="Tìm bãi"
                placeholder="Tìm theo tên, địa chỉ..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-9"
              />
            </div>
            <SecondaryButton type="submit">Tìm</SecondaryButton>
          </form>

          {!lotsQuery.data && !lotsQuery.error ? (
            <Spinner />
          ) : lots.length === 0 ? (
            <div className="p-10 text-center text-sm text-[var(--text-muted)]">Chưa có bãi nào.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[var(--text-muted)] border-b border-[var(--border-main)]">
                    <th className="py-3 px-4 font-semibold">Bãi</th>
                    <th className="py-3 px-4 font-semibold">Trạng thái</th>
                    <th className="py-3 px-4 font-semibold text-right">Ô đỗ</th>
                    <th className="py-3 px-4 font-semibold min-w-[220px]">Chủ bãi</th>
                    <th className="py-3 px-4 font-semibold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {lots.map((lot) => {
                    const knownManager = !lot.managerId || managerNames.has(lot.managerId);
                    return (
                      <tr key={lot.id} className={`border-b border-[var(--border-main)] last:border-0 ${lot.isActive ? '' : 'opacity-70'}`}>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-sm text-[var(--text-main)]">{lot.name}</div>
                          <div className="text-xs text-[var(--text-muted)] mt-0.5 line-clamp-1">
                            {lot.address || '—'}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex flex-col items-start gap-1">
                            <LotStatusBadge status={lot.status} />
                            {!lot.isActive && <ActiveBadge isActive={false} />}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-medium">{lot.slots?.total ?? 0}</td>
                        <td className="py-3 px-4">
                          <SelectInput
                            aria-label={`Chủ bãi của ${lot.name}`}
                            value={lot.managerId ?? ''}
                            disabled={assigningId === lot.id || !managersQuery.data}
                            onChange={(e) => handleAssign(lot, e.target.value)}
                          >
                            <option value="">— Chưa có chủ bãi —</option>
                            {!knownManager && <option value={lot.managerId ?? ''}>Tài khoản không còn là chủ bãi</option>}
                            {managers.map((m) => (
                              <option key={m.userId} value={m.userId}>
                                {(m.fullName || m.email) + (m.isActive ? '' : ' (đã khóa)')}
                              </option>
                            ))}
                          </SelectInput>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmError(null);
                              setToggling(lot);
                            }}
                            title={lot.isActive ? 'Ngừng hoạt động' : 'Kích hoạt lại'}
                            aria-label={lot.isActive ? 'Ngừng hoạt động' : 'Kích hoạt lại'}
                            className={`p-2 rounded-xl border transition-all cursor-pointer inline-flex items-center justify-center ${
                              lot.isActive
                                ? 'border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-muted)] hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 dark:hover:text-rose-400'
                                : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 hover:brightness-110'
                            }`}
                          >
                            {lot.isActive ? <PowerOff size={16} /> : <RotateCcw size={16} />}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {lotsQuery.data && lotsQuery.data.totalPages > 1 && (
            <Pagination page={page} totalPages={lotsQuery.data.totalPages} totalCount={lotsQuery.data.totalCount} onChange={setPage} />
          )}
        </Card>
      </main>

      {creating && <LotFormModal lot={null} onClose={() => setCreating(false)} onSubmit={handleCreate} />}
      {toggling && (
        <ConfirmDialog
          title={toggling.isActive ? 'Ngừng hoạt động bãi đỗ' : 'Kích hoạt lại bãi đỗ'}
          message={
            <div className="flex flex-col gap-3">
              {/* Thẻ thông tin bãi đỗ xe */}
              <div className="p-3.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-page)] flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-[var(--text-main)] truncate">{toggling.name}</span>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                      toggling.isActive
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                        : 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                    }`}
                  >
                    {toggling.isActive ? 'Đang mở cửa' : 'Đã tạm dừng'}
                  </span>
                </div>
                {toggling.address && (
                  <div className="text-xs text-[var(--text-muted)] flex items-center gap-1.5 line-clamp-1">
                    <MapPin size={13} className="shrink-0 text-[var(--text-muted)]" />
                    <span className="truncate">{toggling.address}</span>
                  </div>
                )}
              </div>

              {/* Thông báo chi tiết ngữ cảnh */}
              {toggling.isActive ? (
                <div className="p-3 rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs flex flex-col gap-1.5">
                  <div className="font-bold flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>Lưu ý khi tạm ngừng hoạt động:</span>
                  </div>
                  <p className="text-[var(--text-muted)] leading-relaxed">
                    Bãi xe sẽ bị <strong>ẩn khỏi ứng dụng tìm kiếm</strong> của khách hàng và các làn kiểm soát vé tạm ngừng tiếp nhận lượt mới. Toàn bộ thiết lập sơ đồ ô đỗ, giá vé và lịch sử xe vào/ra vẫn được bảo toàn nguyên vẹn.
                  </p>
                </div>
              ) : (
                <div className="p-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs flex flex-col gap-1.5">
                  <div className="font-bold flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 size={14} className="shrink-0" />
                    <span>Xác nhận mở lại:</span>
                  </div>
                  <p className="text-[var(--text-muted)] leading-relaxed">
                    Bãi xe sẽ <strong>hiển thị công khai trở lại</strong> trên ứng dụng của khách hàng và hệ thống các làn check-in/out sẵn sàng phục vụ.
                  </p>
                </div>
              )}
            </div>
          }
          confirmLabel={toggling.isActive ? 'Ngừng hoạt động' : 'Kích hoạt lại'}
          danger={toggling.isActive}
          busy={busy}
          error={confirmError}
          onConfirm={handleToggleActive}
          onClose={() => setToggling(null)}
        />
      )}
    </div>
  );
};

export default AdminLotsPage;
