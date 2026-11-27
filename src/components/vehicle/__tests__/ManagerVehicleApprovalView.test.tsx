import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { toast } from 'sonner';
import type { PendingVehicleApproval } from '@/domain/entities';

let seedApprovals: PendingVehicleApproval[] | null = null;

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  const patchedUseState: typeof actual.useState = ((init?: unknown) => {
    if (Array.isArray(init) && init.length === 0 && seedApprovals !== null) {
      const seeded = seedApprovals;
      seedApprovals = null;
      return actual.useState(seeded as never);
    }
    return actual.useState(init as never);
  }) as typeof actual.useState;

  return {
    ...actual,
    default: { ...actual, useState: patchedUseState },
    useState: patchedUseState,
  };
});

import ManagerVehicleApprovalView from '../ManagerVehicleApprovalView';

describe('ManagerVehicleApprovalView', () => {
  beforeEach(() => {
    seedApprovals = null;
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders empty state when there are no pending approvals', () => {
    render(<ManagerVehicleApprovalView />);
    expect(screen.getByText('0 hồ sơ chờ duyệt')).toBeInTheDocument();
    expect(screen.getByText('Không có hồ sơ chờ duyệt nào.')).toBeInTheDocument();
  });

  it('renders pending eKYC items and handles view, reject (cancel/confirm), and approve actions', () => {
    seedApprovals = [
      {
        id: 'app-1',
        ownerName: 'Nguyễn Văn A',
        phoneNumber: '0901112222',
        licensePlate: '51H-111.11',
        vehicleName: 'VinFast VF 8',
        vehicleType: 'Car',
        submittedAt: '10:00 23/11/2026',
        status: 'pending',
        idCardNumberMasked: '0790****1234',
        certificateUrl: '/cert1.jpg',
      },
      {
        id: 'app-2',
        ownerName: 'Trần Thị B',
        phoneNumber: '0903334444',
        licensePlate: '30A-222.22',
        vehicleName: 'Toyota Camry',
        vehicleType: 'Car',
        submittedAt: '11:00 23/11/2026',
        status: 'pending',
        idCardNumberMasked: '0010****5678',
        certificateUrl: '/cert2.jpg',
      },
    ];

    const confirmSpy = vi
      .spyOn(window, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);

    render(<ManagerVehicleApprovalView />);
    expect(screen.getByText('2 hồ sơ chờ duyệt')).toBeInTheDocument();

    // Preview certificate
    fireEvent.click(screen.getAllByTitle('Xem ảnh cà-vẹt')[0]);
    expect(toast.info).toHaveBeenCalledWith('Xem ảnh cà-vẹt xe 51H-111.11');

    // Reject cancelled -> stays pending
    fireEvent.click(screen.getAllByRole('button', { name: 'Từ chối' })[1]);
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText('2 hồ sơ chờ duyệt')).toBeInTheDocument();

    // Reject confirmed on second item -> status rejected
    fireEvent.click(screen.getAllByRole('button', { name: 'Từ chối' })[1]);
    expect(toast.success).toHaveBeenCalledWith('Đã từ chối hồ sơ xe 30A-222.22.');
    expect(screen.getByText('1 hồ sơ chờ duyệt')).toBeInTheDocument();

    // Approve first item -> status approved
    fireEvent.click(screen.getByRole('button', { name: 'Phê duyệt' }));
    expect(toast.success).toHaveBeenCalledWith('Đã duyệt hồ sơ xe 51H-111.11 (VinFast VF 8).');
    expect(screen.getByText('0 hồ sơ chờ duyệt')).toBeInTheDocument();
    expect(screen.getByText('Đã duyệt')).toBeInTheDocument();
    expect(screen.getAllByText('Đã xử lý')).toHaveLength(2);
  });
});
