/* ────────────────────────────────────────────────────────────
 *  render.ts — Realistic wooden Xiangqi board with hand-cut
 *  paper pieces & handwritten calligraphy.
 * ──────────────────────────────────────────────────────────── */

import type { XqBoard, XqMove, XqPiece, XqSide } from './types';
import type { Pt } from '../../shared/core/types';
import { COLS, ROWS, PIECE_NAME, isRed, typeOf, colorOf } from './rules';
import { drawKidHandwrittenChar } from './kidwriting';

const CW = 560;
const CH = 620;
const MX = 40;
const MY = 40;
const CELL = 60;
const PIECE_R = 23.8;
const RED_NUMS = ['九', '八', '七', '六', '五', '四', '三', '二', '一'];
const BLK_NUMS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export interface XqRenderState {
  board: XqBoard;
  turn: XqSide;
  sel: Pt | null;
  moves: XqMove[];
  last: { fx: number; fy: number; tx: number; ty: number } | null;
  check: boolean;
  flip: boolean;
  over: boolean;
  viz: boolean;
  thinkMoves: Array<XqMove & { v: number; rank?: number }>;
  god: boolean;
  godMove: XqMove | null;
}

interface Vec2 {
  x: number;
  y: number;
}

function makeRng(seed: number): () => number {
  let s = seed | 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function L2S(state: XqRenderState, x: number, y: number): { sx: number; sy: number } {
  return state.flip ? { sx: COLS - 1 - x, sy: ROWS - 1 - y } : { sx: x, sy: y };
}

function L2SY(flip: boolean, r: number): number {
  return flip ? (ROWS - 1 - r) * CELL : r * CELL;
}

function palaceLines(ctx: CanvasRenderingContext2D, flip: boolean, isBottom: boolean): void {
  const rows = isBottom ? [7, 8, 9] : [0, 1, 2];
  const y0 = MY + L2SY(flip, rows[0]);
  const y2 = MY + L2SY(flip, rows[2]);
  const X = (lx: number) => MX + (flip ? COLS - 1 - lx : lx) * CELL;
  ctx.beginPath();
  ctx.moveTo(X(3), y0);
  ctx.lineTo(X(5), y2);
  ctx.moveTo(X(5), y0);
  ctx.lineTo(X(3), y2);
  ctx.stroke();
}

function cornerMarks(ctx: CanvasRenderingContext2D, flip: boolean, x: number, y: number): void {
  const sx = flip ? COLS - 1 - x : x;
  const sy = flip ? ROWS - 1 - y : y;
  const X = MX + sx * CELL;
  const Y = MY + sy * CELL;
  const d = 4.5;
  const l = 12.5;
  const dirsX = sx > 0 && sx < 8 ? [-1, 1] : sx === 0 ? [1] : [-1];
  for (const dx of dirsX) {
    for (const dy of [-1, 1]) {
      const cx = X + dx * d;
      const cy = Y + dy * d;
      ctx.beginPath();
      ctx.moveTo(cx, cy + dy * -l);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + dx * -l, cy);
      ctx.stroke();
    }
  }
}

/* ── Realistic Hardwood Board Cache ── */

interface BoardSpriteCache {
  dpr: number;
  flip: boolean;
  canvas: HTMLCanvasElement;
}

let boardCache: BoardSpriteCache | null = null;

function buildRealisticBoardCanvas(dpr: number, flip: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(CW * dpr);
  c.height = Math.round(CH * dpr);
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 1) Bottom walnut slab thickness (gives physical board depth)
  ctx.save();
  rr(ctx, 0, 4, CW, CH - 4, 16);
  const rimGrad = ctx.createLinearGradient(0, CH - 24, 0, CH);
  rimGrad.addColorStop(0, '#6a3e1b');
  rimGrad.addColorStop(1, '#48270e');
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.restore();

  // 2) Main hardwood face
  ctx.save();
  rr(ctx, 0, 0, CW, CH - 4, 16);
  const woodGrad = ctx.createLinearGradient(0, 0, CW, CH);
  woodGrad.addColorStop(0, '#eccb94');
  woodGrad.addColorStop(0.48, '#deb070');
  woodGrad.addColorStop(1, '#c8924d');
  ctx.fillStyle = woodGrad;
  ctx.fill();
  ctx.clip();

  // Subtle realistic wood grain rings & pores
  const rng = makeRng(198705);
  ctx.lineCap = 'round';
  for (let i = 0; i < 42; i++) {
    const baseY = (i / 42) * CH + (rng() - 0.5) * 14;
    const amp = 4 + rng() * 14;
    const tone = rng() > 0.45 ? 'rgba(138, 82, 30, 0.085)' : 'rgba(255, 240, 210, 0.09)';
    ctx.strokeStyle = tone;
    ctx.lineWidth = 0.8 + rng() * 2.1;
    ctx.beginPath();
    ctx.moveTo(-10, baseY);
    ctx.bezierCurveTo(
      CW * 0.33,
      baseY + (rng() - 0.5) * amp,
      CW * 0.68,
      baseY + (rng() - 0.5) * amp,
      CW + 10,
      baseY + (rng() - 0.5) * 10,
    );
    ctx.stroke();
  }

  // Fine natural wood pores
  for (let i = 0; i < 420; i++) {
    const px = rng() * CW;
    const py = rng() * (CH - 4);
    const len = 3 + rng() * 11;
    ctx.fillStyle = rng() > 0.3 ? 'rgba(110, 62, 22, 0.065)' : 'rgba(255, 245, 225, 0.06)';
    ctx.fillRect(px, py, len, 0.9);
  }

  // Soft varnished satin sheen across upper-center wood
  const sheen = ctx.createRadialGradient(CW * 0.38, CH * 0.28, 30, CW * 0.48, CH * 0.42, CW * 0.78);
  sheen.addColorStop(0, 'rgba(255, 248, 232, 0.22)');
  sheen.addColorStop(0.55, 'rgba(255, 244, 218, 0.06)');
  sheen.addColorStop(1, 'rgba(72, 36, 12, 0.14)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, CW, CH);

  // Subtle beveled board border
  rr(ctx, 2, 2, CW - 4, CH - 8, 14);
  ctx.strokeStyle = 'rgba(255, 246, 226, 0.42)';
  ctx.lineWidth = 2;
  ctx.stroke();

  rr(ctx, 8, 8, CW - 16, CH - 20, 11);
  ctx.strokeStyle = 'rgba(84, 46, 16, 0.16)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // 3) Incised / Inked Xiangqi Grid Lines (faint highlight groove + crisp burnt-umber ink)
  const drawBoardLines = (strokeStyle: string, ox: number, oy: number, thickMul: number) => {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.strokeStyle = strokeStyle;
    ctx.lineCap = 'square';

    ctx.lineWidth = 1.55 * thickMul;
    for (let r = 0; r < ROWS; r++) {
      const y = MY + L2SY(flip, r);
      ctx.beginPath();
      ctx.moveTo(MX, y);
      ctx.lineTo(CW - MX, y);
      ctx.stroke();
    }

    for (let col = 0; col < COLS; col++) {
      const sx = flip ? COLS - 1 - col : col;
      const X = MX + sx * CELL;
      ctx.beginPath();
      ctx.moveTo(X, MY);
      ctx.lineTo(X, MY + 4 * CELL);
      ctx.moveTo(X, MY + 5 * CELL);
      ctx.lineTo(X, CH - MY);
      ctx.stroke();
    }

    // Inner grid frame & outer double-border frame
    ctx.lineWidth = 2.1 * thickMul;
    ctx.strokeRect(MX, MY, (COLS - 1) * CELL, (ROWS - 1) * CELL);
    ctx.lineWidth = 3.2 * thickMul;
    ctx.strokeRect(MX - 6, MY - 6, (COLS - 1) * CELL + 12, (ROWS - 1) * CELL + 12);

    ctx.lineWidth = 1.45 * thickMul;
    palaceLines(ctx, flip, false);
    palaceLines(ctx, flip, true);

    const marks: ReadonlyArray<readonly [number, number]> = [
      [1, 2],
      [7, 2],
      [1, 7],
      [7, 7],
      [0, 3],
      [2, 3],
      [4, 3],
      [6, 3],
      [8, 3],
      [0, 6],
      [2, 6],
      [4, 6],
      [6, 6],
      [8, 6],
    ];
    for (const [mx, my] of marks) cornerMarks(ctx, flip, mx, my);
    ctx.restore();
  };

  // Subtle carved groove light-catch under lines, then deep burnt-umber board ink
  drawBoardLines('rgba(255, 238, 206, 0.34)', 0.7, 0.8, 1);
  drawBoardLines('rgba(56, 30, 12, 0.88)', 0, 0, 1);

  // 4) Carved River Calligraphy (楚河 汉界)
  ctx.save();
  ctx.font = '600 26px "STXinwei","华文新魏","STLiti","华文隶书","Kaiti SC","STKaiti","KaiTi",serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const riverY = MY + 4.5 * CELL;
  const riverMarks: ReadonlyArray<[string, number]> = [
    ['楚', MX + 1.85 * CELL],
    ['河', MX + 2.95 * CELL],
    ['汉', MX + 5.05 * CELL],
    ['界', MX + 6.15 * CELL],
  ];
  for (const [ch, rx] of riverMarks) {
    ctx.fillStyle = 'rgba(255, 240, 210, 0.32)';
    ctx.fillText(ch, rx + 0.8, riverY + 0.9);
    ctx.fillStyle = 'rgba(60, 32, 12, 0.84)';
    ctx.fillText(ch, rx, riverY);
  }
  ctx.restore();

  // 5) Subtle wood-burned column numbers along top & bottom margins
  ctx.save();
  ctx.fillStyle = 'rgba(68, 38, 14, 0.58)';
  ctx.font = '600 9.5px "STXinwei","Kaiti SC","STKaiti","KaiTi",serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let col = 0; col < COLS; col++) {
    const x = MX + col * CELL;
    const topLabel = flip ? RED_NUMS[COLS - 1 - col] : BLK_NUMS[col];
    const botLabel = flip ? BLK_NUMS[COLS - 1 - col] : RED_NUMS[col];
    ctx.fillText(topLabel, x, 10.5);
    ctx.fillText(botLabel, x, CH - 10.5);
  }
  ctx.restore();

  return c;
}

function getBoardCanvas(dpr: number, flip: boolean): HTMLCanvasElement {
  if (boardCache && boardCache.dpr === dpr && boardCache.flip === flip) {
    return boardCache.canvas;
  }
  const canvas = buildRealisticBoardCanvas(dpr, flip);
  boardCache = { dpr, flip, canvas };
  return canvas;
}

/* ── Persistent Piece Seeds (so moving a piece preserves its exact paper cut) ── */

const canvasSeeds = new WeakMap<
  HTMLCanvasElement,
  {
    seeds: number[][];
    prevBoard: XqBoard;
    prevLast: { fx: number; fy: number; tx: number; ty: number } | null;
  }
>();

function cloneBoardSnapshot(board: XqBoard): XqBoard {
  return board.map((row) => [...row]);
}

function syncPieceSeeds(
  canvas: HTMLCanvasElement,
  board: XqBoard,
  last: { fx: number; fy: number; tx: number; ty: number } | null,
): number[][] {
  let tracker = canvasSeeds.get(canvas);
  if (!tracker) {
    const seeds = Array.from({ length: ROWS }, (_, y) =>
      Array.from({ length: COLS }, (_, x) => y * COLS + x + 1),
    );
    tracker = { seeds, prevBoard: cloneBoardSnapshot(board), prevLast: last };
    canvasSeeds.set(canvas, tracker);
    return seeds;
  }

  // Detect if a single move happened matching `last`
  const sameLast =
    tracker.prevLast?.fx === last?.fx &&
    tracker.prevLast?.fy === last?.fy &&
    tracker.prevLast?.tx === last?.tx &&
    tracker.prevLast?.ty === last?.ty;

  if (last && !sameLast && tracker.prevBoard[last.fy]?.[last.fx] && !board[last.fy]?.[last.fx]) {
    // Carry the moved piece's paper-cut seed to its destination!
    const movedSeed = tracker.seeds[last.fy][last.fx] || last.fy * COLS + last.fx + 1;
    tracker.seeds[last.ty][last.tx] = movedSeed;
    tracker.seeds[last.fy][last.fx] = 0;
  } else {
    // Check for undo or new game / big board reset
    let diffCount = 0;
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (board[y][x] !== tracker.prevBoard[y][x]) diffCount++;
      }
    }
    if (diffCount > 4 || (!last && diffCount > 0)) {
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          tracker.seeds[y][x] = board[y][x] ? y * COLS + x + 1 : 0;
        }
      }
    } else if (!sameLast && tracker.prevLast && !last) {
      // Single-step undo back to start
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          tracker.seeds[y][x] = board[y][x] ? y * COLS + x + 1 : 0;
        }
      }
    } else {
      // Ensure every occupied square has a valid non-zero seed (e.g. after undo)
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          if (board[y][x] && !tracker.seeds[y][x]) {
            tracker.seeds[y][x] = y * COLS + x + 1;
          } else if (!board[y][x]) {
            tracker.seeds[y][x] = 0;
          }
        }
      }
    }
  }

  tracker.prevBoard = cloneBoardSnapshot(board);
  tracker.prevLast = last ? { ...last } : null;
  return tracker.seeds;
}

/* ── Hand-Cut Paper Piece Sprite Cache ── */

const pieceSpriteCache = new Map<string, HTMLCanvasElement>();
let lastSpriteDpr = 0;

/** Generate an irregular scissors-cut polygonal paper disc. */
function buildScissorsCutPolygon(cx: number, cy: number, r: number, seed: number): Vec2[] {
  const rng = makeRng(seed * 7919 + 13);
  const snips = 24;
  const pts: Vec2[] = [];
  const startA = rng() * Math.PI * 2;
  const flatSpotA = rng() * Math.PI * 2;

  for (let i = 0; i < snips; i++) {
    const a = startA + (i / snips) * Math.PI * 2;
    // Slight straightish snip flat spot where scissors started/turned + organic radius variation
    const flatDelta = Math.cos(a - flatSpotA);
    const flatTrim = flatDelta > 0.85 ? (flatDelta - 0.85) * 5.2 : 0;
    const jitter = (rng() - 0.5) * 1.9 + Math.sin(a * 3 + seed) * 0.65;
    const rad = r + jitter - flatTrim;
    pts.push({
      x: cx + Math.cos(a) * rad,
      y: cy + Math.sin(a) * rad,
    });
  }
  return pts;
}

/** Trace a polygon with crisp slightly-curved scissors-cut edges. */
function tracePaperPolygon(ctx: CanvasRenderingContext2D, pts: ReadonlyArray<Vec2>, ox = 0, oy = 0): void {
  const n = pts.length;
  if (n < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x + ox, pts[0].y + oy);
  for (let i = 1; i <= n; i++) {
    const prev = pts[i - 1];
    const curr = pts[i % n];
    // Slight curve on every snip segment so it looks cut from paper, not a sharp gear
    const mx = (prev.x + curr.x) * 0.5 + ox;
    const my = (prev.y + curr.y) * 0.5 + oy;
    ctx.quadraticCurveTo(prev.x + ox, prev.y + oy, mx, my);
  }
  ctx.closePath();
}

/** Build a hand-drawn ink circle inside the paper cutout. */
function buildHandInkRing(cx: number, cy: number, r: number, seed: number): Vec2[] {
  const rng = makeRng(seed * 3571 + 91);
  const steps = 28;
  const pts: Vec2[] = [];
  const startA = -Math.PI * 0.65 + (rng() - 0.5) * 0.8;
  const p1 = rng() * Math.PI * 2;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    // Slightly overdraw past 2*PI so the hand-drawn ink circle has a natural pen start/end overlap
    const a = startA + u * Math.PI * 2.08;
    const dr = Math.sin(a * 2 + p1) * 0.65 + (rng() - 0.5) * 0.7;
    pts.push({
      x: cx + Math.cos(a) * (r + dr),
      y: cy + Math.sin(a) * (r + dr),
    });
  }
  return pts;
}

function getPaperPieceSprite(
  dpr: number,
  piece: Exclude<XqPiece, ''>,
  seed: number,
  sel: boolean,
  isChk: boolean,
): HTMLCanvasElement {
  if (lastSpriteDpr !== dpr) {
    pieceSpriteCache.clear();
    lastSpriteDpr = dpr;
  }

  const key = `${piece}:${seed}:${sel ? 1 : 0}:${isChk ? 1 : 0}`;
  const cached = pieceSpriteCache.get(key);
  if (cached) return cached;

  const box = 66;
  const cx = box / 2;
  const cy = box / 2;
  const c = document.createElement('canvas');
  c.width = Math.round(box * dpr);
  c.height = Math.round(box * dpr);
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const red = isRed(piece);
  const t = typeOf(piece)!;
  const rng = makeRng(seed * 911 + (red ? 17 : 53));
  const paperPts = buildScissorsCutPolygon(cx, cy, PIECE_R, seed);

  // 1) Paper shadow on the wooden board (lifts & softens when selected)
  ctx.save();
  if (sel) {
    ctx.shadowColor = 'rgba(34, 180, 115, 0.45)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 2;
  } else if (isChk) {
    ctx.shadowColor = 'rgba(225, 45, 45, 0.55)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 2;
  } else {
    ctx.shadowColor = 'rgba(36, 18, 5, 0.30)';
    ctx.shadowBlur = 4.5;
    ctx.shadowOffsetX = 1.2;
    ctx.shadowOffsetY = 2.6;
  }
  tracePaperPolygon(ctx, paperPts, 0, 0);
  ctx.fillStyle = red ? '#f7ebd2' : '#eaeff5';
  ctx.fill();
  ctx.restore();

  // 2) Thin cut-paper edge thickness (shows a 0.9px cut paper rim on bottom-right)
  ctx.save();
  tracePaperPolygon(ctx, paperPts, 0.6, 1.1);
  ctx.fillStyle = red ? '#cbb48c' : '#aab6c6';
  ctx.fill();
  ctx.restore();

  // 3) Main hand-cut paper face
  ctx.save();
  tracePaperPolygon(ctx, paperPts, 0, 0);
  const paperGrad = ctx.createLinearGradient(cx - PIECE_R, cy - PIECE_R, cx + PIECE_R, cy + PIECE_R);
  if (red) {
    paperGrad.addColorStop(0, '#fffdf6');
    paperGrad.addColorStop(0.65, '#fbf2df');
    paperGrad.addColorStop(1, '#efe0c1');
  } else {
    paperGrad.addColorStop(0, '#fbfcfe');
    paperGrad.addColorStop(0.65, '#eff3f8');
    paperGrad.addColorStop(1, '#dde5ef');
  }
  ctx.fillStyle = paperGrad;
  ctx.fill();
  ctx.clip();

  // Subtle paper fiber grain & tiny organic flecks
  for (let i = 0; i < 48; i++) {
    const fx = cx - PIECE_R + rng() * PIECE_R * 2;
    const fy = cy - PIECE_R + rng() * PIECE_R * 2;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(130, 100, 65, 0.065)' : 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(fx, fy, 1 + rng() * 1.8, 0.8 + rng() * 1.1);
  }

  // Faint diagonal paper-fold / curl sheen
  const foldAngle = (rng() - 0.5) * 1.2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(foldAngle);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.fillRect(-PIECE_R - 4, -PIECE_R - 4, PIECE_R * 2 + 8, PIECE_R * 0.85);
  ctx.fillStyle = red ? 'rgba(170, 130, 80, 0.05)' : 'rgba(95, 115, 145, 0.055)';
  ctx.fillRect(-PIECE_R - 4, 2, PIECE_R * 2 + 8, PIECE_R + 4);
  ctx.restore();
  ctx.restore();

  // Crisp cut-paper outer edge stroke
  ctx.save();
  tracePaperPolygon(ctx, paperPts, 0, 0);
  ctx.strokeStyle = isChk ? '#e02d2d' : sel ? '#24b47e' : red ? 'rgba(186, 156, 110, 0.85)' : 'rgba(148, 164, 186, 0.88)';
  ctx.lineWidth = isChk || sel ? 2 : 1.05;
  ctx.stroke();
  ctx.restore();

  // 4) Hand-drawn colored ink ring inside the paper cutout
  const ringPts = buildHandInkRing(cx, cy, PIECE_R - 4.4, seed);
  ctx.save();
  ctx.strokeStyle = isChk ? '#d91f1f' : red ? 'rgba(190, 32, 32, 0.88)' : 'rgba(28, 39, 58, 0.88)';
  ctx.lineWidth = 1.65;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(ringPts[0].x, ringPts[0].y);
  for (let i = 1; i < ringPts.length; i++) ctx.lineTo(ringPts[i].x, ringPts[i].y);
  ctx.stroke();
  ctx.restore();

  // 5) Kid-handwritten piece character on the paper (with casual tilt + marker soak)
  const char = PIECE_NAME[t][red ? 1 : 0];
  const tilt = (rng() - 0.5) * 0.22; // ±6.3 deg goofy hand-placed tilt
  const jx = (rng() - 0.5) * 1.4;
  const jy = (rng() - 0.5) * 1.4;
  const inkColor = red ? '#b71c1c' : '#1b2536';

  ctx.save();
  ctx.translate(cx + jx, cy + jy);
  ctx.rotate(tilt);
  drawKidHandwrittenChar(ctx, char, inkColor, rng);
  ctx.restore();

  pieceSpriteCache.set(key, c);
  return c;
}

/* ── Main Renderer ── */

export function renderXiangqi(canvas: HTMLCanvasElement, state: XqRenderState): void {
  const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
  const targetW = Math.round(CW * dpr);
  const targetH = Math.round(CH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, CW, CH);

  // 1) Realistic Hardwood Board
  ctx.drawImage(getBoardCanvas(dpr, state.flip), 0, 0, CW, CH);

  // 2) Last move subtle corner brackets on the wood
  if (state.last) {
    const a = L2S(state, state.last.fx, state.last.fy);
    const b = L2S(state, state.last.tx, state.last.ty);
    const drawCornerBox = (sx: number, sy: number, color: string) => {
      const cx = MX + sx * CELL;
      const cy = MY + sy * CELL;
      const half = 25;
      const arm = 9;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (const [dx, dy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as const) {
        const px = cx + dx * half;
        const py = cy + dy * half;
        ctx.beginPath();
        ctx.moveTo(px - dx * arm, py);
        ctx.lineTo(px, py);
        ctx.lineTo(px, py - dy * arm);
        ctx.stroke();
      }
      ctx.restore();
    };
    drawCornerBox(a.sx, a.sy, 'rgba(34, 180, 126, 0.85)');
    drawCornerBox(b.sx, b.sy, 'rgba(248, 204, 72, 0.95)');
  }

  // 3) Legal move markers
  for (const m of state.moves) {
    const { sx, sy } = L2S(state, m.tx, m.ty);
    const X = MX + sx * CELL;
    const Y = MY + sy * CELL;
    const isCapture = !!state.board[m.ty][m.tx];
    ctx.save();
    ctx.fillStyle = isCapture ? 'rgba(224, 62, 62, 0.9)' : 'rgba(34, 180, 126, 0.88)';
    ctx.beginPath();
    ctx.arc(X, Y, isCapture ? 10 : 7.5, 0, Math.PI * 2);
    ctx.fill();
    if (isCapture) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(X, Y, 10, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4) AI think-move arrows
  if (state.viz && state.thinkMoves.length > 0 && !state.over) {
    const cols = ['#ffd54a', '#ff9f43', '#7ed6ff', '#a29bfe', '#fd79a8', '#00cec9'];
    state.thinkMoves.slice(0, 5).forEach((m, idx) => {
      if (m.fx == null) return;
      const a = L2S(state, m.fx, m.fy);
      const b = L2S(state, m.tx, m.ty);
      const x1 = MX + a.sx * CELL;
      const y1 = MY + a.sy * CELL;
      const x2 = MX + b.sx * CELL;
      const y2 = MY + b.sy * CELL;
      const isBest = idx === 0;
      ctx.save();
      ctx.globalAlpha = isBest ? 0.95 : 0.55;
      ctx.strokeStyle = cols[idx % cols.length];
      ctx.lineWidth = isBest ? 4 : 2.5;
      if (!isBest) ctx.setLineDash([7, 5]);
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const r1 = 26;
      const r2 = 28;
      const sx = x1 + Math.cos(ang) * r1;
      const sy = y1 + Math.sin(ang) * r1;
      const ex = x2 - Math.cos(ang) * r2;
      const ey = y2 - Math.sin(ang) * r2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = cols[idx % cols.length];
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - Math.cos(ang - 0.45) * 12, ey - Math.sin(ang - 0.45) * 12);
      ctx.lineTo(ex - Math.cos(ang + 0.45) * 12, ey - Math.sin(ang + 0.45) * 12);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = isBest ? '#ffd54a' : 'rgba(10,15,25,.85)';
      ctx.beginPath();
      ctx.arc(x1 + 18, y1 - 18, isBest ? 11 : 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isBest ? '#1a1206' : '#fff';
      ctx.font = 'bold 11px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(idx + 1), x1 + 18, y1 - 18);
      if (isBest && m.v != null) {
        ctx.fillStyle = 'rgba(20,10,0,.8)';
        const label = String(m.v >= 999000 ? '绝杀' : m.v);
        ctx.font = 'bold 11px system-ui';
        const w = ctx.measureText(label).width + 12;
        ctx.fillRect((x1 + x2) / 2 - w / 2, (y1 + y2) / 2 - 22, w, 18);
        ctx.fillStyle = '#ffd54a';
        ctx.fillText(label, (x1 + x2) / 2, (y1 + y2) / 2 - 13);
      }
      ctx.restore();
    });
  }

  // 5) Hand-cut Paper Pieces with Handwritten Characters
  const seeds = syncPieceSeeds(canvas, state.board, state.last);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const p = state.board[y][x];
      if (!p) continue;
      const { sx, sy } = L2S(state, x, y);
      const X = MX + sx * CELL;
      const Y = MY + sy * CELL;
      const t = typeOf(p)!;
      const sel = !!(state.sel && state.sel.x === x && state.sel.y === y);
      const isChk = state.check && t === 'k' && colorOf(p) === state.turn;
      const seed = seeds[y][x] || y * COLS + x + 1;
      const sprite = getPaperPieceSprite(dpr, p, seed, sel, isChk);
      const liftY = sel ? -2.5 : 0;
      ctx.drawImage(sprite, X - 33, Y - 33 + liftY, 66, 66);
    }
  }

  // 6) God mode overlay — drawn last so nothing covers it
  drawGodOverlay(ctx, state);
}

function drawGodOverlay(ctx: CanvasRenderingContext2D, state: XqRenderState): void {
  if (!state.god || !state.godMove || state.godMove.fx == null || state.over) return;
  const gm = state.godMove;
  const srcPiece = state.board[gm.fy] && state.board[gm.fy][gm.fx];
  if (!srcPiece) return;

  const a = L2S(state, gm.fx, gm.fy);
  const b = L2S(state, gm.tx, gm.ty);
  const x1 = MX + a.sx * CELL;
  const y1 = MY + a.sy * CELL;
  const x2 = MX + b.sx * CELL;
  const y2 = MY + b.sy * CELL;
  const t = Date.now() / 300;
  const pulse = 1 + Math.sin(t) * 0.08;

  // 1) Source: purple cell tint + pulsing 神 badge on the piece corner
  ctx.save();
  ctx.fillStyle = 'rgba(124,77,255,.16)';
  rr(ctx, x1 - 28, y1 - 28, 56, 56, 10);
  ctx.fill();
  const bx = x1 - 22;
  const by = y1 - 22;
  const bg = ctx.createRadialGradient(bx - 3, by - 4, 2, bx, by, 15);
  bg.addColorStop(0, '#cfa8ff');
  bg.addColorStop(1, '#7c4dff');
  ctx.fillStyle = bg;
  ctx.shadowColor = '#7c4dff';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(bx, by, 13 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('神', bx, by + 1);
  ctx.restore();

  // 2) Glowing arrow source -> destination
  ctx.save();
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const sx = x1 + Math.cos(ang) * 30;
  const sy = y1 + Math.sin(ang) * 30;
  const ex = x2 - Math.cos(ang) * 32;
  const ey = y2 - Math.sin(ang) * 32;
  ctx.strokeStyle = '#b388ff';
  ctx.lineWidth = 5 * pulse;
  ctx.shadowColor = '#7c4dff';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#b388ff';
  ctx.beginPath();
  ctx.moveTo(ex, ey);
  ctx.lineTo(ex - Math.cos(ang - 0.45) * 16, ey - Math.sin(ang - 0.45) * 16);
  ctx.lineTo(ex - Math.cos(ang + 0.45) * 16, ey - Math.sin(ang + 0.45) * 16);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 3) Destination: pulsing target ring + gold corner ticks
  ctx.save();
  const R = 30 + Math.sin(t) * 2;
  ctx.strokeStyle = 'rgba(179,136,255,.95)';
  ctx.lineWidth = 4;
  ctx.shadowColor = '#7c4dff';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.arc(x2, y2, R, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,.7)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(x2, y2, R + 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  const c = (R + 2) * Math.SQRT1_2;
  const L = 10;
  ctx.strokeStyle = '#ffd54a';
  ctx.lineWidth = 3.5;
  for (const [dx, dy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    const cx = x2 + dx * c;
    const cy = y2 + dy * c;
    ctx.beginPath();
    ctx.moveTo(cx - dx * L, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy - dy * L);
    ctx.stroke();
  }
  ctx.restore();

  // 4) 👇 finger bobbing just above the target
  ctx.save();
  const bob = Math.sin(t) * 5;
  ctx.font = '30px "Segoe UI Emoji","Noto Color Emoji",serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,.45)';
  ctx.shadowBlur = 6;
  ctx.fillText('👇', x2, y2 - 38 + bob);
  ctx.restore();
}

export function pxToCellXq(
  canvas: HTMLCanvasElement,
  e: { clientX: number; clientY: number },
  flip: boolean,
): { x: number; y: number } | null {
  const r = canvas.getBoundingClientRect();
  const px = (e.clientX - r.left) * (CW / r.width);
  const py = (e.clientY - r.top) * (CH / r.height);
  const sx = Math.round((px - MX) / CELL);
  const sy = Math.round((py - MY) / CELL);
  if (sx < 0 || sx > 8 || sy < 0 || sy > 9) return null;
  return flip ? { x: 8 - sx, y: 9 - sy } : { x: sx, y: sy };
}
