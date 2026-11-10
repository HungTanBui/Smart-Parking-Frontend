import React from 'react';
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

  it('renders form when no existing invoice found', async () => {
    vi.mocked(paymentService.getVatInvoice).mockResolvedValue({
      success: false,
      message: 'Not found',
    } as any);

    render(<VatInvoiceModal paymentId={paymentId} isOpen={true} onClose={onClose} />);

    await waitFor(() => {
      expect(screen.getByText('Yêu cầu xuất hóa đơn điện tử VAT')).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/CÔNG TY TNHH/i)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/0318999888/i)).toBeInTheDocument();
    });
  });

  it('validates invalid tax code and shows error message', async () => {
    vi.mocked(paymentService.getVatInvoice).mockResolvedValue({
      success: false,
      message: 'Not found',
    } as any);

    render(<VatInvoiceModal paymentId={paymentId} isOpen={true} onClose={onClose} />);

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/CÔNG TY TNHH/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/CÔNG TY TNHH/i), {
      target: { value: 'Công ty ABC' },
    });
    fireEvent.change(screen.getByPlaceholderText(/0318999888/i), {
      target: { value: '123' }, // invalid tax code (too short)
    });
    fireEvent.change(screen.getByPlaceholderText(/Tòa nhà Bitexco/i), {
      target: { value: '123 Đường ABC, Q1, HCM' },
    });
    fireEvent.change(screen.getByPlaceholderText(/ketoan@congty.com/i), {
      target: { value: 'acc@abc.com' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Xuất hóa đơn VAT/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Mã số thuế không hợp lệ/i)
      ).toBeInTheDocument();
    });
    expect(paymentService.createVatInvoice).not.toHaveBeenCalled();
  });

  it('submits valid form, creates invoice, and displays invoice view', async () => {
    vi.mocked(paymentService.getVatInvoice).mockResolvedValue({
      success: false,
      message: 'Not found',
    } as any);

    const mockCreatedInvoice: VatInvoiceDto = {
      id: 'inv-1',
      invoiceNumber: '0000001',
      invoiceSerial: '1C26TMM',
      paymentId,
      transactionReference: 'TXN123',
      sellerName: 'CÔNG TY CP SMART PARKING',
      sellerTaxCode: '0318999888',
      sellerAddress: 'Khu CNC, TP. Thủ Đức',
      sellerPhone: '1900 8888',
      buyerCompanyName: 'Công ty TNHH Phần Mềm X',
      buyerTaxCode: '0101248141',
      buyerAddress: '123 Duy Tân, Hà Nội',
      buyerEmail: 'acc@x.com',
      amountBeforeTax: 46296,
      vatRate: 0.08,
      vatAmount: 3704,
      totalAmount: 50000,
      amountInWords: 'Năm mươi nghìn đồng chẵn',
      status: 'Issued',
      issuedAt: '2026-11-10T12:00:00Z',
    };

    vi.mocked(paymentService.createVatInvoice).mockResolvedValue({
      success: true,
      message: 'Created',
      data: mockCreatedInvoice,
    });

    render(<VatInvoiceModal paymentId={paymentId} isOpen={true} onClose={onClose} />);

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/CÔNG TY TNHH/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText(/CÔNG TY TNHH/i), {
      target: { value: 'Công ty TNHH Phần Mềm X' },
    });
    fireEvent.change(screen.getByPlaceholderText(/0318999888/i), {
      target: { value: '0101248141' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Tòa nhà Bitexco/i), {
      target: { value: '123 Duy Tân, Hà Nội' },
    });
    fireEvent.change(screen.getByPlaceholderText(/ketoan@congty.com/i), {
      target: { value: 'acc@x.com' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Xuất hóa đơn VAT/i }));

    await waitFor(() => {
      expect(paymentService.createVatInvoice).toHaveBeenCalledWith(paymentId, {
        buyerCompanyName: 'Công ty TNHH Phần Mềm X',
        buyerTaxCode: '0101248141',
        buyerAddress: '123 Duy Tân, Hà Nội',
        buyerEmail: 'acc@x.com',
        buyerName: undefined,
      });
      expect(screen.getByText('1C26TMM')).toBeInTheDocument();
      expect(screen.getByText('0000001')).toBeInTheDocument();
      expect(screen.getByText(/Năm mươi nghìn đồng chẵn/i)).toBeInTheDocument();
    });
  });

  it('renders invoice details directly when initialVatInvoice is provided', () => {
    const initialInvoice: VatInvoiceDto = {
      id: 'inv-existing',
      invoiceNumber: '0000099',
      invoiceSerial: '1C26TMM',
      paymentId,
      transactionReference: 'TXN999',
      sellerName: 'CÔNG TY CP SMART PARKING',
      sellerTaxCode: '0318999888',
      sellerAddress: 'Khu CNC, TP. Thủ Đức',
      sellerPhone: '1900 8888',
      buyerCompanyName: 'Công ty Cổ Phần Alpha',
      buyerTaxCode: '0301122334',
      buyerAddress: '456 Lê Duẩn, Q1, HCM',
      buyerEmail: 'alpha@corp.vn',
      amountBeforeTax: 92593,
      vatRate: 0.08,
      vatAmount: 7407,
      totalAmount: 100000,
      amountInWords: 'Một trăm nghìn đồng chẵn',
      status: 'Issued',
      issuedAt: '2026-11-10T12:00:00Z',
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
    expect(screen.getByText(/Một trăm nghìn đồng chẵn/i)).toBeInTheDocument();
  });

  it('calls onClose when clicking close button or complete button', () => {
    const initialInvoice: VatInvoiceDto = {
      id: 'inv-1',
      invoiceNumber: '0000001',
      invoiceSerial: '1C26TMM',
      paymentId,
      transactionReference: 'TXN123',
      sellerName: 'Smart Parking',
      sellerTaxCode: '0318999888',
      sellerAddress: 'HCM',
      buyerCompanyName: 'Buyer Co',
      buyerTaxCode: '0301122334',
      buyerAddress: 'HCM',
      buyerEmail: 'b@co.com',
      amountBeforeTax: 50000,
      vatRate: 0.08,
      vatAmount: 4000,
      totalAmount: 54000,
      amountInWords: 'Năm mươi tư nghìn đồng',
      status: 'Issued',
      issuedAt: '2026-11-10T12:00:00Z',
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

