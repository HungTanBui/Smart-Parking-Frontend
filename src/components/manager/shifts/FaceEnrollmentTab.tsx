import React, { useState } from 'react';
import { Check, RefreshCw, ScanFace, X } from 'lucide-react';
import { Field, Notice, Pagination, PrimaryButton, SecondaryButton, TextArea } from '@/components/admin/AdminUi';
import { useApiQuery } from '@/components/admin/adminHelpers';
import ManagerDialog from '@/components/manager/ManagerDialog';
import { errorText, NOTE_MAX } from '@/components/manager/staffFormat';
import { formatDateTime } from '@/components/manager/shifts/shiftFormat';
import type { FaceEnrollmentInfo } from '@/domain/entities/shift.entity';
import { ShiftService } from '@/services/api/shift.service';
import { useFitRows } from '@/components/manager/shifts/useFitRows';

const fetchEnrollments = (lotId: string, page: number, pageSize: number) =>
  ShiftService.getFaceEnrollments(lotId, 'PendingApproval', page, pageSize);

type RejectTarget = FaceEnrollmentInfo;

interface FaceEnrollmentTabProps {
  lotId: string;
  version: number;
  onChanged: (message: string) => void;
}

/** Tab "Duyệt khuôn mặt": hồ sơ đăng ký khuôn mặt đang chờ của nhân viên trực bãi, kèm ảnh. */
export const FaceEnrollmentTab: React.FC<FaceEnrollmentTabProps> = ({ lotId, version, onChanged }) => {
  const [localVersion, setLocalVersion] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<RejectTarget | null>(null);
  const [page, setPage] = useState(1);
  const columns = typeof window !== 'undefined' && window.innerWidth >= 1024 ? 2 : 1;
  const fit = useFitRows<HTMLUListElement>({ rowSelector: 'li', fallbackRow: 220, reserve: 110, min: 1, perRow: columns });
  const query = useApiQuery([lotId, page, fit.count], fetchEnrollments, version + localVersion, 'Không tải được danh sách đăng ký khuôn mặt.');
  const enrollments = query.data?.items ?? [];
  const reload = () => setLocalVersion((v) => v + 1);

  const approve = async (enrollment: FaceEnrollmentInfo) => {
    const name = enrollment.staffName ?? 'Không rõ tên';
    setBusyId(enrollment.id);
    setError(null);
    try {
      await ShiftService.approveFaceEnrollment(lotId, enrollment.id);
      onChanged(`Đã duyệt khuôn mặt của ${name}.`);
      reload();
    } catch (err) {
      setError(errorText(err, 'Không duyệt được đăng ký khuôn mặt. Vui lòng thử lại.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="flex flex-col gap-4" aria-label="Duyệt khuôn mặt">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--text-muted)]">
          Ảnh đăng ký chỉ hiển thị khi chờ duyệt và bị xoá sau khi duyệt hoặc từ chối.
        </p>
        <SecondaryButton onClick={reload} disabled={query.loading}>
          <RefreshCw size={15} className={query.loading ? 'animate-spin' : ''} aria-hidden="true" />
          Làm mới
        </SecondaryButton>
      </div>

      {query.error && (
        <div className="flex flex-wrap items-center gap-2">
          <Notice type="error" text={query.error} />
          <SecondaryButton onClick={reload}>Thử lại</SecondaryButton>
        </div>
      )}
      {error && <Notice type="error" text={error} onClose={() => setError(null)} />}

      {!query.data && !query.error ? (
        <div className="p-12 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center gap-3">
          <RefreshCw size={22} className="animate-spin text-[var(--primary)]" aria-hidden="true" />
          <span className="text-xs text-[var(--text-muted)]">Đang tải hồ sơ khuôn mặt...</span>
        </div>
      ) : enrollments.length === 0 ? (
        <div className="p-12 rounded-2xl border border-dashed border-[var(--border-main)] bg-[var(--bg-surface)] text-center flex flex-col items-center gap-2 text-[var(--text-muted)]">
          <ScanFace size={30} className="opacity-40" aria-hidden="true" />
          <span className="text-sm font-semibold">Không có hồ sơ khuôn mặt nào chờ duyệt.</span>
          <span className="text-xs">Nhân viên gửi đăng ký ở trang Ca của tôi để hồ sơ xuất hiện tại đây.</span>
        </div>
      ) : (
        <ul ref={fit.ref} className="grid grid-cols-1 lg:grid-cols-2 gap-3" aria-label="Hồ sơ khuôn mặt chờ duyệt">
          {enrollments.map((enrollment) => {
            const name = enrollment.staffName ?? 'Không rõ tên';
            const photos = enrollment.photos ?? [];
            return (
              <li
                key={enrollment.id}
                className="p-4 rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-xs flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold">{name}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Gửi lúc {formatDateTime(enrollment.createdAt)}
                      {enrollment.consentAt && ` · đồng ý ${formatDateTime(enrollment.consentAt)}`}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold border bg-[var(--status-res)]/15 text-[var(--status-res)] border-[var(--status-res)]/30">
                    Chờ duyệt
                  </span>
                </div>

                {photos.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">Không có ảnh đính kèm.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {photos.map((photo, index) => (
                      <img
                        key={index}
                        src={photo}
                        alt={`Ảnh đăng ký khuôn mặt ${index + 1} của ${name}`}
                        className="w-20 h-24 object-cover rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]"
                      />
                    ))}
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <SecondaryButton
                    onClick={() => {
                      setError(null);
                      setRejecting(enrollment);
                    }}
                    disabled={busyId === enrollment.id}
                    className="!border-[var(--status-occ)]/40 !text-[var(--status-occ)] hover:!bg-[var(--status-occ)]/10"
                  >
                    <X size={15} aria-hidden="true" />
                    Từ chối
                  </SecondaryButton>
                  <PrimaryButton onClick={() => approve(enrollment)} disabled={busyId === enrollment.id}>
                    <Check size={15} aria-hidden="true" />
                    {busyId === enrollment.id ? 'Đang duyệt...' : 'Duyệt'}
                  </PrimaryButton>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {(query.data?.totalPages ?? 0) > 1 && (
        <div className="rounded-2xl border border-[var(--border-main)] overflow-hidden">
          <Pagination
            page={page}
            totalPages={query.data?.totalPages ?? 1}
            totalCount={query.data?.totalCount ?? 0}
            pageSize={fit.count}
            unitLabel="hồ sơ"
            disabled={query.loading}
            onChange={setPage}
          />
        </div>
      )}

      {rejecting && (
        <RejectEnrollmentDialog
          lotId={lotId}
          enrollment={rejecting}
          onDone={(message) => {
            setRejecting(null);
            onChanged(message);
            reload();
          }}
          onClose={() => setRejecting(null)}
        />
      )}
    </section>
  );
};

interface RejectEnrollmentDialogProps {
  lotId: string;
  enrollment: FaceEnrollmentInfo;
  onDone: (message: string) => void;
  onClose: () => void;
}

/** Từ chối đăng ký khuôn mặt với lý do bắt buộc. */
const RejectEnrollmentDialog: React.FC<RejectEnrollmentDialogProps> = ({ lotId, enrollment, onDone, onClose }) => {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = enrollment.staffName ?? 'Không rõ tên';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError('Vui lòng nhập lý do từ chối.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await ShiftService.rejectFaceEnrollment(lotId, enrollment.id, reason.trim());
      onDone(`Đã từ chối đăng ký khuôn mặt của ${name}.`);
    } catch (err) {
      setError(errorText(err, 'Không từ chối được đăng ký. Vui lòng thử lại.'));
      setBusy(false);
    }
  };

  return (
    <ManagerDialog
      title="Từ chối đăng ký khuôn mặt"
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <SecondaryButton onClick={onClose} disabled={busy}>
            Hủy
          </SecondaryButton>
          <SecondaryButton
            type="submit"
            form="reject-enrollment-form"
            disabled={busy}
            className="!border-[var(--status-occ)]/40 !text-[var(--status-occ)] hover:!bg-[var(--status-occ)]/10"
          >
            {busy ? 'Đang từ chối...' : 'Từ chối'}
          </SecondaryButton>
        </>
      }
    >
      <form id="reject-enrollment-form" onSubmit={submit} className="flex flex-col gap-3" noValidate>
        {error && <Notice type="error" text={error} />}
        <p className="text-sm">Từ chối đăng ký khuôn mặt của <span className="font-semibold">{name}</span>?</p>
        <Field label="Lý do" htmlFor="reject-reason" required hint={`${reason.length}/${NOTE_MAX} ký tự`}>
          <TextArea
            id="reject-reason"
            rows={2}
            maxLength={NOTE_MAX}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError(null);
            }}
            disabled={busy}
            placeholder="Ví dụ: ảnh mờ, không rõ khuôn mặt"
          />
        </Field>
      </form>
    </ManagerDialog>
  );
};

export default FaceEnrollmentTab;
