import React, { useState } from 'react';
import { CheckCircle2, FileText, ShieldCheck, Eye, Clock } from 'lucide-react';
import { PendingVehicleApproval } from '@/domain/entities';

export const ManagerVehicleApprovalView: React.FC = () => {
  const [approvals, setApprovals] = useState<PendingVehicleApproval[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleApprove = (item: PendingVehicleApproval) => {
    setApprovals((prev) =>
      prev.map((a) => (a.id === item.id ? { ...a, status: 'approved' } : a))
    );
    showToast(`Đã duyệt hồ sơ xe ${item.licensePlate} (${item.vehicleName}).`);
  };

  const handleReject = (item: PendingVehicleApproval) => {
    if (confirm(`Từ chối hồ sơ đăng ký xe ${item.licensePlate}?`)) {
      setApprovals((prev) =>
        prev.map((a) => (a.id === item.id ? { ...a, status: 'rejected' } : a))
      );
      showToast(`Đã từ chối hồ sơ xe ${item.licensePlate}.`);
    }
  };

  const pendingCount = approvals.filter((a) => a.status === 'pending').length;

  return (
    <div className="flex flex-col gap-6">
      {/* Top Banner */}
      <div className="p-4 sm:p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[var(--primary)] text-[var(--on-primary)] flex items-center justify-center font-bold shrink-0">
            <ShieldCheck size={18} />
          </div>
          <div>
            <h2 className="font-bold text-sm sm:text-base text-[var(--text-main)]">
              Chế Độ Quản Lý: Phê Duyệt Hồ Sơ Xe eKYC &amp; Danh Sách Phương Tiện
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Kiểm tra ảnh giấy đăng ký xe (cà-vẹt) và định danh CCCD bảo mật theo NĐ 13/2023/NĐ-CP (SLA 1 ngày).
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold shrink-0 self-start sm:self-center">
          {pendingCount} hồ sơ chờ duyệt
        </span>
      </div>

      {/* Toast Alert */}
      {toastMessage && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-2 animate-in fade-in slide-in-from-top-1 duration-150">
          <CheckCircle2 size={16} />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Approvals Table */}
      <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] overflow-hidden shadow-xs">
        <div className="p-4 border-b border-[var(--border-main)] flex items-center justify-between">
          <h3 className="font-bold text-sm text-[var(--text-main)] flex items-center gap-2">
            <FileText size={16} className="text-[var(--primary)]" />
            <span>Hàng Chờ Duyệt Giấy Tờ Xe (eKYC Verification)</span>
          </h3>
          <span className="text-xs text-[var(--text-muted)]">Mã hóa AES-256</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[var(--bg-surface-2)] text-[var(--text-muted)] border-b border-[var(--border-main)] font-bold uppercase tracking-wider">
                <th className="py-3 px-4">Chủ xe &amp; SĐT</th>
                <th className="py-3 px-4">Biển số &amp; Phương tiện</th>
                <th className="py-3 px-4">CCCD Định danh</th>
                <th className="py-3 px-4">Thời gian nộp</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-main)]">
              {approvals.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-[var(--text-muted)]">
                    Không có hồ sơ chờ duyệt nào.
                  </td>
                </tr>
              ) : (
                approvals.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--bg-surface-hover)] transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-[var(--text-main)]">{item.ownerName}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{item.phoneNumber}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold text-sm text-[var(--text-main)]">
                        {item.licensePlate}
                      </span>
                      <div className="text-[11px] text-[var(--text-muted)]">{item.vehicleName} ({item.vehicleType})</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[var(--text-muted)]">
                      {item.idCardNumberMasked}
                    </td>
                    <td className="py-3 px-4 text-[var(--text-muted)] flex items-center gap-1">
                      <Clock size={12} />
                      <span>{item.submittedAt}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          item.status === 'approved'
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : item.status === 'rejected'
                            ? 'bg-rose-500/15 text-rose-500'
                            : 'bg-amber-500/15 text-amber-500'
                        }`}
                      >
                        {item.status === 'approved'
                          ? 'Đã duyệt'
                          : item.status === 'rejected'
                          ? 'Từ chối'
                          : 'Chờ duyệt'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {item.status === 'pending' ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => alert(`Xem ảnh cà-vẹt xe ${item.licensePlate}`)}
                            className="p-1.5 rounded-lg border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)]"
                            title="Xem ảnh cà-vẹt"
                          >
                            <Eye size={14} />
                          </button>
                          <button
                            onClick={() => handleReject(item)}
                            className="px-2 py-1 rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 font-semibold"
                          >
                            Từ chối
                          </button>
                          <button
                            onClick={() => handleApprove(item)}
                            className="px-3 py-1 rounded-lg bg-[var(--primary)] text-[var(--on-primary)] font-bold hover:opacity-90"
                          >
                            Phê duyệt
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[var(--text-muted)]">Đã xử lý</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default ManagerVehicleApprovalView;
