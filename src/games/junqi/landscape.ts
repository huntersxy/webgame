import { drawPencilLine, makeRng } from '../gomoku/sketch';
import { grain } from '../pencil';

type Ctx = CanvasRenderingContext2D;
type Point = { x: number; y: number };

export function track(ctx: Ctx, a: Point, b: Point, rail: boolean) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(Math.atan2(dy, dx));
  if (rail) {
    const count = Math.round(length / 10);
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5) * length) / count;
      ctx.fillStyle = '#986141';
      ctx.fillRect(x - 2, -6, 4, 12);
      ctx.fillStyle = '#edb772';
      ctx.fillRect(x - 1, -5, 2, 10);
    }
    for (const y of [-3, 3]) {
      ctx.fillStyle = '#354861';
      ctx.fillRect(0, y - 1.35, length, 2.7);
    }
  } else {
    const seed = a.x + b.y;
    drawPencilLine(ctx, 0, 0, length, 0, { color: '#fffce0', width: 6, seed, wobble: 1 });
    drawPencilLine(ctx, 0, 0, length, 0, { color: '#598874', width: 2.3, seed, wobble: 1 });
  }
  ctx.restore();
}

function ridge(ctx: Ctx, x: number, y: number, scale: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  function shape(path: string, fill: string, outline?: string) {
    const p = new Path2D(path);
    ctx.fillStyle = fill;
    ctx.fill(p);
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.5;
      ctx.stroke(p);
    }
  }
  shape(
    'M-60 12 L-34 -19 Q-31 -22 -28 -18 L-15 -7 L-2 -28 Q2 -34 6 -27 L22 -5 L33 -15 Q36 -18 40 -13 L60 12 Q17 20 -60 12Z',
    '#8ac9ae',
    '#387c79',
  );
  shape('M-31 -19 L-13 0 L-25 8 L-20 0 Z M2 -29 L30 13 L3 11 L10 4 L-1 -6 L6 -10 Z M36 -14 L57 11 L42 9 L44 4 Z', '#4e998e');
  shape('M-12 -13 L-1 -29 Q2 -32 5 -27 L16 -11 L6 -15 L1 -10 L-4 -16 Z', '#fffde9');
  shape('M-60 12 Q-25 3 0 10 Q32 3 60 12 Q21 22 -60 12Z', '#aaca68');
  for (const [tx, ty, h] of [
    [-52, 14, 22],
    [-40, 12, 29],
    [-28, 14, 18],
    [38, 14, 21],
    [49, 12, 30],
    [58, 14, 17],
  ]) {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(h / 24, h / 24);
    ctx.fillStyle = '#85533d';
    ctx.fillRect(-1.5, -5, 3, 7);
    shape('M0 -24 L-7 -13 H-4 L-10 -4 Q0 -1 10 -4 L4 -13 H7Z', '#369569', '#235e54');
    shape('M0 -22 L-5 -13 H-2 L-7 -5 L0 -6Z', '#92d46f');
    ctx.restore();
  }
  ctx.restore();
}

export function landscape(ctx: Ctx, width: number, mid: number, bridges: number[]) {
  ctx.save();
  ctx.translate(0, mid);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const river = new Path2D(
    'M0 -26 C90 -55 141 -12 206 -22 S302 -45 375 -26 S490 -44 580 -31 V28 C506 14 452 51 380 32 S279 22 211 34 S80 13 0 33Z',
  );
  for (const [color, w] of [
    ['#8dbd75', 13],
    ['#ffe4a3', 9],
    ['#fff9da', 4],
  ] as const) {
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.stroke(river);
  }
  const water = ctx.createLinearGradient(0, -35, 0, 35);
  water.addColorStop(0, '#94e6eb');
  water.addColorStop(0.55, '#50b7e7');
  water.addColorStop(1, '#94e7ec');
  ctx.fillStyle = water;
  ctx.fill(river);
  ctx.save();
  ctx.clip(river);
  const rng = makeRng(375);
  for (let i = 0; i < 105; i++) {
    const x = rng() * width,
      y = rng() * 76 - 38;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 7, y + 4, x + 15 + rng() * 12, y - 1);
    ctx.strokeStyle = i % 3 ? '#ffffff99' : '#338dc966';
    ctx.lineWidth = 1 + rng() * 1.6;
    ctx.stroke();
  }
  ctx.restore();
  ridge(ctx, 177, -4, 1.05);
  ridge(ctx, 404, -5, 0.94);
  grain(ctx, 0, -34, width, 68);
  for (const x of bridges) {
    ctx.fillStyle = '#386b8055';
    ctx.fillRect(x - 14, -39, 33, 82);
    for (let j = 0; j < 9; j++) {
      const y = -40 + j * 9;
      ctx.beginPath();
      ctx.roundRect(x - 16, y, 32, 9, 2);
      ctx.fillStyle = j % 2 ? '#ffda8b' : '#f6bd6b';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#965637';
      ctx.stroke();
    }
    for (const side of [-13, 13]) {
      ctx.fillStyle = '#935433';
      ctx.fillRect(x + side - 1.6, -40, 3.2, 81);
      for (const y of [-37, 37]) {
        ctx.beginPath();
        ctx.arc(x + side, y, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#ffe6a3';
        ctx.fill();
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}
