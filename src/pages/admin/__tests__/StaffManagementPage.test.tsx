import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import StaffManagementPage from '../StaffManagementPage';
import { userService, StaffUserItem } from '@/services/api/user.service';
import { staffAssignmentService, StaffAssignmentItem } from '@/services/api/staff-assignment.service';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { useUserStore } from '@/stores/useUserStore';
import { SignalRService } from '@/services/realtime/signalr.service';
import { toast } from 'sonner';

const mockStaff: StaffUserItem[] = [
  {
    userId: 'staff-uuid-1',
    email: 'staff1@gmail.com',
    fullName: 'Nguyễn Văn An',
    phoneNumber: '0901234567',
    avatarUrl: '',
    status: true,
    roleName: 'Staff',
    createdAt: '2026-01-01T00:00:00Z',
  },
  {
    userId: 'staff-uuid-2',
    email: 'staff2@gmail.com',
    fullName: 'Trần Thị Bình',
    phoneNumber: '0909876543',
    avatarUrl: '',
    status: true,
    roleName: 'Staff',
    createdAt: '2026-02-01T00:00:00Z',
  },
];

const mockAssignments: StaffAssignmentItem[] = [
  {
    id: 'assign-uuid-1',
    staffUserId: 'staff-uuid-1',
    parkingLotId: 'lot-central',
    lotName: 'Bãi xe Trung tâm',
    lotCode: 'LOT-01',
    assignedFrom: '2026-10-01T08:00:00Z',
    isActive: true,
    note: 'Ca sáng chốt vào',
  },
];

const mockLots: any[] = [
  {
    id: 'lot-central',
    name: 'Bãi xe Trung tâm',
    code: 'LOT-01',
    status: 'active',
    address: '123 Đường A',
    totalCapacity: 100,
    occupiedSlots: 20,
    totalFloors: 3,
    todayRevenue: 5000000,
    pricing: { hourlyCar: 15000, overnightCar: 50000 },
  },
  {
    id: 'lot-outdoor',
    name: 'Bãi xe Ngoài trời B',
    code: 'LOT-02',
    status: 'active',
    address: '456 Đường B',
    totalCapacity: 200,
    occupiedSlots: 50,
    totalFloors: 1,
    todayRevenue: 3000000,
    pricing: { hourlyCar: 10000, overnightCar: 40000 },
  },
];

describe('StaffManagementPage (Personnel & Staff Assignment Management)', () => {
  beforeEach(() => {
    useUserStore.setState({
      role: 'admin',
      userId: 'admin-uuid',
      userName: 'Quản trị viên',
    });

    vi.spyOn(userService, 'getStaffUsers').mockResolvedValue({
      success: true,
      message: 'OK',
      data: mockStaff,
    });

    vi.spyOn(staffAssignmentService, 'getAssignments').mockResolvedValue({
      success: true,
      message: 'OK',
      data: mockAssignments,
    });

    vi.spyOn(ParkingLotService, 'getParkingLots').mockResolvedValue({
      items: mockLots,
      totalCount: mockLots.length,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    } as any);

    vi.spyOn(SignalRService, 'onStaffAssignmentChanged').mockReturnValue(() => {});
  });

  const renderPage = () =>
    render(
      <BrowserRouter>
        <StaffManagementPage />
      </BrowserRouter>
    );

  it('renders page header, 3 KPI metrics, and table rows', async () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1 })).toBeDefined();

    // Check KPI metrics
    expect(screen.getByText('Tổng số nhân sự')).toBeDefined();
    expect(screen.getByText('Đang làm việc tại bãi')).toBeDefined();

    await screen.findByText('Nguyễn Văn An');

    // Table headers
    expect(screen.getByText('Thay đổi gần nhất')).toBeDefined();

    // Staff names in table
    expect(screen.getByText('Nguyễn Văn An')).toBeDefined();
    expect(screen.getByText('Trần Thị Bình')).toBeDefined();

    // Assigned lot for staff 1 (present in both table row and filter option)
    expect(screen.getAllByText('Bãi xe Trung tâm').length).toBeGreaterThan(0);

    // Unassigned badge for staff 2
    expect(screen.getAllByText('Chưa phân bãi').length).toBeGreaterThan(0);

    // Actions buttons: Phân bãi (xanh lá) cho chưa phân bãi, Hủy phân bãi (đỏ) cho đã phân bãi
    expect(screen.getByRole('button', { name: /^Hủy phân bãi$/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /^Phân bãi$/i })).toBeDefined();
    expect(screen.queryByRole('button', { name: /Chỉnh sửa/i })).toBeNull();
  });

  it('filters staff list when typing in search input', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Nguyễn Văn An')).toBeDefined();
      expect(screen.getByText('Trần Thị Bình')).toBeDefined();
    });

    const searchInput = screen.getByPlaceholderText(/Tìm theo họ tên nhân viên/i);
    fireEvent.change(searchInput, { target: { value: 'Bình' } });

    await waitFor(() => {
      expect(screen.queryByText('Nguyễn Văn An')).toBeNull();
      expect(screen.getByText('Trần Thị Bình')).toBeDefined();
    });
  });

  it('renders lot filter dropdown options without quantity counts', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Tất cả bãi xe' })).toBeDefined();
      expect(screen.getByRole('option', { name: 'Bãi xe Trung tâm' })).toBeDefined();
      expect(screen.getByRole('option', { name: 'Bãi xe Ngoài trời B' })).toBeDefined();
      expect(screen.getByRole('option', { name: 'Chưa phân bãi' })).toBeDefined();

      // Ensure no count suffixes like (2), (1 NV), or (0) exist in options
      expect(screen.queryByRole('option', { name: /Tất cả bãi xe \(/i })).toBeNull();
      expect(screen.queryByRole('option', { name: /NV\)/i })).toBeNull();
      expect(screen.queryByRole('option', { name: /Chưa phân bãi \(/i })).toBeNull();
    });
  });

  it('opens transfer modal with pre-selected staff member when clicking assign button on unassigned staff', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Trần Thị Bình')).toBeDefined();
    });

    // Staff 2 is unassigned, click green "Phân bãi" button
    const assignBtn = screen.getByRole('button', { name: /^Phân bãi$/i });
    fireEvent.click(assignBtn);

    await waitFor(() => {
      // Modal should be open with title "Hồ sơ nhân sự"
      expect(screen.getByText('Hồ sơ nhân sự')).toBeDefined();
      // Staff 2's name should be displayed in modal card
      expect(screen.getAllByText('Trần Thị Bình').length).toBeGreaterThan(0);
    });
  });

  it('renders unassign button for assigned staff and opens modal when clicking assigned lot name', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Nguyễn Văn An')).toBeDefined();
    });

    // Staff 1 is assigned -> has red "Hủy phân bãi" button
    expect(screen.getByRole('button', { name: /Hủy phân bãi/i })).toBeDefined();

    // Clicking on assigned lot name opens the modal
    const lotLink = screen.getByRole('button', { name: /Bãi xe Trung tâm/i });
    fireEvent.click(lotLink);

    await waitFor(() => {
      expect(screen.getByText('Hồ sơ nhân sự')).toBeDefined();
      expect(screen.getByText(/Bãi hiện tại: Bãi xe Trung tâm/i)).toBeDefined();

      // Verify staff profile input form is removed (only lot info is kept)
      expect(screen.queryByDisplayValue('Nguyễn Văn An')).toBeNull();
      expect(screen.queryByDisplayValue('staff1@gmail.com')).toBeNull();
      expect(screen.queryByDisplayValue('Staff@123456')).toBeNull();

      // Save button is disabled because default selected lot is current lot
      const saveBtn = screen.getByRole('button', { name: /^Lưu$/i });
      expect((saveBtn as HTMLButtonElement).disabled).toBe(true);

      // Selecting a different lot enables the save button
      const outdoorLotCard = screen.getByText('Bãi xe Ngoài trời B', { selector: 'span' });
      fireEvent.click(outdoorLotCard);
      expect((saveBtn as HTMLButtonElement).disabled).toBe(false);
    });

    // Submitting the form calls toast.success
    const toastSpy = vi.spyOn(toast, 'success');
    vi.spyOn(staffAssignmentService, 'transferStaff').mockResolvedValueOnce({
      success: true,
      message: 'Điều chuyển thành công',
    } as any);

    const saveBtn = screen.getByRole('button', { name: /^Lưu$/i });
    fireEvent.click(saveBtn);
    await waitFor(() => {
      expect(toastSpy).toHaveBeenCalledWith('Đã điều chuyển nhân viên sang bãi mới!');
    });
  });

  it('renders pagination footer with 6 items per page and page navigation controls', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Nguyễn Văn An')).toBeDefined();
    });

    // Check pagination footer
    expect(screen.getByText(/Hiển thị/i)).toBeDefined();
    expect(screen.getByText(/trên tổng số/i)).toBeDefined();
    expect(screen.getByText(/6 nhân sự \/ trang/i)).toBeDefined();
    expect(screen.getByRole('navigation', { name: /Phân trang nhân sự/i })).toBeDefined();
  });
});
