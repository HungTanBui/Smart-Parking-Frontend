import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ApiError } from '@/services/api/apiClient';
import { useUserStore } from '@/stores/useUserStore';
import type { ParkingLot } from '@/domain/entities/parking-lot.entity';
import LotInfoPanel from '../LotInfoPanel';

const lot = (overrides: Partial<ParkingLot> = {}): ParkingLot => ({
  id: 'L',
  code: 'bai-xe-nguyen-hue',
  name: 'Bãi xe Nguyễn Huệ',
  address: '68A Nguyễn Huệ, Quận 1',
  description: 'Bãi nhiều tầng',
  latitude: 10.774364,
  longitude: 106.70395,
  entranceLatitude: null,
  entranceLongitude: null,
  status: 'Open',
  isActive: true,
  is24Hours: false,
  openTime: '06:00',
  closeTime: '22:00',
  contactPhone: '0901234567',
  heightLimitMeters: 2.2,
  isCovered: true,
  amenities: ['Security24h', 'Camera'],
  searchRadiusMeters: 1500,
  supportedVehicleTypes: ['Car'],
  totalFloors: 4,
  totalCapacity: 401,
  width: 86,
  depth: 42,
  floorHeight: 3.8,
  ...overrides,
});

describe('LotInfoPanel', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    // Chủ bãi đọc bãi qua API /manager (thấy cả bãi đã ngừng); vai trò khác đọc API công khai
    vi.spyOn(ParkingLotService, 'getManagedLot').mockResolvedValue(lot());
    vi.spyOn(ParkingLotService, 'getLotById').mockResolvedValue(lot());
    useUserStore.getState().login({ name: 'Chủ bãi', role: 'manager' });
  });

  it('loads every field of the lot without exposing the lot code to manager', async () => {
    render(<LotInfoPanel lotId="L" />);

    expect(await screen.findByLabelText(/Tên bãi đỗ/)).toHaveValue('Bãi xe Nguyễn Huệ');
    expect(screen.queryByText('bai-xe-nguyen-hue')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Mô tả/)).toHaveValue('Bãi nhiều tầng');
    expect(screen.getByLabelText(/Giờ mở cửa/)).toHaveValue('06:00');
    expect(screen.getByLabelText(/Điện thoại liên hệ/)).toHaveValue('0901234567');
    expect(screen.getByLabelText('Camera giám sát')).toBeChecked();
    expect(screen.getByLabelText('Sạc xe điện')).not.toBeChecked();
    expect(screen.getByLabelText('Có mái che')).toBeChecked();
    expect(screen.queryByLabelText(/Mã bãi/)).not.toBeInTheDocument();
  });

  it('saves with a full PUT body so no field is lost', async () => {
    const update = vi.spyOn(ParkingLotService, 'updateLot').mockResolvedValue(lot({ name: 'Bãi A' }));
    const onSaved = vi.fn();
    render(<LotInfoPanel lotId="L" onSaved={onSaved} />);

    fireEvent.change(await screen.findByLabelText(/Tên bãi đỗ/), { target: { value: '  Bãi A ' } });
    fireEvent.click(screen.getByLabelText('Sạc xe điện'));
    fireEvent.click(screen.getByRole('button', { name: /Lưu thông tin/ }));

    await waitFor(() => expect(update).toHaveBeenCalledWith('L', {
      name: 'Bãi A',
      address: '68A Nguyễn Huệ, Quận 1',
      description: 'Bãi nhiều tầng',
      latitude: 10.774364,
      longitude: 106.70395,
      entranceLatitude: null,
      entranceLongitude: null,
      is24Hours: false,
      openTime: '06:00',
      closeTime: '22:00',
      contactPhone: '0901234567',
      heightLimitMeters: 2.2,
      isCovered: true,
      amenities: ['Security24h', 'Camera', 'EvCharging'],
      searchRadiusMeters: 1500,
      supportedVehicleTypes: ['Car'],
    }));
    expect(await screen.findByText('Đã lưu thông tin bãi đỗ.')).toBeInTheDocument();
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ name: 'Bãi A' }));
  });

  it('validates like the backend before sending', async () => {
    const update = vi.spyOn(ParkingLotService, 'updateLot');
    render(<LotInfoPanel lotId="L" />);

    fireEvent.change(await screen.findByLabelText(/Tên bãi đỗ/), { target: { value: ' ' } });
    fireEvent.change(screen.getByLabelText(/Vĩ độ \(latitude\)/), { target: { value: '95' } });
    fireEvent.change(screen.getByLabelText('Vĩ độ cổng vào'), { target: { value: '10.77' } });
    fireEvent.change(screen.getByLabelText(/Giờ đóng cửa/), { target: { value: '06:00' } });
    fireEvent.change(screen.getByLabelText(/Điện thoại liên hệ/), { target: { value: '12345' } });
    fireEvent.change(screen.getByLabelText(/Giới hạn chiều cao/), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText(/Bán kính tìm kiếm/), { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu thông tin/ }));

    expect(await screen.findByText('Vui lòng nhập tên bãi đỗ.')).toBeInTheDocument();
    expect(screen.getByText('Vĩ độ phải nằm trong khoảng -90 đến 90.')).toBeInTheDocument();
    expect(screen.getByText('Nhập đủ cả vĩ độ và kinh độ cổng vào, hoặc bỏ trống cả hai.')).toBeInTheDocument();
    expect(screen.getByText('Giờ mở và giờ đóng cửa không được trùng nhau.')).toBeInTheDocument();
    expect(screen.getByText('Số điện thoại không hợp lệ (di động hoặc máy bàn Việt Nam).')).toBeInTheDocument();
    expect(screen.getByText('Giới hạn chiều cao phải từ 1,5 đến 5,0 m.')).toBeInTheDocument();
    expect(screen.getByText('Bán kính tìm kiếm phải là số nguyên từ 100 đến 10.000 m.')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it('24/7 sends no opening hours; the reset button restores the saved values', async () => {
    const update = vi.spyOn(ParkingLotService, 'updateLot').mockResolvedValue(lot());
    render(<LotInfoPanel lotId="L" />);

    fireEvent.change(await screen.findByLabelText(/Tên bãi đỗ/), { target: { value: 'Tên tạm' } });
    fireEvent.click(screen.getByRole('button', { name: /Đặt lại/ }));
    expect(screen.getByLabelText(/Tên bãi đỗ/)).toHaveValue('Bãi xe Nguyễn Huệ');

    fireEvent.click(screen.getByLabelText('Mở cửa 24/7'));
    expect(screen.queryByLabelText(/Giờ mở cửa/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Lưu thông tin/ }));

    await waitFor(() => expect(update.mock.calls[0][1]).toMatchObject({ is24Hours: true, openTime: null, closeTime: null }));
  });

  it('shows the backend message and field errors', async () => {
    vi.spyOn(ParkingLotService, 'updateLot').mockRejectedValue(
      new ApiError('Đã có bãi đỗ cùng tên tại địa chỉ này.', 409),
    );
    render(<LotInfoPanel lotId="L" />);

    await screen.findByLabelText(/Tên bãi đỗ/);
    fireEvent.click(screen.getByRole('button', { name: /Lưu thông tin/ }));
    expect(await screen.findByText('Đã có bãi đỗ cùng tên tại địa chỉ này.')).toBeInTheDocument();
  });

  it('admin sees the information read-only (only the lot owner edits)', async () => {
    useUserStore.getState().login({ name: 'Admin', role: 'admin' });
    render(<LotInfoPanel lotId="L" />);

    expect(await screen.findByLabelText(/Tên bãi đỗ/)).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Lưu thông tin/ })).not.toBeInTheDocument();
    expect(screen.getByText('Chế độ xem: chỉ chủ bãi được sửa thông tin bãi.')).toBeInTheDocument();
    expect(ParkingLotService.getManagedLot).not.toHaveBeenCalled();
  });

  it('validates entrance bounds, length/time/decimal rules, null/empty defaults, and error fallbacks', async () => {
    vi.spyOn(ParkingLotService, 'getManagedLot').mockResolvedValueOnce(
      lot({
        name: undefined as unknown as string,
        address: undefined as unknown as string,
        description: null,
        openTime: null,
        closeTime: null,
        contactPhone: null,
        heightLimitMeters: null,
        is24Hours: undefined as unknown as boolean,
        isCovered: undefined as unknown as boolean,
        amenities: null as unknown as never,
        searchRadiusMeters: undefined as unknown as number,
      })
    );
    const update = vi
      .spyOn(ParkingLotService, 'updateLot')
      .mockRejectedValueOnce(new ApiError('Dữ liệu sai', 400, { address: ['Địa chỉ không hợp lệ'] }))
      .mockRejectedValueOnce(new Error('Network down'))
      .mockResolvedValueOnce(null as unknown as ParkingLot);

    render(<LotInfoPanel lotId="L" />);
    expect(await screen.findByLabelText(/Bán kính tìm kiếm/)).toHaveValue('1000');

    // Trigger over-length name/address/description, invalid lng, out-of-bounds entrance pair, invalid times & non-numeric height
    fireEvent.click(screen.getByLabelText('Mở cửa 24/7')); // now !is24Hours
    fireEvent.change(screen.getByLabelText(/Tên bãi đỗ/), { target: { value: 'N'.repeat(151) } });
    fireEvent.change(screen.getByLabelText(/Địa chỉ/), { target: { value: 'A'.repeat(256) } });
    fireEvent.change(screen.getByLabelText(/Mô tả/), { target: { value: 'D'.repeat(1001) } });
    fireEvent.change(screen.getByLabelText(/Kinh độ \(longitude\)/), { target: { value: '195' } });
    fireEvent.change(screen.getByLabelText('Vĩ độ cổng vào'), { target: { value: '95' } });
    fireEvent.change(screen.getByLabelText('Kinh độ cổng vào'), { target: { value: '195' } });
    fireEvent.change(screen.getByLabelText(/Giờ mở cửa/), { target: { value: '99:00' } });
    fireEvent.change(screen.getByLabelText(/Giờ đóng cửa/), { target: { value: 'bad' } });
    fireEvent.change(screen.getByLabelText(/Giới hạn chiều cao/), { target: { value: 'abc' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu thông tin/ }));

    expect(await screen.findByText('Tên bãi đỗ tối đa 150 ký tự.')).toBeInTheDocument();
    expect(screen.getByText('Địa chỉ tối đa 255 ký tự.')).toBeInTheDocument();
    expect(screen.getByText('Mô tả tối đa 1000 ký tự.')).toBeInTheDocument();
    expect(screen.getByText('Kinh độ phải nằm trong khoảng -180 đến 180.')).toBeInTheDocument();
    expect(screen.getByText('Vĩ độ cổng vào phải từ -90 đến 90.')).toBeInTheDocument();
    expect(screen.getByText('Kinh độ cổng vào phải từ -180 đến 180.')).toBeInTheDocument();
    expect(screen.getByText('Giờ mở cửa phải có dạng HH:mm, ví dụ 06:00.')).toBeInTheDocument();
    expect(screen.getByText('Giờ đóng cửa phải có dạng HH:mm, ví dụ 22:00.')).toBeInTheDocument();

    // Fix fields with valid entrance coordinates, blank radius/description/phone, toggle covered & uncheck amenity
    fireEvent.change(screen.getByLabelText(/Tên bãi đỗ/), { target: { value: 'Bãi Hợp Lệ' } });
    fireEvent.change(screen.getByLabelText(/Địa chỉ/), { target: { value: '10 Lê Lợi' } });
    fireEvent.change(screen.getByLabelText(/Mô tả/), { target: { value: '   ' } });
    fireEvent.change(screen.getByLabelText(/Kinh độ \(longitude\)/), { target: { value: '106.7' } });
    fireEvent.change(screen.getByLabelText('Vĩ độ cổng vào'), { target: { value: '10.77' } });
    fireEvent.change(screen.getByLabelText('Kinh độ cổng vào'), { target: { value: '106.70' } });
    fireEvent.change(screen.getByLabelText(/Giờ mở cửa/), { target: { value: '06:00' } });
    fireEvent.change(screen.getByLabelText(/Giờ đóng cửa/), { target: { value: '22:00' } });
    fireEvent.change(screen.getByLabelText(/Giới hạn chiều cao/), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/Bán kính tìm kiếm/), { target: { value: '' } });
    fireEvent.click(screen.getByLabelText('Có mái che'));
    fireEvent.click(screen.getByLabelText('Sạc xe điện'));
    fireEvent.click(screen.getByLabelText('Sạc xe điện')); // toggle off again

    // 1st save -> ApiError with field errors
    fireEvent.click(screen.getByRole('button', { name: /Lưu thông tin/ }));
    expect(await screen.findByText('Địa chỉ không hợp lệ')).toBeInTheDocument();

    // 2nd save -> non-ApiError fallback message
    fireEvent.click(screen.getByRole('button', { name: /Lưu thông tin/ }));
    expect(await screen.findByText('Không lưu được thông tin bãi đỗ. Vui lòng thử lại.')).toBeInTheDocument();

    // 3rd save -> resolves null, still sets notice
    fireEvent.click(screen.getByRole('button', { name: /Lưu thông tin/ }));
    expect(await screen.findByText('Đã lưu thông tin bãi đỗ.')).toBeInTheDocument();
    expect(update).toHaveBeenCalledTimes(3);
  });

  it('shows load error when lot is null and ignores late response after unmount', async () => {
    vi.spyOn(ParkingLotService, 'getManagedLot').mockResolvedValueOnce(null);
    const { unmount } = render(<LotInfoPanel lotId="missing" />);
    expect(await screen.findByText('Không tải được thông tin bãi đỗ.')).toBeInTheDocument();
    unmount();

    let resolveLate!: (v: ParkingLot | null) => void;
    const onSaved = vi.fn();
    vi.spyOn(ParkingLotService, 'getManagedLot').mockImplementationOnce(
      () => new Promise((r) => { resolveLate = r; })
    );
    const second = render(<LotInfoPanel lotId="late" onSaved={onSaved} />);
    second.unmount();
    await act(async () => {
      resolveLate(lot());
    });
    expect(second.container).toBeEmptyDOMElement();
    expect(screen.queryByLabelText(/Tên bãi đỗ/)).not.toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });
});
