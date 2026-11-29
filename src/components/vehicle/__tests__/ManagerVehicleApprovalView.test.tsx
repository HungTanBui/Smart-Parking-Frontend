import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ManagerVehicleApprovalView from '../ManagerVehicleApprovalView';

describe('ManagerVehicleApprovalView', () => {
  it('renders banner, table headers, and empty state when there are no pending approvals', () => {
    render(<ManagerVehicleApprovalView />);

    expect(
      screen.getByText('Chế Độ Quản Lý: Phê Duyệt Hồ Sơ Xe eKYC & Danh Sách Phương Tiện')
    ).toBeInTheDocument();
    expect(screen.getByText('0 hồ sơ chờ duyệt')).toBeInTheDocument();
    expect(screen.getByText('Hàng Chờ Duyệt Giấy Tờ Xe (eKYC Verification)')).toBeInTheDocument();
    expect(screen.getByText('Chủ xe & SĐT')).toBeInTheDocument();
    expect(screen.getByText('Biển số & Phương tiện')).toBeInTheDocument();
    expect(screen.getByText('Không có hồ sơ chờ duyệt nào.')).toBeInTheDocument();
  });
});
