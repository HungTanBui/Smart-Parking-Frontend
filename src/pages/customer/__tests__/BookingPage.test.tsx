import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import BookingPage from '../BookingPage';
import BookingHistoryPage from '../BookingHistoryPage';

vi.mock('@/services/realtime/signalr.service', () => ({
  SignalRService: {
    onSlotStatusChanged: vi.fn(() => () => {}),
    onFloorCapacityChanged: vi.fn(() => () => {}),
  },
}));

vi.mock('@/services/api/parking-spot.service', () => ({
  ParkingSpotService: { getFacilityInfo: vi.fn().mockResolvedValue(null) },
}));

describe('BookingPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders booking placeholder', () => {
    render(
      <MemoryRouter>
        <BookingPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Đặt chỗ' })).toBeInTheDocument();
    expect(screen.getByText('Chưa làm')).toBeInTheDocument();
  });
});

describe('BookingHistoryPage', () => {
  it('renders history placeholder', () => {
    render(
      <MemoryRouter>
        <BookingHistoryPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Lịch sử' })).toBeInTheDocument();
    expect(screen.getByText('Chưa làm')).toBeInTheDocument();
  });
});
