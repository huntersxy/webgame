import { landscape, track } from './landscape';
import { grain, paperLayer } from '../pencil';
/* ────────────────────────────────────────────────────────────
 *  junqi/render.ts — 军棋棋盘与棋子渲染
 *
 *  视觉：军绿纸面 + 双线枕木铁路 + 木板桥 + 长方形军牌棋子；
 *  支持视图翻转（执蓝时己方在下）、揭棋暗子背面（星徽）、
 *  摆阵高亮、上一步轨迹箭头、走子滑动动画。
 * ──────────────────────────────────────────────────────────── */

import { ADJ, COLS, ROWS, idx, rowOf, colOf, isCamp, isHQ, HQS, ownHalf, type Board, type Piece, type Side, type PType } from './rules';

const X0 = 70;
const Y0 = 44;
const SX = 110;
const SY = 52;
const RIVER = 60;
export const JQ_W = 580;
export const JQ_H = 730;

export const px = (c: number): number => X0 + c * SX;
export const py = (r: number): number => Y0 + r * SY + (r >= 6 ? RIVER : 0);

/** 视图翻转：行 11-r 镜像，列不变 */
export const mirrorNode = (i: number): number => idx(11 - rowOf(i), colOf(i));

export interface JunqiRenderState {
  board: Board;
  sel: number | null;
  targets: number[];
  lastMove: { from: number; to: number } | null;
  over: boolean;
  /** 执蓝 / 摆阵时翻转视图 */
  flipView: boolean;
  hintMove: { from: number; to: number } | null;
  /** 摆阵阶段 */
  setup: boolean;
  setupSide: Side;
  hand: PType | null;
  /** 观察者：人机模式=人类玩家；AI互搏=null（旁观者只见已翻明之子） */
  viewer: Side | null;
  /** 走子动画：piece 从 from 向 to 滑动，t ∈ [0,1] */
  anim: { piece: Piece; from: number; to: number; t: number } | null;
}

/** 该子对观察者是否背面朝上（揭棋：己方全明，对方暗置） */
function faceDown(p: Piece, viewer: Side | null): boolean {
  if (!p.hidden) return false;
  return viewer === null || p.side !== viewer;
}

function dnode(i: number, flipView: boolean): { x: number; y: number } {
  const d = flipView ? mirrorNode(i) : i;
  return { x: px(colOf(d)), y: py(rowOf(d)) };
}

/** 军牌尺寸 */
const TW = 48;
const TH = 32;

function fiveStar(ctx: CanvasRenderingContext2D, x: number, y: number, R: number): void {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const ang = -Math.PI / 2 + (k * Math.PI) / 5;
    const rad = k % 2 === 0 ? R : R * 0.42;
    const sx = x + Math.cos(ang) * rad;
    const sy = y + Math.sin(ang) * rad;
    if (k === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
}

const paper = paperLayer();

function drawMap(ctx: CanvasRenderingContext2D, flipView: boolean): void {
  landscape(ctx, JQ_W, (py(5) + py(6)) / 2, [px(0), px(2), px(4)]);

  // 连线：公路与铁路共用规则中的邻接表
  const drawn = new Set<string>();
  const edges: Array<{ a: { x: number; y: number }; b: { x: number; y: number }; rail: boolean }> = [];
  for (let i = 0; i < ROWS * COLS; i++) {
    for (const e of ADJ[i]) {
      const key = i < e.to ? `${i}-${e.to}` : `${e.to}-${i}`;
      if (drawn.has(key)) continue;
      drawn.add(key);
      const a = dnode(i, flipView);
      const b = dnode(e.to, flipView);
      edges.push({ a, b, rail: e.rail });
    }
  }
  // 先公路后铁路，保证铁路压在公路上
  for (const e of edges) if (!e.rail) track(ctx, e.a, e.b, false);
  for (const e of edges) if (e.rail) track(ctx, e.a, e.b, true);

  // 节点：普通点 / 行营圆 / 大本营方
  for (let i = 0; i < ROWS * COLS; i++) {
    const { x, y } = dnode(i, flipView);
    if (isCamp(i)) {
      ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2);
      ctx.fillStyle = '#fffbe7'; ctx.fill();
      ctx.strokeStyle = '#478969'; ctx.lineWidth = 1.5;
      ctx.lineWidth = 2.5; ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2);
      ctx.strokeStyle = '#aecb8e'; ctx.lineWidth = 1.5; ctx.stroke();
    } else if (isHQ(i)) {
      ctx.beginPath();
      ctx.roundRect(x - 18, y - 18, 36, 36, 7);
      ctx.fillStyle = '#ffe49b'; ctx.fill();
      ctx.strokeStyle = '#b47839'; ctx.lineWidth = 1.6; ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(x, y, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = '#42675b'; ctx.fill();
      ctx.strokeStyle = '#fffbe6'; ctx.lineWidth = 1.6; ctx.stroke();
    }
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '11px Kuaile, system-ui';
  ctx.fillStyle = '#82572d';
  for (const s of ['b', 'r'] as const) {
    for (const h of HQS[s]) {
      const { x, y } = dnode(h, flipView);
      ctx.fillText('大本营', x, y + (y < JQ_H / 2 ? -26 : 26));
    }
  }

}

export function renderJunqi(canvas: HTMLCanvasElement, st: JunqiRenderState): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, JQ_W, JQ_H);

  paper(ctx, JQ_W, JQ_H, 'meadow', layer => drawMap(layer, st.flipView), Number(st.flipView));
  ctx.lineCap = 'round';

  // 摆阵阶段：己方半场空位虚线圈
  if (st.setup) {
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.4;
    for (let i = 0; i < ROWS * COLS; i++) {
      if (!ownHalf(i, st.setupSide) || isCamp(i) || st.board[i]) continue;
      const { x, y } = dnode(i, st.flipView);
      ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2);
      ctx.strokeStyle = st.hand ? 'rgba(14,159,133,.55)' : 'rgba(124,139,131,.4)';
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // 行营禁放
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = 'rgba(217,72,59,.4)';
    for (let i = 0; i < ROWS * COLS; i++) {
      if (!ownHalf(i, st.setupSide) || !isCamp(i)) continue;
      const { x, y } = dnode(i, st.flipView);
      ctx.beginPath(); ctx.moveTo(x - 10, y - 10); ctx.lineTo(x + 10, y + 10);
      ctx.moveTo(x + 10, y - 10); ctx.lineTo(x - 10, y + 10);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // 上一步：轨迹箭头（from → to）
  if (st.lastMove) {
    const a = dnode(st.lastMove.from, st.flipView);
    const b = dnode(st.lastMove.to, st.flipView);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    // 控制点垂直偏移，弧线绕开棋子
    const mx = (a.x + b.x) / 2 + (-dy / len) * 14;
    const my = (a.y + b.y) / 2 + (dx / len) * 14;
    ctx.strokeStyle = 'rgba(14,159,133,.5)';
    ctx.lineWidth = 2;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mx, my, b.x, b.y);
    ctx.stroke();
    // 箭头
    const endAng = Math.atan2(b.y - my, b.x - mx);
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - Math.cos(endAng - 0.5) * 9, b.y - Math.sin(endAng - 0.5) * 9);
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x - Math.cos(endAng + 0.5) * 9, b.y - Math.sin(endAng + 0.5) * 9);
    ctx.stroke();
    // 起点圈
    ctx.beginPath();
    ctx.arc(a.x, a.y, 10, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 求一着提示
  if (st.hintMove) {
    ctx.strokeStyle = 'rgba(214,158,46,.85)';
    ctx.lineWidth = 3;
    for (const n of [st.hintMove.from, st.hintMove.to]) {
      const { x, y } = dnode(n, st.flipView);
      ctx.beginPath(); ctx.arc(x, y, 27, 0, Math.PI * 2);
      ctx.setLineDash([6, 4]); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  // 合法落点提示
  if (st.sel !== null) {
    for (const t of st.targets) {
      const { x, y } = dnode(t, st.flipView);
      if (st.board[t]) {
        ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(217,72,59,.8)';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(14,159,133,.55)';
        ctx.fill();
      }
    }
    const { x, y } = dnode(st.sel, st.flipView);
    ctx.beginPath(); ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.strokeStyle = '#0e9f85';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // 棋子（军牌）
  for (let i = 0; i < ROWS * COLS; i++) {
    const p = st.board[i];
    if (!p) continue;
    if (st.anim && i === st.anim.from) continue; // 飞行中的棋子最后画
    drawTile(ctx, dnode(i, st.flipView), p, i === st.sel, faceDown(p, st.viewer));
  }
  // 飞行中的棋子（动画）：放大 + 深影，压在所有棋子之上
  if (st.anim) {
    const a = dnode(st.anim.from, st.flipView);
    const b = dnode(st.anim.to, st.flipView);
    const t = st.anim.t;
    const ease = 1 - (1 - t) ** 3;
    const x = a.x + (b.x - a.x) * ease;
    const y = a.y + (b.y - a.y) * ease - Math.sin(t * Math.PI) * 8; // 轻微跃起
    drawTile(ctx, { x, y }, st.anim.piece, false, faceDown(st.anim.piece, st.viewer), 1.08);
  }
}

/** 长方形军牌 */
function drawTile(
  ctx: CanvasRenderingContext2D, { x, y }: { x: number; y: number },
  p: Piece, selected: boolean, faceDown: boolean, scale = 1,
): void {
  const red = p.side === 'r';
  const w = TW * scale;
  const h = TH * scale;
  ctx.save();
  // 阴影
  ctx.shadowColor = 'rgba(28,43,51,.3)';
  ctx.shadowBlur = selected || scale > 1 ? 9 : 5;
  ctx.shadowOffsetY = scale > 1 ? 4 : 2.5;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, 7 * scale);
  ctx.fillStyle = faceDown ? (red ? '#f05750' : '#4276dc') : (red ? '#fff3df' : '#eff7ff');
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.clip();
  grain(ctx, x-w/2, y-h/2, w, h);
  ctx.restore();
  // 边框
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, 7 * scale);
  ctx.strokeStyle = red ? '#bd3937' : '#2955b5';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (faceDown) {
    // 暗子背面：内圈虚线 + 五角星徽
    ctx.beginPath();
    ctx.roundRect(x - w / 2 + 4.5, y - h / 2 + 4.5, w - 9, h - 9, 5);
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = '#ffec96';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.setLineDash([]);
    fiveStar(ctx, x, y, 10.5);
    ctx.fillStyle = red ? '#ffe675' : '#ffe675';
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.roundRect(x - w / 2 + 3.5, y - h / 2 + 3.5, w - 7, h - 7, 5);
    ctx.strokeStyle = red ? 'rgba(217,72,59,.3)' : 'rgba(59,130,196,.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = red ? '#b52f32' : '#2149a1';
    ctx.font = `bold ${Math.round(17 * scale)}px Kuaile,"PingFang SC","Microsoft YaHei",system-ui`;
    ctx.fillText(p.type, x, y + 1);
  }
  if (selected) {
    ctx.beginPath();
    ctx.roundRect(x - w / 2 - 4, y - h / 2 - 4, w + 8, h + 8, 9);
    ctx.strokeStyle = '#0e9f85';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}

/** 像素 → 节点（27px 容差） */
export function pxToNode(canvas: HTMLCanvasElement, cx: number, cy: number, flipView = false): number | null {
  const rect = canvas.getBoundingClientRect();
  const x = ((cx - rect.left) / rect.width) * JQ_W;
  const y = ((cy - rect.top) / rect.height) * JQ_H;
  let best = -1;
  let bd = 27;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const d = Math.hypot(x - px(c), y - py(r));
      if (d < bd) { bd = d; best = idx(r, c); }
    }
  }
  if (best < 0) return null;
  return flipView ? mirrorNode(best) : best;
}
