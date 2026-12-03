import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import AdminHeader from '@/components/admin/AdminHeader';
import ManagerLotPage from '@/pages/manager/ManagerLotPage';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { useUserStore } from '@/stores/useUserStore';

const renderWithRouter = (ui: React.ReactElement) => {
  return render(
    <BrowserRouter>
      <Toaster />
      {ui}
    </BrowserRouter>
  );
};

const TEST_LOTS_RESPONSE = {
  items: [
    {
      id: 'lot-central',
      code: 'LOT-CENTRAL-01',
      name: 'Lot Central - Vincom Center',
      address: '72 Lê Thánh Tôn, Bến Nghé, Quận 1',
      latitude: 10.7781,
      longitude: 106.7018,
      status: 'Open' as const,
      isActive: true,
      is24Hours: true,
      totalFloors: 2,
      totalCapacity: 400,
      slots: {
        total: 400,
        available: 140,
        occupied: 260,
        reserved: 0,
        maintenance: 0,
      },
      updatedAt: new Date().toISOString(),
    },
  ],
  page: 1,
  pageSize: 20,
  totalCount: 1,
  totalPages: 1,
};

const TEST_SLOTS_RESPONSE = [
  {
    id: 'slot-1',
    slotCode: 'G-A01',
    floorId: 'floor-0',
    zoneId: 'zone-a',
    zoneCode: 'A',
    zoneName: 'Zone A',
    slotNumber: 1,
    status: 2, // Occupied
    slotType: 0, // Standard
    isNearElevator: false,
    positionX: -10,
    positionY: 0,
    positionZ: -5,
    rotationY: 0,
    row: 1,
    col: 1,
    orientation: 'vertical',
    currentPlateNumber: '51K-889.23',
    lastStatusChangedAt: new Date().toISOString(),
  },
  {
    id: 'slot-2',
    slotCode: 'G-A02',
    floorId: 'floor-0',
    zoneId: 'zone-a',
    zoneCode: 'A',
    zoneName: 'Zone A',
    slotNumber: 2,
    status: 0, // Available
    slotType: 3, // EV
    isNearElevator: true,
    positionX: -6,
    positionY: 0,
    positionZ: -5,
    rotationY: 0,
    row: 1,
    col: 2,
    orientation: 'vertical',
    lastStatusChangedAt: new Date().toISOString(),
  },
];

describe('Admin Portal Pages & Components', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(ParkingLotService, 'getCurrentPricing').mockResolvedValue(null as any);
    vi.spyOn(ParkingLotService, 'getFloors').mockResolvedValue([]);
    useUserStore.getState().logout();
  });

  describe('AdminHeader', () => {
    it('shows the merged "Bãi đỗ" manager tab without a separate "Sơ đồ" or profile tab', () => {
      useUserStore.getState().login({ name: 'Chủ bãi', role: 'manager' });
      renderWithRouter(<AdminHeader activeTab="overview" />);
      expect(screen.getByRole('link', { name: /Tổng quan/ }).getAttribute('href')).toBe('/manager');
      expect(screen.getByRole('link', { name: 'Bãi đỗ' }).getAttribute('href')).toBe('/manager/lots');
      expect(screen.queryByRole('link', { name: 'Sơ đồ' })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Bảng giá/ }).getAttribute('href')).toBe('/manager/pricing');
      expect(screen.queryByRole('link', { name: 'Hồ sơ của tôi' })).not.toBeInTheDocument();
      useUserStore.getState().logout();
    });

    it('shows only lot administration, staff, users and profile to an admin', () => {
      useUserStore.getState().login({ name: 'Admin', role: 'admin' });
      renderWithRouter(<AdminHeader activeTab="lots" />);
      expect(screen.getByRole('link', { name: /Quản lý bãi đỗ/ }).getAttribute('href')).toBe('/admin/lots');
      expect(screen.getByRole('link', { name: /Nhân sự/ }).getAttribute('href')).toBe('/admin/staff');
      expect(screen.getByRole('link', { name: /Tài khoản/ }).getAttribute('href')).toBe('/admin/users');
      expect(screen.getByRole('link', { name: /Hồ sơ của tôi/ }).getAttribute('href')).toBe('/profile');
      expect(screen.queryByText('Tổng quan')).toBeNull();
      expect(screen.queryByText('Bảng giá')).toBeNull();
      expect(screen.getByRole('button', { name: 'Thông báo, 0 chưa đọc' })).toHaveAttribute('aria-expanded', 'false');
      useUserStore.getState().logout();
    });
  });

  describe('ManagerLotPage (Merged Lot & Layout Workspace)', () => {
    it('renders empty state when backend returns no assigned lot', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue({
        items: [],
        page: 1,
        pageSize: 20,
        totalCount: 0,
        totalPages: 0,
      });

      renderWithRouter(<ManagerLotPage />);
      expect(await screen.findByText(/Bạn chưa được giao bãi đỗ nào/)).toBeDefined();
    });

    it('loads straight into the single assigned lot without multi-lot search, list, or switcher dropdown', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TEST_LOTS_RESPONSE as any);
      vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue(TEST_SLOTS_RESPONSE as any);

      renderWithRouter(<ManagerLotPage />);

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: 'Lot Central - Vincom Center' })).toBeDefined();
      });

      // No multi-lot list/filter/switcher chrome
      expect(screen.queryByPlaceholderText(/Tìm theo tên bãi đỗ/i)).toBeNull();
      expect(screen.queryByLabelText(/Chọn bãi đỗ xe/i)).toBeNull();
      expect(screen.queryByText('Bãi của tôi')).toBeNull();
      expect(screen.queryByText('Thêm Bãi Đỗ Mới')).toBeNull();
      expect(screen.queryByText('Điều chuyển nhân sự')).toBeNull();
      expect(screen.getByText('Tình trạng sức chứa toàn bãi')).toBeDefined();
    });

    it('allows changing status via dropdown with open, close, and maintenance options', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TEST_LOTS_RESPONSE as any);
      vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue(TEST_SLOTS_RESPONSE as any);
      const changeStatus = vi.spyOn(ParkingLotService, 'changeLotStatus').mockResolvedValue({ id: 'lot-central' } as any);

      renderWithRouter(<ManagerLotPage />);
      const statusBtn = await screen.findByTitle(/Bấm để chuyển đổi trạng thái bãi đỗ/i);
      fireEvent.click(statusBtn);

      expect(screen.getAllByText('Mở cửa').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Đóng cửa').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Bảo trì').length).toBeGreaterThan(0);
      expect(screen.queryByText('Cao điểm')).toBeNull();

      fireEvent.click(screen.getByRole('menuitemradio', { name: /Đóng cửa/i }));
      expect(await screen.findByText(/Đã cập nhật trạng thái bãi đỗ thành "Đóng cửa"/i)).toBeDefined();
      await waitFor(() => expect(changeStatus).toHaveBeenCalledWith('lot-central', 'Closed', undefined, { throwOnError: true }));
    });

    it('rolls the status back and reports error when the backend refuses the change', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TEST_LOTS_RESPONSE as any);
      vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue(TEST_SLOTS_RESPONSE as any);
      vi.spyOn(ParkingLotService, 'changeLotStatus').mockResolvedValue(null);

      renderWithRouter(<ManagerLotPage />);
      fireEvent.click(await screen.findByTitle(/Bấm để chuyển đổi trạng thái bãi đỗ/i));
      fireEvent.click(screen.getByRole('menuitemradio', { name: /Đóng cửa/i }));

      expect(await screen.findByText('Không đổi được trạng thái. Vui lòng thử lại.')).toBeDefined();
    });

    it('shows a lot deactivated by the admin as read-only without reactivate button', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue({
        ...TEST_LOTS_RESPONSE,
        items: [{ ...TEST_LOTS_RESPONSE.items[0], isActive: false }],
      } as any);
      vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue(TEST_SLOTS_RESPONSE as any);

      renderWithRouter(<ManagerLotPage />);
      expect(await screen.findByText(/Admin đã ngừng hoạt động bãi này/)).toBeDefined();
      expect(screen.queryByRole('button', { name: /Kích hoạt lại/i })).toBeNull();
      expect(await screen.findByRole('button', { name: /Lưu Cập Nhật Ô Đỗ/i })).toBeDisabled();
    });

    it('mounts LotInfoPanel and links directly to the pricing page for the lot', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TEST_LOTS_RESPONSE as any);
      vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue(TEST_SLOTS_RESPONSE as any);
      const getLot = vi.spyOn(ParkingLotService, 'getLotById').mockResolvedValue(TEST_LOTS_RESPONSE.items[0] as any);

      renderWithRouter(<ManagerLotPage />);

      expect(await screen.findByTestId('lot-info-panel')).toBeDefined();
      expect(screen.queryByTestId('lot-pricing-panel')).toBeNull();
      expect(screen.getByRole('link', { name: /Bảng giá/ }).getAttribute('href')).toBe('/manager/pricing?lotId=lot-central');
      await waitFor(() => expect(getLot).toHaveBeenCalledWith('lot-central'));
    });

    it('allows selecting a spot, unselecting when clicking outside, and editing vehicle type + operational mode with Safety Switch', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TEST_LOTS_RESPONSE as any);
      vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue(TEST_SLOTS_RESPONSE as any);

      renderWithRouter(<ManagerLotPage />);

      await waitFor(() => {
        expect(screen.getByText('Chi tiết vị trí')).toBeDefined();
      });

      expect(screen.getByLabelText('Mã vị trí (Spot Code)')).toBeDefined();
      expect(screen.getByRole('button', { name: /Ô tô Tiêu chuẩn/i })).toBeDefined();
      expect(screen.getByRole('button', { name: /Xe điện có trạm sạc/i })).toBeDefined();
      expect(screen.queryByRole('button', { name: /Xe máy/i })).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: /Xe điện có trạm sạc/i }));

      expect(screen.queryByRole('button', { name: /Bảo trì/i })).toBeNull();

      // Click "Vô hiệu" while slot-1 is occupied -> Activates Safety Switch!
      fireEvent.click(screen.getByRole('button', { name: /Vô hiệu/i }));
      expect(screen.getByText(/Khóa an toàn đang kích hoạt \(Safety Switch\)/i)).toBeDefined();
      expect(screen.getByText('Khóa an toàn → Vô hiệu')).toBeDefined();

      // Release Safety Switch -> transitions to Vô hiệu
      fireEvent.click(screen.getByRole('button', { name: /Trả về Trống & Áp dụng ngay/i }));
      expect(screen.getByText(/hiển thị màu xám sọc chéo/i)).toBeDefined();

      const confirmDiscard = vi.spyOn(window, 'confirm').mockReturnValue(true);
      // Click empty map wrapper to unselect spot
      const mapWrapper = document.getElementById('arch-map-wrapper');
      if (mapWrapper) {
        fireEvent.click(mapWrapper);
      }
      await waitFor(() => {
        expect(screen.getByText(/Chưa chọn ô đỗ nào/)).toBeDefined();
      });
      confirmDiscard.mockRestore();
    });

    it('supports batch selection, search filter, and saving batch changes', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TEST_LOTS_RESPONSE as any);
      vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue(TEST_SLOTS_RESPONSE as any);

      const save = vi.spyOn(ParkingLotService, 'updateSelectedSlots')
        .mockResolvedValue({ updatedCount: 2, safetySwitchArmedCount: 1 });

      renderWithRouter(<ManagerLotPage />);

      await waitFor(() => {
        expect(screen.getByText('Chi tiết vị trí')).toBeDefined();
      });

      fireEvent.click(screen.getByRole('button', { name: /^Thêm ô$/i }));
      fireEvent.click(screen.getByRole('button', { name: /^Chọn tất cả/i }));

      expect(screen.getByText(/Chỉnh sửa ô đã chọn/i)).toBeDefined();
      expect(screen.getByText(/2 vị trí trên sơ đồ/i)).toBeDefined();

      const searchInput = screen.getByPlaceholderText(/Nhập mã ô để tìm/i);
      fireEvent.change(searchInput, { target: { value: 'G-A01' } });
      expect(screen.getByText(/Các mã ô khớp với "G-A01":/i)).toBeDefined();

      fireEvent.click(screen.getByRole('button', { name: /^Chọn tất cả/i }));
      fireEvent.click(screen.getByRole('button', { name: /Xe điện có trạm sạc/i }));
      fireEvent.click(screen.getByRole('button', { name: /Vô hiệu/i }));
      fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/i }));
      await waitFor(() => expect(save).toHaveBeenCalledWith(expect.any(String), {
        slotIds: ['slot-1', 'slot-2'], slotType: 'EV', status: 'Unavailable',
      }));
    });

    it('renders outdoor lot with calibrated outdoor markings and 2D zoom controls', async () => {
      const OUTDOOR_LOTS_RESPONSE = {
        items: [
          {
            id: 'lot-outdoor',
            code: 'LOT-OUTDOOR-B',
            name: 'Bãi xe ngoài trời B',
            address: '550 Cách Mạng Tháng Tám, Nhiêu Lộc, Hồ Chí Minh',
            latitude: 10.782,
            longitude: 106.678,
            status: 'Open' as const,
            isActive: true,
            totalFloors: 1,
            totalCapacity: 232,
            slots: {
              total: 232,
              available: 52,
              occupied: 118,
              reserved: 54,
              maintenance: 8,
            },
            updatedAt: new Date().toISOString(),
          },
        ],
        page: 1,
        pageSize: 20,
        totalCount: 1,
        totalPages: 1,
      };

      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(OUTDOOR_LOTS_RESPONSE as any);
      vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue([]);

      renderWithRouter(<ManagerLotPage />);

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: 'Bãi xe ngoài trời B' })).toBeDefined();
      });

      const zoomInBtn = screen.getByTitle('Phóng to sơ đồ 2D');
      const zoomOutBtn = screen.getByTitle('Thu nhỏ sơ đồ 2D');
      const resetBtn = screen.getByTitle('Khôi phục góc nhìn chuẩn');

      expect(zoomInBtn).toBeDefined();
      expect(zoomOutBtn).toBeDefined();
      expect(resetBtn).toBeDefined();
      expect(screen.getByText('100%')).toBeDefined();

      fireEvent.click(zoomInBtn);
      expect(screen.getByText('125%')).toBeDefined();

      fireEvent.click(resetBtn);
      expect(screen.getByText('100%')).toBeDefined();

      expect(screen.getByText('CỔNG VÀO')).toBeDefined();
      expect(screen.getByText('CỔNG RA')).toBeDefined();
      expect(screen.getByText('EV01')).toBeDefined();
      expect(screen.getAllByText('WC').length).toBe(2);
      expect(screen.queryByText('Thang máy')).toBeNull();
    });
  });
});
