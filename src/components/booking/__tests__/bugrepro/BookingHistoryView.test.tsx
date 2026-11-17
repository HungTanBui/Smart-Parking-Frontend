// BugRepro B-06 and A11Y-07 (history filters) for BookingHistoryView.
//   B-06   guest opening booking history gets an error toast instead of a sign-in prompt
//          -> BookingHistoryView.tsx:55-65 (loadData catch) (owner: Hau)
//   A11Y-07 status filter buttons do not expose their pressed state (aria-pressed)
//          -> BookingHistoryView.tsx:108-130 (owner: Hau)
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';
import BookingHistoryView from '../../BookingHistoryView';
import { bookingService } from '@/services/api/booking.service';
import { useUserStore } from '@/stores/useUserStore';

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() },
  Toaster: () => null,
}));

const renderView = () =>
  render(
    <MemoryRouter>
      <BookingHistoryView onContinuePayment={vi.fn()} />
    </MemoryRouter>
  );

beforeEach(() => {
  vi.restoreAllMocks();
  vi.mocked(toast.error).mockClear();
});

describe('[BugRepro][B-06] guest opening booking history', () => {
  it('shows a sign-in call-to-action and no error toast', async () => {
    useUserStore.setState({ isLoggedIn: false, role: 'guest' });
    vi.spyOn(bookingService, 'getMyBookings').mockRejectedValue(
      Object.assign(new Error('Unauthorized'), { status: 401 })
    );

    renderView();
    await act(async () => {});

    expect(toast.error, 'B-06: error toast shown to a guest').not.toHaveBeenCalled();
    const cta = [
      ...screen.queryAllByRole('link', { name: /đăng nhập/i }),
      ...screen.queryAllByRole('button', { name: /đăng nhập/i }),
    ];
    expect(cta.length, 'B-06: no sign-in call-to-action for a guest').toBeGreaterThan(0);
  });
});

describe('[BugRepro][A11Y-07] history status filters expose pressed state', () => {
  it('marks the active filter aria-pressed="true" and the others "false"', async () => {
    useUserStore.setState({ isLoggedIn: true, role: 'user' });
    vi.spyOn(bookingService, 'getMyBookings').mockResolvedValue({
      items: [],
      totalCount: 0,
      page: 1,
      pageSize: 10,
      totalPages: 1,
    } as never);

    renderView();
    await act(async () => {});

    expect(screen.getByRole('button', { name: 'Tất cả' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Đã hủy' })).toHaveAttribute('aria-pressed', 'false');
  });
});
