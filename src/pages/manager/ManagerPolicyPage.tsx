import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Navigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CalendarCheck,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Eye,
  FileText,
  FileUp,
  History,
  Info,
  ListChecks,
  ListOrdered,
  Loader2,
  PencilLine,
  Plus,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  X,
  Maximize2,
} from 'lucide-react';
import AdminHeader from '@/components/admin/AdminHeader';
import {
  Card,
  ConfirmDialog,
  Notice,
  PrimaryButton,
  SecondaryButton,
  Spinner,
  TextArea,
} from '@/components/admin/AdminUi';
import { toApiErrorInfo, useApiQuery, type ApiData } from '@/components/admin/adminHelpers';
import { ParkingPolicyContent } from '@/components/booking/ParkingPolicyContent';
import { ApiError } from '@/services/api/apiClient';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { parkingPolicyService } from '@/services/api/parking-policy.service';
import {
  POLICY_ERROR_CODES,
  POLICY_LIMITS,
  type ManagerLotPolicy,
  type PolicyClause,
  type PolicyHistoryItem,
  type PolicyVersionDetail,
} from '@/domain/entities/parking-policy.entity';
import { formatPolicyDate, hasControlChars, parsePastedPolicy } from '@/utils/parkingPolicyText';
import { isPolicyPdf, POLICY_FILE_ACCEPT, PolicyFileError, readPolicyFile } from '@/utils/readPolicyFile';
import { useModalA11y } from '@/hooks/useModalA11y';
import { useUserStore, homePathForRole, extractRoleFromJwt } from '@/stores/useUserStore';

const fetchMyLots = () => ParkingLotService.getMyLots();
const fetchManagerPolicy = (lotId: string) => parkingPolicyService.getManagerPolicy(lotId);
const fetchPolicyHistory = (lotId: string) => parkingPolicyService.getPolicyHistory(lotId);
const fetchPolicyVersion = (lotId: string, policyVersionId: string) => parkingPolicyService.getPolicyVersion(lotId, policyVersionId);

/** Rows shown before "Xem thêm"; owners rarely need more than the last few versions. */
const HISTORY_PAGE_SIZE = 5;

type NoticeState = { type: 'success' | 'error'; text: string } | null;

interface EditableClause extends PolicyClause {
  /** Stable React key: clauses move up and down, so the index cannot be the key. */
  key: number;
}

type ConfirmState =
  | null
  | { kind: 'publish' | 'discard' | 'reset' }
  | { kind: 'replace'; title: string | null; clauses: PolicyClause[]; message: string; paste?: PastedFileText };

/** Text of a picked file, shown in the paste box once the owner accepts it. */
interface PastedFileText {
  text: string;
  /** PDF text gets the PDF-only repairs (wrapped lines, page numbers, lost bullets) when split again. */
  fromPdf: boolean;
}

let clauseKeySeq = 0;
/** Gives each editor clause a key that survives reordering. */
const withKeys = (clauses: PolicyClause[]): EditableClause[] =>
  clauses.map((c) => ({ title: c.title, body: c.body, key: ++clauseKeySeq }));

const CONTROL_CHAR_ERROR = 'Nội dung có ký tự điều khiển không hợp lệ. Vui lòng gõ lại hoặc dán lại dạng chữ thường.';

/** Same rules as the server validator, so most mistakes show before the request is sent. */
const validateDraft = (title: string, clauses: PolicyClause[]): Record<string, string> => {
  const errors: Record<string, string> = {};
  const t = title.trim();
  if (!t) errors.title = 'Vui lòng nhập tiêu đề chính sách.';
  else if (t.length > POLICY_LIMITS.titleMax) errors.title = `Tiêu đề tối đa ${POLICY_LIMITS.titleMax} ký tự.`;
  else if (hasControlChars(t)) errors.title = CONTROL_CHAR_ERROR;

  if (clauses.length < POLICY_LIMITS.clausesMin) errors.clauses = 'Chính sách cần ít nhất 1 điều khoản.';
  else if (clauses.length > POLICY_LIMITS.clausesMax) errors.clauses = `Chính sách tối đa ${POLICY_LIMITS.clausesMax} điều khoản.`;

  clauses.forEach((clause, i) => {
    const ct = clause.title.trim();
    const cb = clause.body.trim();
    if (!ct) errors[`clauses[${i}].title`] = 'Vui lòng nhập tiêu đề điều khoản.';
    else if (ct.length > POLICY_LIMITS.clauseTitleMax) errors[`clauses[${i}].title`] = `Tiêu đề tối đa ${POLICY_LIMITS.clauseTitleMax} ký tự.`;
    else if (hasControlChars(ct)) errors[`clauses[${i}].title`] = CONTROL_CHAR_ERROR;
    if (!cb) errors[`clauses[${i}].body`] = 'Vui lòng nhập nội dung điều khoản.';
    else if (cb.length > POLICY_LIMITS.clauseBodyMax) errors[`clauses[${i}].body`] = `Nội dung tối đa ${POLICY_LIMITS.clauseBodyMax} ký tự.`;
    else if (hasControlChars(cb)) errors[`clauses[${i}].body`] = CONTROL_CHAR_ERROR;
  });
  return errors;
};

/** Server field keys ("Clauses[0].Body", "clauses[0].body") → the editor's lower-case keys. */
const serverFieldErrors = (error: unknown): Record<string, string> => {
  if (!(error instanceof ApiError) || !error.errors) return {};
  const result: Record<string, string> = {};
  Object.entries(error.errors).forEach(([key, messages]) => {
    if (messages?.length) result[key.toLowerCase()] = messages[0];
  });
  return result;
};

const hasContent = (title: string, clauses: PolicyClause[]) =>
  Boolean(title.trim()) || clauses.some((c) => c.title.trim() || c.body.trim());

const POLICY_CHANGED_ELSEWHERE = 'Chính sách vừa được thay đổi ở nơi khác, trang đã tải lại.';

/** The draft or the policy changed in another tab or by another manager since this page loaded it. */
const isPolicyChangedElsewhere = (error: unknown) =>
  error instanceof ApiError &&
  (error.code === POLICY_ERROR_CODES.draftNotFound || error.code === 'CONFLICT' || error.status === 409);

/** Shortens a quoted piece of the file for a notice. */
const clipQuote = (text: string) => (text.length > 120 ? `${text.slice(0, 117)}…` : text);

// Shared visual pieces of this page. Inputs repeat the admin fix for the global !important input color
// in index.css (dark green for the customer pages), so values stay readable in dark mode.
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]';
const inputText =
  '![color:var(--text-main)] ![-webkit-text-fill-color:var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none';
// --border-main is almost invisible on the dark surfaces, dashed outlines use a dimmed text color instead
const dashedBorder = 'border-2 border-dashed border-[var(--text-dim)]/40';

/** Policy text the customer sees for this lot: same title rule as the booking page's policy dialog. */
const guestPolicyTitle = (isOwnPolicy: boolean, lotName: string) =>
  isOwnPolicy && lotName ? `Quy định bãi đỗ xe – ${lotName}` : 'Quy định bãi đỗ xe & Chính sách SPACEIN';

/**
 * Parking policy of the lot owner (Manager): pick a lot on the left; on the right a summary of the policy
 * in force, the clause editor, the import tools (file, paste, SPACEIN copy), publishing and the history.
 * Publishing creates a new version: customers who accepted the old one must accept again.
 */
export const ManagerPolicyPage: React.FC = () => {
  const { isLoggedIn, role: storeRole, accessToken } = useUserStore();
  const effectiveRole = isLoggedIn ? (extractRoleFromJwt(accessToken) ?? storeRole) : storeRole;
  const isUnauthorizedLoggedIn = isLoggedIn && effectiveRole !== 'manager';

  const [searchParams, setSearchParams] = useSearchParams();
  const lotsQuery = useApiQuery(isUnauthorizedLoggedIn ? null : [], fetchMyLots, 0, 'Không tải được danh sách bãi.');
  const lots = useMemo(() => lotsQuery.data?.items ?? [], [lotsQuery.data]);
  // Unsaved editor changes: switching lot asks first, since the editor of the other lot replaces them
  const [editorDirty, setEditorDirty] = useState(false);
  const [pendingLotId, setPendingLotId] = useState<string | null>(null);

  if (isUnauthorizedLoggedIn) {
    return <Navigate to={homePathForRole(effectiveRole)} replace />;
  }

  const lotParam = searchParams.get('lotId');
  const lotId = lots.some((l) => l.id === lotParam) ? lotParam : lots[0]?.id ?? null;
  const lotName = lots.find((l) => l.id === lotId)?.name ?? '';

  const switchLot = (nextLotId: string) => {
    setPendingLotId(null);
    setEditorDirty(false);
    setSearchParams({ lotId: nextLotId }, { replace: true });
  };

  const selectLot = (nextLotId: string) => {
    if (nextLotId === lotId) return;
    if (editorDirty) setPendingLotId(nextLotId);
    else switchLot(nextLotId);
  };

  return (
    <div className="min-h-screen bg-[var(--bg-page)] text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif] flex flex-col">
      <AdminHeader activeTab="policy" />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-5">
        <div className="flex items-center gap-3 pb-4 border-b border-[var(--border-main)]">
          <div
            className="w-10 h-10 rounded-xl bg-[var(--primary-soft)] border border-[var(--border-accent)] text-[var(--primary)] flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <ShieldCheck size={20} />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Chính sách bãi đỗ</h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
              Khách đặt chỗ lần đầu tại bãi phải đồng ý chính sách đang áp dụng. Bãi chưa có chính sách riêng dùng chính sách SPACEIN.
            </p>
          </div>
        </div>

        {lotsQuery.error && <Notice type="error" text={lotsQuery.error} />}

        {!lotsQuery.data && !lotsQuery.error ? (
          <Spinner />
        ) : lots.length === 0 ? (
          !lotsQuery.error && (
            <Card className="p-10 text-center text-sm text-[var(--text-muted)]">
              Bạn chưa được giao bãi đỗ nào. Liên hệ Admin để được giao bãi.
            </Card>
          )
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] 2xl:grid-cols-[300px_1fr] gap-4 items-start">
            <Card className="overflow-hidden">
              <ul aria-label="Chọn bãi">
                {lots.map((lot) => {
                  const selected = lot.id === lotId;
                  return (
                    <li key={lot.id} className="border-b border-[var(--border-main)] last:border-0">
                      <button
                        type="button"
                        aria-current={selected ? 'true' : undefined}
                        onClick={() => selectLot(lot.id)}
                        className={`w-full text-left px-4 py-3 cursor-pointer transition-colors ${
                          selected ? 'bg-[var(--primary-soft)]' : 'hover:bg-[var(--bg-surface-2)]'
                        }`}
                      >
                        <span className={`block text-sm font-semibold truncate ${selected ? 'text-[var(--primary)]' : ''}`}>{lot.name}</span>
                        {!lot.isActive && (
                          <span className="block text-xs text-[var(--text-muted)] truncate">
                            Ngừng hoạt động
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Card>

            {lotId && <LotPolicyPanel key={lotId} lotId={lotId} lotName={lotName} onDirtyChange={setEditorDirty} />}
          </div>
        )}
      </main>

      {pendingLotId && (
        <ConfirmDialog
          title="Bỏ thay đổi chưa lưu?"
          message="Bản nháp đang soạn có thay đổi chưa lưu. Chuyển sang bãi khác sẽ bỏ các thay đổi này."
          confirmLabel="Chuyển bãi"
          danger
          onConfirm={() => switchLot(pendingLotId)}
          onClose={() => setPendingLotId(null)}
        />
      )}
    </div>
  );
};

/** Policy state of one lot plus the editor; the editor is remounted when the server state is replaced. */
const LotPolicyPanel: React.FC<{ lotId: string; lotName: string; onDirtyChange: (dirty: boolean) => void }> = ({
  lotId,
  lotName,
  onDirtyChange,
}) => {
  const [version, setVersion] = useState(0);
  const query = useApiQuery([lotId], fetchManagerPolicy, version, 'Không tải được chính sách bãi đỗ.');
  // Every mutation answers with the full policy state, kept here instead of refetching
  const [latest, setLatest] = useState<ManagerLotPolicy | null>(null);
  const [editorKey, setEditorKey] = useState(0);
  const [notice, setNotice] = useState<NoticeState>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const policy = latest ?? query.data;
  // Bumped whenever the version in force changes (publish, back to SPACEIN) so the history refetches
  const [historyVersion, setHistoryVersion] = useState(0);
  const history = useApiQuery([lotId], fetchPolicyHistory, historyVersion, 'Không tải được lịch sử phiên bản.');
  // Set when the server said the policy changed elsewhere: wait for the fresh state before showing the editor
  const [reloading, setReloading] = useState(false);

  // Most actions sit far below the notice (history dialog, paste box, file drop): bring it into view
  useEffect(() => {
    const el = noticeRef.current;
    if (!notice || !el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top < 72 || rect.bottom > window.innerHeight) el.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }, [notice]);

  if (!policy || (reloading && (query.loading || query.error))) {
    return query.error ? (
      <Card className="p-6 flex flex-col items-start gap-3">
        <Notice type="error" text={query.error} />
        <SecondaryButton onClick={() => setVersion((v) => v + 1)}>
          <RotateCcw className="size-4" />
          Thử lại
        </SecondaryButton>
      </Card>
    ) : (
      <Card>
        <Spinner text="Đang tải chính sách..." />
      </Card>
    );
  }

  /** Drops the local copy and loads the lot's policy again; the editor remounts on the fresh state. */
  const reload = () => {
    setReloading(true);
    setLatest(null);
    setVersion((v) => v + 1);
    setHistoryVersion((v) => v + 1);
    onDirtyChange(false);
  };

  const handleChanged = (next: ManagerLotPolicy, resetEditor: boolean) => {
    if (next.published?.policyVersionId !== policy.published?.policyVersionId) setHistoryVersion((v) => v + 1);
    setLatest(next);
    if (resetEditor) {
      setEditorKey((k) => k + 1);
      onDirtyChange(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 min-w-0" data-testid="lot-policy-panel">
      {notice && (
        <div ref={noticeRef} className="scroll-mt-20">
          <Notice type={notice.type} text={notice.text} onClose={() => setNotice(null)} />
        </div>
      )}
      <PolicySummaryCard policy={policy} lotName={lotName} history={history.data} />
      <PolicyEditor
        key={`${editorKey}-${version}`}
        lotId={lotId}
        lotName={lotName}
        policy={policy}
        onChanged={handleChanged}
        onReload={reload}
        onNotice={setNotice}
        onDirtyChange={onDirtyChange}
        history={history}
        onRetryHistory={() => setHistoryVersion((v) => v + 1)}
      />
    </div>
  );
};

/** Scrolls to the history card at the bottom of the page and moves keyboard focus to its heading. */
const scrollToHistory = () => {
  const heading = document.getElementById('policy-history-heading');
  heading?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  heading?.focus({ preventScroll: true });
};

const PILL_TONES = {
  primary: 'bg-[var(--primary-soft)] text-[var(--primary)] border-[var(--primary)]/30',
  neutral: 'bg-[var(--bg-surface-2)] text-[var(--text-main)] border-[var(--border-main)]',
  warning: 'bg-[var(--warning-card-bg)] text-[var(--warning-card-title)] border-[var(--warning-card-border)]',
} as const;

const Pill: React.FC<{ tone: keyof typeof PILL_TONES; icon: React.ReactNode; children: React.ReactNode }> = ({ tone, icon, children }) => (
  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold ${PILL_TONES[tone]}`}>
    {icon}
    {children}
  </span>
);

/** Top of the page: which policy customers get now, its numbers, and the shortcuts to preview / history. */
const PolicySummaryCard: React.FC<{ policy: ManagerLotPolicy; lotName: string; history: PolicyHistoryItem[] | null | undefined }> = ({
  policy,
  lotName,
  history,
}) => {
  const { published, draft, defaultPolicy } = policy;
  const inForce = published ?? defaultPolicy;
  const [guestViewOpen, setGuestViewOpen] = useState(false);
  const closeGuestView = useCallback(() => setGuestViewOpen(false), []);
  // Acceptances are only counted for the lot's own versions (the history rows)
  // Only the row of the version in force: a stale history must not show another version's count
  const currentRow = published ? history?.find((h) => h.policyVersionId === published.policyVersionId) : undefined;
  const historyCount = history?.length ?? null;

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-col lg:flex-row lg:items-start gap-4">
        <div className="min-w-0 flex-1 flex flex-col gap-2.5" data-testid="policy-status">
          <div className="flex flex-wrap items-center gap-2">
            {published ? (
              <Pill tone="primary" icon={<ShieldCheck className="size-3.5 shrink-0" />}>
                Đang áp dụng · Chính sách riêng v{published.versionNumber}
              </Pill>
            ) : (
              <Pill tone="neutral" icon={<ShieldCheck className="size-3.5 shrink-0 text-[var(--text-muted)]" />}>
                Đang dùng chính sách SPACEIN v{defaultPolicy.versionNumber}
              </Pill>
            )}
            {draft && (
              <Pill tone="warning" icon={<PencilLine className="size-3.5 shrink-0" />}>
                Bản nháp chưa công bố
              </Pill>
            )}
          </div>
          <h2 className="text-lg sm:text-xl font-bold leading-snug break-words">{inForce.title}</h2>
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--text-muted)]" aria-label="Thông tin chính sách">
            {inForce.publishedAt && (
              <li className="inline-flex items-center gap-1.5">
                <CalendarCheck className="size-3.5 shrink-0" />
                Công bố {formatPolicyDate(inForce.publishedAt, true)}
              </li>
            )}
            <li className="inline-flex items-center gap-1.5">
              <ListChecks className="size-3.5 shrink-0" />
              {inForce.clauses.length} điều khoản
            </li>
            {currentRow && (
              <li className="inline-flex items-center gap-1.5">
                <Users className="size-3.5 shrink-0" />
                {currentRow.acceptanceCount} khách đã đồng ý
              </li>
            )}
            {draft?.updatedAt && (
              <li className="inline-flex items-center gap-1.5 text-[var(--warning-card-title)]">
                <PencilLine className="size-3.5 shrink-0" />
                Nháp lưu lúc {formatPolicyDate(draft.updatedAt, true)}
              </li>
            )}
          </ul>
        </div>

        <div className="flex flex-wrap gap-2 lg:shrink-0">
          <SecondaryButton className={`min-h-10 ${focusRing}`} onClick={() => setGuestViewOpen(true)}>
            <Eye className="size-4" />
            Xem như khách
          </SecondaryButton>
          {/* The history card sits below the long editor, so give it a way in from the top of the page. */}
          <SecondaryButton className={`min-h-10 ${focusRing}`} onClick={scrollToHistory}>
            <History className="size-4" />
            {historyCount ? `Lịch sử phiên bản (${historyCount})` : 'Lịch sử phiên bản'}
          </SecondaryButton>
        </div>
      </div>

      {guestViewOpen && (
        <PageDialog
          title={guestPolicyTitle(Boolean(published), lotName)}
          subtitle={`${inForce.clauses.length} điều khoản bắt buộc áp dụng cho mọi khách hàng gửi xe`}
          icon={<FileText className="size-5" />}
          onClose={closeGuestView}
          footer={
            <>
              <span className="mr-auto text-xs text-[var(--text-muted)]">Khách phải bấm Đồng ý trước khi đặt chỗ lần đầu.</span>
              <SecondaryButton className={`min-h-10 ${focusRing}`} onClick={closeGuestView}>
                Đóng
              </SecondaryButton>
            </>
          }
        >
          <ParkingPolicyContent clauses={inForce.clauses} className="text-xs sm:text-sm" />
        </PageDialog>
      )}
    </Card>
  );
};

/** Counter shown next to a field; turns to the warning color above 90% of the limit. */
const CharCounter: React.FC<{ value: string; max: number; className?: string }> = ({ value, max, className = '' }) => {
  const length = value.trim().length;
  const near = length > max * 0.9;
  return (
    <span
      className={`text-[11px] tabular-nums ${near ? 'font-semibold text-[var(--warning-card-title)]' : 'text-[var(--text-muted)]'} ${className}`}
    >
      {length}/{max}
    </span>
  );
};

const FieldError: React.FC<{ id: string; text: string; className?: string }> = ({ id, text, className = '' }) => (
  <p id={id} className={`flex items-start gap-1.5 text-xs font-medium text-[var(--danger-text)] ${className}`}>
    <AlertCircle className="size-3.5 mt-0.5 shrink-0" />
    <span>{text}</span>
  </p>
);

/** Textarea that grows with its content (at least 3 rows), so long clauses do not hide behind a scrollbar. */
const AutoGrowTextArea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({ className = '', ...props }) => {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    // scrollHeight excludes the 1px top and bottom borders of the border-box textarea
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [props.value]);
  return <textarea ref={ref} rows={3} {...props} className={`resize-none overflow-hidden ${className}`} />;
};

/** Customer's policy dialog look-alike, used by the editor preview and "Xem như khách". */
const GuestPolicyFrame: React.FC<{ title: string; clauses: PolicyClause[] }> = ({ title, clauses }) => (
  <div className="rounded-2xl border border-[var(--border-main)] bg-[var(--bg-surface)] shadow-sm overflow-hidden">
    <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-main)] bg-[var(--bg-surface-2)]/50">
      <span className="size-9 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">
        <FileText className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-sm sm:text-base font-bold break-words">{title}</p>
        <p className="text-xs text-[var(--text-muted)]">{clauses.length} điều khoản bắt buộc áp dụng cho mọi khách hàng gửi xe</p>
      </div>
    </div>
    <div className="p-4">
      {clauses.length > 0 ? (
        <ParkingPolicyContent clauses={clauses} className="text-xs sm:text-sm" />
      ) : (
        <p className="text-sm text-[var(--text-muted)]">Chưa có điều khoản nào.</p>
      )}
    </div>
  </div>
);

const PolicyEditor: React.FC<{
  lotId: string;
  lotName: string;
  policy: ManagerLotPolicy;
  onChanged: (policy: ManagerLotPolicy, resetEditor: boolean) => void;
  /** Loads the lot's policy again after the server said it changed elsewhere. */
  onReload: () => void;
  onNotice: (notice: NoticeState) => void;
  onDirtyChange: (dirty: boolean) => void;
  history: ApiData<PolicyHistoryItem[]>;
  onRetryHistory: () => void;
}> = ({ lotId, lotName, policy, onChanged, onReload, onNotice, onDirtyChange, history, onRetryHistory }) => {

  // Start from the draft, else from the lot's published policy, else an empty clause
  const source = policy.draft ?? policy.published;
  const [title, setTitle] = useState(() => source?.title ?? '');
  const [clauses, setClauses] = useState<EditableClause[]>(() =>
    withKeys(source?.clauses?.length ? source.clauses : [{ title: '', body: '' }])
  );
  const [dirty, setDirtyState] = useState(false);
  const setDirty = (value: boolean) => {
    setDirtyState(value);
    onDirtyChange(value);
  };
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<'save' | 'publish' | 'discard' | 'reset' | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [pasteFromPdf, setPasteFromPdf] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteExpanded, setPasteExpanded] = useState(false);
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  const pastePanelId = useId();
  // Bumped on every edit: a save only clears "unsaved" when nothing changed while the request was out
  const editRevision = useRef(0);
  // Latest content for async work (a file read) that finishes after a few renders
  const contentRef = useRef({ title, clauses });
  useLayoutEffect(() => {
    contentRef.current = { title, clauses };
  });
  // A file read that ends after the lot changed (the editor is remounted per lot) must not touch this editor
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Older browsers only show the leave prompt when returnValue is set
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    // A file dropped beside the drop zone would make the browser open it in place of the page
    const blockFileDrop = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
    };
    window.addEventListener('dragover', blockFileDrop);
    window.addEventListener('drop', blockFileDrop);
    return () => {
      window.removeEventListener('dragover', blockFileDrop);
      window.removeEventListener('drop', blockFileDrop);
    };
  }, []);

  const touch = () => {
    editRevision.current += 1;
    setDirty(true);
    onNotice(null);
  };

  const changePasteText = (value: string) => {
    setPasteText(value);
    if (!value.trim()) setPasteFromPdf(false);
  };

  const updateClause = (index: number, patch: Partial<PolicyClause>) => {
    setClauses((prev) => prev.map((c, i) => (i === index ? { ...c, ...patch } : c)));
    touch();
  };

  const moveClause = (index: number, delta: -1 | 1) => {
    setClauses((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setFieldErrors({});
    touch();
  };

  const removeClause = (index: number) => {
    setClauses((prev) => prev.filter((_, i) => i !== index));
    setFieldErrors({});
    touch();
  };

  const addClause = () => {
    setClauses((prev) => [...prev, ...withKeys([{ title: '', body: '' }])]);
    touch();
  };

  const applyContent = (nextTitle: string | null, nextClauses: PolicyClause[], message: string, paste?: PastedFileText) => {
    editRevision.current += 1;
    if (nextTitle !== null) setTitle(nextTitle);
    // A file's text reaches the paste box only now, so "Hủy" on the replace dialog leaves everything as it was.
    if (paste) {
      setPasteText(paste.text);
      setPasteFromPdf(paste.fromPdf);
      setPasteOpen(true);
    }
    setClauses(withKeys(nextClauses));
    setFieldErrors({});
    setDirty(true);
    setView('edit');
    // Over the clause limit the content is still shown, but the owner must trim it before saving
    onNotice({ type: nextClauses.length > POLICY_LIMITS.clausesMax ? 'error' : 'success', text: message });
  };

  const requestReplace = (nextTitle: string | null, nextClauses: PolicyClause[], message: string, paste?: PastedFileText) => {
    // Read through the ref: after a file read this runs from an older render's closure
    const current = contentRef.current;
    if (hasContent(current.title, current.clauses)) {
      setConfirmError(null);
      setConfirm({ kind: 'replace', title: nextTitle, clauses: nextClauses, message, paste });
    } else {
      applyContent(nextTitle, nextClauses, message, paste);
    }
  };

  const handleSplit = (text: string = pasteText, file?: { fromPdf: boolean }) => {
    // The heading line before "Điều 1" becomes the policy title (the replace dialog asks first when the
    // editor already has content); other intro lines and a closing signature are left out and named in the
    // notice, so clause 1 of the file stays clause 1 here.
    const fromPdf = file ? file.fromPdf : pasteFromPdf;
    const { title: pastedTitle, clauses: result, droppedIntro, droppedSignature } = parsePastedPolicy(text, { fromPdf });
    if (result.length === 0) {
      onNotice({ type: 'error', text: 'Chưa có nội dung để tách. Hãy dán nội dung chính sách vào ô Hoặc dán nội dung.' });
      return;
    }
    const dropped = droppedIntro.join(' ');
    const droppedNote = dropped ? ` Đã bỏ phần giới thiệu trước Điều 1: “${clipQuote(dropped)}” (thêm lại nếu cần).` : '';
    const signature = droppedSignature.join(' ');
    const signatureNote = signature ? ` Đã bỏ phần ký cuối văn bản: “${clipQuote(signature)}”.` : '';
    const tooManyNote =
      result.length > POLICY_LIMITS.clausesMax
        ? ` ${file ? 'File' : 'Nội dung'} có ${result.length} điều, tối đa ${POLICY_LIMITS.clausesMax} — hãy gộp hoặc xoá bớt trước khi lưu.`
        : '';
    requestReplace(
      pastedTitle,
      result,
      `Đã tách ${result.length} điều khoản${pastedTitle ? ' và lấy tiêu đề từ dòng đầu' : ''}.${droppedNote}${signatureNote}${tooManyNote} Kiểm tra lại từng điều trước khi lưu nháp (chưa lưu).`,
      file ? { text, fromPdf } : undefined
    );
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  // dragenter/dragleave also fire for the dropzone's children; count them so the highlight does not flicker
  const dragDepth = useRef(0);

  // The file is read in the browser only; its text is shown in the paste box (so the owner sees what
  // was read) and split like a paste. Nothing is saved until the owner presses "Lưu nháp".
  const processFile = async (file: File) => {
    setIsReadingFile(true);
    try {
      const text = await readPolicyFile(file);
      if (!mountedRef.current) return;
      handleSplit(text, { fromPdf: isPolicyPdf(file) });
    } catch (err) {
      if (!mountedRef.current) return;
      onNotice({
        type: 'error',
        text: err instanceof PolicyFileError ? err.message : 'Không đọc được file. Vui lòng thử lại hoặc dán nội dung thủ công.',
      });
    } finally {
      if (mountedRef.current) setIsReadingFile(false);
    }
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void processFile(file);
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepth.current += 1;
    setIsDragOver(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    // Without preventDefault the browser opens the dropped file instead of firing "drop"
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = () => {
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragDepth.current = 0;
    setIsDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    if (isReadingFile) {
      onNotice({ type: 'error', text: 'Đang đọc file khác, vui lòng chờ.' });
      return;
    }
    void processFile(file);
  };

  const handleCopyDefault = () => {
    requestReplace(
      policy.defaultPolicy.title,
      policy.defaultPolicy.clauses,
      'Đã sao chép chính sách SPACEIN vào trình soạn (chưa lưu).'
    );
  };

  /** Saves the editor as the lot's draft; null when validation or the request failed. */
  const saveDraft = async (): Promise<ManagerLotPolicy | null> => {
    const payload = {
      title: title.trim(),
      clauses: clauses.map((c) => ({ title: c.title.trim(), body: c.body.trim() })),
    };
    const errors = validateDraft(payload.title, payload.clauses);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setView('edit');
      onNotice({ type: 'error', text: 'Bản nháp chưa hợp lệ. Vui lòng sửa các ô được đánh dấu.' });
      return null;
    }
    const revision = editRevision.current;
    try {
      const result = await parkingPolicyService.saveDraft(lotId, payload);
      // Edits typed while the request was out are not in the saved draft
      if (revision === editRevision.current) setDirty(false);
      onChanged(result, false);
      return result;
    } catch (error) {
      setFieldErrors(serverFieldErrors(error));
      setView('edit');
      onNotice({ type: 'error', text: toApiErrorInfo(error, 'Không lưu được bản nháp.').message });
      return null;
    }
  };

  const handleSave = async () => {
    setBusy('save');
    const revision = editRevision.current;
    const result = await saveDraft();
    setBusy(null);
    if (!result) return;
    onNotice({
      type: 'success',
      text:
        revision === editRevision.current
          ? 'Đã lưu bản nháp. Khách chưa thấy thay đổi cho tới khi bạn công bố.'
          : 'Đã lưu bản nháp, trừ phần bạn sửa trong lúc đang lưu. Bấm Lưu nháp lần nữa để lưu phần đó.',
    });
  };

  const openConfirm = (kind: 'publish' | 'discard' | 'reset') => {
    setConfirmError(null);
    setConfirm({ kind });
  };

  const runConfirmed = async () => {
    if (!confirm) return;
    if (confirm.kind === 'replace') {
      applyContent(confirm.title, confirm.clauses, confirm.message, confirm.paste);
      setConfirm(null);
      return;
    }
    const kind = confirm.kind;
    setBusy(kind);
    setConfirmError(null);
    const revision = editRevision.current;
    try {
      let result: ManagerLotPolicy;
      if (kind === 'publish') {
        // Unsaved edits are saved first so what gets published is what the owner sees
        if (dirty || !policy.draft) {
          const saved = await saveDraft();
          if (!saved) {
            setConfirm(null);
            return;
          }
        }
        result = await parkingPolicyService.publishDraft(lotId);
      } else if (kind === 'discard') {
        result = await parkingPolicyService.discardDraft(lotId);
      } else {
        result = await parkingPolicyService.resetToDefault(lotId);
      }
      setConfirm(null);
      // Edits typed while publishing are not in the published version: keep them in the editor, still unsaved
      const editedMeanwhile = kind === 'publish' && revision !== editRevision.current;
      onChanged(result, !editedMeanwhile);
      const published = result.published
        ? `Đã công bố chính sách phiên bản ${result.published.versionNumber}.`
        : 'Đã công bố chính sách.';
      onNotice({
        type: 'success',
        text:
          kind === 'publish'
            ? editedMeanwhile
              ? `${published} Phần bạn sửa trong lúc công bố chưa được lưu.`
              : published
            : kind === 'discard'
              ? 'Đã bỏ bản nháp.'
              : 'Bãi đã chuyển về chính sách SPACEIN.',
      });
    } catch (error) {
      if (isPolicyChangedElsewhere(error)) {
        // Retrying on this stale copy would fail the same way: load the lot's policy again instead
        setConfirm(null);
        onNotice({ type: 'error', text: POLICY_CHANGED_ELSEWHERE });
        onReload();
        return;
      }
      setConfirmError(toApiErrorInfo(error).message);
    } finally {
      setBusy(null);
    }
  };

  // Same replace flow as paste/copy: asks first when the editor has content, and never saves
  const handleReuseVersion = (version: PolicyVersionDetail) => {
    requestReplace(
      version.title,
      version.clauses,
      `Đã chép phiên bản ${version.versionNumber} vào trình soạn (chưa lưu). Công bố lại sẽ tạo phiên bản mới và khách phải đồng ý lại.`
    );
  };

  const previewClauses = clauses.filter((c) => c.title.trim() || c.body.trim());
  const canPublish = dirty || Boolean(policy.draft);
  const editorState: { tone: 'warning' | 'primary' | 'muted'; text: string } =
    busy === 'save'
      ? { tone: 'muted', text: 'Đang lưu…' }
      : dirty
        ? { tone: 'warning', text: 'Có thay đổi chưa lưu' }
        : policy.draft?.updatedAt
          ? { tone: 'primary', text: `Đã lưu nháp lúc ${formatPolicyDate(policy.draft.updatedAt, true)}` }
          : { tone: 'muted', text: 'Chưa có thay đổi' };

  const segmentClass = (active: boolean) =>
    `min-h-10 px-3 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer ${focusRing} ${
      active
        ? 'bg-[var(--bg-surface)] text-[var(--primary)] shadow-sm'
        : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
    }`;

  return (
    <>
      {/* Below xl the cards follow the work order (import → write → publish → history); from xl the
          import and publish cards share a sticky right column. "contents" lets them join the grid below xl. */}
      <div
        className={`grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-cols-[minmax(0,1fr)_440px] gap-4 items-start ${dirty ? 'pb-[calc(5rem+env(safe-area-inset-bottom))] xl:pb-0' : ''}`}
      >
        <div className="contents xl:flex xl:flex-col xl:gap-4 xl:col-start-2 xl:row-start-1 xl:row-span-2 xl:self-start xl:sticky xl:top-24 xl:max-h-[calc(100vh-7rem)] xl:overflow-y-auto xl:p-1 xl:-m-1">
          {/* ── Import ─────────────────────────────────────────────── */}
          <Card className="order-1 xl:order-none p-4 sm:p-5 flex flex-col gap-4">
            <div>
              <h2 className="text-base font-bold">Nhập nội dung</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">Đổ nội dung có sẵn vào trình soạn. Chưa lưu cho tới khi bạn bấm Lưu nháp.</p>
            </div>

            <div
              data-testid="policy-dropzone"
              onDragEnter={handleDragEnter}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`rounded-2xl px-4 py-5 flex flex-col items-center text-center gap-2.5 transition-colors ${
                isDragOver ? 'border-2 border-dashed border-[var(--primary)] bg-[var(--primary-soft)]' : `${dashedBorder} bg-[var(--bg-surface-2)]/40`
              }`}
            >
              <span className="size-12 rounded-full bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center">
                {isReadingFile ? <Loader2 className="size-6 animate-spin" /> : <FileUp className="size-6" />}
              </span>
              <p className="text-sm font-semibold">{isReadingFile ? 'Đang đọc file…' : 'Kéo thả file PDF hoặc .txt vào đây'}</p>
              <SecondaryButton
                className={`min-h-10 ${focusRing}`}
                onClick={() => fileInputRef.current?.click()}
                disabled={isReadingFile}
              >
                {isReadingFile ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}
                {isReadingFile ? 'Đang đọc file…' : 'Chọn file'}
              </SecondaryButton>
              <p className="text-[11px] text-[var(--text-muted)]">Tối đa 5 MB · 20 trang · đọc ngay trên trình duyệt, không gửi lên máy chủ</p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept={POLICY_FILE_ACCEPT}
              className="hidden"
              aria-label="Chọn file chính sách (PDF hoặc .txt)"
              data-testid="policy-file-input"
              onChange={handleFile}
            />

            <div className="rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)]/30">
              <button
                type="button"
                aria-expanded={pasteOpen}
                aria-controls={pastePanelId}
                onClick={() => setPasteOpen((open) => !open)}
                className={`w-full min-h-11 px-3 rounded-xl flex items-center gap-2 text-sm font-semibold cursor-pointer hover:bg-[var(--bg-surface-2)] transition-colors ${focusRing}`}
              >
                <ClipboardPaste className="size-4 text-[var(--primary)] shrink-0" />
                <span className="flex-1 text-left">Hoặc dán nội dung</span>
                <ChevronDown className={`size-4 text-[var(--text-muted)] transition-transform ${pasteOpen ? 'rotate-180' : ''}`} />
              </button>
              {pasteOpen && (
                <div id={pastePanelId} className="px-3 pb-3 flex flex-col gap-2.5">
                  <div className="relative">
                    <TextArea
                      id="policy-paste"
                      aria-label="Dán nội dung từ PDF/Word"
                      rows={12}
                      value={pasteText}
                      onChange={(e) => changePasteText(e.target.value)}
                      placeholder={'Điều 1. Tốc độ di chuyển\nDi chuyển dưới 5 km/h trong bãi...\nĐiều 2. ...'}
                      className="min-h-72 !text-[13px] leading-relaxed resize-y !pr-12"
                    />
                    {/* The sidebar column is narrow; a long document is easier to check in a wide dialog. */}
                    <button
                      type="button"
                      onClick={() => setPasteExpanded(true)}
                      aria-label="Phóng to ô dán nội dung"
                      title="Phóng to"
                      className={`absolute top-1.5 right-1.5 size-9 rounded-lg flex items-center justify-center text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-main)] hover:text-[var(--primary)] hover:border-[var(--primary)]/50 cursor-pointer transition-colors ${focusRing}`}
                    >
                      <Maximize2 className="size-4" />
                    </button>
                  </div>
                  <p className="flex items-start gap-1.5 text-[11px] text-[var(--text-muted)]">
                    <Info className="size-3.5 mt-px shrink-0" />
                    <span>Mỗi điều bắt đầu bằng “1.”, “Điều 1” hoặc “I.”; dòng đầu trước Điều 1 thành tiêu đề.</span>
                  </p>
                  <SecondaryButton
                    className={`min-h-10 justify-center ${focusRing}`}
                    onClick={() => handleSplit()}
                    disabled={!pasteText.trim()}
                  >
                    <ListOrdered className="size-4" />
                    Tách điều khoản tự động
                  </SecondaryButton>
                </div>
              )}
            </div>

            {pasteExpanded && (
              <PageDialog
                wide
                title="Dán nội dung chính sách"
                subtitle="Mỗi điều bắt đầu bằng “1.”, “Điều 1” hoặc “I.”; dòng đầu trước Điều 1 thành tiêu đề."
                icon={<ClipboardPaste className="size-5" />}
                onClose={() => setPasteExpanded(false)}
                footer={
                  <>
                    <SecondaryButton className={`min-h-10 ${focusRing}`} onClick={() => setPasteExpanded(false)}>
                      Thu nhỏ
                    </SecondaryButton>
                    <button
                      type="button"
                      disabled={!pasteText.trim()}
                      onClick={() => {
                        setPasteExpanded(false);
                        handleSplit();
                      }}
                      className={`min-h-10 px-4 rounded-xl inline-flex items-center gap-2 text-sm font-semibold bg-[var(--primary)] text-[var(--on-primary)] hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${focusRing}`}
                    >
                      <ListOrdered className="size-4" />
                      Tách điều khoản tự động
                    </button>
                  </>
                }
              >
                <TextArea
                  aria-label="Dán nội dung chính sách (ô lớn)"
                  rows={22}
                  value={pasteText}
                  onChange={(e) => changePasteText(e.target.value)}
                  placeholder={'Điều 1. Tốc độ di chuyển\nDi chuyển dưới 5 km/h trong bãi...\nĐiều 2. ...'}
                  className="min-h-[55vh] leading-relaxed resize-y"
                />
              </PageDialog>
            )}

            <button
              type="button"
              onClick={handleCopyDefault}
              className={`self-start min-h-10 -my-1 px-1 rounded-lg inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--primary)] hover:underline cursor-pointer ${focusRing}`}
            >
              <Copy className="size-4" />
              Bắt đầu từ chính sách SPACEIN
            </button>
          </Card>

          {/* ── Publish ────────────────────────────────────────────── */}
          <Card className="order-3 xl:order-none p-4 sm:p-5">
            <section aria-labelledby="policy-publish-heading" className="flex flex-col gap-3">
              <h2 id="policy-publish-heading" className="text-base font-bold">
                Xuất bản
              </h2>
              <p className="flex items-center gap-2 text-sm font-medium" data-testid="policy-editor-state">
                <span
                  aria-hidden="true"
                  className={`size-2.5 rounded-full shrink-0 ${
                    editorState.tone === 'warning'
                      ? 'bg-[var(--warning-card-title)]'
                      : editorState.tone === 'primary'
                        ? 'bg-[var(--primary)]'
                        : 'bg-[var(--text-dim)]'
                  }`}
                />
                <span className={editorState.tone === 'warning' ? 'text-[var(--warning-card-title)]' : 'text-[var(--text-muted)]'}>
                  {editorState.text}
                </span>
              </p>

              <div className="flex flex-col gap-1.5">
                <PrimaryButton
                  className={`w-full min-h-11 justify-center ${focusRing}`}
                  onClick={() => openConfirm('publish')}
                  disabled={busy !== null || !canPublish}
                >
                  <Send className="size-4" />
                  Công bố phiên bản mới
                </PrimaryButton>
                <p className="text-[11px] text-center text-[var(--text-muted)]">Khách đã đồng ý bản cũ sẽ phải đồng ý lại.</p>
              </div>

              <SecondaryButton className={`w-full min-h-11 justify-center ${focusRing}`} onClick={handleSave} disabled={busy !== null || !dirty}>
                <Save className="size-4" />
                {busy === 'save' ? 'Đang lưu...' : 'Lưu nháp'}
              </SecondaryButton>

              {policy.draft && (
                <button
                  type="button"
                  onClick={() => openConfirm('discard')}
                  disabled={busy !== null}
                  className={`self-center min-h-10 px-3 rounded-lg inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--danger-text)] hover:bg-[var(--color-error-container)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors ${focusRing}`}
                >
                  <Trash2 className="size-4" />
                  Bỏ nháp
                </button>
              )}

              {policy.published && (
                <div className="mt-1 pt-4 border-t border-[var(--border-main)] flex flex-col gap-2">
                  <p className="text-xs font-bold text-[var(--danger-text)]">Vùng nguy hiểm</p>
                  <button
                    type="button"
                    onClick={() => openConfirm('reset')}
                    disabled={busy !== null}
                    className={`w-full min-h-10 px-3 rounded-xl border border-[var(--danger-text)]/50 text-[var(--danger-text)] hover:bg-[var(--color-error-container)] text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors ${focusRing}`}
                  >
                    <RotateCcw className="size-4" />
                    Dùng lại chính sách SPACEIN
                  </button>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Bỏ chính sách riêng của bãi, khách dùng {policy.defaultPolicy.clauses.length} điều SPACEIN.
                  </p>
                </div>
              )}
            </section>
          </Card>
        </div>

        {/* ── Composer ─────────────────────────────────────────────── */}
        <Card className="order-2 xl:order-none xl:col-start-1 xl:row-start-1 p-4 sm:p-5 flex flex-col gap-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">Soạn chính sách</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {policy.draft ? 'Đang sửa bản nháp đã lưu' : policy.published ? 'Bản nháp mới, bắt đầu từ chính sách đang áp dụng' : 'Bản nháp mới'}
              </p>
            </div>
            <div className="inline-flex p-1 rounded-xl border border-[var(--border-main)] bg-[var(--bg-surface-2)] text-sm font-semibold">
              <button type="button" aria-pressed={view === 'edit'} onClick={() => setView('edit')} className={segmentClass(view === 'edit')}>
                <PencilLine className="size-4" />
                Soạn thảo
              </button>
              <button type="button" aria-pressed={view === 'preview'} onClick={() => setView('preview')} className={segmentClass(view === 'preview')}>
                <Eye className="size-4" />
                Xem trước
              </button>
            </div>
          </div>

          {view === 'edit' ? (
            <>
              <div className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="policy-title" className="text-sm font-semibold">
                    Tiêu đề chính sách <span className="text-[var(--danger-text)]">*</span>
                  </label>
                  <CharCounter value={title} max={POLICY_LIMITS.titleMax} />
                </div>
                <input
                  id="policy-title"
                  value={title}
                  aria-required="true"
                  aria-invalid={fieldErrors.title ? true : undefined}
                  aria-describedby={fieldErrors.title ? 'policy-title-error' : undefined}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    touch();
                  }}
                  placeholder="Ví dụ: Nội quy bãi xe Nguyễn Huệ"
                  className={`w-full h-11 px-3.5 rounded-xl bg-[var(--bg-surface-2)] border text-base font-semibold transition-colors focus:ring-2 focus:ring-[var(--primary)]/25 ${inputText} ${
                    fieldErrors.title ? 'border-[var(--danger-text)]' : 'border-[var(--border-main)] focus:border-[var(--primary)]'
                  }`}
                />
                {fieldErrors.title && <FieldError id="policy-title-error" text={fieldErrors.title} />}
              </div>

              <p className="flex items-start gap-1.5 text-xs text-[var(--text-muted)]">
                <Info className="size-3.5 mt-0.5 shrink-0" />
                <span>
                  Viết <strong className="text-[var(--text-main)]">**chữ đậm**</strong> để nhấn mạnh · Enter để xuống dòng · tối đa{' '}
                  {POLICY_LIMITS.clausesMax} điều
                </span>
              </p>
              {fieldErrors.clauses && <Notice type="error" text={fieldErrors.clauses} />}

              <ol className="flex flex-col gap-3" aria-label="Điều khoản">
                {clauses.map((clause, index) => {
                  const titleError = fieldErrors[`clauses[${index}].title`];
                  const bodyError = fieldErrors[`clauses[${index}].body`];
                  const titleId = `clause-${clause.key}-title`;
                  const bodyId = `clause-${clause.key}-body`;
                  return (
                    <li
                      key={clause.key}
                      className={`rounded-xl border bg-[var(--bg-surface-2)]/40 transition-colors ${
                        titleError || bodyError
                          ? 'border-[var(--danger-text)]/60'
                          : 'border-[var(--border-main)] hover:border-[var(--primary)]/40 focus-within:border-[var(--primary)]/60'
                      }`}
                    >
                      {/* Below sm the title takes its own full-width row so the three action buttons do not crop it. */}
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:gap-2 p-2 pl-3">
                        <span
                          aria-hidden="true"
                          className="size-7 rounded-full bg-[var(--primary)] text-[var(--on-primary)] text-xs font-bold flex items-center justify-center shrink-0"
                        >
                          {index + 1}
                        </span>
                        <label htmlFor={titleId} className="sr-only">
                          Tiêu đề điều khoản {index + 1}
                        </label>
                        <input
                          id={titleId}
                          value={clause.title}
                          aria-invalid={titleError ? true : undefined}
                          aria-describedby={titleError ? `${titleId}-error` : undefined}
                          onChange={(e) => updateClause(index, { title: e.target.value })}
                          placeholder="Tiêu đề điều khoản"
                          className={`order-last basis-full sm:order-none sm:basis-auto sm:flex-1 min-w-0 h-10 px-2 rounded-lg bg-transparent border border-transparent hover:bg-[var(--bg-surface)] focus:bg-[var(--bg-surface)] focus:border-[var(--primary)] text-sm font-semibold transition-colors ${inputText}`}
                        />
                        <div className="flex items-center shrink-0 ml-auto">
                          <ClauseIconButton label={`Đưa điều khoản ${index + 1} lên`} disabled={index === 0} onClick={() => moveClause(index, -1)}>
                            <ArrowUp className="size-4" />
                          </ClauseIconButton>
                          <ClauseIconButton
                            label={`Đưa điều khoản ${index + 1} xuống`}
                            disabled={index === clauses.length - 1}
                            onClick={() => moveClause(index, 1)}
                          >
                            <ArrowDown className="size-4" />
                          </ClauseIconButton>
                          <ClauseIconButton label={`Xoá điều khoản ${index + 1}`} danger disabled={clauses.length <= 1} onClick={() => removeClause(index)}>
                            <Trash2 className="size-4" />
                          </ClauseIconButton>
                        </div>
                      </div>
                      {titleError && <FieldError id={`${titleId}-error`} text={titleError} className="px-3 sm:pl-12 -mt-1 pb-1" />}

                      <div className="px-3 pb-3 sm:pl-12 flex flex-col gap-1.5">
                        <label htmlFor={bodyId} className="sr-only">
                          Nội dung điều khoản {index + 1}
                        </label>
                        <AutoGrowTextArea
                          id={bodyId}
                          value={clause.body}
                          aria-invalid={bodyError ? true : undefined}
                          aria-describedby={bodyError ? `${bodyId}-error` : undefined}
                          onChange={(e) => updateClause(index, { body: e.target.value })}
                          placeholder="Ví dụ: Di chuyển **dưới 5 km/h** trong bãi."
                          className={`block w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border text-sm leading-relaxed transition-colors focus:ring-2 focus:ring-[var(--primary)]/25 ${inputText} ${
                            bodyError ? 'border-[var(--danger-text)]' : 'border-[var(--border-main)] focus:border-[var(--primary)]'
                          }`}
                        />
                        {/* Under the field, not over it: an overlaid counter covered the last line of long text. */}
                        <CharCounter value={clause.body} max={POLICY_LIMITS.clauseBodyMax} className="self-end" />
                        {bodyError && <FieldError id={`${bodyId}-error`} text={bodyError} />}
                      </div>
                    </li>
                  );
                })}
              </ol>

              <button
                type="button"
                onClick={addClause}
                disabled={clauses.length >= POLICY_LIMITS.clausesMax}
                className={`w-full min-h-11 rounded-xl ${dashedBorder} text-sm font-semibold text-[var(--text-muted)] hover:text-[var(--primary)] hover:border-[var(--primary)] hover:bg-[var(--primary-soft)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${focusRing}`}
              >
                <Plus className="size-4" />
                Thêm điều khoản
              </button>
            </>
          ) : (
            <div className="flex flex-col gap-3" data-testid="policy-preview">
              <p className="text-xs text-[var(--text-muted)]">
                Khách sẽ thấy như sau khi bạn công bố · Tiêu đề chính sách:{' '}
                <span className="font-semibold text-[var(--text-main)]">{title.trim() || 'Chưa có tiêu đề'}</span>
              </p>
              <GuestPolicyFrame title={guestPolicyTitle(true, lotName)} clauses={previewClauses} />
            </div>
          )}
        </Card>

        {/* ── History ──────────────────────────────────────────────── */}
        <div className="order-4 xl:order-none xl:col-start-1 xl:row-start-2 min-w-0">
          <PolicyHistoryCard lotId={lotId} history={history} onRetry={onRetryHistory} onReuse={handleReuseVersion} />
        </div>
      </div>

      {/* Phones and tablets: the publish card is far below the editor, keep the two main actions at hand */}
      {dirty && (
        <div
          role="region"
          aria-label="Thao tác nhanh"
          className="xl:hidden fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-main)] bg-[var(--bg-surface)]/95 backdrop-blur-sm"
        >
          <div className="max-w-[1440px] mx-auto px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] flex items-center gap-2">
            <span aria-hidden="true" className="size-2.5 rounded-full bg-[var(--warning-card-title)] shrink-0" />
            <span className="flex-1 min-w-0 truncate text-xs font-semibold text-[var(--warning-card-title)]">Chưa lưu</span>
            <SecondaryButton className={`min-h-10 ${focusRing}`} onClick={handleSave} disabled={busy !== null}>
              <Save className="size-4" />
              {busy === 'save' ? 'Đang lưu...' : 'Lưu nháp'}
            </SecondaryButton>
            <PrimaryButton className={`min-h-10 ${focusRing}`} onClick={() => openConfirm('publish')} disabled={busy !== null}>
              <Send className="size-4" />
              Công bố
            </PrimaryButton>
          </div>
        </div>
      )}

      {confirm && (
        <ConfirmDialog
          title={
            confirm.kind === 'publish'
              ? 'Công bố chính sách mới?'
              : confirm.kind === 'discard'
                ? 'Bỏ bản nháp?'
                : confirm.kind === 'reset'
                  ? 'Dùng chính sách SPACEIN?'
                  : 'Thay nội dung đang soạn?'
          }
          message={
            confirm.kind === 'publish'
              ? 'Công bố sẽ tạo phiên bản mới và áp dụng ngay. Khách đã đồng ý bản cũ sẽ phải đọc và đồng ý lại ở lần đặt chỗ tiếp theo. Phiên bản đã công bố không sửa được.'
              : confirm.kind === 'discard'
                ? 'Bản nháp đã lưu sẽ bị bỏ. Chính sách đang áp dụng không thay đổi.'
                : confirm.kind === 'reset'
                  ? 'Bãi sẽ bỏ chính sách riêng và áp dụng chính sách SPACEIN. Khách chưa đồng ý chính sách SPACEIN sẽ phải đồng ý trước khi đặt chỗ.'
                  : 'Nội dung đang có trong trình soạn sẽ được thay bằng nội dung mới (chưa lưu cho tới khi bạn bấm Lưu nháp).'
          }
          confirmLabel={
            confirm.kind === 'publish'
              ? 'Công bố'
              : confirm.kind === 'discard'
                ? 'Bỏ nháp'
                : confirm.kind === 'reset'
                  ? 'Dùng chính sách SPACEIN'
                  : 'Thay nội dung'
          }
          danger={confirm.kind === 'discard' || confirm.kind === 'reset'}
          busy={busy !== null}
          error={confirmError}
          onConfirm={() => void runConfirmed()}
          onClose={() => setConfirm(null)}
        />
      )}
    </>
  );
};

/** Published versions of the lot's own policy, newest first, on a small timeline; a row opens its full text. */
const PolicyHistoryCard: React.FC<{
  lotId: string;
  history: ApiData<PolicyHistoryItem[]>;
  onRetry: () => void;
  onReuse: (version: PolicyVersionDetail) => void;
}> = ({ lotId, history, onRetry, onReuse }) => {
  const [visibleCount, setVisibleCount] = useState(HISTORY_PAGE_SIZE);
  const [openItem, setOpenItem] = useState<PolicyHistoryItem | null>(null);
  // Stable, so the dialog's Esc/focus effect runs once per open rather than on every render
  const closeDialog = useCallback(() => setOpenItem(null), []);
  const items = history.data ?? [];
  const visibleItems = items.slice(0, visibleCount);

  return (
    <Card className="p-4 sm:p-5">
      <section className="flex flex-col gap-3" aria-labelledby="policy-history-heading" data-testid="policy-history">
        <div className="flex items-start gap-2.5">
          <History className="size-5 mt-0.5 text-[var(--primary)] shrink-0" />
          <div>
            <h2 id="policy-history-heading" tabIndex={-1} className="text-base font-bold scroll-mt-28 outline-none">
              Lịch sử phiên bản
            </h2>
            {items.length > 0 && (
              <p className="text-xs text-[var(--text-muted)] mt-0.5">Bấm một phiên bản để xem toàn văn hoặc dùng lại làm bản nháp.</p>
            )}
          </div>
        </div>

        {!history.data ? (
          history.error ? (
            <div className="flex flex-col items-start gap-2">
              <Notice type="error" text={history.error} />
              <SecondaryButton onClick={onRetry}>
                <RotateCcw className="size-4" />
                Thử lại
              </SecondaryButton>
            </div>
          ) : (
            <Spinner text="Đang tải lịch sử..." />
          )
        ) : items.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">Bãi chưa công bố chính sách riêng nào.</p>
        ) : (
          <>
            {/* A failed refetch keeps the previous list on screen */}
            {history.error && <Notice type="error" text={history.error} />}
            <ul className="flex flex-col" aria-label="Các phiên bản đã công bố">
              {visibleItems.map((item, index) => {
                const current = item.status === 'Published';
                const last = index === visibleItems.length - 1;
                return (
                  <li key={item.policyVersionId} className="relative pl-6">
                    {/* Timeline: a line through the dots, green dot for the version in force */}
                    {!last && <span aria-hidden="true" className="absolute left-[7px] top-6 -bottom-6 w-px bg-[var(--text-dim)]/30" />}
                    <span
                      aria-hidden="true"
                      className={`absolute left-[2px] top-[18px] size-3 rounded-full ring-4 ring-[var(--bg-surface)] ${
                        current ? 'bg-[var(--primary)]' : 'bg-[var(--text-dim)]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setOpenItem(item)}
                      data-testid={`policy-history-${item.versionNumber}`}
                      className={`w-full text-left px-3 py-2.5 rounded-xl hover:bg-[var(--bg-surface-2)] transition-colors cursor-pointer flex items-center gap-3 ${focusRing}`}
                    >
                      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold break-words">
                            v{item.versionNumber} · {item.title}
                          </span>
                          {current && (
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold border border-[var(--primary)]/30 bg-[var(--primary-soft)] text-[var(--primary)]">
                              Đang áp dụng
                            </span>
                          )}
                        </span>
                        <span className="text-xs text-[var(--text-muted)]">
                          Công bố {formatPolicyDate(item.publishedAt, true)}
                          {!current && (item.supersededAt ? ` · Thay ngày ${formatPolicyDate(item.supersededAt, true)}` : ' · Đã được thay')}
                          {` · ${item.clauseCount} điều khoản · ${item.acceptanceCount} khách đã đồng ý`}
                        </span>
                      </span>
                      <ChevronRight className="size-4 text-[var(--text-muted)] shrink-0" />
                    </button>
                  </li>
                );
              })}
            </ul>
            {items.length > visibleCount && (
              <div className="pl-6">
                <SecondaryButton className={focusRing} onClick={() => setVisibleCount((n) => n + HISTORY_PAGE_SIZE)}>
                  Xem thêm ({items.length - visibleCount})
                </SecondaryButton>
              </div>
            )}
          </>
        )}
      </section>

      {openItem && (
        <PolicyVersionDialog
          key={openItem.policyVersionId}
          lotId={lotId}
          item={openItem}
          onClose={closeDialog}
          onReuse={(version) => {
            setOpenItem(null);
            onReuse(version);
          }}
        />
      )}
    </Card>
  );
};

/**
 * Modal frame of this page (title, optional subtitle and icon, scrolling body, footer). Rendered into
 * document.body so the sticky side column (its own stacking context) cannot trap it under the header.
 * Focus moves to the close button, Tab stays inside, Esc closes, focus returns to the opener.
 */
const PageDialog: React.FC<{
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
  wide?: boolean;
}> = ({ title, subtitle, icon, onClose, footer, children, wide = false }) => {
  const titleId = useId();
  // Keeps onClose in a ref: an inline onClose must not re-run the focus effect on every keystroke
  const dialogRef = useModalA11y<HTMLDivElement>(onClose);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" role="presentation">
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`w-full ${wide ? 'max-w-5xl' : 'max-w-3xl'} max-h-[92vh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-main)] shadow-2xl text-[var(--text-main)] font-['Be_Vietnam_Pro',sans-serif]`}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border-main)]">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && (
              <span className="size-9 rounded-xl bg-[var(--primary-soft)] text-[var(--primary)] flex items-center justify-center shrink-0">{icon}</span>
            )}
            <div className="min-w-0">
              <h3 id={titleId} className="text-base font-bold break-words">
                {title}
              </h3>
              {subtitle && <p className="text-sm text-[var(--text-muted)] break-words">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            title="Đóng"
            className={`size-10 shrink-0 rounded-lg inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-2)] cursor-pointer ${focusRing}`}
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="px-5 py-4 overflow-y-auto flex flex-col gap-3">{children}</div>

        {footer && <div className="px-5 py-3 border-t border-[var(--border-main)] flex flex-wrap items-center justify-end gap-2">{footer}</div>}
      </div>
    </div>,
    document.body
  );
};

/** Full text of one published version; mounted per version so another version's text never shows while loading. */
const PolicyVersionDialog: React.FC<{
  lotId: string;
  item: PolicyHistoryItem;
  onClose: () => void;
  onReuse: (version: PolicyVersionDetail) => void;
}> = ({ lotId, item, onClose, onReuse }) => {
  const query = useApiQuery([lotId, item.policyVersionId], fetchPolicyVersion, 0, 'Không tải được phiên bản chính sách.');
  const detail = query.data;

  const status = detail?.status ?? item.status;
  const supersededAt = detail ? detail.supersededAt : item.supersededAt;

  return (
    <PageDialog
      title={`Phiên bản ${item.versionNumber}`}
      subtitle={detail?.title ?? item.title}
      onClose={onClose}
      footer={
        <PrimaryButton className={`min-h-10 ${focusRing}`} onClick={() => detail && onReuse(detail)} disabled={!detail}>
          <Copy className="size-4" />
          Dùng lại làm bản nháp
        </PrimaryButton>
      }
    >
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs">
        <div className="flex gap-1">
          <dt className="text-[var(--text-muted)]">Công bố:</dt>
          <dd className="font-semibold">{formatPolicyDate(detail?.publishedAt ?? item.publishedAt, true)}</dd>
        </div>
        <div className="flex gap-1">
          <dt className="text-[var(--text-muted)]">Trạng thái:</dt>
          <dd className="font-semibold">
            {status === 'Published'
              ? 'Đang áp dụng'
              : supersededAt
                ? `Thay ngày ${formatPolicyDate(supersededAt, true)}`
                : 'Đã được thay'}
          </dd>
        </div>
        <div className="flex gap-1">
          <dt className="text-[var(--text-muted)]">Số điều khoản:</dt>
          <dd className="font-semibold">{detail?.clauses.length ?? item.clauseCount}</dd>
        </div>
        <div className="flex gap-1">
          <dt className="text-[var(--text-muted)]">Khách đã đồng ý:</dt>
          <dd className="font-semibold">{detail?.acceptanceCount ?? item.acceptanceCount}</dd>
        </div>
        {detail?.contentHash && (
          <div className="flex gap-1 sm:col-span-2">
            <dt className="text-[var(--text-muted)]">Mã đối chiếu:</dt>
            <dd className="font-semibold tracking-wide break-all" title={detail.contentHash} data-testid="policy-version-hash">
              {detail.contentHash.slice(0, 12)}
            </dd>
          </div>
        )}
      </dl>

      {detail ? (
        <ParkingPolicyContent clauses={detail.clauses} className="text-xs sm:text-sm" />
      ) : query.error ? (
        <Notice type="error" text={query.error} />
      ) : (
        <Spinner text="Đang tải nội dung..." />
      )}
    </PageDialog>
  );
};

/** 40px icon button of a clause card (move up/down, delete). */
const ClauseIconButton: React.FC<{
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}> = ({ label, onClick, disabled, danger, children }) => (
  <button
    type="button"
    title={label}
    aria-label={label}
    disabled={disabled}
    onClick={onClick}
    className={`size-10 inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent ${focusRing} ${
      danger
        ? 'text-[var(--text-muted)] hover:text-[var(--danger-text)] hover:bg-[var(--color-error-container)]'
        : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface)]'
    }`}
  >
    {children}
  </button>
);

export default ManagerPolicyPage;
