import { act, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import type { Vehicle } from '@/domain/entities/vehicle.entity';
import { checkinService, type MyActiveParkingSession } from '@/services/api/checkin.service';
import { vehicleService } from '@/services/api/vehicle.service';
import { useUserStore } from '@/stores/useUserStore';
import { HomeParkedVehicles } from '../HomeParkedVehicles';

const session: MyActiveParkingSession = {
  licensePlate: '30F-883.68',
  lotId: 'lot-a',
  lotName: 'Bãi xe nhiều tầng A',
  slotCode: 'A02',
  entryDate: '01-12-2026',
  entryTime: '09:15:00',
  durationMinutes: 45,
  durationFormatted: '45 phút',
  vehicleCode: 'car-a',
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  useUserStore.setState({ isLoggedIn: false, accessToken: null });
});

it('shows the owner’s active sessions with their matching photo and hides the section after checkout', async () => {
  vi.useFakeTimers();
  useUserStore.setState({ isLoggedIn: true, accessToken: 'customer-session' });

  vi.spyOn(checkinService, 'getMyActiveSessions')
    .mockResolvedValueOnce([session, { ...session, licensePlate: '51H-123.45', vehicleCode: 'car-b' }])
    .mockResolvedValue([]);
  vi.spyOn(vehicleService, 'getMyVehicles').mockResolvedValue({
    status: 200,
    success: true,
    vehicles: [
      { id: 'vehicle-a', vehicleCode: 'car-a', licensePlate: '30F88368', hasImage: true, nickname: 'Xe gia đình', isShared: false } as Vehicle,
      { id: 'vehicle-b', vehicleCode: 'car-b', licensePlate: '51H12345', hasImage: true, isShared: true } as Vehicle,
    ],
  });
  const getImage = vi.spyOn(vehicleService, 'getVehicleImageBlobUrl').mockResolvedValue('blob:vehicle-a');

  render(<MemoryRouter><HomeParkedVehicles /></MemoryRouter>);
  await act(async () => vi.advanceTimersByTimeAsync(0));

  const region = screen.getByRole('region', { name: 'Xe đang đỗ' });
  const [first, second] = within(region).getAllByRole('article');
  expect(within(first).getByRole('heading', { name: '30F-883.68' })).toBeInTheDocument();
  expect(within(first).getByText('Xe gia đình')).toBeInTheDocument();
  expect(within(first).getByRole('img', { name: 'Ảnh xe 30F-883.68' })).toHaveAttribute('src', 'blob:vehicle-a');
  expect(within(first).getByText('Bãi xe nhiều tầng A')).toBeInTheDocument();
  expect(within(first).getByText('A02')).toBeInTheDocument();
  expect(within(first).getByText('09:15')).toBeInTheDocument();
  expect(within(first).getByText('45 phút')).toBeInTheDocument();
  expect(within(first).getByRole('link', { name: 'Tìm bãi đỗ' })).toHaveAttribute('href', '/find?lotId=lot-a');
  expect(within(second).queryByRole('img')).not.toBeInTheDocument();
  expect(getImage).toHaveBeenCalledExactlyOnceWith('vehicle-a');

  await act(async () => vi.advanceTimersByTimeAsync(15_000));
  expect(screen.queryByRole('region', { name: 'Xe đang đỗ' })).not.toBeInTheDocument();
});

it('skips the vehicle and photo requests when there is no active session', async () => {
  useUserStore.setState({ isLoggedIn: true, accessToken: 'customer-session' });
  vi.spyOn(checkinService, 'getMyActiveSessions').mockResolvedValue([]);
  const getVehicles = vi.spyOn(vehicleService, 'getMyVehicles');

  render(<MemoryRouter><HomeParkedVehicles /></MemoryRouter>);
  await act(async () => {});
  expect(screen.queryByRole('region', { name: 'Xe đang đỗ' })).not.toBeInTheDocument();
  expect(getVehicles).not.toHaveBeenCalled();
});
