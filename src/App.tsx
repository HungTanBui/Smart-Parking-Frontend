import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LotDiscoveryPage from './pages/customer/LotDiscoveryPage';
import LotOverviewPage from './pages/customer/LotOverviewPage';
import Lot3DViewerPage from './pages/customer/Lot3DViewerPage';
import MultiLotOverviewPage from './pages/admin/MultiLotOverviewPage';
import LotManagementPage from './pages/admin/LotManagementPage';
import LotLayoutEditorPage from './pages/admin/LotLayoutEditorPage';

// Cấu hình Router: /lots, /lots/:lotId, /lots/:lotId/map
function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/lots" replace />} />
        
        {/* Customer Routes */}
        <Route path="/lots" element={<LotDiscoveryPage />} />
        <Route path="/lots/:lotId" element={<LotOverviewPage />} />
        <Route path="/lots/:lotId/map" element={<Lot3DViewerPage />} />

        {/* Admin Routes */}
        <Route path="/admin" element={<MultiLotOverviewPage />} />
        <Route path="/admin/lots" element={<LotManagementPage />} />
        <Route path="/admin/layout-editor" element={<LotLayoutEditorPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
