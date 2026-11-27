import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  AdminLayout,
  Card,
  PrimaryButton,
  SecondaryButton,
  DangerButton,
  IconButton,
  LotStatusBadge,
  ActiveBadge,
  Notice,
  Spinner,
  Modal,
  ConfirmDialog,
  Field,
  TextInput,
  SelectInput,
  TextArea,
  Checkbox,
  Pagination,
} from '../AdminUi';
import { parseNumberInput, toApiErrorInfo, useApiQuery, useCanManageLots } from '../adminHelpers';
import { ApiError } from '@/services/api/apiClient';
import { useUserStore } from '@/stores/useUserStore';

describe('AdminUi components', () => {
  afterEach(() => {
    useUserStore.getState().logout();
  });

  it('renders AdminLayout with optional subtitle/actions and without them', () => {
    const { rerender } = render(
      <MemoryRouter>
        <AdminLayout title="Quản lý bãi" subtitle="Mô tả phụ" actions={<PrimaryButton>Thêm</PrimaryButton>}>
          <div>Nội dung chính</div>
        </AdminLayout>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Quản lý bãi' })).toBeInTheDocument();
    expect(screen.getByText('Mô tả phụ')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thêm' })).toBeInTheDocument();
    expect(screen.getByText('Nội dung chính')).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <AdminLayout title="Chỉ tiêu đề">
          <div>Nội dung 2</div>
        </AdminLayout>
      </MemoryRouter>
    );
    expect(screen.queryByText('Mô tả phụ')).not.toBeInTheDocument();
  });

  it('renders badges, buttons, IconButton fallback, Notice variants, Spinner, and form controls', () => {
    const onCloseNotice = vi.fn();
    const onCheck = vi.fn();

    render(
      <div>
        <Card className="p-2">
          <LotStatusBadge status="Open" />
          <ActiveBadge isActive={true} />
          <ActiveBadge isActive={false} />
          <SecondaryButton>Phụ</SecondaryButton>
          <DangerButton>Nguy hiểm</DangerButton>
          <IconButton icon="unknown-icon" label="Nút lạ" />
          <IconButton icon="delete" danger label="Xóa mục" />
        </Card>
        <Notice type="success" text="Thành công" onClose={onCloseNotice} />
        <Notice type="error" text="Thất bại" />
        <Spinner text="Chờ xử lý..." />
        <Field label="Ghi chú" htmlFor="f-note" hint="Tối đa 100 ký tự">
          <TextArea id="f-note" invalid />
        </Field>
        <Field label="Lỗi trường" htmlFor="f-err" required error="Bắt buộc nhập">
          <TextInput id="f-err" invalid />
        </Field>
        <SelectInput aria-label="Chọn mục">
          <option value="1">Một</option>
        </SelectInput>
        <Checkbox id="cb-1" label="Đồng ý" checked={false} onChange={onCheck} />
      </div>
    );

    expect(screen.getByText('Đang hoạt động')).toBeInTheDocument();
    expect(screen.getByText('Đã ngừng hoạt động')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nút lạ' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Thành công');
    fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
    expect(onCloseNotice).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Chờ xử lý...')).toBeInTheDocument();
    expect(screen.getByLabelText('Ghi chú')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Bắt buộc nhập')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Đồng ý'));
    expect(onCheck).toHaveBeenCalledWith(true);
  });

  it('renders Modal without footer/wide and ConfirmDialog in non-danger & busy states (ignoring Escape when busy)', () => {
    const onCloseModal = vi.fn();
    const onCloseConfirm = vi.fn();
    const onConfirm = vi.fn();

    const { rerender } = render(
      <Modal title="Hộp thoại nhỏ" onClose={onCloseModal}>
        <p>Thân hộp thoại</p>
      </Modal>
    );
    expect(screen.getByRole('dialog', { name: 'Hộp thoại nhỏ' }).className).toContain('max-w-md');

    rerender(
      <ConfirmDialog
        title="Xác nhận lưu"
        message="Bạn có muốn lưu?"
        confirmLabel="Đồng ý lưu"
        danger={false}
        busy={false}
        onConfirm={onConfirm}
        onClose={onCloseConfirm}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý lưu' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    // Busy non-danger state + Escape blocked while busy
    rerender(
      <ConfirmDialog
        title="Xác nhận lưu"
        message="Bạn có muốn lưu?"
        confirmLabel="Đồng ý lưu"
        danger={false}
        busy={true}
        error="Đang thử lại"
        onConfirm={onConfirm}
        onClose={onCloseConfirm}
      />
    );
    expect(screen.getByText('Đang xử lý...')).toBeInTheDocument();
    expect(screen.getByText('Đang thử lại')).toBeInTheDocument();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(onCloseConfirm).not.toHaveBeenCalled();

    // Busy danger state
    rerender(
      <ConfirmDialog
        title="Xóa dữ liệu"
        message="Xóa vĩnh viễn?"
        confirmLabel="Xóa"
        danger={true}
        busy={true}
        onConfirm={onConfirm}
        onClose={onCloseConfirm}
      />
    );
    expect(screen.getByText('Đang xử lý...')).toBeInTheDocument();
  });

  it('handles Pagination empty state, multi-page windowing, and first/prev/page/next/last navigation', () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <Pagination page={1} totalPages={0} totalCount={0} onChange={onChange} />
    );

    expect(screen.getByText('0–0')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trang đầu' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Trang trước' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Trang sau' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Trang cuối' })).toBeDisabled();

    // Near the end of a 10-page list so window shifts start = end - maxVisible + 1
    rerender(
      <Pagination page={9} totalPages={10} totalCount={58} pageSize={6} unitLabel="nhân viên" onChange={onChange} />
    );
    expect(screen.getByText('49–54')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '9' })).toHaveAttribute('aria-current', 'page');

    fireEvent.click(screen.getByRole('button', { name: 'Trang đầu' }));
    expect(onChange).toHaveBeenLastCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: 'Trang trước' }));
    expect(onChange).toHaveBeenLastCalledWith(8);

    fireEvent.click(screen.getByRole('button', { name: '7' }));
    expect(onChange).toHaveBeenLastCalledWith(7);

    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(onChange).toHaveBeenLastCalledWith(10);

    fireEvent.click(screen.getByRole('button', { name: 'Trang cuối' }));
    expect(onChange).toHaveBeenLastCalledWith(10);
  });
});

describe('adminHelpers', () => {
  afterEach(() => {
    useUserStore.getState().logout();
  });

  it('evaluates useCanManageLots, parseNumberInput, and toApiErrorInfo behavior', () => {
    useUserStore.getState().login({ name: 'Mgr', role: 'manager' });
    const { result, rerender } = renderHook(() => useCanManageLots());
    expect(result.current).toBe(true);

    useUserStore.getState().login({ name: 'Adm', role: 'admin' });
    rerender();
    expect(result.current).toBe(false);

    expect(parseNumberInput('   ')).toBeNull();
    expect(parseNumberInput('12,5')).toBe(12.5);
    expect(Number.isNaN(parseNumberInput('abc'))).toBe(true);

    // ApiError with empty message & empty array entry in errors
    const apiErr = new ApiError('', 400, { EmptyField: [], Name: ['Tên lỗi'] });
    expect(toApiErrorInfo(apiErr, 'Dự phòng')).toEqual({
      message: 'Dự phòng',
      fieldErrors: { name: 'Tên lỗi' },
    });

    // Standard Error with message vs non-Error object
    expect(toApiErrorInfo(new Error('Mất mạng'), 'Dự phòng')).toEqual({
      message: 'Mất mạng',
      fieldErrors: {},
    });
    expect(toApiErrorInfo('raw-failure', 'Dự phòng')).toEqual({
      message: 'Dự phòng',
      fieldErrors: {},
    });
  });

  it('handles useApiQuery null args, error recovery preserving previous data, and cancellation on unmount', async () => {
    const fetcher = vi.fn<(id: string) => Promise<string>>();
    fetcher.mockResolvedValueOnce('first-data').mockRejectedValueOnce(new Error('Lỗi tải lại'));

    const { result, rerender, unmount } = renderHook(
      ({ args, version }: { args: [string] | null; version: number }) =>
        useApiQuery(args, fetcher, version, 'Không tải được.'),
      { initialProps: { args: null as [string] | null, version: 0 } }
    );

    expect(result.current).toEqual({ data: undefined, error: undefined, loading: false });
    expect(fetcher).not.toHaveBeenCalled();

    rerender({ args: ['lot-1'], version: 0 });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toBe('first-data');

    // Reload fails -> keeps previous data and sets error
    rerender({ args: ['lot-1'], version: 1 });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toBe('first-data');
    expect(result.current.error).toBe('Lỗi tải lại');

    // Unmount while pending (both resolve and reject paths check !cancelled)
    let rejectPending!: (e: Error) => void;
    fetcher.mockImplementationOnce(
      () =>
        new Promise<string>((_, reject) => {
          rejectPending = reject;
        })
    );
    rerender({ args: ['lot-2'], version: 2 });
    unmount();
    rejectPending(new Error('Sau khi hủy'));
  });
});
