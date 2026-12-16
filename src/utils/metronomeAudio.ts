/**
 * Pure metronome timing & pitch helpers + zero-asset Web Audio click synthesizer
 * designed to work completely offline on mobile browsers and Capacitor WebViews.
 */

export function computeBeatIntervalMs(bpm: number): number {
  const safeBpm = Math.min(240, Math.max(40, Math.round(bpm || 110)));
  return Math.round(60_000 / safeBpm);
}

export function getBeatFrequencyHz(beatIndex: number, isCountIn = false): number {
  const normalizedBeat = ((beatIndex % 4) + 4) % 4;
  if (normalizedBeat === 0) {
    return isCountIn ? 1320 : 1200;
  }
  return isCountIn ? 880 : 800;
}

type AudioContextCtor = new () => AudioContext;

function getAudioContextConstructor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as Window & { webkitAudioContext?: AudioContextCtor };
  return window.AudioContext || win.webkitAudioContext || null;
}

export class MetronomeAudioEngine {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      return this.ctx;
    } catch {
      return null;
    }
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Ignore autoplay resume rejection if outside gesture
      });
    }
  }

  playClick(beatIndex: number, isCountIn = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      const isDownbeat = ((beatIndex % 4) + 4) % 4 === 0;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(getBeatFrequencyHz(beatIndex, isCountIn), now);

      const peakGain = isDownbeat ? 0.24 : 0.14;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peakGain, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.045);
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  dispose(): void {
    if (!this.ctx) return;
    const current = this.ctx;
    this.ctx = null;
    if (typeof current.close === 'function') {
      void current.close().catch(() => {});
    }
  }
}
