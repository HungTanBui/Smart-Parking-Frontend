import React from 'react';
import LotOverviewPage from './LotOverviewPage';

// Màn hình xem bản đồ 3D (/lots/:lotId/map) - Mở trực tiếp tab "map" của trang chi tiết bãi đỗ
export const Lot3DViewerPage: React.FC = () => {
  return <LotOverviewPage initialTab="map" />;
};

export default Lot3DViewerPage;
