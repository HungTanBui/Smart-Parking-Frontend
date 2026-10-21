import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

type Voice = typeof import('../naviVoice');

// ── Fakes for the browser speech / audio APIs jsdom does not have ──────────────
class FakeRecognition {
  static last: FakeRecognition;
  lang = '';
  interimResults = false;
  continuous = true;
  maxAlternatives = 0;
  onresult?: (e: unknown) => void;
  onerror?: (e: { error: string }) => void;
  onend?: () => void;
  start = vi.fn();
  stop = vi.fn();
  constructor() {
    FakeRecognition.last = this;
  }
}

const result = (transcript: string, isFinal: boolean) => Object.assign([{ transcript }], { isFinal });

class FakeUtterance {
  static last: FakeUtterance;
  lang = '';
  rate = 1;
  voice: unknown = null;
  onend?: () => void;
  onerror?: () => void;
  constructor(public text: string) {
    FakeUtterance.last = this;
  }
}

class FakeSource {
  buffer: unknown = null;
  onended: (() => void) | null = null;
  connect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
}

class FakeAudioContext {
  static last: FakeAudioContext;
  state = 'suspended';
  currentTime = 0;
  destination = {};
  sources: FakeSource[] = [];
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  createBuffer = vi.fn((_ch: number, n: number, rate: number) => ({ duration: n / rate, copyToChannel: vi.fn() }));
  createBufferSource = vi.fn(() => {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  });
  constructor() {
    FakeAudioContext.last = this;
  }
}

const speechSynthesisMock = () => ({
  speak: vi.fn((u: FakeUtterance) => setTimeout(() => u.onend?.(), 0)),
  cancel: vi.fn(),
  getVoices: vi.fn(() => [{ lang: 'en-US', name: 'English' }, { lang: 'vi-VN', name: 'An' }]),
});

/** A fetch Response whose body yields the given byte chunks. */
const streamResponse = (chunks: Uint8Array[], rate: string | null = '24000') => {
  const queue = [...chunks];
  return {
    ok: true,
    status: 200,
    headers: { get: (h: string) => (h === 'X-Audio-Sample-Rate' ? rate : null) },
    body: { getReader: () => ({ read: async () => (queue.length ? { done: false, value: queue.shift() } : { done: true }) }) },
  };
};

const setWindow = (key: string, value: unknown) =>
  Object.defineProperty(window, key, { value, configurable: true, writable: true });

/** Imports a fresh copy of the module after the browser globals are in place. */
const load = async (opts: { recognition?: boolean; audio?: boolean; synthesis?: boolean; secure?: boolean } = {}) => {
  const { recognition = true, audio = true, synthesis = true, secure = true } = opts;
  setWindow('SpeechRecognition', recognition ? FakeRecognition : undefined);
  setWindow('webkitSpeechRecognition', undefined);
  setWindow('isSecureContext', secure);
  setWindow('AudioContext', audio ? FakeAudioContext : undefined);
  setWindow('webkitAudioContext', undefined);
  const synth = synthesis ? speechSynthesisMock() : undefined;
  setWindow('speechSynthesis', synth);
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  vi.resetModules();
  const voice: Voice = await import('../naviVoice');
  return { voice, synth };
};

describe('naviVoice (AAA Pattern)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('isSttSupported', () => {
    it('should be true when the browser has SpeechRecognition on a secure page', async () => {
      // Arrange
      const { voice } = await load();

      // Act
      const supported = voice.isSttSupported();

      // Assert
      expect(supported).toBe(true);
    });

    it('should be false when the browser has no SpeechRecognition', async () => {
      // Arrange
      const { voice } = await load({ recognition: false });

      // Act
      const supported = voice.isSttSupported();

      // Assert
      expect(supported).toBe(false);
    });

    it('should be false on an insecure page', async () => {
      // Arrange
      const { voice } = await load({ secure: false });

      // Act
      const supported = voice.isSttSupported();

      // Assert
      expect(supported).toBe(false);
    });
  });

  describe('listen', () => {
    const handlers = () => ({ onInterim: vi.fn(), onFinal: vi.fn(), onError: vi.fn(), onEnd: vi.fn() });

    it('should start a Vietnamese single-sentence recognition', async () => {
      // Arrange
      const { voice } = await load();

      // Act
      voice.listen(handlers());

      // Assert
      const rec = FakeRecognition.last;
      expect(rec.lang).toBe('vi-VN');
      expect(rec.interimResults).toBe(true);
      expect(rec.continuous).toBe(false);
      expect(rec.start).toHaveBeenCalledOnce();
    });

    it('should report the text heard so far, final part first', async () => {
      // Arrange
      const { voice } = await load();
      const h = handlers();
      voice.listen(h);

      // Act
      FakeRecognition.last.onresult?.({ resultIndex: 0, results: [result('bãi gần ', true), result('đây', false)] });

      // Assert
      expect(h.onInterim).toHaveBeenLastCalledWith('bãi gần đây');
    });

    it('should send the trimmed final sentence when recognition ends', async () => {
      // Arrange
      const { voice } = await load();
      const h = handlers();
      voice.listen(h);
      FakeRecognition.last.onresult?.({ resultIndex: 0, results: [result(' bãi gần đây ', true)] });

      // Act
      FakeRecognition.last.onend?.();

      // Assert
      expect(h.onEnd).toHaveBeenCalledOnce();
      expect(h.onFinal).toHaveBeenCalledWith('bãi gần đây');
    });

    it('should not send anything when nothing was recognised', async () => {
      // Arrange
      const { voice } = await load();
      const h = handlers();
      voice.listen(h);

      // Act
      FakeRecognition.last.onend?.();

      // Assert
      expect(h.onEnd).toHaveBeenCalledOnce();
      expect(h.onFinal).not.toHaveBeenCalled();
    });

    it.each([
      ['not-allowed', 'Bạn chưa cho phép trang dùng micro.'],
      ['no-speech', 'Navi không nghe thấy gì, bạn thử nói lại nhé.'],
      ['audio-capture', 'Không tìm thấy micro trên thiết bị.'],
      ['network', 'Lỗi mạng khi nhận dạng giọng nói (cần internet).'],
      ['bad-grammar', 'Lỗi nhận dạng giọng nói: bad-grammar'],
    ])('should report a Vietnamese message when the error is %s', async (code, message) => {
      // Arrange
      const { voice } = await load();
      const h = handlers();
      voice.listen(h);

      // Act
      FakeRecognition.last.onerror?.({ error: code });

      // Assert
      expect(h.onError).toHaveBeenCalledWith(message);
    });

    it('should stay silent when the user stopped listening (aborted)', async () => {
      // Arrange
      const { voice } = await load();
      const h = handlers();
      voice.listen(h);

      // Act
      FakeRecognition.last.onerror?.({ error: 'aborted' });

      // Assert
      expect(h.onError).not.toHaveBeenCalled();
    });

    it('should return a function that stops the recognition', async () => {
      // Arrange
      const { voice } = await load();
      const stop = voice.listen(handlers());

      // Act
      stop();

      // Assert
      expect(FakeRecognition.last.stop).toHaveBeenCalledOnce();
    });
  });

  describe('unlockAudio', () => {
    it('should create and resume one shared AudioContext', async () => {
      // Arrange
      const { voice } = await load();

      // Act
      const first = voice.unlockAudio();
      const second = voice.unlockAudio();

      // Assert
      expect(first).toBe(second);
      expect(FakeAudioContext.last.resume).toHaveBeenCalledOnce();
    });

    it('should return null when the browser has no Web Audio', async () => {
      // Arrange
      const { voice } = await load({ audio: false });

      // Act
      const ctx = voice.unlockAudio();

      // Assert
      expect(ctx).toBeNull();
    });
  });

  describe('speak with the browser voice', () => {
    it('should read a cleaned-up reply with a Vietnamese voice when there is no server speech', async () => {
      // Arrange
      const { voice, synth } = await load();

      // Act
      await voice.speak('**Bãi A** còn chỗ 🚗 https://maps.google.com/x');

      // Assert
      expect(synth!.speak).toHaveBeenCalledOnce();
      expect(FakeUtterance.last.text).toBe('Bãi A còn chỗ');
      expect(FakeUtterance.last.lang).toBe('vi-VN');
      expect(FakeUtterance.last.voice).toEqual({ lang: 'vi-VN', name: 'An' });
    });

    it('should keep the default voice when no Vietnamese voice is installed', async () => {
      // Arrange
      const { voice, synth } = await load();
      synth!.getVoices.mockReturnValue([{ lang: 'en-US', name: 'English' }]);

      // Act
      await voice.speak('Xin chào');

      // Assert
      expect(FakeUtterance.last.voice).toBeNull();
    });

    it('should finish even when the browser voice reports an error', async () => {
      // Arrange
      const { voice, synth } = await load();
      synth!.speak.mockImplementation((u: FakeUtterance) => setTimeout(() => u.onerror?.(), 0));

      // Act
      const done = voice.speak('Xin chào');

      // Assert
      await expect(done).resolves.toBeUndefined();
    });

    it('should resolve at once when the browser cannot speak', async () => {
      // Arrange
      const { voice } = await load({ synthesis: false });

      // Act
      const done = voice.speak('Xin chào');

      // Assert
      await expect(done).resolves.toBeUndefined();
    });
  });

  describe('speak with server speech', () => {
    it('should stream the PCM reply into Web Audio and finish when the last chunk ends', async () => {
      // Arrange
      const { voice, synth } = await load();
      const chunks = [new Uint8Array(4800), new Uint8Array(5), new Uint8Array(15000)];
      global.fetch = vi.fn().mockResolvedValue(streamResponse(chunks));

      // Act
      const done = voice.speak('Xin chào', '/api/assistant/speech/s1');
      await vi.waitFor(() => expect(FakeAudioContext.last.sources.at(-1)?.onended).toBeTypeOf('function'));
      FakeAudioContext.last.sources.at(-1)!.onended!();
      await done;

      // Assert
      const ctx = FakeAudioContext.last;
      expect(global.fetch).toHaveBeenCalledWith('/api/assistant/speech/s1', expect.objectContaining({ signal: expect.any(AbortSignal) }));
      expect(ctx.sources.length).toBeGreaterThanOrEqual(2);
      expect(ctx.sources[0].start).toHaveBeenCalled();
      expect(ctx.createBuffer).toHaveBeenCalledWith(1, 2400, 24000);
      expect(synth!.speak).not.toHaveBeenCalled();
    });

    it('should assume 24 kHz when the server does not send the sample rate', async () => {
      // Arrange
      const { voice } = await load();
      global.fetch = vi.fn().mockResolvedValue(streamResponse([new Uint8Array(4800)], null));

      // Act
      const done = voice.speak('Xin chào', '/speech/s2');
      await vi.waitFor(() => expect(FakeAudioContext.last.sources.at(-1)?.onended).toBeTypeOf('function'));
      FakeAudioContext.last.sources.at(-1)!.onended!();
      await done;

      // Assert
      expect(FakeAudioContext.last.createBuffer).toHaveBeenCalledWith(1, 2400, 24000);
    });

    it('should finish without playing when the server sends no audio', async () => {
      // Arrange
      const { voice, synth } = await load();
      global.fetch = vi.fn().mockResolvedValue(streamResponse([]));

      // Act
      await voice.speak('Xin chào', '/speech/empty');

      // Assert
      expect(FakeAudioContext.last.sources).toHaveLength(0);
      expect(synth!.speak).not.toHaveBeenCalled();
    });

    it('should fall back to the browser voice when the server speech fails', async () => {
      // Arrange
      const { voice, synth } = await load();
      global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 503, headers: { get: () => null }, body: null });

      // Act
      await voice.speak('Xin chào', '/speech/s3');

      // Assert
      expect(synth!.speak).toHaveBeenCalledOnce();
    });

    it('should fall back to the browser voice when the browser has no Web Audio', async () => {
      // Arrange
      const { voice, synth } = await load({ audio: false });
      global.fetch = vi.fn();

      // Act
      await voice.speak('Xin chào', '/speech/s4');

      // Assert
      expect(global.fetch).not.toHaveBeenCalled();
      expect(synth!.speak).toHaveBeenCalledOnce();
    });

    it('should stop quietly, without the browser voice, when interrupted while downloading', async () => {
      // Arrange
      const { voice, synth } = await load();
      global.fetch = vi.fn().mockImplementation((_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }));
      const done = voice.speak('Xin chào', '/speech/s5');
      await vi.waitFor(() => expect(global.fetch).toHaveBeenCalled());

      // Act
      voice.stopSpeaking();
      await done;

      // Assert
      expect(synth!.speak).not.toHaveBeenCalled();
    });
  });

  describe('stopSpeaking', () => {
    it('should cancel the browser voice and stop every scheduled audio chunk', async () => {
      // Arrange
      const { voice, synth } = await load();
      global.fetch = vi.fn().mockResolvedValue(streamResponse([new Uint8Array(4800), new Uint8Array(15000)]));
      void voice.speak('Xin chào', '/speech/s6');
      await vi.waitFor(() => expect(FakeAudioContext.last.sources.at(-1)?.onended).toBeTypeOf('function'));
      const sources = FakeAudioContext.last.sources;
      sources[0].stop.mockImplementation(() => {
        throw new Error('not started');
      });

      // Act
      voice.stopSpeaking();

      // Assert
      expect(synth!.cancel).toHaveBeenCalled();
      sources.forEach((s) => expect(s.stop).toHaveBeenCalled());
    });

    it('should do nothing harmful when nothing is playing', async () => {
      // Arrange
      const { voice, synth } = await load();

      // Act
      voice.stopSpeaking();

      // Assert
      expect(synth!.cancel).toHaveBeenCalledOnce();
    });
  });
});
