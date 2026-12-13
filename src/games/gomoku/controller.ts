/* ────────────────────────────────────────────────────────────
 *  controller.ts — Gomoku game controller
 *  Coordinates board state, AI bridge, rendering, and UI panel.
 * ──────────────────────────────────────────────────────────── */

import { gameStatus } from '../../shared/ui/status';
import type { GomokuBoard, GomokuPlayer, GomokuMove } from './types';
import type { Difficulty, GameMode, Pt } from '../../shared/core/types';
import { createBoard, cloneBoard, checkWin, isBoardFull, other, inBounds } from './rules';
import { evaluateBoard } from './eval';
import { LEVEL_CONFIG, resetGomokuWarmDepth } from './search';
import type { AIBridge } from '../../shared/ai/ai-bridge';
import type { AudioEngine } from '../../shared/ui/audio';
import { Stats } from '../../shared/ui/stats';
import {
  BOARD_ANIM_MS,
  type GomokuRenderState,
  STONE_ANIM_MS,
  WIN_ANIM_MS,
  gomokuScorePercent,
  pxToCellGomoku,
  renderGomoku,
} from './render';
import { appendLog, setStats, toggleProgress, fmtEval } from '../../shared/ui/format';
import { applyDemonTheme } from '../../shared/ui/demon';
import { detectWinningOpening } from './book';
import { mustEl } from '../../shared/ui/dom';

interface HistoryEntry { x: number; y: number; c: GomokuPlayer; t?: number; }

/** 「恶魔记忆/学习」子系统已移除，顺手清掉老访客浏览器里遗留的存储键。 */
function dropLegacyDemonMemory(): void {
  try {
    localStorage.removeItem('gomoku.demonLessons.v1');
    localStorage.removeItem('gomoku.demonLosses.v1');
  } catch { /* 无痕模式等场景下 localStorage 不可用，忽略 */ }
}

const setGlobalStatus = gameStatus('gomoku');

export class GomokuController {
  private canvas: HTMLCanvasElement;
  private ai: AIBridge;
  private audio: AudioEngine;

  private board: GomokuBoard = createBoard();
  private history: HistoryEntry[] = [];
  private turn: GomokuPlayer = 1;
  private over = false;
  private winLine: Pt[] | null = null;
  private mode: GameMode = 'ai';
  private human: GomokuPlayer = 1;
  private level: Difficulty = 2;
  private hover: Pt | null = null;
  private hintPos: Pt | null = null;
  private thinking = false;
  private viz = false; // 候选点默认不显示，想要的人自己勾
  private thinkCandidates: Array<GomokuMove & { v: number; rank?: number }> = [];
  private god = false;
  private godMove: GomokuMove | null = null;
  private godThinking = false;
  /** 神算期间局面又变了：等这次算完立刻补算，否则神指会停在旧局面 */
  private _godDirty = false;
  /** 「求一着」在途：挡住连点造成的重复搜索 */
  private _hintBusy = false;
  /** 局面版本号：落子/悔棋/重开各 +1，用来作废在途的提示与神指结果 */
  private _posSeq = 0;
  private _aiTimer: ReturnType<typeof setTimeout> | null = null;
  private _haltAivai = false;
  private _down: { x: number; y: number } | null = null;
  private _openingWarned = false;
  /** 搜索代次：每次重置局面 +1，用于作废「重置前发出、重置后才返回」的旧结果 */
  private _searchSeq = 0;
  private _engineLogged = false;
  /** 恶魔档退回内置引擎只播报一次，避免每手刷屏 */
  private _demonFallbackWarned = false;
  private _warmed = false;
  private _warming = false;
  /** 玩家选的引擎：auto = 优先 Rapfi、不可用则回退内置 JS；js = 只用内置 JS。
   *  恶魔档不受它影响——恶魔固定走 Rapfi（见 forceJs）。 */
  private enginePref: 'auto' | 'js' = 'auto';
  /** Rapfi 是否可用：null = 还在加载/未知，true = 就绪，false = 加载失败 */
  private _rapfiReady: boolean | null = null;
  private _loadShowTimer: ReturnType<typeof setTimeout> | null = null;
  /** 最近一次加载进度文案：加载期间 AI 落子后会把它恢复回顶栏，别被「AI 思考中」顶掉 */
  private _loadText = '🧩 Rapfi 引擎预热中…';
  private boardAnimStart = performance.now();
  private winAnimStart: number | undefined;

  constructor(canvas: HTMLCanvasElement, ai: AIBridge, audio: AudioEngine) {
    this.canvas = canvas;
    this.ai = ai;
    this.audio = audio;
    dropLegacyDemonMemory();
    this.wireEvents();
    this.newGame();
    this.syncEngineUI();
    this.startAnimLoop();
  }

  /** 恶魔档固定 Rapfi；其余档位由玩家的「引擎」选择决定是否强制内置 JS。 */
  private get forceJs(): boolean {
    return this.level !== 4 && this.enginePref === 'js';
  }

  private paintSeg(id: string, value: string): void {
    mustEl(id).querySelectorAll<HTMLButtonElement>('button')
      .forEach((b) => b.classList.toggle('on', b.dataset.v === value));
  }

  /**
   * 刷新「引擎」区块与恶魔档的可用性。
   * 恶魔档只能与 Rapfi 对局，所以 Rapfi 没就绪（加载中/加载失败）时
   * 直接把「😈 恶魔」按钮禁用掉，而不是让它降级成内置引擎偷偷开赛。
   */
  private syncEngineUI(): void {
    const demonForced = this.level === 4;                 // 恶魔档固定 Rapfi，不可切换
    this.paintSeg('g-engine', demonForced ? 'auto' : this.enginePref);
    mustEl('g-engine').querySelectorAll<HTMLButtonElement>('button')
      .forEach((b) => { b.disabled = demonForced; });

    const note = mustEl('g-engine-note');
    note.textContent = this.engineNote(demonForced);

    const demonBtn = document.querySelector<HTMLButtonElement>('#g-level button[data-v="4"]');
    if (demonBtn) {
      const ready = this._rapfiReady === true;
      demonBtn.disabled = !ready;
      demonBtn.title = ready
        ? '恶魔档：Rapfi 引擎满火力搜索'
        : this._rapfiReady === false
          ? 'Rapfi 引擎加载失败，恶魔模式不可用（刷新页面可重试）'
          : 'Rapfi 引擎加载中…加载完成后可挑战恶魔';
    }
  }

  private engineNote(demonForced: boolean): string {
    if (demonForced) return '恶魔档固定使用 Rapfi 引擎（高难 · 满火力搜索），不可切换。';
    if (this.enginePref === 'js') return '当前使用内置 JS 引擎（简单 · 不加载、不等待 Rapfi）。';
    if (this._rapfiReady === true) return '自动：使用 Rapfi 引擎（高难 · WASM）。';
    if (this._rapfiReady === false) return '自动：Rapfi 加载失败，已回退内置 JS 引擎（简单）。';
    return '自动：优先 Rapfi（高难）；加载完成前先用内置 JS 引擎（简单）应手。';
  }

  /** 「神在思考」提示 + 按钮态 + 进度条：让玩家知道在算、大概等多久。 */
  private syncGodUI(): void {
    const btn = mustEl('g-god');
    btn.classList.toggle('on', this.god);
    btn.textContent = !this.god ? '🙏 请神上身' : (this.godThinking ? '🙏 神算中…' : '🛌 送神离开');
    const busy = this.god && this.godThinking;
    mustEl('gomoku-god-thinking').classList.toggle('hidden', !busy);
    toggleProgress(mustEl('g-think-progress'), busy || this._hintBusy || this.thinking);
    this.updatePanel();
  }

  private get state(): GomokuRenderState {
    return {
      board: this.board,
      history: this.history,
      turn: this.turn,
      over: this.over,
      winLine: this.winLine,
      hover: this.hover,
      hint: this.hintPos,
      viz: this.viz,
      thinkCandidates: this.thinkCandidates,
      god: this.god,
      godMove: this.godMove,
      godThinking: this.godThinking,
      human: this.human,
      boardAnimStart: this.boardAnimStart,
      winAnimStart: this.winAnimStart,
    };
  }

  replayIntroIfEmpty(): void {
    if (this.history.length === 0) {
      this.boardAnimStart = performance.now();
      this.redraw();
    }
  }

  private startAnimLoop(): void {
    const loop = () => {
      // 只在真的有会动的内容（绘制动画 / 神指 / 提示 / 候选）时重绘。旧写法只要 god 打开
      // 就每帧全画布重绘，与有没有神指无关——空转的 60fps，纯烧电。
      const now = performance.now();
      const godMark = this.god && !!this.godMove && !this.over;
      const boardAnimating = this.history.length === 0 && now - this.boardAnimStart < BOARD_ANIM_MS + 32;
      const stoneAnimating = this.history.some((h) => h.t !== undefined && now - h.t < STONE_ANIM_MS + 32);
      const winAnimating = !!this.winLine && this.winAnimStart !== undefined && now - this.winAnimStart < WIN_ANIM_MS + 32;
      if (
        boardAnimating ||
        stoneAnimating ||
        winAnimating ||
        godMark ||
        this.hintPos ||
        (this.viz && this.thinkCandidates.length > 0 && !this.over)
      ) {
        this.redraw();
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  redraw(): void { renderGomoku(this.canvas, this.state); }

  newGame(): void {
    resetGomokuWarmDepth(); // new game → drop any warm-start adaptive depth
    this._searchSeq++; // 在途搜索的结果作废（clearTimeout 拦不住已经 await 出去的那次）
    this._posSeq++;
    if (this._aiTimer) { clearTimeout(this._aiTimer); this._aiTimer = null; }
    this.board = createBoard();
    this.history = [];
    this.turn = 1;
    this.over = false;
    this.winLine = null;
    this.boardAnimStart = performance.now();
    this.winAnimStart = undefined;
    this.hintPos = null;
    this.thinking = false;
    this.thinkCandidates = [];
    this.godMove = null;
    this.godThinking = false;
    this._haltAivai = false;
    this._openingWarned = false;
    this.hideResult();
    this.updatePanel();
    this.redraw();
    const cfg = LEVEL_CONFIG[this.level];
    const modeName = this.mode === 'aivai' ? '🤖AI互搏观战' : (this.mode === 'pvp' ? '双人对战' : '人机对战');
    setStats(mustEl('g-think-stats'), `新对局 · ${modeName} · 难度 <b>${cfg.name}</b> · 等待行棋…`);
    if (this.mode === 'ai' && this.human === 2) this.aiMove();
    else if (this.mode === 'aivai') this.aiMove();
    else this.refreshGod();
  }

  /** 兜底：从给定点向外找第一个空点（引擎返回非法着法时用；棋盘满则返回 null） */
  private firstEmptyNear(x: number, y: number): GomokuMove | null {
    for (let r = 0; r <= 14; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const nx = x + dx, ny = y + dy;
          if (inBounds(nx, ny) && this.board[ny][nx] === 0) return { x: nx, y: ny, v: 0 };
        }
      }
    }
    return null;
  }

  private place(x: number, y: number): boolean {
    if (this.over || this.thinking) return false;
    if (this.mode === 'aivai') return false;
    if (!inBounds(x, y) || this.board[y][x] !== 0) return false;
    this.board[y][x] = this.turn;
    this.history.push({ x, y, c: this.turn, t: performance.now() });
    this.hintPos = null;
    this.godMove = null;
    this._posSeq++;
    this.audio.move();
    this.checkWinningOpening();
    const w = checkWin(this.board, x, y);
    if (w) { this.over = true; this.winLine = w; this.winAnimStart = performance.now(); this.onGameEnd(this.turn); }
    else if (isBoardFull(this.board)) { this.over = true; this.onGameEnd(0); }
    else { this.turn = other(this.turn); }
    this.updatePanel();
    this.redraw();
    if (!this.over && this.mode === 'ai' && this.turn !== this.human) this.aiMove();
    else this.refreshGod();
    return true;
  }

  private async aiMove(): Promise<void> {
    this.thinking = true;
    this.showThinking(true);
    toggleProgress(mustEl('g-think-progress'), true);
    const cfg = LEVEL_CONFIG[this.level];
    setGlobalStatus(`AI 思考中…(${cfg.name})`);
    this.redraw();
    setStats(mustEl('g-think-stats'), `⏳ <b>${cfg.name}</b> 运算中… 正在展开候选…`);
    const delay = this.level === 4 ? 60 : (this.level === 3 ? 40 : 20);
    const seq = ++this._searchSeq;
    this._aiTimer = setTimeout(async () => {
      const aiPlayer = this.turn;
      // Rapfi 引擎按落子顺序重摆棋盘，必须把棋谱一并传过去（只给 2D 棋盘
      // 无法还原顺序，引擎会因奇偶失配静默放弃摆盘——曾表现为不拦横线）。
      const moves = this.history.map((h) => ({ x: h.x, y: h.y, c: h.c }));
      const res = await this.ai.searchGomoku(cloneBoard(this.board), aiPlayer, this.level, this.mode, moves.length, moves, this.forceJs);
      // 这段 await 期间局面可能已被重置（新开局 / 换执子 / 换模式都会走 newGame）。
      // 不作校验的话，为旧局面算出的着法会落到新棋盘上——甚至直接盖掉玩家
      // 刚落下的子（表现为「AI 下在我的棋子上」）。
      if (seq !== this._searchSeq) return;
      let m = res.move;
      // 兜底：引擎若返回越界或已占用的点，绝不覆盖盘上已有的棋子
      if (m && (!inBounds(m.x, m.y) || this.board[m.y][m.x] !== 0)) {
        const alt = (res.scores || []).find((s) => inBounds(s.x, s.y) && this.board[s.y][s.x] === 0);
        const fix = alt ?? this.firstEmptyNear(m.x, m.y);
        appendLog(mustEl('g-think-log'),
          `⚠️ 引擎返回非法落点 (${m.x},${m.y})，已改用 ${fix ? `(${fix.x},${fix.y})` : '无可用空点'}`);
        m = fix ?? null;
      }
      this.thinkCandidates = (res.scores || []).map((s, i) => ({ ...s, rank: i + 1 }));
      this.thinking = false;
      this.showThinking(false);
      toggleProgress(mustEl('g-think-progress'), false);

      const who = aiPlayer === 1 ? '黑' : '白';
      const engineName = res.engine === 'rapfi-multi' ? '🧩Rapfi·多线程' : res.engine === 'rapfi-single' ? '🧩Rapfi·单线程' : res.engine === 'js' ? '内置引擎' : '';
      if ((res.engine === 'rapfi-multi' || res.engine === 'rapfi-single') && !this._engineLogged) {
        this._engineLogged = true;
        appendLog(mustEl('g-think-log'), `🧩 <b>Rapfi WASM 引擎已接入</b>（${res.engine === 'rapfi-multi' ? '多线程构建' : '单线程构建 · 服务器未启用 COOP/COEP 时自动降级'}）`);
      }
      // 恶魔档只该与 Rapfi 对局：若它不可用而退回了内置引擎，必须让玩家知道
      // （加载中的情况下面已有专门的文案，不重复播报）
      if (this.level === 4 && res.engine === 'js' && !this._warming && !this._demonFallbackWarned) {
        this._demonFallbackWarned = true;
        appendLog(mustEl('g-think-log'),
          '⚠️ <b>Rapfi 引擎不可用</b>，本局恶魔档已临时改用内置 JS 引擎应手（刷新页面可重试加载）。');
      }
      if (res.opening) {
        setStats(mustEl('g-think-stats'), `⚡ <b>${who}</b> 开局速答 (${m?.x},${m?.y})${engineName ? ` · ${engineName}` : ''}`);
        appendLog(mustEl('g-think-log'), `⚡ 开局速答 [${who}] → (${m?.x},${m?.y})${engineName ? ` · ${engineName}` : ''}（开局谱固定应手，未启动搜索）`);
      } else if (res.instant) {
        setStats(mustEl('g-think-stats'), `⚡ <b>${who}·${cfg.name}</b> 秒断胜负手 (${m?.x},${m?.y}) · 直接成五/堵五${engineName ? ` · ${engineName}` : ''}`);
        appendLog(mustEl('g-think-log'), `⚡ <b>即时胜负手</b> [${who}] → (${m?.x},${m?.y}) · depth${res.depth}免搜索`);
      } else {
        const top = (res.scores || []).slice(0, 5).map((s, i) => `#${i + 1}(${s.x},${s.y}):${s.v > 99999 ? '胜' : s.v}`).join(' ');
        const ev = fmtEval(res.eval, 100000);
        // 引擎还在加载时本手走了内置 JS 引擎，说明一下，免得看起来像引擎坏了
        const pending = res.engine === 'js' && this._warming
          ? ' <span style="color:#b97818">· 引擎加载中，本手先用内置引擎</span>' : '';
        const boost = res.boosted ? ` <span style="color:#c5415b">·劣势加深→depth${res.depth}</span>` : '';
        setStats(mustEl('g-think-stats'), `✅ <b>${who}·${cfg.name}</b>${engineName ? `〔${engineName}〕` : ''} depth${res.depth} · 节点 <b>${res.nodes.toLocaleString()}</b> · ${res.ms}ms · 评估 <b>${ev}</b> · 选 (${m?.x},${m?.y})${boost}${pending}`);
        appendLog(mustEl('g-think-log'), `🧠${engineName ? `<b>${engineName}</b>·` : ''} depth<b>${res.depth}</b> · 节点${res.nodes.toLocaleString()} · ${res.ms}ms · 评估${ev} · 选<b>(${m?.x},${m?.y})</b>${res.boosted ? ' · <span style="color:#c5415b">劣势加深</span>' : ''}${pending}<br><span class="cand">${top}</span>`);
      }

      if (m) {
        this.board[m.y][m.x] = aiPlayer;
        this.history.push({ x: m.x, y: m.y, c: aiPlayer, t: performance.now() });
        this.hintPos = null;
        this.godMove = null;
        this._posSeq++;
        this.audio.move();
        const w = checkWin(this.board, m.x, m.y);
        if (w) { this.over = true; this.winLine = w; this.winAnimStart = performance.now(); this.onGameEnd(aiPlayer); }
        else if (isBoardFull(this.board)) { this.over = true; this.onGameEnd(0); }
        else { this.turn = other(aiPlayer); }
      }
      this.updatePanel();
      this.redraw();
      setGlobalStatus(this._warming ? this._loadText : 'AI 就绪');
      if (!this.over && this.mode === 'aivai' && !this._haltAivai) {
        this._aiTimer = setTimeout(() => this.aiMove(), 10);
      } else {
        this.refreshGod();
      }
    }, delay);
  }

  stopAivai(): void {
    this._haltAivai = true;
    if (this._aiTimer) { clearTimeout(this._aiTimer); this._aiTimer = null; }
    if (!this.over) appendLog(mustEl('g-think-log'), '⏹ <b>已停止AI互搏</b>，可悔棋/新开一局');
    this.updatePanel();
    setGlobalStatus('AI 就绪');
  }

  private stopAivaiSilent(): void {
    this._haltAivai = true;
    if (this._aiTimer) { clearTimeout(this._aiTimer); this._aiTimer = null; }
  }

  undo(): void {
    if (this.thinking) return;
    if (!this.history.length) return;
    if (this.mode === 'ai') {
      const target = this.human;
      do {
        const h = this.history.pop();
        if (!h) break;
        this.board[h.y][h.x] = 0;
        this.turn = this.history.length % 2 === 0 ? 1 : 2;
        if (this.history.length === 0) { this.turn = 1; break; }
      } while (this.turn !== target && this.history.length > 0);
    } else {
      const h = this.history.pop()!;
      this.board[h.y][h.x] = 0;
      this.turn = h.c;
    }
    this.over = false;
    this.winLine = null;
    this.winAnimStart = undefined;
    this.thinkCandidates = [];
    this.godMove = null;
    this.hintPos = null;
    this._posSeq++;
    this.hideResult();
    this.updatePanel();
    this.redraw();
    this.audio.undo();
    if (this.mode === 'aivai') { this.stopAivaiSilent(); this.refreshGod(); return; }
    if (this.mode === 'ai' && !this.over && this.turn !== this.human) this.aiMove();
    else this.refreshGod();
  }

  async showHint(): Promise<void> {
    // _hintBusy 挡住连点：每次求一着都是一次恶魔档满配搜索，
    // 连点会并发两次（旧桥接层下还会互相冒领结果）。
    if (this.over || this.thinking || this.godThinking || this._hintBusy) return;
    this._hintBusy = true;
    this.syncGodUI();          // 亮进度条，别让玩家以为没反应
    const seq = this._posSeq;
    setStats(mustEl('g-think-stats'), '👉 恶魔正在附体算招… depth4全开，请稍候');
    setTimeout(async () => {
      try {
        const moves = this.history.map((h) => ({ x: h.x, y: h.y, c: h.c }));
        const res = await this.ai.hintGomoku(cloneBoard(this.board), this.turn, this.mode, moves.length, moves, this.forceJs);
        // 这手算的是「落子/悔棋/重开之前」的局面就丢弃，别把提示画到新局面
        if (seq !== this._posSeq) return;
        const m = res.move;
        if (m) {
          const engineName = res.engine === 'rapfi-multi' ? '🧩Rapfi·多线程' : res.engine === 'rapfi-single' ? '🧩Rapfi·单线程' : res.engine === 'js' ? '内置引擎' : '';
          this.thinkCandidates = (res.scores || []).map((s, i) => ({ ...s, rank: i + 1 }));
          appendLog(mustEl('g-think-log'), `💡 <b>恶魔支招</b>${engineName ? `〔${engineName}〕` : ''} depth${res.depth} · 推荐<b>(${m.x},${m.y})</b> · 评估${fmtEval(res.eval, 100000)} · 节点${res.nodes.toLocaleString()} · ${res.ms}ms`);
          setStats(mustEl('g-think-stats'), `💡 恶魔支招 depth${res.depth} · 推荐 (${m.x},${m.y}) · 节点${res.nodes.toLocaleString()} · ${res.ms}ms${engineName ? ` · ${engineName}` : ''}`);
          this.hintPos = { x: m.x, y: m.y };
          this.redraw();
          this.audio.hint();
          setTimeout(() => { this.hintPos = null; this.redraw(); }, 4000);
        }
      } finally {
        this._hintBusy = false;
        this.syncGodUI();
      }
    }, 30);
  }

  toggleGod(): void {
    this.god = !this.god;
    if (this.god) {
      appendLog(mustEl('g-think-log'), '🙏 <b>恶魔附体！请神上身成功</b>，每手都将用 depth4 给你指 👇 最佳点');
      this.syncGodUI();
      this.refreshGod();
    } else {
      this.godMove = null;
      this.godThinking = false;
      this._godDirty = false;
      appendLog(mustEl('g-think-log'), '🛌 已送神，神指消失');
      this.syncGodUI();
      this.redraw();
    }
  }

  private refreshGod(): void {
    if (!this.god || this.over || this.thinking) return;
    if (this.mode === 'aivai' && !this._haltAivai) return;
    // 上一次还在算：记脏标记，等它收尾时补算——直接 return 会让神指停在旧局面
    if (this.godThinking) { this._godDirty = true; return; }
    this.godThinking = true;
    this.syncGodUI();          // 立刻亮起「神在思考」，别让玩家干等
    const seq = this._posSeq;
    setTimeout(async () => {
      try {
        const moves = this.history.map((h) => ({ x: h.x, y: h.y, c: h.c }));
        const res = await this.ai.hintGomoku(cloneBoard(this.board), this.turn, this.mode, moves.length, moves, this.forceJs);
        // 结果算的是旧局面、或期间已经送神，就丢弃（脏标记会在 finally 里补算）
        if (this.god && seq === this._posSeq) { this.godMove = res.move; this.redraw(); }
      } finally {
        this.godThinking = false;
        this.syncGodUI();
        if (this._godDirty) { this._godDirty = false; this.refreshGod(); }
      }
    }, 40);
  }

  private onGameEnd(winner: GomokuPlayer | 0): void {
    const banner = mustEl('gomoku-result');
    banner.classList.remove('hidden');
    if (winner === 0) { banner.textContent = '🤝 和棋！棋盘已满，旗鼓相当。'; this.audio.win(); Stats.add(false); }
    else if (this.mode === 'aivai') { banner.textContent = `🤖 互搏结束！${winner === 1 ? '黑方AI' : '白方AI'} 五连获胜！`; this.audio.win(); }
    else if (this.mode === 'ai' && winner === this.human) {
      const opening = detectWinningOpening(this.history, this.human);
      banner.textContent = opening
        ? `🏆 你用「${opening.name}」${opening.exact ? '必胜定式' : '必胜起手式'}击败了 AI！`
        : '🎉 恭喜！你击败了 AI！';
      this.audio.lose(); Stats.add(true);
    }
    else if (this.mode === 'ai') { banner.textContent = '🤖 AI 获胜，再接再厉！点「🔄 新开一局」再来。'; this.audio.lose(); Stats.add(false); }
    else { banner.textContent = `🏆 ${winner === 1 ? '黑方' : '白方'} 五连获胜！`; this.audio.win(); Stats.add(true); }
  }

  /** Warn once per game when the human (playing black) opens with a known
   *  black-winning opening — even if the demon ends up winning anyway. */
  private checkWinningOpening(): void {
    if (this._openingWarned || this.mode !== 'ai') return;
    const op = detectWinningOpening(this.history, this.human);
    if (!op) return;
    this._openingWarned = true;
    appendLog(mustEl('g-think-log'), `⚠️ <b>人类正在使用「${op.name}」${op.exact ? '必胜定式' : '必胜起手式'}</b>（黑棋先手必胜）！恶魔已进入戒备与学习模式。`);
    setStats(mustEl('g-think-stats'), `⚠️ 检测到黑棋必胜开局「${op.name}」 — 恶魔加强戒备`);
  }

  // ── UI helpers ──
  private updatePanel(): void {
    const modeTag = this.mode === 'aivai' ? '🤖互搏' : (this.thinking ? 'AI 思考中…' : (this.godThinking ? '👇神算中…' : '对弈中'));
    const turnEl = mustEl('gomoku-turn');
    turnEl.dataset.turn = this.over ? 'over' : String(this.turn);
    turnEl.dataset.god = String(this.god && !this.over);
    turnEl.textContent = this.over ? '对局结束' : `轮到 ${this.turn === 1 ? '黑方' : '白方'} 落子${this.mode === 'aivai' ? ' · AI互搏中' : ''}${this.god ? ' · 神附体👇' : ''}`;
    const stepsEl = mustEl('g-steps');
    stepsEl.textContent = String(this.history.length);
    const statusEl = mustEl('g-status');
    statusEl.textContent = this.over ? '已结束' : modeTag;
    const pct = gomokuScorePercent(this.board, this.human);
    const barEl = mustEl('g-score-bar');
    barEl.style.width = `${pct}%`;
    const v = evaluateBoard(this.board, this.human);
    const scoreText = mustEl('g-score-text');
    scoreText.textContent = v > 1500 ? '我方大优' : v > 400 ? '我方稍优' : v < -1500 ? 'AI 大优' : v < -400 ? 'AI 稍优' : '均势';
  }

  private showThinking(on: boolean): void { mustEl('gomoku-thinking').classList.toggle('hidden', !on); }

  /**
   * 预热 Rapfi 引擎。进入五子棋页面时调用：首次需下载 wasm + NNUE 权重
   * （约 11MB），提前加载可以让玩家落下首子后立刻看到 AI 应手，而不是
   * 卡在「AI 思考中」等下载。开局两手的应手本来就不经过引擎。
   */
  warmUp(): void {
    if (this._warmed || this._warming) return;
    this._warming = true;
    // 加载很快（已缓存）时不闪这一下，超过 300ms 才显示
    this._loadShowTimer = setTimeout(() => this.showEngineLoad(true), 300);
    this.setEngineLoad(0, 0, '引擎加载中…');
    setGlobalStatus('🧩 Rapfi 引擎预热中…');
    void this.ai.warmUpGomoku((loaded, total, src) => {
      const mb = (n: number) => (n / 1048576).toFixed(1);
      const pct = total ? Math.round((loaded / total) * 100) : 0;
      this.setEngineLoad(pct, loaded, `引擎加载中… ${mb(loaded)}/${mb(total)} MB`);
      if (src === 'prefetch' && total) {
        this._loadText = `🧩 Rapfi 引擎预热中… ${pct}%（${mb(loaded)}/${mb(total)} MB）`;
        setGlobalStatus(this._loadText);
      }
    }).then(({ ok, variant }) => {
      this._warming = false;
      this._warmed = ok;
      this._rapfiReady = ok;
      if (this._loadShowTimer !== null) { clearTimeout(this._loadShowTimer); this._loadShowTimer = null; }
      this.showEngineLoad(false);
      if (ok) {
        setGlobalStatus('AI 就绪');
        appendLog(mustEl('g-think-log'),
          `🧩 <b>Rapfi 引擎已预加载</b>（${variant === 'multi' ? '多线程构建' : '单线程构建'}）· 落子无需等待`);
        this._engineLogged = true; // 避免首次搜索时重复播报
      } else {
        setGlobalStatus('AI 就绪（内置引擎）');
        appendLog(mustEl('g-think-log'),
          '⚠️ <b>Rapfi 引擎加载失败</b>，已回退内置 JS 引擎；<b>恶魔模式暂不可用</b>（刷新页面可重试）。');
      }
      this.syncEngineUI();
    });
  }

  /** 引擎加载进度条：只在画布可见时才有意义，收起来时就清掉百分比 */
  private setEngineLoad(pct: number, loaded: number, text: string): void {
    const bar = mustEl('g-engine-bar');
    const pctEl = mustEl('g-engine-pct');
    const stateEl = mustEl('g-engine-state');
    bar.style.width = `${pct}%`;
    stateEl.textContent = text;
    pctEl.textContent = loaded ? `${pct}%` : '';
  }

  private showEngineLoad(on: boolean): void {
    mustEl('gomoku-engine-load').classList.toggle('hidden', !on);
    if (on) this.setEngineLoad(0, 0, '引擎加载中…');
  }

  private hideResult(): void { mustEl('gomoku-result').classList.add('hidden'); }

  // ── Event wiring ──
  private wireEvents(): void {
    // Pointer events handle both mouse & touch uniformly (mobile-first).
    // hover is only applied on fine pointers; touch clears it to avoid stuck highlights.
    this.canvas.addEventListener('pointerdown', (e) => {
      this._down = { x: e.clientX, y: e.clientY };
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const c = pxToCellGomoku(this.canvas, e);
      if (JSON.stringify(c) !== JSON.stringify(this.hover)) { this.hover = c; this.redraw(); }
    });
    this.canvas.addEventListener('pointerleave', () => { this.hover = null; this.redraw(); });
    this.canvas.addEventListener('pointerup', (e) => {
      // Only treat as a move if it's a clean tap (little drag) — avoids
      // accidental placement while the user scrolls/pans on mobile.
      const isTap = this._down && Math.hypot(e.clientX - this._down.x, e.clientY - this._down.y) < 12;
      this._down = null;
      const c = pxToCellGomoku(this.canvas, e);
      this.hover = null;
      if (!isTap || !c) { this.redraw(); return; }
      if (this.mode === 'aivai') return;
      if (this.mode === 'ai' && this.turn !== this.human) return;
      this.place(c.x, c.y);
    });
    this.canvas.addEventListener('pointercancel', () => { this._down = null; this.hover = null; this.redraw(); });

    // Segmented controls
    this.segWire('g-mode', (v) => { this.mode = v as GameMode; if (v === 'aivai') appendLog(mustEl('g-think-log'), '🤖 <b>AI互搏观战开始</b>，双方都用当前难度恶战到底'); this.newGame(); });
    this.segWire('g-color', (v) => { this.human = +v as GomokuPlayer; this.newGame(); });
    this.segWire('g-level', (v) => {
      const lv = +v as Difficulty;
      // 恶魔档只能与 Rapfi 对局：引擎没就绪就不放行（按钮已禁用，这里再兜一层）
      if (lv === 4 && this._rapfiReady !== true) {
        appendLog(mustEl('g-think-log'), '🚫 <b>恶魔模式不可用</b>：Rapfi 引擎尚未就绪。');
        this.paintSeg('g-level', String(this.level));
        return;
      }
      this.level = lv;
      applyDemonTheme('g', this.level, this.audio);
      const cfg = LEVEL_CONFIG[this.level];
      setStats(mustEl('g-think-stats'), `难度切换 → <b>${cfg.name}</b> · 棋力档 ${cfg.depth <= 2 ? '低' : cfg.depth >= 30 ? '满' : '中'}`);
      appendLog(mustEl('g-think-log'), `⚙️ 难度切换 → <b>${cfg.name}</b>${this.level === 4 ? ' · <span style="color:#c5415b">恶魔全开，不留情面</span>' : ''}`);
      this.syncEngineUI();
    });
    this.segWire('g-engine', (v) => {
      this.enginePref = v === 'js' ? 'js' : 'auto';
      appendLog(mustEl('g-think-log'), this.enginePref === 'js'
        ? '🔧 引擎切换 → <b>内置 JS 引擎（简单）</b>（不再加载、不再等待 Rapfi）'
        : '🔧 引擎切换 → <b>自动（Rapfi·高难）</b>（不可用时回退内置引擎·简单）');
      this.syncEngineUI();
    });

    const gv = mustEl<HTMLInputElement>('g-viz');
    gv.addEventListener('change', (e) => { this.viz = (e.target as HTMLInputElement).checked; this.redraw(); });

    mustEl('g-new').addEventListener('click', () => this.newGame());
    mustEl('g-undo').addEventListener('click', () => this.undo());
    mustEl('g-hint').addEventListener('click', () => this.showHint());
    mustEl('g-god').addEventListener('click', () => this.toggleGod());
    mustEl('g-stop').addEventListener('click', () => this.stopAivai());
    mustEl('g-sound').addEventListener('click', (e) => {
      this.audio.enabled = !this.audio.enabled;
      const btn = e.target as HTMLButtonElement;
      btn.textContent = this.audio.enabled ? '🔊 音效开' : '🔇 音效关';
      btn.classList.toggle('on', this.audio.enabled);
      // Keep demon BGM in sync with the sound toggle.
      if (this.level === 4) { if (this.audio.enabled) this.audio.startBGM(); else this.audio.stopBGM(); }
    });
  }

  private segWire(id: string, fn: (v: string) => void): void {
    const el = mustEl(id);
    el.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      el.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      fn(b.dataset.v!);
    }));
  }
}
