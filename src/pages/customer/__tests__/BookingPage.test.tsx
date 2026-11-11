import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

import BookingPage from '../BookingPage';
import BookingHistoryPage from '../BookingHistoryPage';
import { vehicleService } from '@/services/api/vehicle.service';
import { bookingService } from '@/services/api/booking.service';
import { paymentService } from '@/services/api/payment.service';
import { useUserStore } from '@/stores/useUserStore';

vi.mock('@/services/realtime/signalr.service', () => ({
  SignalRService: {
    onSlotStatusChanged: vi.fn(() => () => {}),
    onFloorCapacityChanged: vi.fn(() => () => {}),
  },
}));

vi.mock('@/services/api/parking-spot.service', () => ({
  ParkingSpotService: {
    getFacilityInfo: vi.fn().mockResolvedValue(null),
    getSlots: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('@/services/api/parking-lot.service', () => ({
  ParkingLotService: {
    getCurrentPricing: vi.fn().mockResolvedValue({
      hourlyPrice: 20000,
      overnightFee: 50000,
      graceMinutes: 15,
      monthlyFee: 1600000,
      overnightStart: '22:00',
      overnightEnd: '06:00',
    }),
  },
}));

const mockVehicles = [
  {
    id: 'veh-test-01',
    vehicleCode: 'veh-01',
    licensePlate: '51H-888.88',
    normalizedPlate: '51H88888',
    provinceCode: '51',
    provinceName: 'TP. Hồ Chí Minh',
    vehicleType: 'Car',
    brand: 'Mercedes-Benz',
    model: 'C200',
    nickname: 'Mercedes-Benz C200',
    color: 'Trắng',
    type: 'gas/oil',
    typeLabel: 'Xăng / Dầu',
    isPrimary: true,
    isShared: false,
    accessRole: 'Owner',
    autoPayment: true,
  },
  {
    id: 'veh-test-02',
    vehicleCode: 'veh-02',
    licensePlate: '51K-999.99',
    normalizedPlate: '51K99999',
    provinceCode: '51',
    provinceName: 'TP. Hồ Chí Minh',
    vehicleType: 'Car',
    brand: 'VinFast',
    model: 'VF8',
    nickname: 'VinFast VF8',
    color: 'Xanh',
    type: 'ev',
    typeLabel: 'Điện (EV)',
    isPrimary: false,
    isShared: false,
    accessRole: 'Owner',
    autoPayment: true,
  },
];

let mockVehiclesResponse = {
  status: 200,
  success: true,
  vehicles: mockVehicles as any,
};

let mockBookings: any[] = [];

describe('BookingPage (3-Step Wizard User Flow - Vietnamese Theme)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    mockBookings = [];
    mockVehiclesResponse = {
      status: 200,
      success: true,
      vehicles: [...mockVehicles] as any,
    };
    vi.spyOn(vehicleService, 'getMyVehicles').mockImplementation(async () => mockVehiclesResponse);

    vi.spyOn(bookingService, 'createBooking').mockImplementation(async (dto: any) => {
      const booking = {
        id: `bk-${Date.now()}`,
        bookingCode: 'BK-123456',
        lotId: dto.lotId || 'bai-xe-nguyen-hue',
        lotName: dto.lotName || 'Bãi xe nhiều tầng A',
        lotAddress: dto.lotAddress || '332 Tô Hiến Thành, Diên Hồng, Hồ Chí Minh',
        floorNumber: dto.floorNumber ?? 0,
        floorName: dto.floorName || 'Tầng G',
        slotCode: dto.slotCode || 'A-01',
        slotType: dto.slotType || 'standard',
        vehicleId: dto.vehicleId || 'veh-01',
        licensePlate: dto.licensePlate || '51H-888.88',
        vehicleModel: dto.vehicleModel || 'Mercedes AMG',
        bookingType: dto.bookingType || 'hourly',
        startDate: dto.startDate || dto.date || '2026-11-05',
        endDate: dto.endDate || dto.date || '2026-11-05',
        startTime: dto.startTime || '09:00',
        endTime: dto.endTime || '12:00',
        totalFee: 75000,
        status: 'pending_payment',
        paymentStatus: 'unpaid',
        paymentMethod: 'VietQR',
        paymentExpiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        remainingSeconds: 900,
        createdAt: new Date().toISOString(),
        payment: {
          bankName: 'Ngân hàng TMCP Quân đội (MB)',
          accountName: 'SPACEIN PARKING SYSTEM',
          accountNumber: '090912345678',
          amount: 75000,
          transferContent: 'SPACEIN BK-123456',
          qrUrl: 'https://img.vietqr.io/image/MBBANK-090912345678-compact2.png',
        },
      } as any;
      mockBookings.unshift(booking);
      return booking;
    });

    vi.spyOn(bookingService, 'confirmPayment').mockImplementation(async (id: string) => {
      const found = mockBookings.find((b) => b.id === id);
      if (found) {
        found.status = 'confirmed';
        found.paymentStatus = 'paid';
        return found;
      }
      return { ...mockBookings[0], status: 'confirmed', paymentStatus: 'paid' };
    });

    vi.spyOn(bookingService, 'cancelBooking').mockImplementation(async (id: string) => {
      const found = mockBookings.find((b) => b.id === id);
      if (found) {
        found.status = 'canceled';
        return found;
      }
      return { ...mockBookings[0], status: 'canceled' };
    });

    vi.spyOn(bookingService, 'getMyBookings').mockImplementation(async (filter: any = {}) => {
      let items = [...mockBookings];
      if (filter.status && filter.status !== 'all') {
        items = items.filter((b) => {
          if (filter.status === 'canceled' || filter.status === 'cancelled') {
            return b.status === 'canceled' || b.status === 'cancelled';
          }
          return b.status === filter.status;
        });
      }
      return {
        items,
        totalCount: items.length,
        page: filter.page || 1,
        pageSize: filter.pageSize || 10,
        totalPages: 1,
      };
    });

    useUserStore.setState({
      isLoggedIn: true,
      role: 'user',
      userName: 'Nguyễn Văn A',
      fullName: 'Nguyễn Văn A',
    });
  });

  it('renders Step 1 (Quy định bãi đỗ) with multi-line selected slot & lot in right sidebar including address, 8 rules, and disables Đồng ý until agreed', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-05&floor=1&floorName=T%E1%BA%A7ng%201']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Title and wizard steps
    expect(screen.getByText(/Đặt chỗ bãi xe/i)).toBeInTheDocument();
    expect(screen.getByText(/1\. QUY ĐỊNH BÃI ĐỖ/i)).toBeInTheDocument();
    expect(screen.getByText(/2\. ĐẶT CHỖ & THỜI GIAN/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. THANH TOÁN/i)).toBeInTheDocument();

    // Multi-line Selected slot & lot box in right sidebar
    expect(screen.getByText(/Vị trí ô đỗ & Bãi xe đã chọn/i)).toBeInTheDocument();
    expect(screen.getByText(/Địa chỉ:/i)).toBeInTheDocument();
    expect(screen.getByText(/332 Tô Hiến Thành/i)).toBeInTheDocument();
    expect(screen.getAllByText('A-05').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Tầng 1').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole('button', { name: /Đổi ô đỗ \/ Bãi khác/i })).not.toBeInTheDocument();

    // Step 1 Header & Regulations
    expect(screen.getByRole('heading', { level: 2, name: /Quy định bãi đỗ xe/i })).toBeInTheDocument();
    expect(screen.getByText(/dưới 5 km\/h/i)).toBeInTheDocument();
    expect(screen.getByText(/tự động phân bổ tại barrier/i)).toBeInTheDocument();

    // Agree button is disabled initially
    const agreeBtn = screen.getByRole('button', { name: /Đồng ý & Tiếp tục/i });
    expect(agreeBtn).toBeDisabled();

    // Click redesigned agreement checkbox container
    const checkboxCard = screen.getByTestId('agree-regulations-container');
    fireEvent.click(checkboxCard);
    expect(agreeBtn).not.toBeDisabled();
  });

  it('allows advancing to Step 2 (Đặt chỗ & Thời gian) and splits vehicles into regular/ev categories when EV vehicle is present', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Agree to terms in Step 1
    const checkboxCard = screen.getByTestId('agree-regulations-container');
    fireEvent.click(checkboxCard);
    const agreeBtn = screen.getByRole('button', { name: /Đồng ý & Tiếp tục/i });
    fireEvent.click(agreeBtn);

    // Now in Step 2: Đặt chỗ & Thời gian
    await waitFor(() => {
      // Multi-line selected slot in right sidebar
      expect(screen.getByText(/Vị trí ô đỗ & Bãi xe đã chọn/i)).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: /2\. Thời gian đặt chỗ/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: /3\. Phương tiện đặt chỗ/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: /4\. Biểu phí bãi đỗ xe/i })).toBeInTheDocument();
    });

    // Vehicles split into categories (regular / ev tabs and category headers)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Xe điện EV/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Xe tiêu chuẩn/i })).toBeInTheDocument();
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('51K-999.99').length).toBeGreaterThanOrEqual(1);
    });

    // Right sidebar shows Fee Calculation (Chi phí đặt chỗ) on Step 2
    expect(screen.getByText(/Chi phí đặt chỗ/i)).toBeInTheDocument();
    expect(screen.getByText(/Phí giữ chỗ bảo lưu vị trí:/i)).toBeInTheDocument();
  });

  it('shows warning alert when user has no registered vehicle in Step 2', async () => {
    mockVehiclesResponse = {
      status: 200,
      success: true,
      vehicles: [],
    };

    render(
      <MemoryRouter initialEntries={['/booking']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Agree in Step 1
    fireEvent.click(screen.getByTestId('agree-regulations-container'));
    fireEvent.click(screen.getByRole('button', { name: /Đồng ý & Tiếp tục/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Chưa có xe nào được đăng ký trong tài khoản/i)
      ).toBeInTheDocument();
    });

    const regBtn = screen.getByRole('button', { name: /Đăng ký xe ngay/i });
    expect(regBtn).toBeInTheDocument();
    expect(regBtn.className).toContain('w-full');
  });

  it('allows user to switch vehicles and change booking duration in Step 2', async () => {
    render(
      <MemoryRouter initialEntries={['/booking']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Step 1 -> Step 2
    fireEvent.click(screen.getByTestId('agree-regulations-container'));
    fireEvent.click(screen.getByRole('button', { name: /Đồng ý & Tiếp tục/i }));

    await waitFor(() => {
      expect(screen.getByText('51K-999.99')).toBeInTheDocument();
    });

    // Switch to second vehicle
    fireEvent.click(screen.getByText('51K-999.99'));

    // Step up hour
    const incHourBtns = screen.getAllByRole('button', { name: /Tăng Giờ/i });
    fireEvent.click(incHourBtns[1]);

    expect(screen.getByText(/Thời lượng giữ chỗ dự kiến:/i)).toBeInTheDocument();
  });

  it('completes the full 3-step booking flow, verifies payment option moved under summary on Step 3, card info removed from right sidebar, and opens modal', async () => {
    const createSpy = vi.mocked(bookingService.createBooking);

    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Step 1: Agree and Continue
    fireEvent.click(screen.getByTestId('agree-regulations-container'));
    fireEvent.click(screen.getByRole('button', { name: /Đồng ý & Tiếp tục/i }));

    // Step 2: Verify vehicles loaded and click Continue to payment
    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });

    const continueBtn = screen.getByRole('button', { name: /Tiếp tục thanh toán/i });
    expect(continueBtn).not.toBeDisabled();
    fireEvent.click(continueBtn);

    // Step 3: Billing Summary & Payment Option under summary in left column
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: /Tóm tắt đơn đặt chỗ/i })).toBeInTheDocument();
      expect(screen.getByText(/^VNPay$/i)).toBeInTheDocument();
      expect(screen.getByText(/PayOS \(VietQR\)/i)).toBeInTheDocument();
    });

    // Card info and fee calculation are removed from right sidebar on Step 3 page
    expect(screen.queryByText(/Phí giữ chỗ bảo lưu vị trí:/i)).not.toBeInTheDocument();

    // Action button in left card below billing summary & payment method
    const proceedBtn = screen.getByRole('button', { name: /Tạo đặt chỗ & Thanh toán qua VNPay/i });
    fireEvent.click(proceedBtn);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalled();
    });

    // Payment modal opens with VNPay Sandbox card
    await waitFor(() => {
      expect(screen.getByText(/Thanh toán giữ chỗ qua cổng VNPay/i)).toBeInTheDocument();
      expect(screen.getAllByText(/Cổng thanh toán VNPay Sandbox/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getByRole('button', { name: /Chuyển tới cổng thanh toán VNPay Sandbox/i })).toBeInTheDocument();
    });

    // Close modal via "Để thanh toán sau"
    const payLaterBtn = screen.getByRole('button', { name: /Để thanh toán sau/i });
    fireEvent.click(payLaterBtn);

    await waitFor(() => {
      expect(screen.queryByText(/Thanh toán giữ chỗ qua cổng VNPay/i)).not.toBeInTheDocument();
    });
  });

  it('allows selecting PayOS (VietQR) in Step 3, opens payment modal on PayOS tab, and creates PayOS checkout URL', async () => {
    const payosSpy = vi.spyOn(paymentService, 'createPayosPaymentUrl').mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        paymentId: 'pay-payos-01',
        orderCode: 99887766,
        transactionReference: '99887766',
        paymentUrl: 'https://pay.payos.vn/web/99887766',
        qrCode: '00020101021238570010A000000727',
        amount: 75000,
        orderInfo: 'Thanh toan dat cho BK-123456',
        paymentLinkId: 'plink-01',
      },
    });

    render(
      <MemoryRouter initialEntries={['/booking?lotId=lot-outdoor&slotCode=I07']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Step 1 -> Step 2
    fireEvent.click(screen.getByTestId('agree-regulations-container'));
    fireEvent.click(screen.getByRole('button', { name: /Đồng ý & Tiếp tục/i }));

    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });

    // Step 2 -> Step 3
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục thanh toán/i }));

    await waitFor(() => {
      expect(screen.getByTestId('payment-option-payos')).toBeInTheDocument();
    });

    // Select PayOS (VietQR) option
    fireEvent.click(screen.getByTestId('payment-option-payos'));

    const proceedPayosBtn = screen.getByRole('button', {
      name: /Tạo đặt chỗ & Thanh toán qua PayOS \(VietQR\)/i,
    });
    fireEvent.click(proceedPayosBtn);

    // Modal opens on PayOS tab
    await waitFor(() => {
      expect(
        screen.getByText(/Cổng thanh toán PayOS \(VietQR 24\/7\)/i)
      ).toBeInTheDocument();
      expect(screen.getByTestId('payos-redirect-button')).toBeInTheDocument();
    });

    // Click PayOS redirect button
    fireEvent.click(screen.getByTestId('payos-redirect-button'));

    await waitFor(() => {
      expect(payosSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 75000,
          returnUrl: expect.stringContaining('/payment/payos-return'),
          cancelUrl: expect.stringContaining('/payment/payos-return?status=CANCELLED'),
        })
      );
    });
  });

  it('shows warning when user chooses regular vehicle type on EV zone', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotType=ev&slotCode=EV-01']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Step 1: Agree and advance
    fireEvent.click(screen.getByTestId('agree-regulations-container'));
    fireEvent.click(screen.getByRole('button', { name: /Đồng ý & Tiếp tục/i }));

    // Step 2: User has 51H-888.88 (gasoline) and 51K-999.99 (EV)
    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });

    // Select regular vehicle (51H-888.88)
    const regularVehicleCard = screen.getAllByText('51H-888.88')[0].closest('div');
    if (regularVehicleCard) fireEvent.click(regularVehicleCard);

    // Warning is displayed and blocks user from moving to next step
    await waitFor(() => {
      expect(screen.getByTestId('ev-zone-warning')).toBeInTheDocument();
      expect(screen.getByText(/Cảnh báo: Ô đỗ thuộc khu vực sạc xe điện \(EV Zone\)/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Tiếp tục thanh toán/i })).toBeDisabled();
    });

    // Switch to EV vehicle (51K-999.99)
    const evVehicleCard = screen.getAllByText('51K-999.99')[0].closest('div');
    if (evVehicleCard) fireEvent.click(evVehicleCard);

    // Warning disappears and user can proceed
    await waitFor(() => {
      expect(screen.queryByTestId('ev-zone-warning')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Tiếp tục thanh toán/i })).toBeEnabled();
    });
  });

  it('allows choosing monthly subscription option and calculates 1 month reservation with monthly fee', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Agree to Step 1
    fireEvent.click(screen.getByTestId('agree-regulations-container'));
    fireEvent.click(screen.getByRole('button', { name: /Đồng ý & Tiếp tục/i }));

    // Step 2: Switch to monthly subscription
    await waitFor(() => {
      expect(screen.getByText(/Thuê bao tháng \(1 tháng\)/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText(/Thuê bao tháng \(1 tháng\)/i));

    // Verify 1 month duration text and fixed 30-day badge appear
    await waitFor(() => {
      expect(screen.getByText(/Bảo lưu cố định 30 ngày \(24\/7\)/i)).toBeInTheDocument();
      expect(screen.getAllByText(/1.600.000 đ/i).length).toBeGreaterThanOrEqual(1);
    });

    // Advance to Step 3
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục thanh toán/i }));

    // Step 3 shows monthly subscription summary
    await waitFor(() => {
      expect(screen.getAllByText(/Thuê bao tháng \(30 ngày\)/i).length).toBeGreaterThanOrEqual(1);
    });
  });

  it('remembers end time when switching back and forth between monthly subscription and hourly booking', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Agree to Step 1
    fireEvent.click(screen.getByTestId('agree-regulations-container'));
    fireEvent.click(screen.getByRole('button', { name: /Đồng ý & Tiếp tục/i }));

    // In Step 2, initially on hourly booking with start 09:00 and end 12:00
    await waitFor(() => {
      expect(screen.getByText('Thời gian kết thúc dự kiến')).toBeInTheDocument();
    });

    // Verify no error initially
    expect(screen.queryByText(/không hợp lệ: nhỏ hơn giờ bắt đầu/i)).not.toBeInTheDocument();

    // Switch to monthly subscription
    fireEvent.click(screen.getByText(/Thuê bao tháng \(1 tháng\)/i));
    await waitFor(() => {
      expect(screen.getByText(/Thời gian kết thúc thuê bao \(1 tháng\):/i)).toBeInTheDocument();
    });

    // Switch back to hourly booking
    fireEvent.click(screen.getByText(/Theo giờ \/ Rời bãi dự kiến/i));
    await waitFor(() => {
      expect(screen.getByText('Thời gian kết thúc dự kiến')).toBeInTheDocument();
    });

    // Verify end time was remembered (12:00) and did not match start time (09:00), causing no validation error
    expect(screen.queryByText(/không hợp lệ: nhỏ hơn giờ bắt đầu/i)).not.toBeInTheDocument();

    // Verify estimated duration is still ~3 hours (not 0 min)
    expect(screen.getAllByText(/3 giờ/i).length).toBeGreaterThanOrEqual(1);
  });

  it('shows cancellation warning on clicking [X] in payment modal and cancels booking upon confirmation', async () => {
    const cancelSpy = vi.spyOn(bookingService, 'cancelBooking');

    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Step 1
    fireEvent.click(screen.getByTestId('agree-regulations-container'));
    fireEvent.click(screen.getByRole('button', { name: /Đồng ý & Tiếp tục/i }));

    // Step 2
    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });
    fireEvent.click(screen.getByRole('button', { name: /Tiếp tục thanh toán/i }));

    // Step 3
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Tạo đặt chỗ & Thanh toán qua VNPay/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Tạo đặt chỗ & Thanh toán qua VNPay/i }));

    // Modal opens
    await waitFor(() => {
      expect(screen.getByText(/Thanh toán giữ chỗ qua cổng VNPay/i)).toBeInTheDocument();
    });

    // Click [X] button
    const closeBtn = screen.getByRole('button', { name: /Đóng cửa sổ thanh toán/i });
    fireEvent.click(closeBtn);

    // Warning modal overlay appears
    await waitFor(() => {
      expect(screen.getByText(/Hủy đơn đặt chỗ & thanh toán\?/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Đồng ý hủy đơn/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Không, giữ lại đơn/i })).toBeInTheDocument();
    });

    // User confirms cancellation
    fireEvent.click(screen.getByRole('button', { name: /Đồng ý hủy đơn/i }));

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalled();
    });
  });

  it('displays cancelled bookings with status Đã hủy and hides payment buttons in history tab', async () => {
    const booking = await bookingService.createBooking({
      lotId: 'bai-xe-nguyen-hue',
      floorNumber: 0,
      slotCode: 'A-99',
      vehicleId: 'veh-test-01',
      licensePlate: '51H-888.88',
      date: '2026-11-04',
      startTime: '09:00',
      endTime: '12:00',
    });

    await bookingService.cancelBooking(booking.id);

    render(
      <MemoryRouter initialEntries={['/booking?tab=history']}>
        <BookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(booking.bookingCode)).toBeInTheDocument();
      expect(screen.getAllByText('Đã hủy').length).toBeGreaterThanOrEqual(2);
    });

    // Cancelled booking should NOT have a payment or cancel button in actions
    expect(screen.queryByRole('button', { name: /Thanh toán VNPay/i })).not.toBeInTheDocument();
  });

  it('allows switching to history tab', async () => {
    render(
      <MemoryRouter initialEntries={['/booking']}>
        <BookingPage />
      </MemoryRouter>
    );

    const historyTabBtn = screen.getByRole('button', { name: /Lịch sử đặt chỗ/i });
    fireEvent.click(historyTabBtn);

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Tìm theo mã đặt chỗ, ô đỗ, biển số xe.../i)).toBeInTheDocument();
    });
  });

  it('direct access to /booking without lot or slot prompts to choose a lot and assigns random slot for guest', async () => {
    useUserStore.setState({
      isLoggedIn: false,
      role: 'guest',
      userName: 'Khách vãng lai',
      fullName: 'Khách vãng lai',
    });

    render(
      <MemoryRouter initialEntries={['/booking']}>
        <BookingPage />
      </MemoryRouter>
    );

    // 1. Shows lot selection section in Step 1 asking to choose a lot
    await waitFor(() => {
      expect(screen.getAllByText(/Chọn bãi đỗ xe/i).length).toBeGreaterThanOrEqual(1);
    });

    // 2. Shows random slot assigned badge for guest
    expect(screen.getByText('Ô ngẫu nhiên')).toBeInTheDocument();

    // 3. Guest has [Chọn ô ngẫu nhiên] button but cannot pick a specific slot
    const randomSlotBtn = screen.getByRole('button', { name: /Chọn ô ngẫu nhiên/i });
    expect(randomSlotBtn).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Chọn ô khác/i })).not.toBeInTheDocument();

    // 4. Clicking [Chọn ô ngẫu nhiên] triggers re-roll
    fireEvent.click(randomSlotBtn);
  });

  it('direct access to /booking for logged in user allows choosing a specific slot or random slot', async () => {
    useUserStore.setState({
      isLoggedIn: true,
      role: 'user',
      userName: 'Nguyễn Văn A',
      fullName: 'Nguyễn Văn A',
    });

    render(
      <MemoryRouter initialEntries={['/booking']}>
        <BookingPage />
      </MemoryRouter>
    );

    // User has [Chọn ô khác] button to navigate to lot map
    const chooseSpecificSlotBtn = await screen.findByRole('button', { name: /Chọn ô khác/i });
    expect(chooseSpecificSlotBtn).toBeInTheDocument();

    // Also has [Chọn ô ngẫu nhiên] button
    const randomSlotBtn = screen.getByRole('button', { name: /Chọn ô ngẫu nhiên/i });
    expect(randomSlotBtn).toBeInTheDocument();

    // Click [Chọn ô khác] navigates to lot map to pick another slot
    fireEvent.click(chooseSpecificSlotBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/lots/bai-xe-nguyen-hue');

    // User can also click [Chọn ô ngẫu nhiên]
    fireEvent.click(randomSlotBtn);
  });
});

describe('BookingHistoryPage', () => {
  it('redirects to /booking?tab=history', async () => {
    render(
      <MemoryRouter initialEntries={['/history']}>
        <Routes>
          <Route path="/history" element={<BookingHistoryPage />} />
          <Route path="/booking" element={<BookingPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Tìm theo mã đặt chỗ, ô đỗ, biển số xe.../i)).toBeInTheDocument();
    });
  });
});
