// Voice for Navi, ported from assistant-service's /demo page:
// STT = the browser's Web Speech API (Chrome/Edge, needs internet), TTS = server stream (Azure → Piper) with the browser voice as fallback.

/* eslint-disable @typescript-eslint/no-explicit-any */
const SpeechRecognitionCtor: any =
  typeof window !== 'undefined' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : undefined;

export const isSttSupported = () => !!SpeechRecognitionCtor && window.isSecureContext;

const STT_ERRORS: Record<string, string> = {
  'not-allowed': 'Bạn chưa cho phép trang dùng micro.',
  'no-speech': 'Navi không nghe thấy gì, bạn thử nói lại nhé.',
  'audio-capture': 'Không tìm thấy micro trên thiết bị.',
  network: 'Lỗi mạng khi nhận dạng giọng nói (cần internet).',
};

interface ListenHandlers {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}

/** Listens for one sentence in Vietnamese; returns a function that stops listening early. */
export function listen({ onInterim, onFinal, onError, onEnd }: ListenHandlers): () => void {
  const recognition = new SpeechRecognitionCtor();
  recognition.lang = 'vi-VN';
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  let finalText = '';
  recognition.onresult = (e: any) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript;
      else interim += r[0].transcript;
    }
    onInterim(finalText + interim);
  };
  recognition.onerror = (e: any) => {
    if (e.error !== 'aborted') onError(STT_ERRORS[e.error] ?? `Lỗi nhận dạng giọng nói: ${e.error}`);
  };
  recognition.onend = () => {
    onEnd();
    if (finalText.trim()) onFinal(finalText.trim());
  };
  recognition.start();
  return () => recognition.stop();
}

// ── TTS ──────────────────────────────────────────────────────────────────────
let audioCtx: AudioContext | null = null;
let playback: { controller: AbortController; sources: AudioBufferSourceNode[]; stopped: boolean } | null = null;

/** Browsers only allow audio after a user gesture: call this inside a click handler (mic/send). */
export function unlockAudio() {
  const Ctx = window.AudioContext || (window as any).webkitAudioContext;
  if (!Ctx) return null;
  audioCtx ??= new Ctx();
  if (audioCtx.state === 'suspended') void audioCtx.resume();
  return audioCtx;
}

export function stopSpeaking() {
  window.speechSynthesis?.cancel();
  if (playback) {
    playback.stopped = true;
    playback.controller.abort();
    playback.sources.forEach((s) => {
      try {
        s.stop();
      } catch {
        /* not started yet */
      }
    });
    playback = null;
  }
}

const toSpeakable = (text: string) =>
  text
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_#`>|]/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

function speakWithBrowser(text: string): Promise<void> {
  return new Promise((resolve) => {
    if (!window.speechSynthesis) return resolve();
    const u = new SpeechSynthesisUtterance(toSpeakable(text));
    u.lang = 'vi-VN';
    const vi = speechSynthesis.getVoices().find((v) => v.lang?.toLowerCase().startsWith('vi'));
    if (vi) u.voice = vi;
    u.rate = 1.05;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

/** Streams 16-bit LE mono PCM from the server and plays it with Web Audio as soon as the first chunk arrives. */
async function playServerSpeech(url: string): Promise<void> {
  const ctx = unlockAudio();
  if (!ctx) throw new Error('Web Audio not supported');
  const current = { controller: new AbortController(), sources: [] as AudioBufferSourceNode[], stopped: false };
  playback = current;

  const res = await fetch(url, { signal: current.controller.signal });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const rate = Number(res.headers.get('X-Audio-Sample-Rate')) || 24000;
  const reader = res.body.getReader();
  const FIRST = rate * 0.1;
  const NEXT = rate * 0.3;
  let pending = new Uint8Array(0);
  let playAt = 0;

  const schedule = (bytes: Uint8Array) => {
    const n = Math.floor(bytes.length / 2);
    if (n === 0 || current.stopped) return;
    const view = new DataView(bytes.buffer, bytes.byteOffset, n * 2);
    const samples = new Float32Array(n);
    for (let i = 0; i < n; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
    const buffer = ctx.createBuffer(1, n, rate);
    buffer.copyToChannel(samples, 0);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    if (playAt < ctx.currentTime + 0.02) playAt = ctx.currentTime + 0.05;
    source.start(playAt);
    playAt += buffer.duration;
    current.sources.push(source);
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const merged = new Uint8Array(pending.length + value.length);
    merged.set(pending);
    merged.set(value, pending.length);
    pending = merged;
    if (pending.length >= (current.sources.length ? NEXT : FIRST) * 2) {
      const usable = pending.length - (pending.length % 2);
      schedule(pending.subarray(0, usable));
      pending = pending.slice(usable);
    }
  }
  schedule(pending);

  const last = current.sources[current.sources.length - 1];
  if (!last || current.stopped) return;
  await new Promise<void>((resolve) => {
    last.onended = () => resolve();
  });
  if (playback === current) playback = null;
}

/** Reads the reply aloud; resolves when finished or interrupted by stopSpeaking(). */
export async function speak(text: string, speechUrl?: string | null): Promise<void> {
  stopSpeaking();
  if (speechUrl) {
    try {
      return await playServerSpeech(speechUrl);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
    }
  }
  return speakWithBrowser(text);
}
