type SoundKind = 'move' | 'capture' | 'castle' | 'check' | 'illegal' | 'game_end';

class ChessAudioEngine {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public play(kind: SoundKind, enabled: boolean, volume: number): void {
    if (!enabled || volume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const gainMaster = Math.max(0.01, Math.min(1, volume)) * 0.25;

    const tone = (freqStart: number, freqEnd: number, duration: number, type: OscillatorType, delay = 0) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + delay + duration);

      gain.gain.setValueAtTime(0.001, now + delay);
      gain.gain.linearRampToValueAtTime(gainMaster, now + delay + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.02);
    };

    switch (kind) {
      case 'move':
        tone(220, 115, 0.075, 'triangle');
        break;
      case 'capture':
        tone(310, 95, 0.11, 'sawtooth');
        tone(160, 80, 0.09, 'triangle', 0.02);
        break;
      case 'castle':
        tone(230, 120, 0.07, 'triangle', 0);
        tone(260, 130, 0.07, 'triangle', 0.09);
        break;
      case 'check':
        tone(540, 440, 0.14, 'sine', 0);
        tone(720, 620, 0.16, 'sine', 0.08);
        break;
      case 'illegal':
        tone(140, 110, 0.12, 'square');
        break;
      case 'game_end':
        tone(392, 392, 0.2, 'triangle', 0);
        tone(493.88, 493.88, 0.22, 'triangle', 0.12);
        tone(587.33, 587.33, 0.34, 'triangle', 0.24);
        break;
    }
  }
}

export const chessAudio = new ChessAudioEngine();
