import * as T from 'three';
import type { DdzCard } from './game';
import tableUrl from './art/table.webp';

export const ranks: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A', 17: '2', 20: '小王', 30: '大王' };
export const suits = ['♠', '♥', '♣', '♦'];

function face({ code, suit }: DdzCard) {
  const canvas = document.createElement('canvas');
  canvas.width = 288;
  canvas.height = 416;
  const c = canvas.getContext('2d')!;
  const ink = suit === 1 || suit === 3 || code === 30 ? '#b92624' : '#22202a';
  const paper = c.createLinearGradient(0, 0, 150, 400);
  paper.addColorStop(0, '#fffef6');
  paper.addColorStop(0.62, '#fff5dd');
  paper.addColorStop(1, '#e7ca9d');
  c.shadowColor = '#231309ad';
  c.shadowBlur = 10;
  c.shadowOffsetY = 6;
  c.fillStyle = paper;
  c.strokeStyle = '#9b7958';
  c.lineWidth = 2;
  c.beginPath();
  c.roundRect(9, 6, 270, 394, 16);
  c.fill();
  c.shadowColor = 'transparent';
  c.stroke();
  c.fillStyle = ink;
  c.textAlign = 'center';
  for (let i = 0; i < 2; i++) {
    c.font = 'bold 75px Georgia, serif';
    c.fillText(suit < 0 ? (code === 30 ? '大' : '小') : (ranks[code] ?? String(code)), 48, 76, 67);
    c.font = '62px Georgia, serif';
    c.fillText(suits[suit] ?? '王', 48, 139, 62);
    c.translate(288, 406);
    c.rotate(Math.PI);
  }
  c.font = '158px Georgia, serif';
  c.fillText(suits[suit] ?? '♛', 144, 250, 150);
  c.globalAlpha = 0.25;
  c.strokeStyle = ink;
  c.beginPath();
  c.ellipse(144, 202, 85, 114, 0, 0, Math.PI * 2);
  c.stroke();
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

type Piece = T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
const distance = 3000;
const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (n: number) => 1 - (1 - clamp(n)) ** 3;

function paperPlane() {
  const group = new T.Group();
  // 两翼和机身共用鼻尖与折线，翻滚时能看见纸背。
  for (const side of [-1, 1]) {
    const tip = [174, 0, 0],
      fold = [-86, 0, side * 13];
    for (const [end, color] of [
      [[-146, 38, side * 117], side > 0 ? 0xffeba9 : 0xfffaf0],
      [[-81, -52, 0], side > 0 ? 0xbe662a : 0xf4b95f],
    ] as const) {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute([...tip, ...fold, ...end], 3));
      const part = new T.Mesh(geometry, new T.MeshBasicMaterial({ color, side: T.DoubleSide, transparent: true }));
      part.renderOrder = 90;
      group.add(part);
    }
  }
  return group;
}

function contactShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  const fade = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, '#120800aa');
  fade.addColorStop(1, '#12080000');
  c.fillStyle = fade;
  c.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(canvas);
}

// 以视口高度 1000 为构图单位。根据深度反投影，保留倾斜、翻转时的透视。
export class TeaTable {
  private camera = new T.PerspectiveCamera((2 * Math.atan(500 / distance) * 180) / Math.PI, 1, 1, 8000);
  private world = new T.Scene();
  private gl?: T.WebGLRenderer;
  private flat?: CanvasRenderingContext2D;
  private ray = new T.Raycaster();
  private texture = new Map<DdzCard, T.Texture>();
  private plane = new T.PlaneGeometry();
  private table: Piece;
  private shadow: Piece;
  private jet = paperPlane();
  private hand: Piece[] = [];
  private pile: Piece[] = [];
  private width = 1600;
  private deal = 0;
  private launch = 0;
  private type = 0;

  private origins: { x: number; y: number; roll: number; size: number }[] = [];
  private frame = 0;
  private active = false;
  private rotated = false;
  private selected = new Set<number>();
  private lift: number[] = [];
  private gatherStart = 0;
  private previousX: (number | undefined)[] = [];
  private shake = 0;
  private carry: { startX: number; startY: number; x: number; y: number } | null = null;
  private carried = new Set<number>();
  private carryOffset = { x: 0, y: 0, lastX: 0, lastY: 0, blend: 0 };
  private loader = new T.TextureLoader();
  constructor(private canvas: HTMLCanvasElement) {
    this.camera.position.z = distance;
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true });
    if (context) {
      this.gl = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
    } else this.flat = canvas.getContext('2d')!;
    const load = (url: string) => {
      const map = this.loader.load(url, () => this.draw());
      map.colorSpace = T.SRGBColorSpace;
      return map;
    };
    this.table = this.piece(load(tableUrl), 0);
    this.table.geometry = new T.CircleGeometry(0.497, 160);
    this.shadow = this.piece(contactShadow(), 0.5);
    this.world.add(this.jet);
    new ResizeObserver(() => this.resize()).observe(canvas);
    canvas.addEventListener('webglcontextrestored', () => this.draw());
  }
  setActive(on: boolean) {
    this.active = on;
    if (on) this.resize();
    else {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
  }
  setRotated(on: boolean) {
    this.rotated = on;
    this.resize();
  }
  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h || !this.active) return;
    this.width = (1000 * w) / h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const ratio = Math.min(devicePixelRatio, 2, 2160 / w);
    if (this.gl) this.gl.setSize(Math.round(w * ratio), Math.round(h * ratio), false);
    else {
      this.canvas.width = w * ratio;
      this.canvas.height = h * ratio;
    }
    this.draw();
  }
  private piece(map: T.Texture, order: number) {
    const mesh = new T.Mesh(this.plane, new T.MeshBasicMaterial({ map, transparent: true, side: T.DoubleSide, depthWrite: false }));
    mesh.renderOrder = order;
    this.world.add(mesh);
    return mesh;
  }
  private clear(group: Piece[]) {
    for (const p of group) {
      this.world.remove(p);
      p.material.dispose();
    }
    group.length = 0;
  }
  private card(card: DdzCard, order: number) {
    let map = this.texture.get(card);
    if (!map) {
      map = face(card);
      this.texture.set(card, map);
    }
    return this.piece(map, order);
  }
  setHand(hand: DdzCard[], fresh = false) {
    // 牌理保持升序，渲染和拾取共用从左至右的降序索引。
    const cards = [...hand].reverse();
    this.gatherStart = fresh ? -500 : performance.now();
    this.previousX = cards.map((c) => {
      const mesh = this.hand.find((p) => p.material.map === this.texture.get(c));
      return mesh && mesh.position.x / (1 - mesh.position.z / distance);
    });
    if (fresh) {
      this.clear(this.pile);
      for (const t of this.texture.values()) t.dispose();
      this.texture.clear();
      this.deal = performance.now();
    }
    this.carry = null;
    this.carried.clear();
    this.carryOffset = { x: 0, y: 0, lastX: 0, lastY: 0, blend: 0 };
    this.clear(this.hand);
    this.hand = cards.map((c, i) => this.card(c, i + 35));
    this.lift = cards.map(() => 0);
    this.select(new Set());
  }
  select(indices: Set<number>) {
    this.selected = new Set([...indices].map((index) => this.hand.length - 1 - index));
    this.draw();
  }
  private pointerToUnit(x: number, y: number) {
    const rect = this.canvas.getBoundingClientRect();
    if (!this.rotated) {
      return {
        u: (x - rect.left) / (rect.width || 1),
        v: (y - rect.top) / (rect.height || 1),
      };
    }
    // 虚拟横屏将牌桌顺时针旋转 90°：把屏幕坐标逆映射回未旋转画布的 [0,1] 区间。
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const w = rect.height || 1;
    const h = rect.width || 1;
    return {
      u: 0.5 + (y - cy) / w,
      v: 0.5 - (x - cx) / h,
    };
  }
  private toScene(x: number, y: number) {
    const { u, v } = this.pointerToUnit(x, y);
    return {
      x: (u - 0.5) * this.width,
      y: v * 1000,
    };
  }
  beginCarry(_index: number, x: number, y: number) {
    const pt = this.toScene(x, y);
    this.carry = { startX: pt.x, startY: pt.y, x: pt.x, y: pt.y };
    this.carried = new Set(this.selected);
    this.carryOffset = { x: 0, y: 0, lastX: pt.x, lastY: pt.y, blend: 0 };
    this.draw();
  }
  moveCarry(x: number, y: number) {
    if (!this.carry) return;
    const pt = this.toScene(x, y);
    this.carry.x = pt.x;
    this.carry.y = pt.y;
    this.draw();
  }
  dropReady() {
    if (!this.carry) return false;
    return this.carry.startY - this.carry.y > 75 || this.carry.y < 640;
  }
  endCarry() {
    if (!this.carry) return;
    this.carry = null;
    this.draw();
  }
  show(seat: number, played: DdzCard[], type: number) {
    const cards = [...played].reverse();
    if (cards.length || seat === -1) {
      this.clear(this.pile);
      this.origins = cards.map((c) => {
        const p = this.hand.find((h) => h.material.map === this.texture.get(c));
        if (!p) return { x: (seat === 1 ? 1 : -1) * this.width * 0.27, y: 385, roll: (seat === 1 ? -1 : 1) * 0.65, size: 55 };
        const k = 1 - p.position.z / distance;
        return { x: p.position.x / k, y: 500 - p.position.y / k, roll: p.rotation.z, size: p.scale.x / k };
      });
      this.pile = cards.map((c, i) => this.card(c, i + 1));
      this.type = type;
      this.launch = performance.now();
    } else if (!seat) this.shake = performance.now();
    this.draw();
  }
  pick(x: number, y: number) {
    const { u, v } = this.pointerToUnit(x, y);
    this.ray.setFromCamera(new T.Vector2(u * 2 - 1, 1 - v * 2), this.camera);
    const hits = this.ray.intersectObjects(this.hand, false);
    if (!hits.length) return -1;
    return this.hand.length - 1 - Math.max(...hits.map((hit) => hit.object.renderOrder - 35));
  }
  // 特写沿用刚打出的实体牌纹理，避免把同点数的花色换掉。
  closeup(container: HTMLElement) {
    container.replaceChildren();
    this.pile.forEach((p, i) => {
      const face = p.material.map!.image as HTMLCanvasElement;
      const copy = face.cloneNode() as HTMLCanvasElement;
      copy.getContext('2d')!.drawImage(face, 0, 0);
      const d = i - (this.pile.length - 1) / 2;
      copy.style.setProperty('--x', `${d * Math.min(8, 78 / this.pile.length)}vw`);
      copy.style.setProperty('--r', `${d * 1.4}deg`);
      copy.style.setProperty('--delay', `${i * 16}ms`);
      container.append(copy);
    });
  }
  private place(p: Piece, x: number, y: number, z: number, w: number, h: number, tilt = 0, roll = 0, flip = 0) {
    const k = 1 - z / distance;
    p.position.set(x * k, (500 - y) * k, z);
    p.scale.set(w * k, h * k, 1);
    p.rotation.set(tilt, flip, roll, 'ZXY');
  }
  private draw() {
    if (this.frame || !this.active) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.render();
    });
  }
  private render() {
    const now = performance.now(),
      w = this.width;
    // 下移牌桌与落牌区，避免桌面木沿遮挡角色手部、茶杯与道具。
    this.place(this.table, 0, 815, -400, w * 1.95, 2500, -1.267);
    const n = this.hand.length,
      step = Math.min(78, (w * 0.82 - 144) / Math.max(1, n - 1));
    const size = Math.min(203, step * 3.55);
    const gather = ease((now - this.gatherStart) / 320);
    const sway = Math.max(0, 1 - (now - this.shake) / 490);
    let moving = sway > 0 || gather < 1;
    if (this.carry) {
      const dx = this.carry.x - this.carry.startX;
      const dy = this.carry.y - this.carry.startY;
      const targetBlend = ease(clamp(-dy / 200));
      this.carryOffset.x = dx;
      this.carryOffset.y = dy;
      this.carryOffset.lastX = this.carry.x;
      this.carryOffset.lastY = this.carry.y;
      this.carryOffset.blend += (targetBlend - this.carryOffset.blend) * 0.42;
      if (Math.abs(targetBlend - this.carryOffset.blend) > 0.005) moving = true;
    } else if (
      this.carried.size &&
      (Math.abs(this.carryOffset.x) > 0.5 || Math.abs(this.carryOffset.y) > 0.5 || this.carryOffset.blend > 0.005)
    ) {
      this.carryOffset.x *= 0.68;
      this.carryOffset.y *= 0.68;
      this.carryOffset.blend *= 0.68;
      moving = true;
    } else if (this.carried.size) {
      this.carried.clear();
      this.carryOffset = { x: 0, y: 0, lastX: 0, lastY: 0, blend: 0 };
    }
    const picks = this.carried.size ? [...this.carried].sort((a, b) => a - b) : [];
    const pickRank = new Map(picks.map((idx, rank) => [idx, rank]));
    const readyToDrop = this.dropReady();
    this.hand.forEach((p, i) => {
      const d = i - (n - 1) / 2;
      const t = ease((now - this.deal - i * 24) / 440);
      const target = this.selected.has(i) ? 1 : 0;
      this.lift[i] += (target - this.lift[i]) * 0.34;
      const l = this.lift[i];
      if (t < 1 || Math.abs(l - target) > 0.005) moving = true;
      const center = T.MathUtils.lerp(this.previousX[i] ?? 0, d * step, gather);
      const a = center / Math.max(2280, w * 1.28);
      let x = (center + Math.sin(a) * l * 51) * t;
      let y = 746 + size * 0.7 + 770 * a * a - l * 48 + (1 - t) * 380 + 42 * Math.sin(sway * Math.PI);
      let z = 920 + i * 3;
      let cardSize = size;
      let tilt = -0.19;
      let roll = -a + (1 - t) * 1.5 + sway * 0.07;
      const rank = pickRank.get(i);
      if (rank !== undefined) {
        const blend = this.carryOffset.blend;
        const count = picks.length;
        const tightStep = Math.min(68, (w * (count > 10 ? 0.56 : 0.39) - 92) / Math.max(1, count - 1));
        const tightSize = Math.min(132, Math.max(116, tightStep * 3.45));
        const offset = rank - (count - 1) / 2;
        const bundleX = this.carryOffset.lastX + offset * tightStep;
        const bundleY = this.carryOffset.lastY;
        x = T.MathUtils.lerp(x + this.carryOffset.x, bundleX, blend);
        y = T.MathUtils.lerp(y + this.carryOffset.y, bundleY, blend);
        z = T.MathUtils.lerp(z, 1040 + i * 3, blend);
        cardSize = T.MathUtils.lerp(size, tightSize, blend);
        tilt = T.MathUtils.lerp(tilt, -0.46, blend);
        roll = T.MathUtils.lerp(roll, offset * 0.025, blend);
      }
      p.material.color.set(rank !== undefined && readyToDrop ? 0xfff3c4 : l > 0.5 ? 0xffe29a : 0xffffff);
      this.place(p, x, y, z, cardSize, cardSize * 1.45, tilt, roll, 1.6 * (1 - t));
    });
    const m = this.pile.length;
    const run = this.type === 8 || this.type === 9,
      plane = this.type >= 10 && this.type <= 12;
    const bomb = this.type === 4 || this.type === 5;
    const elapsed = now - this.launch;
    this.jet.visible = plane && m > 0 && elapsed < 1170;
    if (this.jet.visible) {
      const u = elapsed / 1170;
      this.jet.scale.setScalar(0.62);
      this.jet.position.set(w * (u - 0.5) * 0.99, 96 + 105 * Math.sin(2 * Math.PI * u), 900 + 500 * Math.sin(Math.PI * u));
      this.jet.rotation.set(0.88 + Math.PI * 2 * u, -0.22, 0.34 * Math.cos(2 * Math.PI * u), 'ZYX');
      moving = true;
    }
    const spacing = Math.min(68, (w * (m > 10 ? 0.56 : 0.39) - 92) / Math.max(1, m - 1));
    const landed = Math.min(116, spacing * 3.45);
    this.shadow.visible = m > 0;
    this.shadow.material.opacity = ease(elapsed / 460);
    this.place(this.shadow, 10, 565, 0, (m - 1) * spacing * 1.55 + 205, 149);
    this.pile.forEach((p, i) => {
      const d = i - (m - 1) / 2;
      const dt = elapsed - (run ? i * 30 : plane ? Math.abs(d) * 25 : this.type === 2 ? i * 65 : this.type === 3 ? i * 43 : i * 12);
      const u = clamp(dt / (plane ? 600 : 400)),
        t = ease(u),
        arc = Math.sin(u * Math.PI);
      if (u < 1) moving = true;
      const origin = this.origins[i];
      const x = origin.x * (1 - t) + d * spacing * t + (plane ? arc * w * 0.18 : 0);
      const y = 525 + (origin.y - 525) * (1 - t) - arc * (plane ? 198 : run ? 120 : this.type === 3 ? 145 : 76);
      const s = landed + (origin.size - landed) * (1 - t) + arc * (bomb ? 103 : 24);
      this.place(
        p,
        x,
        y,
        280 + i * 2 + arc * 460,
        s,
        s * 1.45,
        -0.66 * t,
        (1 - t) * origin.roll + d * 0.008 + arc * d * (this.type === 2 ? 0.6 : 0.07),
        arc * (bomb ? Math.PI * 2 : 1.13),
      );
    });
    if (this.gl) this.gl.render(this.world, this.camera);
    else this.paintFallback();
    if (moving || now - this.deal < 660) this.draw();
  }
  // 禁用 WebGL 时沿用相同的场景坐标与射线拾取。
  private paintFallback() {
    const ctx = this.flat!;
    this.camera.updateMatrixWorld();
    this.world.updateMatrixWorld();
    ctx.setTransform(this.canvas.height / 1000, 0, 0, this.canvas.height / 1000, this.canvas.width / 2, 0);
    ctx.clearRect(-this.width / 2, 0, this.width, 1000);
    for (const p of [this.table, this.shadow, ...this.pile, ...this.hand]) {
      const img = p.material.map?.image as HTMLImageElement | HTMLCanvasElement;
      if (!p.visible || !img?.width) continue;
      const k = 1 - p.position.z / distance;
      ctx.save();
      ctx.translate(p.position.x / k, 500 - p.position.y / k);
      ctx.rotate(-p.rotation.z);
      ctx.scale((p.scale.x / k) * Math.cos(p.rotation.y), (p.scale.y / k) * Math.cos(p.rotation.x));
      if (p === this.table) {
        ctx.beginPath();
        ctx.arc(0, 0, 0.497, 0, Math.PI * 2);
        ctx.clip();
      }
      ctx.drawImage(img, -0.5, -0.5, 1, 1);
      ctx.restore();
    }
  }
}
