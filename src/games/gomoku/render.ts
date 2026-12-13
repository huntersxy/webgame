/* ────────────────────────────────────────────────────────────
 *  render.ts — Thick colored-pencil on irregular wood rendering
 *  with live sketching animations for Gomoku.
 * ──────────────────────────────────────────────────────────── */

import type { GomokuBoard, GomokuPlayer, GomokuMove } from './types';
import type { Pt } from '../../shared/core/types';
import { BOARD_SIZE } from './rules';
import { evaluateBoard } from './eval';
import {
  type Vec2,
  buildCircleHatchPath,
  buildIrregularPlank,
  buildOrganicCircle,
  createPencilGrainCanvas,
  drawColoredPencilNib,
  drawPencilLine,
  makeRng,
  strokePolylineProgress,
  traceSmoothClosedPath,
} from './sketch';

export const BOARD_ANIM_MS = 1250;
export const STONE_ANIM_MS = 460;
export const WIN_ANIM_MS = 600;

const SIZE = 660;
const PAD = 58;
const CELL = (SIZE - PAD * 2) / (BOARD_SIZE - 1);
const STONE_R = 15.2;
const STARS: ReadonlyArray<readonly [number, number]> = [
  [3, 3],
  [11, 3],
  [3, 11],
  [11, 11],
  [7, 7],
];
const COL_LABELS = 'ABCDEFGHIJKLMNO';
const STONE_VARIANTS = 8;

export interface GomokuRenderState {
  board: GomokuBoard;
  history: Array<{ x: number; y: number; c: GomokuPlayer; t?: number }>;
  turn: GomokuPlayer;
  over: boolean;
  winLine: Pt[] | null;
  hover: Pt | null;
  hint: Pt | null;
  viz: boolean;
  thinkCandidates: Array<GomokuMove & { v: number; rank?: number }>;
  god: boolean;
  godMove: GomokuMove | null;
  godThinking: boolean;
  human: GomokuPlayer;
  boardAnimStart?: number;
  winAnimStart?: number;
}

interface BoardCache {
  dpr: number;
  plankPts: Vec2[];
  plankCanvas: HTMLCanvasElement;
  grainPattern: CanvasPattern | null;
  blackStones: HTMLCanvasElement[];
  whiteStones: HTMLCanvasElement[];
}

let cachedBoard: BoardCache | null = null;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

function stoneVariantIndex(x: number, y: number): number {
  return (x * 7 + y * 13) % STONE_VARIANTS;
}

function drawCrayonDoodles(ctx: CanvasRenderingContext2D): void {
  // Subtle crayon ocean bubbles & tiny starfish in the outer margins outside the irregular plank
  const bubbles: ReadonlyArray<[number, number, number]> = [
    [14, 108, 7],
    [22, 86, 4],
    [645, 118, 6.5],
    [648, 96, 3.8],
    [17, 548, 6],
    [26, 570, 3.5],
  ];
  for (let i = 0; i < bubbles.length; i++) {
    const [bx, by, br] = bubbles[i];
    const loop = buildOrganicCircle(bx, by, br, 900 + i * 19, 0.55);
    ctx.save();
    ctx.strokeStyle = 'rgba(72, 130, 224, 0.36)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    strokePolylineProgress(ctx, loop, 1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(bx - br * 0.25, by - br * 0.25, br * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Tiny warm yellow crayon starfish tucked in bottom-left margin outside plank
  ctx.save();
  ctx.translate(15, 636);
  ctx.rotate(-0.25);
  ctx.fillStyle = 'rgba(255, 219, 118, 0.78)';
  ctx.strokeStyle = 'rgba(224, 152, 52, 0.65)';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 === 0 ? 12 : 5.2;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function buildPlankCanvas(dpr: number, plankPts: Vec2[], grainCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(SIZE * dpr);
  c.height = Math.round(SIZE * dpr);
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  drawCrayonDoodles(ctx);

  // 1) Sketchy colored-pencil drop shadow beneath the slab
  ctx.save();
  traceSmoothClosedPath(ctx, plankPts, 5, 17);
  ctx.fillStyle = 'rgba(42, 74, 134, 0.14)';
  ctx.fill();
  ctx.restore();

  // 2) 3D irregular wooden slab thickness (bottom/right lip)
  ctx.save();
  traceSmoothClosedPath(ctx, plankPts, 5, 12);
  const sideGrad = ctx.createLinearGradient(0, 0, SIZE, SIZE);
  sideGrad.addColorStop(0, '#9e5d2a');
  sideGrad.addColorStop(1, '#713e18');
  ctx.fillStyle = sideGrad;
  ctx.fill();
  ctx.clip();

  // Thick colored-pencil vertical hatching on the wood slab edge
  const sideRng = makeRng(4412);
  ctx.strokeStyle = 'rgba(72, 36, 12, 0.42)';
  ctx.lineCap = 'round';
  for (let x = 10; x < SIZE - 10; x += 7) {
    ctx.lineWidth = 3 + sideRng() * 2;
    ctx.beginPath();
    ctx.moveTo(x, SIZE - 62);
    ctx.lineTo(x + (sideRng() - 0.5) * 4, SIZE);
    ctx.stroke();
  }
  ctx.restore();

  // Dark sepia outline on slab thickness
  ctx.save();
  traceSmoothClosedPath(ctx, plankPts, 5, 12);
  ctx.strokeStyle = '#563117';
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();

  // 3) Wooden top face with soft, even colored-pencil warmth
  ctx.save();
  traceSmoothClosedPath(ctx, plankPts, 0, 0);
  const faceGrad = ctx.createLinearGradient(20, 20, SIZE - 20, SIZE - 20);
  faceGrad.addColorStop(0, '#fbe9bb');
  faceGrad.addColorStop(0.55, '#f6d68f');
  faceGrad.addColorStop(1, '#efc46d');
  ctx.fillStyle = faceGrad;
  ctx.fill();
  ctx.clip();

  // Gentle low-contrast colored-pencil grain strokes (soft waxy texture, no loud stripes)
  const hatchRng = makeRng(7391);
  const palette = ['rgba(232, 168, 62, 0.08)', 'rgba(220, 146, 48, 0.06)', 'rgba(255, 248, 224, 0.11)'];
  ctx.lineCap = 'round';
  for (let offset = -SIZE; offset < SIZE * 1.8; offset += 7) {
    const segLen = 40 + hatchRng() * 75;
    for (let s = -40; s < SIZE * 1.4; s += segLen * 0.78) {
      const jitter = (hatchRng() - 0.5) * 4;
      const x1 = offset + s * 0.85 + jitter;
      const y1 = s * 0.54 + jitter;
      const x2 = x1 + segLen * 0.82;
      const y2 = y1 + segLen * 0.52;
      ctx.strokeStyle = palette[Math.floor(hatchRng() * palette.length)];
      ctx.lineWidth = 2.6 + hatchRng() * 2.4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  // Subtle wavy wood-grain colored-pencil lines
  ctx.strokeStyle = 'rgba(176, 102, 34, 0.11)';
  for (let i = 0; i < 6; i++) {
    const baseY = 70 + i * 102 + (hatchRng() - 0.5) * 18;
    ctx.lineWidth = 1.5 + hatchRng() * 1.2;
    ctx.beginPath();
    ctx.moveTo(15, baseY);
    ctx.bezierCurveTo(
      SIZE * 0.32,
      baseY + (hatchRng() - 0.5) * 26,
      SIZE * 0.68,
      baseY + (hatchRng() - 0.5) * 26,
      SIZE - 15,
      baseY + (hatchRng() - 0.5) * 14,
    );
    ctx.stroke();
  }

  // Cute wood knot swirl in upper-right margin (clear of coordinate labels)
  ctx.strokeStyle = 'rgba(166, 94, 34, 0.28)';
  ctx.lineWidth = 1.6;
  for (let r = 4; r <= 12; r += 4) {
    ctx.beginPath();
    ctx.ellipse(610, 42, r * 1.3, r * 0.78, 0.35, 0, Math.PI * 1.85);
    ctx.stroke();
  }

  // Paper/wax tooth grain overlay
  const pattern = ctx.createPattern(grainCanvas, 'repeat');
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, SIZE, SIZE);
  }

  // Warm inner highlight near top-left edge
  traceSmoothClosedPath(ctx, plankPts, 1.5, 1.5);
  ctx.strokeStyle = 'rgba(255, 253, 245, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  // 4) Thick dark-brown colored-pencil outline around the irregular board
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceSmoothClosedPath(ctx, plankPts, 0, 0);
  ctx.strokeStyle = '#532f15';
  ctx.lineWidth = 4.2;
  ctx.stroke();

  traceSmoothClosedPath(ctx, plankPts, 0.7, -0.5);
  ctx.strokeStyle = 'rgba(104, 58, 25, 0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 4, 20, 5]);
  ctx.stroke();
  ctx.restore();

  return c;
}

/** Draw a stone (either settled into sprite cache or animated at progress p in [0, 1]). */
function renderColoredPencilStone(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: GomokuPlayer,
  seed: number,
  progress: number,
  grainPattern: CanvasPattern | null,
): Vec2 | null {
  const p = Math.max(0, Math.min(1, progress));
  if (p <= 0) return null;

  const outlinePts = buildOrganicCircle(cx, cy, STONE_R, seed, 0.85);
  const hatchPts = buildCircleHatchPath(cx, cy, STONE_R * 0.96, seed, 4.1);
  let activeTip: Vec2 | null = null;

  // Grounded soft shadow (fades in smoothly)
  ctx.save();
  ctx.globalAlpha = Math.min(1, p * 1.4);
  ctx.fillStyle = color === 1 ? 'rgba(22, 34, 68, 0.25)' : 'rgba(32, 53, 101, 0.18)';
  ctx.beginPath();
  ctx.ellipse(cx + 1.5, cy + 3.2, STONE_R * 0.98, STONE_R * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Warm paper base under the stroke so white stones pop cleanly & black stones keep pencil tooth
  if (p > 0.2) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (p - 0.2) / 0.5);
    traceSmoothClosedPath(ctx, outlinePts, 0, 0);
    ctx.fillStyle = color === 1 ? '#293866' : '#fffdf8';
    ctx.fill();
    ctx.restore();
  }

  // Phase 1 (0 .. 0.44): Sketch the outer circle contour
  const outlineT = Math.min(1, p / 0.44);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color === 1 ? '#172245' : '#203565';
  ctx.lineWidth = color === 1 ? 3.2 : 2.9;
  const outlineTip = strokePolylineProgress(ctx, outlinePts, outlineT);
  if (p < 0.26 && outlineTip) activeTip = outlineTip;
  ctx.restore();

  // Phase 2 (0.24 .. 0.86): Scribble thick colored-pencil hatching inside the stone
  if (p > 0.24) {
    const hatchT = Math.min(1, (p - 0.24) / 0.62);
    ctx.save();
    traceSmoothClosedPath(ctx, outlinePts, 0, 0);
    ctx.clip();

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color === 1 ? '#1c284f' : '#ffffff';
    ctx.lineWidth = 5.4;
    const hatchTip = strokePolylineProgress(ctx, hatchPts, hatchT);
    if (p >= 0.24 && p < 0.88 && hatchTip) activeTip = hatchTip;

    // Subtle shaded crescent along bottom-right for 3D wax depth
    if (hatchT > 0.45) {
      ctx.globalAlpha = Math.min(1, (hatchT - 0.45) / 0.55);
      ctx.strokeStyle = color === 1 ? 'rgba(13, 20, 42, 0.55)' : 'rgba(182, 202, 236, 0.65)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(cx + 1.5, cy + 1.5, STONE_R - 2.2, 0.12 * Math.PI, 0.72 * Math.PI);
      ctx.stroke();
    }

    // Colored-pencil paper tooth speckles
    if (grainPattern) {
      ctx.globalAlpha = color === 1 ? 0.5 : 0.35;
      ctx.fillStyle = grainPattern;
      ctx.fillRect(cx - STONE_R - 2, cy - STONE_R - 2, (STONE_R + 2) * 2, (STONE_R + 2) * 2);
    }
    ctx.restore();
  }

  // Phase 3 (0.72 .. 1.0): Crisp outer pencil reinforcement + top-left shine stroke
  if (p > 0.72) {
    const finT = Math.min(1, (p - 0.72) / 0.28);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Re-stroke contour with dry-tooth accent
    ctx.globalAlpha = 0.85 * finT;
    ctx.strokeStyle = color === 1 ? '#141e3d' : '#203565';
    ctx.lineWidth = color === 1 ? 2.6 : 2.8;
    strokePolylineProgress(ctx, outlinePts, 1);

    // Top-left pencil shine arc
    ctx.globalAlpha = (color === 1 ? 0.78 : 0.92) * finT;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = color === 1 ? 2.3 : 2.8;
    ctx.beginPath();
    ctx.arc(cx - 1, cy - 1, STONE_R * 0.62, -Math.PI * 0.84, -Math.PI * (0.84 - 0.42 * finT));
    ctx.stroke();

    if (p < 1) {
      const a = -Math.PI * (0.84 - 0.42 * finT);
      activeTip = { x: cx - 1 + Math.cos(a) * STONE_R * 0.62, y: cy - 1 + Math.sin(a) * STONE_R * 0.62 };
    }
    ctx.restore();
  }

  return activeTip;
}

function buildStoneSprites(
  dpr: number,
  color: GomokuPlayer,
  grainPattern: CanvasPattern | null,
): HTMLCanvasElement[] {
  const box = 46;
  const sprites: HTMLCanvasElement[] = [];
  for (let v = 0; v < STONE_VARIANTS; v++) {
    const c = document.createElement('canvas');
    c.width = Math.round(box * dpr);
    c.height = Math.round(box * dpr);
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderColoredPencilStone(ctx, box / 2, box / 2, color, 500 + v * 97 + color * 31, 1, grainPattern);
    }
    sprites.push(c);
  }
  return sprites;
}

function getBoardCache(dpr: number): BoardCache {
  if (cachedBoard && cachedBoard.dpr === dpr) return cachedBoard;
  const plankPts = buildIrregularPlank(SIZE, PAD);
  const grainCanvas = createPencilGrainCanvas();
  const plankCanvas = buildPlankCanvas(dpr, plankPts, grainCanvas);
  const tmpCtx = plankCanvas.getContext('2d');
  const grainPattern = tmpCtx ? tmpCtx.createPattern(grainCanvas, 'repeat') : null;
  cachedBoard = {
    dpr,
    plankPts,
    plankCanvas,
    grainPattern,
    blackStones: buildStoneSprites(dpr, 1, grainPattern),
    whiteStones: buildStoneSprites(dpr, 2, grainPattern),
  };
  return cachedBoard;
}

/** Draw the 15x15 colored-pencil grid, star points, and coordinates (with optional intro progress). */
function drawAnimatedGrid(ctx: CanvasRenderingContext2D, progress: number): Vec2 | null {
  const totalLines = BOARD_SIZE * 2;
  let activeTip: Vec2 | null = null;

  // Grid lines appear sequentially across progress 0.24 .. 0.88
  const gridStart = 0.24;
  const gridEnd = 0.88;
  const gridSpan = gridEnd - gridStart;

  for (let i = 0; i < BOARD_SIZE; i++) {
    // Horizontal line
    const hStart = gridStart + ((i * 2) / totalLines) * gridSpan * 0.72;
    const hDur = gridSpan * 0.28;
    const ht = progress >= 1 ? 1 : Math.max(0, Math.min(1, (progress - hStart) / hDur));
    if (ht > 0) {
      const y = PAD + i * CELL;
      const isEdge = i === 0 || i === BOARD_SIZE - 1;
      const tip = drawPencilLine(ctx, PAD, y, SIZE - PAD, y, {
        color: isEdge ? '#4f2c14' : '#633b1e',
        dryColor: '#8d5d36',
        width: isEdge ? 3.0 : 2.35,
        seed: 100 + i * 17,
        wobble: isEdge ? 1.0 : 1.15,
        progress: ht,
        alpha: isEdge ? 0.94 : 0.86,
      });
      if (ht < 1 && tip) activeTip = tip;
    }

    // Vertical line
    const vStart = gridStart + ((i * 2 + 1) / totalLines) * gridSpan * 0.72;
    const vDur = gridSpan * 0.28;
    const vt = progress >= 1 ? 1 : Math.max(0, Math.min(1, (progress - vStart) / vDur));
    if (vt > 0) {
      const x = PAD + i * CELL;
      const isEdge = i === 0 || i === BOARD_SIZE - 1;
      const tip = drawPencilLine(ctx, x, PAD, x, SIZE - PAD, {
        color: isEdge ? '#4f2c14' : '#633b1e',
        dryColor: '#8d5d36',
        width: isEdge ? 3.0 : 2.35,
        seed: 300 + i * 23,
        wobble: isEdge ? 1.0 : 1.15,
        progress: vt,
        alpha: isEdge ? 0.94 : 0.86,
      });
      if (vt < 1 && tip) activeTip = tip;
    }
  }

  // Star points & coordinate labels sketch in during 0.76 .. 1.0
  if (progress > 0.76) {
    const fin = progress >= 1 ? 1 : Math.min(1, (progress - 0.76) / 0.24);
    ctx.save();
    ctx.globalAlpha = fin;
    for (let i = 0; i < STARS.length; i++) {
      const [sx, sy] = STARS[i];
      const cx = PAD + sx * CELL;
      const cy = PAD + sy * CELL;
      const starLoop = buildOrganicCircle(cx, cy, 4.4 * Math.min(1, fin * 1.2), 700 + i * 11, 0.45);
      ctx.fillStyle = '#4e2d15';
      traceSmoothClosedPath(ctx, starLoop, 0, 0);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(98, 58, 26, 0.78)';
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < BOARD_SIZE; i++) {
      ctx.fillText(COL_LABELS[i], PAD + i * CELL, SIZE - 34);
      ctx.fillText(String(BOARD_SIZE - i), 31, PAD + i * CELL);
    }
    ctx.restore();
  }

  return activeTip;
}

export function renderGomoku(canvas: HTMLCanvasElement, state: GomokuRenderState): void {
  const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
  const targetW = Math.round(SIZE * dpr);
  const targetH = Math.round(SIZE * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const cache = getBoardCache(dpr);
  const now = performance.now();
  const reduced = prefersReducedMotion();

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, SIZE, SIZE);

  // Board intro animation (skipped automatically if stones are already on board or reduced motion)
  let boardT = 1;
  if (!reduced && state.history.length === 0 && state.boardAnimStart !== undefined) {
    boardT = Math.max(0, Math.min(1, (now - state.boardAnimStart) / BOARD_ANIM_MS));
  }

  let boardPencilTip: Vec2 | null = null;

  if (boardT >= 1) {
    ctx.drawImage(cache.plankCanvas, 0, 0, SIZE, SIZE);
  } else {
    // Diagonal pencil-sweep reveal of the irregular wooden plank
    const revealT = Math.min(1, boardT / 0.42);
    ctx.save();
    ctx.beginPath();
    const diag = SIZE * 2.15 * revealT;
    ctx.moveTo(0, 0);
    ctx.lineTo(diag, 0);
    ctx.lineTo(0, diag);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(cache.plankCanvas, 0, 0, SIZE, SIZE);
    ctx.restore();

    if (revealT < 1) {
      // Sweeping golden-amber colored pencil tip along the reveal diagonal
      const sweep = (Math.sin(revealT * Math.PI * 6) + 1) * 0.5;
      const span = Math.min(SIZE - 60, diag);
      const px = 30 + sweep * (span - 40);
      const py = Math.max(30, diag - px);
      boardPencilTip = { x: Math.min(SIZE - 35, px), y: Math.min(SIZE - 35, py) };
    }
  }

  // Grid + Star points + Labels
  const gridTip = drawAnimatedGrid(ctx, boardT);
  if (!boardPencilTip && gridTip) boardPencilTip = gridTip;

  // Stones (cached sprites for settled stones; live colored-pencil animation for newly placed stones)
  let activeStoneAnim: { tip: Vec2; color: GomokuPlayer } | null = null;
  const lastIdx = state.history.length - 1;
  let lastStoneProgress = 1;

  for (let idx = 0; idx < state.history.length; idx++) {
    const h = state.history[idx];
    const cx = PAD + h.x * CELL;
    const cy = PAD + h.y * CELL;
    const p = !reduced && h.t !== undefined ? Math.max(0, Math.min(1, (now - h.t) / STONE_ANIM_MS)) : 1;
    if (idx === lastIdx) lastStoneProgress = p;

    if (p >= 1) {
      const sprite = (h.c === 1 ? cache.blackStones : cache.whiteStones)[stoneVariantIndex(h.x, h.y)];
      ctx.drawImage(sprite, cx - 23, cy - 23, 46, 46);
    } else {
      const seed = 500 + stoneVariantIndex(h.x, h.y) * 97 + h.c * 31;
      const tip = renderColoredPencilStone(ctx, cx, cy, h.c, seed, p, cache.grainPattern);
      if (tip) activeStoneAnim = { tip, color: h.c };
    }
  }

  // Last move marker (hand-drawn inner ring + dot once stone finishes sketching)
  if (lastIdx >= 0 && lastStoneProgress > 0.82) {
    const last = state.history[lastIdx];
    const cx = PAD + last.x * CELL;
    const cy = PAD + last.y * CELL;
    const markColor = last.c === 1 ? '#ffd97d' : '#e65072';
    const loop = buildOrganicCircle(cx, cy, 6.4, 1200 + lastIdx * 7, 0.45);
    ctx.save();
    ctx.globalAlpha = Math.min(1, (lastStoneProgress - 0.82) / 0.18);
    ctx.strokeStyle = markColor;
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    strokePolylineProgress(ctx, loop, 1);
    ctx.fillStyle = markColor;
    ctx.beginPath();
    ctx.arc(cx, cy, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Winning line animation (circled winning stones + bold coral colored-pencil slash)
  let winPencilTip: Vec2 | null = null;
  if (state.winLine && state.winLine.length > 0) {
    const winT =
      !reduced && state.winAnimStart !== undefined ? Math.max(0, Math.min(1, (now - state.winAnimStart) / WIN_ANIM_MS)) : 1;

    ctx.save();
    // Circle each winning stone in sequence (0 .. 0.55)
    for (let i = 0; i < state.winLine.length; i++) {
      const pt = state.winLine[i];
      const start = (i / state.winLine.length) * 0.4;
      const lt = winT >= 1 ? 1 : Math.max(0, Math.min(1, (winT - start) / 0.22));
      if (lt <= 0) continue;
      const loop = buildOrganicCircle(PAD + pt.x * CELL, PAD + pt.y * CELL, 19.5, 2200 + i * 31, 0.75);
      ctx.strokeStyle = '#e65072';
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      const tip = strokePolylineProgress(ctx, loop, lt);
      if (lt < 1 && tip) winPencilTip = tip;
    }

    // Bold slash across the five-in-a-row (0.32 .. 1.0)
    if (winT > 0.32) {
      const slashT = winT >= 1 ? 1 : Math.min(1, (winT - 0.32) / 0.68);
      const first = state.winLine[0];
      const last = state.winLine[state.winLine.length - 1];
      const tip = drawPencilLine(
        ctx,
        PAD + first.x * CELL,
        PAD + first.y * CELL,
        PAD + last.x * CELL,
        PAD + last.y * CELL,
        {
          color: '#e65072',
          dryColor: '#ffd97d',
          width: 5.5,
          seed: 3311,
          wobble: 1.5,
          progress: slashT,
          alpha: 0.92,
        },
      );
      if (slashT < 1 && tip) winPencilTip = tip;
    }
    ctx.restore();
  }

  // AI candidate visualization
  if (state.viz && state.thinkCandidates.length > 0 && !state.over) {
    const best = state.thinkCandidates[0];
    if (best && state.board[best.y] && state.board[best.y][best.x] === 0) {
      const cx = PAD + best.x * CELL;
      const cy = PAD + best.y * CELL;
      const p = reduced ? 1 : 1 + Math.sin(now / 280) * 0.09;
      const loop = buildOrganicCircle(cx, cy, 19 * p, 4100, 0.7);
      ctx.save();
      ctx.strokeStyle = '#f5b841';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      strokePolylineProgress(ctx, loop, 1);
      ctx.fillStyle = 'rgba(255, 219, 118, 0.24)';
      traceSmoothClosedPath(ctx, loop, 0, 0);
      ctx.fill();
      ctx.fillStyle = '#f5b841';
      ctx.beginPath();
      ctx.arc(cx - 13, cy - 13, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#203565';
      ctx.font = 'bold 11px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('1', cx - 13, cy - 13);
      ctx.restore();
    }
  }

  // Hint marker
  if (state.hint) {
    const p = reduced ? 1 : 1 + Math.sin(now / 150) * 0.11;
    const loop = buildOrganicCircle(PAD + state.hint.x * CELL, PAD + state.hint.y * CELL, 18.5 * p, 4300, 0.65);
    ctx.save();
    ctx.strokeStyle = '#22b58b';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.setLineDash([7, 5]);
    strokePolylineProgress(ctx, loop, 1);
    ctx.restore();
  }

  // God mode marker
  if (state.god && state.godMove && !state.over && state.board[state.godMove.y] && state.board[state.godMove.y][state.godMove.x] === 0) {
    const gx = PAD + state.godMove.x * CELL;
    const gy = PAD + state.godMove.y * CELL;
    const p = reduced ? 1 : 1 + Math.sin(now / 300) * 0.11;
    const loop = buildOrganicCircle(gx, gy, 21 * p, 4500, 0.75);
    ctx.save();
    ctx.strokeStyle = '#7257c4';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    strokePolylineProgress(ctx, loop, 1);
    ctx.fillStyle = 'rgba(114, 87, 196, 0.16)';
    traceSmoothClosedPath(ctx, loop, 0, 0);
    ctx.fill();
    ctx.fillStyle = '#7257c4';
    ctx.beginPath();
    ctx.arc(gx - 17, gy - 19, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('神', gx - 17, gy - 19);
    const bob = reduced ? 0 : Math.sin(now / 300) * 4;
    ctx.font = '28px "Segoe UI Emoji","Noto Color Emoji",serif';
    ctx.fillText('👇', gx, gy - 36 + bob);
    ctx.restore();
  }

  // Hover ghost (sketchy colored-pencil dashed ring + translucent stone)
  if (state.hover && !state.over && state.board[state.hover.y] && state.board[state.hover.y][state.hover.x] === 0) {
    const hx = PAD + state.hover.x * CELL;
    const hy = PAD + state.hover.y * CELL;
    const loop = buildOrganicCircle(hx, hy, 16.5, state.hover.x * 13 + state.hover.y * 29, 0.55);
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = state.turn === 1 ? '#1d2952' : '#ffffff';
    ctx.beginPath();
    ctx.arc(hx, hy, 14.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#406fe0';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.setLineDash([5, 4]);
    strokePolylineProgress(ctx, loop, 1);
    ctx.restore();
  }

  // Active animated colored-pencil nib (priority: win line > stone > board intro)
  if (winPencilTip) {
    drawColoredPencilNib(ctx, winPencilTip.x, winPencilTip.y, '#e65072', '#f3728f');
  } else if (activeStoneAnim) {
    const isBlack = activeStoneAnim.color === 1;
    drawColoredPencilNib(
      ctx,
      activeStoneAnim.tip.x,
      activeStoneAnim.tip.y,
      isBlack ? '#1d2952' : '#eef4ff',
      isBlack ? '#345299' : '#7ba6f2',
    );
  } else if (boardPencilTip) {
    drawColoredPencilNib(ctx, boardPencilTip.x, boardPencilTip.y, '#6b3e1b', '#e6a648');
  }
}

export function pxToCellGomoku(canvas: HTMLCanvasElement, e: { clientX: number; clientY: number }): { x: number; y: number } | null {
  const r = canvas.getBoundingClientRect();
  const sx = SIZE / r.width;
  const sy = SIZE / r.height;
  const px = (e.clientX - r.left) * sx - PAD;
  const py = (e.clientY - r.top) * sy - PAD;
  const x = Math.round(px / CELL);
  const y = Math.round(py / CELL);
  if (x < 0 || x >= BOARD_SIZE || y < 0 || y >= BOARD_SIZE) return null;
  const cx = PAD + x * CELL;
  const cy = PAD + y * CELL;
  if (Math.hypot(px - (cx - PAD), py - (cy - PAD)) > CELL * 0.45) return null;
  return { x, y };
}

/** Compute score bar percentage for UI */
export function gomokuScorePercent(board: GomokuBoard, human: GomokuPlayer): number {
  const v = evaluateBoard(board, human);
  return Math.max(5, Math.min(95, 50 + v / 600));
}
