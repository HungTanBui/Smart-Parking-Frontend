import React, { useEffect, useState } from 'react';
import { SessionImage } from './SessionImage';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { CheckInOutMode, RecognitionState } from '@/services/api/checkin.service';

export interface ImageResultPairProps {
  mode?: CheckInOutMode;
  uiState: RecognitionState;
  fullImageUrl: string;
  croppedPlateUrl: string;
  entryFullImageUrl?: string;
  entryCroppedPlateUrl?: string;
  confidence: number;
}

export const ImageResultPair: React.FC<ImageResultPairProps> = ({
  mode = 'checkin',
  uiState,
  fullImageUrl,
  croppedPlateUrl,
  entryFullImageUrl,
  entryCroppedPlateUrl,
}) => {
  const [entryFullError, setEntryFullError] = useState(false);
  const [entryCropError, setEntryCropError] = useState(false);

  useEffect(() => {
    setEntryFullError(false);
  }, [entryFullImageUrl]);

  useEffect(() => {
    setEntryCropError(false);
  }, [entryCroppedPlateUrl]);

  if (uiState === 'empty') {
    return null;
  }

  const isProcessing = uiState === 'processing';
  const activeCropUrl = croppedPlateUrl || fullImageUrl;

  if (mode === 'checkout') {
    // Chỉ hiển thị ảnh xe vào & biển số vào khi THẬT SỰ CÓ TỒN TẠI phiên xe vào trong hệ thống
    const savedFullUrl = !entryFullError ? entryFullImageUrl?.trim() || '' : '';
    const savedCropUrl = !entryCropError
      ? entryCroppedPlateUrl?.trim() || ''
      : '';

    return (
      <div className="grid grid-cols-2 gap-2 w-full flex-1 min-h-0 overflow-hidden">
        {/* CỘT TRÁI: XE VÀO ĐÃ LƯU (Chỉ hiện ảnh khi có dữ liệu thật tồn tại trong hệ thống) */}
        <div className="flex flex-col gap-1.5 h-full min-h-0 overflow-hidden">
          <div className="relative flex-[2] w-full min-h-[130px] sm:min-h-[150px] lg:min-h-0 border border-[var(--border-main)] bg-[var(--bg-page)] overflow-hidden flex items-center justify-center">
            {isProcessing ? (
              <Loader2 className="size-5 text-[var(--primary)] animate-spin" />
            ) : savedFullUrl ? (
              <SessionImage
                src={savedFullUrl}
                alt="Xe vào đã lưu"
                onError={() => setEntryFullError(true)}
                className="absolute inset-0 w-full h-full object-contain"
              />
            ) : (
              <span className="text-[11px] font-medium text-[var(--text-muted)] text-center px-2">
                Chưa có ảnh xe vào
              </span>
            )}
          </div>

          <div className="relative flex-[1] w-full min-h-[65px] sm:min-h-[75px] lg:min-h-0 border border-[var(--border-main)] bg-[var(--bg-page)] overflow-hidden flex items-center justify-center">
            {isProcessing ? (
              <Loader2 className="size-4 text-[var(--primary)] animate-spin" />
            ) : savedCropUrl ? (
              <SessionImage
                src={savedCropUrl}
                alt="Biển số xe vào đã cắt"
                onError={() => setEntryCropError(true)}
                className="absolute inset-0 w-full h-full object-contain"
              />
            ) : (
              <span className="text-[11px] font-medium text-[var(--text-muted)] text-center px-2">
                Chưa có biển số vào
              </span>
            )}
          </div>
        </div>

        {/* CỘT PHẢI: XE RA VỪA QUÉT (Khung cố định: Toàn xe flex-[2], Biển số cắt flex-[1], ảnh object-contain nằm trọn trong khung) */}
        <div className="flex flex-col gap-1.5 h-full min-h-0 overflow-hidden">
          <div className="relative flex-[2] w-full min-h-[130px] sm:min-h-[150px] lg:min-h-0 border border-[var(--border-main)] bg-[var(--bg-page)] overflow-hidden flex items-center justify-center">
            {isProcessing ? (
              <Loader2 className="size-5 text-[var(--primary)] animate-spin" />
            ) : fullImageUrl ? (
              <SessionImage
                src={fullImageUrl}
                alt="Xe ra vừa quét"
                className="absolute inset-0 w-full h-full object-contain"
              />
            ) : (
              <span className="text-[11px] font-medium text-[var(--text-muted)] text-center px-2">
                Chưa có ảnh xe ra
              </span>
            )}
          </div>

          <div className="relative flex-[1] w-full min-h-[65px] sm:min-h-[75px] lg:min-h-0 border border-[var(--border-main)] bg-[var(--bg-page)] overflow-hidden flex items-center justify-center">
            {isProcessing ? (
              <Loader2 className="size-4 text-[var(--primary)] animate-spin" />
            ) : activeCropUrl ? (
              <SessionImage
                src={activeCropUrl}
                alt="Biển số xe ra đã cắt"
                className="absolute inset-0 w-full h-full object-contain"
              />
            ) : !fullImageUrl ? (
              <span className="text-[11px] font-medium text-[var(--text-muted)] text-center px-2">
                Chưa có biển số ra
              </span>
            ) : (
              <div className="flex items-center gap-1 text-[10px] font-semibold text-[var(--status-occ)]">
                <AlertTriangle className="size-3.5" />
                <span>Lỗi cắt biển</span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* Chế độ Check-in (Làn Vào): Khung cố định (Toàn xe flex-[2], Biển số cắt flex-[1]), ảnh object-contain nằm trọn trong khung */
  return (
    <div className="flex flex-col gap-1.5 w-full flex-1 min-h-0 overflow-hidden">
      <div className="relative flex-[2] w-full min-h-[140px] sm:min-h-[170px] lg:min-h-0 border border-[var(--border-main)] bg-[var(--bg-page)] overflow-hidden flex items-center justify-center">
        {isProcessing ? (
          <Loader2 className="size-5 text-[var(--primary)] animate-spin" />
        ) : fullImageUrl ? (
          <SessionImage
            src={fullImageUrl}
            alt="Xe vào"
            className="absolute inset-0 w-full h-full object-contain"
          />
        ) : null}
      </div>

      <div className="relative flex-[1] w-full min-h-[70px] sm:min-h-[85px] lg:min-h-0 border border-[var(--border-main)] bg-[var(--bg-page)] overflow-hidden flex items-center justify-center">
        {isProcessing ? (
          <Loader2 className="size-4 text-[var(--primary)] animate-spin" />
        ) : activeCropUrl ? (
          <SessionImage
            src={activeCropUrl}
            alt="Ảnh cắt biển số vào"
            className="absolute inset-0 w-full h-full object-contain"
          />
        ) : null}
      </div>
    </div>
  );
};

export default ImageResultPair;
