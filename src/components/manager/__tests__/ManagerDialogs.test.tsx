import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ManagerDialog from '../ManagerDialog';
import AssignStaffDialog from '../AssignStaffDialog';
import { StaffNoteDialog } from '../StaffActionDialogs';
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
});

describe('AssignStaffDialog', () => {
  const lots = [{ id: 'lot-a', name: 'Bãi A' }];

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

describe('StaffNoteDialog', () => {
  it('starts empty for a member without a note', () => {
    render(
      <StaffNoteDialog
        target={{ lotId: 'lot-a', lotName: 'Bãi A', staffUserId: 's2', name: 'Trần Bình', note: null }}
        onDone={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByLabelText('Ghi chú ca')).toHaveValue('');
  });
});

describe('errorText', () => {
  it('uses the message of an error, else the fallback', () => {
    expect(errorText(new Error('Hết phiên'), 'Lỗi')).toBe('Hết phiên');
    expect(errorText(new Error(''), 'Lỗi')).toBe('Lỗi');
    expect(errorText('chuỗi', 'Lỗi')).toBe('Lỗi');
  });
});
