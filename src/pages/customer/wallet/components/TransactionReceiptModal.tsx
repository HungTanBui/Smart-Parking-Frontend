import React from 'react';
import { X, Printer, Copy, Check, Download, ShieldCheck, Receipt, Building2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { WalletTransaction } from '@/domain/entities/wallet.entity';
import { paymentService } from '@/services/api/payment.service';
import { VatInvoiceModal } from '@/components/payment/VatInvoiceModal';
import { calculateInclusiveVat, STANDARD_VAT_RATE } from '@/utils/vat';

interface TransactionReceiptModalProps {
  transaction: WalletTransaction | null;
  onClose: () => void;
}

const VAT_ELIGIBLE_TYPES = new Set([
  'parking_fee',
  'reservation_fee',
  'subscription_fee',
  'penalty',
]);

export const TransactionReceiptModal: React.FC<TransactionReceiptModalProps> = ({
  transaction,
  onClose,
}) => {
  const [copied, setCopied] = React.useState(false);
  const [isVatModalOpen, setIsVatModalOpen] = React.useState(false);
  const [isPrinting, setIsPrinting] = React.useState(false);

  if (!transaction) return null;

  const isTopup = transaction.type === 'topup';
  const isVatEligible = !isTopup && VAT_ELIGIBLE_TYPES.has(transaction.type);
  const targetPaymentId = transaction.paymentId || transaction.referenceCode || transaction.id;
  const vatBreakdown = isVatEligible
    ? calculateInclusiveVat(Math.abs(transaction.amount), transaction.vat?.rate || STANDARD_VAT_RATE)
    : null;

  const handleCopyCode = () => {
    navigator.clipboard.writeText(transaction.code);
    setCopied(true);
    toast.success('Đã sao chép mã giao dịch');
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = async () => {
    setIsPrinting(true);
    try {
      const res = await paymentService.getReceiptHtml(targetPaymentId).catch(() => null);
      if (res && res.success && res.data) {
        const printWindow = window.open('', '_blank');
        if (printWindow) {
          printWindow.document.write(res.data);
          printWindow.document.close();
          printWindow.focus();
          setTimeout(() => {
            printWindow.print();
          }, 300);
        } else {
          window.print();
        }
      } else {
        window.print();
      }
    } catch {
      window.print();
    } finally {
      setIsPrinting(false);
    }
  };

  const formattedDate = new Date(transaction.timestamp).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const isExpense = transaction.amount < 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[var(--border-main)] shrink-0">
          <div className="flex items-center gap-2">
            <Receipt size={18} className="text-[var(--primary)]" />
            <h3 className="font-medium text-sm text-[var(--text-main)]">Biên lai điện tử (E-Receipt)</h3>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* Receipt Content */}
        <div className="p-6 overflow-y-auto space-y-6 text-xs print:p-0">
          {/* Logo & Company info */}
          <div className="text-center pb-4 border-b border-dashed border-[var(--border-main)]">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--primary)]/10 text-[var(--primary)] font-semibold text-sm tracking-wider uppercase mb-1">
              <ShieldCheck size={16} />
              <span>SPACEIN SMART PARKING</span>
            </div>
            <div className="text-[11px] text-[var(--text-muted)] mt-1">
              Hệ thống quản lý &amp; bãi đỗ xe thông minh toàn quốc
            </div>
          </div>

          {/* Amount Hero */}
          <div className="text-center py-2">
            <div className="text-xs text-[var(--text-muted)] mb-1">Số tiền giao dịch</div>
            <div
              className={`text-2xl font-semibold tracking-tight tabular-nums ${
                isExpense ? 'text-[var(--text-main)]' : 'text-[var(--status-avail-text)]'
              }`}
            >
              {isExpense ? '' : '+'}
              {transaction.amount.toLocaleString('vi-VN')} ₫
            </div>
            <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <Check size={12} strokeWidth={3} />
              <span>Giao dịch thành công</span>
            </div>
          </div>

          {/* Details Table */}
          <div className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Mã giao dịch:</span>
              <div className="flex items-center gap-1.5 font-medium text-[var(--text-main)]">
                <span>{transaction.code}</span>
                <button
                  onClick={handleCopyCode}
                  className="p-1 rounded hover:bg-[var(--bg-surface)] text-[var(--primary)] cursor-pointer"
                  title="Sao chép"
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Thời gian thực hiện:</span>
              <span className="font-medium text-[var(--text-main)]">{formattedDate}</span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Loại giao dịch:</span>
              <span className="font-medium text-[var(--text-main)]">{transaction.title}</span>
            </div>

            {transaction.description && transaction.description !== transaction.title && (
              <div className="flex items-start justify-between gap-2">
                <span className="text-[var(--text-muted)] shrink-0">Nội dung chi tiết:</span>
                <span className="font-medium text-[var(--text-main)] text-right">{transaction.description}</span>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-[var(--text-muted)]">Phương thức:</span>
              <span className="font-medium text-[var(--text-main)]">{transaction.paymentMethod || 'Ví SPACEIN'}</span>
            </div>

            {transaction.lotName && (
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)]">Bãi đỗ xe:</span>
                <span className="font-medium text-[var(--text-main)]">{transaction.lotName}</span>
              </div>
            )}

            {transaction.plateNumber && (
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)]">Biển số xe:</span>
                <span className="font-medium text-[var(--text-main)] px-2 py-0.5 bg-[var(--bg-surface)] rounded border border-[var(--border-main)]">
                  {transaction.plateNumber}
                </span>
              </div>
            )}

            {transaction.referenceCode && (
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)]">Mã đặt chỗ / đơn:</span>
                <span className="font-medium text-[var(--text-muted)]">{transaction.referenceCode}</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-[var(--border-main)]">
              <span className="text-[var(--text-muted)]">Số dư ví sau GD:</span>
              <span className="font-medium text-sm text-[var(--text-main)] tabular-nums">
                {transaction.balanceAfter.toLocaleString('vi-VN')} ₫
              </span>
            </div>
          </div>

          {/* VAT 10% breakdown for service payments (omitted for WalletTopup) */}
          {isTopup ? (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-300">
              Nạp tiền vào ví thành công. Giao dịch nạp ví không áp dụng thuế VAT và không gửi hóa đơn qua email.
            </div>
          ) : vatBreakdown ? (
            <div className="p-3 rounded-xl bg-[var(--bg-surface-2)]/60 border border-[var(--border-main)] text-[11px] space-y-1.5">
              <div className="flex items-center justify-between text-[var(--text-muted)]">
                <span>Tiền trước thuế:</span>
                <span className="tabular-nums font-medium text-[var(--text-main)]">
                  {vatBreakdown.preTaxAmount.toLocaleString('vi-VN')} ₫
                </span>
              </div>
              <div className="flex items-center justify-between text-[var(--text-muted)]">
                <span>Thuế VAT ({(vatBreakdown.vatRate * 100).toFixed(0)}%):</span>
                <span className="tabular-nums font-medium text-[var(--text-main)]">
                  {(transaction.vat?.amount ?? vatBreakdown.vatAmount).toLocaleString('vi-VN')} ₫
                </span>
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-[var(--border-main)] font-semibold text-[var(--text-main)]">
                <span>Tổng cộng:</span>
                <span className="tabular-nums">{vatBreakdown.totalAmount.toLocaleString('vi-VN')} ₫</span>
              </div>
              {transaction.vat?.invoiceNo && (
                <div className="flex items-center justify-between text-[var(--text-muted)] pt-1">
                  <span>Số hóa đơn điện tử:</span>
                  <span>{transaction.vat.invoiceNo}</span>
                </div>
              )}
            </div>
          ) : null}

          {/* Action buttons */}
          <div className="space-y-2 pt-2 print:hidden">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                disabled={isPrinting}
                className="flex-1 py-2.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-main)] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                {isPrinting ? <Loader2 size={15} className="animate-spin" /> : <Printer size={15} />}
                <span>{isPrinting ? 'Đang chuẩn bị in...' : 'In biên lai'}</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="flex-1 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-medium flex items-center justify-center gap-1.5 transition-all shadow-md shadow-[var(--primary-glow)] cursor-pointer"
              >
                <Download size={15} />
                <span>Xem bản in</span>
              </button>
            </div>

            {isVatEligible && (
              <button
                type="button"
                onClick={() => setIsVatModalOpen(true)}
                className="w-full py-2.5 rounded-xl bg-[var(--primary)]/10 hover:bg-[var(--primary)]/20 border border-[var(--primary)]/30 text-[var(--primary)] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Building2 size={15} />
                <span>{transaction.vat ? 'Xem hóa đơn GTGT (VAT)' : 'Xuất hóa đơn điện tử VAT'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {isVatModalOpen && isVatEligible && (
        <VatInvoiceModal
          paymentId={targetPaymentId}
          isOpen={isVatModalOpen}
          onClose={() => setIsVatModalOpen(false)}
        />
      )}
    </div>
  );
};
