/* ────────────────────────────────────────────────────────────
 *  games/storm/scene.ts — Three.js 320m 超大分区牧场、拉远广角镜头、敌我红绿光环
 * ──────────────────────────────────────────────────────────── */

import * as THREE from 'three';
import { ARENA_HALF, getTierForPower } from './config';
import type { StormEngine } from './engine';
import type { PropKind, TornadoState } from './types';

interface TornadoVisual {
  group: THREE.Group;
  rings: THREE.Mesh[];
  ringMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshStandardMaterial;
  particles: THREE.Points;
  haloMesh: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  lastColor: number;
}

export class StormScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.Fog;

  private tornadoVisuals = new Map<string, TornadoVisual>();
  private propMeshes = new Map<number, THREE.Object3D>();
  private orbMeshes = new Map<number, THREE.Mesh>();
  private projMeshes = new Map<number, THREE.Mesh>();
  private boltMeshes: THREE.Mesh[] = [];
  private windmillBlades: THREE.Object3D[] = [];

  private camPos = new THREE.Vector3(0, 60, 78);
  private camLook = new THREE.Vector3(0, 0, 20);
  private clockTime = 0;

  // 共享几何体与材质
  private orbGeo = new THREE.OctahedronGeometry(0.62, 0);
  private orbMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  private projGeo = new THREE.DodecahedronGeometry(0.95, 0);
  private projMatExp = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.7 });
  private projMatHay = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.8 });

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);
    this.fog = new THREE.Fog(0x9bd7f2, 130, 310);
    this.scene.fog = this.fog;

    const w = Math.max(320, container.clientWidth || 960);
    const h = Math.max(240, container.clientHeight || 600);
    // 54° 纵向广角 + 大远裁剪面：大屏/超宽屏天然获得极佳横向视野
    this.camera = new THREE.PerspectiveCamera(54, w / h, 0.5, 480);
    this.camera.position.copy(this.camPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    // 灯光系统
    this.hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x3f6212, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff7ed, 1.35);
    this.sunLight.position.set(60, 110, 50);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 105;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.buildZonedGround();
  }

  private buildZonedGround(): void {
    const size = ARENA_HALF * 2;
    // 主草地基底
    const groundGeo = new THREE.PlaneGeometry(size + 80, size + 80);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x5c9438, roughness: 0.94, metalness: 0.0 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // 十字乡间主干道（明确规划感）
    const roadMat = new THREE.MeshStandardMaterial({ color: 0xc4a472, roughness: 0.95 });
    const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(size, 15), roadMat);
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.position.y = 0.03;
    roadEW.receiveShadow = true;
    this.scene.add(roadEW);

    const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(15, size), roadMat);
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.y = 0.035;
    roadNS.receiveShadow = true;
    this.scene.add(roadNS);

    // 中央丰收石板广场
    const plaza = new THREE.Mesh(
      new THREE.CircleGeometry(33, 40),
      new THREE.MeshStandardMaterial({ color: 0xd6c7a8, roughness: 0.88 }),
    );
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = 0.05;
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // 西区围栏牧场深绿草坪
    const pastureMat = new THREE.MeshStandardMaterial({ color: 0x4b832e, roughness: 0.96 });
    for (const [px, pz] of [
      [-82, -46],
      [-82, 46],
      [-124, -46],
      [-124, 46],
    ]) {
      const patch = new THREE.Mesh(new THREE.PlaneGeometry(36, 34), pastureMat);
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(px, 0.025, pz);
      patch.receiveShadow = true;
      this.scene.add(patch);
    }

    // 东区耕作南瓜田深褐泥土带
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x714e2e, roughness: 0.98 });
    for (const sz of [-54, 50]) {
      const soil = new THREE.Mesh(new THREE.PlaneGeometry(66, 52), soilMat);
      soil.rotation.x = -Math.PI / 2;
      soil.position.set(88, 0.025, sz);
      soil.receiveShadow = true;
      this.scene.add(soil);
    }

    // 北区风车高地浅黄山脊台地
    const ridge = new THREE.Mesh(
      new THREE.PlaneGeometry(230, 82),
      new THREE.MeshStandardMaterial({ color: 0x6ea043, roughness: 0.95 }),
    );
    ridge.rotation.x = -Math.PI / 2;
    ridge.position.set(0, 0.02, -108);
    ridge.receiveShadow = true;
    this.scene.add(ridge);

    // 南区工业仓碎石地坪
    const depot = new THREE.Mesh(
      new THREE.PlaneGeometry(220, 76),
      new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.92 }),
    );
    depot.rotation.x = -Math.PI / 2;
    depot.position.set(0, 0.025, 114);
    depot.receiveShadow = true;
    this.scene.add(depot);

    // 320×320 牧场边界警示栏
    const borderMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
    const wallThick = 1.6;
    const wallH = 2.4;
    const sides: [number, number, number, number][] = [
      [0, -ARENA_HALF - 1, size + 4, wallThick],
      [0, ARENA_HALF + 1, size + 4, wallThick],
      [-ARENA_HALF - 1, 0, wallThick, size + 4],
      [ARENA_HALF + 1, 0, wallThick, size + 4],
    ];
    for (const [bx, bz, bw, bd] of sides) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(bw, wallH, bd), borderMat);
      wall.position.set(bx, wallH / 2, bz);
      this.scene.add(wall);
    }
  }

  resize(): void {
    const w = Math.max(240, this.container.clientWidth);
    const h = Math.max(240, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  syncAndRender(engine: StormEngine, dt: number): void {
    this.clockTime += dt;

    // 轻柔的昼夜/天气氛围循环（每 240 秒一个完整晴朗→黄昏→星夜→黎明循环）
    const cycle = (engine.elapsedTime % 240) / 240;
    const dusk = Math.sin(cycle * Math.PI * 2);
    if (dusk < -0.35) {
      this.scene.background = new THREE.Color(0x1e293b);
      this.fog.color.setHex(0x1e293b);
      this.sunLight.color.setHex(0x93c5fd);
      this.sunLight.intensity = 0.85;
      this.hemiLight.intensity = 0.6;
    } else if (dusk < 0.25) {
      this.scene.background = new THREE.Color(0xfdba74);
      this.fog.color.setHex(0xfed7aa);
      this.sunLight.color.setHex(0xfb923c);
      this.sunLight.intensity = 1.2;
      this.hemiLight.intensity = 0.78;
    } else {
      this.scene.background = new THREE.Color(0x87ceeb);
      this.fog.color.setHex(0x9bd7f2);
      this.sunLight.color.setHex(0xfff7ed);
      this.sunLight.intensity = 1.35;
      this.hemiLight.intensity = 0.85;
    }

    // 1. 同步龙卷风
    const activeTornadoes = [engine.player, ...engine.rivals];
    const activeIds = new Set(activeTornadoes.map((t) => t.id));
    for (const [id, vis] of this.tornadoVisuals) {
      if (!activeIds.has(id)) {
        this.scene.remove(vis.group);
        this.tornadoVisuals.delete(id);
      }
    }
    for (const t of activeTornadoes) {
      let vis = this.tornadoVisuals.get(t.id);
      if (!vis) {
        vis = this.createTornadoVisual(t);
        this.tornadoVisuals.set(t.id, vis);
        this.scene.add(vis.group);
      }
      this.updateTornadoVisual(vis, t, engine.player.score, engine.mods.suctionMul, dt);
    }

    // 2. 同步场景物体
    const activePropIds = new Set<number>();
    for (const p of engine.props) {
      if (p.consumed) continue;
      activePropIds.add(p.id);
      let mesh = this.propMeshes.get(p.id);
      if (!mesh) {
        mesh = this.createPropMesh(p.kind);
        mesh.scale.setScalar(p.scale);
        this.propMeshes.set(p.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.set(p.x, p.y, p.z);
      mesh.rotation.y = p.rotY;
      if (p.capturedBy) {
        mesh.rotation.x += dt * 7;
        mesh.rotation.z += dt * 5;
      } else {
        mesh.rotation.x = 0;
        mesh.rotation.z = 0;
      }
    }
    for (const [id, mesh] of this.propMeshes) {
      if (!activePropIds.has(id)) {
        this.scene.remove(mesh);
        this.propMeshes.delete(id);
      }
    }

    // 风车叶片旋转
    for (const blade of this.windmillBlades) {
      blade.rotation.z += dt * 1.9;
    }

    // 3. 同步能量球
    const activeOrbIds = new Set<number>();
    for (const o of engine.orbs) {
      activeOrbIds.add(o.id);
      let mesh = this.orbMeshes.get(o.id);
      if (!mesh) {
        mesh = new THREE.Mesh(this.orbGeo, this.orbMat);
        this.orbMeshes.set(o.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.set(o.x, o.y, o.z);
      mesh.rotation.y += dt * 4;
    }
    for (const [id, mesh] of this.orbMeshes) {
      if (!activeOrbIds.has(id)) {
        this.scene.remove(mesh);
        this.orbMeshes.delete(id);
      }
    }

    // 4. 同步破片炮弹
    const activeProjIds = new Set<number>();
    for (const pr of engine.projectiles) {
      activeProjIds.add(pr.id);
      let mesh = this.projMeshes.get(pr.id);
      if (!mesh) {
        mesh = new THREE.Mesh(this.projGeo, pr.explosive ? this.projMatExp : this.projMatHay);
        this.projMeshes.set(pr.id, mesh);
        this.scene.add(mesh);
      }
      mesh.position.set(pr.x, pr.y, pr.z);
      mesh.rotation.set(pr.rot, pr.rot * 0.7, 0);
    }
    for (const [id, mesh] of this.projMeshes) {
      if (!activeProjIds.has(id)) {
        this.scene.remove(mesh);
        this.projMeshes.delete(id);
      }
    }

    // 5. 闪电特效
    for (const b of this.boltMeshes) this.scene.remove(b);
    this.boltMeshes = [];
    for (const bolt of engine.bolts) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: Math.max(0, 1 - bolt.age * 2.2),
      });
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.72, 34, 6), mat);
      cyl.position.set(bolt.x, 17, bolt.z);
      this.scene.add(cyl);
      this.boltMeshes.push(cyl);
    }

    // 6. 跟随阴影灯光与大幅拉远的广角摄像机
    const p = engine.player;
    this.sunLight.position.set(p.x + 55, 110, p.z + 45);
    this.sunLight.target.position.set(p.x, 0, p.z);

    const tierCfg = getTierForPower(p.power);
    const zoom = 1 + (tierCfg.tier - 1) * 0.28;
    const isPortrait = this.camera.aspect < 0.85;
    // 竖屏下稍微再拉高一点点确保左右也有充裕视野；横屏/大屏保持超大俯视广角
    const heightMul = isPortrait ? 1.18 : 1.0;
    const desiredX = p.x;
    const desiredY = (engine.phase === 'title' ? 52 : 48 * zoom) * heightMul;
    const desiredZ = p.z + (engine.phase === 'title' ? 54 : 44 * zoom) * heightMul;

    const lerp = Math.min(1, dt * 5.2);
    this.camPos.x += (desiredX - this.camPos.x) * lerp;
    this.camPos.y += (desiredY - this.camPos.y) * lerp;
    this.camPos.z += (desiredZ - this.camPos.z) * lerp;

    this.camLook.x += (p.x - this.camLook.x) * lerp;
    this.camLook.z += (p.z - this.camLook.z) * lerp;
    this.camLook.y = tierCfg.height * 0.14;

    const shakeMag = engine.shake * 1.4;
    this.camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * shakeMag,
      this.camPos.y + (Math.random() - 0.5) * shakeMag,
      this.camPos.z + (Math.random() - 0.5) * shakeMag,
    );
    this.camera.lookAt(this.camLook);

    this.renderer.render(this.scene, this.camera);
  }

  projectToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    return {
      x: (v.x * 0.5 + 0.5) * w,
      y: (-v.y * 0.5 + 0.5) * h,
      visible: v.z < 1 && v.x >= -1.1 && v.x <= 1.1 && v.y >= -1.1 && v.y <= 1.1,
    };
  }

  private createTornadoVisual(t: TornadoState): TornadoVisual {
    const group = new THREE.Group();
    const rings: THREE.Mesh[] = [];
    const coreMat = new THREE.MeshStandardMaterial({
      color: t.color,
      emissive: t.color,
      emissiveIntensity: t.isPlayer ? 0.42 : 0.28,
      transparent: true,
      opacity: 0.72,
      roughness: 0.35,
    });

    const ringCount = 9;
    for (let i = 0; i < ringCount; i++) {
      const frac = i / (ringCount - 1);
      const r = 0.45 + Math.pow(frac, 1.35) * 2.2;
      const tube = 0.18 + frac * 0.16;
      const torus = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 18), coreMat);
      torus.rotation.x = Math.PI / 2;
      torus.position.y = 0.4 + frac * 6.5;
      group.add(torus);
      rings.push(torus);
    }

    // 地面指示环：玩家为青色吸附圈，AI 根据分数动态变绿（可吃）或变红（危险）
    const ringMat = new THREE.MeshBasicMaterial({
      color: t.isPlayer ? 0x22d3ee : 0x4ade80,
      transparent: true,
      opacity: t.isPlayer ? 0.5 : 0.72,
      side: THREE.DoubleSide,
    });
    const groundRing = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.0, 32), ringMat);
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.y = 0.12;
    groundRing.name = 'groundRing';
    group.add(groundRing);

    // 顶部光晕（用于无敌闪烁或危险警告）
    const haloMat = new THREE.MeshBasicMaterial({
      color: t.accent,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
    });
    const haloMesh = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.5, 24), haloMat);
    haloMesh.rotation.x = -Math.PI / 2;
    haloMesh.position.y = 0.18;
    group.add(haloMesh);

    // 环绕尘埃粒子
    const pCount = 26;
    const positions = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const h = Math.random() * 6.5;
      const rad = 0.8 + (h / 6.5) * 2.4;
      positions[i * 3] = Math.cos(a) * rad;
      positions[i * 3 + 1] = h;
      positions[i * 3 + 2] = Math.sin(a) * rad;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({ color: t.accent, size: 0.48, transparent: true, opacity: 0.85 });
    const particles = new THREE.Points(pGeo, pMat);
    group.add(particles);

    return { group, rings, ringMat, coreMat, particles, haloMesh, haloMat, lastColor: t.color };
  }

  private updateTornadoVisual(vis: TornadoVisual, t: TornadoState, playerScore: number, playerSuctionMul: number, dt: number): void {
    const tierCfg = getTierForPower(t.power);
    const scale = tierCfg.radius / 1.5;
    vis.group.position.set(t.x, 0, t.z);
    vis.group.scale.set(scale, tierCfg.height / 6.5, scale);

    const spinRate = t.dashTimer > 0 ? 14 : t.stunTimer > 0 ? 2 : 6.5;
    vis.particles.rotation.y += dt * spinRate;

    for (let i = 0; i < vis.rings.length; i++) {
      const ring = vis.rings[i];
      const wobble = Math.sin(this.clockTime * 7 + i * 0.9) * (0.12 + i * 0.04);
      ring.position.x = wobble;
      ring.position.z = Math.cos(this.clockTime * 6 + i * 0.7) * (0.12 + i * 0.04);
      ring.rotation.z += dt * spinRate * (i % 2 === 0 ? 1 : -0.8);
    }

    const groundRing = vis.group.getObjectByName('groundRing');
    if (groundRing) {
      if (t.isPlayer) {
        const suctionWorld = tierCfg.suction * playerSuctionMul;
        const ringScale = suctionWorld / Math.max(0.5, scale);
        groundRing.scale.set(ringScale, ringScale, 1);
        vis.ringMat.color.setHex(t.invulnTimer > 0 ? 0xfef08a : 0x22d3ee);
        vis.ringMat.opacity = t.invulnTimer > 0 ? 0.35 + Math.abs(Math.sin(this.clockTime * 18)) * 0.55 : 0.45;
      } else {
        // AI 地面环：绿色 = 可吞噬，红色 = 高分危险
        const edible = playerScore >= t.score;
        const targetHex = edible ? 0x4ade80 : 0xef4444;
        vis.ringMat.color.setHex(targetHex);
        vis.ringMat.opacity = edible ? 0.65 : 0.85;
        const rScale = edible ? 1.55 : 2.0 + Math.sin(this.clockTime * 8) * 0.16;
        groundRing.scale.set(rScale, rScale, 1);
      }
    }

    // 玩家无敌期半透明闪烁
    vis.coreMat.opacity = t.isPlayer && t.invulnTimer > 0 ? 0.35 + Math.abs(Math.sin(this.clockTime * 18)) * 0.45 : 0.74;
    vis.haloMesh.visible = t.dashTimer > 0 || (!t.isPlayer && t.score > playerScore);
    if (vis.haloMesh.visible) {
      vis.haloMat.color.setHex(t.isPlayer ? 0x38bdf8 : 0xef4444);
      vis.haloMesh.rotation.z += dt * 4;
    }
  }

  private createPropMesh(kind: PropKind): THREE.Object3D {
    const g = new THREE.Group();
    switch (kind) {
      case 'hay': {
        const mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.75, 0.75, 1.3, 10),
          new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.9 }),
        );
        mesh.rotation.z = Math.PI / 2;
        mesh.position.y = 0.75;
        mesh.castShadow = true;
        g.add(mesh);
        break;
      }
      case 'pumpkin': {
        const body = new THREE.Mesh(
          new THREE.SphereGeometry(0.65, 10, 8),
          new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.7 }),
        );
        body.scale.set(1.15, 0.85, 1.15);
        body.position.y = 0.55;
        body.castShadow = true;
        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.12, 0.35, 6),
          new THREE.MeshStandardMaterial({ color: 0x3f6212 }),
        );
        stem.position.y = 1.1;
        g.add(body, stem);
        break;
      }
      case 'fence': {
        const mat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.9 });
        for (const px of [-1.2, 0, 1.2]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.5, 0.24), mat);
          post.position.set(px, 0.75, 0);
          post.castShadow = true;
          g.add(post);
        }
        for (const ry of [0.55, 1.1]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.18, 0.14), mat);
          rail.position.set(0, ry, 0);
          g.add(rail);
        }
        break;
      }
      case 'sheep': {
        const wool = new THREE.Mesh(
          new THREE.BoxGeometry(1.15, 0.85, 1.4),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 }),
        );
        wool.position.y = 0.85;
        wool.castShadow = true;
        const head = new THREE.Mesh(
          new THREE.BoxGeometry(0.55, 0.55, 0.65),
          new THREE.MeshStandardMaterial({ color: 0x1e293b }),
        );
        head.position.set(0, 1.0, 0.85);
        g.add(wool, head);
        break;
      }
      case 'cow': {
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 1.15, 2.2),
          new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85 }),
        );
        body.position.y = 1.1;
        body.castShadow = true;
        const spot = new THREE.Mesh(
          new THREE.BoxGeometry(1.44, 0.55, 0.9),
          new THREE.MeshStandardMaterial({ color: 0x1e293b }),
        );
        spot.position.set(0, 1.25, 0.2);
        const head = new THREE.Mesh(
          new THREE.BoxGeometry(0.75, 0.75, 0.85),
          new THREE.MeshStandardMaterial({ color: 0x334155 }),
        );
        head.position.set(0, 1.35, 1.35);
        g.add(body, spot, head);
        break;
      }
      case 'tree': {
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.48, 2.2, 7),
          new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }),
        );
        trunk.position.y = 1.1;
        trunk.castShadow = true;
        const foliageMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.85, 3.0, 7), foliageMat);
        c1.position.y = 3.1;
        c1.castShadow = true;
        const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.4, 7), foliageMat);
        c2.position.y = 4.7;
        g.add(trunk, c1, c2);
        break;
      }
      case 'tractor': {
        const chassis = new THREE.Mesh(
          new THREE.BoxGeometry(2.1, 1.2, 3.2),
          new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }),
        );
        chassis.position.y = 1.15;
        chassis.castShadow = true;
        const cab = new THREE.Mesh(
          new THREE.BoxGeometry(1.75, 1.35, 1.5),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25 }),
        );
        cab.position.set(0, 2.2, -0.5);
        const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.8 });
        for (const wx of [-1.2, 1.2]) {
          const rear = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.45, 12), wheelMat);
          rear.rotation.z = Math.PI / 2;
          rear.position.set(wx, 0.85, -0.85);
          const front = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.35, 12), wheelMat);
          front.rotation.z = Math.PI / 2;
          front.position.set(wx, 0.55, 1.0);
          g.add(rear, front);
        }
        g.add(chassis, cab);
        break;
      }
      case 'barn': {
        const walls = new THREE.Mesh(
          new THREE.BoxGeometry(5.2, 3.6, 6.2),
          new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.75 }),
        );
        walls.position.y = 1.8;
        walls.castShadow = true;
        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(4.4, 2.6, 4),
          new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 }),
        );
        roof.rotation.y = Math.PI / 4;
        roof.position.y = 4.9;
        roof.castShadow = true;
        const door = new THREE.Mesh(
          new THREE.BoxGeometry(2.1, 2.5, 0.2),
          new THREE.MeshStandardMaterial({ color: 0xfef3c7 }),
        );
        door.position.set(0, 1.25, 3.12);
        g.add(walls, roof, door);
        break;
      }
      case 'windmill': {
        const tower = new THREE.Mesh(
          new THREE.CylinderGeometry(1.1, 2.2, 8.2, 8),
          new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.75 }),
        );
        tower.position.y = 4.1;
        tower.castShadow = true;
        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(1.45, 1.8, 8),
          new THREE.MeshStandardMaterial({ color: 0x1d4ed8 }),
        );
        cap.position.y = 9.1;
        const hub = new THREE.Group();
        hub.position.set(0, 7.6, 1.35);
        const bladeMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.5 });
        for (let i = 0; i < 4; i++) {
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.0, 0.14), bladeMat);
          blade.rotation.z = (i * Math.PI) / 2;
          blade.position.set(Math.sin((i * Math.PI) / 2) * 2.0, Math.cos((i * Math.PI) / 2) * 2.0, 0);
          hub.add(blade);
        }
        this.windmillBlades.push(hub);
        g.add(tower, cap, hub);
        break;
      }
      case 'golden_silo': {
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(2.1, 2.2, 7.4, 14),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.35, metalness: 0.65, roughness: 0.25 }),
        );
        cyl.position.y = 3.7;
        cyl.castShadow = true;
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(2.12, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
          new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.75, roughness: 0.2 }),
        );
        dome.position.y = 7.4;
        g.add(cyl, dome);
        break;
      }
      case 'barrel': {
        const drum = new THREE.Mesh(
          new THREE.CylinderGeometry(0.65, 0.65, 1.55, 10),
          new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.35, roughness: 0.5 }),
        );
        drum.position.y = 0.78;
        drum.castShadow = true;
        const stripe = new THREE.Mesh(
          new THREE.CylinderGeometry(0.68, 0.68, 0.32, 10),
          new THREE.MeshStandardMaterial({ color: 0xfacc15 }),
        );
        stripe.position.y = 0.78;
        g.add(drum, stripe);
        break;
      }
      case 'lightning_rod': {
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.45, 7.5, 8),
          new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.3 }),
        );
        pole.position.y = 3.75;
        pole.castShadow = true;
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.68, 10, 10),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.9 }),
        );
        orb.position.y = 7.6;
        g.add(pole, orb);
        break;
      }
    }
    return g;
  }

  dispose(): void {
    this.renderer.dispose();
  }
}
