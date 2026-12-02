import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { toast } from 'sonner';
import SessionDetailModal from '../SessionDetailModal';
import { checkinService, SessionHistoryItem, SessionDetailData } from '@/services/api/checkin.service';
import { useUserStore } from '@/stores/useUserStore';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/services/api/checkin.service', async () => {
  const actual = await vi.importActual<typeof import('@/services/api/checkin.service')>(
    '@/services/api/checkin.service'
  );
  return {
    ...actual,
    checkinService: {
      getSessionDetail: vi.fn().mockResolvedValue(null),
      getLostTicketDocuments: vi.fn().mockResolvedValue([]),
      getLostTicketDocumentBlob: vi.fn(),
    },
    resolveSessionImageUrl: (url?: string) => url || '',
  };
});

describe('SessionDetailModal', () => {
  const originalClipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  const originalExecCommand = document.execCommand;

  beforeEach(() => {
    vi.clearAllMocks();
    useUserStore.setState({ fullName: '', userName: '' });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    if (originalClipboardDescriptor) {
      Object.defineProperty(navigator, 'clipboard', originalClipboardDescriptor);
    } else {
      delete (navigator as { clipboard?: unknown }).clipboard;
    }
    document.execCommand = originalExecCommand;
  });

  const mockSession: SessionHistoryItem = {
    id: 'sess-123',
    sessionCode: 'SES-20261122-A1B2C3',
    entryLicensePlate: '29A-12345',
    exitLicensePlate: '29A-12345',
    slotCode: 'A01',
    checkInTime: '10:00:00',
    checkInDate: '28-10-2026',
    checkOutTime: '11:00:00',
    checkOutDate: '28-10-2026',
    totalDuration: '01h 00m',
    totalFee: 30000,
    status: 'Completed',
    vehicleType: 'Car',
    entryFullImageUrl: '/entry-full.jpg',
    entryCroppedPlateUrl: '/entry-plate.jpg',
    exitFullImageUrl: '/exit-full.jpg',
    exitCroppedPlateUrl: '/exit-plate.jpg',
    entryConfidence: 98,
    exitConfidence: 97,
    isPlateMatched: true,
  };

  it('returns null when session is null and resets detail when session changes to null', async () => {
    const { container, rerender } = render(<SessionDetailModal session={null} onClose={vi.fn()} />);
    expect(container.firstChild).toBeNull();

    rerender(<SessionDetailModal session={mockSession} onClose={vi.fn()} />);
    await waitFor(() => expect(checkinService.getSessionDetail).toHaveBeenCalledWith('sess-123'));
    expect(screen.getByText('Đã ra bãi')).toBeInTheDocument();

    rerender(<SessionDetailModal session={null} onClose={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders session information, zooms all 4 images in lightbox, handles image load errors, and closes via backdrop/button/Escape', async () => {
    const onClose = vi.fn();
    render(<SessionDetailModal session={mockSession} onClose={onClose} />);
    await waitFor(() => expect(checkinService.getSessionDetail).toHaveBeenCalled());

    expect(screen.getByText('Đã ra bãi')).toBeInTheDocument();
    expect(screen.getAllByText('29A-12345').length).toBeGreaterThan(0);

    // 1. Zoom entry full image & close via close button
    fireEvent.click(screen.getByAltText('Toàn xe lúc vào'));
    expect(screen.getByText('Ảnh toàn xe lúc vào')).toBeInTheDocument();
    // Inner click inside lightbox does not close it
    fireEvent.click(screen.getByText('Ảnh toàn xe lúc vào'));
    expect(screen.getByText('Ảnh toàn xe lúc vào')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Đóng phóng to ảnh'));
    expect(screen.queryByText('Ảnh toàn xe lúc vào')).not.toBeInTheDocument();

    // 2. Zoom entry plate image & close via lightbox backdrop click
    fireEvent.click(screen.getByAltText('Cắt biển số lúc vào'));
    const entryPlateZoomTitle = screen.getByText('Ảnh biển số lúc vào (29A-12345)');
    expect(entryPlateZoomTitle).toBeInTheDocument();
    const lightboxBackdrop = entryPlateZoomTitle.closest('.fixed.inset-0')!;
    fireEvent.click(lightboxBackdrop);
    expect(screen.queryByText('Ảnh biển số lúc vào (29A-12345)')).not.toBeInTheDocument();

    // 3. Zoom exit full image
    fireEvent.click(screen.getByAltText('Toàn xe lúc ra'));
    expect(screen.getByText('Ảnh toàn xe lúc ra')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Đóng phóng to ảnh'));

    // 4. Zoom exit plate image
    fireEvent.click(screen.getByAltText('Cắt biển số lúc ra'));
    expect(screen.getByText('Ảnh biển số lúc ra (29A-12345)')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Đóng phóng to ảnh'));

    // Trigger onError on all 4 images -> renders text fallbacks
    fireEvent.error(screen.getByAltText('Toàn xe lúc vào'));
    fireEvent.error(screen.getByAltText('Cắt biển số lúc vào'));
    fireEvent.error(screen.getByAltText('Toàn xe lúc ra'));
    fireEvent.error(screen.getByAltText('Cắt biển số lúc ra'));

    expect(screen.getByText('Chưa có ảnh toàn xe vào')).toBeInTheDocument();
    expect(screen.getByText('Biển số vào: 29A-12345')).toBeInTheDocument();
    expect(screen.getByText('Chưa có ảnh toàn xe ra')).toBeInTheDocument();
    expect(screen.getByText('Biển số ra: 29A-12345')).toBeInTheDocument();

    // Non-Escape key does nothing; Escape closes
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    // Header close button & outer modal backdrop click
    fireEvent.click(screen.getByLabelText('Đóng chi tiết phiên'));
    expect(onClose).toHaveBeenCalledTimes(2);

    const dialog = screen.getByRole('dialog');
    fireEvent.click(screen.getByText('Thông số chi tiết phiên'));
    expect(onClose).toHaveBeenCalledTimes(2);
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('renders Active session state, loaded detail data, staff name fallbacks, and empty-field placeholders', async () => {
    useUserStore.setState({ fullName: '', userName: 'Tran Van Staff' });

    const activeSession: SessionHistoryItem = {
      ...mockSession,
      id: 'sess-active',
      sessionCode: '',
      status: 'Active',
      entryLicensePlate: '',
      exitLicensePlate: undefined,
      slotCode: '',
      entryFullImageUrl: '',
      entryCroppedPlateUrl: '',
      exitFullImageUrl: '',
      exitCroppedPlateUrl: '',
      entryConfidence: 0,
      exitConfidence: 0,
      checkOutTime: '',
      checkOutDate: '',
      totalDuration: '',
      totalFee: 0,
    };

    const { rerender } = render(<SessionDetailModal session={activeSession} onClose={vi.fn()} />);
    await waitFor(() => expect(checkinService.getSessionDetail).toHaveBeenCalledWith('sess-active'));

    expect(screen.getByText('Đang đỗ trong bãi')).toBeInTheDocument();
    expect(screen.getByText('Chưa check-out')).toBeInTheDocument();
    expect(screen.getByText('Xe đang đỗ trong bãi')).toBeInTheDocument();
    expect(screen.getByText('Tran Van Staff')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sao chép mã vé' })).not.toBeInTheDocument();

    // Guest/customer userName falls back to 'Nhân viên trực ca', and rich SessionDetailData with 0 fee
    useUserStore.setState({ fullName: '', userName: 'Khách hàng' });
    vi.mocked(checkinService.getSessionDetail).mockResolvedValueOnce({
      id: 'sess-zero',
      sessionCode: 'SES-ZERO',
      parkingLotId: 'lot-1',
      slotId: 's-1',
      slotCode: 'B-02',
      vehicleType: 'Car',
      status: 'Completed',
      entryLicensePlate: '51G-000.00',
      entryConfidence: 0,
      entryDate: '15-05-2026',
      entryTime: '08:00:00',
      entryFullImageUrl: '',
      exitDate: '',
      exitTime: '',
      exitConfidence: 0,
      totalDuration: '',
      totalFeeVnd: 0,
    } as SessionDetailData);

    rerender(
      <SessionDetailModal
        session={{ ...mockSession, id: 'sess-zero', totalFee: 0 }}
        onClose={vi.fn()}
      />
    );

    await waitFor(() => expect(screen.getByText('SES-ZERO')).toBeInTheDocument());
    expect(screen.getByText('0 ₫')).toBeInTheDocument();
    expect(screen.getAllByText('Nhân viên trực ca').length).toBe(2);
  });

  it('copies ticket code via clipboard API, resets copied state on timer, and falls back to execCommand or toast.error', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const { unmount } = render(<SessionDetailModal session={mockSession} onClose={vi.fn()} />);
    await act(async () => {});

    const copyBtn = screen.getByRole('button', { name: 'Sao chép mã vé' });
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(writeText).toHaveBeenCalledWith('SES-20261122-A1B2C3');
    expect(toast.success).toHaveBeenCalledWith('Đã sao chép mã vé SES-20261122-A1B2C3');

    // Click again while timer active -> clears previous timer cleanly
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    // Fallback when navigator.clipboard is unavailable -> document.execCommand('copy')
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });
    const execCommandMock = vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false);
    document.execCommand = execCommandMock;

    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(execCommandMock).toHaveBeenCalledWith('copy');

    // execCommand returns false -> toast.error
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(toast.error).toHaveBeenCalledWith('Không thể sao chép mã vé.');

    unmount();
  });

  it('shows lost-ticket photos in the modal, opens them in the lightbox, and revokes object URLs on close', async () => {
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    const createUrl = vi.fn(() => 'blob:lost-doc-1');
    const revokeUrl = vi.fn();
    URL.createObjectURL = createUrl;
    URL.revokeObjectURL = revokeUrl;

    try {
      vi.mocked(checkinService.getLostTicketDocuments).mockResolvedValueOnce([
        {
          id: 'doc-1',
          contentType: 'image/jpeg',
          sizeBytes: 1024,
          uploadedByUserId: 'staff-1',
          uploadedAtUtc: '2026-11-29T03:00:00Z',
          expiresAtUtc: '2026-12-29T03:00:00Z',
          isAvailable: true,
        },
      ]);
      vi.mocked(checkinService.getLostTicketDocumentBlob).mockResolvedValueOnce(
        new Blob(['img'], { type: 'image/jpeg' })
      );

      const { rerender } = render(<SessionDetailModal session={mockSession} onClose={vi.fn()} />);

      const thumb = await screen.findByAltText('Ảnh giấy tờ mất vé 1');
      expect(thumb).toHaveAttribute('src', 'blob:lost-doc-1');
      expect(screen.getByText('Ảnh giấy tờ mất vé')).toBeInTheDocument();
      expect(screen.getByText('Ảnh tự xoá sau 30 ngày (hết hạn 29/12/2026)')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Phóng to Ảnh giấy tờ mất vé 1' }));
      expect(screen.getByLabelText('Đóng phóng to ảnh')).toBeInTheDocument();

      // Closing the modal (session -> null) revokes the created object URL
      rerender(<SessionDetailModal session={null} onClose={vi.fn()} />);
      expect(revokeUrl).toHaveBeenCalledWith('blob:lost-doc-1');
    } finally {
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });

  it('renders penalty surcharge row only when completed session has penaltySurchargeVnd > 0', async () => {
    vi.mocked(checkinService.getSessionDetail)
      .mockResolvedValueOnce({
        id: 'sess-pen',
        sessionCode: 'SES-PEN',
        parkingLotId: 'lot-1',
        slotId: 's-1',
        slotCode: 'A01',
        vehicleType: 'Car',
        status: 'Completed',
        entryLicensePlate: '29A-12345',
        entryConfidence: 98,
        entryDate: '28-10-2026',
        entryTime: '10:00:00',
        entryFullImageUrl: '',
        totalDuration: '06h 00m',
        totalFeeVnd: 110000,
        penaltySurchargeVnd: 60000,
        penaltyStartUtc: '2026-10-28T08:30:00Z', // 15:30 VN time
      } as SessionDetailData)
      .mockResolvedValueOnce({
        id: 'sess-no-pen',
        sessionCode: 'SES-NOPEN',
        parkingLotId: 'lot-1',
        slotId: 's-1',
        slotCode: 'A01',
        vehicleType: 'Car',
        status: 'Completed',
        entryLicensePlate: '29A-12345',
        entryConfidence: 98,
        entryDate: '28-10-2026',
        entryTime: '10:00:00',
        entryFullImageUrl: '',
        totalDuration: '01h 00m',
        totalFeeVnd: 30000,
        penaltySurchargeVnd: 0,
        penaltyStartUtc: null,
      } as SessionDetailData);

    const { rerender } = render(<SessionDetailModal session={mockSession} onClose={vi.fn()} />);
    expect(await screen.findByTestId('session-penalty-surcharge')).toHaveTextContent(
      'Phí phạt (×2 từ 15:30): 60.000 ₫'
    );

    rerender(
      <SessionDetailModal
        session={{ ...mockSession, id: 'sess-no-pen' }}
        onClose={vi.fn()}
      />
    );
    await waitFor(() => expect(screen.getByText('SES-NOPEN')).toBeInTheDocument());
    expect(screen.queryByTestId('session-penalty-surcharge')).not.toBeInTheDocument();
  });
});
