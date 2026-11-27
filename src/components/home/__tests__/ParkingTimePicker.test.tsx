import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  ParkingTimePicker,
  initialWindow,
  rangeError,
  durationLabel,
  timeLabel,
  lotTimeQuery,
} from '../ParkingTimePicker';

describe('ParkingTimePicker & helpers', () => {
  const showModalMock = vi.fn(function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  });
  const closeMock = vi.fn(function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-05-15T08:05:00+07:00'));
    HTMLDialogElement.prototype.showModal = showModalMock;
    HTMLDialogElement.prototype.close = closeMock;
    showModalMock.mockClear();
    closeMock.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('computes initialWindow, rangeError, durationLabel, timeLabel, and lotTimeQuery accurately', () => {
    const win = initialWindow();
    expect(win.start).toBe('2026-05-15T08:15');
    expect(win.end).toBe('2026-05-15T11:15');
    expect(rangeError(win)).toBe('');

    // Invalid date strings
    expect(rangeError({ start: 'bad', end: '2026-05-15T11:15' })).toBe('Hãy chọn đủ ngày và giờ vào, ra.');
    // Past start time
    expect(rangeError({ start: '2026-05-15T07:00', end: '2026-05-15T11:15' })).toBe(
      'Giờ vào đã qua. Hãy chọn lại thời gian.'
    );
    // End <= start
    expect(rangeError({ start: '2026-05-15T09:00', end: '2026-05-15T09:00' })).toBe(
      'Giờ ra phải sau giờ vào.'
    );
    // Duration < 15 minutes
    expect(rangeError({ start: '2026-05-15T09:00', end: '2026-05-15T09:10' })).toBe(
      'Thời gian đỗ tối thiểu là 15 phút.'
    );

    // durationLabel branches
    expect(durationLabel({ start: 'bad', end: 'bad' })).toBe('');
    expect(durationLabel({ start: '2026-05-15T10:00', end: '2026-05-15T09:00' })).toBe('');
    expect(durationLabel({ start: '2026-05-15T09:00', end: '2026-05-15T11:00' })).toBe('2 giờ');
    expect(durationLabel({ start: '2026-05-15T09:00', end: '2026-05-15T09:45' })).toBe('45 phút');
    expect(durationLabel({ start: '2026-05-15T09:00', end: '2026-05-15T10:30' })).toBe('1 giờ 30 phút');

    // timeLabel branches (today vs future date)
    expect(timeLabel('2026-05-15T09:30')).toBe('Hôm nay, 09:30');
    expect(timeLabel('2026-05-18T14:00')).toBe('18/05, 14:00');

    // lotTimeQuery
    expect(lotTimeQuery({ start: '2026-05-15T09:00', end: '2026-05-15T12:00' })).toBe(
      'startDate=2026-05-15&startTime=09%3A00&endDate=2026-05-15&endTime=12%3A00'
    );
  });

  it('opens modal dialog, edits dates & time wheels via click/keyboard/scroll, validates, and applies or closes', () => {
    const onApply = vi.fn();
    const onClose = vi.fn();

    const { container, unmount } = render(
      <ParkingTimePicker
        value={{ start: '2026-05-15T09:00', end: '2026-05-15T11:00' }}
        onApply={onApply}
        onClose={onClose}
      />
    );

    expect(showModalMock).toHaveBeenCalledTimes(1);

    const startWheel = screen.getByRole('spinbutton', { name: 'Giờ vào' });
    const endWheel = screen.getByRole('spinbutton', { name: 'Giờ ra' });

    // Keyboard navigation on startWheel: ArrowDown, ArrowUp, PageDown, PageUp, Home, End, and ignored key
    fireEvent.keyDown(startWheel, { key: 'a' });
    fireEvent.keyDown(startWheel, { key: 'ArrowDown' }); // 09:00 -> 09:15
    expect(startWheel).toHaveAttribute('aria-valuetext', '09:15');
    fireEvent.keyDown(startWheel, { key: 'ArrowUp' }); // 09:15 -> 09:00
    expect(startWheel).toHaveAttribute('aria-valuetext', '09:00');
    fireEvent.keyDown(startWheel, { key: 'PageDown' }); // 09:00 -> 10:00
    expect(startWheel).toHaveAttribute('aria-valuetext', '10:00');
    fireEvent.keyDown(startWheel, { key: 'PageUp' }); // 10:00 -> 09:00
    expect(startWheel).toHaveAttribute('aria-valuetext', '09:00');

    // Home sets 00:00 on today -> triggers past-time validation error and disables Apply
    fireEvent.keyDown(startWheel, { key: 'Home' });
    expect(startWheel).toHaveAttribute('aria-valuetext', '00:00');
    expect(screen.getByText('Giờ vào đã qua. Hãy chọn lại thời gian.')).toBeInTheDocument();
    const applyBtn = screen.getByRole('button', { name: /Áp dụng thời gian/i });
    expect(applyBtn).toBeDisabled();

    // End key on endWheel -> 23:45
    fireEvent.keyDown(endWheel, { key: 'End' });
    expect(endWheel).toHaveAttribute('aria-valuetext', '23:45');

    // Change start date input to tomorrow & click an option in startWheel
    fireEvent.change(screen.getByLabelText('Ngày vào'), { target: { value: '2026-05-16' } });
    fireEvent.change(screen.getByLabelText('Ngày ra'), { target: { value: '2026-05-16' } });

    // Click already-selected option (no-op) then a new option
    const options = startWheel.querySelectorAll('div');
    fireEvent.click(options[0]); // already 00:00
    fireEvent.click(options[40]); // 10:00
    expect(startWheel).toHaveAttribute('aria-valuetext', '10:00');

    // Scroll handling: rowHeight === 0 (no-op), then rowHeight = 20
    fireEvent.scroll(endWheel);
    Object.defineProperty(endWheel.firstElementChild!, 'clientHeight', {
      configurable: true,
      value: 20,
    });
    endWheel.scrollTop = 48 * 20; // index 48 -> 12:00
    fireEvent.scroll(endWheel);
    expect(endWheel).toHaveAttribute('aria-valuetext', '12:00');
    // Duplicate scroll at same index -> early return
    fireEvent.scroll(endWheel);

    expect(applyBtn).not.toBeDisabled();
    fireEvent.click(applyBtn);
    expect(onApply).toHaveBeenCalledWith({
      start: '2026-05-16T10:00',
      end: '2026-05-16T12:00',
    });

    // Close triggers: inner click does not close, dialog backdrop click closes, cancel event closes, X button closes
    const dialogEl = container.querySelector('dialog')!;
    fireEvent.click(screen.getByText('Thời gian đỗ xe'));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(dialogEl);
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent(dialogEl, new Event('cancel', { bubbles: false, cancelable: true }));
    expect(onClose).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onClose).toHaveBeenCalledTimes(3);

    unmount();
    expect(closeMock).toHaveBeenCalledTimes(1);
  });
});
