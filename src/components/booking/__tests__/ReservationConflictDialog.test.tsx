import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  ReservationConflictDialog,
  isConflictingReservation,
  type ConflictingReservation,
} from '../ReservationConflictDialog';

const base: ConflictingReservation = {
  reservationId: 'r-1',
  reservationCode: 'RES-OLD',
  parkingLotName: 'Bãi A',
  slotCode: 'A06',
  plateNumber: '51A12345',
  status: 'Confirmed',
  startTime: '2026-11-18T10:00:00Z',
  endTime: '2026-11-18T12:00:00Z',
  canCancel: true,
  refundPercent: 100,
  cancelNote: 'Huỷ bây giờ được hoàn 100% vào ví.',
};

const renderDialog = (conflict: ConflictingReservation, busy = false) => {
  const handlers = { onCancelAndRebook: vi.fn(), onViewHistory: vi.fn(), onClose: vi.fn() };
  render(<ReservationConflictDialog conflict={conflict} busy={busy} {...handlers} />);
  return handlers;
};

describe('ReservationConflictDialog', () => {
  it('shows the blocking booking and the refund note in an accessible dialog', () => {
    renderDialog(base);
    const dialog = screen.getByRole('dialog', { name: 'Xe đã có lượt đặt trùng giờ' });
    expect(dialog).toHaveTextContent('RES-OLD');
    expect(dialog).toHaveTextContent('A06');
    expect(dialog).toHaveTextContent('đã thanh toán');
    expect(dialog).toHaveTextContent('hoàn 100%');
  });

  it('cancels the old booking first when the driver chooses to rebook', () => {
    const h = renderDialog(base);
    fireEvent.click(screen.getByRole('button', { name: 'Huỷ vé cũ và đặt vé này' }));
    expect(h.onCancelAndRebook).toHaveBeenCalledOnce();
  });

  it('offers no cancel button when the old booking can no longer be cancelled', () => {
    const h = renderDialog({ ...base, canCancel: false, cancelNote: 'Không huỷ được.' });
    expect(screen.queryByRole('button', { name: 'Huỷ vé cũ và đặt vé này' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Xem vé cũ' }));
    expect(h.onViewHistory).toHaveBeenCalledOnce();
  });

  it('does not close on Escape while the cancel is in flight', () => {
    const h = renderDialog(base, true);
    expect(screen.getByRole('button', { name: 'Đang huỷ…' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(h.onClose).not.toHaveBeenCalled();
  });

  it('closes on Escape or Giữ vé cũ when not busy, and renders unpaid status, missing lot name, and error alert', () => {
    const handlers = { onCancelAndRebook: vi.fn(), onViewHistory: vi.fn(), onClose: vi.fn() };
    render(
      <ReservationConflictDialog
        conflict={{ ...base, status: 'Pending', parkingLotName: null }}
        busy={false}
        error="Không thể huỷ vé cũ lúc này"
        {...handlers}
      />
    );

    const dialog = screen.getByRole('dialog', { name: 'Xe đã có lượt đặt trùng giờ' });
    expect(dialog).toHaveTextContent('chưa thanh toán');
    expect(dialog).not.toHaveTextContent('tại Bãi A');
    expect(screen.getByRole('alert')).toHaveTextContent('Không thể huỷ vé cũ lúc này');

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(handlers.onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Giữ vé cũ' }));
    expect(handlers.onClose).toHaveBeenCalledTimes(2);
  });

  it('accepts only server data shaped like a blocking booking', () => {
    expect(isConflictingReservation(base)).toBe(true);
    expect(isConflictingReservation(null)).toBe(false);
    expect(isConflictingReservation({ reservationId: 'x' })).toBe(false);
  });
});
