import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AdminHeader from '../AdminHeader';
import { useUserStore } from '@/stores/useUserStore';

describe('AdminHeader – payroll', () => {
  afterEach(() => useUserStore.getState().logout());

  it('links an admin to the payroll page and highlights it there', () => {
    useUserStore.getState().login({ name: 'Admin', role: 'admin' });
    render(
      <MemoryRouter initialEntries={['/admin/payroll']}>
        <AdminHeader />
      </MemoryRouter>
    );

    const link = screen.getByRole('link', { name: /Lương/ });
    expect(link).toHaveAttribute('href', '/admin/payroll');
    expect(link).toHaveAttribute('data-active', 'true');
    expect(screen.getByRole('link', { name: /Tài khoản/ })).not.toHaveAttribute('data-active');
  });
});
