import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NaviChatbot } from '../NaviChatbot';
import { askNavi, listenForSlot } from '@/components/lot-detail/naviSlot';
import { assistantService, type ChatReply } from '@/services/api/assistant.service';
import { useParkingLotStore } from '@/stores/useParkingLotStore';
import { ApiError } from '@/services/api/apiClient';

vi.mock('@/services/api/assistant.service', () => ({
  assistantService: { chat: vi.fn(), resolveAction: vi.fn(), endConversation: vi.fn() },
}));
vi.mock('@/services/voice/naviVoice', () => ({
  isSttSupported: () => false,
  listen: vi.fn(),
  speak: vi.fn(),
  stopSpeaking: vi.fn(),
  unlockAudio: vi.fn(),
}));
vi.mock('@/components/mascot/navi/Navi', () => ({ default: () => null }));
vi.mock('../NaviPolicyCard', () => ({
  NaviPolicyCard: ({ lotCode, label, onAccepted, onOpenBookingPage }: { lotCode: string; label: string; onAccepted: () => void; onOpenBookingPage: () => void }) => (
    <div data-testid="policy-card" data-lot={lotCode}>
      <button type="button" onClick={onOpenBookingPage}>{label}</button>
      <button type="button" onClick={onAccepted}>accept-policy</button>
    </div>
  ),
}));
vi.mock('../NaviPaymentCard', () => ({ NaviPaymentCard: ({ bookingRef }: { bookingRef: string }) => <div data-testid="payment-card">{bookingRef}</div> }));
const navigate = vi.fn();
vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => navigate,
}));

// JSDOM has no layout: the chat scrolls to its last message on open
Element.prototype.scrollIntoView = vi.fn();

const setPhoneWidth = (isPhone: boolean) => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: isPhone && query.includes('max-width'),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
};

const openChat = () => {
  fireEvent.click(screen.getByTitle('Mở Trợ lý ảo Navi'));
  return screen.getByRole('dialog', { name: 'Trợ lý ảo Navi' });
};

describe('NaviChatbot focus handling', () => {
  it.each([
    ['Escape key', () => fireEvent.keyDown(window, { key: 'Escape' })],
    ['close button', () => fireEvent.click(screen.getByRole('button', { name: 'Đóng chat' }))],
  ])('returns focus to the launcher after closing with the %s', async (_, close) => {
    setPhoneWidth(false);
    render(<NaviChatbot />);
    openChat();

    close();

    await waitFor(() => expect(document.activeElement).toBe(screen.getByTitle('Mở Trợ lý ảo Navi')));
  });

  it('is a non-modal floating window on wide screens', () => {
    setPhoneWidth(false);
    render(<NaviChatbot />);

    expect(openChat()).not.toHaveAttribute('aria-modal');
  });

  it('is modal on phones and keeps Tab inside the chat', () => {
    setPhoneWidth(true);
    render(<NaviChatbot />);
    const dialog = openChat();
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), textarea:not([disabled])'));
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });
});

describe('NaviChatbot quiet slot suggestion', () => {
  const QUESTION = 'Gợi ý chỗ đỗ tối ưu cho mình ở Bãi xe ngoài trời B';
  const chat = vi.mocked(assistantService.chat);
  const getCurrentPosition = vi.fn();
  const reply = (extra: Partial<ChatReply> = {}) => ({
    success: true,
    message: 'Success',
    data: {
      conversationId: 'c1',
      reply: 'Mình chọn ô **A01** ở Khu A vì gần lối vào nhất. Ô này còn trống.',
      isAiGenerated: false,
      degraded: false,
      actions: [{ type: 'select_slot', label: 'Xem ô A01', lotCode: 'lot-outdoor', slotCode: 'A01', floorNumber: 0 }],
      ...extra,
    },
  });

  beforeEach(() => {
    setPhoneWidth(false);
    chat.mockReset();
    // Permission denied: a normal question then goes without GPS right away
    getCurrentPosition.mockReset().mockImplementation((_ok: unknown, fail: () => void) => fail());
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition }, configurable: true });
  });

  it('keeps the chat closed, skips GPS, selects the slot and shows the result next to the launcher', async () => {
    // Arrange
    chat.mockResolvedValue(reply());
    const onSlot = vi.fn();
    const stop = listenForSlot('lot-outdoor', onSlot);
    render(<NaviChatbot />);

    // Act
    act(() => askNavi(QUESTION, { quiet: true }));

    // Assert
    expect(screen.getByRole('status')).toHaveTextContent('Navi đang chọn chỗ…');
    expect(await screen.findByText('Navi chọn ô A01')).toBeInTheDocument();
    expect(screen.getByText('Mình chọn ô A01 ở Khu A vì gần lối vào nhất.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(chat).toHaveBeenCalledWith(QUESTION, undefined, undefined, 'text', expect.anything());
    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(onSlot).toHaveBeenCalledWith({ lotCode: 'lot-outdoor', slotCode: 'A01', floorNumber: 0 });
    expect(screen.getByRole('button', { name: 'Mở trợ lý Navi, có trả lời mới' })).toBeInTheDocument();
    stop();
  });

  it('opens the chat with the whole answer from "Xem lý do"', async () => {
    // Arrange
    chat.mockResolvedValue(reply());
    render(<NaviChatbot />);
    act(() => askNavi(QUESTION, { quiet: true }));

    // Act
    fireEvent.click(await screen.findByRole('button', { name: 'Xem lý do' }));

    // Assert
    expect(screen.getByRole('dialog', { name: 'Trợ lý ảo Navi' })).toBeInTheDocument();
    expect(screen.getByText('Ô này còn trống.', { exact: false })).toBeInTheDocument();
    expect(screen.queryByText('Navi chọn ô A01')).not.toBeInTheDocument();
  });

  it('shows the answer itself when Navi found no slot', async () => {
    // Arrange
    chat.mockResolvedValue(reply({ reply: 'Bãi xe ngoài trời B hiện đã hết chỗ trống.', actions: [] }));
    render(<NaviChatbot />);

    // Act
    act(() => askNavi(QUESTION, { quiet: true }));

    // Assert
    expect(await screen.findByText('Bãi xe ngoài trời B hiện đã hết chỗ trống.', { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Bãi xe ngoài trời B hiện đã hết chỗ trống.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('dismisses the result bubble', async () => {
    // Arrange
    chat.mockResolvedValue(reply());
    render(<NaviChatbot />);
    act(() => askNavi(QUESTION, { quiet: true }));

    // Act
    fireEvent.click(await screen.findByRole('button', { name: 'Đóng thông báo của Navi' }));

    // Assert
    expect(screen.queryByText('Navi chọn ô A01')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mở trợ lý Navi' })).toBeInTheDocument();
  });

  it.each([
    ['needs a confirmation', () => chat.mockResolvedValue(reply({ pendingActions: [{ id: 'p1', type: 'book', summary: 'Giữ ô A01', expiresAt: '' }] }))],
    ['asks quick-reply choices', () => chat.mockResolvedValue(reply({
      reply: 'Hôm nay bạn đi loại xe nào?',
      actions: [
        { type: 'quick_reply', label: 'Xe điện (có trụ sạc)', detail: 'Gợi ý chỗ đỗ tối ưu cho xe điện' },
        { type: 'quick_reply', label: 'Xe xăng / dầu (ô thường)', detail: 'Gợi ý chỗ đỗ tối ưu cho xe xăng' },
      ],
    }))],
    ['is a fallback answer', () => chat.mockResolvedValue(reply({ degraded: true }))],
    ['fails', () => chat.mockRejectedValue(new Error('network'))],
  ])('opens the chat when the answer %s', async (_, arrange) => {
    // Arrange
    arrange();
    render(<NaviChatbot />);

    // Act
    act(() => askNavi(QUESTION, { quiet: true }));

    // Assert
    expect(await screen.findByRole('dialog', { name: 'Trợ lý ảo Navi' })).toBeInTheDocument();
  });

  it('retrying a quiet question still sends no location', async () => {
    // Arrange
    chat.mockResolvedValueOnce(reply({ degraded: true })).mockResolvedValueOnce(reply());
    render(<NaviChatbot />);
    act(() => askNavi(QUESTION, { quiet: true }));

    // Act
    fireEvent.click(await screen.findByRole('button', { name: /Thử lại/ }));

    // Assert
    await waitFor(() => expect(chat).toHaveBeenCalledTimes(2));
    expect(chat.mock.calls[1][2]).toBeUndefined();
  });

  it('sends the text of a "Ý bạn là" chip and spends the chips once answered', async () => {
    // Arrange
    chat.mockResolvedValueOnce(reply({
      reply: 'Ý bạn là **Bãi đỗ Công viên Tao Đàn · 55C Nguyễn Thị Minh Khai**?',
      actions: [
        { type: 'quick_reply', label: 'Bãi đỗ Công viên Tao Đàn · 55C Nguyễn Thị Minh Khai', detail: 'Bãi Tao Đàn còn chỗ không' },
        { type: 'quick_reply', label: 'Không phải', detail: 'Không phải' },
      ],
    })).mockResolvedValueOnce(reply({ reply: 'Còn 12 chỗ.', actions: [] }));
    render(<NaviChatbot />);
    act(() => askNavi('Bãi Tao Đần còn chỗ không'));
    const chip = await screen.findByRole('button', { name: 'Trả lời: Bãi đỗ Công viên Tao Đàn · 55C Nguyễn Thị Minh Khai' });

    // Act
    fireEvent.click(chip);

    // Assert
    await waitFor(() => expect(chat).toHaveBeenCalledTimes(2));
    expect(chat.mock.calls[1][0]).toBe('Bãi Tao Đàn còn chỗ không');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Trả lời: Không phải' })).toBeDisabled());
  });

  it('still opens the chat for a normal question', async () => {
    // Arrange
    chat.mockResolvedValue(reply());
    render(<NaviChatbot />);

    // Act
    act(() => askNavi(QUESTION));

    // Assert
    expect(screen.getByRole('dialog', { name: 'Trợ lý ảo Navi' })).toBeInTheDocument();
    await waitFor(() => expect(chat).toHaveBeenCalled());
    expect(screen.queryByText('Navi chọn ô A01')).not.toBeInTheDocument();
  });

  it('shows no stale notice after closing a chat the user opened while Navi was answering', async () => {
    // Arrange
    let answer!: (r: ReturnType<typeof reply>) => void;
    chat.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    render(<NaviChatbot />);
    act(() => askNavi(QUESTION, { quiet: true }));
    fireEvent.click(screen.getByTitle('Mở Trợ lý ảo Navi'));

    // Act
    await act(async () => answer(reply()));
    fireEvent.click(screen.getByRole('button', { name: 'Đóng chat' }));

    // Assert
    expect(screen.queryByText('Navi chọn ô A01')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mở trợ lý Navi' })).toBeInTheDocument();
  });

  it('clears the waiting notice when the answer is empty', async () => {
    // Arrange
    chat.mockResolvedValue({ success: false, message: '' } as never);
    render(<NaviChatbot />);

    // Act
    act(() => askNavi(QUESTION, { quiet: true }));

    // Assert
    await waitFor(() => expect(screen.queryByText('Navi đang chọn chỗ…', { selector: 'p' })).not.toBeInTheDocument());
  });

  it('says Navi is busy when the button is pressed during another answer', async () => {
    // Arrange
    chat.mockReturnValue(new Promise(() => { }));
    render(<NaviChatbot />);
    act(() => askNavi(QUESTION, { quiet: true }));

    // Act
    act(() => askNavi(QUESTION, { quiet: true }));

    // Assert
    expect(screen.getByText('Navi đang trả lời câu hỏi trước')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mở trợ lý Navi' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mở chat' }));
    expect(screen.getByRole('dialog', { name: 'Trợ lý ảo Navi' })).toBeInTheDocument();
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it('pays inside the chat: the card gets the booking code, the chat stays open and the action url is ignored', async () => {
    // Arrange
    navigate.mockReset();
    chat.mockResolvedValue(
      reply({
        reply: 'Đã giữ chỗ cho bạn.',
        actions: [{ type: 'open_payment', label: 'Thanh toán', detail: 'r-42', url: 'https://evil.example/pay' }],
      }),
    );
    render(<NaviChatbot />);
    act(() => askNavi('Đặt chỗ trước giúp mình'));

    // Act
    const card = await screen.findByTestId('payment-card');

    // Assert (plan 27/11 GĐ 6: no page change, the chat stays open)
    expect(card).toHaveTextContent('r-42');
    expect(navigate).not.toHaveBeenCalled();
    expect(document.querySelector('a[href*="evil.example"]')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Trợ lý ảo Navi' })).toBeInTheDocument();
  });

  it('shows the policy button and the draft again when confirming fails for an unaccepted lot policy, without accepting it', async () => {
    // Arrange
    navigate.mockReset();
    const draft = { id: 'p1', type: 'book', summary: 'Giữ ô A01', expiresAt: '' };
    chat.mockResolvedValue(reply({ reply: 'Mình giữ ô A01 nhé?', pendingActions: [draft] }));
    const resolve = vi.mocked(assistantService.resolveAction);
    resolve.mockReset();
    resolve.mockRejectedValue(new ApiError('Bad request', 400, undefined, 'POLICY_NOT_ACCEPTED', undefined, {
      reply: 'Bạn cần đọc và đồng ý chính sách bãi trước khi giữ chỗ.',
      actions: [{ type: 'open_lot_policy', label: 'Xem chính sách bãi', lotCode: 'LOT A&B', lotId: 7 }],
      pendingActions: [{ ...draft, id: 'p2' }],
    }));
    render(<NaviChatbot />);
    act(() => askNavi('Đặt chỗ trước giúp mình'));

    // Act
    fireEvent.click(await screen.findByRole('button', { name: /Xác nhận/ }));

    // Assert
    expect(await screen.findByText('Bạn cần đọc và đồng ý chính sách bãi trước khi giữ chỗ.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xác nhận/ })).toBeInTheDocument();
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('policy-card')).toHaveAttribute('data-lot', 'LOT A&B');
    fireEvent.click(screen.getByRole('button', { name: 'Xem chính sách bãi' }));
    expect(navigate).toHaveBeenCalledWith('/booking?lotId=LOT%20A%26B');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Trợ lý ảo Navi' })).not.toBeInTheDocument());
  });

  it('asks Navi for the kept draft again once the policy is accepted in the chat', async () => {
    chat.mockResolvedValue(reply({
      reply: 'Bạn cần đồng ý chính sách bãi.',
      actions: [{ type: 'open_lot_policy', label: 'Xem chính sách bãi', lotCode: 'LOT-A' }],
    }));
    render(<NaviChatbot />);
    openChat();
    act(() => askNavi('Đặt chỗ trước giúp mình'));
    fireEvent.click(await screen.findByRole('button', { name: 'accept-policy' }));
    await waitFor(() => expect(chat.mock.lastCall?.[0]).toBe('đặt lại'));
  });

  it('shows no policy button when only a numeric lotId is given', async () => {
    chat.mockResolvedValue(reply({
      reply: 'Bạn cần đồng ý chính sách bãi.',
      actions: [{ type: 'open_lot_policy', label: 'Xem chính sách bãi', lotId: 7 }],
    }));
    render(<NaviChatbot />);
    openChat();
    act(() => askNavi('Đặt chỗ trước giúp mình'));
    expect(await screen.findByText('Bạn cần đồng ý chính sách bãi.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Xem chính sách bãi' })).not.toBeInTheDocument();
  });

  it('still shows only the error text when a failed confirm has no data', async () => {
    chat.mockResolvedValue(reply({ pendingActions: [{ id: 'p1', type: 'book', summary: 'Giữ ô A01', expiresAt: '' }] }));
    vi.mocked(assistantService.resolveAction).mockRejectedValue(new ApiError('Bản nháp đã hết hạn.', 400));
    render(<NaviChatbot />);
    act(() => askNavi('Đặt chỗ trước giúp mình'));

    fireEvent.click(await screen.findByRole('button', { name: /Xác nhận/ }));

    expect(await screen.findByText('Bản nháp đã hết hạn.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xác nhận/ })).not.toBeInTheDocument();
  });

  it('marks an older draft as superseded when a newer draft of the same type arrives', async () => {
    const resolve = vi.mocked(assistantService.resolveAction);
    resolve.mockReset();
    chat
      .mockResolvedValueOnce(
        reply({
          reply: 'Mình giữ ô A01 nhé?',
          pendingActions: [{ id: 'p1', type: 'book', summary: 'Giữ ô A01', expiresAt: '' }],
        }),
      )
      .mockResolvedValueOnce(
        reply({
          reply: 'Mình giữ ô B02 nhé?',
          pendingActions: [{ id: 'p2', type: 'book', summary: 'Giữ ô B02', expiresAt: '' }],
        }),
      );
    render(<NaviChatbot />);

    act(() => askNavi('Đặt ô A01'));
    await waitFor(() => expect(screen.getByRole('button', { name: /Xác nhận/ })).toBeEnabled());

    act(() => askNavi('Đổi sang ô B02'));
    await screen.findByText('Giữ ô B02');

    const confirmButtons = screen.getAllByRole('button', { name: /Xác nhận/ });
    expect(confirmButtons).toHaveLength(2);
    expect(confirmButtons[0]).toBeDisabled();
    expect(confirmButtons[0]).toHaveAttribute('aria-describedby', 'superseded-p1');
    expect(confirmButtons[1]).toBeEnabled();
    expect(confirmButtons[1].parentElement?.parentElement).toHaveTextContent('Giữ ô B02');
    expect(screen.getByText('Đã thay bằng bản mới')).toBeVisible();
    expect(screen.getAllByRole('button', { name: /Huỷ/ })).toHaveLength(1);

    fireEvent.click(confirmButtons[0]);
    expect(resolve).not.toHaveBeenCalled();
  });

  it('keeps an older draft active when a newer draft has a different type', async () => {
    chat
      .mockResolvedValueOnce(
        reply({
          reply: 'Mình giữ ô A01 nhé?',
          pendingActions: [{ id: 'p1', type: 'book', summary: 'Giữ ô A01', expiresAt: '' }],
        }),
      )
      .mockResolvedValueOnce(
        reply({
          reply: 'Bạn muốn huỷ đặt chỗ #1 không?',
          pendingActions: [{ id: 'p2', type: 'cancel', summary: 'Huỷ đặt chỗ #1', expiresAt: '' }],
        }),
      );
    render(<NaviChatbot />);

    act(() => askNavi('Đặt ô A01'));
    await waitFor(() => expect(screen.getByRole('button', { name: /Xác nhận/ })).toBeEnabled());

    act(() => askNavi('Huỷ đặt chỗ #1'));
    await screen.findByText('Huỷ đặt chỗ #1');

    const confirmButtons = screen.getAllByRole('button', { name: /Xác nhận/ });
    expect(confirmButtons).toHaveLength(2);
    expect(confirmButtons[0]).toBeEnabled();
    expect(confirmButtons[1]).toBeEnabled();
    expect(screen.queryByText('Đã thay bằng bản mới')).not.toBeInTheDocument();
  });

  it('lifts the launcher above the lot page bottom bar', () => {
    render(<NaviChatbot launcherLifted />);

    expect(screen.getByTitle('Kéo để di chuyển Navi')).toHaveClass('lg:bottom-24');
  });

  it('adds a "Đặt ô … ngay" button on spot suggestions that navigates to prefilled /booking and closes the chat', async () => {
    navigate.mockReset();
    chat.mockResolvedValue(reply());
    setPhoneWidth(false);
    render(<NaviChatbot />);
    openChat();

    fireEvent.click(screen.getByRole('button', { name: 'Gợi ý chỗ đỗ tối ưu' }));
    const bookBtn = await screen.findByRole('button', { name: 'Đặt ô A01 ngay' });
    fireEvent.click(bookBtn);

    expect(navigate).toHaveBeenCalledWith('/booking?lotId=lot-outdoor&slotCode=A01&floor=0');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('still renders "Đặt ô … ngay" even when the lot has no 2D/3D map page', async () => {
    navigate.mockReset();
    chat.mockResolvedValue(reply({
      actions: [{ type: 'select_slot', label: 'Xem ô G-A01', lotCode: 'bai-xe-thao-dien', slotCode: 'G-A01', floorNumber: 0 }],
    }));
    setPhoneWidth(false);
    render(<NaviChatbot />);
    openChat();

    fireEvent.click(screen.getByRole('button', { name: 'Gợi ý chỗ đỗ tối ưu' }));
    const bookBtn = await screen.findByRole('button', { name: 'Đặt ô G-A01 ngay' });
    expect(screen.queryByRole('link', { name: /Xem 3D/ })).not.toBeInTheDocument();
    fireEvent.click(bookBtn);

    expect(navigate).toHaveBeenCalledWith('/booking?lotId=bai-xe-thao-dien&slotCode=G-A01&floor=0');
  });
});

describe('NaviChatbot suggestions', () => {
  it.each([
    'Bãi đỗ gần tôi',
    'Gợi ý chỗ đỗ tối ưu',
    'Bảng giá gửi xe',
    'Đặt chỗ trước',
  ])('can send "%s"', (label) => {
    setPhoneWidth(false);
    render(<NaviChatbot />);
    openChat();

    expect(screen.getByRole('button', { name: label })).toBeEnabled();
  });

  it('hides suggestions once conversation starts beyond the welcome message', async () => {
    vi.mocked(assistantService.chat).mockResolvedValue({
      success: true,
      message: 'Success',
      data: {
        conversationId: 'c1',
        reply: 'Hiện có Bãi A đang còn nhiều chỗ.',
        isAiGenerated: false,
        degraded: false,
        actions: [],
      },
    });
    setPhoneWidth(false);
    render(<NaviChatbot />);
    openChat();

    fireEvent.click(screen.getByRole('button', { name: 'Bãi đỗ gần tôi' }));

    await waitFor(() => {
      expect(screen.getByText('Hiện có Bãi A đang còn nhiều chỗ.')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Bảng giá gửi xe' })).not.toBeInTheDocument();
  });
});

describe('NaviChatbot lot suggestions', () => {
  const chipQuery = (label: string) => screen.getByRole('button', { name: label }).getAttribute('title');

  beforeEach(() => useParkingLotStore.getState().setActiveLot(null));

  it('asks about the lot on screen', () => {
    useParkingLotStore.getState().setActiveLot({ id: 'lot-underground', name: 'Bãi xe ngầm C' });
    setPhoneWidth(false);
    render(<NaviChatbot />);
    openChat();

    expect(chipQuery('Gợi ý chỗ đỗ tối ưu')).toBe('Gợi ý chỗ đỗ tối ưu cho mình ở Bãi xe ngầm C');
    expect(chipQuery('Bảng giá gửi xe')).toBe('Bảng giá Bãi xe ngầm C');
  });

  it('names no lot without one on screen, so Navi asks which lot', () => {
    setPhoneWidth(false);
    render(<NaviChatbot />);
    openChat();

    expect(chipQuery('Gợi ý chỗ đỗ tối ưu')).toBe('Gợi ý chỗ đỗ tối ưu cho mình');
    expect(chipQuery('Bảng giá gửi xe')).toBe('Bảng giá các bãi');
    expect(screen.queryByRole('button', { name: /So sánh giá/ })).toBeNull();
  });

  it('opens /bookings and closes chat when clicking an open_bookings action button', async () => {
    vi.mocked(assistantService.chat).mockResolvedValue({
      success: true,
      message: 'Success',
      data: {
        conversationId: 'c-cancel',
        reply: 'Đơn đặt chỗ RES-1 đã được đặt. Bạn xem chi tiết và huỷ tại trang Lịch sử đặt chỗ nhé.',
        isAiGenerated: false,
        degraded: false,
        actions: [{ type: 'open_bookings', label: 'Xem lịch sử đặt chỗ' }],
      },
    });
    setPhoneWidth(false);
    render(<NaviChatbot />);
    openChat();

    fireEvent.click(screen.getByRole('button', { name: 'Bãi đỗ gần tôi' }));
    const linkBtn = await screen.findByRole('button', { name: 'Xem lịch sử đặt chỗ' });
    fireEvent.click(linkBtn);

    expect(navigate).toHaveBeenCalledWith('/bookings');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Trợ lý ảo Navi' })).not.toBeInTheDocument();
    });
  });
});
