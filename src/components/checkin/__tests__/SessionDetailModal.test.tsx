import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import SessionDetailModal from '../SessionDetailModal';
import { SessionHistoryItem } from '@/services/api/checkin.service';

vi.mock('@/services/api/checkin.service', async () => {
  const actual = await vi.importActual<any>('@/services/api/checkin.service');
  return {
    ...actual,
    checkinService: {
      getSessionDetail: vi.fn().mockResolvedValue(null),
    },
    resolveSessionImageUrl: (url?: string) => url,
  };
});

describe('SessionDetailModal', () => {
  afterEach(() => {
    vi.restoreAllMocks();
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

  it('renders session information and handles image zoom in lightbox', async () => {
    const onClose = vi.fn();
    render(<SessionDetailModal session={mockSession} onClose={onClose} />);

    // Check basic details
    expect(screen.getByText('Đã ra bãi')).toBeInTheDocument();
    expect(screen.getAllByText('29A-12345').length).toBeGreaterThan(0);

    // Find entry full image
    const entryFullImg = screen.getByAltText('Toàn xe lúc vào');
    expect(entryFullImg).toBeInTheDocument();

    // Click on image to open zoom lightbox
    fireEvent.click(entryFullImg);

    // Zoom lightbox appears with title and close button
    expect(screen.getByText('Ảnh toàn xe lúc vào')).toBeInTheDocument();
    const closeZoomBtn = screen.getByLabelText('Đóng phóng to ảnh');
    expect(closeZoomBtn).toBeInTheDocument();

    // Close zoom lightbox
    fireEvent.click(closeZoomBtn);
    expect(screen.queryByText('Ảnh toàn xe lúc vào')).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // Click ESC to close modal
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('displays full ticket code and copies it quickly via clipboard button', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    render(<SessionDetailModal session={mockSession} onClose={vi.fn()} />);

    expect(screen.getByText('Mã vé')).toBeInTheDocument();
    expect(screen.getByText('SES-20261122-A1B2C3')).toBeInTheDocument();
    expect(screen.queryByText(/6 ký tự cuối/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sao chép mã vé' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('SES-20261122-A1B2C3'));
  });
});
