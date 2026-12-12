/* ────────────────────────────────────────────────────────────
 *  ui/audio.ts — Web Audio synth for move/capture/win/lose SFX
 *  + BGM playback (demon mode / 斗地主) via media elements.
 * ──────────────────────────────────────────────────────────── */

import { publicAssetUrl } from '../assets/url';
import demonBgmUrl from '../assets/demon-bgm.m4a';

/** 斗地主牌桌 BGM。放在 public/ 下，由 Service Worker 按需缓存。 */
const DDZ_BGM_URL = publicAssetUrl('games/ddz/bgm/ddz-theme.mp3');

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private _enabled = true;
  private _bgm: HTMLAudioElement | null = null;
  private _ddzBgm: HTMLAudioElement | null = null;
  private active = true;
  private resume: HTMLAudioElement[] = [];

  setActive(active: boolean): void {
    if (active === this.active) return;
    this.active = active;
    if (active) {
      for (const track of this.resume) track.play().catch(() => {});
      this.resume = [];
    } else {
      for (const track of [this._bgm, this._ddzBgm]) {
        if (!track || track.paused) continue;
        this.resume.push(track);
        track.pause();
      }
    }
  }

  get enabled(): boolean {
    return this._enabled;
  }
  set enabled(v: boolean) {
    this._enabled = v;
  }

  private ensure(): AudioContext | null {
    if (!this._enabled || !this.active) return null;
    try {
      this.ctx = this.ctx || new (window.AudioContext || (window as any).webkitAudioContext)();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private beep(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.15): void {
    const ctx = this.ensure();
    if (!ctx) return;
    try {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.value = vol;
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      o.stop(ctx.currentTime + dur);
    } catch {
      /* noop */
    }
  }

  /** Start demon-mode BGM (idempotent, resumes if paused). */
  startBGM(): void {
    if (!this._enabled || !this.active) return;
    try {
      if (!this._bgm) {
        this._bgm = new Audio(demonBgmUrl);
        this._bgm.loop = true;
        this._bgm.volume = 0.45;
      }
      if (this._bgm.paused) {
        this._bgm.play().catch(() => {
          /* autoplay blocked — will retry on gesture */
        });
      }
    } catch {
      /* noop */
    }
  }

  /** Stop demon-mode BGM. */
  stopBGM(): void {
    try {
      if (this._bgm && !this._bgm.paused) this._bgm.pause();
    } catch {
      /* noop */
    }
  }

  /** 斗地主牌桌 BGM。与恶魔主题互不影响，各自独立通道。 */
  startDdzBgm(): void {
    try {
      if (!this._ddzBgm) {
        this._ddzBgm = new Audio(DDZ_BGM_URL);
        this._ddzBgm.loop = true;
        this._ddzBgm.volume = 0.4;
        this._ddzBgm.preload = 'auto';
      }
      if (this._ddzBgm.paused) {
        this._ddzBgm.play().catch(() => {
          /* 自动播放被拦：等下一次点击再试 */
        });
      }
    } catch {
      /* noop */
    }
  }

  stopDdzBgm(): void {
    try {
      if (this._ddzBgm && !this._ddzBgm.paused) this._ddzBgm.pause();
    } catch {
      /* noop */
    }
  }

  move(): void {
    this.beep(480, 0.06);
  }
  select(): void {
    this.beep(660, 0.04, 'sine', 0.08);
  }
  capture(): void {
    this.beep(220, 0.1, 'square', 0.12);
    setTimeout(() => this.beep(520, 0.08), 70);
  }
  bad(): void {
    this.beep(180, 0.08, 'square', 0.08);
  }
  check(): void {
    this.beep(880, 0.12, 'sawtooth', 0.1);
  }
  win(): void {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.beep(f, 0.15), i * 140));
  }
  lose(): void {
    this.beep(392, 0.15);
    setTimeout(() => this.beep(330, 0.25), 160);
  }
  hint(): void {
    this.beep(880, 0.08, 'sine', 0.12);
  }
  undo(): void {
    this.beep(300, 0.06);
  }
}
