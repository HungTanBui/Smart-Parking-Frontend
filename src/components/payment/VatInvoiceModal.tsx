import React, { useState, useEffect } from 'react';
import {
  X,
  Building2,
  Printer,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Mail,
  FileText,
  ShieldCheck,
  Check,
  Copy,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  paymentService,
  VatInvoiceDto,
  CreateVatInvoiceRequest,
} from '@/services/api/payment.service';

interface VatInvoiceModalProps {
  paymentId: string;
  isOpen: boolean;
  onClose: () => void;
  initialVatInvoice?: VatInvoiceDto | null;
  defaultEmail?: string;
  defaultCompanyName?: string;
  defaultTaxCode?: string;
  defaultAddress?: string;
  defaultBuyerName?: string;
}

export const VatInvoiceModal: React.FC<VatInvoiceModalProps> = ({
  paymentId,
  isOpen,
  onClose,
  initialVatInvoice = null,
  defaultEmail = '',
  defaultCompanyName = '',
  defaultTaxCode = '',
  defaultAddress = '',
  defaultBuyerName = '',
}) => {
  const [invoice, setInvoice] = useState<VatInvoiceDto | null>(initialVatInvoice);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  // Form states
  const [companyName, setCompanyName] = useState<string>(defaultCompanyName);
  const [taxCode, setTaxCode] = useState<string>(defaultTaxCode);
  const [address, setAddress] = useState<string>(defaultAddress);
  const [email, setEmail] = useState<string>(defaultEmail);
  const [buyerName, setBuyerName] = useState<string>(defaultBuyerName);
  const [formError, setFormError] = useState<string>('');

  useEffect(() => {
    if (!isOpen || !paymentId) return;

    if (initialVatInvoice) {
      setInvoice(initialVatInvoice);
      return;
    }

    // Try fetching existing VAT invoice for this payment
    setIsLoading(true);
    setFormError('');
    paymentService
      .getVatInvoice(paymentId)
      .then((res) => {
        if (res.success && res.data) {
          setInvoice(res.data);
        } else {
          setInvoice(null);
        }
      })
      .catch(() => {
        // Not yet issued or error: fallback to form mode
        setInvoice(null);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [isOpen, paymentId, initialVatInvoice]);

  if (!isOpen) return null;

  const validateTaxCode = (mst: string): boolean => {
    const clean = mst.trim();
    // Vietnamese Tax Code: 10 digits or 10 digits-3 digits
    const mstRegex = /^[0-9]{10}(-[0-9]{3})?$/;
    return mstRegex.test(clean);
  };

  const handleIssueInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!companyName.trim()) {
      setFormError('Vui lòng nhập tên công ty hoặc đơn vị mua hàng.');
      return;
    }

    if (!taxCode.trim() || !validateTaxCode(taxCode)) {
      setFormError('Mã số thuế không hợp lệ (gồm 10 số hoặc 13 số dạng xxxxxxxxxx-xxx).');
      return;
    }

    if (!address.trim()) {
      setFormError('Vui lòng nhập địa chỉ trụ sở công ty.');
      return;
    }

    if (!email.trim() || !email.includes('@')) {
      setFormError('Vui lòng nhập địa chỉ email hợp lệ để nhận hóa đơn điện tử.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: CreateVatInvoiceRequest = {
        buyerCompanyName: companyName.trim(),
        buyerTaxCode: taxCode.trim(),
        buyerAddress: address.trim(),
        buyerEmail: email.trim(),
        buyerName: buyerName.trim() || undefined,
      };

      const res = await paymentService.createVatInvoice(paymentId, payload);
      if (res.success && res.data) {
        setInvoice(res.data);
        toast.success('Xuất hóa đơn điện tử VAT thành công! Hóa đơn đã được gửi tới email của bạn.');
      } else {
        setFormError(res.message || 'Không thể tạo hóa đơn VAT. Vui lòng thử lại.');
      }
    } catch (err: any) {
      setFormError(err.message || 'Lỗi xử lý yêu cầu xuất hóa đơn điện tử.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrint = async () => {
    try {
      const res = await paymentService.getVatInvoiceHtml(paymentId);
      if (res.success && res.data) {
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
    }
  };

  const handleCopyInvoiceNumber = () => {
    if (!invoice) return;
    const fullNo = `${invoice.invoiceSerial}-${invoice.invoiceNumber}`;
    navigator.clipboard.writeText(fullNo);
    setCopied(true);
    toast.success('Đã sao chép ký hiệu và số hóa đơn');
    setTimeout(() => setCopied(false), 2000);
  };

  const formatCurrency = (val?: number) => {
    if (typeof val !== 'number') return '0 ₫';
    return `${val.toLocaleString('vi-VN')} ₫`;
  };

  const formatDateTime = (dateStr?: string) => {
    if (!dateStr) return '—';
    try {
      return new Date(dateStr).toLocaleString('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[var(--border-main)] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center">
              <Building2 size={18} />
            </div>
            <div>
              <h3 className="font-bold text-sm text-[var(--text-main)]">
                {invoice ? 'Hóa đơn điện tử GTGT (VAT Invoice)' : 'Yêu cầu xuất hóa đơn điện tử VAT'}
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                Chuẩn Nghị định 123/2020/NĐ-CP &amp; Thông tư 78/2021/TT-BTC
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 text-xs">
          {isLoading ? (
            <div className="py-16 text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-[var(--primary)]" />
              <p className="text-[var(--text-muted)]">Đang tải thông tin hóa đơn điện tử...</p>
            </div>
          ) : invoice ? (
            /* ================= VIEW INVOICE MODE ================= */
            <div className="space-y-5">
              {/* Top Banner */}
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between">
                <div className="flex items-center gap-2 text-emerald-400 font-bold">
                  <ShieldCheck size={18} />
                  <span>Hóa đơn điện tử hợp lệ &amp; đã phát hành</span>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-bold text-[10px] uppercase tracking-wider">
                  {invoice.status}
                </span>
              </div>

              {/* Invoice Meta Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
                <div>
                  <span className="text-[var(--text-muted)] block text-[11px]">Ký hiệu mẫu (Serial):</span>
                  <span className="font-bold text-[var(--text-main)] text-sm">{invoice.invoiceSerial}</span>
                </div>
                <div>
                  <span className="text-[var(--text-muted)] block text-[11px]">Số hóa đơn:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-[var(--primary)] text-sm tabular-nums">
                      {invoice.invoiceNumber}
                    </span>
                    <button
                      onClick={handleCopyInvoiceNumber}
                      className="p-1 rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--primary)] cursor-pointer"
                      title="Sao chép số HĐ"
                    >
                      {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                    </button>
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <span className="text-[var(--text-muted)] block text-[11px]">Ngày lập:</span>
                  <span className="font-medium text-[var(--text-main)]">{formatDateTime(invoice.issuedAt)}</span>
                </div>
              </div>

              {/* Seller & Buyer Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Seller */}
                <div className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-2">
                  <span className="text-[10px] font-bold tracking-wider text-[var(--text-muted)] uppercase block">
                    Đơn vị bán hàng
                  </span>
                  <div className="font-bold text-[var(--text-main)] leading-snug">{invoice.sellerName}</div>
                  <div className="text-[var(--text-muted)]">
                    MST: <span className="font-bold text-[var(--text-main)] tabular-nums">{invoice.sellerTaxCode}</span>
                  </div>
                  <div className="text-[var(--text-muted)] leading-relaxed">{invoice.sellerAddress}</div>
                  {invoice.sellerPhone && (
                    <div className="text-[var(--text-muted)]">Hotline: {invoice.sellerPhone}</div>
                  )}
                </div>

                {/* Buyer */}
                <div className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-2">
                  <span className="text-[10px] font-bold tracking-wider text-[var(--text-muted)] uppercase block">
                    Đơn vị mua hàng
                  </span>
                  <div className="font-bold text-[var(--text-main)] leading-snug">{invoice.buyerCompanyName}</div>
                  <div className="text-[var(--text-muted)]">
                    MST: <span className="font-bold text-[var(--text-main)] tabular-nums">{invoice.buyerTaxCode}</span>
                  </div>
                  <div className="text-[var(--text-muted)] leading-relaxed">{invoice.buyerAddress}</div>
                  <div className="text-[var(--text-muted)] flex items-center gap-1.5 pt-1">
                    <Mail size={12} className="text-[var(--primary)]" />
                    <span className="font-medium text-[var(--text-main)]">{invoice.buyerEmail}</span>
                  </div>
                </div>
              </div>

              {/* Financial Breakdown Table */}
              <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] overflow-hidden">
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-[var(--text-muted)]">
                    <span>Tổng tiền chưa thuế:</span>
                    <span className="font-medium text-[var(--text-main)] tabular-nums">
                      {formatCurrency(invoice.amountBeforeTax)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[var(--text-muted)]">
                    <span>Thuế suất GTGT ({(invoice.vatRate * 100).toFixed(0)}%):</span>
                    <span className="font-medium text-[var(--text-main)] tabular-nums">
                      {formatCurrency(invoice.vatAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2.5 border-t border-[var(--border-main)]">
                    <span className="font-bold text-sm text-[var(--text-main)]">Tổng tiền thanh toán (đã có thuế):</span>
                    <span className="font-black text-base text-[var(--primary)] tabular-nums">
                      {formatCurrency(invoice.totalAmount)}
                    </span>
                  </div>
                  <div className="pt-2 text-[11px] text-[var(--text-muted)] italic border-t border-[var(--border-main)]/50">
                    Số tiền viết bằng chữ: <span className="font-bold not-italic text-[var(--text-main)]">{invoice.amountInWords}</span>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-3 pt-2 print:hidden">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="flex-1 py-3 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-main)] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Printer size={16} />
                  <span>In hóa đơn A4</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-semibold flex items-center justify-center gap-2 transition-all shadow-md shadow-[var(--primary-glow)] cursor-pointer"
                >
                  <span>Hoàn tất</span>
                </button>
              </div>
            </div>
          ) : (
            /* ================= CREATE INVOICE FORM ================= */
            <form onSubmit={handleIssueInvoice} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-300 text-[11px] leading-relaxed">
                Hóa đơn giá trị gia tăng điện tử sẽ được khởi tạo trực tiếp từ mã giao dịch thanh toán hợp lệ và tự động chuyển đến email kế toán của quý công ty.
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0 text-rose-400" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-main)] mb-1">
                    Tên doanh nghiệp / Đơn vị mua hàng <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="VD: CÔNG TY TNHH CÔNG NGHỆ XANH VIỆT NAM"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-main)] mb-1">
                      Mã số thuế (MST) <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={taxCode}
                      onChange={(e) => setTaxCode(e.target.value)}
                      placeholder="VD: 0318999888"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)] tabular-nums"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-main)] mb-1">
                      Email nhận hóa đơn điện tử <span className="text-rose-400">*</span>
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ketoan@congty.com"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-main)] mb-1">
                    Địa chỉ trụ sở công ty <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="VD: Tòa nhà Bitexco, Số 2 Hải Triều, P. Bến Nghé, Quận 1, TP. HCM"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-main)] mb-1">
                    Người liên hệ / Đại diện mua hàng (không bắt buộc)
                  </label>
                  <input
                    type="text"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="VD: Nguyễn Văn A"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center gap-3 pt-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-3 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-main)] font-semibold transition-colors cursor-pointer"
                >
                  Hủy bỏ
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-semibold flex items-center justify-center gap-2 transition-all shadow-md shadow-[var(--primary-glow)] disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Đang khởi tạo HĐ...</span>
                    </>
                  ) : (
                    <>
                      <FileText size={16} />
                      <span>Xuất hóa đơn VAT</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

