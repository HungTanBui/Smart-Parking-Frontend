import React from 'react';
import { Link } from 'react-router-dom';
import { Building2, Layers, MapPin } from 'lucide-react';

export const LotDiscoveryPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-8 flex flex-col items-center">
      <div className="max-w-4xl w-full">
        <header className="mb-8">
          <h1 className="text-3xl font-extrabold tracking-tight text-white mb-2">Hệ Thống Bãi Đỗ Xe Thông Minh</h1>
          <p className="text-slate-400">Chọn bãi đỗ xe để xem thông tin và mở bản đồ số Digital Twin 3D tương tác.</p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl hover:border-blue-500/50 transition-all flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="px-3 py-1 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold rounded-full">
                  Đang hoạt động
                </span>
                <span className="text-xs text-slate-400 flex items-center gap-1">
                  <Layers size={14} /> 4 Tầng (G, 1, 2, R)
                </span>
              </div>
              <h2 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
                <Building2 className="text-blue-400" size={20} />
                Tòa Nhà Đỗ Xe Cao Tầng Trung Tâm
              </h2>
              <p className="text-sm text-slate-400 mb-4 flex items-center gap-1">
                <MapPin size={14} className="text-slate-500" /> Quận 1, TP. Hồ Chí Minh
              </p>
              <div className="grid grid-cols-3 gap-2 bg-slate-950/60 p-3 rounded-xl border border-slate-800/80 mb-6 text-center">
                <div>
                  <div className="text-xs text-slate-400">Tổng chỗ</div>
                  <div className="text-lg font-bold text-white">100+</div>
                </div>
                <div>
                  <div className="text-xs text-emerald-400">Còn trống</div>
                  <div className="text-lg font-bold text-emerald-400">42</div>
                </div>
                <div>
                  <div className="text-xs text-amber-400">Có sạc EV</div>
                  <div className="text-lg font-bold text-amber-400">Có</div>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Link
                to="/lots/lot-central/map"
                className="flex-1 text-center py-2.5 px-4 bg-blue-600 hover:bg-blue-500 text-white font-medium rounded-xl text-sm transition-all shadow-lg shadow-blue-600/20"
              >
                Mở Bản Đồ 3D
              </Link>
              <Link
                to="/lots/lot-central"
                className="py-2.5 px-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium rounded-xl text-sm transition-all"
              >
                Chi tiết
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LotDiscoveryPage;
