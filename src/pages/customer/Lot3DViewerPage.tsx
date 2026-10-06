import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import ParkingCanvas from '@/three-engine/ParkingCanvas';

// Màn hình soi bản đồ 3D tương tác (/lots/:lotId/map)
export const Lot3DViewerPage: React.FC = () => {
  const { lotId } = useParams<{ lotId: string }>();

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0a0f1d]">
      {/* Nút quay lại */}
      <div className="absolute top-4 left-4 z-50">
        <Link
          to={lotId ? `/lots/${lotId}` : '/lots'}
          className="flex items-center gap-2 px-3 py-2 bg-slate-900/80 hover:bg-slate-800 text-slate-200 hover:text-white rounded-lg border border-slate-700/60 backdrop-blur-md transition-all text-xs font-semibold shadow-lg"
          title="Quay lại"
        >
          <ArrowLeft size={16} />
          <span>Quay lại</span>
        </Link>
      </div>

      {/* 3D Canvas Container */}
      <ParkingCanvas lotId={lotId} className="w-full h-full" />
    </div>
  );
};

export default Lot3DViewerPage;
