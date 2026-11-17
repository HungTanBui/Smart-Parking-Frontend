import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import BookingHistoryView from '../BookingHistoryView';
import { bookingService } from '@/services/api/booking.service';
import { BookingReservation } from '@/domain/entities/booking.entity';
import { useUserStore } from '@/stores/useUserStore';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const p = (n: number) => String(n).padStart(2, '0');
const at = (offsetMs: number) => {
  const d = new Date(Date.now() + offsetMs);
  const e = new Date(d.getTime() + 3 * 3600_000);
  return {
    startDate: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    startTime: `${p(d.getHours())}:${p(d.getMinutes())}`,
    endDate: `${e.getFullYear()}-${p(e.getMonth() + 1)}-${p(e.getDate())}`,
    endTime: `${p(e.getHours())}:${p(e.getMinutes())}`,
  };
};

const mk = (over: Partial<BookingReservation> = {}): BookingReservation => ({
  id: 'b1', bookingCode: 'RES-1', lotId: 'l', lotName: 'Bãi A', slotCode: 'A-01', licensePlate: '51H-1',
  totalFee: 50000, status: 'confirmed', paymentStatus: 'paid', ...at(5 * 3600_000), ...over,
});

const load = (items: BookingReservation[]) =>
  vi.spyOn(bookingService, 'getMyBookings').mockResolvedValue({
    items, totalCount: items.length, page: 1, pageSize: 10, totalPages: 1,
  } as never);

describe('BookingHistoryView paid-booking cancellation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useUserStore.setState({ isLoggedIn: true, role: 'user' });
  });

  it('cancels a booking more than 1h ahead with a 100% refund note', async () => {
    const list = load([mk()]);
    const cancel = vi.spyOn(bookingService, 'cancelBooking').mockResolvedValue(mk());
    render(<BookingHistoryView onContinuePayment={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Huỷ vé RES-1' }));
    expect(screen.getByRole('dialog', { name: /Huỷ vé RES-1/ }).textContent).toMatch(/hoàn 100%/);
    screen.getByRole('button', { name: 'Xác nhận huỷ vé' }).focus();
    expect(document.activeElement?.tagName).toBe('BUTTON');
    fireEvent.click(document.activeElement as HTMLElement);
    await waitFor(() => expect(cancel).toHaveBeenCalledWith('b1'));
    expect((await screen.findByRole('status')).textContent).toMatch(/hoàn vào ví/);
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(1));
  });

  it('warns about 0% refund within the last hour', async () => {
    load([mk(at(20 * 60_000))]);
    vi.spyOn(bookingService, 'cancelBooking').mockResolvedValue(mk());
    render(<BookingHistoryView onContinuePayment={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Huỷ vé RES-1' }));
    expect(screen.getByRole('dialog').textContent).toMatch(/không được hoàn tiền \(0%\)/);
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận huỷ vé' }));
    expect((await screen.findByRole('status')).textContent).toMatch(/không được hoàn tiền/);
  });

  it('shows the API error when the window already started', async () => {
    load([mk()]);
    vi.spyOn(bookingService, 'cancelBooking').mockRejectedValue(new Error('Đặt chỗ đã bắt đầu, không thể huỷ'));
    render(<BookingHistoryView onContinuePayment={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Huỷ vé RES-1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận huỷ vé' }));
    expect(await screen.findByText('Đặt chỗ đã bắt đầu, không thể huỷ')).toBeDefined();
    expect(screen.getByRole('dialog')).toBeDefined();
  });

  it('does not offer cancel within 15 minutes of the start (BE refuses it)', async () => {
    load([mk(at(10 * 60_000))]);
    render(<BookingHistoryView onContinuePayment={vi.fn()} />);
    await screen.findByText('RES-1');
    expect(screen.queryByRole('button', { name: 'Huỷ vé RES-1' })).toBeNull();
  });

  it('does not offer cancel once the booking has started', async () => {
    load([mk(at(-10 * 60_000))]);
    render(<BookingHistoryView onContinuePayment={vi.fn()} />);
    await screen.findByText('RES-1');
    expect(screen.queryByRole('button', { name: 'Huỷ vé RES-1' })).toBeNull();
  });
});
