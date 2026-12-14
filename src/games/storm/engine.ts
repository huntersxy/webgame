/* ────────────────────────────────────────────────────────────
 *  games/storm/engine.ts — 超大分区牧场、不可再生建筑、可再生低分 AI、生命与积分肉鸽引擎
 * ──────────────────────────────────────────────────────────── */

import {
  AI_ARCHETYPES,
  ARENA_HALF,
  BASE_MAX_LIVES,
  BUILDING_KINDS,
  computePlayerMods,
  DIFFICULTIES,
  getSkillThreshold,
  getTierForPower,
  MAX_ACTIVE_AI,
  MAX_ORBS,
  MIN_PREY_AI,
  PROP_SPECS,
  RELIC_BY_ID,
  RELICS,
} from './config';
import type {
  AIPersonality,
  DifficultyMode,
  FloatingEvent,
  GamePhase,
  LightningBoltEvent,
  OrbEntity,
  PlayerMods,
  ProjectileEntity,
  PropEntity,
  PropKind,
  RelicDef,
  RelicId,
  TornadoState,
} from './types';

export interface StormCallbacks {
  onConsume?: (combo: number, heavy: boolean, golden: boolean) => void;
  onDash?: () => void;
  onClash?: (won: boolean) => void;
  onExplosion?: () => void;
  onThunder?: () => void;
  onTierUp?: (tier: number, name: string) => void;
  onSkillReady?: (options: RelicDef[], skillLevel: number) => void;
  onGameOver?: () => void;
}

export class StormEngine {
  phase: GamePhase = 'title';
  difficulty: DifficultyMode = 'normal';
  elapsedTime = 0;
  lives = BASE_MAX_LIVES;
  maxLives = BASE_MAX_LIVES;
  skillLevel = 0;
  nextSkillThreshold = getSkillThreshold(0);
  coins = 0;
  bestScore = 0;
  maxComboReached = 1;
  devouredAiCount = 0;
  buildingsTotal = 0;
  buildingsRemaining = 0;

  player!: TornadoState;
  rivals: TornadoState[] = [];
  props: PropEntity[] = [];
  orbs: OrbEntity[] = [];
  projectiles: ProjectileEntity[] = [];
  floats: FloatingEvent[] = [];
  bolts: LightningBoltEvent[] = [];

  relics: Partial<Record<RelicId, number>> = {};
  mods: PlayerMods = computePlayerMods({});
  draftOptions: RelicDef[] = [];

  shake = 0;
  flashDamage = 0;

  private nextPropId = 1;
  private nextOrbId = 1;
  private nextProjId = 1;
  private nextFloatId = 1;
  private nextAiId = 1;
  private preySpawnTimer = 0;
  private apexSpawnTimer = 0;
  private staticTimer = 0;
  private inputDirX = 0;
  private inputDirZ = 0;
  private cb: StormCallbacks;

  constructor(callbacks: StormCallbacks = {}) {
    this.cb = callbacks;
    this.initTitleShowcase();
  }

  initTitleShowcase(): void {
    this.phase = 'title';
    this.elapsedTime = 0;
    this.lives = BASE_MAX_LIVES;
    this.maxLives = BASE_MAX_LIVES;
    this.skillLevel = 0;
    this.nextSkillThreshold = getSkillThreshold(0);
    this.coins = 0;
    this.devouredAiCount = 0;
    this.relics = {};
    this.mods = computePlayerMods(this.relics);
    this.buildOpenWorld();
  }

  startNewRun(difficulty: DifficultyMode): void {
    this.difficulty = difficulty;
    this.elapsedTime = 0;
    this.relics = {};
    this.mods = computePlayerMods(this.relics);
    this.maxLives = BASE_MAX_LIVES;
    this.lives = this.maxLives;
    this.skillLevel = 0;
    this.nextSkillThreshold = getSkillThreshold(0);
    this.coins = 0;
    this.maxComboReached = 1;
    this.devouredAiCount = 0;
    this.draftOptions = [];
    this.buildOpenWorld();
    this.phase = 'playing';
  }

  private buildOpenWorld(): void {
    this.props = [];
    this.orbs = [];
    this.projectiles = [];
    this.floats = [];
    this.bolts = [];
    this.rivals = [];
    this.nextPropId = 1;
    this.nextOrbId = 1;
    this.nextProjId = 1;
    this.nextAiId = 1;
    this.preySpawnTimer = 1.5;
    this.apexSpawnTimer = 12;
    this.staticTimer = 2.0;
    this.shake = 0;
    this.flashDamage = 0;

    // 玩家出生在中央丰收广场南侧大道，视野开阔且四周有新手农作物与低分小旋风
    this.player = this.createTornado({
      id: 'player',
      name: '风暴领主',
      isPlayer: true,
      color: 0x22d3ee,
      accent: 0xa5f3fc,
      x: 0,
      z: 22,
      power: 12,
      score: 120,
      aiSpeedScale: 1,
      aiAggression: 0,
    });

    // 手工规划 5 大主题区域（所有建筑与静态场景均为一次性不可再生资源）
    this.buildZoneCentralPlaza();
    this.buildZoneWestPastures();
    this.buildZoneEastPumpkinFarm();
    this.buildZoneNorthWindmillValley();
    this.buildZoneSouthIndustrialDepot();
    this.buildRoadsideLandmarks();

    // 统计不可再生建筑总数
    this.buildingsTotal = this.props.filter((p) => BUILDING_KINDS.has(p.kind)).length;
    this.buildingsRemaining = this.buildingsTotal;

    // 初始生态：14 只 AI 龙卷风（8 只可再生低分猎物 + 3 只中阶掠食者 + 2 只高分猎手 + 1 只风暴霸主）
    this.spawnInitialEcosystem();
  }

  private addProp(kind: PropKind, x: number, z: number, rotY = 0, scale = 1): void {
    const clampedX = Math.max(-ARENA_HALF + 5, Math.min(ARENA_HALF - 5, x));
    const clampedZ = Math.max(-ARENA_HALF + 5, Math.min(ARENA_HALF - 5, z));
    this.props.push({
      id: this.nextPropId++,
      kind,
      x: clampedX,
      z: clampedZ,
      y: 0,
      rotY,
      scale,
      vx: 0,
      vz: 0,
      capturedBy: null,
      orbitAngle: Math.random() * Math.PI * 2,
      orbitRadius: 2.5,
      orbitHeight: 1.5,
      orbitTimer: 0,
      consumed: false,
      wanderTimer: 1 + Math.random() * 2.5,
      wanderAngle: Math.random() * Math.PI * 2,
      homeX: clampedX,
      homeZ: clampedZ,
      golden: kind === 'golden_silo',
    });
  }

  /* ── 区域 1：中央丰收广场 (0, 0) ── */
  private buildZoneCentralPlaza(): void {
    // 广场正中黄金粮仓 + 周围 4 座对称红谷仓 + 4 台拖拉机
    this.addProp('golden_silo', 0, 0, 0, 1.15);
    const corners: [number, number][] = [
      [-18, -18],
      [18, -18],
      [-18, 18],
      [18, 18],
    ];
    for (const [cx, cz] of corners) {
      this.addProp('barn', cx, cz, Math.atan2(-cx, -cz), 1.0);
    }
    const tractorSpots: [number, number][] = [
      [-28, 0],
      [28, 0],
      [0, -28],
      [0, 34],
    ];
    for (const [tx, tz] of tractorSpots) {
      this.addProp('tractor', tx, tz, tx !== 0 ? Math.PI / 2 : 0, 1.0);
    }
    // 广场外环规整干草垛与金南瓜带（方便玩家前期起势）
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = 36;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (Math.abs(x) < 7 || Math.abs(z) < 7) continue;
      this.addProp(i % 2 === 0 ? 'hay' : 'pumpkin', x, z, a, 1.0);
    }
  }

  /* ── 区域 2：西区围栏牧场 (x: -140..-50, z: -90..90) ── */
  private buildZoneWestPastures(): void {
    const pens: { cx: number; cz: number; kind: 'sheep' | 'cow'; count: number }[] = [
      { cx: -82, cz: -46, kind: 'sheep', count: 6 },
      { cx: -82, cz: 46, kind: 'sheep', count: 6 },
      { cx: -124, cz: -46, kind: 'cow', count: 5 },
      { cx: -124, cz: 46, kind: 'cow', count: 5 },
    ];
    for (const pen of pens) {
      // 每个牧场配 1 座谷仓 + 四周木栅栏围成方框
      this.addProp('barn', pen.cx, pen.cz - 22, 0, 0.96);
      for (let i = -2; i <= 2; i++) {
        this.addProp('fence', pen.cx + i * 7, pen.cz + 16, 0, 1);
        if (i !== 0) {
          this.addProp('fence', pen.cx + i * 7, pen.cz - 14, 0, 1);
        }
      }
      for (let j = -1; j <= 1; j++) {
        this.addProp('fence', pen.cx - 17, pen.cz + j * 9, Math.PI / 2, 1);
        this.addProp('fence', pen.cx + 17, pen.cz + j * 9, Math.PI / 2, 1);
      }
      // 围栏内的牲畜与干草垛
      for (let k = 0; k < pen.count; k++) {
        const ang = (k / pen.count) * Math.PI * 2;
        this.addProp(pen.kind, pen.cx + Math.cos(ang) * 8, pen.cz + Math.sin(ang) * 7, ang, 1);
      }
      this.addProp('hay', pen.cx - 8, pen.cz + 8, 0.4, 1);
      this.addProp('hay', pen.cx + 8, pen.cz + 8, 1.1, 1);
    }
    // 西部尽头黄金粮仓地标
    this.addProp('golden_silo', -144, 0, 0, 1.12);
    this.addProp('tractor', -104, 0, Math.PI / 2, 1.0);
  }

  /* ── 区域 3：东区南瓜种植园与松林防风带 (x: 52..145, z: -88..88) ── */
  private buildZoneEastPumpkinFarm(): void {
    // 规整的 5 行 × 6 列南瓜田（北块）与 5 行 × 6 列干草田（南块）
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 5; col++) {
        const px = 64 + col * 12;
        const pz = -72 + row * 12;
        this.addProp('pumpkin', px, pz, (row + col) * 0.4, 1.05);
      }
    }
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 5; col++) {
        const hx = 64 + col * 12;
        const hz = 32 + row * 12;
        this.addProp(col % 2 === 0 ? 'hay' : 'pumpkin', hx, hz, 0, 1.0);
      }
    }
    // 农田东缘松树防风林（双排整齐排列）
    for (let z = -84; z <= 84; z += 14) {
      if (Math.abs(z) < 12) continue;
      this.addProp('tree', 136, z, z * 0.1, 1.05);
      this.addProp('tree', 148, z + 6, z * 0.13, 1.1);
    }
    // 农机作业站与谷仓
    this.addProp('barn', 92, -16, Math.PI / 2, 1.02);
    this.addProp('barn', 92, 16, Math.PI / 2, 1.02);
    this.addProp('tractor', 74, -14, 0, 1.0);
    this.addProp('tractor', 74, 14, Math.PI, 1.0);
    this.addProp('golden_silo', 124, 0, 0, 1.12);
  }

  /* ── 区域 4：北区风车高地 (x: -110..110, z: -146..-68) ── */
  private buildZoneNorthWindmillValley(): void {
    // 两排宏伟风车阵列
    const xs = [-96, -54, -18, 18, 54, 96];
    for (const wx of xs) {
      this.addProp('windmill', wx, -124, 0, 1.06);
    }
    for (const wx of [-74, -36, 36, 74]) {
      this.addProp('windmill', wx, -88, 0.2, 1.0);
    }
    // 风车谷中央黄金粮仓 + 补给干草与羊群
    this.addProp('golden_silo', 0, -138, 0, 1.18);
    for (const sx of [-42, -16, 16, 42]) {
      this.addProp('sheep', sx, -106, 0, 1.0);
      this.addProp('hay', sx, -76, 0.5, 1.0);
    }
    // 北坡松树排
    for (let x = -112; x <= 112; x += 22) {
      this.addProp('tree', x, -146, x * 0.05, 1.08);
    }
  }

  /* ── 区域 5：南区工业仓与雷电实验站 (x: -110..110, z: 72..146) ── */
  private buildZoneSouthIndustrialDepot(): void {
    // 对称仓库群
    for (const bx of [-86, -42, 42, 86]) {
      this.addProp('barn', bx, 118, Math.PI, 1.05);
      this.addProp('tractor', bx, 96, 0, 1.02);
    }
    // 高压避雷塔矩阵（高分但带雷击风险）
    const rods: [number, number][] = [
      [-64, 134],
      [-22, 134],
      [22, 134],
      [64, 134],
      [-22, 92],
      [22, 92],
    ];
    for (const [rx, rz] of rods) {
      this.addProp('lightning_rod', rx, rz, 0, 1.0);
    }
    // 策略性炸药桶堆（可被吸入或引爆）
    const barrels: [number, number][] = [
      [-52, 108],
      [-32, 108],
      [32, 108],
      [52, 108],
      [0, 104],
      [0, 128],
    ];
    for (const [bx, bz] of barrels) {
      this.addProp('barrel', bx, bz, 0, 1.0);
    }
    this.addProp('golden_silo', 0, 142, 0, 1.18);
  }

  /* ── 十字主干道沿线行道树与路标干草 ── */
  private buildRoadsideLandmarks(): void {
    for (const dist of [52, 74, 96, 118]) {
      // 东西大道两侧行道树
      this.addProp('tree', -dist, -12, 0, 0.95);
      this.addProp('tree', -dist, 12, 0, 0.95);
      this.addProp('tree', dist, -12, 0, 0.95);
      this.addProp('tree', dist, 12, 0, 0.95);
      // 南北大道两侧干草垛
      this.addProp('hay', -12, -dist, 0.2, 0.95);
      this.addProp('hay', 12, -dist, 0.2, 0.95);
      this.addProp('hay', -12, dist, 0.2, 0.95);
      this.addProp('hay', 12, dist, 0.2, 0.95);
    }
  }

  private spawnInitialEcosystem(): void {
    // 8 只初始低分猎物 AI（分数低于玩家初始 120 分，开局即可追猎）
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + 0.25;
      const dist = 48 + (i % 3) * 32;
      this.spawnAI('prey', Math.cos(ang) * dist, Math.sin(ang) * dist, 55 + i * 7);
    }
    // 3 只中阶采食者（稍高于开局分，吃几堆农作物即可反杀）
    this.spawnAI('forager', -95, -20, 260);
    this.spawnAI('forager', 95, -30, 320);
    this.spawnAI('forager', 10, -108, 390);

    // 2 只高分猎手（中期威胁）
    this.spawnAI('hunter', -110, 95, 780);
    this.spawnAI('hunter', 110, 95, 960);

    // 1 只风暴霸主（终极高分威慑，后期成长后可反杀）
    this.spawnAI('boss', 0, -125, 1850);
  }

  private spawnAI(personality: AIPersonality, x: number, z: number, score: number): TornadoState {
    const arch = AI_ARCHETYPES[personality];
    const diff = DIFFICULTIES[this.difficulty];
    const adjScore = Math.max(35, Math.round(score * (personality === 'prey' ? 1 : diff.dangerScoreMul)));
    const power = Math.max(4, Math.min(580, Math.pow(adjScore / 9.5, 0.95)));
    const name = arch.names[(this.nextAiId - 1) % arch.names.length];
    const ai = this.createTornado({
      id: `ai_${this.nextAiId++}`,
      name,
      isPlayer: false,
      color: arch.color,
      accent: arch.accent,
      personality,
      x: Math.max(-ARENA_HALF + 12, Math.min(ARENA_HALF - 12, x)),
      z: Math.max(-ARENA_HALF + 12, Math.min(ARENA_HALF - 12, z)),
      power,
      score: adjScore,
      aiSpeedScale: arch.speedScale * diff.aiSpeedMul,
      aiAggression: arch.aggression,
    });
    this.rivals.push(ai);
    return ai;
  }

  private pickSafeSpawnPos(minDistFromPlayer: number): { x: number; z: number } {
    for (let attempt = 0; attempt < 24; attempt++) {
      const x = (Math.random() * 2 - 1) * (ARENA_HALF - 18);
      const z = (Math.random() * 2 - 1) * (ARENA_HALF - 18);
      if (Math.hypot(x - this.player.x, z - this.player.z) >= minDistFromPlayer) {
        return { x, z };
      }
    }
    const ang = Math.random() * Math.PI * 2;
    return {
      x: Math.max(-ARENA_HALF + 16, Math.min(ARENA_HALF - 16, this.player.x + Math.cos(ang) * minDistFromPlayer)),
      z: Math.max(-ARENA_HALF + 16, Math.min(ARENA_HALF - 16, this.player.z + Math.sin(ang) * minDistFromPlayer)),
    };
  }

  private createTornado(opts: {
    id: string;
    name: string;
    isPlayer: boolean;
    color: number;
    accent: number;
    personality?: AIPersonality;
    x: number;
    z: number;
    power: number;
    score: number;
    aiSpeedScale: number;
    aiAggression: number;
  }): TornadoState {
    const tierCfg = getTierForPower(opts.power);
    return {
      id: opts.id,
      name: opts.name,
      isPlayer: opts.isPlayer,
      color: opts.color,
      accent: opts.accent,
      personality: opts.personality,
      x: opts.x,
      z: opts.z,
      vx: 0,
      vz: 0,
      power: opts.power,
      tier: tierCfg.tier,
      score: opts.score,
      energy: 100,
      maxEnergy: 100,
      dashCooldown: 0,
      dashTimer: 0,
      stunTimer: 0,
      invulnTimer: opts.isPlayer ? 1.5 : 0,
      combo: 0,
      comboTimer: 0,
      aiSpeedScale: opts.aiSpeedScale,
      aiAggression: opts.aiAggression,
      aiDecisionTimer: 0.4 + Math.random() * 0.8,
      aiTargetX: opts.x,
      aiTargetZ: opts.z,
      alive: true,
    };
  }

  setInputDirection(dx: number, dz: number): void {
    const len = Math.hypot(dx, dz);
    if (len > 0.001) {
      this.inputDirX = dx / len;
      this.inputDirZ = dz / len;
    } else {
      this.inputDirX = 0;
      this.inputDirZ = 0;
    }
  }

  triggerDash(): boolean {
    if (this.phase !== 'playing') return false;
    const p = this.player;
    const cost = Math.round(30 * this.mods.dashCostMul);
    if (p.dashCooldown > 0 || p.energy < cost || p.stunTimer > 0) return false;
    p.energy = Math.max(0, p.energy - cost);
    p.dashTimer = 0.44;
    p.dashCooldown = 2.0 * this.mods.dashCooldownMul;
    this.cb.onDash?.();
    this.shake = Math.max(this.shake, 0.22);
    if (this.mods.debrisCannon > 0) {
      this.fireDebrisProjectiles(p, this.mods.debrisCannon + 1);
    }
    return true;
  }

  private fireDebrisProjectiles(owner: TornadoState, count: number): void {
    let dirX = this.inputDirX;
    let dirZ = this.inputDirZ;
    if (Math.hypot(dirX, dirZ) < 0.1) {
      const vLen = Math.hypot(owner.vx, owner.vz);
      if (vLen > 0.5) {
        dirX = owner.vx / vLen;
        dirZ = owner.vz / vLen;
      } else {
        dirX = 0;
        dirZ = -1;
      }
    }
    const baseAngle = Math.atan2(dirZ, dirX);
    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * 0.22;
      const a = baseAngle + offset;
      this.projectiles.push({
        id: this.nextProjId++,
        ownerId: owner.id,
        kind: i % 2 === 0 ? 'barrel' : 'hay',
        x: owner.x + Math.cos(a) * 2.4,
        y: 2.2,
        z: owner.z + Math.sin(a) * 2.4,
        vx: Math.cos(a) * 44,
        vz: Math.sin(a) * 44,
        rot: 0,
        explosive: i % 2 === 0,
        life: 1.8,
      });
    }
  }

  private rollDraftOptions(): RelicDef[] {
    const eligible = RELICS.filter((r) => (this.relics[r.id] ?? 0) < r.maxStacks);
    const pool = [...eligible];
    const picked: RelicDef[] = [];
    while (picked.length < 3 && pool.length > 0) {
      const weights = pool.map((r) => (r.rarity === 'common' ? 5 : r.rarity === 'rare' ? 3.5 : 2.2));
      const total = weights.reduce((a, b) => a + b, 0);
      let roll = Math.random() * total;
      let idx = 0;
      for (let i = 0; i < pool.length; i++) {
        roll -= weights[i];
        if (roll <= 0) {
          idx = i;
          break;
        }
      }
      picked.push(pool.splice(idx, 1)[0]);
    }
    return picked;
  }

  pickRelic(id: RelicId): void {
    if (this.phase !== 'draft') return;
    const def = RELIC_BY_ID[id];
    if (!def) return;
    this.relics[id] = (this.relics[id] ?? 0) + 1;
    this.mods = computePlayerMods(this.relics);
    if (id === 'storm_heart') {
      this.maxLives = BASE_MAX_LIVES + this.mods.bonusLives;
      this.lives = Math.min(this.maxLives, this.lives + 1);
      this.spawnFloat(this.player.x, 7.5, this.player.z, '生命上限 +1 ♥', '#fb7185');
    }
    this.skillLevel += 1;
    this.nextSkillThreshold = getSkillThreshold(this.skillLevel);
    this.draftOptions = [];
    this.phase = 'playing';
  }

  togglePause(): void {
    if (this.phase === 'playing') this.phase = 'paused';
    else if (this.phase === 'paused') this.phase = 'playing';
  }

  step(rawDt: number): void {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.shake = Math.max(0, this.shake - dt * 1.8);
    this.flashDamage = Math.max(0, this.flashDamage - dt * 2.4);

    if (this.phase === 'title') {
      this.stepTitleAmbient(dt);
      return;
    }
    if (this.phase !== 'playing') return;

    this.elapsedTime += dt;

    // 1. 玩家与存活 AI 更新
    this.updatePlayer(dt);
    for (const ai of this.rivals) {
      if (ai.alive) this.updateAI(ai, dt);
    }

    // 2. 龙卷风之间吞噬 / 撞击判定（核心：吃低分、碰高分掉命）
    this.resolveTornadoInteractions();

    // 清理已被吞噬的 AI
    this.rivals = this.rivals.filter((r) => r.alive);

    // 3. 持续刷新低分 AI 作为可再生资源（建筑绝不刷新）
    this.maintainRenewableEcosystem(dt);

    // 4. 静态物体吸附与吞噬
    this.updateProps(dt);

    // 5. 能量球与破片炮弹
    this.updateOrbs(dt);
    this.updateProjectiles(dt);

    // 6. 静电风暴技能
    if (this.mods.staticInterval > 0) {
      this.staticTimer -= dt;
      if (this.staticTimer <= 0) {
        this.staticTimer = this.mods.staticInterval;
        this.castStaticLightning();
      }
    }

    // 7. 视觉飘字与闪电寿命
    for (const f of this.floats) {
      f.age += dt;
      f.y += dt * 3.8;
    }
    this.floats = this.floats.filter((f) => f.age < f.maxAge);
    for (const b of this.bolts) b.age += dt;
    this.bolts = this.bolts.filter((b) => b.age < 0.45);

    // 8. 积分达标触发肉鸽三选一技能
    if (this.player.score > this.bestScore) {
      this.bestScore = this.player.score;
    }
    if (this.player.score >= this.nextSkillThreshold) {
      const options = this.rollDraftOptions();
      if (options.length > 0) {
        this.draftOptions = options;
        this.phase = 'draft';
        this.cb.onSkillReady?.(options, this.skillLevel + 1);
      } else {
        this.skillLevel += 1;
        this.nextSkillThreshold = getSkillThreshold(this.skillLevel);
      }
    }
  }

  private stepTitleAmbient(dt: number): void {
    const t = performance.now() * 0.00028;
    this.player.x = Math.cos(t) * 28;
    this.player.z = Math.sin(t) * 28;
    for (let i = 0; i < this.rivals.length; i++) {
      const ai = this.rivals[i];
      const ang = t * (0.65 + (i % 4) * 0.14) + i * 1.1;
      const rad = 52 + (i % 4) * 24;
      ai.x = Math.cos(ang) * rad;
      ai.z = Math.sin(ang) * rad;
    }
    for (const p of this.props) {
      if (PROP_SPECS[p.kind].wanders) {
        p.wanderTimer -= dt;
        if (p.wanderTimer <= 0) {
          p.wanderTimer = 2 + Math.random() * 2;
          p.wanderAngle += (Math.random() - 0.5) * 1.4;
        }
        p.x += Math.cos(p.wanderAngle) * dt * 1.4;
        p.z += Math.sin(p.wanderAngle) * dt * 1.4;
      }
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const tierCfg = getTierForPower(p.power);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.stunTimer = Math.max(0, p.stunTimer - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.energy = Math.min(p.maxEnergy, p.energy + dt * 14);
    if (p.comboTimer > 0) {
      p.comboTimer = Math.max(0, p.comboTimer - dt);
      if (p.comboTimer === 0) p.combo = 0;
    }

    const baseSpeed = tierCfg.speed * this.mods.speedMul;
    const speed = p.stunTimer > 0 ? baseSpeed * 0.25 : p.dashTimer > 0 ? baseSpeed * 1.88 : baseSpeed;
    const targetVx = this.inputDirX * speed;
    const targetVz = this.inputDirZ * speed;
    const accel = p.dashTimer > 0 ? 15 : 9.5;
    p.vx += (targetVx - p.vx) * Math.min(1, dt * accel);
    p.vz += (targetVz - p.vz) * Math.min(1, dt * accel);
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    this.clampArena(p, tierCfg.radius);
  }

  private updateAI(ai: TornadoState, dt: number): void {
    const tierCfg = getTierForPower(ai.power);
    ai.dashCooldown = Math.max(0, ai.dashCooldown - dt);
    ai.dashTimer = Math.max(0, ai.dashTimer - dt);
    ai.stunTimer = Math.max(0, ai.stunTimer - dt);
    ai.invulnTimer = Math.max(0, ai.invulnTimer - dt);
    ai.energy = Math.min(ai.maxEnergy, ai.energy + dt * 10);
    if (ai.comboTimer > 0) {
      ai.comboTimer = Math.max(0, ai.comboTimer - dt);
      if (ai.comboTimer === 0) ai.combo = 0;
    }

    ai.aiDecisionTimer -= dt;
    if (ai.aiDecisionTimer <= 0) {
      ai.aiDecisionTimer = 0.45 + Math.random() * 0.5;
      this.chooseAITarget(ai);
    }

    const dx = ai.aiTargetX - ai.x;
    const dz = ai.aiTargetZ - ai.z;
    const dist = Math.hypot(dx, dz);
    const dirX = dist > 0.5 ? dx / dist : 0;
    const dirZ = dist > 0.5 ? dz / dist : 0;

    const baseSpeed = tierCfg.speed * ai.aiSpeedScale;
    const speed = ai.stunTimer > 0 ? baseSpeed * 0.2 : ai.dashTimer > 0 ? baseSpeed * 1.55 : baseSpeed;
    ai.vx += (dirX * speed - ai.vx) * Math.min(1, dt * 6.0);
    ai.vz += (dirZ * speed - ai.vz) * Math.min(1, dt * 6.0);
    ai.x += ai.vx * dt;
    ai.z += ai.vz * dt;
    this.clampArena(ai, tierCfg.radius);
  }

  private chooseAITarget(ai: TornadoState): void {
    const distToPlayer = Math.hypot(this.player.x - ai.x, this.player.z - ai.z);
    const playerCanEatMe = this.player.score >= ai.score;

    // 如果玩家分数高于自己且在警戒距离内，猎物与采食者会尝试逃跑
    if (playerCanEatMe && distToPlayer < (ai.personality === 'prey' ? 30 : 24)) {
      const awayX = ai.x - this.player.x;
      const awayZ = ai.z - this.player.z;
      const len = Math.max(0.1, Math.hypot(awayX, awayZ));
      ai.aiTargetX = Math.max(-ARENA_HALF + 14, Math.min(ARENA_HALF - 14, ai.x + (awayX / len) * 32));
      ai.aiTargetZ = Math.max(-ARENA_HALF + 14, Math.min(ARENA_HALF - 14, ai.z + (awayZ / len) * 32));
      return;
    }

    // 如果自己分数高于玩家且具有攻击性，靠近时主动追猎玩家
    if (!playerCanEatMe && ai.aiAggression > 0.35 && distToPlayer < (ai.personality === 'boss' ? 55 : 40)) {
      ai.aiTargetX = this.player.x;
      ai.aiTargetZ = this.player.z;
      if (distToPlayer < 22 && ai.dashCooldown <= 0 && ai.energy >= 45 && ai.personality !== 'prey') {
        ai.energy -= 45;
        ai.dashTimer = 0.36;
        ai.dashCooldown = 4.2;
      }
      return;
    }

    // 猎手/霸主也会顺路吃附近的小型猎物 AI
    if (ai.personality === 'hunter' || ai.personality === 'boss') {
      let bestPrey: TornadoState | null = null;
      let bestDist = 42;
      for (const other of this.rivals) {
        if (!other.alive || other.id === ai.id || ai.score <= other.score * 1.2) continue;
        const d = Math.hypot(other.x - ai.x, other.z - ai.z);
        if (d < bestDist) {
          bestDist = d;
          bestPrey = other;
        }
      }
      if (bestPrey) {
        ai.aiTargetX = bestPrey.x;
        ai.aiTargetZ = bestPrey.z;
        return;
      }
    }

    // 否则寻找附近可吞噬的建筑或农作物（猎物主要吃小型物）
    let bestScore = -1;
    let tx = (Math.random() * 2 - 1) * (ARENA_HALF - 20);
    let tz = (Math.random() * 2 - 1) * (ARENA_HALF - 20);
    const maxTier = ai.personality === 'prey' ? 1 : ai.tier;

    for (let i = 0; i < this.props.length; i += 2) {
      const prop = this.props[i];
      if (prop.consumed || prop.capturedBy) continue;
      const spec = PROP_SPECS[prop.kind];
      if (spec.tier > maxTier || spec.hazard) continue;
      const d = Math.hypot(prop.x - ai.x, prop.z - ai.z);
      if (d > 75) continue;
      const s = spec.score / (d + 8);
      if (s > bestScore) {
        bestScore = s;
        tx = prop.x;
        tz = prop.z;
      }
    }
    ai.aiTargetX = tx;
    ai.aiTargetZ = tz;
  }

  private resolveTornadoInteractions(): void {
    const p = this.player;
    const pRad = getTierForPower(p.power).radius;

    // 1. 玩家与所有 AI 判定
    for (const ai of this.rivals) {
      if (!ai.alive) continue;
      const aiRad = getTierForPower(ai.power).radius;
      const dx = ai.x - p.x;
      const dz = ai.z - p.z;
      const dist = Math.hypot(dx, dz);
      const touchDist = (pRad + aiRad) * 0.96;
      if (dist >= touchDist) continue;

      if (p.score >= ai.score) {
        // 玩家分数 >= AI 分数：直接吞噬低分 AI 获得丰厚分数与成长！
        ai.alive = false;
        this.devouredAiCount += 1;
        const scoreGain = Math.max(95, Math.round((ai.score * 0.42 + 65) * this.mods.clashPlunderMul));
        const powerGain = Math.max(10, Math.min(48, Math.round((ai.power * 0.28 + 6) * this.mods.growthMul)));
        const coinGain = Math.max(12, Math.round(ai.score * 0.08));
        p.score += scoreGain;
        p.combo += 2;
        p.comboTimer = 3.2 + this.mods.comboDurationAdd;
        if (p.combo > this.maxComboReached) this.maxComboReached = p.combo;
        this.coins += coinGain;
        this.addPower(p, powerGain);
        this.spawnOrbBurst(ai.x, ai.z, 3, Math.round(scoreGain * 0.12));
        this.spawnFloat(ai.x, 7.5, ai.z, `吞噬 ${ai.name} +${scoreGain}!`, '#4ade80');
        this.cb.onClash?.(true);
        this.shake = Math.max(this.shake, 0.38);
      } else {
        // 碰到高分 AI：扣除 1 条命 + 强力弹开 + 较长无敌保护时间
        const nx = dist > 0.01 ? dx / dist : 1;
        const nz = dist > 0.01 ? dz / dist : 0;
        const overlap = touchDist - dist + 2.2;
        p.x -= nx * overlap;
        p.z -= nz * overlap;
        p.vx = -nx * 36;
        p.vz = -nz * 36;
        ai.vx = nx * 12;
        ai.vz = nz * 12;

        if (p.invulnTimer <= 0) {
          this.lives = Math.max(0, this.lives - 1);
          p.invulnTimer = 2.4 + this.mods.clashResist * 1.4;
          p.stunTimer = Math.max(0.12, 0.28 - this.mods.clashResist * 0.14);
          p.combo = 0;
          p.comboTimer = 0;
          this.flashDamage = 0.85;
          this.shake = Math.max(this.shake, 0.65);
          this.spawnFloat(p.x, 8.0, p.z, `遭遇高分风暴 -1♥`, '#fb7185');
          this.cb.onClash?.(false);

          if (this.lives <= 0) {
            this.phase = 'gameover';
            this.cb.onGameOver?.();
            return;
          }
        }
      }
    }

    // 2. AI 之间弱肉强食（大 AI 吃小 AI，让地图生态动态演进）
    for (let i = 0; i < this.rivals.length; i++) {
      const a = this.rivals[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.rivals.length; j++) {
        const b = this.rivals[j];
        if (!b.alive) continue;
        const rA = getTierForPower(a.power).radius;
        const rB = getTierForPower(b.power).radius;
        const dist = Math.hypot(b.x - a.x, b.z - a.z);
        if (dist >= (rA + rB) * 0.82) continue;
        if (a.score > b.score * 1.35) {
          b.alive = false;
          a.score += Math.round(b.score * 0.28);
          this.addPower(a, Math.min(18, b.power * 0.15));
        } else if (b.score > a.score * 1.35) {
          a.alive = false;
          b.score += Math.round(a.score * 0.28);
          this.addPower(b, Math.min(18, a.power * 0.15));
          break;
        }
      }
    }
  }

  private maintainRenewableEcosystem(dt: number): void {
    const diff = DIFFICULTIES[this.difficulty];
    // 1. 持续刷新低分猎物 AI 作为可再生资源
    const preyCount = this.rivals.filter((r) => r.score < this.player.score).length;
    this.preySpawnTimer -= dt;
    if (this.preySpawnTimer <= 0 && this.rivals.length < MAX_ACTIVE_AI) {
      this.preySpawnTimer = preyCount < MIN_PREY_AI ? diff.preySpawnInterval * 0.55 : diff.preySpawnInterval;
      const pos = this.pickSafeSpawnPos(46);
      // 刷新分数明确低于玩家当前分数的低分龙卷风（35% ~ 78% 玩家分，保底 45 分）
      const targetScore = Math.max(45, Math.round(this.player.score * (0.35 + Math.random() * 0.43)));
      this.spawnAI('prey', pos.x, pos.z, targetScore);
    }

    // 2. 维持少量中高分威胁（保持博弈感与地图生态平衡）
    this.apexSpawnTimer -= dt;
    if (this.apexSpawnTimer <= 0 && this.rivals.length < MAX_ACTIVE_AI) {
      this.apexSpawnTimer = 14;
      const dangerCount = this.rivals.filter((r) => r.score > this.player.score).length;
      if (dangerCount < 3) {
        const pos = this.pickSafeSpawnPos(85);
        const isBoss = dangerCount === 0 && Math.random() < 0.35;
        const mult = isBoss ? 1.55 + Math.random() * 0.35 : 1.18 + Math.random() * 0.25;
        this.spawnAI(isBoss ? 'boss' : 'hunter', pos.x, pos.z, Math.round(Math.max(320, this.player.score * mult)));
      }
    }
  }

  private updateProps(dt: number): void {
    const allTornadoes = [this.player, ...this.rivals];
    const diff = DIFFICULTIES[this.difficulty];

    for (const p of this.props) {
      if (p.consumed) continue;
      const spec = PROP_SPECS[p.kind];

      if (p.capturedBy) {
        const owner = allTornadoes.find((t) => t.id === p.capturedBy && t.alive);
        if (!owner) {
          p.capturedBy = null;
          p.y = 0;
          continue;
        }
        p.orbitTimer += dt;
        p.orbitAngle += dt * 7.8;
        p.orbitRadius = Math.max(0.4, p.orbitRadius - dt * 5.2);
        p.orbitHeight += dt * 5.8;
        p.x = owner.x + Math.cos(p.orbitAngle) * p.orbitRadius;
        p.z = owner.z + Math.sin(p.orbitAngle) * p.orbitRadius;
        p.y = p.orbitHeight;
        p.rotY += dt * 11;
        if (p.orbitTimer >= 0.44) {
          this.finishConsumeProp(p, owner, diff.aiGrowthMul);
        }
        continue;
      }

      // 牲畜在所属牧场围栏附近悠闲游荡
      if (spec.wanders) {
        p.wanderTimer -= dt;
        if (p.wanderTimer <= 0) {
          p.wanderTimer = 1.6 + Math.random() * 2.4;
          const backDx = p.homeX - p.x;
          const backDz = p.homeZ - p.z;
          if (Math.hypot(backDx, backDz) > 14) {
            p.wanderAngle = Math.atan2(backDz, backDx);
          } else {
            p.wanderAngle += (Math.random() - 0.5) * 1.8;
          }
        }
        p.x += Math.cos(p.wanderAngle) * dt * 1.8;
        p.z += Math.sin(p.wanderAngle) * dt * 1.8;
        p.rotY = -p.wanderAngle;
      }

      // 检测龙卷风吸附
      for (const t of allTornadoes) {
        if (!t.alive || t.tier < spec.tier) continue;
        const tierCfg = getTierForPower(t.power);
        const suction = tierCfg.suction * (t.isPlayer ? this.mods.suctionMul : 0.88);
        const dx = t.x - p.x;
        const dz = t.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < suction + spec.radius) {
          const pull = (1 - dist / (suction + spec.radius + 0.1)) * 22 * dt;
          p.x += (dx / Math.max(0.1, dist)) * pull;
          p.z += (dz / Math.max(0.1, dist)) * pull;
          if (dist < tierCfg.radius + spec.radius * 0.92) {
            p.capturedBy = t.id;
            p.orbitAngle = Math.atan2(p.z - t.z, p.x - t.x);
            p.orbitRadius = Math.max(1.2, dist);
            p.orbitHeight = 0.7;
            p.orbitTimer = 0;
            break;
          }
        }
      }
    }
  }

  private finishConsumeProp(p: PropEntity, owner: TornadoState, aiGrowthMul: number): void {
    p.consumed = true;
    const spec = PROP_SPECS[p.kind];
    if (BUILDING_KINDS.has(p.kind)) {
      this.buildingsRemaining = Math.max(0, this.buildingsRemaining - 1);
    }

    if (spec.hazard === 'explosive') {
      this.triggerExplosion(owner.x, owner.z, owner.id);
    } else if (spec.hazard === 'stun' && !(owner.isPlayer && this.mods.clashResist >= 0.35)) {
      owner.stunTimer = Math.max(owner.stunTimer, 0.75);
      this.bolts.push({ x: owner.x, z: owner.z, age: 0 });
      this.cb.onThunder?.();
      if (owner.isPlayer) {
        this.spawnFloat(owner.x, 6.2, owner.z, '高压电麻痹!', '#facc15');
      }
    }

    owner.combo += 1;
    owner.comboTimer = 2.9 + (owner.isPlayer ? this.mods.comboDurationAdd : 0);
    const maxCap = owner.isPlayer ? this.mods.maxComboCap : 2.0;
    const comboMul = Math.min(maxCap, 1 + owner.combo * 0.14);
    if (owner.isPlayer && owner.combo > this.maxComboReached) {
      this.maxComboReached = owner.combo;
    }

    const heavy = spec.tier >= 3;
    const bonusMul = owner.isPlayer && (heavy || p.golden) ? this.mods.goldenBonusMul : 1;
    const scoreGain = Math.round(spec.score * comboMul * bonusMul);
    const growthGain = spec.growth * (owner.isPlayer ? this.mods.growthMul : aiGrowthMul);

    owner.score += scoreGain;
    this.addPower(owner, growthGain);

    if (owner.isPlayer) {
      const coinGain = Math.round(spec.coins * (heavy ? 1 + this.mods.heavyCoinBonus : 1));
      this.coins += coinGain;
      this.cb.onConsume?.(owner.combo, heavy, !!p.golden);
      if (heavy || p.golden) {
        this.shake = Math.max(this.shake, p.golden ? 0.36 : 0.22);
        this.spawnFloat(owner.x, 6.4, owner.z, `${spec.label} +${scoreGain}`, p.golden ? '#fde047' : '#38bdf8');
      }
    }
  }

  private triggerExplosion(x: number, z: number, sourceId: string): void {
    this.cb.onExplosion?.();
    this.shake = Math.max(this.shake, 0.45);
    this.spawnFloat(x, 6.8, z, '轰隆！炸药引爆', '#fb923c');
    for (const t of [this.player, ...this.rivals]) {
      if (!t.alive || t.id === sourceId) continue;
      const dx = t.x - x;
      const dz = t.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist < 16) {
        const nx = dx / Math.max(0.1, dist);
        const nz = dz / Math.max(0.1, dist);
        t.vx += nx * 28;
        t.vz += nz * 28;
        if (!t.isPlayer) {
          t.stunTimer = Math.max(t.stunTimer, 1.3);
          t.score = Math.max(30, Math.round(t.score * 0.85));
        }
      }
    }
  }

  private castStaticLightning(): void {
    let target: TornadoState | null = null;
    let bestDist = 38;
    for (const ai of this.rivals) {
      if (!ai.alive) continue;
      const d = Math.hypot(ai.x - this.player.x, ai.z - this.player.z);
      if (d < bestDist) {
        bestDist = d;
        target = ai;
      }
    }
    if (!target) return;
    this.bolts.push({ x: target.x, z: target.z, age: 0 });
    this.cb.onThunder?.();
    const drain = Math.max(35, Math.round(target.score * 0.12));
    target.score = Math.max(30, target.score - drain);
    target.power = Math.max(5, target.power - 8);
    target.stunTimer = Math.max(target.stunTimer, 0.9);
    this.spawnOrbBurst(target.x, target.z, 2, Math.round(drain * 0.4));
    this.spawnFloat(target.x, 7.0, target.z, `静电雷击 -${drain}分`, '#fde047');
  }

  private addPower(t: TornadoState, amount: number): void {
    const prevTier = t.tier;
    t.power = Math.min(720, t.power + amount);
    const nextCfg = getTierForPower(t.power);
    t.tier = nextCfg.tier;
    if (t.isPlayer && t.tier > prevTier) {
      this.cb.onTierUp?.(t.tier, nextCfg.name);
      this.spawnFloat(t.x, 8.2, t.z, `进阶 ${nextCfg.name} Lv.${t.tier}!`, '#38bdf8');
      this.shake = Math.max(this.shake, 0.42);
    }
  }

  private spawnOrbBurst(x: number, z: number, count: number, valueEach: number): void {
    for (let i = 0; i < count; i++) {
      if (this.orbs.length >= MAX_ORBS) break;
      const a = Math.random() * Math.PI * 2;
      const spd = 7 + Math.random() * 9;
      this.orbs.push({
        id: this.nextOrbId++,
        x,
        z,
        y: 1.8,
        vx: Math.cos(a) * spd,
        vz: Math.sin(a) * spd,
        value: Math.max(18, valueEach),
        coins: 4,
        life: 16,
      });
    }
  }

  private updateOrbs(dt: number): void {
    const p = this.player;
    const pRad = getTierForPower(p.power).radius;
    for (const o of this.orbs) {
      o.life -= dt;
      o.vx *= Math.pow(0.18, dt);
      o.vz *= Math.pow(0.18, dt);
      o.x += o.vx * dt;
      o.z += o.vz * dt;
      o.y = 1.1 + Math.sin(o.life * 5 + o.id) * 0.35;

      const dx = p.x - o.x;
      const dz = p.z - o.z;
      const d = Math.hypot(dx, dz);
      if (d < this.mods.magnetRange + pRad) {
        const pull = 28 * dt;
        o.x += (dx / Math.max(0.1, d)) * pull;
        o.z += (dz / Math.max(0.1, d)) * pull;
      }
      if (d < pRad + 1.5) {
        o.life = 0;
        p.score += o.value;
        this.coins += o.coins;
        p.energy = Math.min(p.maxEnergy, p.energy + 10);
        this.addPower(p, 2.8 * this.mods.growthMul);
        this.cb.onConsume?.(p.combo, false, false);
      }
    }
    this.orbs = this.orbs.filter((o) => o.life > 0);
  }

  private updateProjectiles(dt: number): void {
    for (const proj of this.projectiles) {
      proj.life -= dt;
      proj.x += proj.vx * dt;
      proj.z += proj.vz * dt;
      proj.rot += dt * 10;
      for (const ai of this.rivals) {
        if (!ai.alive || ai.id === proj.ownerId) continue;
        const rad = getTierForPower(ai.power).radius;
        if (Math.hypot(ai.x - proj.x, ai.z - proj.z) < rad + 1.8) {
          proj.life = 0;
          ai.stunTimer = Math.max(ai.stunTimer, 1.3);
          const loss = Math.max(40, Math.round(ai.score * 0.14));
          ai.score = Math.max(30, ai.score - loss);
          ai.power = Math.max(5, ai.power - 8);
          this.spawnOrbBurst(ai.x, ai.z, 2, Math.round(loss * 0.35));
          if (proj.explosive) this.triggerExplosion(proj.x, proj.z, proj.ownerId);
          this.spawnFloat(ai.x, 6.8, ai.z, `风炮重击 -${loss}分`, '#f97316');
          break;
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.life > 0);
  }

  private clampArena(t: TornadoState, radius: number): void {
    const limit = ARENA_HALF - radius;
    if (t.x < -limit) {
      t.x = -limit;
      t.vx = Math.abs(t.vx) * 0.4;
    } else if (t.x > limit) {
      t.x = limit;
      t.vx = -Math.abs(t.vx) * 0.4;
    }
    if (t.z < -limit) {
      t.z = -limit;
      t.vz = Math.abs(t.vz) * 0.4;
    } else if (t.z > limit) {
      t.z = limit;
      t.vz = -Math.abs(t.vz) * 0.4;
    }
  }

  private spawnFloat(x: number, y: number, z: number, text: string, color: string): void {
    this.floats.push({
      id: this.nextFloatId++,
      x,
      y,
      z,
      text,
      color,
      age: 0,
      maxAge: 1.5,
    });
  }
}
