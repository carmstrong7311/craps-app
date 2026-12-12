import { useSettings } from '../state/settings';

export type HapticKind = 'light' | 'medium' | 'success' | 'warning';
export type SoundKind = 'dice' | 'chip' | 'win';

/** Native implementation (Capacitor Haptics) is installed by platform/native.ts. */
export interface HapticsImpl {
  haptic(kind: HapticKind): void;
}

let hapticsImpl: HapticsImpl = {
  haptic(kind) {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(kind === 'light' ? 8 : kind === 'success' ? [12, 40, 12] : 18);
      } catch {
        /* ignore */
      }
    }
  },
};
export const setHapticsImpl = (h: HapticsImpl) => {
  hapticsImpl = h;
};

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (ctx) return ctx;
  const AC = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
  if (!AC) return null;
  // Ambient audio session: on iOS this respects the ring/silent switch and mixes with other audio.
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  if (nav.audioSession) nav.audioSession.type = 'ambient';
  ctx = new AC();
  return ctx;
}

/** Short synthesized sounds: no audio assets to ship, works offline. */
function play(kind: SoundKind) {
  const ac = audio();
  if (!ac) return;
  if (ac.state === 'suspended') void ac.resume();
  const t0 = ac.currentTime;
  const noiseBurst = (at: number, dur: number, gain: number, freq: number) => {
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    const g = ac.createGain();
    g.gain.value = gain;
    src.connect(bp).connect(g).connect(ac.destination);
    src.start(at);
  };
  if (kind === 'dice') {
    for (let i = 0; i < 5; i++)
      noiseBurst(t0 + i * 0.07 + Math.random() * 0.03, 0.05, 0.5, 2200 + Math.random() * 1200);
  } else if (kind === 'chip') {
    noiseBurst(t0, 0.04, 0.6, 4200);
    noiseBurst(t0 + 0.03, 0.03, 0.3, 5200);
  } else {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(660, t0);
    o.frequency.setValueAtTime(880, t0 + 0.09);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.15, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.3);
    o.connect(g).connect(ac.destination);
    o.start(t0);
    o.stop(t0 + 0.32);
  }
}

export const feedback = {
  haptic(kind: HapticKind) {
    if (useSettings.getState().haptics) hapticsImpl.haptic(kind);
  },
  sound(kind: SoundKind) {
    if (!useSettings.getState().sound) return;
    try {
      play(kind);
    } catch {
      /* audio unavailable */
    }
  },
};
