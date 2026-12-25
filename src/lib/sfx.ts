import { getState } from './store';

/* Âm thanh tổng hợp bằng Web Audio, không cần tệp nhạc.
   Độc lập với mức hiệu ứng hình: tắt hiệu ứng vẫn nghe được tiếng, và ngược lại. */

/** Âm lượng chung, từ 0 đến 1. */
const VOLUME = 0.45;

let ctx: AudioContext | undefined;
let out: AudioNode;
let hiss: AudioBuffer;

function wake() {
  if (!getState().settings.sound) return;
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return; }
    const gain = ctx.createGain(), limit = ctx.createDynamicsCompressor();
    gain.gain.value = VOLUME;
    gain.connect(limit).connect(ctx.destination);
    out = gain;
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}
// Trình duyệt chỉ cho phát tiếng sau khi người dùng bấm hoặc gõ, nên mở loa ngay ở lần đầu.
if (typeof window !== 'undefined') for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, wake, { capture: true, passive: true });

/** Tắt dần theo hàm mũ để không có tiếng "tạch" ở cuối. */
function envelope(at: number, dur: number, peak: number) {
  const g = ctx!.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + Math.min(0.012, dur / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  g.connect(out);
  return g;
}

function tone(after: number, freq: number, dur: number, peak: number, type: OscillatorType = 'triangle', to = freq) {
  const at = ctx!.currentTime + after, o = ctx!.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  o.connect(envelope(at, dur, peak));
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** Tiếng gió: nhiễu trắng qua bộ lọc trượt từ tần số này sang tần số kia. */
function wind(after: number, from: number, to: number, dur: number, peak: number, q = 1.2) {
  const at = ctx!.currentTime + after, n = ctx!.createBufferSource(), f = ctx!.createBiquadFilter();
  n.buffer = hiss;
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(from, at);
  f.frequency.exponentialRampToValueAtTime(to, at + dur);
  n.connect(f).connect(envelope(at, dur, peak));
  n.start(at, Math.random() * 0.4);
  n.stop(at + dur + 0.02);
}

/** Tiếng trống trầm. */
const drum = (after: number, peak: number) => { tone(after, 150, 0.38, peak, 'sine', 46); wind(after, 900, 180, 0.12, peak * 0.5, 0.7); };

/** Âm giai ngũ cung: chuỗi đúng càng dài thì nốt càng cao, mà nốt nào cũng thuận tai. */
const STEPS = [0, 2, 4, 7, 9];
export const pitch = (step: number) => 523.25 * 2 ** ((STEPS[step % 5] + 12 * Math.floor(step / 5)) / 12);
const climb = (combo: number) => Math.min(Math.max(combo, 1) - 1, 7);

const SOUNDS = {
  correct(combo: number, big: boolean) {
    const s = climb(combo);
    tone(0, pitch(s), 0.16, 0.5);
    tone(0.08, pitch(s + 2), 0.34, 0.5);
    if (!big) return;
    drum(0, 0.8);
    for (const i of [0, 1, 2]) tone(0.18 + i * 0.07, pitch(s + 3 + i), 0.4, 0.32);
  },
  wrong() { tone(0, 220, 0.16, 0.4, 'sine', 185); tone(0.12, 175, 0.26, 0.4, 'sine', 130); },
  slash(combo: number, big: boolean) { wind(0, 6500, 900, 0.2, 0.55); tone(0.05, 2350, 0.3, 0.12, 'sine'); tone(0.05, 3520, 0.22, 0.07, 'sine'); SOUNDS.correct(combo, big); },
  choose() { tone(0, 420, 0.09, 0.4, 'sine', 760); },
  flip() { wind(0, 1100, 3400, 0.14, 0.7); },
  known() { wind(0, 900, 4200, 0.22, 0.45); tone(0.06, pitch(2), 0.22, 0.34); },
  again() { wind(0, 3200, 600, 0.24, 0.42); tone(0.06, 262, 0.2, 0.3, 'triangle', 220); },
  link(combo: number, big: boolean) { tone(0, 1500, 0.13, 0.12, 'sawtooth', 240); wind(0, 5200, 2400, 0.12, 0.35); SOUNDS.correct(combo, big); },
  slam() { drum(0, 0.9); wind(0.02, 700, 220, 0.4, 0.3, 0.6); },
  finale(score: number) {
    if (score < 0.5) { tone(0, pitch(2), 0.3, 0.34); tone(0.18, pitch(0), 0.5, 0.34); return; }
    drum(0, 0.8);
    const notes = score === 1 ? [0, 2, 3, 5, 7, 8] : [0, 2, 3, 5];
    notes.forEach((n, i) => tone(i * 0.1, pitch(n), i === notes.length - 1 ? 0.9 : 0.24, 0.42));
    if (score === 1) { drum(0.5, 0.8); tone(0.5, pitch(5), 0.9, 0.26); }
  },
};
type Sounds = typeof SOUNDS;

/** Phát một tiếng. Không làm gì khi người dùng tắt tiếng hoặc trình duyệt chưa cho phát. */
export function play<K extends keyof Sounds>(name: K, ...args: Parameters<Sounds[K]>) {
  if (!getState().settings.sound || ctx?.state !== 'running') return;
  (SOUNDS[name] as (...a: Parameters<Sounds[K]>) => void)(...args);
}

/** Dùng khi vừa bật tiếng: mở loa rồi kêu thử một tiếng. */
export function preview() {
  wake();
  ctx?.resume().then(() => play('correct', 1, false), () => {});
}
