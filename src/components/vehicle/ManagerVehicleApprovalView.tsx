import React from 'react';
import { FileText, ShieldCheck } from 'lucide-react';

export const ManagerVehicleApprovalView: React.FC = () => {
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
          0 hồ sơ chờ duyệt
        </span>
      </div>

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
              <tr>
                <td colSpan={6} className="py-8 px-4 text-center text-[var(--text-muted)]">
                  Không có hồ sơ chờ duyệt nào.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default ManagerVehicleApprovalView;
