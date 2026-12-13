import { buildOrganicCircle, createPencilGrainCanvas, drawPencilLine, makeRng, traceSmoothClosedPath } from './gomoku/sketch';

type Ctx = CanvasRenderingContext2D;
const papers = {
  wood: ['#fff0bc', '#ffd68b', '#ae633a'],
  mint: ['#b1efbc', '#51cc9d', '#196d61'],
  meadow: ['#f6fbdc', '#c8eabe', '#598e76'],
};

let texture: HTMLCanvasElement | undefined;
export function grain(ctx: Ctx, x: number, y: number, w: number, h: number) {
  const pattern = ctx.createPattern((texture ??= createPencilGrainCanvas()), 'repeat');
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(x, y, w, h);
  }
}

// Keep the paper and grid stable during pointer movement and animation.
export function paperLayer() {
  let cached: HTMLCanvasElement | undefined;
  let key = '';
  return (target: Ctx, w: number, h: number, theme: keyof typeof papers, grid?: (ctx: Ctx) => void, variant = 0) => {
    const ratio = target.getTransform().a;
    const next = [w, h, ratio, theme, variant].join('/');
    if (!cached || next !== key) {
      const sheet = document.createElement('canvas');
      sheet.width = Math.round(w * ratio);
      sheet.height = Math.round(h * ratio);
      const ctx = sheet.getContext('2d')!;
      ctx.scale(ratio, ratio);
      const [light, dark, edge] = papers[theme];
      const wash = ctx.createLinearGradient(0, 0, w * 0.6, h);
      wash.addColorStop(0, light);
      wash.addColorStop(1, dark);
      ctx.beginPath();
      ctx.roundRect(2, 2, w - 4, h - 6, 15);
      ctx.fillStyle = edge;
      ctx.fill();
      ctx.strokeStyle = edge;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.clip();
      ctx.fillStyle = wash;
      ctx.fillRect(3, 3, w - 6, h - 10);
      const random = makeRng(245);
      ctx.lineCap = 'round';
      for (let i = 0; i < (w * h) / 58; i++) {
        const x = random() * (w + 50) - 50,
          y = random() * (h + 30);
        ctx.strokeStyle = random() < 0.55 ? '#ffffff38' : edge + '16';
        ctx.lineWidth = 0.6 + random() * 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 16 + random() * 30, y - 12 - random() * 13);
        ctx.stroke();
      }
      grain(ctx, 0, 0, w, h);
      ctx.beginPath();
      ctx.roundRect(7, 7, w - 14, h - 18, 11);
      ctx.strokeStyle = '#fff9';
      ctx.lineWidth = 2;
      ctx.stroke();
      grid?.(ctx);
      cached = sheet;
      key = next;
    }
    target.drawImage(cached, 0, 0, w, h);
  };
}

export function pencilGrid(ctx: Ctx, pad: number, step: number, count: number, width: number, color: string) {
  const end = pad + step * (count - 1);
  for (let i = 0; i < count; i++) {
    const p = pad + i * step;
    const opts = { width: width * (i === 0 || i === count - 1 ? 1.8 : 1), color, wobble: width * 0.6 };
    drawPencilLine(ctx, pad, p, end, p, { ...opts, seed: i + 37 });
    drawPencilLine(ctx, p, pad, p, end, { ...opts, seed: i + 86 });
  }
}

const stones = new Map<number, HTMLCanvasElement>();
export function pencilStone(color: number) {
  const existing = stones.get(color);
  if (existing) return existing;
  const c = document.createElement('canvas');
  c.width = c.height = 144;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);
  const black = color === 1;
  const outline = buildOrganicCircle(36, 35, 29, 123 + color, 1.3);
  traceSmoothClosedPath(ctx, outline, 0, 2.5);
  ctx.fillStyle = '#20345155';
  ctx.fill();
  traceSmoothClosedPath(ctx, outline);
  ctx.fillStyle = black ? '#283058' : '#fffaf0';
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = black ? '#191e43' : '#505880';
  ctx.stroke();
  ctx.clip();
  const rng = makeRng(77 + color);
  for (let i = 0; i < 280; i++) {
    const x = rng() * 90 - 20,
      y = rng() * 90;
    ctx.strokeStyle = black ? '#b0baff39' : '#9194bf40';
    ctx.lineWidth = 0.5 + rng() * 1.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 16, y - 9 - rng() * 6);
    ctx.stroke();
  }
  grain(ctx, 0, 0, 72, 72);
  ctx.beginPath();
  ctx.arc(36, 35, 22, 3.72, 4.35);
  ctx.lineCap = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffffffaa';
  ctx.stroke();
  stones.set(color, c);
  return c;
}
