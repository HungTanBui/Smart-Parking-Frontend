import { describe, it, expect, vi, beforeEach } from 'vitest';
import { assistantService } from '../assistant.service';

const okJson = (data: unknown) => ({ ok: true, json: async () => ({ success: true, data }) });

describe('assistantService (AAA Pattern)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  describe('chat', () => {
    it('should post the message to /chat with the text channel by default', async () => {
      // Arrange
      const reply = { conversationId: 'c1', reply: 'Xin chào', isAiGenerated: true, degraded: false };
      global.fetch = vi.fn().mockResolvedValue(okJson(reply));

      // Act
      const result = await assistantService.chat('Bãi nào gần đây?');

      // Assert
      const [url, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(url).toMatch(/\/api\/assistant\/chat$/);
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body)).toEqual({ message: 'Bãi nào gần đây?', channel: 'text' });
      expect(init.signal).toBeInstanceOf(AbortSignal);
      expect(result.data).toEqual(reply);
    });

    it('should send conversation id, location and voice channel when provided', async () => {
      // Arrange
      global.fetch = vi.fn().mockResolvedValue(okJson({ conversationId: 'c1', reply: 'ok' }));
      const location = { latitude: 10.84, longitude: 106.8 };

      // Act
      await assistantService.chat('Chỉ đường', 'c1', location, 'voice');

      // Assert
      const [, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(JSON.parse(init.body)).toEqual({ message: 'Chỉ đường', conversationId: 'c1', channel: 'voice', location });
    });

    it('keeps chat and action requests under the same-origin assistant route', async () => {
      vi.stubEnv('VITE_ASSISTANT_API_URL', '/api/assistant');
      vi.resetModules();
      const fetchMock = vi.fn().mockResolvedValue(okJson(null));
      global.fetch = fetchMock;

      try {
        const { assistantService: fresh } = await import('../assistant.service');
        await fresh.chat('hi');
        await fresh.resolveAction('c1', 'a1', true);
        await fresh.endConversation('c1');

        expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
          '/api/assistant/chat',
          '/api/assistant/conversations/c1/actions/a1/confirm',
          '/api/assistant/conversations/c1',
        ]);
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it('should abort the request when the caller signal is aborted', async () => {
      // Arrange
      const controller = new AbortController();
      global.fetch = vi.fn().mockImplementation((_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }));

      // Act
      const pending = assistantService.chat('Câu hỏi dài', undefined, undefined, 'text', controller.signal);
      controller.abort();

      // Assert
      await expect(pending).rejects.toThrow();
    });
  });

  describe('resolveAction', () => {
    it('should post the confirmation to the pending action endpoint', async () => {
      // Arrange
      global.fetch = vi.fn().mockResolvedValue(okJson({ reply: 'Đã đặt chỗ' }));

      // Act
      await assistantService.resolveAction('c1', 'a9', true);

      // Assert
      const [url, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(url).toMatch(/\/conversations\/c1\/actions\/a9\/confirm$/);
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body)).toEqual({ confirm: true });
    });
  });

  describe('endConversation', () => {
    it('should send DELETE for the conversation', async () => {
      // Arrange
      global.fetch = vi.fn().mockResolvedValue(okJson(null));

      // Act
      await assistantService.endConversation('c1');

      // Assert
      const [url, init] = (global.fetch as ReturnType<typeof vi.fn>).mock.calls[0];
      expect(url).toMatch(/\/conversations\/c1$/);
      expect(init.method).toBe('DELETE');
    });
  });

  describe('speechUrl', () => {
    it('should build the spoken reply URL from the speech id', () => {
      // Arrange
      const speechId = 'sp-42';

      // Act
      const url = assistantService.speechUrl(speechId);

      // Assert
      expect(url).toMatch(/\/api\/assistant\/speech\/sp-42$/);
    });

    it('should fall back to the gateway on localhost:8080 when VITE_ASSISTANT_API_URL is not set', async () => {
      // Arrange
      vi.stubEnv('VITE_ASSISTANT_API_URL', '');
      vi.resetModules();
      const { assistantService: fresh } = await import('../assistant.service');

      // Act
      const url = fresh.speechUrl('sp-1');

      // Assert
      expect(url).toBe('http://localhost:8080/api/assistant/speech/sp-1');
      vi.unstubAllEnvs();
    });
  });
});
