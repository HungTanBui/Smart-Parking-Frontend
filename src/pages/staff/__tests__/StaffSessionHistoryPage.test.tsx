import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import StaffSessionHistoryPage from '../StaffSessionHistoryPage';
import { checkinService, SessionHistoryItem } from '@/services/api/checkin.service';
import { useUserStore } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';

const mockItems: SessionHistoryItem[] = [
  {
    id: 's-111',
    sessionCode: 'SES-20261023-A11111',
    entryLicensePlate: '27F-222.27',
    exitLicensePlate: undefined,
    slotCode: 'A-01',
    vehicleType: 'Car',
    checkInDate: '23-10-2026',
    checkInTime: '14:20:00',
    checkOutDate: undefined,
    checkOutTime: undefined,
    totalDuration: '01h 15m',
    totalFee: 0,
    status: 'Active',
    checkInStaffName: 'Nguyễn Văn An',
    checkOutStaffName: undefined,
    entryConfidence: 96.5,
    entryFullImageUrl: '/api/v1/sessions/s-111/images/entry-full',
    entryCroppedPlateUrl: '/api/v1/sessions/s-111/images/entry-plate',
  },
  {
    id: 's-222',
    sessionCode: 'SES-20261023-B22222',
    entryLicensePlate: '51K-882.99',
    exitLicensePlate: '51K-882.99',
    slotCode: 'A-12',
    vehicleType: 'Car',
    checkInDate: '23-10-2026',
    checkInTime: '10:00:00',
    checkOutDate: '23-10-2026',
    checkOutTime: '12:30:00',
    totalDuration: '02h 30m',
    totalFee: 45000,
    status: 'Completed',
    checkInStaffName: 'Trần Thị Bình',
    checkOutStaffName: 'Nguyễn Văn An',
    entryConfidence: 98.0,
    exitConfidence: 97.5,
    isPlateMatched: true,
    entryFullImageUrl: '/api/v1/sessions/s-222/images/entry-full',
    entryCroppedPlateUrl: '/api/v1/sessions/s-222/images/entry-plate',
    exitFullImageUrl: '/api/v1/sessions/s-222/images/exit-full',
    exitCroppedPlateUrl: '/api/v1/sessions/s-222/images/exit-plate',
  },
];

describe('StaffSessionHistoryPage (Staff Vehicle History Table & Detail Modal)', () => {
  beforeEach(() => {
    useUserStore.setState({
      role: 'staff',
      userId: 'staff-user-1',
      assignedLots: [{ id: 'lot-1', name: 'Bãi xe Trung tâm', code: 'LOT-01' }],
    });
    useParkingLotStore.setState({
      activeLotId: 'lot-1',
      activeLotName: 'Bãi xe Trung tâm',
      activeLotCode: 'LOT-01',
    });

    vi.spyOn(checkinService, 'getSessionHistory').mockResolvedValue({
      items: mockItems,
      totalCount: 2,
      page: 1,
      pageNumber: 1,
      pageSize: 15,
      totalPages: 1,
    });
    vi.spyOn(checkinService, 'getSessionDetail').mockResolvedValue(null);
    vi.spyOn(checkinService, 'getLostTicketDocuments').mockResolvedValue([]);
  });

  const renderPage = () =>
    render(
      <BrowserRouter>
        <StaffSessionHistoryPage />
      </BrowserRouter>
    );

  it('renders history page header, filter buttons, and search input', async () => {
    renderPage();

    expect(screen.getByText('Lịch sử hoạt động bãi xe')).toBeDefined();
    expect(screen.getByText('Tất cả')).toBeDefined();
    expect(screen.getByText('Đang đỗ')).toBeDefined();
    expect(screen.getByText('Đã ra bãi')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Mất vé' })).toBeDefined();
    expect(
      screen.getByPlaceholderText(/Tìm theo biển số vào, ra, ô đỗ hoặc số vé/i)
    ).toBeDefined();

    await waitFor(() => {
      expect(screen.getByText('27F-222.27')).toBeDefined();
      // Outer table must NOT show 'Mã phiên', 'Nhân viên trực', or 'Xem' columns or outer session codes
      expect(screen.queryByText('Mã phiên')).toBeNull();
      expect(screen.queryByText('Nhân viên trực')).toBeNull();
      expect(screen.queryByRole('columnheader', { name: 'Xem' })).toBeNull();
      expect(screen.queryByText('SES-20261023-A11111')).toBeNull();
      // US-5.5: the ticket column shows the 6 characters printed big on the ticket, the whole code on hover.
      expect(screen.getByText('Số vé')).toBeDefined();
      expect(screen.getByText('A11111').getAttribute('title')).toBe('SES-20261023-A11111');
      expect(screen.getAllByText('51K-882.99').length).toBeGreaterThan(0);
      expect(screen.getByText(/45\.000 ₫/i)).toBeDefined();
    });
  });

  it('opens session detail modal when clicking a session row', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('27F-222.27')).toBeDefined();
    });

    // Click on row 1 (by plate 27F-222.27)
    const plateCell = screen.getByText('27F-222.27');
    fireEvent.click(plateCell);

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeDefined();
      expect(screen.getByText('Đang đỗ trong bãi')).toBeDefined();
      expect(screen.queryByText(/Phiên gửi xe:/i)).toBeNull();
      expect(screen.getByText('Hình ảnh đối chiếu AI')).toBeDefined();
      expect(screen.getByText('Thông số chi tiết phiên')).toBeDefined();
      expect(screen.getByText('Xe đang đỗ trong bãi')).toBeDefined();
    });

    // Close modal via Header close (X) button
    const closeBtn = screen.getByRole('button', { name: 'Đóng chi tiết phiên' });
    fireEvent.click(closeBtn);

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('renders unassigned warning banner when staff has no assigned lots', () => {
    useUserStore.setState({
      role: 'staff',
      userId: 'staff-unassigned',
      assignedLots: [],
    });
    useParkingLotStore.setState({ activeLotId: null });

    renderPage();

    expect(screen.getByText('Chưa Được Phân Công Bãi Trực')).toBeDefined();
    expect(
      screen.getByText(/Tài khoản nhân viên của bạn hiện tại chưa được gán vào bất kỳ bãi đỗ xe nào/i)
    ).toBeDefined();
    expect(checkinService.getSessionHistory).not.toHaveBeenCalled();
  });

  it('requests status LostTicket and resets to page 1 when the Mất vé tab is clicked', async () => {
    const historySpy = vi.spyOn(checkinService, 'getSessionHistory').mockResolvedValue({
      items: mockItems,
      totalCount: 30,
      page: 1,
      pageNumber: 1,
      pageSize: 15,
      totalPages: 2,
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('27F-222.27')).toBeDefined();
    });

    // Move to page 2 first to verify switching to Mất vé resets to page 1
    fireEvent.click(screen.getByRole('button', { name: /Sau/i }));
    await waitFor(() => {
      expect(historySpy).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'All', page: 2 })
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Mất vé' }));
    await waitFor(() => {
      expect(historySpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'LostTicket', page: 1 })
      );
    });
  });

  it('shows a Mất vé badge only on rows with hasLostTicket true', async () => {
    vi.spyOn(checkinService, 'getSessionHistory').mockResolvedValue({
      items: [
        { ...mockItems[0], hasLostTicket: false },
        { ...mockItems[1], hasLostTicket: true },
      ],
      totalCount: 2,
      page: 1,
      pageNumber: 1,
      pageSize: 15,
      totalPages: 1,
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('27F-222.27')).toBeDefined();
    });

    const regularRow = screen.getByText('27F-222.27').closest('tr')!;
    const lostTicketRow = screen.getByText('B22222').closest('tr')!;

    expect(within(regularRow).queryByText('Mất vé')).toBeNull();
    expect(within(lostTicketRow).getByText('Mất vé')).toBeDefined();
    expect(within(lostTicketRow).getByText('Đã ra bãi')).toBeDefined();
  });
});
