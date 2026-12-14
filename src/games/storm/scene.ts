/* ────────────────────────────────────────────────────────────
 *  games/storm/scene.ts — Three.js 精致 3D 牧场场景与动态龙卷风渲染器
 * ──────────────────────────────────────────────────────────── */

import * as T from 'three';
import { ARENA_HALF, powerToRadius } from './config';
import type { StormEngine } from './engine';
import type { DayConfig, PropKind, TornadoState } from './types';

interface TornadoVisual {
  group: T.Group;
  rings: T.Mesh[];
  suctionRing: T.Mesh;
  core: T.Mesh;
  stunHalo: T.Mesh;
}

export interface ScreenFloater {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  opacity: number;
}

export class StormScene {
  readonly canvas: HTMLCanvasElement;
  private renderer: T.WebGLRenderer;
  private scene: T.Scene;
  private camera: T.PerspectiveCamera;
  private sunLight: T.DirectionalLight;
  private hemiLight: T.HemisphereLight;
  private groundPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  private raycaster = new T.Raycaster();
  private ndc = new T.Vector2();
  private hitVec = new T.Vector3();
  private projVec = new T.Vector3();

  private propMeshes = new Map<number, T.Object3D>();
  private orbMeshes = new Map<number, T.Mesh>();
  private projMeshes = new Map<number, T.Object3D>();
  private tornadoVisuals = new Map<string, TornadoVisual>();
  private boltMeshes: T.Mesh[] = [];
  private clouds: T.Group[] = [];

  private shake = 0;
  private currentDay = -1;
  private width = 640;
  private height = 420;

  constructor(container: HTMLElement) {
    this.scene = new T.Scene();
    this.scene.background = new T.Color(0x88c7f2);
    this.scene.fog = new T.Fog(0xd8eefc, 58, 128);

    this.camera = new T.PerspectiveCamera(46, 16 / 10, 0.5, 220);
    this.camera.position.set(0, 34, 42);

    this.renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'storm-canvas';
    container.prepend(this.canvas);

    this.hemiLight = new T.HemisphereLight(0xdff2ff, 0x4f7d42, 0.88);
    this.scene.add(this.hemiLight);

    this.sunLight = new T.DirectionalLight(0xfff4d6, 1.45);
    this.sunLight.position.set(36, 54, 28);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 150;
    const d = 58;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.buildTerrain();
    this.resize(container);
  }

  addShake(amount: number): void {
    this.shake = Math.min(1.2, this.shake + amount);
  }

  resize(container: HTMLElement): void {
    const rect = container.getBoundingClientRect();
    this.width = Math.max(320, Math.round(rect.width));
    this.height = Math.max(240, Math.round(rect.height));
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height, false);
  }

  screenToGround(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, this.hitVec)) return null;
    return { x: this.hitVec.x, z: this.hitVec.z };
  }

  private buildTerrain(): void {
    // 牧场主草地 + 拼接农田色块 + 边界围栏 + 远景云朵
    const baseGeo = new T.PlaneGeometry(ARENA_HALF * 2 + 60, ARENA_HALF * 2 + 60);
    const baseMat = new T.MeshStandardMaterial({ color: 0x5ca14c, roughness: 0.92 });
    const base = new T.Mesh(baseGeo, baseMat);
    base.rotation.x = -Math.PI / 2;
    base.position.y = -0.05;
    base.receiveShadow = true;
    this.scene.add(base);

    // 拼接耕地与草坪块，增加 3D 空间速度感
    const patchColors = [0x6bb155, 0x7bc25d, 0x569648, 0xb8965c, 0xc9a968];
    const patches = [
      [-24, -22, 26, 22, 0],
      [22, -24, 28, 20, 3],
      [-24, 20, 24, 24, 4],
      [22, 22, 26, 24, 1],
      [0, 0, 22, 22, 2],
    ] as const;
    for (const [px, pz, w, h, ci] of patches) {
      const m = new T.Mesh(
        new T.PlaneGeometry(w, h),
        new T.MeshStandardMaterial({ color: patchColors[ci], roughness: 0.95 }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(px, 0.01, pz);
      m.receiveShadow = true;
      this.scene.add(m);
    }

    // 十字土路
    const roadMat = new T.MeshStandardMaterial({ color: 0xc29e74, roughness: 0.98 });
    const roadH = new T.Mesh(new T.PlaneGeometry(ARENA_HALF * 2, 4.6), roadMat);
    roadH.rotation.x = -Math.PI / 2;
    roadH.position.y = 0.02;
    roadH.receiveShadow = true;
    this.scene.add(roadH);

    const roadV = new T.Mesh(new T.PlaneGeometry(4.6, ARENA_HALF * 2), roadMat);
    roadV.rotation.x = -Math.PI / 2;
    roadV.position.y = 0.021;
    roadV.receiveShadow = true;
    this.scene.add(roadV);

    // 牧场外围木桩边界
    const borderMat = new T.MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.85 });
    const postGeo = new T.BoxGeometry(0.65, 2.2, 0.65);
    const railH = new T.BoxGeometry(ARENA_HALF * 2, 0.25, 0.25);
    const railV = new T.BoxGeometry(0.25, 0.25, ARENA_HALF * 2);

    for (const side of [-ARENA_HALF, ARENA_HALF]) {
      const r1 = new T.Mesh(railH, borderMat);
      r1.position.set(0, 1.3, side);
      this.scene.add(r1);
      const r2 = new T.Mesh(railV, borderMat);
      r2.position.set(side, 1.3, 0);
      this.scene.add(r2);
      for (let k = -ARENA_HALF; k <= ARENA_HALF; k += 8) {
        const p1 = new T.Mesh(postGeo, borderMat);
        p1.position.set(k, 1.1, side);
        p1.castShadow = true;
        this.scene.add(p1);
        const p2 = new T.Mesh(postGeo, borderMat);
        p2.position.set(side, 1.1, k);
        p2.castShadow = true;
        this.scene.add(p2);
      }
    }

    // 漂浮云朵
    const cloudMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, transparent: true, opacity: 0.82 });
    for (let i = 0; i < 8; i++) {
      const g = new T.Group();
      for (let j = 0; j < 3; j++) {
        const puff = new T.Mesh(new T.SphereGeometry(2.8 - j * 0.4, 8, 8), cloudMat);
        puff.position.set((j - 1) * 2.4, j === 1 ? 0.8 : 0, (j % 2) * 0.8);
        g.add(puff);
      }
      g.position.set((Math.random() * 2 - 1) * 58, 22 + Math.random() * 7, (Math.random() * 2 - 1) * 58);
      this.scene.add(g);
      this.clouds.push(g);
    }
  }

  private applyDayMood(cfg: DayConfig): void {
    this.scene.background = new T.Color(cfg.skyHorizon);
    this.scene.fog = new T.Fog(cfg.fogColor, 58, 128);
    this.sunLight.color.setHex(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;
    this.hemiLight.color.setHex(cfg.skyTop);
    this.hemiLight.groundColor.setHex(cfg.ambientColor);
  }

  private createPropMesh(kind: PropKind): T.Object3D {
    const g = new T.Group();
    const std = (color: number, roughness = 0.78, metalness = 0.05) =>
      new T.MeshStandardMaterial({ color, roughness, metalness });

    switch (kind) {
      case 'hay': {
        const body = new T.Mesh(new T.CylinderGeometry(0.75, 0.75, 1.3, 10), std(0xeab308, 0.9));
        body.rotation.z = Math.PI / 2;
        body.position.y = 0.75;
        body.castShadow = true;
        const band = new T.Mesh(new T.CylinderGeometry(0.78, 0.78, 0.14, 10), std(0xa16207));
        band.rotation.z = Math.PI / 2;
        band.position.y = 0.75;
        g.add(body, band);
        break;
      }
      case 'pumpkin': {
        const body = new T.Mesh(new T.SphereGeometry(0.62, 10, 8), std(0xf97316, 0.7));
        body.scale.set(1.15, 0.82, 1.15);
        body.position.y = 0.52;
        body.castShadow = true;
        const stem = new T.Mesh(new T.CylinderGeometry(0.08, 0.12, 0.35, 6), std(0x15803d));
        stem.position.y = 1.02;
        g.add(body, stem);
        break;
      }
      case 'fence': {
        const mat = std(0x92400e, 0.85);
        for (const sx of [-0.7, 0.7]) {
          const post = new T.Mesh(new T.BoxGeometry(0.2, 1.1, 0.2), mat);
          post.position.set(sx, 0.55, 0);
          post.castShadow = true;
          g.add(post);
        }
        const rail = new T.Mesh(new T.BoxGeometry(1.8, 0.18, 0.12), mat);
        rail.position.y = 0.72;
        rail.castShadow = true;
        g.add(rail);
        break;
      }
      case 'sheep': {
        const wool = new T.Mesh(new T.SphereGeometry(0.65, 10, 8), std(0xf8fafc, 0.95));
        wool.scale.set(1.25, 0.9, 0.95);
        wool.position.y = 0.82;
        wool.castShadow = true;
        const head = new T.Mesh(new T.BoxGeometry(0.45, 0.42, 0.42), std(0x1e293b));
        head.position.set(0.75, 0.92, 0);
        head.castShadow = true;
        g.add(wool, head);
        const legMat = std(0x334155);
        for (const [lx, lz] of [
          [-0.35, -0.25],
          [-0.35, 0.25],
          [0.35, -0.25],
          [0.35, 0.25],
        ]) {
          const leg = new T.Mesh(new T.BoxGeometry(0.14, 0.5, 0.14), legMat);
          leg.position.set(lx, 0.25, lz);
          g.add(leg);
        }
        break;
      }
      case 'cow': {
        const body = new T.Mesh(new T.BoxGeometry(1.75, 0.95, 0.88), std(0xf8fafc, 0.85));
        body.position.y = 1.05;
        body.castShadow = true;
        const spot = new T.Mesh(new T.BoxGeometry(0.65, 0.55, 0.92), std(0x1e293b));
        spot.position.set(-0.2, 1.15, 0);
        const head = new T.Mesh(new T.BoxGeometry(0.55, 0.52, 0.52), std(0x1e293b));
        head.position.set(1.05, 1.25, 0);
        head.castShadow = true;
        g.add(body, spot, head);
        const legMat = std(0x334155);
        for (const [lx, lz] of [
          [-0.6, -0.28],
          [-0.6, 0.28],
          [0.6, -0.28],
          [0.6, 0.28],
        ]) {
          const leg = new T.Mesh(new T.BoxGeometry(0.18, 0.65, 0.18), legMat);
          leg.position.set(lx, 0.32, lz);
          g.add(leg);
        }
        break;
      }
      case 'tree': {
        const trunk = new T.Mesh(new T.CylinderGeometry(0.24, 0.32, 1.4, 7), std(0x78350f));
        trunk.position.y = 0.7;
        trunk.castShadow = true;
        const c1 = new T.Mesh(new T.ConeGeometry(1.25, 1.8, 8), std(0x15803d, 0.85));
        c1.position.y = 2.0;
        c1.castShadow = true;
        const c2 = new T.Mesh(new T.ConeGeometry(0.92, 1.5, 8), std(0x16a34a, 0.85));
        c2.position.y = 3.0;
        c2.castShadow = true;
        g.add(trunk, c1, c2);
        break;
      }
      case 'tractor': {
        const body = new T.Mesh(new T.BoxGeometry(2.1, 0.95, 1.3), std(0x16a34a, 0.55, 0.2));
        body.position.y = 0.95;
        body.castShadow = true;
        const cab = new T.Mesh(new T.BoxGeometry(1.0, 0.95, 1.1), std(0x22c55e, 0.5));
        cab.position.set(-0.4, 1.85, 0);
        cab.castShadow = true;
        const wheelMat = std(0x1e293b, 0.9);
        const bigW = new T.CylinderGeometry(0.65, 0.65, 0.38, 12);
        const smallW = new T.CylinderGeometry(0.4, 0.4, 0.3, 10);
        for (const sz of [-0.75, 0.75]) {
          const rw = new T.Mesh(bigW, wheelMat);
          rw.rotation.x = Math.PI / 2;
          rw.position.set(-0.55, 0.65, sz);
          const fw = new T.Mesh(smallW, wheelMat);
          fw.rotation.x = Math.PI / 2;
          fw.position.set(0.75, 0.4, sz * 0.88);
          g.add(rw, fw);
        }
        g.add(body, cab);
        break;
      }
      case 'barn': {
        const wall = new T.Mesh(new T.BoxGeometry(3.4, 2.2, 2.8), std(0xc9362b, 0.8));
        wall.position.y = 1.1;
        wall.castShadow = true;
        const roof = new T.Mesh(new T.ConeGeometry(2.65, 1.5, 4), std(0x7c1d18, 0.85));
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 2.95;
        roof.castShadow = true;
        const door = new T.Mesh(new T.BoxGeometry(1.15, 1.45, 0.14), std(0xfef3c7));
        door.position.set(0, 0.75, 1.42);
        g.add(wall, roof, door);
        break;
      }
      case 'windmill': {
        const tower = new T.Mesh(new T.CylinderGeometry(0.85, 1.55, 4.6, 8), std(0xf1f5f9, 0.85));
        tower.position.y = 2.3;
        tower.castShadow = true;
        const cap = new T.Mesh(new T.ConeGeometry(1.05, 1.0, 8), std(0xb91c1c));
        cap.position.y = 5.05;
        const blades = new T.Group();
        blades.name = 'blades';
        blades.position.set(0, 4.2, 1.05);
        const bladeMat = std(0xd97706);
        for (let i = 0; i < 4; i++) {
          const b = new T.Mesh(new T.BoxGeometry(0.35, 2.5, 0.08), bladeMat);
          b.rotation.z = (i * Math.PI) / 2;
          b.position.set(Math.cos((i * Math.PI) / 2 + Math.PI / 2) * 1.1, Math.sin((i * Math.PI) / 2 + Math.PI / 2) * 1.1, 0);
          blades.add(b);
        }
        g.add(tower, cap, blades);
        break;
      }
      case 'golden_silo': {
        const goldMat = new T.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xb45309,
          emissiveIntensity: 0.45,
          roughness: 0.25,
          metalness: 0.75,
        });
        const body = new T.Mesh(new T.CylinderGeometry(1.15, 1.25, 2.8, 12), goldMat);
        body.position.y = 1.4;
        body.castShadow = true;
        const dome = new T.Mesh(new T.SphereGeometry(1.15, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), goldMat);
        dome.position.y = 2.8;
        const beacon = new T.Mesh(
          new T.CylinderGeometry(0.35, 1.4, 16, 12, 1, true),
          new T.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.22, side: T.DoubleSide }),
        );
        beacon.position.y = 8;
        g.add(body, dome, beacon);
        break;
      }
      case 'barrel': {
        const body = new T.Mesh(
          new T.CylinderGeometry(0.55, 0.55, 1.2, 10),
          new T.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.35, roughness: 0.5 }),
        );
        body.position.y = 0.6;
        body.castShadow = true;
        const stripe = new T.Mesh(new T.CylinderGeometry(0.58, 0.58, 0.24, 10), std(0xfacc15));
        stripe.position.y = 0.6;
        g.add(body, stripe);
        break;
      }
      case 'lightning_rod': {
        const pole = new T.Mesh(new T.CylinderGeometry(0.12, 0.24, 3.6, 8), std(0x64748b, 0.3, 0.8));
        pole.position.y = 1.8;
        pole.castShadow = true;
        const tip = new T.Mesh(
          new T.OctahedronGeometry(0.45),
          new T.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.8 }),
        );
        tip.position.y = 3.75;
        const dangerRing = new T.Mesh(
          new T.RingGeometry(1.1, 1.38, 20),
          new T.MeshBasicMaterial({ color: 0xfacc15, side: T.DoubleSide, transparent: true, opacity: 0.55 }),
        );
        dangerRing.rotation.x = -Math.PI / 2;
        dangerRing.position.y = 0.06;
        g.add(pole, tip, dangerRing);
        break;
      }
    }
    return g;
  }

  private createTornadoVisual(t: TornadoState): TornadoVisual {
    const group = new T.Group();
    const rings: T.Mesh[] = [];
    const ringCount = 9;
    for (let i = 0; i < ringCount; i++) {
      const frac = i / (ringCount - 1);
      const r = 0.45 + Math.pow(frac, 1.25) * 2.4;
      const geo = new T.TorusGeometry(r, 0.16 + frac * 0.12, 7, 18);
      const mat = new T.MeshStandardMaterial({
        color: i % 2 === 0 ? t.color : t.accent,
        emissive: t.color,
        emissiveIntensity: t.isPlayer ? 0.35 : 0.45,
        transparent: true,
        opacity: 0.72 - frac * 0.26,
        roughness: 0.4,
      });
      const mesh = new T.Mesh(geo, mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.y = 0.45 + frac * 6.8;
      group.add(mesh);
      rings.push(mesh);
    }

    const core = new T.Mesh(
      new T.CylinderGeometry(2.2, 0.35, 7.2, 14, 1, true),
      new T.MeshBasicMaterial({ color: t.color, transparent: true, opacity: 0.24, side: T.DoubleSide }),
    );
    core.position.y = 3.7;
    group.add(core);

    const suctionRing = new T.Mesh(
      new T.RingGeometry(0.92, 1.0, 32),
      new T.MeshBasicMaterial({ color: t.accent, side: T.DoubleSide, transparent: true, opacity: t.isPlayer ? 0.65 : 0.38 }),
    );
    suctionRing.rotation.x = -Math.PI / 2;
    suctionRing.position.y = 0.08;
    group.add(suctionRing);

    const stunHalo = new T.Mesh(
      new T.TorusGeometry(1.7, 0.14, 6, 16),
      new T.MeshBasicMaterial({ color: 0xfacc15 }),
    );
    stunHalo.rotation.x = Math.PI / 2;
    stunHalo.position.y = 6.2;
    stunHalo.visible = false;
    group.add(stunHalo);

    this.scene.add(group);
    return { group, rings, suctionRing, core, stunHalo };
  }

  syncAndRender(engine: StormEngine, dt: number): ScreenFloater[] {
    if (this.currentDay !== engine.dayIndex) {
      this.currentDay = engine.dayIndex;
      this.applyDayMood(engine.dayConfig);
    }

    // 漂浮云朵
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.position.x += (0.7 + (i % 3) * 0.35) * dt;
      if (c.position.x > 64) c.position.x = -64;
    }

    // 同步物件
    const livePropIds = new Set<number>();
    for (const p of engine.props) {
      if (p.consumed) continue;
      livePropIds.add(p.id);
      let mesh = this.propMeshes.get(p.id);
      if (!mesh) {
        mesh = this.createPropMesh(p.kind);
        this.scene.add(mesh);
        this.propMeshes.set(p.id, mesh);
      }
      mesh.position.set(p.x, p.y, p.z);
      mesh.rotation.y = p.rotY;
      mesh.rotation.z = p.capturedBy ? Math.sin(engine.elapsed * 14 + p.id) * 0.6 : 0;
      mesh.scale.setScalar(p.scale);

      const blades = mesh.getObjectByName('blades');
      if (blades) blades.rotation.z -= 2.2 * dt;
    }
    for (const [id, mesh] of this.propMeshes) {
      if (!livePropIds.has(id)) {
        this.scene.remove(mesh);
        this.propMeshes.delete(id);
      }
    }

    // 同步能量球
    const liveOrbIds = new Set<number>();
    for (const orb of engine.orbs) {
      liveOrbIds.add(orb.id);
      let mesh = this.orbMeshes.get(orb.id);
      if (!mesh) {
        mesh = new T.Mesh(
          new T.OctahedronGeometry(0.55),
          new T.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.7, roughness: 0.2 }),
        );
        this.scene.add(mesh);
        this.orbMeshes.set(orb.id, mesh);
      }
      mesh.position.set(orb.x, orb.y, orb.z);
      mesh.rotation.y += 4.5 * dt;
    }
    for (const [id, mesh] of this.orbMeshes) {
      if (!liveOrbIds.has(id)) {
        this.scene.remove(mesh);
        this.orbMeshes.delete(id);
      }
    }

    // 同步抛射物
    const liveProjIds = new Set<number>();
    for (const pr of engine.projectiles) {
      liveProjIds.add(pr.id);
      let mesh = this.projMeshes.get(pr.id);
      if (!mesh) {
        mesh = this.createPropMesh(pr.kind);
        this.scene.add(mesh);
        this.projMeshes.set(pr.id, mesh);
      }
      mesh.position.set(pr.x, pr.y, pr.z);
      mesh.rotation.set(pr.rot, pr.rot * 0.7, pr.rot * 0.5);
    }
    for (const [id, mesh] of this.projMeshes) {
      if (!liveProjIds.has(id)) {
        this.scene.remove(mesh);
        this.projMeshes.delete(id);
      }
    }

    // 同步龙卷风
    const liveTornadoIds = new Set<string>();
    for (const t of engine.allTornadoes) {
      liveTornadoIds.add(t.id);
      let vis = this.tornadoVisuals.get(t.id);
      if (!vis) {
        vis = this.createTornadoVisual(t);
        this.tornadoVisuals.set(t.id, vis);
      }
      vis.group.position.set(t.x, 0, t.z);
      const scale = 0.62 + Math.sqrt(Math.max(4, t.power)) * 0.085;
      vis.core.scale.set(scale, 0.75 + scale * 0.45, scale);
      vis.core.rotation.y += 7 * dt;

      const suctionR = powerToRadius(t.power) * (t.isPlayer ? engine.mods.suctionMul : 1.0);
      vis.suctionRing.scale.setScalar(suctionR);
      vis.suctionRing.rotation.z -= 2.5 * dt;

      for (let i = 0; i < vis.rings.length; i++) {
        const ring = vis.rings[i];
        const frac = i / (vis.rings.length - 1);
        const phase = engine.elapsed * (8 + i * 0.6) + i;
        ring.position.x = Math.sin(phase) * (0.14 + frac * 0.48) * scale;
        ring.position.z = Math.cos(phase) * (0.14 + frac * 0.48) * scale;
        ring.position.y = (0.4 + frac * 6.8) * (0.75 + scale * 0.35);
        ring.scale.setScalar(scale * (t.dashTimer > 0 ? 1.15 : 1.0));
      }
      vis.stunHalo.visible = t.stunTimer > 0;
      vis.stunHalo.rotation.z += 10 * dt;
    }
    for (const [id, vis] of this.tornadoVisuals) {
      if (!liveTornadoIds.has(id)) {
        this.scene.remove(vis.group);
        this.tornadoVisuals.delete(id);
      }
    }

    // 闪电特效
    while (this.boltMeshes.length < engine.bolts.length) {
      const bolt = new T.Mesh(
        new T.CylinderGeometry(0.18, 0.45, 22, 6),
        new T.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.9 }),
      );
      this.scene.add(bolt);
      this.boltMeshes.push(bolt);
    }
    for (let i = 0; i < this.boltMeshes.length; i++) {
      const mesh = this.boltMeshes[i];
      const b = engine.bolts[i];
      if (b) {
        mesh.visible = true;
        mesh.position.set(b.x, 11, b.z);
        (mesh.material as T.MeshBasicMaterial).opacity = Math.max(0, 1 - b.age / 0.38);
      } else {
        mesh.visible = false;
      }
    }

    // 动态平滑镜头 + 随规模拉远 + 震屏
    const p = engine.player;
    const zoom = 1 + Math.min(0.6, Math.sqrt(Math.max(0, p.power)) * 0.032);
    this.shake = Math.max(0, this.shake - 2.6 * dt);
    const sx = (Math.random() - 0.5) * this.shake * 1.4;
    const sz = (Math.random() - 0.5) * this.shake * 1.4;

    const desiredX = p.x * 0.82 + sx;
    const desiredY = 26 * zoom;
    const desiredZ = p.z * 0.82 + 24 * zoom + sz;
    this.camera.position.x += (desiredX - this.camera.position.x) * Math.min(1, 5.5 * dt);
    this.camera.position.y += (desiredY - this.camera.position.y) * Math.min(1, 4.5 * dt);
    this.camera.position.z += (desiredZ - this.camera.position.z) * Math.min(1, 5.5 * dt);
    this.camera.lookAt(p.x * 0.88, 1.5, p.z * 0.88);

    this.renderer.render(this.scene, this.camera);

    // 投影 3D 飘字到屏幕坐标
    const out: ScreenFloater[] = [];
    for (const f of engine.floaters) {
      this.projVec.set(f.x, f.y, f.z).project(this.camera);
      if (this.projVec.z > 1) continue;
      out.push({
        id: f.id,
        x: (this.projVec.x * 0.5 + 0.5) * this.width,
        y: (-this.projVec.y * 0.5 + 0.5) * this.height,
        text: f.text,
        color: f.color,
        opacity: Math.max(0, 1 - f.age / f.maxAge),
      });
    }
    return out;
  }

  dispose(): void {
    this.renderer.dispose();
  }
}
