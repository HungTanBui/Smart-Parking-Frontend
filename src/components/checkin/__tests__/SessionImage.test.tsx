import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { SessionImage } from '../SessionImage';

describe('SessionImage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.setItem('spacein_access_token', 'tok');
    URL.createObjectURL = vi.fn(() => 'blob:session-img');
    URL.revokeObjectURL = vi.fn();
  });

  it('fetches protected session images with the token and shows a blob URL', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['x']) });
    vi.stubGlobal('fetch', fetchMock);
    const { unmount } = render(<SessionImage alt="xe" src="http://h/api/v1/sessions/abc/images/entry-full" />);
    await waitFor(() => expect(screen.getByAltText('xe').getAttribute('src')).toBe('blob:session-img'));
    expect((fetchMock.mock.calls[0][1] as RequestInit).headers).toEqual({ Authorization: 'Bearer tok' });
    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:session-img');
  });

  it('passes local blob/data sources through untouched', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<SessionImage alt="local" src="blob:local" />);
    expect(screen.getByAltText('local').getAttribute('src')).toBe('blob:local');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
