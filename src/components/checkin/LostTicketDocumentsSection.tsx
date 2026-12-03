import React, { useEffect, useState } from 'react';
import { AlertCircle, Clock, FileImage, RefreshCw, X, ZoomIn } from 'lucide-react';
import { ApiError } from '@/services/api/apiClient';
import {
  checkinService,
  type LostTicketDocumentItem,
} from '@/services/api/checkin.service';
import { formatVnDate } from '@/utils/dateTime';

export interface LostTicketDocumentsSectionProps {
  sessionId: string;
  onPreviewImage?: (image: { src: string; title: string }) => void;
}

type FetchState =
  | { key: string; status: 'loaded'; documents: LostTicketDocumentItem[] }
  | { key: string; status: 'error'; error: string };

type ThumbnailEntry =
  | { status: 'loaded'; url: string }
  | { status: 'error'; error: string };

type ThumbnailMapState = {
  key: string;
  entries: Record<string, ThumbnailEntry>;
};

type PreviewState = {
  key: string;
  src: string;
  title: string;
};

function findEarliestExpiresAtUtc(docs: LostTicketDocumentItem[]): string | null {
  let earliestMs = Number.POSITIVE_INFINITY;
  let earliestRaw: string | null = null;
  for (const doc of docs) {
    if (!doc.expiresAtUtc) continue;
    const ms = Date.parse(doc.expiresAtUtc);
    if (!Number.isNaN(ms) && ms < earliestMs) {
      earliestMs = ms;
      earliestRaw = doc.expiresAtUtc;
    }
  }
  return earliestRaw;
}

export const LostTicketDocumentsSection: React.FC<LostTicketDocumentsSectionProps> = ({
  sessionId,
  onPreviewImage,
}) => {
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = `${sessionId}:${reloadKey}`;
  const [fetchState, setFetchState] = useState<FetchState | null>(null);
  const [thumbState, setThumbState] = useState<ThumbnailMapState | null>(null);
  const [localPreview, setLocalPreview] = useState<PreviewState | null>(null);

  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];

    const revokeAll = () => {
      for (const url of createdUrls) {
        URL.revokeObjectURL(url);
      }
      createdUrls.length = 0;
    };

    checkinService
      .getLostTicketDocuments(sessionId)
      .then((docs) => {
        if (cancelled) return;
        setFetchState({ key: requestKey, status: 'loaded', documents: docs });

        const available = docs.filter((doc) => doc.isAvailable);
        for (const doc of available) {
          checkinService
            .getLostTicketDocumentBlob(sessionId, doc.id)
            .then((blob) => {
              if (cancelled) return;
              const objectUrl = URL.createObjectURL(blob);
              createdUrls.push(objectUrl);
              setThumbState((prev) => ({
                key: requestKey,
                entries: {
                  ...(prev?.key === requestKey ? prev.entries : {}),
                  [doc.id]: { status: 'loaded', url: objectUrl },
                },
              }));
            })
            .catch((err: unknown) => {
              if (cancelled) return;
              const message =
                err instanceof Error && err.message
                  ? err.message
                  : 'Không tải được ảnh giấy tờ.';
              setThumbState((prev) => ({
                key: requestKey,
                entries: {
                  ...(prev?.key === requestKey ? prev.entries : {}),
                  [doc.id]: { status: 'error', error: message },
                },
              }));
            });
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) {
          setFetchState({ key: requestKey, status: 'loaded', documents: [] });
          return;
        }
        setFetchState({
          key: requestKey,
          status: 'error',
          error:
            err instanceof Error && err.message
              ? err.message
              : 'Không thể tải danh sách ảnh giấy tờ mất vé.',
        });
      });

    return () => {
      cancelled = true;
      revokeAll();
    };
  }, [sessionId, requestKey]);

  const currentFetch = fetchState?.key === requestKey ? fetchState : null;
  const isLoadingList = !currentFetch;
  const listError = currentFetch?.status === 'error' ? currentFetch.error : null;
  const documents = currentFetch?.status === 'loaded' ? currentFetch.documents : [];
  const thumbnails = thumbState?.key === requestKey ? thumbState.entries : {};
  const activePreview = localPreview?.key === requestKey ? localPreview : null;

  if (!isLoadingList && !listError && documents.length === 0) {
    return null;
  }

  const availableDocs = documents.filter((doc) => doc.isAvailable);
  const hasUnavailable = documents.some((doc) => !doc.isAvailable);
  const earliestExpiresAtUtc = findEarliestExpiresAtUtc(availableDocs);

  const handleOpenPreview = (src: string, title: string) => {
    if (onPreviewImage) {
      onPreviewImage({ src, title });
    } else {
      setLocalPreview({ key: requestKey, src, title });
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        Ảnh giấy tờ mất vé
      </h3>

      <div className="p-3.5 sm:p-4 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-[var(--text-main)] flex flex-col gap-3 shadow-xs">
        {isLoadingList ? (
          <div role="status" className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <RefreshCw className="size-3.5 animate-spin shrink-0" aria-hidden="true" />
            <span>Đang tải ảnh giấy tờ mất vé...</span>
          </div>
        ) : listError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--danger-text)]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              <span>{listError}</span>
            </span>
            <button
              type="button"
              onClick={() => setReloadKey((prev) => prev + 1)}
              className="px-2.5 py-1 rounded-md border border-[var(--border-main)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] text-xs font-semibold transition-colors cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        ) : (
          <>
            {availableDocs.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {availableDocs.map((doc, index) => {
                    const thumb = thumbnails[doc.id];
                    const title = `Ảnh giấy tờ mất vé ${index + 1}`;

                    if (!thumb) {
                      return (
                        <div
                          key={doc.id}
                          role="status"
                          className="aspect-[4/3] w-full rounded-md border border-[var(--border-main)] bg-[var(--bg-page)] flex flex-col items-center justify-center gap-1 text-xs text-[var(--text-muted)]"
                        >
                          <RefreshCw className="size-4 animate-spin" aria-hidden="true" />
                          <span>Đang tải ảnh...</span>
                        </div>
                      );
                    }

                    if (thumb.status === 'error') {
                      return (
                        <div
                          key={doc.id}
                          role="alert"
                          className="aspect-[4/3] w-full rounded-md border border-[var(--status-error-border)] bg-[var(--status-error-bg)] flex flex-col items-center justify-center gap-1 px-2 text-center text-[11px] text-[var(--danger-text)]"
                        >
                          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                          <span>{thumb.error}</span>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => handleOpenPreview(thumb.url, title)}
                        aria-label={`Phóng to ${title}`}
                        className="relative aspect-[4/3] w-full rounded-md border border-[var(--border-main)] bg-[var(--bg-page)] overflow-hidden cursor-zoom-in group/doc focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                      >
                        <img
                          src={thumb.url}
                          alt={title}
                          className="w-full h-full object-cover group-hover/doc:scale-105 transition-transform duration-200"
                        />
                        <span className="absolute inset-0 bg-black/0 group-hover/doc:bg-black/25 flex items-center justify-center opacity-0 group-hover/doc:opacity-100 transition-all pointer-events-none">
                          <span className="px-2.5 py-1 rounded-full bg-black/70 text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow-md">
                            <ZoomIn className="size-3" aria-hidden="true" /> Phóng to
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {earliestExpiresAtUtc && (
                  <p className="text-xs text-[var(--text-muted)] inline-flex items-center gap-1.5">
                    <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Ảnh tự xoá sau 30 ngày (hết hạn {formatVnDate(earliestExpiresAtUtc)})
                    </span>
                  </p>
                )}
              </div>
            )}

            {hasUnavailable && (
              <p className="text-xs text-[var(--text-muted)] inline-flex items-center gap-1.5">
                <FileImage className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Ảnh đã hết hạn và bị xoá.</span>
              </p>
            )}
          </>
        )}
      </div>

      {!onPreviewImage && activePreview && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
          onClick={() => setLocalPreview(null)}
        >
          <div
            className="relative max-w-4xl max-h-[92vh] w-full bg-[var(--bg-surface)] rounded-2xl overflow-hidden border border-[var(--border-main)] shadow-2xl p-3 sm:p-4 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--border-main)] shrink-0">
              <span className="text-sm sm:text-base font-bold text-[var(--text-main)] flex items-center gap-2">
                <ZoomIn className="size-4 text-[var(--primary)]" aria-hidden="true" />
                {activePreview.title}
              </span>
              <button
                type="button"
                onClick={() => setLocalPreview(null)}
                className="p-1.5 rounded-xl bg-[var(--bg-surface-2)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-main)] border border-[var(--border-main)] transition-colors cursor-pointer"
                aria-label="Đóng xem ảnh giấy tờ"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 min-h-0 flex items-center justify-center bg-black/10 rounded-xl p-2 overflow-hidden">
              <img
                src={activePreview.src}
                alt={activePreview.title}
                className="max-w-full max-h-[78vh] object-contain rounded-lg shadow-sm"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LostTicketDocumentsSection;
