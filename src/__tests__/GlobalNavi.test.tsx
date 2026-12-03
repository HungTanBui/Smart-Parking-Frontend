import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { GlobalNavi } from '@/App';
import { useUserStore } from '@/stores/useUserStore';

vi.mock('@/components/landing/NaviChatbot', () => ({
  default: ({ launcherLifted, forceLightTheme }: { launcherLifted?: boolean; forceLightTheme?: boolean }) => (
    <div data-testid="navi" data-lifted={String(!!launcherLifted)} data-force-light={String(!!forceLightTheme)} />
  ),
}));

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <GlobalNavi />
    </MemoryRouter>
  );

describe('GlobalNavi', () => {
  beforeEach(() => {
    useUserStore.getState().logout();
  });

  it.each(['/', '/login', '/find', '/lots', '/booking', '/history', '/profile', '/vehicles', '/lots/abc/map'])(
    'shows Navi to guests on %s',
    (path) => {
      renderAt(path);
      expect(screen.getByTestId('navi')).toHaveAttribute('data-lifted', 'false');
    }
  );

  it('lifts the launcher above the lot map legend', () => {
    renderAt('/lots/abc');
    expect(screen.getByTestId('navi')).toHaveAttribute('data-lifted', 'true');
  });

  it.each(['/admin', '/admin/users', '/manager/pricing', '/check-in-out', '/staff/history'])(
    'hides Navi on management page %s',
    (path) => {
      renderAt(path);
      expect(screen.queryByTestId('navi')).not.toBeInTheDocument();
    }
  );

  it.each(['admin', 'manager', 'staff'] as const)('hides Navi for %s accounts on any page', (role) => {
    useUserStore.setState({ isLoggedIn: true, role, accessToken: null });
    renderAt('/history');
    expect(screen.queryByTestId('navi')).not.toBeInTheDocument();
  });

  it('shows Navi to a signed-in customer', () => {
    useUserStore.setState({ isLoggedIn: true, role: 'customer', accessToken: null });
    renderAt('/history');
    expect(screen.getByTestId('navi')).toBeInTheDocument();
  });

  it('forces light theme only on the public LandingPage', () => {
    renderAt('/');
    expect(screen.getByTestId('navi')).toHaveAttribute('data-force-light', 'true');

    useUserStore.setState({ isLoggedIn: true, role: 'user', accessToken: null });
    renderAt('/');
    expect(screen.getAllByTestId('navi')[1]).toHaveAttribute('data-force-light', 'false');

    renderAt('/landing');
    expect(screen.getAllByTestId('navi')[2]).toHaveAttribute('data-force-light', 'true');

    useUserStore.getState().logout();
    renderAt('/find');
    expect(screen.getAllByTestId('navi')[3]).toHaveAttribute('data-force-light', 'false');
  });
});
