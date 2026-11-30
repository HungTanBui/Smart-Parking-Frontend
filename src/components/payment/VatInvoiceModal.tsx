import React, { useState, useEffect } from 'react';
import {
  X,
  Building2,
  User,
  Printer,
  AlertCircle,
  Loader2,
  Mail,
  Phone,
  IdCard,
  FileText,
  ShieldCheck,
  Check,
  Copy,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  paymentService,
  VatInvoiceDto,
  VatInvoiceType,
  CreateVatInvoiceRequest,
} from '@/services/api/payment.service';
import { calculateInclusiveVat, STANDARD_VAT_RATE } from '@/utils/vat';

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
  defaultPhone?: string;
}

const VIETNAMESE_PHONE_REGEX = /^(0|\+84)[0-9]{9}$/;
const TAX_CODE_REGEX = /^[0-9]{10}(-[0-9]{3})?$/;
const CITIZEN_ID_REGEX = /^[0-9]{12}$/;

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
  defaultPhone = '',
}) => {
  const [invoice, setInvoice] = useState<VatInvoiceDto | null>(initialVatInvoice);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isResendingEmail, setIsResendingEmail] = useState<boolean>(false);
  const [resendCooldown, setResendCooldown] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);

  const [invoiceType, setInvoiceType] = useState<VatInvoiceType>(
    defaultCompanyName || defaultTaxCode ? 'Corporate' : 'Individual'
  );
  const [companyName, setCompanyName] = useState<string>(defaultCompanyName);
  const [taxCode, setTaxCode] = useState<string>(defaultTaxCode);
  const [address, setAddress] = useState<string>(defaultAddress);
  const [email, setEmail] = useState<string>(defaultEmail);
  const [buyerName, setBuyerName] = useState<string>(defaultBuyerName);
  const [phone, setPhone] = useState<string>(defaultPhone);
  const [citizenId, setCitizenId] = useState<string>('');
  const [formError, setFormError] = useState<string>('');

  useEffect(() => {
    if (!isOpen || !paymentId) return;

    if (initialVatInvoice) {
      setInvoice(initialVatInvoice);
      return;
    }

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
        setInvoice(null);
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [isOpen, paymentId, initialVatInvoice]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  if (!isOpen) return null;

  const normalizePhone = (raw: string): string => raw.replace(/[\s-]/g, '').trim();

  const handleSelectType = (nextType: VatInvoiceType) => {
    setInvoiceType(nextType);
    setFormError('');
  };

  const handleIssueInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setFormError('Vui lòng nhập địa chỉ email hợp lệ để nhận hóa đơn điện tử.');
      return;
    }

    let payload: CreateVatInvoiceRequest;

    if (invoiceType === 'Individual') {
      const cleanPhone = normalizePhone(phone);
      if (!cleanPhone || !VIETNAMESE_PHONE_REGEX.test(cleanPhone)) {
        setFormError('Số điện thoại không hợp lệ (gồm 10 chữ số, VD: 0901234567 hoặc +84901234567).');
        return;
      }

      const cleanCitizenId = citizenId.trim();
      if (cleanCitizenId && !CITIZEN_ID_REGEX.test(cleanCitizenId)) {
        setFormError('Số CCCD không hợp lệ (nếu nhập phải gồm đúng 12 chữ số).');
        return;
      }

      payload = {
        invoiceType: 'Individual',
        buyerPhone: cleanPhone,
        buyerEmail: trimmedEmail,
        buyerName: buyerName.trim() || undefined,
        buyerCitizenId: cleanCitizenId || undefined,
      };
    } else {
      if (!companyName.trim()) {
        setFormError('Vui lòng nhập tên công ty hoặc đơn vị mua hàng.');
        return;
      }

      if (!taxCode.trim() || !TAX_CODE_REGEX.test(taxCode.trim())) {
        setFormError('Mã số thuế không hợp lệ (gồm 10 số hoặc 13 số dạng xxxxxxxxxx-xxx).');
        return;
      }

      if (!address.trim()) {
        setFormError('Vui lòng nhập địa chỉ trụ sở công ty.');
        return;
      }

      const cleanPhone = normalizePhone(phone);
      if (cleanPhone && !VIETNAMESE_PHONE_REGEX.test(cleanPhone)) {
        setFormError('Số điện thoại liên hệ không hợp lệ (VD: 0901234567).');
        return;
      }

      payload = {
        invoiceType: 'Corporate',
        buyerCompanyName: companyName.trim(),
        buyerTaxCode: taxCode.trim(),
        buyerAddress: address.trim(),
        buyerEmail: trimmedEmail,
        buyerName: buyerName.trim() || undefined,
        buyerPhone: cleanPhone || undefined,
      };
    }

    setIsSubmitting(true);
    try {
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

  const handleResendEmail = async () => {
    if (isResendingEmail || resendCooldown > 0 || !invoice) return;
    setIsResendingEmail(true);
    try {
      const res = await paymentService.resendVatInvoiceEmail(paymentId);
      if (res.success) {
        toast.success(`Đã gửi lại hóa đơn VAT tới ${invoice.buyerEmail}`);
        setResendCooldown(60);
      } else {
        toast.error(res.message || 'Không thể gửi lại email hóa đơn VAT.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error && err.message ? err.message : 'Không thể gửi lại email hóa đơn VAT.';
      toast.error(msg);
    } finally {
      setIsResendingEmail(false);
    }
  };

  const formatCurrency = (val?: number) => {
    if (typeof val !== 'number' || Number.isNaN(val)) return '0 ₫';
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

  const isIndividualView = Boolean(
    invoice &&
      (invoice.invoiceType === 'Individual' ||
        (!invoice.buyerCompanyName && !invoice.buyerTaxCode && invoice.buyerPhone))
  );

  const fallbackVat = invoice
    ? calculateInclusiveVat(invoice.totalAmount, invoice.vatRate || STANDARD_VAT_RATE)
    : null;
  const resolvedPreTax =
    invoice?.preTaxAmount ?? invoice?.amountBeforeTax ?? fallbackVat?.preTaxAmount ?? 0;
  const resolvedIssuedAt = invoice?.issuedAtUtc ?? invoice?.issuedAt;
  const resolvedVatRatePct = Math.round(((invoice?.vatRate ?? STANDARD_VAT_RATE) || STANDARD_VAT_RATE) * 100);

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
                Áp dụng VAT 10% • Chuẩn Nghị định 123/2020/NĐ-CP &amp; Thông tư 78/2021/TT-BTC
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
              <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-emerald-400 font-bold">
                  <ShieldCheck size={18} />
                  <span>
                    {isIndividualView
                      ? 'Phiếu VAT Khách lẻ hợp lệ & đã phát hành'
                      : 'Hóa đơn VAT Doanh nghiệp hợp lệ & đã phát hành'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-300 font-semibold text-[10px] uppercase tracking-wider">
                    {isIndividualView ? 'Khách lẻ' : 'Doanh nghiệp'}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-bold text-[10px] uppercase tracking-wider">
                    {invoice.status}
                  </span>
                </div>
              </div>

              {/* Invoice Meta Grid (Invoice No. only — no reference code) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
                <div>
                  <span className="text-[var(--text-muted)] block text-[11px]">Ký hiệu mẫu (Serial):</span>
                  <span className="font-bold text-[var(--text-main)] text-sm">{invoice.invoiceSerial}</span>
                </div>
                <div>
                  <span className="text-[var(--text-muted)] block text-[11px]">Số hóa đơn (Invoice No.):</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-[var(--primary)] text-sm tabular-nums">
                      {invoice.invoiceNumber}
                    </span>
                    <button
                      type="button"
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
                  <span className="font-medium text-[var(--text-main)]">{formatDateTime(resolvedIssuedAt)}</span>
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

                {/* Buyer (Individual vs Corporate) */}
                <div className="p-4 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] space-y-2">
                  <span className="text-[10px] font-bold tracking-wider text-[var(--text-muted)] uppercase block">
                    {isIndividualView ? 'Thông tin khách lẻ' : 'Đơn vị mua hàng'}
                  </span>

                  {isIndividualView ? (
                    <>
                      <div className="font-bold text-[var(--text-main)] leading-snug">
                        {invoice.buyerName || 'Khách lẻ'}
                      </div>
                      {invoice.buyerPhone && (
                        <div className="text-[var(--text-muted)] flex items-center gap-1.5">
                          <Phone size={12} className="text-[var(--primary)]" />
                          <span className="font-medium text-[var(--text-main)] tabular-nums">{invoice.buyerPhone}</span>
                        </div>
                      )}
                      {invoice.buyerCitizenId && (
                        <div className="text-[var(--text-muted)] flex items-center gap-1.5">
                          <IdCard size={12} className="text-[var(--primary)]" />
                          <span>
                            CCCD: <strong className="text-[var(--text-main)] tabular-nums">{invoice.buyerCitizenId}</strong>
                          </span>
                        </div>
                      )}
                      <div className="text-[var(--text-muted)] flex items-center gap-1.5 pt-1">
                        <Mail size={12} className="text-[var(--primary)]" />
                        <span className="font-medium text-[var(--text-main)]">{invoice.buyerEmail}</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="font-bold text-[var(--text-main)] leading-snug">{invoice.buyerCompanyName}</div>
                      <div className="text-[var(--text-muted)]">
                        MST: <span className="font-bold text-[var(--text-main)] tabular-nums">{invoice.buyerTaxCode}</span>
                      </div>
                      <div className="text-[var(--text-muted)] leading-relaxed">{invoice.buyerAddress}</div>
                      {invoice.buyerName && (
                        <div className="text-[var(--text-muted)]">
                          Đại diện: <span className="font-medium text-[var(--text-main)]">{invoice.buyerName}</span>
                        </div>
                      )}
                      {invoice.buyerPhone && (
                        <div className="text-[var(--text-muted)]">SĐT: {invoice.buyerPhone}</div>
                      )}
                      <div className="text-[var(--text-muted)] flex items-center gap-1.5 pt-1">
                        <Mail size={12} className="text-[var(--primary)]" />
                        <span className="font-medium text-[var(--text-main)]">{invoice.buyerEmail}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Financial Breakdown Table */}
              <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] overflow-hidden">
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-[var(--text-muted)]">
                    <span>Tiền trước thuế:</span>
                    <span className="font-medium text-[var(--text-main)] tabular-nums">
                      {formatCurrency(resolvedPreTax)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[var(--text-muted)]">
                    <span>Thuế VAT ({resolvedVatRatePct}%):</span>
                    <span className="font-medium text-[var(--text-main)] tabular-nums">
                      {formatCurrency(invoice.vatAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2.5 border-t border-[var(--border-main)]">
                    <span className="font-bold text-sm text-[var(--text-main)]">Tổng cộng (đã có VAT):</span>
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
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 pt-2 print:hidden">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="flex-1 py-3 px-3 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-main)] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Printer size={16} />
                  <span>{isIndividualView ? 'In phiếu VAT' : 'In hóa đơn A4'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleResendEmail}
                  disabled={isResendingEmail || resendCooldown > 0}
                  className="flex-1 py-3 px-3 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-main)] text-[var(--text-main)] font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isResendingEmail ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Đang gửi...</span>
                    </>
                  ) : (
                    <>
                      <Mail size={16} />
                      <span>{resendCooldown > 0 ? `Gửi lại email (${resendCooldown}s)` : 'Gửi lại email'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-3 px-3 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--on-primary)] font-semibold flex items-center justify-center gap-2 transition-all shadow-md shadow-[var(--primary-glow)] cursor-pointer"
                >
                  <span>Hoàn tất</span>
                </button>
              </div>
            </div>
          ) : (
            /* ================= CREATE INVOICE FORM ================= */
            <form onSubmit={handleIssueInvoice} noValidate className="space-y-4">
              {/* Classification Switcher */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-main)]">
                <button
                  type="button"
                  onClick={() => handleSelectType('Individual')}
                  aria-pressed={invoiceType === 'Individual'}
                  className={`py-2.5 px-3 rounded-xl font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    invoiceType === 'Individual'
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  <User size={15} />
                  <span>Khách lẻ (Cá nhân)</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectType('Corporate')}
                  aria-pressed={invoiceType === 'Corporate'}
                  className={`py-2.5 px-3 rounded-xl font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    invoiceType === 'Corporate'
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  <Building2 size={15} />
                  <span>Doanh nghiệp (Công ty)</span>
                </button>
              </div>

              <div className="p-3.5 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-300 text-[11px] leading-relaxed">
                {invoiceType === 'Individual'
                  ? 'Phiếu VAT rút gọn cho khách lẻ (VAT 10%): không cần Mã số thuế hay Địa chỉ công ty, chỉ dùng Số hóa đơn (Invoice No.) và thông tin liên hệ. CCCD là tùy chọn nếu cần thanh toán công tác phí.'
                  : 'Hóa đơn GTGT đầy đủ chuẩn Thông tư 78 (VAT 10%) dành cho tổ chức/doanh nghiệp kê khai thuế.'}
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0 text-rose-400" />
                  <span>{formError}</span>
                </div>
              )}

              {invoiceType === 'Individual' ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-[var(--text-main)] mb-1">
                        Số điện thoại <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="VD: 0901234567"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)] tabular-nums"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[var(--text-main)] mb-1">
                        Email nhận hóa đơn <span className="text-rose-400">*</span>
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="canhan@example.com"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-[var(--text-main)] mb-1">
                        Họ và tên người mua (tùy chọn)
                      </label>
                      <input
                        type="text"
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder="VD: Nguyễn Văn A"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[var(--text-main)] mb-1">
                        Số CCCD (tùy chọn — dùng cho công tác phí)
                      </label>
                      <input
                        type="text"
                        value={citizenId}
                        onChange={(e) => setCitizenId(e.target.value)}
                        placeholder="12 chữ số (VD: 079099001234)"
                        maxLength={12}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)] tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              ) : (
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-[var(--text-main)] mb-1">
                        Người liên hệ / Đại diện (tùy chọn)
                      </label>
                      <input
                        type="text"
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder="VD: Nguyễn Văn A"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[var(--text-main)] mb-1">
                        Số điện thoại liên hệ (tùy chọn)
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="VD: 0901234567"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border-main)] text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)] tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              )}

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
