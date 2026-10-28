import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

const vneidMock = vi.hoisted(() => ({ enabled: true, startVneid: vi.fn() }));
const toastMock = vi.hoisted(() => ({ success: vi.fn() }));

vi.mock('sonner', () => ({ toast: toastMock }));

vi.mock('@/services/auth/vneid', () => ({
  get isVneidEnabled() {
    return vneidMock.enabled;
  },
  startVneid: vneidMock.startVneid,
}));

import { VneidSignInButton } from '../VneidSignInButton';
import { VneidIdentityCard } from '../VneidIdentityCard';

describe('VneidSignInButton', () => {
  beforeEach(() => {
    vneidMock.enabled = true;
    vneidMock.startVneid.mockReset();
  });

  it('renders nothing when VNeID is not configured', () => {
    vneidMock.enabled = false;
    const { container } = render(<VneidSignInButton />);
    expect(container).toBeEmptyDOMElement();
  });

  it('starts the VNeID login and disables itself while redirecting', async () => {
    // Arrange
    vneidMock.startVneid.mockReturnValue(new Promise(() => {}));
    render(<VneidSignInButton />);

    // Act
    fireEvent.click(screen.getByRole('button', { name: /Đăng nhập bằng VNeID/ }));

    // Assert
    expect(vneidMock.startVneid).toHaveBeenCalledWith('login');
    await waitFor(() => expect(screen.getByRole('button')).toBeDisabled());
  });

  it('reports an error and re-enables when the redirect cannot start', async () => {
    // Arrange
    vneidMock.startVneid.mockRejectedValue(new Error('no crypto'));
    const onError = vi.fn();
    render(<VneidSignInButton purpose="link" label="Liên kết VNeID" onError={onError} />);

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Liên kết VNeID' }));

    // Assert
    await waitFor(() => expect(onError).toHaveBeenCalledWith('Không thể mở trang VNeID. Vui lòng thử lại.'));
    expect(vneidMock.startVneid).toHaveBeenCalledWith('link');
    expect(screen.getByRole('button')).toBeEnabled();
  });
});

describe('VneidIdentityCard', () => {
  beforeEach(() => {
    vneidMock.enabled = true;
    vneidMock.startVneid.mockReset();
    toastMock.success.mockReset();
  });

  it('shows the verified badge and a success toast right after linking', () => {
    render(<VneidIdentityCard verified justLinked />);
    expect(screen.getByText('Đã định danh VNeID')).toBeInTheDocument();
    expect(toastMock.success).toHaveBeenCalledWith('Đã liên kết VNeID với tài khoản.', { id: 'vneid-linked' });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows no toast on a normal visit to a verified profile', () => {
    render(<VneidIdentityCard verified />);
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it('offers to link VNeID when not verified', async () => {
    // Arrange
    vneidMock.startVneid.mockRejectedValue(new Error('x'));
    render(<VneidIdentityCard verified={false} />);

    // Act
    fireEvent.click(screen.getByRole('button', { name: 'Liên kết VNeID' }));

    // Assert
    expect(vneidMock.startVneid).toHaveBeenCalledWith('link');
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể mở trang VNeID');
  });

  it('is hidden when not verified and VNeID is not configured', () => {
    vneidMock.enabled = false;
    const { container } = render(<VneidIdentityCard verified={false} />);
    expect(container).toBeEmptyDOMElement();
  });
});
