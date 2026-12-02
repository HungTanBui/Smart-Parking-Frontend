import React, { useMemo, useState } from 'react';
import { Building2, Calendar, CalendarRange, FileSpreadsheet, Info, Layers, type LucideIcon } from 'lucide-react';
import { Notice, PrimaryButton, SecondaryButton } from '@/components/admin/AdminUi';
import ManagerDialog from '@/components/manager/ManagerDialog';
import MonthPickerButton from '@/components/manager/MonthPickerButton';
import YearPickerButton from '@/components/manager/YearPickerButton';
import { currentMonthVn } from '@/components/manager/dashboardData';

/** Phạm vi xuất Báo Cáo Doanh Thu cho Manager Dashboard. */
export type DashboardExportScope = 'all' | 'year' | 'month';

/** Tham số xuất Báo Cáo Doanh Thu được chọn từ hộp thoại. */
export interface DashboardExportSelection {
  /** Phạm vi xuất: toàn thời gian, theo năm, hoặc theo tháng. */
  scope: DashboardExportScope;
  /** Năm dương lịch (giờ VN) khi chọn `year` hoặc `month`. */
  year?: number;
  /** Tháng dương lịch 1–12 khi chọn `month`. */
  month?: number;
}

/** Props cho hộp thoại Xuất Báo Cáo Doanh Thu trên Manager Dashboard. */
export interface DashboardExportDialogProps {
  /** Tên bãi đỗ đang xem. */
  lotName: string;
  /** Danh sách các năm đã có dữ liệu doanh thu/hoạt động từ backend. */
  availableYears?: number[];
  /** Danh sách các tháng (`yyyy-MM`) đã có dữ liệu doanh thu/hoạt động từ backend. */
  availableMonths?: string[];
  /** Đang tải danh sách năm/tháng khả dụng từ backend hay không. */
  optionsLoading?: boolean;
  /** Đang xử lý tải tệp báo cáo Excel hay không. */
  exporting?: boolean;
  /** Thông báo lỗi từ API (nếu có). */
  error?: string;
  /** Đóng hộp thoại. */
  onClose: () => void;
  /** Thực thi xuất Báo Cáo Doanh Thu theo lựa chọn. */
  onExport: (selection: DashboardExportSelection) => void | Promise<void>;
}

interface ScopeOptionMeta {
  scope: DashboardExportScope;
  title: string;
  description: string;
  sheets: string[];
  Icon: LucideIcon;
}

const SCOPE_OPTIONS: readonly ScopeOptionMeta[] = [
  {
    scope: 'all',
    title: 'Toàn thời gian',
    description: 'Xuất toàn bộ các năm có dữ liệu doanh thu & lưu lượng.',
    sheets: ['Tổng quan', 'Báo cáo từng năm', 'Giao dịch theo năm'],
    Icon: Layers,
  },
  {
    scope: 'year',
    title: 'Theo năm (Chọn năm)',
    description: 'Tổng hợp đủ 12 tháng kèm sổ giao dịch chi tiết của năm.',
    sheets: ['Báo cáo 12 tháng', 'Chi tiết giao dịch'],
    Icon: CalendarRange,
  },
  {
    scope: 'month',
    title: 'Theo tháng (Chọn tháng)',
    description: 'Báo cáo hiệu quả hoạt động và toàn bộ giao dịch trong tháng.',
    sheets: ['Báo cáo tháng', 'Chi tiết giao dịch'],
    Icon: Calendar,
  },
];

/** Định dạng chuỗi `'yyyy-MM'` sang dạng dễ đọc `'Tháng MM/yyyy'`. */
const formatMonthDisplay = (yearMonth: string): string => {
  const [yStr, mStr] = yearMonth.split('-');
  return yStr && mStr ? `Tháng ${mStr}/${yStr}` : yearMonth;
};

/**
 * Hộp thoại Xuất Báo Cáo Doanh Thu cho chủ bãi với 3 chế độ chọn trực quan:
 * Toàn thời gian, Theo năm (chỉ năm có dữ liệu) và Theo tháng (chỉ tháng có dữ liệu).
 */
export const DashboardExportDialog: React.FC<DashboardExportDialogProps> = ({
  lotName,
  availableYears = [],
  availableMonths = [],
  optionsLoading = false,
  exporting = false,
  error,
  onClose,
  onExport,
}) => {
  const maxMonth = currentMonthVn();
  const [scope, setScope] = useState<DashboardExportScope>('all');

  const sortedYears = useMemo(
    () => Array.from(new Set(availableYears)).sort((a, b) => b - a),
    [availableYears]
  );

  const sortedMonths = useMemo(
    () => Array.from(new Set(availableMonths)).sort((a, b) => b.localeCompare(a)),
    [availableMonths]
  );

  const [selectedYear, setSelectedYear] = useState<number | null>(() => sortedYears[0] ?? null);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => sortedMonths[0] ?? maxMonth);

  const effectiveYear =
    selectedYear !== null && sortedYears.includes(selectedYear) ? selectedYear : (sortedYears[0] ?? null);
  const effectiveMonth =
    sortedMonths.length > 0
      ? (sortedMonths.includes(selectedMonth) ? selectedMonth : sortedMonths[0])
      : selectedMonth;

  const missingPeriodData =
    (scope === 'year' && (sortedYears.length === 0 || effectiveYear === null)) ||
    (scope === 'month' && sortedMonths.length === 0);

  const canConfirm = !exporting && !optionsLoading && !missingPeriodData;

  const selectionSummary = useMemo(() => {
    if (optionsLoading) return 'Đang kiểm tra các kỳ có dữ liệu...';
    if (missingPeriodData) return 'Chưa có dữ liệu để xuất cho phạm vi này.';
    if (scope === 'all') {
      if (sortedYears.length === 0) return 'Toàn thời gian (tổng quan bãi đỗ)';
      const minY = sortedYears[sortedYears.length - 1];
      const maxY = sortedYears[0];
      return minY === maxY
        ? `Toàn thời gian (Năm ${maxY})`
        : `Toàn thời gian (${minY} – ${maxY}, ${sortedYears.length} năm)`;
    }
    if (scope === 'year' && effectiveYear !== null) {
      return `Năm ${effectiveYear} (01/01/${effectiveYear} – 31/12/${effectiveYear})`;
    }
    return formatMonthDisplay(effectiveMonth);
  }, [effectiveMonth, effectiveYear, missingPeriodData, optionsLoading, scope, sortedYears]);

  const handleConfirm = () => {
    if (!canConfirm) return;
    if (scope === 'all') {
      void onExport({ scope: 'all' });
      return;
    }
    if (scope === 'year' && effectiveYear !== null) {
      void onExport({ scope: 'year', year: effectiveYear });
      return;
    }
    const [yStr, mStr] = effectiveMonth.split('-');
    const year = Number(yStr);
    const month = Number(mStr);
    if (!year || !month) return;
    void onExport({ scope: 'month', year, month });
  };

  return (
    <ManagerDialog
      title="Xuất Báo Cáo Doanh Thu"
      maxWidthClass="max-w-lg"
      onClose={onClose}
      busy={exporting}
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={exporting}>
            Hủy
          </SecondaryButton>
          <PrimaryButton onClick={handleConfirm} disabled={!canConfirm}>
            <FileSpreadsheet size={15} aria-hidden="true" />
            {exporting ? 'Đang tạo báo cáo...' : optionsLoading ? 'Đang tải...' : 'Xuất Báo Cáo Doanh Thu'}
          </PrimaryButton>
        </>
      }
    >
      {/* Thẻ thông tin bãi đỗ & phạm vi dữ liệu khả dụng */}
      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/70">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-8 h-8 rounded-lg bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <Building2 size={15} />
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[var(--text-main)] truncate">{lotName}</div>
            <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
              {optionsLoading
                ? 'Đang tải dữ liệu khả dụng...'
                : sortedYears.length > 0
                  ? `${sortedYears.length} năm · ${sortedMonths.length} tháng có dữ liệu`
                  : 'Chưa phát sinh dữ liệu lịch sử'}
            </div>
          </div>
        </div>
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border border-[var(--border-main)] bg-[var(--bg-surface)] text-[var(--text-muted)] shrink-0">
          .xlsx
        </span>
      </div>

      {error && <Notice type="error" text={error} />}

      {/* Nhóm lựa chọn phạm vi xuất báo cáo */}
      <div className="flex flex-col gap-2.5" role="radiogroup" aria-label="Phạm vi xuất Báo Cáo Doanh Thu">
        {SCOPE_OPTIONS.map(({ scope: optionScope, title, description, sheets, Icon }) => {
          const isSelected = scope === optionScope;
          return (
            <div
              key={optionScope}
              role="radio"
              aria-checked={isSelected}
              tabIndex={0}
              onClick={() => !exporting && setScope(optionScope)}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !exporting) {
                  e.preventDefault();
                  setScope(optionScope);
                }
              }}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/40 ${
                isSelected
                  ? 'border-[var(--primary)] bg-[var(--primary-soft)]/45 shadow-xs'
                  : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/35 hover:border-[var(--border-accent)]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--on-primary)]'
                        : 'bg-[var(--primary-soft)] border-[var(--border-accent)] text-[var(--primary)]'
                    }`}
                    aria-hidden="true"
                  >
                    <Icon size={15} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[var(--text-main)]">{title}</div>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">{description}</p>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {sheets.map((sheetLabel) => (
                        <span
                          key={sheetLabel}
                          className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--bg-surface)]/85 border border-[var(--border-main)] text-[var(--text-muted)]"
                        >
                          {sheetLabel}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Chỉ báo radio đồng nhất giữa các card */}
                <span
                  aria-hidden="true"
                  className={`mt-0.5 w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                    isSelected ? 'border-[var(--primary)]' : 'border-[var(--border-main)]'
                  }`}
                >
                  {isSelected && <span className="w-2 h-2 rounded-full bg-[var(--primary)]" />}
                </span>
              </div>

              {isSelected && optionScope === 'year' && (
                <div
                  className="mt-3 pt-3 border-t border-[var(--border-main)] flex items-center justify-between gap-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="text-xs font-semibold text-[var(--text-main)]">Chọn năm:</span>
                  {optionsLoading ? (
                    <span className="text-xs text-[var(--text-muted)] animate-pulse">Đang kiểm tra năm khả dụng...</span>
                  ) : (
                    <YearPickerButton
                      value={effectiveYear}
                      availableYears={sortedYears}
                      disabled={exporting}
                      align="right"
                      label="Chọn năm xuất báo cáo"
                      onChange={setSelectedYear}
                    />
                  )}
                </div>
              )}

              {isSelected && optionScope === 'month' && (
                <div
                  className="mt-3 pt-3 border-t border-[var(--border-main)] flex items-center justify-between gap-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="text-xs font-semibold text-[var(--text-main)]">Chọn tháng:</span>
                  {optionsLoading ? (
                    <span className="text-xs text-[var(--text-muted)] animate-pulse">Đang kiểm tra tháng khả dụng...</span>
                  ) : (
                    <MonthPickerButton
                      value={effectiveMonth}
                      maxMonth={maxMonth}
                      availableMonths={sortedMonths}
                      disabled={exporting}
                      align="right"
                      label="Tháng xuất báo cáo"
                      onChange={setSelectedMonth}
                    />
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Thanh tóm tắt kỳ báo cáo chuẩn bị xuất */}
      <div
        className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs ${
          !optionsLoading && missingPeriodData
            ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
            : 'border-[var(--border-main)] bg-[var(--bg-surface-2)]/55 text-[var(--text-muted)]'
        }`}
      >
        <Info size={14} className="shrink-0" aria-hidden="true" />
        <span className="truncate">
          {!optionsLoading && missingPeriodData ? (
            selectionSummary
          ) : (
            <>
              Kỳ xuất dự kiến: <strong className="text-[var(--text-main)]">{selectionSummary}</strong>
            </>
          )}
        </span>
      </div>
    </ManagerDialog>
  );
};

export default DashboardExportDialog;
