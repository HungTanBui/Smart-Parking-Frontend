import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LotDiscoveryPage from './pages/customer/LotDiscoveryPage';
import UserProfilePage from './pages/customer/UserProfilePage';
import LotOverviewPage from './pages/customer/LotOverviewPage';
import MultiLotOverviewPage from './pages/admin/MultiLotOverviewPage';
import LotManagementPage from './pages/admin/LotManagementPage';
import LotLayoutEditorPage from './pages/admin/LotLayoutEditorPage';

const Lot3DViewerPage = lazy(() => import('./pages/customer/Lot3DViewerPage'));

// Cấu hình Router: /lots, /lots/:lotId, /lots/:lotId/map
function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={
        <div className="w-screen h-screen flex items-center justify-center bg-[#0a0f1d] text-slate-300 font-sans">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
            <span className="text-sm">Đang tải bản đồ 3D...</span>
          </div>
        </div>
      }>
        <Routes>
          <Route path="/" element={<Navigate to="/lots" replace />} />
          
          {/* Customer Routes */}
          <Route path="/profile" element={<UserProfilePage />} />
          <Route path="/lots" element={<LotDiscoveryPage />} />
          <Route path="/lots/:lotId" element={<LotOverviewPage />} />
          <Route path="/lots/:lotId/map" element={<Lot3DViewerPage />} />

          {/* Admin Routes */}
          <Route path="/admin" element={<MultiLotOverviewPage />} />
          <Route path="/admin/lots" element={<LotManagementPage />} />
          <Route path="/admin/layout-editor" element={<LotLayoutEditorPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
