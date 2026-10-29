import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import StaffLotMapPage from '../StaffLotMapPage';
import { useUserStore } from '@/stores/useUserStore';
import { useParkingLotStore } from '@/stores/useParkingLotStore';

// Mock LotOverviewPage to isolate StaffLotMapPage wrapper logic
vi.mock('@/pages/customer/LotOverviewPage', () => ({
  default: (props: any) => (
    <div data-testid="lot-overview-page" data-staff-view={props.isStaffView} data-lot-id={props.staffLotId}>
      Mocked Lot Overview ({props.staffLotId})
    </div>
  ),
}));

const renderPage = () =>
  render(
    <BrowserRouter>
      <StaffLotMapPage />
    </BrowserRouter>
  );

describe('StaffLotMapPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders unassigned warning banner when staff has no assigned lot', () => {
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
    expect(screen.queryByTestId('lot-overview-page')).toBeNull();
  });

  it('renders 2D/3D lot overview in staff mode when staff has assigned lot', () => {
    useUserStore.setState({
      role: 'staff',
      userId: 'staff-assigned',
      assignedLots: [{ id: 'lot-nguyen-hue', name: 'Bãi xe Nguyễn Huệ', code: 'LOT-NH' }],
    });
    useParkingLotStore.setState({ activeLotId: 'lot-nguyen-hue' });

    renderPage();

    expect(screen.queryByText('Chưa Được Phân Công Bãi Trực')).toBeNull();
    const overview = screen.getByTestId('lot-overview-page');
    expect(overview).toBeDefined();
    expect(overview.getAttribute('data-staff-view')).toBe('true');
    expect(overview.getAttribute('data-lot-id')).toBe('lot-nguyen-hue');
  });
});

