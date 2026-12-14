/* ────────────────────────────────────────────────────────────
 *  games/storm/audio.ts — Web Audio 合成音效（吞噬连击、突进、碰撞、雷击）
 * ──────────────────────────────────────────────────────────── */

export class StormAudio {
  private ctx: AudioContext | null = null;
  enabled = true;

  private ensure(): AudioContext | null {
    if (!this.enabled) return null;
    try {
      this.ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number): void {
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + dur);
      }
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur);
    } catch {
      /* noop */
    }
  }

  playConsume(combo: number, heavy: boolean): void {
    const semitone = Math.min(14, combo);
    const base = (heavy ? 240 : 340) * Math.pow(1.06, semitone);
    this.tone(base, heavy ? 0.18 : 0.11, heavy ? 'triangle' : 'sine', heavy ? 0.14 : 0.1, base * 1.28);
  }

  playGolden(): void {
    this.tone(523, 0.14, 'triangle', 0.14, 784);
    setTimeout(() => this.tone(784, 0.2, 'triangle', 0.14, 1046), 70);
  }

  playDash(): void {
    this.tone(220, 0.18, 'sawtooth', 0.08, 640);
  }

  playClash(won: boolean): void {
    if (won) {
      this.tone(180, 0.22, 'sawtooth', 0.15, 420);
    } else {
      this.tone(190, 0.25, 'square', 0.12, 72);
    }
  }

  playExplosion(): void {
    this.tone(130, 0.3, 'sawtooth', 0.16, 42);
  }

  playThunder(): void {
    this.tone(480, 0.12, 'sawtooth', 0.09, 110);
  }

  playTierUp(): void {
    const notes = [440, 554, 659, 880];
    notes.forEach((f, idx) => {
      setTimeout(() => this.tone(f, 0.18, 'triangle', 0.11), idx * 55);
    });
  }

  playDraftPick(): void {
    this.tone(587, 0.14, 'sine', 0.12, 880);
  }

  playVictory(): void {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.26, 'triangle', 0.13), i * 85);
    });
  }

  playDefeat(): void {
    [340, 290, 220].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.24, 'sawtooth', 0.09), i * 110);
    });
  }
}
