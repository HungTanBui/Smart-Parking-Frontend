import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LotFormModal from '../LotFormModal';
import { normalizeVnPhone, toLotFormState, validateLotForm } from '../lotForm';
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
  it('prefills the lot and the code cannot be changed', () => {
    render(<LotFormModal lot={makeLot()} onClose={vi.fn()} onSubmit={vi.fn()} />);

    expect(screen.getByLabelText('Tên bãi đỗ', { exact: false })).toHaveValue('Bãi xe Nguyễn Huệ');
    expect(screen.getByLabelText('Mã bãi')).toBeDisabled();
    expect(screen.getByLabelText('Mở cửa 24/7')).toBeChecked();
    expect(screen.getByLabelText('Camera giám sát')).toBeChecked();
  });
});

describe('lot form rules', () => {
  it('opening hours are required and must differ when not 24h', () => {
    const base = { ...toLotFormState(null), name: 'A', address: 'B', latitude: '10', longitude: '106', is24Hours: false };
    expect(validateLotForm({ ...base, openTime: '', closeTime: '' }, true)).toHaveProperty('openTime');
    expect(validateLotForm({ ...base, openTime: '22:00', closeTime: '22:00' }, true)).toHaveProperty('closeTime');
    expect(validateLotForm({ ...base, openTime: '22:00', closeTime: '06:00' }, true)).toEqual({});
  });

  it('normalizes Vietnamese phone numbers', () => {
    expect(normalizeVnPhone('+84 901-234-567')).toBe('0901234567');
    expect(normalizeVnPhone('028.3812.3456')).toBe('02838123456');
    expect(normalizeVnPhone('0123456789')).toBeNull();
  });
});
