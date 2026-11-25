import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import StaffSessionHistoryPage from '../StaffSessionHistoryPage';
import { checkinService, type SessionHistoryItem } from '@/services/api/checkin.service';
import { useUserStore } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';

const item = (overrides: Partial<SessionHistoryItem>): SessionHistoryItem => ({
  id: 's-1',
  sessionCode: 'SES-1',
  entryLicensePlate: '51K-882.99',
  exitLicensePlate: '51K-882.99',
  slotCode: 'A-12',
  vehicleType: 'Car',
  checkInDate: '23-11-2026',
  checkInTime: '16:45:00',
  checkOutDate: '23-11-2026',
  checkOutTime: '18:45:00',
  totalDuration: '02h 00m',
  totalFee: 47000,
  status: 'Completed',
  entryConfidence: 98,
  entryFullImageUrl: '',
  ...overrides,
});

describe('StaffSessionHistoryPage peak surcharge', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useUserStore.setState({
      role: 'staff',
      userId: 'staff-user-1',
      assignedLots: [{ id: 'lot-1', name: 'Bãi xe Trung tâm', code: 'LOT-01' }],
    });
    useParkingLotStore.setState({ activeLotId: 'lot-1', activeLotName: 'Bãi xe Trung tâm', activeLotCode: 'LOT-01' });
  });

  it('notes the surcharge next to the fee only on sessions that have one', async () => {
    vi.spyOn(checkinService, 'getSessionHistory').mockResolvedValue({
      items: [
        item({ id: 's-1', peakSurchargeVnd: 7000 }),
        item({ id: 's-2', entryLicensePlate: '30A-111.11', exitLicensePlate: '30A-111.11', totalFee: 40000, peakSurchargeVnd: 0 }),
        item({ id: 's-3', entryLicensePlate: '30A-222.22', exitLicensePlate: '30A-222.22', totalFee: 40000, peakSurchargeVnd: null }),
      ],
      totalCount: 3,
      page: 1,
      pageNumber: 1,
      pageSize: 15,
      totalPages: 1,
    });

    render(
      <BrowserRouter>
        <StaffSessionHistoryPage />
      </BrowserRouter>
    );

    await waitFor(() => expect(screen.getAllByTestId('history-peak-surcharge')).toHaveLength(1));
    expect(screen.getByTestId('history-peak-surcharge').textContent).toBe('(gồm phụ thu 7.000 ₫)');
  });

  it('shows no "gồm phụ thu" next to a fee replaced by a booking, a monthly pass or a manager', async () => {
    vi.spyOn(checkinService, 'getSessionHistory').mockResolvedValue({
      items: [
        item({ id: 's-1', totalFee: 0, reservationId: 'r1', ticketType: 'Đặt trước', peakSurchargeVnd: 8000 }),
        item({ id: 's-2', entryLicensePlate: '30A-111.11', exitLicensePlate: '30A-111.11', totalFee: 0, reservationId: 'r2', ticketType: 'Vé tháng', peakSurchargeVnd: 8000 }),
        item({ id: 's-3', entryLicensePlate: '30A-222.22', exitLicensePlate: '30A-222.22', totalFee: 3000, peakSurchargeVnd: 8000 }),
      ],
      totalCount: 3,
      page: 1,
      pageNumber: 1,
      pageSize: 15,
      totalPages: 1,
    });

    render(
      <BrowserRouter>
        <StaffSessionHistoryPage />
      </BrowserRouter>
    );

    await waitFor(() => expect(screen.getAllByText('30A-222.22').length).toBeGreaterThan(0));
    expect(screen.queryByTestId('history-peak-surcharge')).not.toBeInTheDocument();
    expect(screen.queryByText(/gồm phụ thu/)).not.toBeInTheDocument();
  });
});
