import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { toast } from 'sonner';
import { VatInvoiceModal } from '../VatInvoiceModal';
import { paymentService, VatInvoiceDto } from '@/services/api/payment.service';

vi.mock('@/services/api/payment.service', () => ({
  paymentService: {
    getVatInvoice: vi.fn(),
    createVatInvoice: vi.fn(),
    getVatInvoiceHtml: vi.fn(),
    resendVatInvoiceEmail: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('VatInvoiceModal', () => {
  const paymentId = 'pay-abc-123';
  const onClose = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders nothing when isOpen is false', () => {
    const { container } = render(
      <VatInvoiceModal paymentId={paymentId} isOpen={false} onClose={onClose} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders Individual (retail) form by default when no existing invoice found', async () => {
    vi.mocked(paymentService.getVatInvoice).mockResolvedValue({
      success: false,
      message: 'Not found',
    } as any);

    render(<VatInvoiceModal paymentId={paymentId} isOpen={true} onClose={onClose} />);

    await waitFor(() => {
      expect(screen.getByText('Yêu cầu xuất hóa đơn điện tử VAT')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Khách lẻ \(Cá nhân\)/i })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByPlaceholderText(/0901234567/i)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/canhan@example.com/i)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/12 chữ số/i)).toBeInTheDocument();
    });

    // Individual form must NOT require Tax Code or Company Address
    expect(screen.queryByPlaceholderText(/0318999888/i)).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/CÔNG TY TNHH/i)).not.toBeInTheDocument();
  });

  it('submits Individual form with optional CCCD and renders simplified retail invoice view', async () => {
    vi.mocked(paymentService.getVatInvoice).mockResolvedValue({
      success: false,
      message: 'Not found',
    } as any);

    const createdRetail: VatInvoiceDto = {
      id: 'inv-ind-1',
      invoiceNumber: '0000012',
      invoiceSerial: '1C26TML',
      invoiceType: 'Individual',
      paymentId,
      sellerName: 'CÔNG TY CP SMART PARKING',
      sellerTaxCode: '0318999888',
      sellerAddress: 'Khu CNC, TP. Thủ Đức',
      sellerPhone: '1900 8888',
      buyerCompanyName: null,
      buyerTaxCode: null,
      buyerAddress: null,
      buyerEmail: 'khach@example.com',
      buyerName: 'Nguyễn Văn A',
      buyerPhone: '0901234567',
      buyerCitizenId: '079099001234',
      preTaxAmount: 45455,
      vatRate: 0.1,
      vatAmount: 4545,
      totalAmount: 50000,
      amountInWords: 'Năm mươi nghìn đồng chẵn',
      status: 'Issued',
      issuedAtUtc: '2026-11-20T09:00:00Z',
    };

    vi.mocked(paymentService.createVatInvoice).mockResolvedValue({
      success: true,
      message: 'Created',
      data: createdRetail,
    });

    render(<VatInvoiceModal paymentId={paymentId} isOpen={true} onClose={onClose} />);

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/0901234567/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/0901234567/i), {
      target: { value: '0901234567' },
    });
    fireEvent.change(screen.getByPlaceholderText(/canhan@example.com/i), {
      target: { value: 'khach@example.com' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Nguyễn Văn A/i), {
      target: { value: 'Nguyễn Văn A' },
    });
    fireEvent.change(screen.getByPlaceholderText(/12 chữ số/i), {
      target: { value: '079099001234' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Xuất hóa đơn VAT/i }));

    await waitFor(() => {
      expect(paymentService.createVatInvoice).toHaveBeenCalledWith(paymentId, {
        invoiceType: 'Individual',
        buyerPhone: '0901234567',
        buyerEmail: 'khach@example.com',
        buyerName: 'Nguyễn Văn A',
        buyerCitizenId: '079099001234',
      });
      expect(screen.getByText('1C26TML')).toBeInTheDocument();
      expect(screen.getByText('0000012')).toBeInTheDocument();
      expect(screen.getByText('079099001234')).toBeInTheDocument();
      expect(screen.getByText('45.455 ₫')).toBeInTheDocument();
      expect(screen.getByText('4.545 ₫')).toBeInTheDocument();
      expect(screen.getByText('50.000 ₫')).toBeInTheDocument();
    });
  });

  it('validates invalid CCCD on Individual tab without calling API', async () => {
    vi.mocked(paymentService.getVatInvoice).mockResolvedValue({
      success: false,
      message: 'Not found',
    } as any);

    render(<VatInvoiceModal paymentId={paymentId} isOpen={true} onClose={onClose} />);

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/0901234567/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/0901234567/i), { target: { value: '0901234567' } });
    fireEvent.change(screen.getByPlaceholderText(/canhan@example.com/i), { target: { value: 'khach@example.com' } });
    fireEvent.change(screen.getByPlaceholderText(/12 chữ số/i), { target: { value: '12345' } });

    fireEvent.click(screen.getByRole('button', { name: /Xuất hóa đơn VAT/i }));

    await waitFor(() => {
      expect(screen.getByText(/Số CCCD không hợp lệ/i)).toBeInTheDocument();
    });
    expect(paymentService.createVatInvoice).not.toHaveBeenCalled();
  });

  it('switches to Corporate tab, validates tax code, and submits corporate invoice', async () => {
    vi.mocked(paymentService.getVatInvoice).mockResolvedValue({
      success: false,
      message: 'Not found',
    } as any);

    const mockCreatedInvoice: VatInvoiceDto = {
      id: 'inv-1',
      invoiceNumber: '0000001',
      invoiceSerial: '1C26TMM',
      invoiceType: 'Corporate',
      paymentId,
      sellerName: 'CÔNG TY CP SMART PARKING',
      sellerTaxCode: '0318999888',
      sellerAddress: 'Khu CNC, TP. Thủ Đức',
      sellerPhone: '1900 8888',
      buyerCompanyName: 'Công ty TNHH Phần Mềm X',
      buyerTaxCode: '0101248141',
      buyerAddress: '123 Duy Tân, Hà Nội',
      buyerEmail: 'acc@x.com',
      preTaxAmount: 50000,
      vatRate: 0.1,
      vatAmount: 5000,
      totalAmount: 55000,
      amountInWords: 'Năm mươi lăm nghìn đồng chẵn',
      status: 'Issued',
      issuedAtUtc: '2026-11-20T12:00:00Z',
    };

    vi.mocked(paymentService.createVatInvoice).mockResolvedValue({
      success: true,
      message: 'Created',
      data: mockCreatedInvoice,
    });

    render(<VatInvoiceModal paymentId={paymentId} isOpen={true} onClose={onClose} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Doanh nghiệp \(Công ty\)/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Doanh nghiệp \(Công ty\)/i }));

    fireEvent.change(screen.getByPlaceholderText(/CÔNG TY TNHH/i), {
      target: { value: 'Công ty TNHH Phần Mềm X' },
    });
    fireEvent.change(screen.getByPlaceholderText(/0318999888/i), {
      target: { value: '123' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Tòa nhà Bitexco/i), {
      target: { value: '123 Duy Tân, Hà Nội' },
    });
    fireEvent.change(screen.getByPlaceholderText(/ketoan@congty.com/i), {
      target: { value: 'acc@x.com' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Xuất hóa đơn VAT/i }));

    await waitFor(() => {
      expect(screen.getByText(/Mã số thuế không hợp lệ/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/0318999888/i), {
      target: { value: '0101248141' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Xuất hóa đơn VAT/i }));

    await waitFor(() => {
      expect(paymentService.createVatInvoice).toHaveBeenCalledWith(paymentId, {
        invoiceType: 'Corporate',
        buyerCompanyName: 'Công ty TNHH Phần Mềm X',
        buyerTaxCode: '0101248141',
        buyerAddress: '123 Duy Tân, Hà Nội',
        buyerEmail: 'acc@x.com',
        buyerName: undefined,
        buyerPhone: undefined,
      });
      expect(screen.getByText('1C26TMM')).toBeInTheDocument();
      expect(screen.getByText('0000001')).toBeInTheDocument();
      expect(screen.getByText('50.000 ₫')).toBeInTheDocument();
      expect(screen.getByText('5.000 ₫')).toBeInTheDocument();
      expect(screen.getByText('55.000 ₫')).toBeInTheDocument();
    });
  });

  it('renders invoice details directly when initialVatInvoice uses canonical preTaxAmount and issuedAtUtc', () => {
    const initialInvoice: VatInvoiceDto = {
      id: 'inv-existing',
      invoiceNumber: '0000099',
      invoiceSerial: '1C26TMM',
      invoiceType: 'Corporate',
      paymentId,
      sellerName: 'CÔNG TY CP SMART PARKING',
      sellerTaxCode: '0318999888',
      sellerAddress: 'Khu CNC, TP. Thủ Đức',
      sellerPhone: '1900 8888',
      buyerCompanyName: 'Công ty Cổ Phần Alpha',
      buyerTaxCode: '0301122334',
      buyerAddress: '456 Lê Duẩn, Q1, HCM',
      buyerEmail: 'alpha@corp.vn',
      preTaxAmount: 100000,
      vatRate: 0.1,
      vatAmount: 10000,
      totalAmount: 110000,
      amountInWords: 'Một trăm mười nghìn đồng chẵn',
      status: 'Issued',
      issuedAtUtc: '2026-11-20T12:00:00Z',
    };

    render(
      <VatInvoiceModal
        paymentId={paymentId}
        isOpen={true}
        onClose={onClose}
        initialVatInvoice={initialInvoice}
      />
    );

    expect(screen.getByText('0000099')).toBeInTheDocument();
    expect(screen.getByText('Công ty Cổ Phần Alpha')).toBeInTheDocument();
    expect(screen.getByText('100.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('10.000 ₫')).toBeInTheDocument();
    expect(screen.getByText('110.000 ₫')).toBeInTheDocument();
    expect(screen.queryByText('—')).not.toBeInTheDocument();
  });

  it('calls onClose when clicking close button or complete button', () => {
    const initialInvoice: VatInvoiceDto = {
      id: 'inv-1',
      invoiceNumber: '0000001',
      invoiceSerial: '1C26TMM',
      invoiceType: 'Corporate',
      paymentId,
      sellerName: 'Smart Parking',
      sellerTaxCode: '0318999888',
      sellerAddress: 'HCM',
      buyerCompanyName: 'Buyer Co',
      buyerTaxCode: '0301122334',
      buyerAddress: 'HCM',
      buyerEmail: 'b@co.com',
      preTaxAmount: 50000,
      vatRate: 0.1,
      vatAmount: 5000,
      totalAmount: 55000,
      amountInWords: 'Năm mươi lăm nghìn đồng',
      status: 'Issued',
      issuedAtUtc: '2026-11-20T12:00:00Z',
    };

    render(
      <VatInvoiceModal
        paymentId={paymentId}
        isOpen={true}
        onClose={onClose}
        initialVatInvoice={initialInvoice}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Đóng/i }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Hoàn tất/i }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('validates form fields, handles API failures, and switches tabs with defaultCorporate props', async () => {
    vi.mocked(paymentService.getVatInvoice).mockRejectedValueOnce(new Error('Load failed'));

    render(
      <VatInvoiceModal
        paymentId={paymentId}
        isOpen={true}
        onClose={onClose}
        defaultCompanyName="Công ty Mặc Định"
      />
    );

    // Starts on Corporate tab because defaultCompanyName is provided
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Doanh nghiệp \(Công ty\)/i })).toHaveAttribute('aria-pressed', 'true');
    });

    // 1. Missing/invalid email
    fireEvent.change(screen.getByPlaceholderText(/ketoan@congty.com/i), { target: { value: 'invalid-email' } });
    fireEvent.click(screen.getByRole('button', { name: /Xuất hóa đơn VAT/i }));
    expect(await screen.findByText(/Vui lòng nhập địa chỉ email hợp lệ/i)).toBeInTheDocument();

    // Fix email -> 2. Empty company name
    fireEvent.change(screen.getByPlaceholderText(/ketoan@congty.com/i), { target: { value: 'valid@corp.vn' } });
    fireEvent.change(screen.getByPlaceholderText(/CÔNG TY TNHH/i), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /Xuất hóa đơn VAT/i }));
    expect(await screen.findByText(/Vui lòng nhập tên công ty/i)).toBeInTheDocument();

    // Fill company & valid 13-digit tax code -> 3. Missing address
    fireEvent.change(screen.getByPlaceholderText(/CÔNG TY TNHH/i), { target: { value: 'Công ty B' } });
    fireEvent.change(screen.getByPlaceholderText(/0318999888/i), { target: { value: '0318999888-001' } });
    fireEvent.click(screen.getByRole('button', { name: /Xuất hóa đơn VAT/i }));
    expect(await screen.findByText(/Vui lòng nhập địa chỉ trụ sở công ty/i)).toBeInTheDocument();

    // Fill address -> 4. Invalid optional corporate phone
    fireEvent.change(screen.getByPlaceholderText(/Tòa nhà Bitexco/i), { target: { value: '10 Nguyễn Huệ' } });
    fireEvent.change(screen.getByPlaceholderText(/0901234567/i), { target: { value: '12345' } });
    fireEvent.click(screen.getByRole('button', { name: /Xuất hóa đơn VAT/i }));
    expect(await screen.findByText(/Số điện thoại liên hệ không hợp lệ/i)).toBeInTheDocument();

    // Valid optional phone + buyerName -> 5. API returns success: false without message
    fireEvent.change(screen.getByPlaceholderText(/0901234567/i), { target: { value: '0901 234 567' } });
    fireEvent.change(screen.getByPlaceholderText(/Nguyễn Văn A/i), { target: { value: 'Trần Đại Diện' } });
    vi.mocked(paymentService.createVatInvoice).mockResolvedValueOnce({
      success: false,
      message: '',
    } as any);
    fireEvent.click(screen.getByRole('button', { name: /Xuất hóa đơn VAT/i }));
    expect(await screen.findByText('Không thể tạo hóa đơn VAT. Vui lòng thử lại.')).toBeInTheDocument();

    // 6. API throws exception
    vi.mocked(paymentService.createVatInvoice).mockRejectedValueOnce({});
    fireEvent.click(screen.getByRole('button', { name: /Xuất hóa đơn VAT/i }));
    expect(await screen.findByText('Lỗi xử lý yêu cầu xuất hóa đơn điện tử.')).toBeInTheDocument();

    // Switch to Individual tab -> clears error & validates invalid individual phone
    fireEvent.click(screen.getByRole('button', { name: /Khách lẻ \(Cá nhân\)/i }));
    expect(screen.queryByText('Lỗi xử lý yêu cầu xuất hóa đơn điện tử.')).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/0901234567/i), { target: { value: 'bad-phone' } });
    fireEvent.click(screen.getByRole('button', { name: /Xuất hóa đơn VAT/i }));
    expect(await screen.findByText(/Số điện thoại không hợp lệ/i)).toBeInTheDocument();
  });

  it('fetches existing invoice on open, copies invoice number, and prints via HTML popup or window.print fallbacks', async () => {
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
    const windowPrintSpy = vi.spyOn(window, 'print').mockImplementation(() => {});

    // Corporate invoice with optional buyerName/buyerPhone, fetched via getVatInvoice
    const fetchedInvoice: VatInvoiceDto = {
      id: 'inv-fetched',
      invoiceNumber: '0000888',
      invoiceSerial: '1C26TAA',
      invoiceType: 'Corporate',
      paymentId,
      sellerName: 'Smart Parking',
      sellerTaxCode: '0318999888',
      sellerAddress: 'HCM',
      buyerCompanyName: 'Công ty Z',
      buyerTaxCode: '0301122334',
      buyerAddress: 'Q1, HCM',
      buyerEmail: 'z@co.vn',
      buyerName: 'Lê Đại Diện',
      buyerPhone: '0909888777',
      vatRate: 0,
      vatAmount: Number.NaN,
      totalAmount: 110000,
      amountInWords: 'Một trăm mười nghìn đồng',
      status: 'Issued',
    };
    vi.mocked(paymentService.getVatInvoice).mockResolvedValueOnce({
      success: true,
      data: fetchedInvoice,
    } as any);

    const { rerender } = render(
      <VatInvoiceModal paymentId={paymentId} isOpen={true} onClose={onClose} />
    );

    expect(await screen.findByText('0000888')).toBeInTheDocument();
    expect(screen.getByText('Lê Đại Diện')).toBeInTheDocument();
    expect(screen.getByText(/0909888777/)).toBeInTheDocument();
    // Missing issuedAt renders '—' and NaN vatAmount renders '0 ₫'
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('0 ₫')).toBeInTheDocument();

    // Copy invoice serial + number
    fireEvent.click(screen.getByTitle('Sao chép số HĐ'));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('1C26TAA-0000888');

    // Print case 1: getVatInvoiceHtml succeeds and popup window opens
    const mockPopup = {
      document: { write: vi.fn(), close: vi.fn() },
      focus: vi.fn(),
      print: vi.fn(),
    };
    const openSpy = vi.spyOn(window, 'open').mockReturnValueOnce(mockPopup as any);
    vi.mocked(paymentService.getVatInvoiceHtml).mockResolvedValueOnce({
      success: true,
      data: '<html><body>Invoice</body></html>',
    } as any);

    fireEvent.click(screen.getByRole('button', { name: /In hóa đơn A4/i }));
    await waitFor(() => expect(mockPopup.document.write).toHaveBeenCalledWith('<html><body>Invoice</body></html>'));
    await waitFor(() => expect(mockPopup.print).toHaveBeenCalled(), { timeout: 2000 });

    // Print case 2: getVatInvoiceHtml succeeds but popup blocked (window.open -> null)
    openSpy.mockReturnValueOnce(null);
    vi.mocked(paymentService.getVatInvoiceHtml).mockResolvedValueOnce({
      success: true,
      data: '<html></html>',
    } as any);
    fireEvent.click(screen.getByRole('button', { name: /In hóa đơn A4/i }));
    await waitFor(() => expect(windowPrintSpy).toHaveBeenCalledTimes(1));

    // Print case 3: getVatInvoiceHtml returns success: false
    vi.mocked(paymentService.getVatInvoiceHtml).mockResolvedValueOnce({ success: false } as any);
    fireEvent.click(screen.getByRole('button', { name: /In hóa đơn A4/i }));
    await waitFor(() => expect(windowPrintSpy).toHaveBeenCalledTimes(2));

    // Print case 4: getVatInvoiceHtml rejects + inferred Individual view without invoiceType/buyerName
    vi.mocked(paymentService.getVatInvoiceHtml).mockRejectedValueOnce(new Error('fail'));
    rerender(
      <VatInvoiceModal
        paymentId={paymentId}
        isOpen={true}
        onClose={onClose}
        initialVatInvoice={{
          ...fetchedInvoice,
          invoiceType: undefined as any,
          buyerCompanyName: null,
          buyerTaxCode: null,
          buyerName: '',
          buyerPhone: '0901234567',
          issuedAt: '2026-11-20T10:00:00Z',
        }}
      />
    );
    const retailPrintBtn = await screen.findByRole('button', { name: /In phiếu VAT/i });
    fireEvent.click(retailPrintBtn);
    await waitFor(() => expect(windowPrintSpy).toHaveBeenCalledTimes(3));
  });

  it('resends VAT invoice email with loading state, toast success, and 60s cooldown', async () => {
    const initialInvoice: VatInvoiceDto = {
      id: 'inv-1',
      invoiceNumber: '0000001',
      invoiceSerial: '1C26TMM',
      invoiceType: 'Corporate',
      paymentId,
      sellerName: 'Smart Parking',
      sellerTaxCode: '0318999888',
      sellerAddress: 'HCM',
      buyerCompanyName: 'Buyer Co',
      buyerTaxCode: '0301122334',
      buyerAddress: 'HCM',
      buyerEmail: 'buyer@co.com',
      preTaxAmount: 50000,
      vatRate: 0.1,
      vatAmount: 5000,
      totalAmount: 55000,
      amountInWords: 'Năm mươi lăm nghìn đồng',
      status: 'Issued',
      issuedAtUtc: '2026-11-20T12:00:00Z',
    };

    let resolveResend!: (value: any) => void;
    vi.mocked(paymentService.resendVatInvoiceEmail).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveResend = resolve;
      })
    );

    vi.useFakeTimers();

    render(
      <VatInvoiceModal
        paymentId={paymentId}
        isOpen={true}
        onClose={onClose}
        initialVatInvoice={initialInvoice}
      />
    );

    const resendBtn = screen.getByRole('button', { name: /Gửi lại email/i });
    fireEvent.click(resendBtn);

    expect(screen.getByText('Đang gửi...')).toBeInTheDocument();
    expect(resendBtn).toBeDisabled();
    fireEvent.click(resendBtn);
    expect(paymentService.resendVatInvoiceEmail).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveResend({ success: true, message: 'OK', data: initialInvoice });
    });

    expect(toast.success).toHaveBeenCalledWith('Đã gửi lại hóa đơn VAT tới buyer@co.com');
    expect(screen.getByRole('button', { name: /Gửi lại email \(60s\)/i })).toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();

    // Advance 60 seconds one tick at a time / in two steps to clear cooldown
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByRole('button', { name: /Gửi lại email \(59s\)/i })).toBeDisabled();

    await act(async () => {
      vi.advanceTimersByTime(59000);
    });
    expect(screen.getByRole('button', { name: 'Gửi lại email' })).toBeEnabled();
  });

  it('handles resend VAT invoice email API errors without closing modal or starting cooldown', async () => {
    const initialInvoice: VatInvoiceDto = {
      id: 'inv-1',
      invoiceNumber: '0000001',
      invoiceSerial: '1C26TMM',
      invoiceType: 'Individual',
      paymentId,
      sellerName: 'Smart Parking',
      sellerTaxCode: '0318999888',
      sellerAddress: 'HCM',
      buyerEmail: 'khach@co.com',
      buyerPhone: '0901234567',
      preTaxAmount: 50000,
      vatRate: 0.1,
      vatAmount: 5000,
      totalAmount: 55000,
      amountInWords: 'Năm mươi lăm nghìn đồng',
      status: 'Issued',
      issuedAtUtc: '2026-11-20T12:00:00Z',
    };

    vi.mocked(paymentService.resendVatInvoiceEmail)
      .mockResolvedValueOnce({ success: false, message: 'Vượt quá số lần gửi lại' } as any)
      .mockResolvedValueOnce({ success: false, message: '' } as any)
      .mockRejectedValueOnce(new Error('SMTP timeout'))
      .mockRejectedValueOnce('unknown');

    render(
      <VatInvoiceModal
        paymentId={paymentId}
        isOpen={true}
        onClose={onClose}
        initialVatInvoice={initialInvoice}
      />
    );

    const resendBtn = screen.getByRole('button', { name: /Gửi lại email/i });

    fireEvent.click(resendBtn);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Vượt quá số lần gửi lại'));

    fireEvent.click(resendBtn);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Không thể gửi lại email hóa đơn VAT.'));

    fireEvent.click(resendBtn);
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('SMTP timeout'));

    fireEvent.click(resendBtn);
    await waitFor(() => expect(toast.error).toHaveBeenLastCalledWith('Không thể gửi lại email hóa đơn VAT.'));

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Gửi lại email' })).toBeEnabled();
  });
});
