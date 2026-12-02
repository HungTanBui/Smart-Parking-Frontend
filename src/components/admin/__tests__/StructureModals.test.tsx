import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { FloorFormModal, ZoneFormModal, BulkSlotsModal, SlotFormModal } from '../StructureModals';
import { ApiError } from '@/services/api/apiClient';
import type { LotFloor, LotSlot, LotZone } from '@/domain/entities/parking-lot-management.entity';

const sampleFloor: LotFloor = {
  id: 'f-1',
  parkingLotId: 'lot-1',
  floorNumber: 1,
  name: 'Tầng 1',
  shortName: 'F1',
  slotPrefix: '1',
  elevation: 3.5,
  isRooftop: false,
  zoneCount: 1,
  slotCount: 10,
};

const sampleZone: LotZone = {
  id: 'z-1',
  parkingLotId: 'lot-1',
  floorId: 'f-1',
  zoneCode: 'A',
  zoneName: 'Khu A',
  description: 'Gần cổng',
  slotCount: 10,
};

const sampleSlot: LotSlot = {
  id: 's-1',
  parkingLotId: 'lot-1',
  floorId: 'f-1',
  zoneId: 'z-1',
  zoneCode: 'A',
  slotCode: '1-A01',
  slotNumber: 1,
  status: 'Available',
  slotType: 'Standard',
  isNearElevator: false,
  positionX: 0,
  positionY: 0,
  positionZ: 0,
  rotationY: 0,
  lastStatusChangedAt: '2026-11-01T00:00:00Z',
};

describe('StructureModals', () => {
  describe('FloorFormModal', () => {
    it('validates fields on create and submits valid floor data', async () => {
      const onSubmit = vi.fn().mockResolvedValue(undefined);
      render(<FloorFormModal floor={null} onClose={vi.fn()} onSubmit={onSubmit} />);

      fireEvent.change(screen.getByLabelText(/Số tầng/), { target: { value: '201' } });
      fireEvent.change(screen.getByLabelText(/Tên ngắn/), { target: { value: 'A'.repeat(21) } });
      fireEvent.change(screen.getByLabelText(/Tiền tố mã ô/), { target: { value: 'INVALID-!' } });
      fireEvent.change(screen.getByLabelText(/Cao độ/), { target: { value: '1500' } });
      fireEvent.click(screen.getByRole('button', { name: 'Thêm tầng' }));

      expect(screen.getByText(/Số tầng phải là số nguyên từ -10 đến 200/)).toBeInTheDocument();
      expect(screen.getByText('Vui lòng nhập tên tầng.')).toBeInTheDocument();
      expect(screen.getByText('Tên ngắn tối đa 20 ký tự.')).toBeInTheDocument();
      expect(screen.getByText(/Tiền tố chỉ gồm chữ in hoa/)).toBeInTheDocument();
      expect(screen.getByText('Cao độ phải từ -100 đến 1000 mét.')).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();

      fireEvent.change(screen.getByLabelText(/Số tầng/), { target: { value: '-1' } });
      fireEvent.change(screen.getByLabelText(/Tên ngắn/), { target: { value: 'B1' } });
      fireEvent.change(screen.getByLabelText(/Tên tầng/), { target: { value: 'Tầng hầm 1' } });
      fireEvent.change(screen.getByLabelText(/Tiền tố mã ô/), { target: { value: 'b1' } });
      fireEvent.change(screen.getByLabelText(/Cao độ/), { target: { value: '-3,5' } });
      fireEvent.click(screen.getByLabelText(/Sân thượng/));
      fireEvent.click(screen.getByRole('button', { name: 'Thêm tầng' }));

      await waitFor(() =>
        expect(onSubmit).toHaveBeenCalledWith({
          floorNumber: -1,
          name: 'Tầng hầm 1',
          shortName: 'B1',
          slotPrefix: 'B1',
          elevation: -3.5,
          isRooftop: true,
        })
      );
    });

    it('disables slotPrefix in edit mode and displays ApiError field + banner errors', async () => {
      const onSubmit = vi
        .fn()
        .mockRejectedValueOnce(
          new ApiError('Trùng số tầng', 400, { FloorNumber: ['Số tầng đã tồn tại'] })
        );
      render(<FloorFormModal floor={sampleFloor} onClose={vi.fn()} onSubmit={onSubmit} />);

      expect(screen.getByLabelText(/Tiền tố mã ô/)).toBeDisabled();
      fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

      expect(await screen.findByText('Trùng số tầng')).toBeInTheDocument();
      expect(screen.getByText('Số tầng đã tồn tại')).toBeInTheDocument();
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ slotPrefix: null }));
    });
  });

  describe('ZoneFormModal', () => {
    it('validates zone inputs and handles create & edit modes', async () => {
      const onSubmit = vi.fn().mockResolvedValue(undefined);
      const { rerender } = render(
        <ZoneFormModal zone={null} floor={sampleFloor} onClose={vi.fn()} onSubmit={onSubmit} />
      );

      fireEvent.click(screen.getByRole('button', { name: 'Thêm khu' }));
      expect(screen.getByText(/Mã khu chỉ gồm chữ in hoa/)).toBeInTheDocument();
      expect(screen.getByText('Vui lòng nhập tên khu.')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText(/Mã khu/), { target: { value: 'b2' } });
      fireEvent.change(screen.getByLabelText(/Tên khu/), { target: { value: 'Khu B2' } });
      fireEvent.change(screen.getByLabelText(/Mô tả/), { target: { value: 'Khu EV' } });
      fireEvent.click(screen.getByRole('button', { name: 'Thêm khu' }));

      await waitFor(() =>
        expect(onSubmit).toHaveBeenCalledWith({
          zoneCode: 'B2',
          zoneName: 'Khu B2',
          description: 'Khu EV',
          isPenaltyZone: false,
        })
      );

      rerender(
        <ZoneFormModal zone={sampleZone} floor={sampleFloor} onClose={vi.fn()} onSubmit={onSubmit} />
      );
      expect(screen.getByLabelText(/Mã khu/)).toBeDisabled();
      expect(screen.getByText('Sửa khu A')).toBeInTheDocument();
    });
  });

  describe('BulkSlotsModal', () => {
    it('validates count/startNumber range and submits bulk slots', async () => {
      const onSubmit = vi.fn().mockResolvedValue(undefined);
      render(
        <BulkSlotsModal floor={sampleFloor} zone={sampleZone} onClose={vi.fn()} onSubmit={onSubmit} />
      );

      expect(screen.getByText('1-A01')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText(/Số lượng ô/), { target: { value: '250' } });
      fireEvent.change(screen.getByLabelText(/Số bắt đầu/), { target: { value: '1000' } });
      fireEvent.click(screen.getByRole('button', { name: 'Tạo ô' }));
      expect(screen.getByText('Số ô mỗi lần phải từ 1 đến 200.')).toBeInTheDocument();
      expect(screen.getByText('Số bắt đầu phải từ 1 đến 999.')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText(/Số lượng ô/), { target: { value: '50' } });
      fireEvent.change(screen.getByLabelText(/Số bắt đầu/), { target: { value: '960' } });
      fireEvent.click(screen.getByRole('button', { name: 'Tạo ô' }));
      expect(screen.getByText(/Số thứ tự ô vượt quá 999/)).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText(/Số lượng ô/), { target: { value: '10' } });
      fireEvent.change(screen.getByLabelText(/Số bắt đầu/), { target: { value: '5' } });
      fireEvent.change(screen.getByLabelText(/Loại ô/), { target: { value: 'EV' } });
      expect(screen.getByText('1-A05')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Tạo ô' }));

      await waitFor(() =>
        expect(onSubmit).toHaveBeenCalledWith({ count: 10, startNumber: 5, slotType: 'EV' })
      );
    });
  });

  describe('SlotFormModal', () => {
    it('submits updated slotType and isNearElevator and shows saving/error states', async () => {
      let rejectSave!: (err: Error) => void;
      const onSubmit = vi.fn(
        () =>
          new Promise<void>((_, reject) => {
            rejectSave = reject;
          })
      );

      render(<SlotFormModal slot={sampleSlot} onClose={vi.fn()} onSubmit={onSubmit} />);

      fireEvent.change(screen.getByLabelText(/Loại ô/), { target: { value: 'EV' } });
      fireEvent.click(screen.getByLabelText(/Gần thang máy/));
      fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

      expect(screen.getByText('Đang lưu...')).toBeInTheDocument();
      expect(onSubmit).toHaveBeenCalledWith({ slotType: 'EV', isNearElevator: true });

      rejectSave(new Error('Không lưu được ô'));
      expect(await screen.findByText('Không lưu được ô')).toBeInTheDocument();
    });
  });
});
