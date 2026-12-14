/* ────────────────────────────────────────────────────────────
 *  games/storm/controller.ts — 输入、HUD、肉鸽三选一与游戏主循环
 * ──────────────────────────────────────────────────────────── */

import { mustEl } from '../../shared/ui/dom';
import { StormAudio } from './audio';
import { DAYS, RELICS, TIER_THRESHOLDS } from './config';
import { StormEngine } from './engine';
import { type ScreenFloater, StormScene } from './scene';
import type { DifficultyMode, GamePhase, RelicId } from './types';

const STORAGE_KEY = 'storm_ranch_3d_best_v1';

interface BestRecord {
  bestDay: number;
  bestScore: number;
}

function loadBest(): BestRecord {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { bestDay: 0, bestScore: 0 };
    const parsed = JSON.parse(raw) as Partial<BestRecord>;
    return {
      bestDay: Number(parsed.bestDay) || 0,
      bestScore: Number(parsed.bestScore) || 0,
    };
  } catch {
    return { bestDay: 0, bestScore: 0 };
  }
}

function saveBest(rec: BestRecord): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rec));
  } catch {
    /* noop */
  }
}

const RARITY_LABEL: Record<string, string> = {
  common: '普通',
  rare: '稀有',
  epic: '史诗',
};

const SYNERGY_LABEL: Record<string, string> = {
  growth: '吞噬成长',
  combat: '对抗压制',
  mobility: '机动抢点',
};

export class StormController {
  private root: HTMLElement;
  private stage: HTMLElement;
  private audio = new StormAudio();
  private engine: StormEngine;
  private scene: StormScene;

  private rafId = 0;
  private lastTs = 0;
  private active = false;
  private lastPhase: GamePhase = 'title';
  private bannerTimer = 0;
  private best: BestRecord = loadBest();
  private difficulty: DifficultyMode = 'normal';
  private keys = new Set<string>();

  // HUD 元素
  private hudDay: HTMLElement;
  private hudTime: HTMLElement;
  private hudScore: HTMLElement;
  private hudTarget: HTMLElement;
  private hudAiScore: HTMLElement;
  private hudTier: HTMLElement;
  private hudCoins: HTMLElement;
  private hudCombo: HTMLElement;
  private hudEnergyBar: HTMLElement;
  private hudDashBtn: HTMLButtonElement;
  private hudBanner: HTMLElement;
  private hudFloaters: HTMLElement;
  private overlay: HTMLElement;
  private statusPill: HTMLElement;
  private relicListEl: HTMLElement;
  private leaderboardEl: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
    this.stage = mustEl<HTMLElement>('storm-stage');

    this.hudDay = mustEl('storm-hud-day');
    this.hudTime = mustEl('storm-hud-time');
    this.hudScore = mustEl('storm-hud-score');
    this.hudTarget = mustEl('storm-hud-target');
    this.hudAiScore = mustEl('storm-hud-ai');
    this.hudTier = mustEl('storm-hud-tier');
    this.hudCoins = mustEl('storm-hud-coins');
    this.hudCombo = mustEl('storm-hud-combo');
    this.hudEnergyBar = mustEl('storm-energy-fill');
    this.hudDashBtn = mustEl<HTMLButtonElement>('storm-dash-btn');
    this.hudBanner = mustEl('storm-banner');
    this.hudFloaters = mustEl('storm-floaters');
    this.overlay = mustEl('storm-overlay');
    this.statusPill = mustEl('storm-status-pill');
    this.relicListEl = mustEl('storm-relics-panel');
    this.leaderboardEl = mustEl('storm-leaderboard');

    this.engine = new StormEngine({
      onConsume: (combo, heavy) => this.audio.playConsume(combo, heavy),
      onGolden: () => this.audio.playGolden(),
      onDash: () => this.audio.playDash(),
      onClash: (won) => this.audio.playClash(won),
      onExplosion: () => this.audio.playExplosion(),
      onThunder: () => this.audio.playThunder(),
      onTierUp: () => this.audio.playTierUp(),
      onShake: (amt) => this.scene.addShake(amt),
      onBanner: (text, tone) => this.showBanner(text, tone ?? 'info'),
    });

    this.scene = new StormScene(this.stage);
    this.bindEvents();
    this.renderOverlay();
    this.syncHUD();
  }

  enter(): void {
    this.active = true;
    this.scene.resize(this.stage);
    this.lastTs = performance.now();
    if (!this.rafId) {
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  leave(): void {
    this.active = false;
    if (this.engine.phase === 'playing') {
      this.engine.phase = 'paused';
      this.renderOverlay();
    }
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private loop = (ts: number): void => {
    if (!this.active) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    this.updateKeyAxes();
    this.engine.step(dt);

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.hudBanner.classList.remove('show');
      }
    }

    const floaters = this.scene.syncAndRender(this.engine, dt);
    this.renderFloaters(floaters);
    this.syncHUD();

    if (this.engine.phase !== this.lastPhase) {
      this.onPhaseChanged(this.engine.phase);
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private onPhaseChanged(next: GamePhase): void {
    this.lastPhase = next;
    if (next === 'victory') {
      this.audio.playVictory();
      this.updateBestRecord(DAYS.length);
    } else if (next === 'defeat') {
      this.audio.playDefeat();
      this.updateBestRecord(this.engine.dayIndex);
    } else if (next === 'draft') {
      this.audio.playTierUp();
      this.updateBestRecord(this.engine.dayIndex + 1);
    }
    this.renderOverlay();
    this.renderSidePanels();
  }

  private updateBestRecord(clearedDay: number): void {
    let changed = false;
    if (clearedDay > this.best.bestDay) {
      this.best.bestDay = clearedDay;
      changed = true;
    }
    if (this.engine.totalScore > this.best.bestScore) {
      this.best.bestScore = this.engine.totalScore;
      changed = true;
    }
    if (changed) saveBest(this.best);
  }

  private showBanner(text: string, tone: 'info' | 'gold' | 'warn'): void {
    this.hudBanner.textContent = text;
    this.hudBanner.dataset.tone = tone;
    this.hudBanner.classList.add('show');
    this.bannerTimer = 2.6;
  }

  private updateKeyAxes(): void {
    let kx = 0;
    let kz = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kz += 1;
    this.engine.moveKeyX = kx;
    this.engine.moveKeyZ = kz;
  }

  private bindEvents(): void {
    const updatePointer = (e: PointerEvent) => {
      if (this.engine.phase !== 'playing') return;
      const pt = this.scene.screenToGround(e.clientX, e.clientY);
      if (pt) {
        this.engine.inputTargetX = pt.x;
        this.engine.inputTargetZ = pt.z;
        this.engine.hasPointerTarget = true;
      }
    };

    this.scene.canvas.addEventListener('pointermove', updatePointer);
    this.scene.canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 2) {
        this.engine.triggerPlayerDash();
        return;
      }
      updatePointer(e);
    });
    this.scene.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.hudDashBtn.addEventListener('click', () => this.engine.triggerPlayerDash());

    mustEl('storm-pause-btn').addEventListener('click', () => this.togglePause());
    mustEl('storm-fullscreen-btn').addEventListener('click', () => this.toggleFullscreen());
    mustEl('storm-restart-btn').addEventListener('click', () => this.startRun());

    const soundBtn = mustEl<HTMLButtonElement>('storm-sound-btn');
    soundBtn.addEventListener('click', () => {
      this.audio.enabled = !this.audio.enabled;
      soundBtn.textContent = this.audio.enabled ? '音效：开' : '音效：关';
      soundBtn.setAttribute('aria-pressed', String(this.audio.enabled));
    });

    const diffSelect = mustEl<HTMLSelectElement>('storm-difficulty');
    diffSelect.addEventListener('change', () => {
      this.difficulty = diffSelect.value === 'hard' ? 'hard' : 'normal';
      if (this.engine.phase === 'title') this.renderOverlay();
    });

    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        if (this.engine.phase === 'playing') e.preventDefault();
      }
      this.keys.add(e.code);
      if (e.code === 'Space' && this.engine.phase === 'playing') {
        this.engine.triggerPlayerDash();
      } else if ((e.code === 'Escape' || e.code === 'KeyP') && (this.engine.phase === 'playing' || this.engine.phase === 'paused')) {
        this.togglePause();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    const ro = new ResizeObserver(() => {
      if (this.active) this.scene.resize(this.stage);
    });
    ro.observe(this.stage);
  }

  private startRun(): void {
    this.engine.startNewRun(this.difficulty);
    this.lastPhase = this.engine.phase;
    this.renderOverlay();
    this.renderSidePanels();
    this.showBanner(`第 1 天 · ${this.engine.dayConfig.title}`, 'info');
  }

  private togglePause(): void {
    if (this.engine.phase === 'playing') {
      this.engine.phase = 'paused';
    } else if (this.engine.phase === 'paused') {
      this.engine.phase = 'playing';
      this.lastTs = performance.now();
    }
    this.lastPhase = this.engine.phase;
    this.renderOverlay();
  }

  private toggleFullscreen(): void {
    const holder = this.root.querySelector<HTMLElement>('.storm-holder');
    if (!holder) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      holder.requestFullscreen?.().catch(() => {});
    }
  }

  private syncHUD(): void {
    const cfg = this.engine.dayConfig;
    const p = this.engine.player;
    const topAI = this.engine.getTopAIScore();

    this.hudDay.textContent = `第 ${cfg.day}/${DAYS.length} 天 · ${cfg.title}`;
    this.hudTime.textContent = `${Math.ceil(this.engine.timeLeft)}s`;
    this.hudTime.classList.toggle('urgent', this.engine.timeLeft <= 10 && this.engine.phase === 'playing');
    this.hudScore.textContent = String(p.score);
    this.hudTarget.textContent = String(cfg.targetScore);
    this.hudAiScore.textContent = String(topAI);
    this.hudAiScore.classList.toggle('danger', topAI > p.score);

    const nextThreshold = TIER_THRESHOLDS[p.tier] ?? null;
    this.hudTier.textContent = nextThreshold ? `T${p.tier} (${Math.round(p.power)}/${nextThreshold})` : `T${p.tier} MAX`;
    this.hudCoins.textContent = String(this.engine.coins);

    if (p.combo >= 3) {
      this.hudCombo.textContent = `COMBO x${p.combo}`;
      this.hudCombo.classList.add('active');
    } else {
      this.hudCombo.classList.remove('active');
    }

    this.hudEnergyBar.style.width = `${Math.round((p.energy / p.maxEnergy) * 100)}%`;
    const dashReady = p.dashCooldown <= 0 && p.energy >= 24 * this.engine.mods.dashCostMul && p.stunTimer <= 0;
    this.hudDashBtn.disabled = !dashReady || this.engine.phase !== 'playing';
    this.hudDashBtn.textContent =
      p.dashCooldown > 0 ? `突进 ${p.dashCooldown.toFixed(1)}s` : '风压突进 / 甩射 (Space)';

    this.statusPill.textContent = `Day ${cfg.day} · T${p.tier}`;

    // 每 ~15 帧刷新一次侧栏榜单（轻量）
    if (Math.floor(this.engine.elapsed * 4) !== Math.floor((this.engine.elapsed - 0.016) * 4)) {
      this.renderLeaderboard();
    }
  }

  private renderFloaters(list: ScreenFloater[]): void {
    this.hudFloaters.innerHTML = list
      .map(
        (f) =>
          `<div class="storm-floater" style="transform:translate(${f.x.toFixed(0)}px,${f.y.toFixed(0)}px);color:${f.color};opacity:${f.opacity.toFixed(2)}">${f.text}</div>`,
      )
      .join('');
  }

  private renderSidePanels(): void {
    this.renderLeaderboard();
    const entries = Object.entries(this.engine.relics).filter(([, count]) => (count ?? 0) > 0);
    if (entries.length === 0) {
      this.relicListEl.innerHTML = '<p class="storm-muted">通关第 1 天后即可选择肉鸽进化词条。</p>';
      return;
    }
    this.relicListEl.innerHTML = entries
      .map(([id, count]) => {
        const def = RELICS.find((r) => r.id === id);
        if (!def) return '';
        return `<div class="storm-relic-chip rarity-${def.rarity}"><span>${def.icon} ${def.name}</span><b>Lv.${count}</b></div>`;
      })
      .join('');
  }

  private renderLeaderboard(): void {
    const sorted = [...this.engine.allTornadoes].sort((a, b) => b.score - a.score);
    this.leaderboardEl.innerHTML = sorted
      .map(
        (t, idx) =>
          `<div class="storm-rank-row ${t.isPlayer ? 'me' : ''}"><span>#${idx + 1} ${t.name}</span><span>T${t.tier} · ${t.score} 分</span></div>`,
      )
      .join('');
  }

  private renderOverlay(): void {
    const phase = this.engine.phase;
    if (phase === 'playing') {
      this.overlay.hidden = true;
      this.overlay.innerHTML = '';
      return;
    }
    this.overlay.hidden = false;

    if (phase === 'title') {
      this.overlay.innerHTML = `
        <div class="storm-modal">
          <div class="storm-badge">3D 肉鸽 · AI 实时对抗</div>
          <h2>风暴牧场 3D</h2>
          <p class="storm-sub">操控你的 3D 龙卷风席卷牧场，与 AI 对手争夺黄金粮仓、正面压制撞击，并在 7 天风暴远征中构筑你的肉鸽进化流派！</p>
          <div class="storm-best-row">
            <span>历史最高通关：<b>第 ${this.best.bestDay} 天</b></span>
            <span>最高总分：<b>${this.best.bestScore}</b></span>
          </div>
          <div class="storm-modal-actions">
            <button type="button" class="btn primary" data-act="start-normal">普通远征（推荐）</button>
            <button type="button" class="btn soft" data-act="start-hard">高压挑战</button>
          </div>
        </div>`;
    } else if (phase === 'paused') {
      this.overlay.innerHTML = `
        <div class="storm-modal">
          <h2>风暴已暂停</h2>
          <p class="storm-sub">第 ${this.engine.dayConfig.day} 天 · ${this.engine.dayConfig.title}</p>
          <div class="storm-modal-actions">
            <button type="button" class="btn primary" data-act="resume">继续游戏</button>
            <button type="button" class="btn soft" data-act="restart">重新开始</button>
          </div>
        </div>`;
    } else if (phase === 'draft') {
      const cfg = this.engine.dayConfig;
      const cards = this.engine.draftChoices
        .map((r) => {
          const stacks = this.engine.relics[r.id] ?? 0;
          return `
            <button type="button" class="storm-draft-card rarity-${r.rarity}" data-relic="${r.id}">
              <div class="storm-card-top">
                <span class="storm-card-icon">${r.icon}</span>
                <span class="storm-card-tag">${RARITY_LABEL[r.rarity]} · ${SYNERGY_LABEL[r.synergy]}</span>
              </div>
              <h4>${r.name}${stacks > 0 ? ` <small>Lv.${stacks + 1}</small>` : ''}</h4>
              <p>${r.desc}</p>
            </button>`;
        })
        .join('');
      const canReroll = this.engine.coins >= this.engine.rerollCost;
      this.overlay.innerHTML = `
        <div class="storm-modal wide">
          <div class="storm-badge gold">第 ${cfg.day} 天通关！+金币奖励</div>
          <h2>选择一项风暴进化</h2>
          <p class="storm-sub">明日预告：<b>第 ${cfg.day + 1} 天 · ${DAYS[this.engine.dayIndex + 1].title}</b> — ${DAYS[this.engine.dayIndex + 1].subtitle}</p>
          <div class="storm-draft-grid">${cards}</div>
          <div class="storm-modal-actions">
            <button type="button" class="btn soft" data-act="reroll" ${canReroll ? '' : 'disabled'}>
              🎲 刷新词条（💰 ${this.engine.rerollCost} / 当前 ${this.engine.coins}）
            </button>
          </div>
        </div>`;
    } else if (phase === 'victory' || phase === 'defeat') {
      const win = phase === 'victory';
      const cfg = this.engine.dayConfig;
      const topAI = this.engine.getTopAIScore();
      const reason = win
        ? '你成功击溃赤红飓风王，完成了全部 7 天风暴远征！'
        : this.engine.player.score < cfg.targetScore
          ? `第 ${cfg.day} 天得分 ${this.engine.player.score}，未达到目标分 ${cfg.targetScore}。`
          : `第 ${cfg.day} 天得分 ${this.engine.player.score}，落后于对手最高分 ${topAI}。`;
      this.overlay.innerHTML = `
        <div class="storm-modal">
          <div class="storm-badge ${win ? 'gold' : 'warn'}">${win ? '远征凯旋' : '风暴消散'}</div>
          <h2>${win ? '牧场风暴之王！' : `止步第 ${cfg.day} 天`}</h2>
          <p class="storm-sub">${reason}</p>
          <div class="storm-best-row">
            <span>本局总分：<b>${this.engine.totalScore}</b></span>
            <span>历史最佳：<b>第 ${this.best.bestDay} 天 / ${this.best.bestScore}</b></span>
          </div>
          <div class="storm-modal-actions">
            <button type="button" class="btn primary" data-act="restart">再来一局（换流派）</button>
          </div>
        </div>`;
    }

    // 绑定弹窗按钮
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.act;
        if (act === 'start-normal') {
          this.difficulty = 'normal';
          mustEl<HTMLSelectElement>('storm-difficulty').value = 'normal';
          this.startRun();
        } else if (act === 'start-hard') {
          this.difficulty = 'hard';
          mustEl<HTMLSelectElement>('storm-difficulty').value = 'hard';
          this.startRun();
        } else if (act === 'resume') {
          this.togglePause();
        } else if (act === 'restart') {
          this.startRun();
        } else if (act === 'reroll') {
          if (this.engine.rerollDraft()) {
            this.audio.playDraftPick();
            this.renderOverlay();
          }
        }
      });
    });

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-relic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.relic as RelicId;
        this.audio.playDraftPick();
        this.engine.pickRelic(id);
        this.lastPhase = this.engine.phase;
        this.renderOverlay();
        this.renderSidePanels();
      });
    });
  }
}
