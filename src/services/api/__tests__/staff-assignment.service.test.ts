import { describe, it, expect, vi, beforeEach } from 'vitest';
import { staffAssignmentService } from '../staff-assignment.service';
import { parkingApiClient } from '../apiClient';

describe('staffAssignmentService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('getMyAssignedLots should call parkingApiClient.get with /staff-assignments/my-lots', async () => {
    // Arrange
    const mockResponse = {
      success: true,
      message: 'OK',
      data: {
        staffUserId: 'staff-1',
        role: 'Staff',
        isFullAccess: false,
        assignedLots: [
          {
            lotId: 'lot-1',
            lotName: 'Bãi xe Khu A',
            lotCode: 'LOT-A',
            lotAddress: '123 Đường A',
            totalCapacity: 100,
            availableSlots: 50,
            assignedFrom: '2026-10-26T00:00:00Z',
            isActive: true,
          },
        ],
      },
    };
    const getSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValue(mockResponse as any);

    // Act
    const result = await staffAssignmentService.getMyAssignedLots();

    // Assert
    expect(getSpy).toHaveBeenCalledWith('/staff-assignments/my-lots');
    expect(result.data?.assignedLots.length).toBe(1);
    expect(result.data?.assignedLots[0].lotName).toBe('Bãi xe Khu A');
  });

  it('getAssignments should query with parameters', async () => {
    // Arrange
    const mockList = {
      success: true,
      message: 'OK',
      data: [
        {
          id: 'asg-1',
          staffUserId: 'staff-1',
          parkingLotId: 'lot-1',
          lotName: 'Bãi A',
          lotCode: 'LOT-A',
          assignedFrom: '2026-10-26T00:00:00Z',
          isActive: true,
        },
      ],
    };
    const getSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValue(mockList as any);

    // Act
    const result = await staffAssignmentService.getAssignments({
      parkingLotId: 'lot-1',
      activeOnly: true,
    });

    // Assert
    expect(getSpy).toHaveBeenCalledWith(expect.stringContaining('/staff-assignments?parkingLotId=lot-1&activeOnly=true'));
    expect(result.data?.length).toBe(1);
  });

  it('assignStaff should call parkingApiClient.post with payload', async () => {
    // Arrange
    const postSpy = vi.spyOn(parkingApiClient, 'post').mockResolvedValue({
      success: true,
      message: 'Phân công thành công',
    } as any);

    const payload = {
      staffUserId: 'staff-1',
      parkingLotId: 'lot-1',
      note: 'Ca sáng',
    };

    // Act
    const result = await staffAssignmentService.assignStaff(payload);

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/staff-assignments/assign', payload);
    expect(result.success).toBe(true);
  });

  it('transferStaff should call parkingApiClient.post with payload', async () => {
    // Arrange
    const postSpy = vi.spyOn(parkingApiClient, 'post').mockResolvedValue({
      success: true,
      message: 'Đã điều chuyển nhân viên thành công',
    } as any);

    const payload = {
      staffUserId: 'staff-1',
      targetLotId: 'lot-2',
      note: 'Điều chuyển sang Bãi B',
    };

    // Act
    const result = await staffAssignmentService.transferStaff(payload);

    // Assert
    expect(postSpy).toHaveBeenCalledWith('/staff-assignments/transfer', payload);
    expect(result.success).toBe(true);
  });

  it('getAssignments handles empty params, staffUserId, and activeOnly=false', async () => {
    const getSpy = vi.spyOn(parkingApiClient, 'get').mockResolvedValue({ success: true, data: [] } as any);

    await staffAssignmentService.getAssignments();
    expect(getSpy).toHaveBeenNthCalledWith(1, '/staff-assignments');

    await staffAssignmentService.getAssignments({ staffUserId: 's-1', activeOnly: false });
    expect(getSpy).toHaveBeenNthCalledWith(2, '/staff-assignments?staffUserId=s-1&activeOnly=false');
  });

  it('revokeAssignment should call parkingApiClient.post with optional note', async () => {
    const postSpy = vi.spyOn(parkingApiClient, 'post').mockResolvedValue({ success: true, data: true } as any);

    await staffAssignmentService.revokeAssignment('asg-1', 'Hết hợp đồng');
    expect(postSpy).toHaveBeenNthCalledWith(1, '/staff-assignments/asg-1/revoke', { note: 'Hết hợp đồng' });

    await staffAssignmentService.revokeAssignment('asg-2');
    expect(postSpy).toHaveBeenNthCalledWith(2, '/staff-assignments/asg-2/revoke', { note: undefined });
  });
});
