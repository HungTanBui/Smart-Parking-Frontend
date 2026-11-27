import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ManagerDialog from '../ManagerDialog';
import AssignStaffDialog from '../AssignStaffDialog';
import { StaffNoteDialog, UnassignStaffDialog } from '../StaffActionDialogs';
import { errorText } from '../staffFormat';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { ApiError } from '@/services/api/apiClient';

describe('ManagerDialog', () => {
  it('ignores Esc, the backdrop and X while busy', () => {
    const onClose = vi.fn();
    render(
      <ManagerDialog title="Đang lưu" onClose={onClose} busy>
        <p>Nội dung</p>
      </ManagerDialog>
    );

    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByRole('dialog').parentElement!);
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    fireEvent.keyDown(document, { key: 'Enter' });

    expect(onClose).not.toHaveBeenCalled();
  });

  it('gives focus back to the opener only if it is still on the page', () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    const { unmount } = render(
      <ManagerDialog title="Hộp" onClose={vi.fn()}>
        <p>Nội dung</p>
      </ManagerDialog>
    );
    expect(screen.getByRole('button', { name: 'Đóng' })).toHaveFocus();

    opener.remove();
    unmount();
    expect(document.activeElement).not.toBe(opener);
  });

  it('closes on Escape, backdrop click, and X button when not busy, and restores focus to connected opener', () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();

    const onClose = vi.fn();
    const { unmount } = render(
      <ManagerDialog title="Hộp mở" onClose={onClose} footer={<span>Chân hộp</span>}>
        <p>Nội dung</p>
      </ManagerDialog>
    );

    expect(screen.getByText('Chân hộp')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('dialog').parentElement!);
    expect(onClose).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onClose).toHaveBeenCalledTimes(3);

    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});

describe('AssignStaffDialog', () => {
  const lots = [
    { id: 'lot-a', name: 'Bãi A' },
    { id: 'lot-b', name: 'Bãi B' },
  ];

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('falls back to the first lot and keeps the choice when the error is not about the person', async () => {
    const getFree = vi.spyOn(ParkingLotService, 'getAvailableStaff').mockResolvedValue([{ staffUserId: 's3', fullName: 'Lê Cường', phoneNumber: null }]);
    vi.spyOn(ParkingLotService, 'assignLotStaff').mockRejectedValue(new ApiError('Lỗi máy chủ (500)', 500));
    render(<AssignStaffDialog lots={lots} defaultLotId="lot-gone" onAssigned={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getByLabelText(/Bãi/)).toHaveValue('lot-a');
    fireEvent.click(await screen.findByRole('radio', { name: /Lê Cường/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Phân công' }));

    expect(await screen.findByText('Lỗi máy chủ (500)')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Lê Cường/ })).toBeChecked();
    expect(getFree).toHaveBeenCalledTimes(1);
  });

  it('preselects valid defaultLotId, validates missing staff, filters search, assigns with note, and reloads on 409', async () => {
    const getFree = vi.spyOn(ParkingLotService, 'getAvailableStaff').mockResolvedValue([
      { staffUserId: 's1', fullName: 'Nguyễn An', phoneNumber: '0901234567' },
      { staffUserId: 's2', fullName: 'Trần Bình', phoneNumber: null },
    ]);
    const assignSpy = vi
      .spyOn(ParkingLotService, 'assignLotStaff')
      .mockRejectedValueOnce(new ApiError('Đã có ca', 409))
      .mockResolvedValueOnce({} as never);
    const onAssigned = vi.fn();

    render(<AssignStaffDialog lots={lots} defaultLotId="lot-b" onAssigned={onAssigned} onClose={vi.fn()} />);
    expect(screen.getByLabelText(/Bãi/)).toHaveValue('lot-b');

    await screen.findByRole('radio', { name: /Nguyễn An/ });

    // Submit without selecting a staff member
    fireEvent.click(screen.getByRole('button', { name: 'Phân công' }));
    expect(screen.getByText('Vui lòng chọn nhân viên.')).toBeInTheDocument();

    // Search with no match then matching query
    const searchInput = screen.getByLabelText('Tìm nhân viên để phân công');
    fireEvent.change(searchInput, { target: { value: 'không-tồn-tại' } });
    expect(screen.getByText('Không tìm thấy nhân viên nào phù hợp.')).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: '090123' } });
    fireEvent.click(screen.getByRole('radio', { name: /Nguyễn An/ }));
    fireEvent.change(screen.getByLabelText(/Bãi/), { target: { value: 'lot-a' } });
    fireEvent.change(screen.getByLabelText('Ghi chú ca'), { target: { value: '  Ca sáng  ' } });

    // First submit gets 409 -> clears staffId and reloads list
    fireEvent.click(screen.getByRole('button', { name: 'Phân công' }));
    await waitFor(() => expect(getFree).toHaveBeenCalledTimes(2));

    // Select again and submit successfully
    fireEvent.click(await screen.findByRole('radio', { name: /Nguyễn An/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Phân công' }));
    await waitFor(() => expect(onAssigned).toHaveBeenCalledWith('Nguyễn An', 'Bãi A'));
    expect(assignSpy).toHaveBeenLastCalledWith('lot-a', 's1', 'Ca sáng');
  });

  it('handles loadError retry, empty available list, and empty lots fallback', async () => {
    const getFree = vi
      .spyOn(ParkingLotService, 'getAvailableStaff')
      .mockRejectedValueOnce(new Error('Mất kết nối'))
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ staffUserId: 's9', fullName: 'Phạm Dũng', phoneNumber: null }]);
    vi.spyOn(ParkingLotService, 'assignLotStaff').mockResolvedValue({} as never);
    const onAssigned = vi.fn();

    const { unmount } = render(<AssignStaffDialog lots={[]} onAssigned={onAssigned} onClose={vi.fn()} />);
    expect(await screen.findByText('Mất kết nối')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText(/Không còn nhân viên nào chưa có bãi/)).toBeInTheDocument();
    expect(getFree).toHaveBeenCalledTimes(2);
    unmount();

    // Also test empty lots fallback in onAssigned (lotName ?? '') and empty note (null)
    render(<AssignStaffDialog lots={[]} onAssigned={onAssigned} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole('radio', { name: /Phạm Dũng/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Phân công' }));
    await waitFor(() => expect(onAssigned).toHaveBeenCalledWith('Phạm Dũng', ''));
  });

  it('does not update after being closed while the list is loading', async () => {
    let fail: (e: Error) => void = () => {};
    vi.spyOn(ParkingLotService, 'getAvailableStaff').mockReturnValue(new Promise((_, reject) => (fail = reject)));
    const errors = vi.spyOn(console, 'error');
    const { unmount } = render(<AssignStaffDialog lots={lots} onAssigned={vi.fn()} onClose={vi.fn()} />);

    unmount();
    fail(new Error('late'));
    await Promise.resolve();
    expect(errors).not.toHaveBeenCalled();
  });

  it('ignores a list that arrives after closing', async () => {
    let done: (v: []) => void = () => {};
    vi.spyOn(ParkingLotService, 'getAvailableStaff').mockReturnValue(new Promise((resolve) => (done = resolve)));
    const { unmount } = render(<AssignStaffDialog lots={lots} onAssigned={vi.fn()} onClose={vi.fn()} />);

    unmount();
    done([]);
    await waitFor(() => expect(ParkingLotService.getAvailableStaff).toHaveBeenCalledTimes(1));
  });
});

describe('StaffNoteDialog & UnassignStaffDialog', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('starts empty for a member without a note, saves trimmed note, clears blank note, and shows error on failure', async () => {
    const updateSpy = vi
      .spyOn(ParkingLotService, 'updateLotStaffNote')
      .mockRejectedValueOnce(new Error('Không lưu được'))
      .mockResolvedValueOnce({} as never)
      .mockResolvedValueOnce({} as never);
    const onDone = vi.fn();

    const { unmount } = render(
      <StaffNoteDialog
        target={{ lotId: 'lot-a', lotName: 'Bãi A', staffUserId: 's2', name: 'Trần Bình', note: null }}
        onDone={onDone}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByLabelText('Ghi chú ca')).toHaveValue('');

    fireEvent.change(screen.getByLabelText('Ghi chú ca'), { target: { value: '  Ca tối  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ghi chú' }));
    expect(await screen.findByText('Không lưu được')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Lưu ghi chú' }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('Đã cập nhật ghi chú của Trần Bình.'));
    expect(updateSpy).toHaveBeenLastCalledWith('lot-a', 's2', 'Ca tối');
    unmount();

    // Existing note cleared to blank -> sends null
    render(
      <StaffNoteDialog
        target={{ lotId: 'lot-a', lotName: 'Bãi A', staffUserId: 's2', name: 'Trần Bình', note: 'Ca cũ' }}
        onDone={onDone}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByLabelText('Ghi chú ca')).toHaveValue('Ca cũ');
    fireEvent.change(screen.getByLabelText('Ghi chú ca'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ghi chú' }));
    await waitFor(() => expect(updateSpy).toHaveBeenLastCalledWith('lot-a', 's2', null));
  });

  it('unassigns staff on confirm and displays error when unassign fails', async () => {
    const unassignSpy = vi
      .spyOn(ParkingLotService, 'unassignLotStaff')
      .mockRejectedValueOnce(new Error('Đang trực ca'))
      .mockResolvedValueOnce(undefined as never);
    const onDone = vi.fn();

    render(
      <UnassignStaffDialog
        target={{ lotId: 'lot-a', lotName: 'Bãi A', staffUserId: 's2', name: 'Trần Bình', note: null }}
        onDone={onDone}
        onClose={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Gỡ khỏi bãi' }));
    expect(await screen.findByText('Đang trực ca')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Gỡ khỏi bãi' }));
    await waitFor(() => expect(onDone).toHaveBeenCalledWith('Đã gỡ Trần Bình khỏi Bãi A.'));
    expect(unassignSpy).toHaveBeenCalledWith('lot-a', 's2');
  });
});

describe('errorText', () => {
  it('uses the message of an error, else the fallback', () => {
    expect(errorText(new Error('Hết phiên'), 'Lỗi')).toBe('Hết phiên');
    expect(errorText(new Error(''), 'Lỗi')).toBe('Lỗi');
    expect(errorText('chuỗi', 'Lỗi')).toBe('Lỗi');
  });
});
