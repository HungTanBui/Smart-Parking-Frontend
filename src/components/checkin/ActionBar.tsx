import React from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { CheckInOutMode, RecognitionState } from '@/services/api/checkin.service';

export interface ActionBarProps {
  mode: CheckInOutMode;
  uiState: RecognitionState;
  canConfirm: boolean;
  isSubmitting: boolean;
  confirmLabelOverride?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ActionBar: React.FC<ActionBarProps> = ({
  mode,
  uiState,
  canConfirm,
  isSubmitting,
  confirmLabelOverride,
  onConfirm,
}) => {
  const isDisabled =
    uiState === 'empty' ||
    uiState === 'processing' ||
    !canConfirm ||
    isSubmitting;

  const confirmButtonLabel =
    confirmLabelOverride ||
    (mode === 'checkin' ? 'Xác nhận Check-in' : 'Xác nhận Check-out');

  return (
    <div className="mt-auto pt-1 flex items-center justify-end gap-2.5 shrink-0">


      <button
        type="button"
        disabled={isDisabled}
        onClick={onConfirm}
        className="flex-1 h-8.5 sm:h-9 px-4 sm:px-5 rounded-md bg-slate-600 hover:bg-slate-500 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs sm:text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed border border-slate-500/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-1"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            <span>Đang lưu...</span>
          </>
        ) : (
          <>
            <CheckCircle2 className="size-4" />
            <span>{confirmButtonLabel}</span>
          </>
        )}
      </button>
    </div>
  );
};

export default ActionBar;
