import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { EndTimeQuickPicks } from '../EndTimeQuickPicks';
import { addMinutesLocal, formatBookedInterval, MAX_HOURLY_BOOKING_MINUTES } from '@/utils/bookingDuration';

describe('addMinutesLocal', () => {
  it('rolls over midnight, month end and a full week', () => {
    expect(addMinutesLocal('2026-11-23', '23:30', 60)).toEqual({ date: '2026-11-24', time: '00:30' });
    expect(addMinutesLocal('2026-11-30', '10:00', 24 * 60)).toEqual({ date: '2026-12-01', time: '10:00' });
    expect(addMinutesLocal('2026-11-23', '10:00', MAX_HOURLY_BOOKING_MINUTES)).toEqual({ date: '2026-11-30', time: '10:00' });
  });
});

describe('EndTimeQuickPicks', () => {
  const base = { startDate: '2026-11-23', startTime: '10:00', endDate: '2026-11-23', endTime: '13:00' };

  it('renders six labelled buttons inside a named group', () => {
    render(<EndTimeQuickPicks {...base} onPick={vi.fn()} />);
    const group = screen.getByRole('group', { name: /Chọn nhanh thời gian gửi xe/ });
    expect(group).toBeInTheDocument();
    for (const label of ['+1 giờ', '+2 giờ', '+4 giờ', '+8 giờ', '+1 ngày', '+1 tuần']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
  });

  it('sets the end date and time from the start time', () => {
    const onPick = vi.fn();
    render(<EndTimeQuickPicks {...base} onPick={onPick} />);
    fireEvent.click(screen.getByRole('button', { name: '+8 giờ' }));
    expect(onPick).toHaveBeenLastCalledWith('2026-11-23', '18:00');
    fireEvent.click(screen.getByRole('button', { name: '+1 tuần' }));
    expect(onPick).toHaveBeenLastCalledWith('2026-11-30', '10:00');
  });

  it('marks only the pick that matches the current duration as pressed', () => {
    render(<EndTimeQuickPicks {...base} endTime="12:00" onPick={vi.fn()} />);
    expect(screen.getByRole('button', { name: '+2 giờ' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '+1 giờ' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('presses nothing for a duration that is not a preset', () => {
    render(<EndTimeQuickPicks {...base} onPick={vi.fn()} />);
    expect(screen.queryAllByRole('button', { pressed: true })).toHaveLength(0);
  });

  it('does not fire when disabled', () => {
    const onPick = vi.fn();
    render(<EndTimeQuickPicks {...base} onPick={onPick} disabled />);
    fireEvent.click(screen.getByRole('button', { name: '+1 giờ' }));
    expect(onPick).not.toHaveBeenCalled();
  });
});

describe('formatBookedInterval', () => {
  const base = { slotCode: 'B02', normalizedSlotCode: 'B02', startTime: '', endTime: '' };

  it('shows only times within one day and adds dates across days', () => {
    expect(formatBookedInterval({ ...base, startDate: '2026-11-23', startTimeLocal: '09:00', endDate: '2026-11-23', endTimeLocal: '12:00' }))
      .toBe('09:00 – 12:00');
    expect(formatBookedInterval({ ...base, startDate: '2026-11-23', startTimeLocal: '11:00', endDate: '2026-11-30', endTimeLocal: '11:00' }))
      .toBe('23/11 11:00 – 30/11 11:00');
  });
});
