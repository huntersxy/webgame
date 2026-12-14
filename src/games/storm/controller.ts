/* ────────────────────────────────────────────────────────────
 *  games/storm/controller.ts — 交互控制、小地图雷达、竖/横屏全屏、积分技能弹窗
 * ──────────────────────────────────────────────────────────── */

import { StormAudio } from './audio';
import { ARENA_HALF, getTierForPower, RELIC_BY_ID } from './config';
import { StormEngine } from './engine';
import { StormScene } from './scene';
import type { DifficultyMode, RelicDef, RelicId } from './types';

const BEST_SCORE_KEY = 'storm_ranch_3d_best_v2';

type FullscreenMode = 'none' | 'landscape' | 'portrait';

export class StormController {
  private root: HTMLElement;
  private holder: HTMLElement;
  private canvasWrap: HTMLElement;
  private labelsLayer: HTMLElement;
  private minimapCanvas: HTMLCanvasElement;
  private minimapCtx: CanvasRenderingContext2D | null;

  private engine: StormEngine;
  private scene: StormScene;
  private audio: StormAudio;

  private keys = new Set<string>();
  private pointerActive = false;
  private pointerOriginX = 0;
  private pointerOriginY = 0;
  private pointerDx = 0;
  private pointerDz = 0;

  private rafId = 0;
  private lastTime = 0;
  private hudAccum = 0;
  private active = false;
  private selectedDiff: DifficultyMode = 'normal';
  private fsMode: FullscreenMode = 'none';

  // HUD 元素引用
  private elLives: HTMLElement;
  private elScore: HTMLElement;
  private elNextSkill: HTMLElement;
  private elSkillBar: HTMLElement;
  private elTier: HTMLElement;
  private elElapsed: HTMLElement;
  private elBuildings: HTMLElement;
  private elDevoured: HTMLElement;
  private elCombo: HTMLElement;
  private elEnergyFill: HTMLElement;
  private elDashBtn: HTMLButtonElement;
  private elRelicsBar: HTMLElement;
  private elDamageVignette: HTMLElement;

  // 弹窗元素
  private elTitleOverlay: HTMLElement;
  private elDraftOverlay: HTMLElement;
  private elDraftCards: HTMLElement;
  private elDraftTitle: HTMLElement;
  private elPauseOverlay: HTMLElement;
  private elGameOverOverlay: HTMLElement;
  private elGameOverStats: HTMLElement;
  private elFsControls: HTMLElement;

  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundResize: () => void;
  private boundFsChange: () => void;

  constructor(root: HTMLElement) {
    this.root = root;
    this.holder = this.q('#storm-holder');
    this.canvasWrap = this.q('#storm-canvas-wrap');
    this.labelsLayer = this.q('#storm-labels');
    this.minimapCanvas = this.q('#storm-minimap') as HTMLCanvasElement;
    this.minimapCtx = this.minimapCanvas.getContext('2d');

    this.elLives = this.q('#storm-lives');
    this.elScore = this.q('#storm-score');
    this.elNextSkill = this.q('#storm-next-skill');
    this.elSkillBar = this.q('#storm-skill-bar');
    this.elTier = this.q('#storm-tier');
    this.elElapsed = this.q('#storm-elapsed');
    this.elBuildings = this.q('#storm-buildings');
    this.elDevoured = this.q('#storm-devoured');
    this.elCombo = this.q('#storm-combo');
    this.elEnergyFill = this.q('#storm-energy-fill');
    this.elDashBtn = this.q('#storm-dash-btn') as HTMLButtonElement;
    this.elRelicsBar = this.q('#storm-relics-bar');
    this.elDamageVignette = this.q('#storm-damage-vignette');

    this.elTitleOverlay = this.q('#storm-title-overlay');
    this.elDraftOverlay = this.q('#storm-draft-overlay');
    this.elDraftCards = this.q('#storm-draft-cards');
    this.elDraftTitle = this.q('#storm-draft-title');
    this.elPauseOverlay = this.q('#storm-pause-overlay');
    this.elGameOverOverlay = this.q('#storm-gameover-overlay');
    this.elGameOverStats = this.q('#storm-gameover-stats');
    this.elFsControls = this.q('#storm-fs-controls');

    this.audio = new StormAudio();
    this.scene = new StormScene(this.canvasWrap);
    this.engine = new StormEngine({
      onConsume: (combo, heavy, golden) => {
        if (golden) this.audio.playGolden();
        else this.audio.playConsume(combo, heavy);
      },
      onDash: () => this.audio.playDash(),
      onClash: (won) => this.audio.playClash(won),
      onExplosion: () => this.audio.playExplosion(),
      onThunder: () => this.audio.playThunder(),
      onTierUp: () => this.audio.playTierUp(),
      onSkillReady: (options, level) => {
        this.audio.playVictory();
        this.showDraftModal(options, level);
      },
      onGameOver: () => {
        this.audio.playDefeat();
        this.saveBestScore();
        this.showGameOverModal();
      },
    });

    this.engine.bestScore = this.loadBestScore();

    this.boundKeyDown = (e) => this.onKeyDown(e);
    this.boundKeyUp = (e) => this.onKeyUp(e);
    this.boundResize = () => this.scene.resize();
    this.boundFsChange = () => this.onFullscreenChange();

    this.bindUI();
    this.updateHUD();
  }

  private q(sel: string): HTMLElement {
    const el = this.root.querySelector(sel);
    if (!el) throw new Error(`Missing storm element: ${sel}`);
    return el as HTMLElement;
  }

  private loadBestScore(): number {
    try {
      return Number(localStorage.getItem(BEST_SCORE_KEY) || '0') || 0;
    } catch {
      return 0;
    }
  }

  private saveBestScore(): void {
    try {
      const best = Math.max(this.loadBestScore(), this.engine.bestScore, this.engine.player.score);
      this.engine.bestScore = best;
      localStorage.setItem(BEST_SCORE_KEY, String(best));
    } catch {
      /* noop */
    }
  }

  private bindUI(): void {
    // 难度切换
    const diffBtns = this.root.querySelectorAll<HTMLButtonElement>('[data-storm-diff]');
    diffBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedDiff = (btn.dataset.stormDiff as DifficultyMode) || 'normal';
        diffBtns.forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    // 开始 / 重开 / 暂停 / 静音
    this.q('#storm-start-btn').addEventListener('click', () => this.startGame());
    this.q('#storm-restart-btn').addEventListener('click', () => this.startGame());
    this.q('#storm-gameover-retry').addEventListener('click', () => this.startGame());
    this.q('#storm-resume-btn').addEventListener('click', () => this.togglePause());
    this.q('#storm-pause-btn').addEventListener('click', () => this.togglePause());

    const muteBtn = this.q('#storm-mute-btn');
    muteBtn.addEventListener('click', () => {
      this.audio.enabled = !this.audio.enabled;
      muteBtn.textContent = this.audio.enabled ? '🔊 音效' : '🔇 静音';
    });

    // 横屏全屏 / 竖屏全屏 / 退出全屏
    this.q('#storm-fs-land').addEventListener('click', () => this.toggleFullscreen('landscape'));
    this.q('#storm-fs-port').addEventListener('click', () => this.toggleFullscreen('portrait'));
    this.q('#storm-fs-switch-land').addEventListener('click', () => this.toggleFullscreen('landscape'));
    this.q('#storm-fs-switch-port').addEventListener('click', () => this.toggleFullscreen('portrait'));
    this.q('#storm-fs-exit').addEventListener('click', () => this.exitFullscreen());

    // 冲刺按钮
    this.elDashBtn.addEventListener('click', () => this.engine.triggerDash());

    // 指针拖拽（兼容触屏与鼠标单手操作）+ 右键冲刺
    this.canvasWrap.addEventListener('pointerdown', (e) => {
      if (this.engine.phase !== 'playing') return;
      if (e.button === 2) {
        this.engine.triggerDash();
        return;
      }
      this.pointerActive = true;
      this.pointerOriginX = e.clientX;
      this.pointerOriginY = e.clientY;
      this.pointerDx = 0;
      this.pointerDz = 0;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.pointerActive) return;
      const dx = e.clientX - this.pointerOriginX;
      const dy = e.clientY - this.pointerOriginY;
      if (Math.hypot(dx, dy) > 8) {
        this.pointerDx = dx;
        this.pointerDz = dy;
      }
    });
    window.addEventListener('pointerup', () => {
      this.pointerActive = false;
      this.pointerDx = 0;
      this.pointerDz = 0;
    });
    this.canvasWrap.addEventListener('contextmenu', (e) => e.preventDefault());

    // 规则与操作说明折叠面板
    const togglePanel = (btnSel: string, panelSel: string) => {
      const btn = this.root.querySelector(btnSel);
      const panel = this.root.querySelector(panelSel);
      if (!btn || !panel) return;
      btn.addEventListener('click', () => {
        const open = panel.classList.toggle('open');
        btn.setAttribute('aria-expanded', String(open));
      });
    };
    togglePanel('#storm-rules-toggle', '#storm-rules');
    togglePanel('#storm-controls-toggle', '#storm-controls');
  }

  private startGame(): void {
    this.elTitleOverlay.classList.add('hidden');
    this.elDraftOverlay.classList.add('hidden');
    this.elPauseOverlay.classList.add('hidden');
    this.elGameOverOverlay.classList.add('hidden');
    this.engine.startNewRun(this.selectedDiff);
    this.updateHUD();
  }

  private togglePause(): void {
    if (this.engine.phase !== 'playing' && this.engine.phase !== 'paused') return;
    this.engine.togglePause();
    this.elPauseOverlay.classList.toggle('hidden', this.engine.phase !== 'paused');
  }

  private async toggleFullscreen(mode: 'landscape' | 'portrait'): Promise<void> {
    if (this.fsMode === mode) {
      await this.exitFullscreen();
      return;
    }
    this.fsMode = mode;
    this.holder.classList.remove('landscape-fs', 'portrait-fs', 'pseudo-fs');
    this.holder.classList.add(mode === 'portrait' ? 'portrait-fs' : 'landscape-fs');
    this.elFsControls.classList.remove('hidden');

    if (!document.fullscreenElement) {
      try {
        await this.holder.requestFullscreen();
      } catch {
        // iOS Safari 等不支持原生全屏时回退为固定铺满视口模式
        this.holder.classList.add('pseudo-fs');
      }
    }

    // 尝试锁定屏幕方向（移动端生效，桌面端静默忽略）
    try {
      const orient = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      await orient?.lock?.(mode === 'portrait' ? 'portrait-primary' : 'landscape-primary');
    } catch {
      /* 桌面浏览器或不支持方向锁定，已由 CSS 竖/横屏布局接管 */
    }

    requestAnimationFrame(() => this.scene.resize());
    setTimeout(() => this.scene.resize(), 180);
  }

  private async exitFullscreen(): Promise<void> {
    this.fsMode = 'none';
    this.holder.classList.remove('landscape-fs', 'portrait-fs', 'pseudo-fs');
    this.elFsControls.classList.add('hidden');
    try {
      const orient = screen.orientation as ScreenOrientation & { unlock?: () => void };
      orient?.unlock?.();
    } catch {
      /* noop */
    }
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        /* noop */
      }
    }
    requestAnimationFrame(() => this.scene.resize());
  }

  private onFullscreenChange(): void {
    if (!document.fullscreenElement && !this.holder.classList.contains('pseudo-fs')) {
      this.fsMode = 'none';
      this.holder.classList.remove('landscape-fs', 'portrait-fs');
      this.elFsControls.classList.add('hidden');
    }
    requestAnimationFrame(() => this.scene.resize());
  }

  private showDraftModal(options: RelicDef[], level: number): void {
    this.elDraftTitle.textContent = `积分达标！第 ${level} 次风暴进化（三选一）`;
    this.elDraftCards.innerHTML = '';
    for (const relic of options) {
      const stacks = this.engine.relics[relic.id] ?? 0;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `storm-relic-card rarity-${relic.rarity}`;
      card.innerHTML = `
        <div class="storm-relic-head">
          <span class="storm-relic-icon">${relic.icon}</span>
          <span class="storm-relic-rarity">${relic.rarity === 'epic' ? '史诗' : relic.rarity === 'rare' ? '稀有' : '普通'}</span>
        </div>
        <div class="storm-relic-name">${relic.name} ${stacks > 0 ? `<small>Lv.${stacks + 1}</small>` : ''}</div>
        <div class="storm-relic-desc">${relic.desc}</div>
      `;
      card.addEventListener('click', () => {
        this.audio.playDraftPick();
        this.engine.pickRelic(relic.id as RelicId);
        this.elDraftOverlay.classList.add('hidden');
        this.updateHUD();
      });
      this.elDraftCards.appendChild(card);
    }
    this.elDraftOverlay.classList.remove('hidden');
  }

  private showGameOverModal(): void {
    const mins = Math.floor(this.engine.elapsedTime / 60);
    const secs = Math.floor(this.engine.elapsedTime % 60);
    const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const destroyedBuildings = this.engine.buildingsTotal - this.engine.buildingsRemaining;
    this.elGameOverStats.innerHTML = `
      <div><span>本局积分</span><strong>${this.engine.player.score.toLocaleString()}</strong></div>
      <div><span>历史最高</span><strong>${this.engine.bestScore.toLocaleString()}</strong></div>
      <div><span>存活时长</span><strong>${timeStr}</strong></div>
      <div><span>吞噬 AI 旋风</span><strong>${this.engine.devouredAiCount} 只</strong></div>
      <div><span>摧毁建筑</span><strong>${destroyedBuildings} / ${this.engine.buildingsTotal}</strong></div>
      <div><span>最高连击</span><strong>×${this.engine.maxComboReached}</strong></div>
    `;
    this.elGameOverOverlay.classList.remove('hidden');
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (!this.active) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);
    if (e.code === 'Space') {
      this.engine.triggerDash();
    } else if (e.code === 'KeyP' || (e.code === 'Escape' && this.fsMode === 'none')) {
      this.togglePause();
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private applyControls(): void {
    let dx = 0;
    let dz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;

    if (dx === 0 && dz === 0 && this.pointerActive) {
      dx = this.pointerDx;
      dz = this.pointerDz;
    }
    this.engine.setInputDirection(dx, dz);
  }

  private updateHUD(): void {
    const p = this.engine.player;
    const tierCfg = getTierForPower(p.power);

    // 生命值红心
    const fullHearts = '♥'.repeat(Math.max(0, this.engine.lives));
    const emptyHearts = '♡'.repeat(Math.max(0, this.engine.maxLives - this.engine.lives));
    this.elLives.textContent = fullHearts + emptyHearts;

    this.elScore.textContent = p.score.toLocaleString();
    const prevThreshold = this.engine.skillLevel === 0 ? 0 : Math.max(0, this.engine.nextSkillThreshold - 700);
    const span = Math.max(1, this.engine.nextSkillThreshold - prevThreshold);
    const pct = Math.max(0, Math.min(100, ((p.score - prevThreshold) / span) * 100));
    this.elNextSkill.textContent = `下个技能 ${this.engine.nextSkillThreshold.toLocaleString()}`;
    this.elSkillBar.style.width = `${pct.toFixed(1)}%`;

    this.elTier.textContent = `Lv.${tierCfg.tier} ${tierCfg.name}`;

    const mins = Math.floor(this.engine.elapsedTime / 60);
    const secs = Math.floor(this.engine.elapsedTime % 60);
    this.elElapsed.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    this.elBuildings.textContent = `${this.engine.buildingsRemaining}/${this.engine.buildingsTotal}`;
    this.elDevoured.textContent = String(this.engine.devouredAiCount);

    if (p.combo > 1) {
      this.elCombo.textContent = `连击 ×${p.combo}`;
      this.elCombo.classList.remove('hidden');
    } else {
      this.elCombo.classList.add('hidden');
    }

    this.elEnergyFill.style.width = `${Math.round((p.energy / p.maxEnergy) * 100)}%`;
    this.elDashBtn.disabled = p.dashCooldown > 0 || p.energy < 22;

    // 受伤红屏闪烁
    this.elDamageVignette.style.opacity = this.engine.flashDamage > 0.02 ? String(Math.min(0.75, this.engine.flashDamage)) : '0';

    // 已选技能图标条
    const entries = Object.entries(this.engine.relics).filter(([, v]) => (v ?? 0) > 0);
    if (entries.length === 0) {
      this.elRelicsBar.innerHTML = '<span class="storm-relic-empty">达到积分里程碑解锁肉鸽技能</span>';
    } else {
      this.elRelicsBar.innerHTML = entries
        .map(([id, cnt]) => {
          const def = RELIC_BY_ID[id as RelicId];
          return `<span class="storm-relic-chip" title="${def.name}：${def.desc}">${def.icon} ${def.name}${cnt && cnt > 1 ? `×${cnt}` : ''}</span>`;
        })
        .join('');
    }
  }

  private renderWorldLabels(): void {
    const p = this.engine.player;
    const chunks: string[] = [];

    // 投射 AI 龙卷风的实时分数与状态标签（绿=可吞噬，红=高分危险）
    for (const ai of this.engine.rivals) {
      if (!ai.alive) continue;
      if (Math.hypot(ai.x - p.x, ai.z - p.z) > 105) continue;
      const tierCfg = getTierForPower(ai.power);
      const pos = this.scene.projectToScreen(ai.x, tierCfg.height + 2.2, ai.z);
      if (!pos.visible) continue;
      const edible = p.score >= ai.score;
      chunks.push(
        `<div class="storm-ai-tag ${edible ? 'edible' : 'danger'}" style="transform:translate(${pos.x.toFixed(1)}px,${pos.y.toFixed(1)}px)">${edible ? '🍽️' : '⚠️'} ${ai.name} · ${ai.score}</div>`,
      );
    }

    // 投射飘字事件
    for (const f of this.engine.floats) {
      const pos = this.scene.projectToScreen(f.x, f.y, f.z);
      if (!pos.visible) continue;
      const alpha = Math.max(0, 1 - f.age / f.maxAge);
      chunks.push(
        `<div class="storm-float-text" style="transform:translate(${pos.x.toFixed(1)}px,${pos.y.toFixed(1)}px);color:${f.color};opacity:${alpha.toFixed(2)}">${f.text}</div>`,
      );
    }

    this.labelsLayer.innerHTML = chunks.join('');
  }

  private renderMinimap(): void {
    const ctx = this.minimapCtx;
    if (!ctx) return;
    const size = this.minimapCanvas.width;
    const toMap = (v: number): number => ((v + ARENA_HALF) / (ARENA_HALF * 2)) * size;

    ctx.clearRect(0, 0, size, size);
    // 背景草地
    ctx.fillStyle = 'rgba(20, 42, 28, 0.84)';
    ctx.fillRect(0, 0, size, size);

    // 十字主干道
    ctx.fillStyle = 'rgba(196, 164, 114, 0.35)';
    ctx.fillRect(0, size * 0.47, size, size * 0.06);
    ctx.fillRect(size * 0.47, 0, size * 0.06, size);

    // 未消耗的大型建筑（浅灰/金色小点）
    for (const prop of this.engine.props) {
      if (prop.consumed) continue;
      if (prop.kind === 'golden_silo') {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(toMap(prop.x), toMap(prop.z), 3.1, 0, Math.PI * 2);
        ctx.fill();
      } else if (prop.kind === 'barn' || prop.kind === 'windmill') {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
        ctx.fillRect(toMap(prop.x) - 1.5, toMap(prop.z) - 1.5, 3, 3);
      }
    }

    // AI 龙卷风（绿色=可吃，红色=危险）
    const pScore = this.engine.player.score;
    for (const ai of this.engine.rivals) {
      if (!ai.alive) continue;
      const edible = pScore >= ai.score;
      ctx.fillStyle = edible ? '#4ade80' : '#ef4444';
      ctx.beginPath();
      ctx.arc(toMap(ai.x), toMap(ai.z), edible ? 2.6 : 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 玩家位置（亮青色带白边）
    const px = toMap(this.engine.player.x);
    const pz = toMap(this.engine.player.z);
    ctx.fillStyle = '#22d3ee';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(px, pz, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private loop = (now: number): void => {
    if (!this.active) return;
    const dt = this.lastTime ? (now - this.lastTime) / 1000 : 0.016;
    this.lastTime = now;

    this.applyControls();
    this.engine.step(dt);
    this.scene.syncAndRender(this.engine, dt);

    this.hudAccum += dt;
    if (this.hudAccum >= 0.06) {
      this.hudAccum = 0;
      this.updateHUD();
      this.renderWorldLabels();
      this.renderMinimap();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  enter(): void {
    if (this.active) return;
    this.active = true;
    this.lastTime = 0;
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('resize', this.boundResize);
    document.addEventListener('fullscreenchange', this.boundFsChange);
    this.scene.resize();
    this.rafId = requestAnimationFrame(this.loop);
  }

  leave(): void {
    if (!this.active) return;
    this.active = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('resize', this.boundResize);
    document.removeEventListener('fullscreenchange', this.boundFsChange);
    this.keys.clear();
    if (this.fsMode !== 'none') {
      void this.exitFullscreen();
    }
    if (this.engine.phase === 'playing') {
      this.togglePause();
    }
  }
}
