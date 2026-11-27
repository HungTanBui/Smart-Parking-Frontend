import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LotFormModal from '../LotFormModal';
import { normalizeVnPhone, toLotFormState, toLotFormValues, validateLotForm } from '../lotForm';
import { ApiError } from '@/services/api/apiClient';
import { makeLot } from './fixtures';

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label, { exact: false }), { target: { value } });

describe('LotFormModal (create)', () => {
  it('validates on the client like the backend and does not submit', async () => {
    const onSubmit = vi.fn();
    render(<LotFormModal lot={null} onClose={vi.fn()} onSubmit={onSubmit} />);

    fill('Vĩ độ (latitude)', '95');
    fill('Điện thoại liên hệ', '12345');
    fill('Mã bãi', 'Có Dấu');
    fireEvent.click(screen.getByRole('button', { name: 'Tạo bãi đỗ' }));

    expect(await screen.findByText('Vui lòng nhập tên bãi đỗ.')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập địa chỉ bãi đỗ.')).toBeInTheDocument();
    expect(screen.getByText('Vĩ độ phải nằm trong khoảng -90 đến 90.')).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập kinh độ.')).toBeInTheDocument();
    expect(screen.getByText(/Số điện thoại không hợp lệ/)).toBeInTheDocument();
    expect(screen.getByText(/Mã chỉ gồm chữ thường không dấu/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits parsed values (blank code → backend generates it)', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<LotFormModal lot={null} onClose={vi.fn()} onSubmit={onSubmit} />);

    fill('Tên bãi đỗ', 'Bãi Bến Thành');
    fill('Địa chỉ', '1 Lê Lai, Quận 1');
    fill('Vĩ độ (latitude)', '10,772');
    fill('Kinh độ (longitude)', '106.698');
    fill('Điện thoại liên hệ', '0901 234 567');
    fireEvent.click(screen.getByLabelText('Sạc xe điện'));
    fireEvent.click(screen.getByRole('button', { name: 'Tạo bãi đỗ' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      code: null,
      name: 'Bãi Bến Thành',
      latitude: 10.772,
      longitude: 106.698,
      is24Hours: true,
      amenities: ['EvCharging'],
      searchRadiusMeters: 1000,
    });
  });

  it('shows backend errors: message on top, field errors under the inputs', async () => {
    const onSubmit = vi.fn().mockRejectedValue(
      new ApiError('Đã có bãi đỗ cùng tên tại địa chỉ này.', 409)
    );
    render(<LotFormModal lot={null} onClose={vi.fn()} onSubmit={onSubmit} />);
    fill('Tên bãi đỗ', 'Bãi A');
    fill('Địa chỉ', '1 Lê Lai');
    fill('Vĩ độ (latitude)', '10');
    fill('Kinh độ (longitude)', '106');
    fireEvent.click(screen.getByRole('button', { name: 'Tạo bãi đỗ' }));
    expect(await screen.findByText('Đã có bãi đỗ cùng tên tại địa chỉ này.')).toBeInTheDocument();

    onSubmit.mockRejectedValueOnce(new ApiError('Tên bãi đỗ tối đa 150 ký tự.', 400, { Name: ['Tên bãi đỗ tối đa 150 ký tự.'] }));
    fireEvent.click(screen.getByRole('button', { name: 'Tạo bãi đỗ' }));
    await waitFor(() => expect(screen.getAllByText('Tên bãi đỗ tối đa 150 ký tự.')).toHaveLength(2));
    expect(screen.getByLabelText('Tên bãi đỗ', { exact: false })).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('LotFormModal (edit)', () => {
  it('prefills the lot, updates optional/hours/amenities fields, and surfaces amenity errors', async () => {
    let resolveSubmit!: () => void;
    const onSubmit = vi
      .fn()
      .mockRejectedValueOnce(
        new ApiError('Tiện ích không hợp lệ.', 400, { Amenities: ['Tiện ích không được hỗ trợ.'] })
      )
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolveSubmit = resolve;
          })
      );

    render(<LotFormModal lot={makeLot()} onClose={vi.fn()} onSubmit={onSubmit} />);

    expect(screen.getByLabelText('Tên bãi đỗ', { exact: false })).toHaveValue('Bãi xe Nguyễn Huệ');
    expect(screen.getByLabelText('Mã bãi')).toBeDisabled();
    expect(screen.getByLabelText('Mở cửa 24/7')).toBeChecked();
    expect(screen.getByLabelText('Camera giám sát')).toBeChecked();

    // Uncheck 24/7 to reveal openTime & closeTime inputs, update all remaining inputs & checkboxes
    fireEvent.click(screen.getByLabelText('Mở cửa 24/7'));
    fill('Giờ mở cửa', '06:00');
    fill('Giờ đóng cửa', '23:00');
    fill('Mô tả', 'Bãi có hầm rộng');
    fill('Vĩ độ cổng vào', '10.775');
    fill('Kinh độ cổng vào', '106.704');
    fill('Giới hạn chiều cao (m)', '2.5');
    fill('Bán kính tìm kiếm (m)', '1500');
    fireEvent.click(screen.getByLabelText('Có mái che'));
    fireEvent.click(screen.getByLabelText('Camera giám sát')); // uncheck existing amenity

    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByText('Tiện ích không được hỗ trợ.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(screen.getByRole('button', { name: 'Đang lưu...' })).toBeDisabled();
    resolveSubmit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1][0]).toMatchObject({
      code: 'bai-xe-nguyen-hue',
      description: 'Bãi có hầm rộng',
      entranceLatitude: 10.775,
      entranceLongitude: 106.704,
      is24Hours: false,
      openTime: '06:00',
      closeTime: '23:00',
      heightLimitMeters: 2.5,
      searchRadiusMeters: 1500,
      isCovered: false,
      amenities: [],
    });
  });
});

describe('lot form rules', () => {
  it('opening hours are required and must differ when not 24h', () => {
    const base = { ...toLotFormState(null), name: 'A', address: 'B', latitude: '10', longitude: '106', is24Hours: false };
    expect(validateLotForm({ ...base, openTime: '', closeTime: '' }, true)).toHaveProperty('openTime');
    expect(validateLotForm({ ...base, openTime: '22:00', closeTime: '22:00' }, true)).toHaveProperty('closeTime');
    expect(validateLotForm({ ...base, openTime: '22:00', closeTime: '06:00' }, true)).toEqual({});
  });

  it('validates length limits, coordinates, entrance pairs, height, radius, and code rules', () => {
    const valid = {
      ...toLotFormState(null),
      code: 'bai-xe-01',
      name: 'Bãi A',
      address: '123 Lê Lợi',
      latitude: '10.5',
      longitude: '106.5',
    };
    expect(validateLotForm(valid, true)).toEqual({});
    expect(toLotFormValues({ ...valid, code: '  BAI-XE-01  ' }).code).toBe('bai-xe-01');

    // Length & missing lat/invalid lng
    const overLen = validateLotForm(
      {
        ...valid,
        code: 'ab',
        name: 'n'.repeat(151),
        address: 'a'.repeat(256),
        description: 'd'.repeat(1001),
        latitude: '',
        longitude: '190',
        entranceLatitude: '10.5',
        entranceLongitude: '',
        heightLimitMeters: '1.2',
        searchRadiusMeters: '150.5',
      },
      true
    );
    expect(overLen).toMatchObject({
      code: expect.any(String),
      name: 'Tên bãi đỗ tối đa 150 ký tự.',
      address: 'Địa chỉ tối đa 255 ký tự.',
      description: 'Mô tả tối đa 1000 ký tự.',
      latitude: 'Vui lòng nhập vĩ độ.',
      longitude: 'Kinh độ phải nằm trong khoảng -180 đến 180.',
      entranceLatitude: 'Tọa độ cổng vào cần có đủ vĩ độ và kinh độ.',
      heightLimitMeters: 'Giới hạn chiều cao phải từ 1,5 đến 5,0 mét.',
      searchRadiusMeters: 'Bán kính tìm kiếm phải là số nguyên từ 100 đến 10.000 mét.',
    });

    // Entrance both present but out of range / NaN, plus blank radius allowed
    const badEntrance = validateLotForm(
      {
        ...valid,
        entranceLatitude: '-95',
        entranceLongitude: '-185',
        heightLimitMeters: '2.5',
        searchRadiusMeters: '',
      },
      false
    );
    expect(badEntrance).toEqual({
      entranceLatitude: 'Vĩ độ phải nằm trong khoảng -90 đến 90.',
      entranceLongitude: 'Kinh độ phải nằm trong khoảng -180 đến 180.',
    });
  });

  it('normalizes Vietnamese phone numbers including 84 prefix without plus', () => {
    expect(normalizeVnPhone('+84 901-234-567')).toBe('0901234567');
    expect(normalizeVnPhone('84901234567')).toBe('0901234567');
    expect(normalizeVnPhone('84123')).toBeNull();
    expect(normalizeVnPhone('028.3812.3456')).toBe('02838123456');
    expect(normalizeVnPhone('0123456789')).toBeNull();
  });
});
