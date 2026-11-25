import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { GateCameraSimulatorBar } from '../GateCameraSimulatorBar';
import { checkinService } from '@/services/api/checkin.service';
import { bookingService } from '@/services/api/booking.service';

function readFileLatin1(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const bytes = new Uint8Array(reader.result as ArrayBuffer);
      resolve(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file bytes'));
    reader.readAsArrayBuffer(file);
  });
}

describe('GateCameraSimulatorBar', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts collapsed without introducing file inputs or conflicting status labels', () => {
    const { container } = render(
      <GateCameraSimulatorBar
        lotId="lot-1"
        onSimulateCheckInFile={vi.fn()}
        onSimulateCheckOutFile={vi.fn()}
      />
    );

    const toggle = screen.getByRole('button', { name: /Giả lập Camera Xe Vào \/ Ra/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelectorAll('input[type="file"]').length).toBe(0);
    expect(screen.queryByText('Chờ xe...')).toBeNull();
  });

  it('loads active vehicles & paid bookings when expanded and dispatches entry snapshots', async () => {
    vi.spyOn(checkinService, 'getSessionHistory').mockResolvedValue({
      items: [
        {
          sessionId: 'sess-1',
          entryLicensePlate: '51K-882.99',
          slotCode: 'G-A01',
          ticketType: 'Vãng lai',
          status: 'Active',
          entryTime: new Date().toISOString(),
        },
      ],
      totalCount: 1,
      page: 1,
      pageSize: 20,
    } as any);

    vi.spyOn(bookingService, 'getStaffReservations').mockResolvedValue({
      items: [
        {
          id: 'bk-1',
          reservationCode: 'BK-1001',
          parkingLotId: 'lot-1',
          slotId: 's-1',
          slotCode: 'G-B02',
          plateNumber: '30A-456.78',
          status: 'Confirmed',
          totalAmount: 25000,
          startTime: new Date(Date.now() + 1800_000).toISOString(),
          endTime: new Date(Date.now() + 5400_000).toISOString(),
        },
      ],
      totalCount: 1,
      totalPages: 1,
    } as any);

    const onSimIn = vi.fn().mockResolvedValue(undefined);
    const onSimOut = vi.fn().mockResolvedValue(undefined);

    render(
      <GateCameraSimulatorBar
        lotId="lot-1"
        lotName="Bãi Demo"
        onSimulateCheckInFile={onSimIn}
        onSimulateCheckOutFile={onSimOut}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Giả lập Camera Xe Vào \/ Ra/i }));

    await waitFor(() => expect(checkinService.getSessionHistory).toHaveBeenCalledWith(expect.objectContaining({ lotId: 'lot-1', status: 'Active' })));
    expect(screen.getByLabelText('Chọn vé đặt trước vào cổng')).toBeDefined();
    expect(screen.getByLabelText('Chọn xe đang đỗ ra cổng')).toBeDefined();

    // Entry: low confidence walk-in
    fireEvent.change(screen.getByLabelText('Biển số giả lập làn vào'), {
      target: { value: '30h-555.66' },
    });
    fireEvent.change(screen.getByLabelText('Độ nét camera giả lập'), {
      target: { value: 'low' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Giả lập Xe Vào Cổng/i }));

    await waitFor(() => expect(onSimIn).toHaveBeenCalledTimes(1));
    const entryFile = onSimIn.mock.calls[0][0] as File;
    expect(await readFileLatin1(entryFile)).toContain('PLATE:30H-555.66 SIM_CONF:65');

    // Entry: unreadable plate
    fireEvent.change(screen.getByLabelText('Độ nét camera giả lập'), {
      target: { value: 'unreadable' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Giả lập Xe Vào Cổng/i }));

    await waitFor(() => expect(onSimIn).toHaveBeenCalledTimes(2));
    expect(await readFileLatin1(onSimIn.mock.calls[1][0] as File)).toContain('SIM_CAMERA_BLUR SIM_CONF:0');

    // Entry: quick booking arrival
    fireEvent.change(screen.getByLabelText('Độ nét camera giả lập'), {
      target: { value: 'high' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Vào theo vé/i }));
    await waitFor(() => expect(onSimIn).toHaveBeenCalledTimes(3));
    expect(await readFileLatin1(onSimIn.mock.calls[2][0] as File)).toContain('PLATE:30A-456.78 SIM_CONF:96');

    // Exit: matching active plate
    fireEvent.click(screen.getByRole('button', { name: /Giả lập Xe Ra Cổng/i }));
    await waitFor(() => expect(onSimOut).toHaveBeenCalledTimes(1));
    expect(await readFileLatin1(onSimOut.mock.calls[0][0] as File)).toContain('PLATE:51K-882.99 SIM_CONF:96');

    // Exit: mismatched plate
    fireEvent.click(screen.getByRole('button', { name: /Giả lập Sai Biển Số/i }));
    await waitFor(() => expect(onSimOut).toHaveBeenCalledTimes(2));
    expect(await readFileLatin1(onSimOut.mock.calls[1][0] as File)).toContain('PLATE:51K-882.90 SIM_CONF:96');
  });
});
