/* ────────────────────────────────────────────────────────────
 *  sketch.ts — Procedural thick colored-pencil & irregular wood
 *  rendering helpers for Gomoku.
 * ──────────────────────────────────────────────────────────── */

export interface Vec2 {
  x: number;
  y: number;
}

/** Deterministic PRNG (mulberry32) so hand-drawn strokes stay stable frame-to-frame. */
export function makeRng(seed: number): () => number {
  let s = seed | 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Build a tileable colored-pencil paper-tooth grain pattern. */
export function createPencilGrainCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const rng = makeRng(20261213);
  for (let i = 0; i < 650; i++) {
    const x = rng() * 96;
    const y = rng() * 96;
    const w = 1 + rng() * 2.2;
    const h = 0.8 + rng() * 1.4;
    ctx.fillStyle = rng() > 0.45 ? `rgba(255,252,242,${0.08 + rng() * 0.16})` : `rgba(120,76,28,${0.04 + rng() * 0.09})`;
    ctx.fillRect(x, y, w, h);
  }
  return c;
}

/** Build an irregular hand-cut wooden plank polygon enclosing the 15x15 grid. */
export function buildIrregularPlank(size: number, pad: number): Vec2[] {
  const rng = makeRng(88421);
  // Keep inner safe area comfortably outside stones & coordinate labels ([38..622]),
  // while giving bold, organic hand-cut slab variation around [10..648].
  const minBound = pad - 42; // ~16
  const maxBound = size - pad + 38; // ~640
  const span = maxBound - minBound;
  const stepsPerEdge = 20;
  const pts: Vec2[] = [];

  const edgeWave = (u: number, phase: number, amp: number): number =>
    Math.sin(u * Math.PI * 1.8 + phase) * amp +
    Math.sin(u * Math.PI * 4.3 + phase * 1.4) * (amp * 0.45) +
    (rng() - 0.5) * 2.1;

  // Top edge (left -> right) with organic arch + hand-carved corner bevels + notch
  for (let i = 0; i <= stepsPerEdge; i++) {
    const u = i / stepsPerEdge;
    const cornerDip = (u < 0.1 ? (0.1 - u) * 90 : 0) + (u > 0.9 ? (u - 0.9) * 80 : 0);
    const notch = Math.exp(-(((u - 0.68) / 0.04) ** 2)) * 6.0;
    const tilt = (0.5 - u) * 5;
    pts.push({
      x: minBound + u * span,
      y: minBound + edgeWave(u, 0.3, 5.2) + cornerDip + notch + tilt,
    });
  }

  // Right edge (top -> bottom)
  for (let i = 1; i <= stepsPerEdge; i++) {
    const u = i / stepsPerEdge;
    const cornerDip = (u < 0.1 ? (0.1 - u) * 70 : 0) + (u > 0.9 ? (u - 0.9) * 85 : 0);
    const notch = Math.exp(-(((u - 0.34) / 0.045) ** 2)) * 5.8;
    const bulge = Math.sin(u * Math.PI) * 5;
    pts.push({
      x: maxBound + edgeWave(u, 1.9, 4.8) - cornerDip - notch + bulge,
      y: minBound + u * span,
    });
  }

  // Bottom edge (right -> left)
  for (let i = 1; i <= stepsPerEdge; i++) {
    const u = i / stepsPerEdge;
    const xU = 1 - u;
    const cornerDip = (u < 0.08 ? (0.08 - u) * 60 : 0) + (u > 0.92 ? (u - 0.92) * 55 : 0);
    const notch = Math.exp(-(((xU - 0.27) / 0.045) ** 2)) * 4.5;
    const bow = Math.sin(u * Math.PI) * 3.5;
    pts.push({
      x: minBound + xU * span,
      y: maxBound - 3 + edgeWave(u, 3.1, 3.8) - cornerDip - notch + bow,
    });
  }

  // Left edge (bottom -> top)
  for (let i = 1; i < stepsPerEdge; i++) {
    const u = i / stepsPerEdge;
    const yU = 1 - u;
    const cornerDip = (u < 0.1 ? (0.1 - u) * 75 : 0) + (u > 0.9 ? (u - 0.9) * 90 : 0);
    const notch = Math.exp(-(((yU - 0.61) / 0.045) ** 2)) * 5.5;
    const curve = Math.sin(u * Math.PI) * -4.2;
    pts.push({
      x: minBound - 1 + edgeWave(u, 4.7, 4.8) + cornerDip + notch + curve,
      y: minBound + yU * span,
    });
  }

  return pts;
}

/** Trace a smooth closed spline through polygon vertices. */
export function traceSmoothClosedPath(ctx: CanvasRenderingContext2D, pts: ReadonlyArray<Vec2>, ox = 0, oy = 0): void {
  const n = pts.length;
  if (n < 3) return;
  ctx.beginPath();
  const last = pts[n - 1];
  const first = pts[0];
  ctx.moveTo((last.x + first.x) * 0.5 + ox, (last.y + first.y) * 0.5 + oy);
  for (let i = 0; i < n; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const mx = (curr.x + next.x) * 0.5 + ox;
    const my = (curr.y + next.y) * 0.5 + oy;
    ctx.quadraticCurveTo(curr.x + ox, curr.y + oy, mx, my);
  }
  ctx.closePath();
}

/** Stroke an open polyline up to normalized progress t in [0, 1], returning the active tip. */
export function strokePolylineProgress(
  ctx: CanvasRenderingContext2D,
  pts: ReadonlyArray<Vec2>,
  t: number,
): Vec2 | null {
  if (pts.length < 2 || t <= 0) return null;
  const clamped = Math.min(1, t);
  const totalSegs = pts.length - 1;
  const target = clamped * totalSegs;
  const whole = Math.floor(target);
  const frac = target - whole;

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i <= Math.min(whole, totalSegs); i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  let tip: Vec2 = pts[Math.min(whole, totalSegs)];
  if (whole < totalSegs && frac > 0) {
    const a = pts[whole];
    const b = pts[whole + 1];
    tip = { x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac };
    ctx.lineTo(tip.x, tip.y);
  }
  ctx.stroke();
  return tip;
}

export interface PencilLineOpts {
  color: string;
  width: number;
  seed: number;
  wobble?: number;
  progress?: number;
  alpha?: number;
  dryColor?: string;
}

/** Draw a thick colored-pencil line with organic hand wobble & dry-tooth secondary pass. */
export function drawPencilLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  opts: PencilLineOpts,
): Vec2 | null {
  const t = opts.progress ?? 1;
  if (t <= 0) return null;
  const rng = makeRng(opts.seed);
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(4, Math.min(28, Math.round(dist / 22)));
  const wobble = opts.wobble ?? 1.2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const nx = dist > 0 ? -dy / dist : 0;
  const ny = dist > 0 ? dx / dist : 0;

  const pts: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const envelope = Math.sin(u * Math.PI); // anchor endpoints cleanly
    const off = (rng() - 0.5) * 2 * wobble * (0.35 + 0.65 * envelope);
    pts.push({
      x: x1 + dx * u + nx * off,
      y: y1 + dy * u + ny * off,
    });
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = opts.alpha ?? 0.88;
  ctx.strokeStyle = opts.color;
  ctx.lineWidth = opts.width;
  const tip = strokePolylineProgress(ctx, pts, t);

  // Secondary offset dry-pencil tooth pass
  ctx.globalAlpha = (opts.alpha ?? 0.88) * 0.42;
  ctx.strokeStyle = opts.dryColor ?? opts.color;
  ctx.lineWidth = Math.max(1, opts.width * 0.56);
  ctx.setLineDash([6, 2.5, 11, 3]);
  const shifted = pts.map((p, idx) => ({
    x: p.x + nx * (idx % 2 === 0 ? 0.7 : -0.5),
    y: p.y + ny * (idx % 2 === 0 ? 0.7 : -0.5),
  }));
  strokePolylineProgress(ctx, shifted, t);
  ctx.restore();

  return tip;
}

/** Generate an organic closed circle polyline for hand-drawn stones and loops. */
export function buildOrganicCircle(cx: number, cy: number, r: number, seed: number, wobble = 0.85): Vec2[] {
  const rng = makeRng(seed);
  const p1 = rng() * Math.PI * 2;
  const p2 = rng() * Math.PI * 2;
  const steps = 26;
  const pts: Vec2[] = [];
  const startAngle = -Math.PI * 0.75 + (rng() - 0.5) * 0.5;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    // Slight overdraw past 2*PI like a natural pencil loop
    const a = startAngle + u * Math.PI * 2.06;
    const dr =
      Math.sin(a * 2 + p1) * (wobble * 0.45) +
      Math.cos(a * 3 + p2) * (wobble * 0.35) +
      (rng() - 0.5) * (wobble * 0.3);
    pts.push({
      x: cx + Math.cos(a) * (r + dr),
      y: cy + Math.sin(a) * (r + dr),
    });
  }
  return pts;
}

/** Generate back-and-forth diagonal colored-pencil scribble points inside a circle. */
export function buildCircleHatchPath(cx: number, cy: number, r: number, seed: number, spacing = 4.2): Vec2[] {
  const rng = makeRng(seed + 77);
  const angle = -0.62 + (rng() - 0.5) * 0.25; // ~ -35 deg
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const pts: Vec2[] = [];
  let dir = 1;

  for (let v = -r * 0.92; v <= r * 0.92; v += spacing) {
    const chord = Math.sqrt(Math.max(0, r * r - v * v)) * 0.98;
    const jitter = (rng() - 0.5) * 1.4;
    const uStart = -dir * (chord + jitter);
    const uEnd = dir * (chord + (rng() - 0.5) * 1.4);
    const uMid = (uStart + uEnd) * 0.5;
    const vMid = v + (rng() - 0.5) * 1.1;

    const toWorld = (u: number, vv: number): Vec2 => ({
      x: cx + u * cos - vv * sin,
      y: cy + u * sin + vv * cos,
    });

    pts.push(toWorld(uStart, v));
    pts.push(toWorld(uMid, vMid));
    pts.push(toWorld(uEnd, v));
    dir *= -1;
  }
  return pts;
}

/** Draw an animated tilted colored pencil nib at the active stroke tip. */
export function drawColoredPencilNib(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  leadColor: string,
  barrelColor: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.18, 1.18);
  ctx.rotate(-0.58);

  // Soft shadow under pencil tip
  ctx.fillStyle = 'rgba(32, 53, 101, 0.16)';
  ctx.beginPath();
  ctx.ellipse(3, 2, 5, 2.2, 0.3, 0, Math.PI * 2);
  ctx.fill();

  // Colored wax lead tip
  ctx.fillStyle = leadColor;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(5, -3.2);
  ctx.lineTo(5, 3.2);
  ctx.closePath();
  ctx.fill();

  // Shaved wood cone
  ctx.fillStyle = '#f6d6a2';
  ctx.strokeStyle = '#7c532d';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(5, -3.2);
  ctx.lineTo(14, -5.6);
  ctx.lineTo(14, 5.6);
  ctx.lineTo(5, 3.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Painted colored-pencil barrel
  ctx.fillStyle = barrelColor;
  ctx.strokeStyle = '#203565';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(14, -5.6, 26, 11.2, 2.5);
  ctx.fill();
  ctx.stroke();

  // Barrel wood stripe highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.fillRect(15, -3.6, 24, 2.4);

  ctx.restore();
}
