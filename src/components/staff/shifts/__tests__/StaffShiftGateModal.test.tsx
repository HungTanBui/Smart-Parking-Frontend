import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StaffShiftGateModal from '../StaffShiftGateModal';
import { assignment } from './fixtures';

const renderModal = (props: Partial<React.ComponentProps<typeof StaffShiftGateModal>> = {}) =>
  render(
    <MemoryRouter>
      <StaffShiftGateModal
        loading={false}
        error={null}
        currentShift={null}
        todayShifts={[]}
        onRetry={vi.fn()}
        onStartCheckIn={vi.fn()}
        onDemoBypass={vi.fn()}
        onClose={vi.fn()}
        {...props}
      />
    </MemoryRouter>,
  );

describe('StaffShiftGateModal', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows loading state and the Demo bypass button', () => {
    const onDemoBypass = vi.fn();
    renderModal({ loading: true, onDemoBypass });

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Đang kiểm tra trạng thái ca làm hôm nay…')).toBeInTheDocument();
    expect(screen.getByText('DEMO')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Bỏ qua (Demo)' }));
    expect(onDemoBypass).toHaveBeenCalledTimes(1);
  });

  it('shows error state and triggers onRetry', () => {
    const onRetry = vi.fn();
    renderModal({ error: 'Mất kết nối máy chủ.', onRetry });

    expect(screen.getByRole('alert')).toHaveTextContent('Mất kết nối máy chủ.');
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: 'Check-in' })).toHaveAttribute('href', '/staff/shifts');
  });

  it('shows today open shift with late-check-in allowance and starts check-in', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-03T01:20:00Z')); // 08:20 VN (20 min late for 08:00-16:00)

    const shift = assignment({ phase: 'Open', attendance: null, shiftName: 'Ca sáng' });
    const onStartCheckIn = vi.fn();
    renderModal({ currentShift: shift, todayShifts: [shift], onStartCheckIn });

    expect(screen.getByRole('heading', { name: 'Chưa check-in vào ca làm' })).toBeInTheDocument();
    expect(screen.getByText('Ca sáng')).toBeInTheDocument();
    expect(screen.getByText('Bạn đang đến trễ 20 phút.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Check-in ngay' }));
    expect(onStartCheckIn).toHaveBeenCalledWith(shift);
    expect(screen.getByRole('link', { name: 'Trang ca làm' })).toHaveAttribute('href', '/staff/shifts');
  });

  it('shows upcoming shift today when check-in window has not opened yet', () => {
    const upcoming = assignment({ phase: 'Upcoming', attendance: null, shiftName: 'Ca chiều' });
    const onRetry = vi.fn();
    renderModal({ todayShifts: [upcoming], onRetry });

    expect(screen.getByRole('heading', { name: 'Chưa đến giờ check-in ca làm' })).toBeInTheDocument();
    expect(screen.getByText('Ca chiều')).toBeInTheDocument();
    expect(screen.getByText(/Mở chấm công từ 07:45/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('informs the staff when they have no shift today and offers Check-in link & Demo bypass', () => {
    const onDemoBypass = vi.fn();
    renderModal({ todayShifts: [], onDemoBypass });

    expect(screen.getByRole('heading', { name: 'Hôm nay bạn không có ca làm' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Check-in' })).toHaveAttribute('href', '/staff/shifts');
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ qua (Demo)' }));
    expect(onDemoBypass).toHaveBeenCalledTimes(1);
  });

  it('allows dismissing the modal via close button and Escape key', () => {
    const onClose = vi.fn();
    renderModal({ todayShifts: [], onClose });

    fireEvent.click(screen.getByRole('button', { name: 'Đóng thông báo' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
