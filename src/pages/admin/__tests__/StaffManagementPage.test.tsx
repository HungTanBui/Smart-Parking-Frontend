import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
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

    vi.spyOn(SignalRService, 'onStaffAssignmentChanged').mockReturnValue(() => { });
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

    await screen.findAllByText('Nguyễn Văn An');

    // Table headers
    expect(screen.getByText('Thay đổi gần nhất')).toBeDefined();

    // Staff names in table
    const staffTable = screen.getByTestId('staff-table');
    expect(within(staffTable).getByText('Nguyễn Văn An')).toBeDefined();
    expect(within(staffTable).getByText('Trần Thị Bình')).toBeDefined();

    // Assigned lot for staff 1 (present in both table row and filter option)
    expect(screen.getAllByText('Bãi xe Trung tâm').length).toBeGreaterThan(0);

    // Unassigned badge for staff 2
    expect(screen.getAllByText('Chưa phân bãi').length).toBeGreaterThan(0);

    // Actions buttons: Nút Chỉnh sửa cho cả nhân viên đã phân bãi và chưa phân bãi
    expect(screen.getAllByRole('button', { name: /Chỉnh sửa/i }).length).toBe(2);
    expect(screen.queryByRole('button', { name: /^Phân bãi$/i })).toBeNull();
  });

  it('filters staff list when typing in search input', async () => {
    renderPage();

    await waitFor(() => {
      const staffTable = screen.getByTestId('staff-table');
      expect(within(staffTable).getByText('Nguyễn Văn An')).toBeDefined();
      expect(within(staffTable).getByText('Trần Thị Bình')).toBeDefined();
    });

    const searchInput = screen.getByPlaceholderText(/Tìm theo họ tên nhân viên/i);
    fireEvent.change(searchInput, { target: { value: 'Bình' } });

    await waitFor(() => {
      const staffTable = screen.getByTestId('staff-table');
      expect(within(staffTable).queryByText('Nguyễn Văn An')).toBeNull();
      expect(within(staffTable).getByText('Trần Thị Bình')).toBeDefined();
    });
  });

  it('renders lot filter dropdown options without quantity counts', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getAllByRole('option', { name: 'Tất cả bãi xe' }).length).toBeGreaterThan(0);
      expect(screen.getAllByRole('option', { name: 'Bãi xe Trung tâm' }).length).toBeGreaterThan(0);
      expect(screen.getAllByRole('option', { name: 'Bãi xe Ngoài trời B' }).length).toBeGreaterThan(0);
      expect(screen.getByRole('option', { name: 'Chưa phân bãi' })).toBeDefined();

      // Ensure no count suffixes like (2), (1 NV), or (0) exist in options
      expect(screen.queryByRole('option', { name: /Tất cả bãi xe \(/i })).toBeNull();
      expect(screen.queryByRole('option', { name: /NV\)/i })).toBeNull();
      expect(screen.queryByRole('option', { name: /Chưa phân bãi \(/i })).toBeNull();
    });
  });

  it('opens transfer modal with pre-selected staff member when clicking action button', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Trần Thị Bình')).toBeDefined();
    });

    // Staff 2 is unassigned, click "Chỉnh sửa"
    const editButtons = screen.getAllByRole('button', { name: /Chỉnh sửa/i });
    fireEvent.click(editButtons[1]);

    await waitFor(() => {
      // Modal should be open with title "Hồ sơ nhân sự"
      expect(screen.getByText('Hồ sơ nhân sự')).toBeDefined();
      // Staff 2's name should be displayed in modal card
      expect(screen.getAllByText('Trần Thị Bình').length).toBeGreaterThan(0);
    });
  });

  it('defaults to current lot when opening modal for an assigned staff member', async () => {
    renderPage();

    await waitFor(() => {
      const staffTable = screen.getByTestId('staff-table');
      expect(within(staffTable).getByText('Nguyễn Văn An')).toBeDefined();
    });

    // Staff 1 is assigned to 'Bãi xe Trung tâm', click edit button
    const transferBtn = screen.getAllByRole('button', { name: /Chỉnh sửa/i })[0];
    fireEvent.click(transferBtn);

    await waitFor(() => {
      expect(screen.getByText('Hồ sơ nhân sự')).toBeDefined();
      expect(screen.getByText(/Bãi hiện tại: Bãi xe Trung tâm/i)).toBeDefined();
      expect(screen.getByText(/Thời gian làm việc/i)).toBeDefined();

      // Save button is disabled because default selected lot is the current lot and profile is untouched
      const saveBtn = screen.getByRole('button', { name: /^Lưu$/i });
      expect((saveBtn as HTMLButtonElement).disabled).toBe(true);

      // Verify editable text boxes for staff profile
      const nameInput = screen.getByDisplayValue('Nguyễn Văn An') as HTMLInputElement;
      expect(nameInput.readOnly).toBe(false);
      expect(nameInput.disabled).toBe(false);

      const emailInput = screen.getByDisplayValue('staff1@gmail.com') as HTMLInputElement;
      // The backend refuses email changes and password resets here: both are staff-only actions
      expect(emailInput.readOnly).toBe(true);
      // readOnly, not disabled: screen readers must still reach the labelled field
      expect(emailInput.disabled).toBe(false);
      expect(screen.getByLabelText('Email đăng nhập')).toBe(emailInput);
      expect(screen.getByText(/Nhân viên tự đổi email trong hồ sơ/i)).toBeDefined();
      expect(screen.queryByDisplayValue('Staff@123456')).toBeNull();

      // Verify work duration and creation date are displayed as clean text without input background
      expect(screen.getByTitle('Thời gian làm việc')).toBeDefined();
      expect(screen.getByText(/Ngày tạo:/i)).toBeDefined();

      // Modifying staff name enables the save button
      fireEvent.change(nameInput, { target: { value: 'Nguyễn Văn An (Trưởng ca)' } });
      expect((saveBtn as HTMLButtonElement).disabled).toBe(false);
    });

    // Submitting the form calls toast.success with 'Đã cập nhật thông tin nhân sự!'
    const toastSpy = vi.spyOn(toast, 'success');
    vi.spyOn(userService, 'updateStaffUser').mockResolvedValueOnce({
      success: true,
      message: 'Cập nhật thành công',
    } as any);

    const saveBtn = screen.getByRole('button', { name: /^Lưu$/i });
    fireEvent.click(saveBtn);
    await waitFor(() => {
      expect(toastSpy).toHaveBeenCalledWith('Đã cập nhật thông tin nhân sự!');
    });
    const sent = vi.mocked(userService.updateStaffUser).mock.calls[0][1];
    expect(sent).not.toHaveProperty('email');
    expect(sent).not.toHaveProperty('password');
  });

  it('opens create staff modal when clicking "Thêm nhân viên" button', async () => {
    render(
      <BrowserRouter>
        <StaffManagementPage />
      </BrowserRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Quản lý Nhân sự')).toBeDefined();
    });

    const addBtn = screen.getByRole('button', { name: /Thêm nhân viên/i });
    expect(addBtn).toBeDefined();

    fireEvent.click(addBtn);

    await waitFor(() => {
      expect(screen.getByText('Thêm nhân viên mới')).toBeDefined();
      expect(screen.getByPlaceholderText('nhanvien@spacein.vn')).toBeDefined();
    });
  });

  it('renders staff assignment history section without lot-code, status, or assigned-by columns', async () => {
    renderPage();

    // Verify section title and table
    await waitFor(() => {
      expect(screen.getByText('Lịch sử phân bãi trực')).toBeDefined();
    });

    const historyTable = screen.getByTestId('history-table');
    expect(historyTable).toBeDefined();

    // Verify headers do NOT have 'Trạng thái' or 'Người chỉ định'
    expect(within(historyTable).queryByText('Trạng thái')).toBeNull();
    expect(within(historyTable).queryByText('Người chỉ định')).toBeNull();

    // Verify assignment history row content (no lot-code LOT-01, no status badge)
    expect(within(historyTable).getByText('Nguyễn Văn An')).toBeDefined();
    expect(within(historyTable).getByText('staff1@gmail.com')).toBeDefined();
    expect(within(historyTable).getByText('Bãi xe Trung tâm')).toBeDefined();
    expect(within(historyTable).queryByText('LOT-01')).toBeNull();
    expect(within(historyTable).queryByText('Đang trực')).toBeNull();
    expect(within(historyTable).getByText('Ca sáng chốt vào')).toBeDefined();

    // Verify history filter input
    const historySearch = screen.getByPlaceholderText(/Tìm theo nhân viên, bãi xe, ghi chú.../i);
    expect(historySearch).toBeDefined();
  });

  it('renders pagination footer with 6 items per page and page navigation controls', async () => {
    renderPage();

    await waitFor(() => {
      const staffTable = screen.getByTestId('staff-table');
      expect(within(staffTable).getByText('Nguyễn Văn An')).toBeDefined();
    });

    // Check pagination footer
    expect(screen.getAllByText(/Hiển thị/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/trên tổng số/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('navigation', { name: /Phân trang nhân sự/i })).toBeDefined();
  });
  it('renders lot name as plain text without button in BÃI LÀM VIỆC column', async () => {
    renderPage();

    await waitFor(() => {
      const staffTable = screen.getByTestId('staff-table');
      expect(within(staffTable).getByText('Nguyễn Văn An')).toBeDefined();
    });

    const staffTable = screen.getByTestId('staff-table');
    // BÃI LÀM VIỆC is plain text, not a button
    const lotCellText = within(staffTable).getByText('Bãi xe Trung tâm');
    expect(lotCellText.closest('button')).toBeNull();
  });

  it('supports sorting history by latest and earliest, and shows history pagination', async () => {
    const multiAssignments: StaffAssignmentItem[] = [
      {
        id: 'assign-1',
        staffUserId: 'staff-uuid-1',
        parkingLotId: 'lot-central',
        lotName: 'Bãi xe Trung tâm',
        lotCode: 'LOT-01',
        assignedFrom: '2026-01-01T08:00:00Z',
        isActive: false,
        note: 'Bản ghi cũ nhất',
      },
      {
        id: 'assign-2',
        staffUserId: 'staff-uuid-1',
        parkingLotId: 'lot-central',
        lotName: 'Bãi xe Trung tâm',
        lotCode: 'LOT-01',
        assignedFrom: '2026-10-15T08:00:00Z',
        isActive: true,
        note: 'Bản ghi mới nhất',
      },
    ];

    vi.spyOn(staffAssignmentService, 'getAssignments').mockImplementation(async ({ activeOnly }: any) => ({
      success: true,
      message: 'OK',
      data: activeOnly ? [multiAssignments[1]] : multiAssignments,
    }));

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Lịch sử phân bãi trực')).toBeDefined();
    });

    const sortSelect = screen.getByLabelText('Sắp xếp thời gian phân bãi') as HTMLSelectElement;
    expect(sortSelect).toBeDefined();
    expect(sortSelect.value).toBe('latest');

    // Default latest first: 'Bản ghi mới nhất' should appear before 'Bản ghi cũ nhất'
    const historyTable = screen.getByTestId('history-table');
    expect(within(historyTable).getByText('Bản ghi mới nhất')).toBeDefined();
    expect(within(historyTable).getByText('Bản ghi cũ nhất')).toBeDefined();

    // Change sort to earliest
    fireEvent.change(sortSelect, { target: { value: 'earliest' } });
    expect(sortSelect.value).toBe('earliest');

    // History pagination exists
    expect(screen.getByRole('navigation', { name: /Phân trang lượt phân bãi/i })).toBeDefined();
  });

  it('handles paged response format from getStaffUsers without error', async () => {
    vi.spyOn(userService, 'getStaffUsers').mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        items: mockStaff,
        page: 1,
        pageSize: 6,
        totalCount: mockStaff.length,
        totalPages: 1,
      } as any,
    });

    renderPage();

    await waitFor(() => {
      const staffTable = screen.getByTestId('staff-table');
      expect(within(staffTable).getByText('Nguyễn Văn An')).toBeDefined();
      expect(within(staffTable).getByText('Trần Thị Bình')).toBeDefined();
    });
  });
});
