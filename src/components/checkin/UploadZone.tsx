import React, { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { UploadCloud, AlertCircle } from 'lucide-react';

export interface UploadZoneHandle {
  triggerPicker: () => void;
}

export interface UploadZoneProps {
  laneLabel?: string;
  previewUrl: string | null;
  fileName?: string | null;
  isProcessing?: boolean;
  onFileSelect: (file: File) => void;
  onReprocess?: () => void;
  onClear: () => void;
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png'];

export const UploadZone = forwardRef<UploadZoneHandle, UploadZoneProps>(
  (
    {
      laneLabel = 'Tải ảnh xe',
      previewUrl,
      isProcessing = false,
      onFileSelect,
    },
    ref
  ) => {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [validationError, setValidationError] = useState<string | null>(null);

    useImperativeHandle(ref, () => ({
      triggerPicker: () => {
        if (!isProcessing) fileInputRef.current?.click();
      },
    }));

    const validateAndProcessFile = (file: File) => {
      setValidationError(null);
      if (!ALLOWED_MIME_TYPES.includes(file.type)) {
        setValidationError('Chỉ nhận JPG/PNG');
        return;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        setValidationError('Ảnh tối đa 5MB');
        return;
      }
      onFileSelect(file);
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) validateAndProcessFile(file);
      if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const triggerPicker = () => {
      if (!isProcessing) fileInputRef.current?.click();
    };

    if (previewUrl) {
      return (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png"
          onChange={handleFileChange}
          className="hidden"
        />
      );
    }

    return (
      <div className="flex flex-col gap-1.5 h-full flex-1 min-h-0">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png"
          onChange={handleFileChange}
          className="hidden"
        />

        {validationError && (
          <div
            role="alert"
            className="px-2.5 py-1 rounded-md border border-[var(--status-occ)] bg-[var(--bg-surface-2)] text-[var(--status-occ)] text-xs font-semibold flex items-center gap-1.5 shrink-0"
          >
            <AlertCircle className="size-3.5 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        <div
          role="button"
          tabIndex={0}
          onClick={triggerPicker}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              triggerPicker();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!isProcessing) setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (!isProcessing && e.dataTransfer.files?.[0]) {
              validateAndProcessFile(e.dataTransfer.files[0]);
            }
          }}
          className={`w-full h-full min-h-[160px] sm:min-h-[200px] lg:min-h-0 flex-1 rounded-md border-2 border-dashed flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors ${isDragging
            ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
            : 'border-[var(--border-main)] bg-[var(--bg-surface-2)] hover:border-[var(--primary)]'
            }`}
        >
          <UploadCloud className="size-7 text-[var(--primary)]" />
          <span className="text-xs sm:text-sm font-semibold text-[var(--text-main)] text-center px-3">
            {laneLabel}: Kéo thả hoặc bấm chọn ảnh (JPG/PNG ≤ 5MB)
          </span>
        </div>
      </div>
    );
  }
);

UploadZone.displayName = 'UploadZone';

export default UploadZone;
