import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import AdminHeader from '@/components/admin/AdminHeader';
import LotManagementPage from '@/pages/admin/LotManagementPage';
import LotLayoutEditorPage from '@/pages/admin/LotLayoutEditorPage';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ParkingSpotService } from '@/services/api/parking-spot.service';
import { useUserStore } from '@/stores/useUserStore';

// Helper wrapper with router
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
    {
      id: 'lot-bitexco',
      code: 'LOT-BITEXCO-02',
      name: 'Bitexco Financial Tower',
      address: '2 Hải Triều, Bến Nghé, Quận 1',
      latitude: 10.7717,
      longitude: 106.7044,
      status: 'Open' as const,
      isActive: true,
      totalFloors: 2,
      totalCapacity: 320,
      slots: {
        total: 320,
        available: 26,
        occupied: 294,
        reserved: 0,
        maintenance: 0,
      },
      updatedAt: new Date().toISOString(),
    },
  ],
  page: 1,
  pageSize: 20,
  totalCount: 2,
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
    useUserStore.getState().logout();
  });

  describe('AdminHeader', () => {
    it('shows the lot owner navigation without a profile tab', () => {
      useUserStore.getState().login({ name: 'Chủ bãi', role: 'manager' });
      renderWithRouter(<AdminHeader activeTab="overview" />);
      expect(screen.getByRole('link', { name: /Tổng quan/ }).getAttribute('href')).toBe('/manager');
      expect(screen.getByRole('link', { name: 'Bãi đỗ' }).getAttribute('href')).toBe('/manager/lots');
      expect(screen.getByRole('link', { name: 'Sơ đồ' }).getAttribute('href')).toBe('/manager/layout-editor');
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
      expect(screen.queryByText('Xem & Chỉnh sửa')).toBeNull();
      expect(screen.queryByText('Tổng quan')).toBeNull();
      expect(screen.queryByText('Bảng giá')).toBeNull();
      expect(screen.getByRole('button', { name: 'Thông báo, 0 chưa đọc' })).toHaveAttribute('aria-expanded', 'false');
      useUserStore.getState().logout();
    });
  });

  describe('LotManagementPage', () => {
    it('renders empty state by default when backend returns no lots', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue({
        items: [],
        page: 1,
        pageSize: 20,
        totalCount: 0,
        totalPages: 0,
      });

      renderWithRouter(<LotManagementPage />);
      expect(screen.getByText('Bãi của tôi')).toBeDefined();
      expect(await screen.findByText(/Bạn chưa được giao bãi đỗ nào/)).toBeDefined();
    });

    it('renders search bar and list of parking facilities without add lot button', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TEST_LOTS_RESPONSE as any);

      renderWithRouter(<LotManagementPage />);
      expect(screen.getByText('Bãi của tôi')).toBeDefined();
      expect(screen.queryByText('Thêm Bãi Đỗ Mới')).toBeNull();
      expect(screen.getByPlaceholderText(/Tìm theo tên bãi đỗ/i)).toBeDefined();

      await waitFor(() => {
        expect(screen.getByText('Lot Central - Vincom Center')).toBeDefined();
      });
    });

    it('renders the "Xem & Chỉnh sửa" link to the manager layout editor, without pricing, edit or deactivate buttons', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TEST_LOTS_RESPONSE as any);

      renderWithRouter(<LotManagementPage />);
      await waitFor(() => {
        expect(screen.getAllByText('Xem & Chỉnh sửa').length).toBeGreaterThan(0);
      });
      expect(screen.queryByText('Bảng giá')).toBeNull();
      expect(screen.queryByText('Sửa')).toBeNull();
      expect(screen.queryByText('Thiết kế sơ đồ')).toBeNull();
      // Ngừng hoạt động / mở lại là việc của Admin
      expect(screen.queryByTitle(/Ngưng vận hành bãi đỗ/i)).toBeNull();
      expect(screen.getAllByRole('link', { name: /Xem & Chỉnh sửa/ })[0].getAttribute('href')).toBe('/manager/layout-editor?lotId=lot-central');
    });

    it('allows changing status via redesigned dropdown with only open, close, and maintenance', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TEST_LOTS_RESPONSE as any);
      const changeStatus = vi.spyOn(ParkingLotService, 'changeLotStatus').mockResolvedValue({ id: 'lot-central' } as any);

      renderWithRouter(<LotManagementPage />);
      await waitFor(() => {
        expect(screen.getAllByTitle(/Bấm để chuyển đổi trạng thái bãi đỗ/i).length).toBeGreaterThan(0);
      });

      const statusButtons = screen.getAllByTitle(/Bấm để chuyển đổi trạng thái bãi đỗ/i);
      fireEvent.click(statusButtons[0]);

      expect(screen.getAllByText('Mở cửa').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Đóng cửa').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Bảo trì').length).toBeGreaterThan(0);
      expect(screen.queryByText('Cao điểm')).toBeNull();

      const closeButtons = screen.getAllByRole('button', { name: /Đóng cửa/i });
      fireEvent.click(closeButtons[0]);
      expect(await screen.findByText(/Đã cập nhật trạng thái bãi đỗ thành "Đóng cửa"/i)).toBeDefined();
      await waitFor(() => expect(changeStatus).toHaveBeenCalledWith('lot-central', 'Closed'));
    });

    it('rolls the status back and says so when the backend refuses the change', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TEST_LOTS_RESPONSE as any);
      vi.spyOn(ParkingLotService, 'changeLotStatus').mockResolvedValue(null);

      renderWithRouter(<LotManagementPage />);
      fireEvent.click((await screen.findAllByTitle(/Bấm để chuyển đổi trạng thái bãi đỗ/i))[0]);
      fireEvent.click(screen.getAllByRole('button', { name: /Đóng cửa/i })[0]);

      expect(await screen.findByText('Không đổi được trạng thái. Vui lòng thử lại.')).toBeDefined();
    });

    it('shows a lot deactivated by the admin as read-only, with no reactivate button', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue({
        ...TEST_LOTS_RESPONSE,
        items: [{ ...TEST_LOTS_RESPONSE.items[0], isActive: false }],
      } as any);

      renderWithRouter(<LotManagementPage />);
      expect(await screen.findByText(/Admin đã ngừng hoạt động bãi này/)).toBeDefined();
      expect(screen.queryByRole('button', { name: /Kích hoạt lại/i })).toBeNull();
    });
  });

  describe('LotLayoutEditorPage (Edit Mode Only)', () => {
    it('renders view and modify studio with floor canvas and inspector, without lot creation or toolbar modes', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TEST_LOTS_RESPONSE as any);
      vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue(TEST_SLOTS_RESPONSE as any);

      renderWithRouter(<LotLayoutEditorPage />);
      expect(screen.getByText(/Xem & Chỉnh Sửa Sơ Đồ Ô Đỗ/i)).toBeDefined();
      expect(screen.getAllByText('Bãi của tôi').length).toBeGreaterThan(0);

      await waitFor(() => {
        expect(screen.getAllByText(/Lot Central - Vincom Center/i).length).toBeGreaterThan(0);
      });

      expect(screen.queryByText('Xuất JSON')).toBeNull();
      expect(screen.queryByText('Lưu Sơ Đồ')).toBeNull();
      expect(screen.queryByText('Xem 3D Twin')).toBeNull();
      expect(screen.getByTestId('lot-info-panel')).toBeDefined();
      // Bảng giá nay ở trang riêng /manager/pricing
      expect(screen.queryByText('Bảng giá dịch vụ')).toBeNull();
      expect(screen.queryByText('Chọn vị trí')).toBeNull();
      expect(screen.queryByText('Thêm ô')).toBeNull();
      expect(screen.queryByText('Đổi loại')).toBeNull();
      expect(screen.queryByText('Đánh số lại')).toBeNull();
      expect(screen.queryByText('Xóa ô')).toBeNull();
      expect(screen.queryByText('Thiết Kế & Import')).toBeNull();
    });

    it('allows selecting a spot, does not display slot id, and unselects when clicking outside', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TEST_LOTS_RESPONSE as any);
      vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue(TEST_SLOTS_RESPONSE as any);

      renderWithRouter(<LotLayoutEditorPage />);

      await waitFor(() => {
        expect(screen.getByText('Chi tiết vị trí')).toBeDefined();
      });

      expect(screen.getByText('Mã vị trí (Spot Code)')).toBeDefined();
      expect(screen.getByText('Lưu Cập Nhật Ô Đỗ')).toBeDefined();
      expect(screen.queryByText('Xóa vị trí này')).toBeNull();

      const mapWrapper = document.getElementById('arch-map-wrapper');
      if (mapWrapper) {
        fireEvent.click(mapWrapper);
      }
      await waitFor(() => {
        expect(screen.getByText('Chưa chọn ô đỗ nào')).toBeDefined();
      });
    });

    it('provides 2 slot type buttons (Standard and EV only, no handicap or motorbike) and a 3-mode switch for operational status', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TEST_LOTS_RESPONSE as any);
      vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue(TEST_SLOTS_RESPONSE as any);

      renderWithRouter(<LotLayoutEditorPage />);

      await waitFor(() => {
        expect(screen.getByText('Loại phương tiện')).toBeDefined();
      });

      expect(screen.getByRole('button', { name: /Ô tô Tiêu chuẩn/i })).toBeDefined();
      expect(screen.getByRole('button', { name: /Xe điện có trạm sạc/i })).toBeDefined();
      expect(screen.queryByRole('button', { name: /Người khuyết tật/i })).toBeNull();
      expect(screen.queryByRole('button', { name: /\bVIP\b/i })).toBeNull();
      // The system supports cars only (OR-LOT-10)
      expect(screen.queryByRole('button', { name: /Xe máy/i })).toBeNull();

      const evBtn = screen.getByRole('button', { name: /Xe điện có trạm sạc/i });
      fireEvent.click(evBtn);

      expect(screen.getByText('Trạng thái vận hành')).toBeDefined();
      expect(screen.getByText('(lot state)')).toBeDefined();
      expect(screen.getByRole('button', { name: /Sẵn sàng/i })).toBeDefined();
      expect(screen.getByRole('button', { name: /Bảo trì/i })).toBeDefined();
      expect(screen.getByRole('button', { name: /Vô hiệu/i })).toBeDefined();

      const statusBadge = document.getElementById('spot-status-badge');
      expect(statusBadge).toBeDefined();

      // Click "Bảo trì" mode while slot is occupied -> Activates Safety Switch!
      const maintBtn = screen.getByRole('button', { name: /Bảo trì/i });
      fireEvent.click(maintBtn);
      expect(screen.getByText(/Khóa an toàn đang kích hoạt \(Safety Switch\)/i)).toBeDefined();

      // Simulate safety switch release (returning to free) -> Auto-transitions to maintenance
      const releaseBtn = screen.getByRole('button', { name: /Trả về Trống & Áp dụng ngay/i });
      fireEvent.click(releaseBtn);
      expect(screen.getByText(/Chặn người dùng sử dụng ô đỗ này, vẫn hiển thị trên sơ đồ bãi đỗ/i)).toBeDefined();

      // Click "Vô hiệu" mode while free -> Immediate transition
      const unavailBtn = screen.getByRole('button', { name: /Vô hiệu/i });
      fireEvent.click(unavailBtn);
      expect(screen.getByText(/hiển thị màu xám trên sơ đồ quản trị và ẩn hoàn toàn trên sơ đồ của khách hàng/i)).toBeDefined();
    });

    it('shows the lot info panel and only a link to the separate pricing page', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TEST_LOTS_RESPONSE as any);
      vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue(TEST_SLOTS_RESPONSE as any);
      const getLot = vi.spyOn(ParkingLotService, 'getLotById').mockResolvedValue(TEST_LOTS_RESPONSE.items[0] as any);
      renderWithRouter(<LotLayoutEditorPage />);

      expect(await screen.findByTestId('lot-info-panel')).toBeDefined();
      expect(screen.queryByTestId('lot-pricing-panel')).toBeNull();
      expect(screen.getByRole('link', { name: /Bảng giá của bãi này/ }).getAttribute('href')).toBe('/manager/pricing?lotId=lot-central');
      // The old fake fields (district, motorbike price) are gone
      expect(screen.queryByText(/Quận \/ Khu vực/)).toBeNull();
      expect(screen.queryByText(/Giá xe máy/)).toBeNull();
      await waitFor(() => expect(getLot).toHaveBeenCalledWith('lot-central'));
    });

    it('supports batch selection of slots and changing vehicle type and state in batch', async () => {
      vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(TEST_LOTS_RESPONSE as any);
      vi.spyOn(ParkingSpotService, 'getSlots').mockResolvedValue(TEST_SLOTS_RESPONSE as any);

      renderWithRouter(<LotLayoutEditorPage />);

      await waitFor(() => {
        expect(screen.getByText('Chi tiết vị trí')).toBeDefined();
      });

      const batchTabBtn = screen.getByRole('button', { name: /Batch Edit/i });
      fireEvent.click(batchTabBtn);

      const selectAllBtn = screen.getByRole('button', { name: /^Chọn tất cả/i });
      fireEvent.click(selectAllBtn);

      expect(screen.getByText(/Chỉnh sửa hàng loạt/i)).toBeDefined();
      expect(screen.getByText(/vị trí trên sơ đồ/i)).toBeDefined();

      const searchInput = screen.getByPlaceholderText(/Nhập mã ô để tìm/i);
      fireEvent.change(searchInput, { target: { value: 'G-A01' } });
      expect(screen.getByText(/Các mã ô khớp với "G-A01":/i)).toBeDefined();

      const selectSearchedBtn = screen.getByRole('button', { name: /^Chọn tất cả/i });
      fireEvent.click(selectSearchedBtn);

      const evBtn = screen.getByRole('button', { name: /Xe điện có trạm sạc/i });
      fireEvent.click(evBtn);

      const maintBtn = screen.getByRole('button', { name: /Bảo trì/i });
      fireEvent.click(maintBtn);

      const saveBatchBtn = screen.getByRole('button', { name: /Lưu thay đổi/i });
      expect(saveBatchBtn).toBeDefined();
      fireEvent.click(saveBatchBtn);
    }, 15000);

    it('renders outdoor lot with calibrated outdoor markings, 232 slots, and zoomable 2D controls', async () => {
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

      renderWithRouter(<LotLayoutEditorPage />);

      await waitFor(() => {
        expect(screen.getAllByText(/Bãi xe ngoài trời B/i).length).toBeGreaterThan(0);
      });

      // Verify 2D zoom controls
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

      // Verify outdoor markings exist and indoor building markings are NOT present
      expect(screen.getByText('CỔNG VÀO')).toBeDefined();
      expect(screen.getByText('CỔNG RA')).toBeDefined();
      expect(screen.getByText('LỐI VÀO')).toBeDefined();
      expect(screen.getByText('LỐI RA')).toBeDefined();
      expect(screen.getByText('EV01')).toBeDefined();
      expect(screen.getAllByText('WC').length).toBe(2);

      // Verify indoor multi-story features are suppressed
      expect(screen.queryByText('Thang máy')).toBeNull();
      expect(screen.queryByText('Thang bộ')).toBeNull();
      expect(screen.queryByText('ĐƯỜNG RAMP LÊN CÁC TẦNG')).toBeNull();
      expect(screen.queryByText('EXIT')).toBeNull();
    });
  });
});
