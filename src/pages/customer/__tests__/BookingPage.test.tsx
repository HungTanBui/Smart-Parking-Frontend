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

vi.mock('@/three-engine/ParkingCanvas', () => ({
  default: () => <div data-testid="mock-parking-canvas" />,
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

describe('BookingPage (Reservation & Payment User Flow)', () => {
  beforeEach(() => {
    localStorage.clear();
    mockVehiclesResponse = {
      status: 200,
      success: true,
      vehicles: [...mockVehicles] as any,
    };
    vi.spyOn(vehicleService, 'getMyVehicles').mockImplementation(async () => mockVehiclesResponse);
    useUserStore.setState({
      isLoggedIn: true,
      role: 'user',
      userName: 'Nguyễn Văn A',
      fullName: 'Nguyễn Văn A',
    });
  });

  it('renders booking page with slot, lot, fee breakdown, and 15m expiry notice', async () => {
    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-05&floor=1&floorName=T%E1%BA%A7ng%201']}>
        <BookingPage />
      </MemoryRouter>
    );

    // Title
    expect(screen.getByRole('heading', { level: 1, name: /Đặt chỗ trước bãi đỗ xe/i })).toBeInTheDocument();

    // Slot and Lot Info
    expect(screen.getAllByText('A-05').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Tầng 1').length).toBeGreaterThanOrEqual(1);

    // 15-Minute Expiry Notice
    expect(screen.getByText(/Lưu ý quan trọng khi giữ chỗ/i)).toBeInTheDocument();
    expect(screen.getAllByText(/15 phút/i).length).toBeGreaterThanOrEqual(1);

    // Fees Breakdown
    expect(screen.getByText(/Phí giữ chỗ bảo lưu vị trí:/i)).toBeInTheDocument();
    expect(screen.getAllByText(/15.000 đ/i).length).toBeGreaterThanOrEqual(1);

    // Lot Fee Section (Section 4)
    expect(screen.getByRole('heading', { level: 2, name: /4. Biểu phí bãi đỗ xe/i })).toBeInTheDocument();

    // Registered vehicles loaded
    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('shows warning alert when user has no registered vehicle', async () => {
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

    await waitFor(() => {
      expect(
        screen.getByText(/Chưa có xe nào được đăng ký trong tài khoản/i)
      ).toBeInTheDocument();
    });

    const regBtn = screen.getByRole('button', { name: /Đăng ký xe ngay/i });
    expect(regBtn).toBeInTheDocument();
    expect(regBtn.className).toContain('w-full');
  });

  it('allows user to switch vehicles and change booking duration', async () => {
    render(
      <MemoryRouter initialEntries={['/booking']}>
        <BookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('51K-999.99')).toBeInTheDocument();
    });

    // Select second vehicle
    fireEvent.click(screen.getByText('51K-999.99'));

    // Increase end hour via external stepper button
    const incHourBtns = screen.getAllByRole('button', { name: /Tăng Giờ/i });
    fireEvent.click(incHourBtns[1]); // End time hour button

    expect(screen.getAllByText(/Ước tính:/i).length).toBeGreaterThanOrEqual(1);
  });

  it('enforces minimum reservation duration of at least 15 minutes', async () => {
    render(
      <MemoryRouter initialEntries={['/booking']}>
        <BookingPage />
      </MemoryRouter>
    );

    expect(screen.getAllByText(/Tối thiểu 15'/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Ước tính:/i).length).toBeGreaterThanOrEqual(1);
  });

  it('creates booking and opens payment modal with VietQR and 15m timer', async () => {
    const createSpy = vi.spyOn(bookingService, 'createBooking');

    render(
      <MemoryRouter initialEntries={['/booking?lotId=bai-xe-nguyen-hue&slotCode=A-01&floor=0']}>
        <BookingPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('51H-888.88').length).toBeGreaterThanOrEqual(1);
    });

    // Submit form
    const submitBtn = screen.getByRole('button', { name: /Tạo đặt chỗ & Lấy mã VietQR/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalled();
      // Payment modal heading with VietQR
      expect(screen.getByText(/Thanh toán giữ chỗ qua VietQR/i)).toBeInTheDocument();
      expect(screen.getByText(/Thời gian giữ chỗ còn lại/i)).toBeInTheDocument();
      expect(screen.getByText(/MB Bank/i)).toBeInTheDocument();
      expect(screen.getByText('090912345678')).toBeInTheDocument();
    });

    // Confirm payment click
    const confirmPaymentBtn = screen.getByRole('button', { name: /Tôi đã chuyển khoản thành công/i });
    fireEvent.click(confirmPaymentBtn);

    await waitFor(() => {
      expect(screen.getByText(/Đặt chỗ thành công!/i)).toBeInTheDocument();
      expect(screen.getByText(/Mã QR Check-in vào bãi/i)).toBeInTheDocument();
    });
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
