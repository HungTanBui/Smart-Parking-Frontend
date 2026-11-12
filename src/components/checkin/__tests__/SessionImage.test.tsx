import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { SessionImage } from '../SessionImage';
import { ApiError, sessionApiClient } from '@/services/api/apiClient';

const SRC = 'http://h/api/v1/sessions/abc/images/entry-full';

describe('SessionImage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    URL.createObjectURL = vi.fn(() => 'blob:session-img');
    URL.revokeObjectURL = vi.fn();
  });

  it('loads protected images through the session API client as a blob and revokes it on unmount', async () => {
    const get = vi.spyOn(sessionApiClient, 'get').mockResolvedValue({ success: true, message: 'OK', data: new Blob(['x']) });
    const { unmount } = render(<SessionImage alt="xe" src={SRC} />);

    expect(screen.getByRole('status', { name: 'Đang tải ảnh' })).toBeTruthy();
    await waitFor(() => expect(screen.getByAltText('xe').getAttribute('src')).toBe('blob:session-img'));
    expect(get).toHaveBeenCalledWith(SRC, { responseType: 'blob' });
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:session-img');
  });

  it('calls onError so the caller fallback shows when the image cannot be loaded', async () => {
    vi.spyOn(sessionApiClient, 'get').mockRejectedValue(new ApiError('Unauthorized', 401));
    const onError = vi.fn();
    render(<SessionImage alt="xe" src={SRC} onError={onError} />);

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('img', { name: 'xe' }).textContent).toBe('Không tải được ảnh');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('passes local blob/data sources through untouched', () => {
    const get = vi.spyOn(sessionApiClient, 'get');
    render(<SessionImage alt="local" src="blob:local" />);
    expect(screen.getByAltText('local').getAttribute('src')).toBe('blob:local');
    expect(get).not.toHaveBeenCalled();
  });
});
