import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from './pages/customer/LandingPage';
import UserProfilePage from './pages/customer/UserProfilePage';
import LotOverviewPage from './pages/customer/LotOverviewPage';
import MultiLotOverviewPage from './pages/admin/MultiLotOverviewPage';
import LotManagementPage from './pages/admin/LotManagementPage';
import LotLayoutEditorPage from './pages/admin/LotLayoutEditorPage';
import LoginPage from './pages/customer/LoginPage';
import RegisterPage from './pages/customer/RegisterPage';

const Lot3DViewerPage = lazy(() => import('./pages/customer/Lot3DViewerPage'));

// Cấu hình Router: / -> LandingPage, /lots/:lotId -> Mô hình 3D tòa nhà
function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={
        <div className="w-screen h-screen flex items-center justify-center bg-[#080d0c] text-slate-300 font-sans">
          <div className="flex flex-col items-center gap-3">
            <div className="w-8 h-8 border-2 border-[#00E676] border-t-transparent rounded-full animate-spin" />
            <span className="text-sm">Đang tải SPACEIN...</span>
          </div>
        </div>
      }>
        <Routes>
          {/* Landing Page */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/landing" element={<LandingPage />} />
          <Route path="/lots" element={<Navigate to="/lots/lot-central" replace />} />
          
          {/* Customer Routes */}
          <Route path="/profile" element={<UserProfilePage />} />
          <Route path="/lots/:lotId" element={<LotOverviewPage />} />
          <Route path="/lots/:lotId/map" element={<Lot3DViewerPage />} />

          {/* Authentication Dedicated Pages */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/auth" element={<Navigate to="/login" replace />} />
          <Route path="/forgot-password" element={<LoginPage initialMode="forgot" />} />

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
