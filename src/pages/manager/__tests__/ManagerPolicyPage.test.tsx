import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import ManagerPolicyPage from '../ManagerPolicyPage';
import { ParkingLotService } from '@/services/api/parking-lot.service';
import { parkingPolicyService } from '@/services/api/parking-policy.service';
import { ApiError } from '@/services/api/apiClient';
import { useUserStore } from '@/stores/useUserStore';
import type {
  LotPolicy,
  LotPolicyDraft,
  ManagerLotPolicy,
  PolicyHistoryItem,
  PolicyVersionDetail,
} from '@/domain/entities/parking-policy.entity';

const defaultPolicy: LotPolicy = {
  policyVersionId: 'default-v1',
  lotId: null,
  isDefault: true,
  versionNumber: 1,
  title: 'Quy định bãi đỗ xe & Chính sách SPACEIN',
  clauses: [
    { title: 'Tốc độ', body: 'Đi **dưới 5 km/h**.' },
    { title: 'Hàng cấm', body: 'Không mang chất cháy nổ.' },
  ],
  publishedAt: '2026-11-01T00:00:00Z',
};

const state = (overrides: Partial<ManagerLotPolicy> = {}): ManagerLotPolicy => ({
  published: null,
  draft: null,
  defaultPolicy,
  ...overrides,
});

const lots = {
  items: [
    { id: 'lot-1', code: 'LOT-1', name: 'Bãi A', isActive: true },
    { id: 'lot-2', code: 'LOT-2', name: 'Bãi B', isActive: true },
  ],
  page: 1,
  pageSize: 50,
  totalCount: 2,
  totalPages: 1,
};

const renderPage = (url = '/manager/policy') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ManagerPolicyPage />
    </MemoryRouter>
  );

/** The "Xuất bản" card; the phone action bar repeats its buttons while there are unsaved changes. */
const publishPanel = () => screen.getByRole('region', { name: 'Xuất bản' });

/** Opens the collapsed "Hoặc dán nội dung" box of the import card. */
const openPasteBox = () => fireEvent.click(screen.getByRole('button', { name: /Hoặc dán nội dung/ }));

describe('ManagerPolicyPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useUserStore.getState().login({ name: 'Chủ bãi', role: 'manager' });
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots as any);
    vi.spyOn(parkingPolicyService, 'getPolicyHistory').mockResolvedValue([]);
  });

  it('says the lot uses the SPACEIN policy and switches lots', async () => {
    const getSpy = vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());

    renderPage();

    expect(await screen.findByTestId('policy-status')).toHaveTextContent('Đang dùng chính sách SPACEIN');
    expect(getSpy).toHaveBeenCalledWith('lot-1');

    fireEvent.click(screen.getByRole('button', { name: /Bãi B/ }));
    await waitFor(() => expect(getSpy).toHaveBeenLastCalledWith('lot-2'));
  });

  it('asks before switching lot when the editor has unsaved changes', async () => {
    const getSpy = vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());

    renderPage();
    await screen.findByTestId('policy-status');
    fireEvent.change(screen.getByLabelText(/Tiêu đề chính sách/), { target: { value: 'Chưa lưu' } });
    fireEvent.click(screen.getByRole('button', { name: /Bãi B/ }));

    const dialog = screen.getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    expect(screen.getByLabelText(/Tiêu đề chính sách/)).toHaveValue('Chưa lưu');
    expect(getSpy).not.toHaveBeenCalledWith('lot-2');

    fireEvent.click(screen.getByRole('button', { name: /Bãi B/ }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' })).getByRole('button', { name: 'Chuyển bãi' }));
    await waitFor(() => expect(getSpy).toHaveBeenLastCalledWith('lot-2'));
    expect(await screen.findByLabelText(/Tiêu đề chính sách/)).toHaveValue('');

    // Clean editor: switching back needs no confirmation
    fireEvent.click(screen.getByRole('button', { name: /Bãi A/ }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(getSpy).toHaveBeenLastCalledWith('lot-1'));
  });

  it('shows the published version with its date in Vietnam time and preloads it into the editor', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(
      state({
        published: {
          ...defaultPolicy,
          policyVersionId: 'lot-v2',
          lotId: 'lot-1',
          isDefault: false,
          versionNumber: 2,
          title: 'Nội quy bãi A',
          publishedAt: '2026-11-16T18:30:00Z',
        },
      })
    );

    renderPage();

    const status = await screen.findByTestId('policy-status');
    expect(status).toHaveTextContent('Đang áp dụng · Chính sách riêng v2');
    expect(status).toHaveTextContent('Công bố 17/11/2026 01:30');
    expect(screen.getByLabelText(/Tiêu đề chính sách/)).toHaveValue('Nội quy bãi A');
    expect(screen.getByRole('button', { name: /Dùng lại chính sách SPACEIN/ })).toBeInTheDocument();
  });

  it('shows an error with a retry button when the policy cannot be loaded', async () => {
    const getSpy = vi
      .spyOn(parkingPolicyService, 'getManagerPolicy')
      .mockRejectedValueOnce(new ApiError('Bạn không quản lý bãi này.', 403))
      .mockResolvedValue(state());

    renderPage();

    expect(await screen.findByText('Bạn không quản lý bãi này.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/ }));
    expect(await screen.findByTestId('policy-status')).toHaveTextContent('Đang dùng chính sách SPACEIN');
    expect(getSpy).toHaveBeenCalledTimes(2);
  });

  it('opens the paste box in a wide dialog that shares its text and can split from there', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());
    renderPage();
    await screen.findByTestId('policy-status');
    openPasteBox();

    fireEvent.change(screen.getByLabelText('Dán nội dung từ PDF/Word'), { target: { value: 'Điều 1. A\nNội dung A.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to ô dán nội dung' }));

    const dialog = screen.getByRole('dialog', { name: 'Dán nội dung chính sách' });
    const big = within(dialog).getByLabelText('Dán nội dung chính sách (ô lớn)');
    expect(big).toHaveValue('Điều 1. A\nNội dung A.');
    fireEvent.change(big, { target: { value: 'Điều 1. A\nNội dung A.\nĐiều 2. B\nNội dung B.' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Tách điều khoản tự động/ }));

    expect(screen.queryByRole('dialog', { name: 'Dán nội dung chính sách' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Dán nội dung từ PDF/Word')).toHaveValue('Điều 1. A\nNội dung A.\nĐiều 2. B\nNội dung B.');
    expect(within(screen.getByRole('list', { name: 'Điều khoản' })).getAllByRole('listitem')).toHaveLength(2);
  });

  it('splits pasted text into clauses without saving, then saves the draft', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());
    const saveSpy = vi.spyOn(parkingPolicyService, 'saveDraft').mockImplementation(async (_lotId, request) =>
      state({ draft: { ...defaultPolicy, ...request, policyVersionId: 'draft-1', lotId: 'lot-1', isDefault: false, publishedAt: null, updatedAt: '2026-11-17T02:00:00Z' } })
    );

    renderPage();
    await screen.findByTestId('policy-status');

    openPasteBox();
    fireEvent.change(screen.getByLabelText('Dán nội dung từ PDF/Word'), {
      target: { value: 'Điều 1. Giờ mở cửa\nMở cửa 6:00 – 22:00.\nĐiều 2. Hàng cấm\nKhông mang chất cháy nổ.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Tách điều khoản tự động/ }));

    expect(screen.getByText(/Đã tách 2 điều khoản/)).toBeInTheDocument();
    expect(saveSpy).not.toHaveBeenCalled();
    const clauses = within(screen.getByRole('list', { name: 'Điều khoản' })).getAllByRole('listitem');
    expect(clauses).toHaveLength(2);
    expect(within(clauses[1]).getByLabelText(/^Tiêu đề/)).toHaveValue('Hàng cấm');
    expect(within(clauses[1]).getByLabelText(/^Nội dung/)).toHaveValue('Không mang chất cháy nổ.');

    // The title is still empty: client validation stops the request
    fireEvent.click(within(publishPanel()).getByRole('button', { name: /Lưu nháp/ }));
    expect(await screen.findByText('Vui lòng nhập tiêu đề chính sách.')).toBeInTheDocument();
    expect(saveSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Tiêu đề chính sách/), { target: { value: '  Nội quy bãi A ' } });
    fireEvent.click(within(publishPanel()).getByRole('button', { name: /Lưu nháp/ }));

    await waitFor(() =>
      expect(saveSpy).toHaveBeenCalledWith('lot-1', {
        title: 'Nội quy bãi A',
        clauses: [
          { title: 'Giờ mở cửa', body: 'Mở cửa 6:00 – 22:00.' },
          { title: 'Hàng cấm', body: 'Không mang chất cháy nổ.' },
        ],
      })
    );
    expect(await screen.findByText(/Đã lưu bản nháp/)).toBeInTheDocument();
    expect(screen.getByText('Bản nháp chưa công bố')).toBeInTheDocument();
    expect(screen.getByTestId('policy-editor-state')).toHaveTextContent(/^Đã lưu nháp lúc 17\/11\/2026 09:00$/);
  });

  it('uses a lone heading line before the first clause as the policy title', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());

    renderPage();
    await screen.findByTestId('policy-status');

    openPasteBox();
    fireEvent.change(screen.getByLabelText('Dán nội dung từ PDF/Word'), {
      target: { value: 'NỘI QUY BÃI XE A\nĐiều 1. Giờ mở cửa\nMở cửa 6:00 – 22:00.\nĐiều 2. Hàng cấm\nKhông mang chất cháy nổ.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Tách điều khoản tự động/ }));

    expect(screen.getByText(/Đã tách 2 điều khoản/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Tiêu đề chính sách/)).toHaveValue('NỘI QUY BÃI XE A');
    const clauses = within(screen.getByRole('list', { name: 'Điều khoản' })).getAllByRole('listitem');
    expect(clauses).toHaveLength(2);
    expect(within(clauses[0]).getByLabelText(/^Tiêu đề/)).toHaveValue('Giờ mở cửa');
  });

  it('reads an uploaded .txt file in the browser and splits it like a paste, without saving', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());
    const saveSpy = vi.spyOn(parkingPolicyService, 'saveDraft');

    renderPage();
    await screen.findByTestId('policy-status');

    const file = new File(['NỘI QUY BÃI XE A\nĐiều 1. Giờ mở cửa\nMở cửa 6:00 – 22:00.\nĐiều 2. Hàng cấm\nKhông mang chất cháy nổ.'], 'noi-quy.txt', {
      type: 'text/plain',
    });
    fireEvent.change(screen.getByTestId('policy-file-input'), { target: { files: [file] } });

    expect(await screen.findByText(/Đã tách 2 điều khoản và lấy tiêu đề từ dòng đầu/)).toBeInTheDocument();
    expect(screen.getByLabelText('Dán nội dung từ PDF/Word')).toHaveValue(
      'NỘI QUY BÃI XE A\nĐiều 1. Giờ mở cửa\nMở cửa 6:00 – 22:00.\nĐiều 2. Hàng cấm\nKhông mang chất cháy nổ.'
    );
    expect(screen.getByLabelText(/Tiêu đề chính sách/)).toHaveValue('NỘI QUY BÃI XE A');
    const clauses = within(screen.getByRole('list', { name: 'Điều khoản' })).getAllByRole('listitem');
    expect(clauses).toHaveLength(2);
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('keeps the editor and the paste box unchanged when the replace dialog is cancelled after an upload', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());
    renderPage();
    await screen.findByTestId('policy-status');
    fireEvent.change(screen.getByLabelText(/Tiêu đề chính sách/), { target: { value: 'Nội quy đang soạn' } });
    openPasteBox();
    fireEvent.change(screen.getByLabelText('Dán nội dung từ PDF/Word'), { target: { value: 'chữ cũ' } });

    const file = new File(['NỘI QUY MỚI\nĐiều 1. A\nNội dung A.'], 'moi.txt', { type: 'text/plain' });
    fireEvent.change(screen.getByTestId('policy-file-input'), { target: { files: [file] } });
    const dialog = await screen.findByRole('dialog', { name: 'Thay nội dung đang soạn?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));

    expect(screen.getByLabelText(/Tiêu đề chính sách/)).toHaveValue('Nội quy đang soạn');
    expect(screen.getByLabelText('Dán nội dung từ PDF/Word')).toHaveValue('chữ cũ');
  });

  it('names the intro lines it left out, so clause 1 of the file stays clause 1', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());
    renderPage();
    await screen.findByTestId('policy-status');

    const file = new File(['NỘI QUY BÃI A\nÁp dụng từ 01/12/2026\n1. Giờ mở cửa\nMở 24/7.'], 'a.txt', { type: 'text/plain' });
    fireEvent.change(screen.getByTestId('policy-file-input'), { target: { files: [file] } });

    expect(await screen.findByText(/Đã bỏ phần giới thiệu trước Điều 1: “Áp dụng từ 01\/12\/2026”/)).toBeInTheDocument();
    const clauses = within(screen.getByRole('list', { name: 'Điều khoản' })).getAllByRole('listitem');
    expect(clauses).toHaveLength(1);
    expect(within(clauses[0]).getByLabelText(/^Tiêu đề/)).toHaveValue('Giờ mở cửa');
  });

  it('shows the reason when an uploaded file cannot be read', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());

    renderPage();
    await screen.findByTestId('policy-status');

    const notPdf = new File(['<html>not a pdf</html>'], 'noi-quy.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByTestId('policy-file-input'), { target: { files: [notPdf] } });

    expect(await screen.findByText('File không phải PDF hợp lệ.')).toBeInTheDocument();
  });

  it('shows server field errors next to the clause', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());
    vi.spyOn(parkingPolicyService, 'saveDraft').mockRejectedValue(
      new ApiError('Dữ liệu không hợp lệ.', 400, { 'Clauses[0].Body': ['Nội dung có ký tự không hợp lệ.'] })
    );

    renderPage();
    await screen.findByTestId('policy-status');
    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu từ chính sách SPACEIN/ }));
    fireEvent.click(within(publishPanel()).getByRole('button', { name: /Lưu nháp/ }));

    expect(await screen.findByText('Nội dung có ký tự không hợp lệ.')).toBeInTheDocument();
  });

  it('moves and removes clauses, and previews them like the customer sees them', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());

    renderPage();
    await screen.findByTestId('policy-status');
    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu từ chính sách SPACEIN/ }));
    expect(screen.getByLabelText(/Tiêu đề chính sách/)).toHaveValue(defaultPolicy.title);

    fireEvent.click(screen.getByRole('button', { name: 'Đưa điều khoản 2 lên' }));
    let clauses = within(screen.getByRole('list', { name: 'Điều khoản' })).getAllByRole('listitem');
    expect(within(clauses[0]).getByLabelText(/^Tiêu đề/)).toHaveValue('Hàng cấm');

    fireEvent.click(screen.getByRole('button', { name: 'Xoá điều khoản 1' }));
    clauses = within(screen.getByRole('list', { name: 'Điều khoản' })).getAllByRole('listitem');
    expect(clauses).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Xoá điều khoản 1' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /Xem trước/ }));
    const preview = screen.getByTestId('policy-preview');
    expect(within(preview).getByText('dưới 5 km/h').tagName).toBe('STRONG');
  });

  it('asks before replacing content already in the editor', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());

    renderPage();
    await screen.findByTestId('policy-status');
    fireEvent.change(screen.getByLabelText(/Tiêu đề chính sách/), { target: { value: 'Của tôi' } });
    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu từ chính sách SPACEIN/ }));

    const dialog = screen.getByRole('dialog', { name: 'Thay nội dung đang soạn?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    expect(screen.getByLabelText(/Tiêu đề chính sách/)).toHaveValue('Của tôi');
  });

  it('publishes the draft only after confirming that customers must accept again', async () => {
    const draftState = state({
      draft: {
        ...defaultPolicy,
        policyVersionId: 'draft-1',
        lotId: 'lot-1',
        isDefault: false,
        title: 'Nội quy bãi A',
        publishedAt: null,
        updatedAt: '2026-11-17T02:00:00Z',
      },
    });
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(draftState);
    const saveSpy = vi.spyOn(parkingPolicyService, 'saveDraft');
    const publishSpy = vi.spyOn(parkingPolicyService, 'publishDraft').mockResolvedValue(
      state({
        published: { ...draftState.draft!, policyVersionId: 'lot-v1', versionNumber: 1, publishedAt: '2026-11-17T03:00:00Z' },
      })
    );

    renderPage();
    await screen.findByTestId('policy-status');
    fireEvent.click(within(publishPanel()).getByRole('button', { name: 'Công bố phiên bản mới' }));

    const dialog = screen.getByRole('dialog', { name: 'Công bố chính sách mới?' });
    expect(dialog).toHaveTextContent(/Khách đã đồng ý bản cũ sẽ phải đọc và đồng ý lại/);
    expect(publishSpy).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Công bố' }));

    await waitFor(() => expect(publishSpy).toHaveBeenCalledWith('lot-1'));
    expect(saveSpy).not.toHaveBeenCalled();
    expect(await screen.findByText('Đã công bố chính sách phiên bản 1.')).toBeInTheDocument();
    expect(screen.getByTestId('policy-status')).toHaveTextContent('Chính sách riêng v1');
    expect(screen.getByTestId('policy-status')).toHaveTextContent('Công bố 17/11/2026 10:00');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('keeps the dialog open with the server message when publishing fails', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(
      state({
        draft: { ...defaultPolicy, policyVersionId: 'd', lotId: 'lot-1', isDefault: false, publishedAt: null, updatedAt: '2026-11-17T02:00:00Z' },
      })
    );
    // A plain server error stays in the dialog; a draft changed elsewhere reloads the page (see below)
    vi.spyOn(parkingPolicyService, 'publishDraft').mockRejectedValue(new ApiError('Máy chủ đang bận, vui lòng thử lại.', 503));

    renderPage();
    await screen.findByTestId('policy-status');
    fireEvent.click(within(publishPanel()).getByRole('button', { name: 'Công bố phiên bản mới' }));
    const dialog = screen.getByRole('dialog', { name: 'Công bố chính sách mới?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Công bố' }));

    expect(await within(dialog).findByText('Máy chủ đang bận, vui lòng thử lại.')).toBeInTheDocument();
  });

  it('goes back to the SPACEIN policy after confirming', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(
      state({ published: { ...defaultPolicy, policyVersionId: 'lot-v1', lotId: 'lot-1', isDefault: false } })
    );
    const resetSpy = vi.spyOn(parkingPolicyService, 'resetToDefault').mockResolvedValue(state());

    renderPage();
    await screen.findByTestId('policy-status');
    fireEvent.click(screen.getByRole('button', { name: /Dùng lại chính sách SPACEIN/ }));
    const dialog = screen.getByRole('dialog', { name: 'Dùng chính sách SPACEIN?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Dùng chính sách SPACEIN' }));

    await waitFor(() => expect(resetSpy).toHaveBeenCalledWith('lot-1'));
    expect(await screen.findByText('Bãi đã chuyển về chính sách SPACEIN.')).toBeInTheDocument();
    expect(screen.getByTestId('policy-status')).toHaveTextContent('Đang dùng chính sách SPACEIN');
  });

  it('reads a file dropped on the dropzone like a chosen file', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());
    const saveSpy = vi.spyOn(parkingPolicyService, 'saveDraft');

    renderPage();
    await screen.findByTestId('policy-status');
    // The paste box starts collapsed
    expect(screen.queryByLabelText('Dán nội dung từ PDF/Word')).not.toBeInTheDocument();

    const text = 'NỘI QUY BÃI XE A\nĐiều 1. Giờ mở cửa\nMở cửa 6:00 – 22:00.\nĐiều 2. Hàng cấm\nKhông mang chất cháy nổ.';
    const file = new File([text], 'noi-quy.txt', { type: 'text/plain' });
    const dropzone = screen.getByTestId('policy-dropzone');
    fireEvent.dragEnter(dropzone, { dataTransfer: { files: [file] } });
    fireEvent.dragOver(dropzone, { dataTransfer: { files: [file] } });
    fireEvent.drop(dropzone, { dataTransfer: { files: [file] } });

    expect(await screen.findByText(/Đã tách 2 điều khoản và lấy tiêu đề từ dòng đầu/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hoặc dán nội dung/ })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Dán nội dung từ PDF/Word')).toHaveValue(text);
    expect(screen.getByLabelText(/Tiêu đề chính sách/)).toHaveValue('NỘI QUY BÃI XE A');
    expect(within(screen.getByRole('list', { name: 'Điều khoản' })).getAllByRole('listitem')).toHaveLength(2);
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('shows the policy in force the way customers see it with "Xem như khách"', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(
      state({
        published: {
          ...defaultPolicy,
          policyVersionId: 'lot-v1',
          lotId: 'lot-1',
          isDefault: false,
          title: 'Nội quy bãi A',
          clauses: [{ title: 'Giờ mở cửa', body: 'Mở cửa **6:00 – 22:00**.' }],
        },
      })
    );

    renderPage();
    await screen.findByTestId('policy-status');
    fireEvent.click(screen.getByRole('button', { name: /Xem như khách/ }));

    const dialog = screen.getByRole('dialog', { name: 'Quy định bãi đỗ xe – Bãi A' });
    expect(dialog).toHaveTextContent('1 điều khoản bắt buộc');
    expect(within(dialog).getByText('Giờ mở cửa')).toBeInTheDocument();
    expect(within(dialog).getByText('6:00 – 22:00').tagName).toBe('STRONG');

    // Esc is handled inside the dialog, where focus is (the close button)
    fireEvent.keyDown(document.activeElement ?? document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the SPACEIN policy in "Xem như khách" when the lot has no own policy', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());

    renderPage();
    await screen.findByTestId('policy-status');
    fireEvent.click(screen.getByRole('button', { name: /Xem như khách/ }));

    const dialog = screen.getByRole('dialog', { name: 'Quy định bãi đỗ xe & Chính sách SPACEIN' });
    expect(within(dialog).getByText('Hàng cấm')).toBeInTheDocument();
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Đóng' })[0]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('tells in the publish card that there are unsaved changes, with quick actions for small screens', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());

    renderPage();
    await screen.findByTestId('policy-status');
    expect(within(publishPanel()).getByText('Chưa có thay đổi')).toBeInTheDocument();
    expect(within(publishPanel()).getByRole('button', { name: /Lưu nháp/ })).toBeDisabled();
    expect(within(publishPanel()).getByRole('button', { name: 'Công bố phiên bản mới' })).toBeDisabled();
    expect(screen.queryByRole('region', { name: 'Thao tác nhanh' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Tiêu đề chính sách/), { target: { value: 'Nội quy' } });

    expect(within(publishPanel()).getByText('Có thay đổi chưa lưu')).toBeInTheDocument();
    expect(within(publishPanel()).getByRole('button', { name: /Lưu nháp/ })).toBeEnabled();
    const quickBar = screen.getByRole('region', { name: 'Thao tác nhanh' });
    fireEvent.click(within(quickBar).getByRole('button', { name: 'Công bố' }));
    expect(screen.getByRole('dialog', { name: 'Công bố chính sách mới?' })).toBeInTheDocument();
  });
});

const historyItem = (versionNumber: number, overrides: Partial<PolicyHistoryItem> = {}): PolicyHistoryItem => ({
  policyVersionId: `lot-v${versionNumber}`,
  versionNumber,
  title: `Nội quy bãi A v${versionNumber}`,
  status: 'Superseded',
  publishedAt: '2026-11-10T03:00:00Z',
  supersededAt: '2026-11-17T03:00:00Z',
  clauseCount: 2,
  acceptanceCount: 0,
  ...overrides,
});

const versionDetail = (overrides: Partial<PolicyVersionDetail> = {}): PolicyVersionDetail => ({
  policyVersionId: 'lot-v2',
  lotId: 'lot-1',
  isDefault: false,
  versionNumber: 2,
  title: 'Nội quy bãi A v2',
  clauses: [
    { title: 'Giờ mở cửa', body: 'Mở cửa **6:00 – 22:00**.' },
    { title: 'Phí qua đêm', body: 'Thu thêm phí qua đêm.' },
  ],
  publishedAt: '2026-11-10T03:00:00Z',
  status: 'Superseded',
  supersededAt: '2026-11-17T03:00:00Z',
  acceptanceCount: 7,
  contentHash: '9f2c4e1ab37d55aa0e6b8c1d2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a',
  ...overrides,
});

/** Opens the version dialog of the given row and waits until its full text is loaded. */
const openVersion = async (versionNumber: number) => {
  fireEvent.click(await screen.findByTestId(`policy-history-${versionNumber}`));
  const dialog = screen.getByRole('dialog', { name: `Phiên bản ${versionNumber}` });
  const reuse = within(dialog).getByRole('button', { name: /Dùng lại làm bản nháp/ });
  return { dialog, reuse };
};

describe('ManagerPolicyPage – version history', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useUserStore.getState().login({ name: 'Chủ bãi', role: 'manager' });
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots as any);
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());
    vi.spyOn(parkingPolicyService, 'getPolicyHistory').mockResolvedValue([]);
  });

  it('lists published versions with their status, dates in Vietnam time and counts', async () => {
    const historySpy = vi.spyOn(parkingPolicyService, 'getPolicyHistory').mockResolvedValue([
      historyItem(3, { status: 'Published', supersededAt: null, publishedAt: '2026-11-17T03:00:00Z', clauseCount: 4, acceptanceCount: 12 }),
      historyItem(2),
    ]);

    renderPage();

    const current = await screen.findByTestId('policy-history-3');
    expect(historySpy).toHaveBeenCalledWith('lot-1');
    expect(current).toHaveTextContent('v3 · Nội quy bãi A v3');
    expect(current).toHaveTextContent('Nội quy bãi A v3');
    expect(current).toHaveTextContent('Đang áp dụng');
    expect(current).toHaveTextContent('Công bố 17/11/2026 10:00');
    expect(current).toHaveTextContent('4 điều khoản');
    expect(current).toHaveTextContent('12 khách đã đồng ý');

    const old = screen.getByTestId('policy-history-2');
    expect(old).not.toHaveTextContent('Đang áp dụng');
    expect(old).toHaveTextContent('Thay ngày 17/11/2026 10:00');
    expect(old).toHaveTextContent('Công bố 10/11/2026 10:00');
    expect(old).toHaveTextContent('0 khách đã đồng ý');
  });

  it('offers a "Lịch sử phiên bản (N)" shortcut at the top that moves to the history card', async () => {
    vi.spyOn(parkingPolicyService, 'getPolicyHistory').mockResolvedValue([historyItem(2), historyItem(1)]);
    const scrollSpy = vi.fn();
    Element.prototype.scrollIntoView = scrollSpy;

    renderPage();

    const shortcut = await screen.findByRole('button', { name: 'Lịch sử phiên bản (2)' });
    fireEvent.click(shortcut);
    expect(scrollSpy).toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Lịch sử phiên bản' }));
  });

  it('says when the lot never published its own policy', async () => {
    renderPage();
    expect(await screen.findByText('Bãi chưa công bố chính sách riêng nào.')).toBeInTheDocument();
  });

  it('shows the error with a retry button when the history cannot be loaded', async () => {
    const historySpy = vi
      .spyOn(parkingPolicyService, 'getPolicyHistory')
      .mockRejectedValueOnce(new ApiError('Bạn không quản lý bãi này.', 403, undefined, 'FORBIDDEN'))
      .mockResolvedValue([historyItem(1)]);

    renderPage();

    const history = await screen.findByTestId('policy-history');
    expect(await within(history).findByText('Bạn không quản lý bãi này.')).toBeInTheDocument();
    fireEvent.click(within(history).getByRole('button', { name: /Thử lại/ }));
    expect(await screen.findByTestId('policy-history-1')).toBeInTheDocument();
    expect(historySpy).toHaveBeenCalledTimes(2);
  });

  it('shows the 5 newest versions and the rest on "Xem thêm"', async () => {
    vi.spyOn(parkingPolicyService, 'getPolicyHistory').mockResolvedValue([7, 6, 5, 4, 3, 2, 1].map((n) => historyItem(n)));

    renderPage();

    expect(await screen.findByTestId('policy-history-7')).toBeInTheDocument();
    expect(screen.getByTestId('policy-history-3')).toBeInTheDocument();
    expect(screen.queryByTestId('policy-history-2')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Xem thêm (2)' }));
    expect(screen.getByTestId('policy-history-1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xem thêm/ })).not.toBeInTheDocument();
  });

  it('opens the full text of a version with its short hash, and closes on Esc or the X button', async () => {
    vi.spyOn(parkingPolicyService, 'getPolicyHistory').mockResolvedValue([historyItem(2)]);
    const versionSpy = vi.spyOn(parkingPolicyService, 'getPolicyVersion').mockResolvedValue(versionDetail());

    renderPage();
    const { dialog } = await openVersion(2);

    expect(versionSpy).toHaveBeenCalledWith('lot-1', 'lot-v2');
    expect(await within(dialog).findByText('Giờ mở cửa')).toBeInTheDocument();
    expect(within(dialog).getByText('6:00 – 22:00').tagName).toBe('STRONG');
    expect(within(dialog).getByTestId('policy-version-hash')).toHaveTextContent(/^9f2c4e1ab37d$/);
    expect(dialog).toHaveTextContent('Khách đã đồng ý:7');
    expect(dialog).toHaveTextContent('Thay ngày 17/11/2026 10:00');

    // Esc is handled inside the dialog, where focus is (the close button)
    fireEvent.keyDown(document.activeElement ?? document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const reopened = await openVersion(2);
    fireEvent.click(within(reopened.dialog).getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('copies a version into an empty editor without saving', async () => {
    vi.spyOn(parkingPolicyService, 'getPolicyHistory').mockResolvedValue([historyItem(2)]);
    vi.spyOn(parkingPolicyService, 'getPolicyVersion').mockResolvedValue(versionDetail());
    const saveSpy = vi.spyOn(parkingPolicyService, 'saveDraft');

    renderPage();
    const { reuse } = await openVersion(2);
    await waitFor(() => expect(reuse).toBeEnabled());
    fireEvent.click(reuse);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Tiêu đề chính sách/)).toHaveValue('Nội quy bãi A v2');
    expect(screen.getAllByLabelText(/^Tiêu đề/).map((el) => (el as HTMLInputElement).value)).toEqual([
      'Nội quy bãi A v2',
      'Giờ mở cửa',
      'Phí qua đêm',
    ]);
    expect(
      screen.getByText('Đã chép phiên bản 2 vào trình soạn (chưa lưu). Công bố lại sẽ tạo phiên bản mới và khách phải đồng ý lại.')
    ).toBeInTheDocument();
    expect(screen.getByText('Có thay đổi chưa lưu')).toBeInTheDocument();
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('asks before replacing content already in the editor with an old version', async () => {
    vi.spyOn(parkingPolicyService, 'getPolicyHistory').mockResolvedValue([historyItem(2)]);
    vi.spyOn(parkingPolicyService, 'getPolicyVersion').mockResolvedValue(versionDetail());
    const saveSpy = vi.spyOn(parkingPolicyService, 'saveDraft');

    renderPage();
    await screen.findByTestId('policy-history-2');
    fireEvent.change(screen.getByLabelText(/Tiêu đề chính sách/), { target: { value: 'Của tôi' } });
    const { reuse } = await openVersion(2);
    await waitFor(() => expect(reuse).toBeEnabled());
    fireEvent.click(reuse);

    const confirm = screen.getByRole('dialog', { name: 'Thay nội dung đang soạn?' });
    expect(screen.getByLabelText(/Tiêu đề chính sách/)).toHaveValue('Của tôi');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Thay nội dung' }));
    expect(screen.getByLabelText(/Tiêu đề chính sách/)).toHaveValue('Nội quy bãi A v2');
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('shows the server message in the dialog when the version is not found', async () => {
    vi.spyOn(parkingPolicyService, 'getPolicyHistory').mockResolvedValue([historyItem(2)]);
    vi.spyOn(parkingPolicyService, 'getPolicyVersion').mockRejectedValue(
      new ApiError('Không tìm thấy phiên bản chính sách này.', 404, undefined, 'POLICY_VERSION_NOT_FOUND')
    );

    renderPage();
    const { dialog, reuse } = await openVersion(2);

    expect(await within(dialog).findByText('Không tìm thấy phiên bản chính sách này.')).toBeInTheDocument();
    expect(reuse).toBeDisabled();
  });

  it('reloads the history after publishing and after going back to the SPACEIN policy', async () => {
    const draft = {
      ...defaultPolicy,
      policyVersionId: 'draft-1',
      lotId: 'lot-1',
      isDefault: false,
      title: 'Nội quy bãi A',
      publishedAt: null,
      updatedAt: '2026-11-17T02:00:00Z',
    };
    const published = { ...draft, policyVersionId: 'lot-v1', versionNumber: 1, publishedAt: '2026-11-17T03:00:00Z' };
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state({ draft }));
    vi.spyOn(parkingPolicyService, 'publishDraft').mockResolvedValue(state({ published }));
    vi.spyOn(parkingPolicyService, 'resetToDefault').mockResolvedValue(state());
    const historySpy = vi
      .spyOn(parkingPolicyService, 'getPolicyHistory')
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([historyItem(1, { status: 'Published', supersededAt: null })])
      .mockResolvedValue([historyItem(1)]);

    renderPage();
    expect(await screen.findByText('Bãi chưa công bố chính sách riêng nào.')).toBeInTheDocument();

    fireEvent.click(within(publishPanel()).getByRole('button', { name: 'Công bố phiên bản mới' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Công bố chính sách mới?' })).getByRole('button', { name: 'Công bố' }));
    expect(await screen.findByTestId('policy-history-1')).toHaveTextContent('Đang áp dụng');
    expect(historySpy).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: /Dùng lại chính sách SPACEIN/ }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Dùng chính sách SPACEIN?' })).getByRole('button', { name: 'Dùng chính sách SPACEIN' })
    );
    await waitFor(() => expect(screen.getByTestId('policy-history-1')).toHaveTextContent('Thay ngày'));
    expect(historySpy).toHaveBeenCalledTimes(3);
  });

  it('does not reload the history when only the draft is saved', async () => {
    const historySpy = vi.spyOn(parkingPolicyService, 'getPolicyHistory').mockResolvedValue([]);
    vi.spyOn(parkingPolicyService, 'saveDraft').mockImplementation(async (_lotId, request) =>
      state({
        draft: { ...defaultPolicy, ...request, policyVersionId: 'draft-1', lotId: 'lot-1', isDefault: false, publishedAt: null, updatedAt: '2026-11-17T02:00:00Z' },
      })
    );

    renderPage();
    await screen.findByText('Bãi chưa công bố chính sách riêng nào.');
    fireEvent.change(screen.getByLabelText(/Tiêu đề chính sách/), { target: { value: 'Nội quy' } });
    fireEvent.change(screen.getAllByLabelText(/^Tiêu đề/)[1], { target: { value: 'A' } });
    fireEvent.change(screen.getByLabelText(/^Nội dung/), { target: { value: 'B' } });
    fireEvent.click(within(publishPanel()).getByRole('button', { name: /Lưu nháp/ }));

    expect(await screen.findByText(/Đã lưu bản nháp/)).toBeInTheDocument();
    expect(historySpy).toHaveBeenCalledTimes(1);
  });
});

/** A .txt file whose bytes arrive only when the test calls `finish`, to act while the page reads it. */
const slowTextFile = (text: string, name = 'cham.txt') => {
  const file = new File([text], name, { type: 'text/plain' });
  let finish!: () => void;
  const ready = new Promise<ArrayBuffer>((resolve) => {
    finish = () => resolve(new TextEncoder().encode(text).buffer as ArrayBuffer);
  });
  Object.defineProperty(file, 'arrayBuffer', { value: () => ready });
  return { file, finish };
};

const lotPolicy = (overrides: Partial<LotPolicy> = {}): LotPolicy => ({
  ...defaultPolicy,
  policyVersionId: 'lot-v2',
  lotId: 'lot-1',
  isDefault: false,
  versionNumber: 2,
  title: 'Nội quy bãi A',
  ...overrides,
});

/** The lot's saved draft (a draft has no publish date but a save time). */
const lotDraft = (overrides: Partial<LotPolicyDraft> = {}): LotPolicyDraft => ({
  ...lotPolicy(),
  policyVersionId: 'd',
  publishedAt: null,
  updatedAt: '2026-11-17T02:00:00Z',
  ...overrides,
});

describe('ManagerPolicyPage – review fixes', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useUserStore.getState().login({ name: 'Chủ bãi', role: 'manager' });
    vi.spyOn(ParkingLotService, 'getMyLots').mockResolvedValue(lots as any);
    vi.spyOn(parkingPolicyService, 'getPolicyHistory').mockResolvedValue([]);
  });

  it('keeps focus in the big paste box while typing, keeps Tab inside the dialog and renders it on document.body', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());
    renderPage();
    await screen.findByTestId('policy-status');
    openPasteBox();
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to ô dán nội dung' }));

    const dialog = screen.getByRole('dialog', { name: 'Dán nội dung chính sách' });
    // Outside the sticky side column, so the header cannot cover it
    expect(dialog.closest('[data-testid="lot-policy-panel"]')).toBeNull();
    const big = within(dialog).getByLabelText('Dán nội dung chính sách (ô lớn)');
    big.focus();
    fireEvent.change(big, { target: { value: 'a' } });
    fireEvent.change(big, { target: { value: 'ab' } });
    expect(document.activeElement).toBe(big);

    const close = within(dialog).getByRole('button', { name: 'Đóng' });
    const split = within(dialog).getByRole('button', { name: /Tách điều khoản tự động/ });
    split.focus();
    fireEvent.keyDown(split, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(split);
  });

  it('keeps edits typed while the draft is being saved as unsaved', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());
    let resolveSave!: (value: ManagerLotPolicy) => void;
    vi.spyOn(parkingPolicyService, 'saveDraft').mockImplementation(
      () => new Promise<ManagerLotPolicy>((resolve) => (resolveSave = resolve))
    );
    renderPage();
    await screen.findByTestId('policy-status');
    fireEvent.change(screen.getByLabelText(/Tiêu đề chính sách/), { target: { value: 'T1' } });
    fireEvent.change(screen.getByLabelText('Tiêu đề điều khoản 1'), { target: { value: 'C' } });
    fireEvent.change(screen.getByLabelText('Nội dung điều khoản 1'), { target: { value: 'Body.' } });
    fireEvent.click(within(publishPanel()).getByRole('button', { name: /Lưu nháp/ }));
    fireEvent.change(screen.getByLabelText(/Tiêu đề chính sách/), { target: { value: 'T1 sửa thêm' } });

    await act(async () => {
      resolveSave(state({ draft: lotDraft({ title: 'T1' }) }));
    });

    expect(screen.getByTestId('policy-editor-state')).toHaveTextContent('Có thay đổi chưa lưu');
    expect(screen.getByLabelText(/Tiêu đề chính sách/)).toHaveValue('T1 sửa thêm');
    expect(screen.getByText(/trừ phần bạn sửa trong lúc đang lưu/)).toBeInTheDocument();
    // Switching lot still asks, since the last edit is not saved
    fireEvent.click(screen.getByRole('button', { name: /Bãi B/ }));
    expect(screen.getByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' })).toBeInTheDocument();
  });

  it('keeps edits typed while publishing in the editor, still unsaved', async () => {
    const draft = lotDraft({ title: 'Bản nháp' });
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state({ draft }));
    let resolvePublish!: (value: ManagerLotPolicy) => void;
    vi.spyOn(parkingPolicyService, 'publishDraft').mockImplementation(
      () => new Promise<ManagerLotPolicy>((resolve) => (resolvePublish = resolve))
    );
    renderPage();
    await screen.findByTestId('policy-status');
    fireEvent.click(within(publishPanel()).getByRole('button', { name: 'Công bố phiên bản mới' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Công bố chính sách mới?' })).getByRole('button', { name: 'Công bố' }));
    fireEvent.change(screen.getByLabelText(/Tiêu đề chính sách/), { target: { value: 'Bản nháp sửa tiếp' } });

    await act(async () => {
      resolvePublish(state({ published: lotPolicy({ versionNumber: 1, title: 'Bản nháp', publishedAt: '2026-11-17T03:00:00Z' }) }));
    });

    expect(screen.getByText(/Đã công bố chính sách phiên bản 1. Phần bạn sửa trong lúc công bố chưa được lưu./)).toBeInTheDocument();
    expect(screen.getByLabelText(/Tiêu đề chính sách/)).toHaveValue('Bản nháp sửa tiếp');
    expect(screen.getByTestId('policy-editor-state')).toHaveTextContent('Có thay đổi chưa lưu');
  });

  it('asks before replacing a title typed while a file was being read', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());
    renderPage();
    await screen.findByTestId('policy-status');
    const { file, finish } = slowTextFile('NỘI QUY\n1. A\nB.');
    fireEvent.change(screen.getByTestId('policy-file-input'), { target: { files: [file] } });
    fireEvent.change(screen.getByLabelText(/Tiêu đề chính sách/), { target: { value: 'Đang gõ dở' } });

    await act(async () => finish());

    expect(await screen.findByRole('dialog', { name: 'Thay nội dung đang soạn?' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Tiêu đề chính sách/)).toHaveValue('Đang gõ dở');
  });

  it('drops a file read that ends after switching lot, so the other lot is not touched', async () => {
    const getSpy = vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());
    renderPage();
    await screen.findByTestId('policy-status');
    const { file, finish } = slowTextFile('NỘI QUY\n1. A\nB.');
    fireEvent.change(screen.getByTestId('policy-file-input'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: /Bãi B/ }));
    await waitFor(() => expect(getSpy).toHaveBeenLastCalledWith('lot-2'));
    await screen.findByTestId('policy-status');

    await act(async () => finish());

    expect(screen.getByLabelText(/Tiêu đề chính sách/)).toHaveValue('');
    expect(screen.getByTestId('policy-editor-state')).toHaveTextContent('Chưa có thay đổi');
    fireEvent.click(screen.getByRole('button', { name: /Bãi A/ }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks to wait when a file is dropped while another one is still being read', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());
    renderPage();
    await screen.findByTestId('policy-status');
    const { file, finish } = slowTextFile('NỘI QUY\n1. A\nB.');
    fireEvent.change(screen.getByTestId('policy-file-input'), { target: { files: [file] } });
    fireEvent.drop(screen.getByTestId('policy-dropzone'), { dataTransfer: { files: [new File(['x'], 'b.txt', { type: 'text/plain' })] } });
    expect(screen.getByText('Đang đọc file khác, vui lòng chờ.')).toBeInTheDocument();
    await act(async () => finish());
  });

  it('names the closing signature it left out, and warns at once when the file has more than 30 clauses', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());
    renderPage();
    await screen.findByTestId('policy-status');
    const signed = new File(['NỘI QUY\n1. A\nNội dung.\nGIÁM ĐỐC\nNguyễn Văn A\nNgày 17 tháng 11 năm 2026'], 'a.txt', { type: 'text/plain' });
    fireEvent.change(screen.getByTestId('policy-file-input'), { target: { files: [signed] } });
    expect(await screen.findByText(/Đã bỏ phần ký cuối văn bản: “GIÁM ĐỐC Nguyễn Văn A Ngày 17 tháng 11 năm 2026”/)).toBeInTheDocument();

    const long = Array.from({ length: 35 }, (_, i) => `${i + 1}. Điều ${i + 1}\nNội dung ${i + 1}.`).join('\n');
    fireEvent.change(screen.getByTestId('policy-file-input'), { target: { files: [new File([long], 'dai.txt', { type: 'text/plain' })] } });
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Thay nội dung đang soạn?' })).getByRole('button', { name: 'Thay nội dung' }));
    expect(await screen.findByText(/File có 35 điều, tối đa 30 — hãy gộp hoặc xoá bớt trước khi lưu./)).toBeInTheDocument();
  });

  it('shows the acceptance count only from the history row of the version in force', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state({ published: lotPolicy() }));
    // Stale history: only v1 is listed, still marked as in force
    vi.spyOn(parkingPolicyService, 'getPolicyHistory').mockResolvedValue([
      historyItem(1, { status: 'Published', supersededAt: null, acceptanceCount: 12 }),
    ]);
    renderPage();
    expect(await screen.findByTestId('policy-history-1')).toBeInTheDocument();
    expect(screen.getByTestId('policy-status')).not.toHaveTextContent('khách đã đồng ý');
  });

  it.each([
    ['publish', new ApiError('Chưa có bản nháp chính sách để công bố.', 400, undefined, 'POLICY_DRAFT_NOT_FOUND')],
    ['reset', new ApiError('Dữ liệu vừa được cập nhật bởi thao tác khác.', 409, undefined, 'CONFLICT')],
  ])('reloads the lot policy once when %s finds it changed elsewhere', async (kind, error) => {
    const draft = lotDraft();
    const getSpy = vi
      .spyOn(parkingPolicyService, 'getManagerPolicy')
      .mockResolvedValueOnce(state({ draft, published: lotPolicy({ versionNumber: 1 }) }))
      .mockResolvedValue(state({ published: lotPolicy({ versionNumber: 3, title: 'Bản mới ở tab khác' }) }));
    vi.spyOn(parkingPolicyService, 'publishDraft').mockRejectedValue(error);
    vi.spyOn(parkingPolicyService, 'resetToDefault').mockRejectedValue(error);
    renderPage();
    await screen.findByTestId('policy-status');

    if (kind === 'publish') {
      fireEvent.click(within(publishPanel()).getByRole('button', { name: 'Công bố phiên bản mới' }));
      fireEvent.click(within(screen.getByRole('dialog', { name: 'Công bố chính sách mới?' })).getByRole('button', { name: 'Công bố' }));
    } else {
      fireEvent.click(screen.getByRole('button', { name: /Dùng lại chính sách SPACEIN/ }));
      fireEvent.click(
        within(screen.getByRole('dialog', { name: 'Dùng chính sách SPACEIN?' })).getByRole('button', { name: 'Dùng chính sách SPACEIN' })
      );
    }

    expect(await screen.findByText('Chính sách vừa được thay đổi ở nơi khác, trang đã tải lại.')).toBeInTheDocument();
    expect(screen.getByTestId('policy-status')).toHaveTextContent('Chính sách riêng v3');
    expect(screen.getByLabelText(/Tiêu đề chính sách/)).toHaveValue('Bản mới ở tab khác');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledTimes(2);
  });

  it('warns before leaving the page with unsaved changes and blocks a file dropped beside the drop zone', async () => {
    vi.spyOn(parkingPolicyService, 'getManagerPolicy').mockResolvedValue(state());
    renderPage();
    await screen.findByTestId('policy-status');

    const leave = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(leave()).toBe(false);
    fireEvent.change(screen.getByLabelText(/Tiêu đề chính sách/), { target: { value: 'Đang sửa' } });
    expect(leave()).toBe(true);

    const drop = (types: string[]) => {
      const event = new Event('drop', { cancelable: true });
      Object.defineProperty(event, 'dataTransfer', { value: { types } });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(drop(['Files'])).toBe(true);
    // Dragging text into a field keeps working
    expect(drop(['text/plain'])).toBe(false);
  });
});
