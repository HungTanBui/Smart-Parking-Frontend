import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { NaviChatbot } from '../NaviChatbot';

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
