import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { VatInvoiceModal } from '../VatInvoiceModal';
import { paymentService, VatInvoiceDto } from '@/services/api/payment.service';

vi.mock('@/services/api/payment.service', () => ({
  paymentService: {
    getVatInvoice: vi.fn(),
    createVatInvoice: vi.fn(),
    getVatInvoiceHtml: vi.fn(),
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
});
