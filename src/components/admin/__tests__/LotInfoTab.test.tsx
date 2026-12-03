import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import LotInfoTab from '../LotInfoTab';
import { makeLot } from './fixtures';

describe('LotInfoTab', () => {
  it('renders slot statistics and complete lot metadata when fields are populated', () => {
    const lot = makeLot({
      entranceLatitude: 10.775,
      entranceLongitude: 106.704,
      status: 'Open',
      isActive: true,
      description: 'Bãi trung tâm',
      contactPhone: '0901234567',
      heightLimitMeters: 2.5,
      isCovered: true,
      amenities: ['Camera', 'EvCharging'],
      supportedVehicleTypes: ['Car'],
    });

    render(<LotInfoTab lot={lot} />);

    expect(screen.getByText('401')).toBeInTheDocument();
    expect(screen.getByText('83')).toBeInTheDocument();
    expect(screen.getByText('116')).toBeInTheDocument();
    expect(screen.getByText('189')).toBeInTheDocument();
    expect(screen.getByText('13')).toBeInTheDocument();

    expect(screen.getByText('bai-xe-nguyen-hue')).toBeInTheDocument();
    expect(screen.getByText('Đang hoạt động')).toBeInTheDocument();
    expect(screen.getByText('Bãi trung tâm')).toBeInTheDocument();
    expect(screen.getByText('0901234567')).toBeInTheDocument();
    expect(screen.getByText('2,5 m')).toBeInTheDocument();
    expect(screen.getByText('Có')).toBeInTheDocument();
    expect(screen.getByText('Camera giám sát, Sạc xe điện')).toBeInTheDocument();
    expect(screen.getByText('Ô tô')).toBeInTheDocument();

    const coordLink = screen.getByRole('link', { name: '10.774364, 106.70395' });
    expect(coordLink).toHaveAttribute('href', 'https://www.google.com/maps?q=10.774364,106.70395');
    const entranceLink = screen.getByRole('link', { name: '10.775, 106.704' });
    expect(entranceLink).toHaveAttribute('href', 'https://www.google.com/maps?q=10.775,106.704');
  });

  it('renders fallbacks for optional/null fields, inactive status, reason, and custom vehicle/amenity values', () => {
    const lot = makeLot({
      latitude: null as unknown as number,
      longitude: 106.7,
      entranceLatitude: null,
      entranceLongitude: null,
      status: 'Maintenance',
      statusReason: 'Bảo trì hệ thống điện',
      isActive: false,
      description: '',
      contactPhone: null,
      heightLimitMeters: null,
      isCovered: false,
      amenities: [],
      supportedVehicleTypes: ['Motorbike', 'Truck'],
    });

    const { rerender } = render(<LotInfoTab lot={lot} />);

    expect(screen.getByText('Đã ngừng hoạt động')).toBeInTheDocument();
    expect(screen.getByText('Lý do: Bảo trì hệ thống điện')).toBeInTheDocument();
    expect(screen.getByText('Không')).toBeInTheDocument();
    expect(screen.getByText('Motorbike, Truck')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(5);

    // Unknown amenity falls back to raw amenity code
    rerender(<LotInfoTab lot={{ ...lot, amenities: ['Valet' as never] }} />);
    expect(screen.getByText('Valet')).toBeInTheDocument();
    expect(screen.queryByText(/Khu phạt:/)).not.toBeInTheDocument();
  });

  it('shows penalty slot summary when counts exist and hides when missing', () => {
    const lotWithPenalty = makeLot({ penaltySlotCount: 4, availablePenaltySlotCount: 2 });
    render(<LotInfoTab lot={lotWithPenalty} />);
    expect(screen.getByText('Khu phạt: 4 ô (2 trống)')).toBeInTheDocument();
  });
});
