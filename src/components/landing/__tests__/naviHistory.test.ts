import { describe, it, expect, beforeEach } from 'vitest';
import { loadHistory, saveHistory } from '../NaviChatbot';

const msg = (id: string, extra: object = {}) => ({ id, sender: 'user' as const, text: `tin ${id}`, timestamp: 'now', ...extra });

describe('Navi chat history', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the chat per account and drops pending drafts', () => {
    saveHistory('navi_history:u1', [msg('1', { pendingActions: [{ id: 'p1' }] }), msg('2')] as never);

    const back = loadHistory('navi_history:u1');
    expect(back.map((m) => m.id)).toEqual(['1', '2']);
    expect(back[0].pendingActions).toBeUndefined();
    expect(loadHistory('navi_history:guest')[0].sender).toBe('navi');   // another account: the greeting only
  });

  it('keeps only the last 100 messages', () => {
    saveHistory('k', Array.from({ length: 130 }, (_, i) => msg(String(i))) as never);
    const back = loadHistory('k');
    expect(back).toHaveLength(100);
    expect(back[0].id).toBe('30');
  });

  it('falls back to the greeting on corrupt storage', () => {
    localStorage.setItem('k', '{not json');
    expect(loadHistory('k')[0].sender).toBe('navi');
  });
});
