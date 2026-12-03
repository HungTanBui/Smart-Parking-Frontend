import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { LostTicketDocumentsSection } from '../LostTicketDocumentsSection';
import {
  checkinService,
  type LostTicketDocumentItem,
} from '@/services/api/checkin.service';
import { ApiError } from '@/services/api/apiClient';

const makeDoc = (overrides: Partial<LostTicketDocumentItem> = {}): LostTicketDocumentItem => ({
  id: 'doc-1',
  contentType: 'image/jpeg',
  sizeBytes: 2048,
  uploadedByUserId: 'staff-1',
  uploadedAtUtc: '2026-11-29T02:00:00Z',
  expiresAtUtc: '2026-12-29T02:00:00Z',
  isAvailable: true,
  ...overrides,
});

describe('LostTicketDocumentsSection', () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  let urlCounter = 0;

  beforeEach(() => {
    urlCounter = 0;
    vi.restoreAllMocks();
    URL.createObjectURL = vi.fn(() => `blob:lost-doc-${++urlCounter}`);
    URL.revokeObjectURL = vi.fn();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it('renders nothing when the session has no lost-ticket documents', async () => {
    vi.spyOn(checkinService, 'getLostTicketDocuments').mockResolvedValueOnce([]);
    const blobSpy = vi.spyOn(checkinService, 'getLostTicketDocumentBlob');

    const { container } = render(<LostTicketDocumentsSection sessionId="sess-empty" />);

    await waitFor(() => {
      expect(container).toBeEmptyDOMElement();
    });
    expect(blobSpy).not.toHaveBeenCalled();
  });

  it('shows thumbnails for available photos, formats the earliest expiry date, opens larger preview, and revokes URLs on unmount', async () => {
    const docs = [
      makeDoc({ id: 'doc-late', expiresAtUtc: '2026-12-30T03:00:00Z', isAvailable: true }),
      makeDoc({ id: 'doc-early', expiresAtUtc: '2026-12-25T03:00:00Z', isAvailable: true }),
    ];
    vi.spyOn(checkinService, 'getLostTicketDocuments').mockResolvedValueOnce(docs);
    const blobSpy = vi
      .spyOn(checkinService, 'getLostTicketDocumentBlob')
      .mockResolvedValueOnce(new Blob(['a'], { type: 'image/jpeg' }))
      .mockResolvedValueOnce(new Blob(['b'], { type: 'image/png' }));

    const { unmount } = render(<LostTicketDocumentsSection sessionId="sess-1" />);

    const img1 = await screen.findByAltText('Ảnh giấy tờ mất vé 1');
    const img2 = await screen.findByAltText('Ảnh giấy tờ mất vé 2');
    expect(img1).toHaveAttribute('src', 'blob:lost-doc-1');
    expect(img2).toHaveAttribute('src', 'blob:lost-doc-2');
    expect(blobSpy).toHaveBeenCalledWith('sess-1', 'doc-late');
    expect(blobSpy).toHaveBeenCalledWith('sess-1', 'doc-early');
    expect(
      screen.getByText('Ảnh tự xoá sau 30 ngày (hết hạn 25/12/2026)')
    ).toBeInTheDocument();
    expect(screen.queryByText('Ảnh đã hết hạn và bị xoá.')).not.toBeInTheDocument();

    // Open standalone preview overlay and close it via button and backdrop
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to Ảnh giấy tờ mất vé 1' }));
    const closePreviewBtn = screen.getByRole('button', { name: 'Đóng xem ảnh giấy tờ' });
    expect(closePreviewBtn).toBeInTheDocument();
    fireEvent.click(closePreviewBtn);
    expect(screen.queryByRole('button', { name: 'Đóng xem ảnh giấy tờ' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Phóng to Ảnh giấy tờ mất vé 2' }));
    const previewTitle = screen.getByText('Ảnh giấy tờ mất vé 2');
    fireEvent.click(previewTitle);
    expect(screen.getByText('Ảnh giấy tờ mất vé 2')).toBeInTheDocument();
    const backdrop = previewTitle.closest('.fixed.inset-0')!;
    fireEvent.click(backdrop);
    expect(screen.queryByRole('button', { name: 'Đóng xem ảnh giấy tờ' })).not.toBeInTheDocument();

    // Neither localStorage nor sessionStorage is touched
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);

    unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:lost-doc-1');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:lost-doc-2');
  });

  it('delegates thumbnail preview to onPreviewImage when provided and revokes URLs when session changes', async () => {
    const onPreviewImage = vi.fn();
    vi.spyOn(checkinService, 'getLostTicketDocuments')
      .mockResolvedValueOnce([makeDoc({ id: 'doc-a' })])
      .mockResolvedValueOnce([]);
    vi.spyOn(checkinService, 'getLostTicketDocumentBlob').mockResolvedValueOnce(
      new Blob(['a'], { type: 'image/jpeg' })
    );

    const { rerender } = render(
      <LostTicketDocumentsSection sessionId="sess-1" onPreviewImage={onPreviewImage} />
    );

    await screen.findByAltText('Ảnh giấy tờ mất vé 1');
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to Ảnh giấy tờ mất vé 1' }));
    expect(onPreviewImage).toHaveBeenCalledWith({
      src: 'blob:lost-doc-1',
      title: 'Ảnh giấy tờ mất vé 1',
    });

    rerender(<LostTicketDocumentsSection sessionId="sess-2" onPreviewImage={onPreviewImage} />);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:lost-doc-1');
  });

  it('shows a single expired notice for unavailable documents without fetching their blobs', async () => {
    vi.spyOn(checkinService, 'getLostTicketDocuments').mockResolvedValueOnce([
      makeDoc({ id: 'exp-1', isAvailable: false }),
      makeDoc({ id: 'exp-2', isAvailable: false }),
    ]);
    const blobSpy = vi.spyOn(checkinService, 'getLostTicketDocumentBlob');

    render(<LostTicketDocumentsSection sessionId="sess-expired" />);

    expect(await screen.findByText('Ảnh đã hết hạn và bị xoá.')).toBeInTheDocument();
    expect(screen.getAllByText('Ảnh đã hết hạn và bị xoá.')).toHaveLength(1);
    expect(screen.queryByText(/Ảnh tự xoá sau 30 ngày/)).not.toBeInTheDocument();
    expect(blobSpy).not.toHaveBeenCalled();
  });

  it('shows an inline error when listing fails and allows retrying', async () => {
    const listSpy = vi
      .spyOn(checkinService, 'getLostTicketDocuments')
      .mockRejectedValueOnce(new ApiError('Không tải được danh sách tài liệu.', 500))
      .mockResolvedValueOnce([makeDoc({ id: 'doc-retry' })]);
    vi.spyOn(checkinService, 'getLostTicketDocumentBlob').mockResolvedValueOnce(
      new Blob(['ok'], { type: 'image/jpeg' })
    );

    render(<LostTicketDocumentsSection sessionId="sess-err" />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Không tải được danh sách tài liệu.');

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByAltText('Ảnh giấy tờ mất vé 1')).toHaveAttribute(
      'src',
      'blob:lost-doc-1'
    );
    expect(listSpy).toHaveBeenCalledTimes(2);
  });

  it('hides the section cleanly when the lost-ticket documents endpoint returns 404', async () => {
    vi.spyOn(checkinService, 'getLostTicketDocuments').mockRejectedValueOnce(
      new ApiError('Lỗi máy chủ (404)', 404)
    );

    const { container } = render(<LostTicketDocumentsSection sessionId="sess-404" />);

    await waitFor(() => {
      expect(container).toBeEmptyDOMElement();
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows an inline error card when one image fails to download while keeping others visible', async () => {
    vi.spyOn(checkinService, 'getLostTicketDocuments').mockResolvedValueOnce([
      makeDoc({ id: 'doc-ok' }),
      makeDoc({ id: 'doc-fail' }),
    ]);
    vi.spyOn(checkinService, 'getLostTicketDocumentBlob')
      .mockResolvedValueOnce(new Blob(['ok'], { type: 'image/jpeg' }))
      .mockRejectedValueOnce(new ApiError('Ảnh bị lỗi.', 500));

    render(<LostTicketDocumentsSection sessionId="sess-partial" />);

    expect(await screen.findByAltText('Ảnh giấy tờ mất vé 1')).toHaveAttribute(
      'src',
      'blob:lost-doc-1'
    );
    expect(await screen.findByText('Ảnh bị lỗi.')).toBeInTheDocument();
  });

  it('does not create object URLs when a blob request resolves after unmount', async () => {
    let resolveBlob!: (blob: Blob) => void;
    vi.spyOn(checkinService, 'getLostTicketDocuments').mockResolvedValueOnce([
      makeDoc({ id: 'doc-slow' }),
    ]);
    vi.spyOn(checkinService, 'getLostTicketDocumentBlob').mockReturnValueOnce(
      new Promise<Blob>((resolve) => {
        resolveBlob = resolve;
      })
    );

    const { unmount } = render(<LostTicketDocumentsSection sessionId="sess-slow" />);

    await waitFor(() => {
      expect(screen.getByText('Đang tải ảnh...')).toBeInTheDocument();
    });

    unmount();

    await act(async () => {
      resolveBlob(new Blob(['late'], { type: 'image/jpeg' }));
    });
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });
});
