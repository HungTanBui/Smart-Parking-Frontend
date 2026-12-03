import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LotStatusModal from '../LotStatusModal';
import { ApiError } from '@/services/api/apiClient';
import { makeLot } from './fixtures';

describe('LotStatusModal', () => {
  it('excludes current status from options, shows warning for non-Open target, and submits valid status + reason', async () => {
    let resolveSubmit!: () => void;
    const onSubmit = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSubmit = resolve;
        })
    );
    const onClose = vi.fn();

    render(<LotStatusModal lot={makeLot({ status: 'Open' })} onClose={onClose} onSubmit={onSubmit} />);

    expect(screen.getByRole('dialog', { name: 'Đổi trạng thái: Bãi xe Nguyễn Huệ' })).toBeInTheDocument();
    const select = screen.getByLabelText(/Trạng thái mới/) as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.value)).toEqual(['Closed', 'Maintenance']);
    expect(screen.getByText(/Bãi Đóng cửa \/ Bảo trì sẽ không nhận check-in/)).toBeInTheDocument();

    fireEvent.change(select, { target: { value: 'Maintenance' } });
    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Sơn lại vạch kẻ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));

    expect(screen.getByRole('button', { name: 'Đang lưu...' })).toBeDisabled();
    resolveSubmit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('Maintenance', 'Sơn lại vạch kẻ'));
  });

  it('hides warning when switching back to Open, validates > 500 char reason, and surfaces API errors', async () => {
    const onSubmit = vi.fn().mockRejectedValueOnce(new ApiError('Bãi đang có phiên gửi xe mở.', 409));

    render(<LotStatusModal lot={makeLot({ status: 'Closed' })} onClose={vi.fn()} onSubmit={onSubmit} />);

    const select = screen.getByLabelText(/Trạng thái mới/) as HTMLSelectElement;
    expect(select.value).toBe('Open');
    expect(screen.queryByText(/Bãi Đóng cửa \/ Bảo trì sẽ không nhận check-in/)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'a'.repeat(501) } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Lý do tối đa 500 ký tự.');
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Lý do'), { target: { value: 'Mở lại bãi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Bãi đang có phiên gửi xe mở.');
  });
});
