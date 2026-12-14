/* ────────────────────────────────────────────────────────────
 *  games/storm/engine.ts — 风暴牧场 3D 物理模拟、博弈对抗与 AI 决策引擎
 * ──────────────────────────────────────────────────────────── */

import { ARENA_HALF, DAYS, PROP_SPECS, RELICS, computePlayerMods, powerToRadius, powerToTier } from './config';
import type {
  DayConfig,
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

export interface EngineCallbacks {
  onConsume(combo: number, heavy: boolean): void;
  onGolden(): void;
  onDash(): void;
  onClash(won: boolean): void;
  onExplosion(): void;
  onThunder(): void;
  onTierUp(): void;
  onShake(intensity: number): void;
  onBanner(text: string, tone?: 'info' | 'gold' | 'warn'): void;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const dist2 = (ax: number, az: number, bx: number, bz: number) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);

export class StormEngine {
  phase: GamePhase = 'title';
  difficulty: DifficultyMode = 'normal';
  dayIndex = 0;
  timeLeft = DAYS[0].duration;
  elapsed = 0;
  totalScore = 0;
  coins = 0;
  rerollCost = 20;

  relics: Partial<Record<RelicId, number>> = {};
  mods: PlayerMods = computePlayerMods({});
  draftChoices: RelicDef[] = [];

  player!: TornadoState;
  ais: TornadoState[] = [];
  props: PropEntity[] = [];
  orbs: OrbEntity[] = [];
  projectiles: ProjectileEntity[] = [];
  floaters: FloatingEvent[] = [];
  bolts: LightningBoltEvent[] = [];

  private nextId = 1;
  private goldenTimer = 10;
  private respawnTimer = 0;
  private staticTimer = 4;
  private callbacks: EngineCallbacks;

  inputTargetX = 0;
  inputTargetZ = 0;
  hasPointerTarget = false;
  moveKeyX = 0;
  moveKeyZ = 0;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
    this.setupDay(0, true);
    this.phase = 'title';
  }

  get dayConfig(): DayConfig {
    return DAYS[clamp(this.dayIndex, 0, DAYS.length - 1)];
  }

  get allTornadoes(): TornadoState[] {
    return [this.player, ...this.ais];
  }

  startNewRun(difficulty: DifficultyMode): void {
    this.difficulty = difficulty;
    this.dayIndex = 0;
    this.totalScore = 0;
    this.coins = 0;
    this.relics = {};
    this.mods = computePlayerMods(this.relics);
    this.setupDay(0, true);
    this.phase = 'playing';
  }

  startNextDay(): void {
    this.dayIndex = Math.min(DAYS.length - 1, this.dayIndex + 1);
    this.setupDay(this.dayIndex, false);
    this.phase = 'playing';
  }

  private setupDay(idx: number, resetTitle: boolean): void {
    const cfg = DAYS[clamp(idx, 0, DAYS.length - 1)];
    const hardMul = this.difficulty === 'hard' ? 1.18 : 1.0;
    this.mods = computePlayerMods(this.relics);
    this.timeLeft = cfg.duration;
    this.elapsed = 0;
    this.goldenTimer = Math.max(7, cfg.goldenInterval * 0.65);
    this.respawnTimer = 0;
    this.staticTimer = this.mods.staticInterval > 0 ? this.mods.staticInterval * 0.7 : 999;

    const startPower = 10 + (this.relics.eye_of_storm ?? 0) * 14 + idx * 4;
    this.player = {
      id: 'player',
      name: '你的风暴',
      isPlayer: true,
      color: 0x0ea5e9,
      accent: 0x7dd3fc,
      x: 0,
      z: 14,
      vx: 0,
      vz: 0,
      power: startPower,
      tier: powerToTier(startPower),
      score: 0,
      energy: 100,
      maxEnergy: 100,
      dashCooldown: 0,
      dashTimer: 0,
      stunTimer: 0,
      invulnTimer: 1.5,
      combo: 0,
      comboTimer: 0,
      aiSpeedScale: 1,
      aiAggression: 0,
      aiDecisionTimer: 0,
      aiTargetX: 0,
      aiTargetZ: 0,
    };

    this.ais = cfg.ais.map((a, i) => {
      const angle = ((i + 0.5) / cfg.ais.length) * Math.PI - Math.PI / 2;
      const sx = Math.sin(angle) * 24;
      const sz = -18 - (i % 2) * 6;
      const p = a.startPower * hardMul;
      return {
        id: `ai-${i}`,
        name: a.name,
        isPlayer: false,
        color: a.color,
        accent: a.accent,
        personality: a.personality,
        x: sx,
        z: sz,
        vx: 0,
        vz: 0,
        power: p,
        tier: powerToTier(p),
        score: 0,
        energy: 100,
        maxEnergy: 100,
        dashCooldown: 2,
        dashTimer: 0,
        stunTimer: 0,
        invulnTimer: 1.5,
        combo: 0,
        comboTimer: 0,
        aiSpeedScale: a.speedScale * (this.difficulty === 'hard' ? 1.07 : 1.0),
        aiAggression: a.aggression,
        aiDecisionTimer: 0.25 + i * 0.2,
        aiTargetX: sx,
        aiTargetZ: sz,
      };
    });

    this.props = [];
    this.orbs = [];
    this.projectiles = [];
    this.floaters = [];
    this.bolts = [];
    this.inputTargetX = this.player.x;
    this.inputTargetZ = this.player.z;

    this.populateInitialProps(cfg);
    if (!resetTitle) {
      this.callbacks.onBanner(`第 ${cfg.day} 天 · ${cfg.title}`, 'info');
    }
  }

  private populateInitialProps(cfg: DayConfig): void {
    // 保证出生点周围有足够 Tier 1 发育物
    const starterKinds: PropKind[] = ['hay', 'pumpkin', 'sheep', 'fence'];
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
      const dist = 7 + Math.random() * 11;
      const x = clamp(this.player.x + Math.cos(ang) * dist, -ARENA_HALF + 4, ARENA_HALF - 4);
      const z = clamp(this.player.z + Math.sin(ang) * dist, -ARENA_HALF + 4, ARENA_HALF - 4);
      this.spawnProp(starterKinds[i % starterKinds.length], x, z);
    }

    for (let i = 0; i < cfg.propCount; i++) {
      this.spawnRandomProp(cfg.day);
    }

    for (let i = 0; i < cfg.hazardCount; i++) {
      const kind: PropKind = i % 2 === 0 ? 'barrel' : 'lightning_rod';
      const pos = this.randomArenaPos(10);
      this.spawnProp(kind, pos.x, pos.z);
    }
  }

  private randomArenaPos(minPlayerDist = 8): { x: number; z: number } {
    for (let attempt = 0; attempt < 16; attempt++) {
      const x = (Math.random() * 2 - 1) * (ARENA_HALF - 4);
      const z = (Math.random() * 2 - 1) * (ARENA_HALF - 4);
      if (dist2(x, z, this.player.x, this.player.z) >= minPlayerDist * minPlayerDist) {
        return { x, z };
      }
    }
    return { x: (Math.random() * 2 - 1) * (ARENA_HALF - 5), z: (Math.random() * 2 - 1) * (ARENA_HALF - 5) };
  }

  private spawnRandomProp(day: number): void {
    const r = Math.random();
    let kind: PropKind;
    if (r < 0.2) kind = 'hay';
    else if (r < 0.36) kind = 'pumpkin';
    else if (r < 0.48) kind = 'fence';
    else if (r < 0.61) kind = 'sheep';
    else if (r < 0.74) kind = 'tree';
    else if (r < 0.84) kind = 'cow';
    else if (r < 0.91) kind = 'tractor';
    else if (r < 0.965 || day < 2) kind = 'barn';
    else kind = 'windmill';

    const pos = this.randomArenaPos(7);
    this.spawnProp(kind, pos.x, pos.z);
  }

  private spawnProp(kind: PropKind, x: number, z: number): PropEntity {
    const entity: PropEntity = {
      id: this.nextId++,
      kind,
      x,
      z,
      y: 0,
      rotY: Math.random() * Math.PI * 2,
      scale: 0.92 + Math.random() * 0.18,
      vx: 0,
      vz: 0,
      capturedBy: null,
      orbitAngle: Math.random() * Math.PI * 2,
      orbitRadius: 2.5,
      orbitHeight: 0.5,
      orbitTimer: 0,
      consumed: false,
      wanderTimer: 1 + Math.random() * 3,
      wanderAngle: Math.random() * Math.PI * 2,
      golden: kind === 'golden_silo',
    };
    this.props.push(entity);
    return entity;
  }

  triggerPlayerDash(): boolean {
    if (this.phase !== 'playing') return false;
    return this.triggerDash(this.player);
  }

  private triggerDash(t: TornadoState): boolean {
    if (t.stunTimer > 0 || t.dashCooldown > 0) return false;
    const cost = t.isPlayer ? 24 * this.mods.dashCostMul : 28;
    if (t.energy < cost) return false;

    t.energy -= cost;
    t.dashTimer = 0.42;
    t.dashCooldown = t.isPlayer ? 2.1 * this.mods.dashCooldownMul : 3.2;

    if (t.isPlayer) {
      this.callbacks.onDash();
      this.callbacks.onShake(0.25);
    }

    // 碎片甩射：玩家带「碎片炮台」或漏斗里恰好有炸药桶时，朝最近对手发射！
    const orbiting = this.props.filter((p) => !p.consumed && p.capturedBy === t.id);
    const explosiveProp = orbiting.find((p) => PROP_SPECS[p.kind].hazard === 'explosive');
    const canFling = explosiveProp !== undefined || (t.isPlayer && this.mods.debrisCannon > 0 && orbiting.length > 0);
    if (canFling) {
      const target = this.findNearestOpponent(t);
      const count = explosiveProp ? 1 : Math.min(orbiting.length, this.mods.debrisCannon);
      for (let i = 0; i < count; i++) {
        const chosen = i === 0 && explosiveProp ? explosiveProp : orbiting[i];
        if (!chosen || chosen.consumed) continue;
        chosen.consumed = true;
        chosen.capturedBy = null;
        let dx = t.vx;
        let dz = t.vz;
        if (target) {
          dx = target.x - t.x;
          dz = target.z - t.z;
        }
        const len = Math.hypot(dx, dz) || 1;
        const speed = 34;
        this.projectiles.push({
          id: this.nextId++,
          ownerId: t.id,
          kind: chosen.kind,
          x: t.x,
          y: 2.2,
          z: t.z,
          vx: (dx / len) * speed,
          vz: (dz / len) * speed,
          rot: 0,
          explosive: PROP_SPECS[chosen.kind].hazard === 'explosive',
          life: 1.9,
        });
      }
      if (t.isPlayer) {
        this.addFloater(t.x, 4.5, t.z, explosiveProp ? '炸药甩射!' : '碎片炮击!', '#fbbf24');
      }
    }

    return true;
  }

  private findNearestOpponent(self: TornadoState): TornadoState | null {
    const others = this.allTornadoes.filter((o) => o.id !== self.id);
    let best: TornadoState | null = null;
    let bestD = Infinity;
    for (const o of others) {
      const d = dist2(self.x, self.z, o.x, o.z);
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    }
    return best;
  }

  step(rawDt: number): void {
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;

    // 标题态只让风车、羊群和旋风待机转起来
    if (this.phase !== 'playing') {
      this.updateFloaters(dt);
      this.updateBolts(dt);
      return;
    }

    this.timeLeft = Math.max(0, this.timeLeft - dt);

    // 黄金空投计时
    this.goldenTimer -= dt;
    if (this.goldenTimer <= 0) {
      this.goldenTimer = this.dayConfig.goldenInterval;
      const pos = this.randomArenaPos(14);
      this.spawnProp('golden_silo', pos.x, pos.z);
      this.callbacks.onBanner('黄金粮仓空降牧场！抢先卷走赢取高分', 'gold');
    }

    // 维持地图物件充裕，避免后期无物可吃
    this.respawnTimer -= dt;
    if (this.respawnTimer <= 0) {
      this.respawnTimer = 1.6;
      const activeCount = this.props.filter((p) => !p.consumed).length;
      if (activeCount < this.dayConfig.propCount * 0.78) {
        this.spawnRandomProp(this.dayConfig.day);
        this.spawnRandomProp(this.dayConfig.day);
      }
    }

    // 玩家肉鸽：静电雷场
    if (this.mods.staticInterval > 0) {
      this.staticTimer -= dt;
      if (this.staticTimer <= 0) {
        this.staticTimer = this.mods.staticInterval;
        const target = this.findNearestOpponent(this.player);
        if (target && dist2(this.player.x, this.player.z, target.x, target.z) < 28 * 28) {
          this.bolts.push({ x: target.x, z: target.z, age: 0 });
          target.stunTimer = Math.max(target.stunTimer, 0.85);
          target.power = Math.max(6, target.power - 4);
          target.tier = powerToTier(target.power);
          this.spawnOrbs(target.x, target.z, 3, 45, 5);
          this.callbacks.onThunder();
          this.addFloater(target.x, 5.2, target.z, '雷场命中!', '#a78bfa');
        }
      }
    }

    // 更新玩家与 AI 移动
    this.updateTornadoTimers(this.player, dt);
    this.updatePlayerMovement(dt);

    for (const ai of this.ais) {
      this.updateTornadoTimers(ai, dt);
      this.updateAI(ai, dt);
    }

    // 旋风间碰撞博弈
    this.resolveTornadoClashes();

    // 物件吸入、盘旋与吞噬
    this.updateProps(dt);

    // 能量球与抛射物
    this.updateOrbs(dt);
    this.updateProjectiles(dt);
    this.updateFloaters(dt);
    this.updateBolts(dt);

    // 清理已消耗物件
    if (this.props.length > 130) {
      this.props = this.props.filter((p) => !p.consumed);
    }

    // 检查当日结束
    if (this.timeLeft <= 0) {
      this.finishDay();
    }
  }

  private updateTornadoTimers(t: TornadoState, dt: number): void {
    t.energy = Math.min(t.maxEnergy, t.energy + (t.isPlayer ? 15 : 13) * dt);
    if (t.dashCooldown > 0) t.dashCooldown = Math.max(0, t.dashCooldown - dt);
    if (t.dashTimer > 0) t.dashTimer = Math.max(0, t.dashTimer - dt);
    if (t.stunTimer > 0) t.stunTimer = Math.max(0, t.stunTimer - dt);
    if (t.invulnTimer > 0) t.invulnTimer = Math.max(0, t.invulnTimer - dt);
    if (t.comboTimer > 0) {
      t.comboTimer -= dt;
      if (t.comboTimer <= 0) t.combo = 0;
    }
  }

  private updatePlayerMovement(dt: number): void {
    const p = this.player;
    const baseSpeed = (14.5 - Math.min(2.6, p.tier * 0.45)) * this.mods.speedMul;
    const speed = p.stunTimer > 0 ? baseSpeed * 0.28 : p.dashTimer > 0 ? baseSpeed * 1.95 : baseSpeed;

    let dirX = 0;
    let dirZ = 0;
    if (this.moveKeyX !== 0 || this.moveKeyZ !== 0) {
      const len = Math.hypot(this.moveKeyX, this.moveKeyZ) || 1;
      dirX = this.moveKeyX / len;
      dirZ = this.moveKeyZ / len;
    } else if (this.hasPointerTarget) {
      const dx = this.inputTargetX - p.x;
      const dz = this.inputTargetZ - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.65) {
        const throttle = Math.min(1, dist / 3.5);
        dirX = (dx / dist) * throttle;
        dirZ = (dz / dist) * throttle;
      }
    }

    const accel = p.dashTimer > 0 ? 18 : 9.5;
    p.vx += (dirX * speed - p.vx) * Math.min(1, accel * dt);
    p.vz += (dirZ * speed - p.vz) * Math.min(1, accel * dt);
    p.x = clamp(p.x + p.vx * dt, -ARENA_HALF + 2, ARENA_HALF - 2);
    p.z = clamp(p.z + p.vz * dt, -ARENA_HALF + 2, ARENA_HALF - 2);
  }

  private updateAI(ai: TornadoState, dt: number): void {
    ai.aiDecisionTimer -= dt;
    if (ai.aiDecisionTimer <= 0) {
      ai.aiDecisionTimer = 0.28 + Math.random() * 0.16;
      this.pickAITarget(ai);
    }

    const baseSpeed = (14.0 - Math.min(2.4, ai.tier * 0.4)) * ai.aiSpeedScale;
    const speed = ai.stunTimer > 0 ? baseSpeed * 0.28 : ai.dashTimer > 0 ? baseSpeed * 1.8 : baseSpeed;
    const dx = ai.aiTargetX - ai.x;
    const dz = ai.aiTargetZ - ai.z;
    const dist = Math.hypot(dx, dz);
    let dirX = 0;
    let dirZ = 0;
    if (dist > 0.8) {
      dirX = dx / dist;
      dirZ = dz / dist;
    }

    ai.vx += (dirX * speed - ai.vx) * Math.min(1, 7.5 * dt);
    ai.vz += (dirZ * speed - ai.vz) * Math.min(1, 7.5 * dt);
    ai.x = clamp(ai.x + ai.vx * dt, -ARENA_HALF + 2, ARENA_HALF - 2);
    ai.z = clamp(ai.z + ai.vz * dt, -ARENA_HALF + 2, ARENA_HALF - 2);
  }

  private pickAITarget(ai: TornadoState): void {
    const p = this.player;
    const dPlayer = Math.hypot(p.x - ai.x, p.z - ai.z);

    // 1. 玩家明显更强且距离很近 -> 闪避拉扯
    if (p.power > ai.power * 1.2 && dPlayer < 14 && ai.personality !== 'boss') {
      const awayX = ai.x - p.x;
      const awayZ = ai.z - p.z;
      const len = Math.hypot(awayX, awayZ) || 1;
      ai.aiTargetX = clamp(ai.x + (awayX / len) * 18, -ARENA_HALF + 4, ARENA_HALF - 4);
      ai.aiTargetZ = clamp(ai.z + (awayZ / len) * 18, -ARENA_HALF + 4, ARENA_HALF - 4);
      if (dPlayer < 8.5 && ai.energy > 45) this.triggerDash(ai);
      return;
    }

    // 2. 黄金粮仓最高优先争夺
    let golden: PropEntity | null = null;
    let goldenDist = Infinity;
    for (const prop of this.props) {
      if (prop.consumed || prop.capturedBy || prop.kind !== 'golden_silo') continue;
      const d = Math.hypot(prop.x - ai.x, prop.z - ai.z);
      if (d < goldenDist) {
        goldenDist = d;
        golden = prop;
      }
    }
    if (golden && goldenDist < 36) {
      ai.aiTargetX = golden.x;
      ai.aiTargetZ = golden.z;
      if (goldenDist < 18 && goldenDist > 5 && ai.energy > 50 && Math.random() < 0.45) {
        this.triggerDash(ai);
      }
      return;
    }

    // 3. 猎手/骚扰/Boss 在风力占优时主动逼近碰撞压制玩家
    const advantage = ai.power >= p.power * (ai.personality === 'harasser' ? 0.95 : 1.12);
    if (advantage && dPlayer < 24 && Math.random() < ai.aiAggression) {
      ai.aiTargetX = p.x + p.vx * 0.35;
      ai.aiTargetZ = p.z + p.vz * 0.35;
      if (dPlayer < 12 && dPlayer > 4 && ai.energy > 55 && Math.random() < 0.35) {
        this.triggerDash(ai);
      }
      return;
    }

    // 4. 附近高价值能量球
    let bestOrb: OrbEntity | null = null;
    let bestOrbScore = 0;
    for (const orb of this.orbs) {
      const d = Math.hypot(orb.x - ai.x, orb.z - ai.z) + 2;
      const val = orb.value / d;
      if (val > bestOrbScore && d < 16) {
        bestOrbScore = val;
        bestOrb = orb;
      }
    }
    if (bestOrb) {
      ai.aiTargetX = bestOrb.x;
      ai.aiTargetZ = bestOrb.z;
      return;
    }

    // 5. 寻找性价比最高的可吞噬物件
    let bestProp: PropEntity | null = null;
    let bestUtility = -1;
    for (const prop of this.props) {
      if (prop.consumed || prop.capturedBy) continue;
      const spec = PROP_SPECS[prop.kind];
      if (spec.tier > ai.tier) continue;
      if (spec.hazard === 'stun' && ai.tier <= spec.tier) continue;
      const d = Math.hypot(prop.x - ai.x, prop.z - ai.z) + 3;
      const utility = (spec.score + spec.growth * 12) / d;
      if (utility > bestUtility) {
        bestUtility = utility;
        bestProp = prop;
      }
    }
    if (bestProp) {
      ai.aiTargetX = bestProp.x;
      ai.aiTargetZ = bestProp.z;
    }
  }

  private resolveTornadoClashes(): void {
    const list = this.allTornadoes;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const rSum = powerToRadius(a.power) * 0.58 + powerToRadius(b.power) * 0.58;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= 0.001 || dist >= rSum) continue;

        const nx = dx / dist;
        const nz = dz / dist;
        // 弹开避免重叠卡死
        const overlap = rSum - dist + 0.5;
        a.x = clamp(a.x - nx * overlap * 0.5, -ARENA_HALF + 2, ARENA_HALF - 2);
        a.z = clamp(a.z - nz * overlap * 0.5, -ARENA_HALF + 2, ARENA_HALF - 2);
        b.x = clamp(b.x + nx * overlap * 0.5, -ARENA_HALF + 2, ARENA_HALF - 2);
        b.z = clamp(b.z + nz * overlap * 0.5, -ARENA_HALF + 2, ARENA_HALF - 2);

        if (a.invulnTimer > 0 || b.invulnTimer > 0) continue;

        const aForce = a.power * (a.dashTimer > 0 ? 1.25 : 1.0);
        const bForce = b.power * (b.dashTimer > 0 ? 1.25 : 1.0);
        const winner = aForce >= bForce ? a : b;
        const loser = winner === a ? b : a;
        const diffRatio = Math.abs(aForce - bForce) / Math.max(10, Math.min(aForce, bForce));

        const dir = winner === a ? 1 : -1;
        loser.vx = nx * dir * 22;
        loser.vz = nz * dir * 22;
        winner.vx = -nx * dir * 9;
        winner.vz = -nz * dir * 9;
        a.invulnTimer = 0.85;
        b.invulnTimer = 0.85;

        if (diffRatio < 0.08) {
          // 势均力敌：互相弹开
          if (a.isPlayer || b.isPlayer) {
            this.callbacks.onClash(true);
            this.callbacks.onShake(0.35);
            this.addFloater((a.x + b.x) / 2, 5, (a.z + b.z) / 2, '风压对撞!', '#e2e8f0');
          }
          continue;
        }

        const resist = loser.isPlayer ? 1 - this.mods.clashResist : 1;
        const plunderMul = winner.isPlayer ? this.mods.clashPlunderMul : 1;
        const stolen = Math.round(Math.min(loser.score * 0.12, 140) * resist * plunderMul);
        const powerLoss = Math.min(loser.power * 0.14, 14) * resist;

        loser.score = Math.max(0, loser.score - stolen);
        loser.power = Math.max(8, loser.power - powerLoss);
        loser.tier = powerToTier(loser.power);
        loser.stunTimer = Math.max(loser.stunTimer, 0.7 * resist);
        loser.combo = 0;

        winner.score += Math.round(stolen * 0.75);
        winner.power += powerLoss * 0.45;
        winner.tier = powerToTier(winner.power);

        const orbCount = Math.max(2, Math.round(3 * plunderMul));
        this.spawnOrbs(loser.x, loser.z, orbCount, 40, 5);

        if (winner.isPlayer || loser.isPlayer) {
          this.callbacks.onClash(winner.isPlayer);
          this.callbacks.onShake(winner.isPlayer ? 0.45 : 0.6);
          this.addFloater(
            loser.x,
            5.2,
            loser.z,
            winner.isPlayer ? `压制抢夺 +${stolen}!` : `被撞落 -${stolen}`,
            winner.isPlayer ? '#38bdf8' : '#f87171',
          );
        }
      }
    }
  }

  private updateProps(dt: number): void {
    const tornadoes = this.allTornadoes;
    for (const prop of this.props) {
      if (prop.consumed) continue;
      const spec = PROP_SPECS[prop.kind];

      // 已被某风暴卷起：螺旋上升后吞噬
      if (prop.capturedBy) {
        const owner = tornadoes.find((t) => t.id === prop.capturedBy);
        if (!owner) {
          prop.capturedBy = null;
          continue;
        }
        prop.orbitTimer += dt;
        prop.orbitAngle += (5.8 + owner.tier * 0.5) * dt;
        prop.orbitRadius = Math.max(0.55, prop.orbitRadius - 2.6 * dt);
        prop.orbitHeight += 5.2 * dt;
        prop.x = owner.x + Math.cos(prop.orbitAngle) * prop.orbitRadius;
        prop.z = owner.z + Math.sin(prop.orbitAngle) * prop.orbitRadius;
        prop.y = prop.orbitHeight;
        prop.rotY += 8 * dt;

        if (prop.orbitTimer >= 0.62) {
          this.consumeProp(owner, prop);
        }
        continue;
      }

      // 绵羊与奶牛自由漫步
      if (spec.wanders) {
        prop.wanderTimer -= dt;
        if (prop.wanderTimer <= 0) {
          prop.wanderTimer = 1.6 + Math.random() * 2.5;
          prop.wanderAngle += (Math.random() - 0.5) * 2.2;
        }
        const walkSpeed = prop.kind === 'sheep' ? 1.6 : 1.1;
        prop.x = clamp(prop.x + Math.cos(prop.wanderAngle) * walkSpeed * dt, -ARENA_HALF + 3, ARENA_HALF - 3);
        prop.z = clamp(prop.z + Math.sin(prop.wanderAngle) * walkSpeed * dt, -ARENA_HALF + 3, ARENA_HALF - 3);
        prop.rotY = -prop.wanderAngle;
      }

      // 检测风暴吸附或危险碰撞
      for (const t of tornadoes) {
        const suctionR = powerToRadius(t.power) * (t.isPlayer ? this.mods.suctionMul : 1.0);
        const dx = t.x - prop.x;
        const dz = t.z - prop.z;
        const dist = Math.hypot(dx, dz);

        // 避雷针在风力不足时触发电击麻痹
        if (spec.hazard === 'stun' && t.tier < spec.tier && dist < spec.radius + powerToRadius(t.power) * 0.45) {
          if (t.invulnTimer <= 0) {
            const resist = t.isPlayer ? 1 - this.mods.clashResist : 1;
            t.stunTimer = Math.max(t.stunTimer, 1.05 * resist);
            t.invulnTimer = 1.3;
            t.energy = Math.max(0, t.energy - 25 * resist);
            this.bolts.push({ x: prop.x, z: prop.z, age: 0 });
            if (t.isPlayer) {
              this.callbacks.onThunder();
              this.callbacks.onShake(0.45);
              this.addFloater(t.x, 4.8, t.z, '避雷针麻痹!', '#facc15');
            }
          }
          continue;
        }

        if (t.tier < spec.tier || dist > suctionR) continue;

        // 吸引拉近
        const pull = (1 - dist / suctionR) * 18 + 6;
        prop.x += (dx / Math.max(0.1, dist)) * pull * dt;
        prop.z += (dz / Math.max(0.1, dist)) * pull * dt;
        prop.rotY += 5 * dt;

        // 进入内核 -> 开始螺旋卷升
        if (dist < Math.max(1.8, suctionR * 0.56)) {
          prop.capturedBy = t.id;
          prop.orbitAngle = Math.atan2(prop.z - t.z, prop.x - t.x);
          prop.orbitRadius = Math.max(1.2, dist);
          prop.orbitHeight = 0.35;
          prop.orbitTimer = 0;
          break;
        }
      }
    }
  }

  private consumeProp(owner: TornadoState, prop: PropEntity): void {
    prop.consumed = true;
    prop.capturedBy = null;
    const spec = PROP_SPECS[prop.kind];

    owner.combo += 1;
    owner.comboTimer = owner.isPlayer ? 3.2 + this.mods.comboDurationAdd : 3.0;
    const maxCap = owner.isPlayer ? this.mods.maxComboCap : 2.5;
    const comboMul = Math.min(maxCap, 1 + Math.floor(owner.combo / 3) * 0.25);

    const prevTier = owner.tier;
    let growth = spec.growth * (owner.isPlayer ? this.mods.growthMul : 0.92);
    let score = spec.score * comboMul;
    let coins = spec.coins;

    if (prop.kind === 'golden_silo' && owner.isPlayer) {
      growth *= this.mods.goldenBonusMul;
      score *= this.mods.goldenBonusMul;
    }
    if (owner.isPlayer && spec.tier >= 2 && this.mods.heavyCoinBonus > 0) {
      coins += this.mods.heavyCoinBonus;
      score *= 1 + (this.relics.golden_harvest ?? 0) * 0.15;
    }

    const finalScore = Math.round(score);
    owner.score += finalScore;
    owner.power += growth;
    owner.tier = powerToTier(owner.power);
    owner.energy = Math.min(owner.maxEnergy, owner.energy + 9);

    if (owner.isPlayer) {
      this.coins += coins;
      if (prop.kind === 'golden_silo') {
        this.callbacks.onGolden();
        this.callbacks.onShake(0.4);
        this.addFloater(owner.x, 5.4, owner.z, `黄金粮仓 +${finalScore}!`, '#fde047');
      } else {
        this.callbacks.onConsume(owner.combo, spec.tier >= 3);
        if (spec.tier >= 3) this.callbacks.onShake(0.26);
        this.addFloater(
          owner.x,
          4.2,
          owner.z,
          owner.combo >= 4 ? `+${finalScore} x${comboMul.toFixed(1)}` : `+${finalScore}`,
          spec.tier >= 3 ? '#38bdf8' : '#e0f2fe',
        );
      }
      if (owner.tier > prevTier) {
        this.callbacks.onTierUp();
        this.callbacks.onBanner(`风力突破 Tier ${owner.tier}！可卷起更重建筑`, 'info');
      }
    }
  }

  private spawnOrbs(x: number, z: number, count: number, value: number, coins: number): void {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.8;
      const spd = 6 + Math.random() * 7;
      this.orbs.push({
        id: this.nextId++,
        x,
        z,
        y: 1.4,
        vx: Math.cos(ang) * spd,
        vz: Math.sin(ang) * spd,
        value,
        coins,
        life: 11,
      });
    }
  }

  private updateOrbs(dt: number): void {
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      orb.life -= dt;
      if (orb.life <= 0) {
        this.orbs.splice(i, 1);
        continue;
      }
      orb.vx *= Math.max(0, 1 - 3.5 * dt);
      orb.vz *= Math.max(0, 1 - 3.5 * dt);
      orb.x = clamp(orb.x + orb.vx * dt, -ARENA_HALF + 2, ARENA_HALF - 2);
      orb.z = clamp(orb.z + orb.vz * dt, -ARENA_HALF + 2, ARENA_HALF - 2);
      orb.y = 0.8 + Math.sin(this.elapsed * 5 + orb.id) * 0.25;

      for (const t of this.allTornadoes) {
        const range = t.isPlayer ? this.mods.magnetRange : 4.2;
        const dx = t.x - orb.x;
        const dz = t.z - orb.z;
        const d = Math.hypot(dx, dz);
        if (d < range) {
          orb.x += (dx / Math.max(0.1, d)) * 22 * dt;
          orb.z += (dz / Math.max(0.1, d)) * 22 * dt;
        }
        if (d < 2.2) {
          t.score += orb.value;
          t.power += 2.2;
          t.tier = powerToTier(t.power);
          if (t.isPlayer) {
            this.coins += orb.coins;
            this.callbacks.onConsume(t.combo, false);
          }
          this.orbs.splice(i, 1);
          break;
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.rot += 12 * dt;
      if (p.life <= 0 || Math.abs(p.x) > ARENA_HALF + 2 || Math.abs(p.z) > ARENA_HALF + 2) {
        this.projectiles.splice(i, 1);
        continue;
      }

      for (const t of this.allTornadoes) {
        if (t.id === p.ownerId) continue;
        if (dist2(p.x, p.z, t.x, t.z) < 3.6 * 3.6) {
          const stun = p.explosive ? 1.55 : 1.0;
          const dmgScore = p.explosive ? 140 : 75;
          t.stunTimer = Math.max(t.stunTimer, stun);
          t.score = Math.max(0, t.score - dmgScore);
          t.power = Math.max(8, t.power - (p.explosive ? 10 : 5));
          t.tier = powerToTier(t.power);
          this.spawnOrbs(t.x, t.z, p.explosive ? 5 : 3, 45, 6);
          if (p.ownerId === 'player' || t.isPlayer) {
            if (p.explosive) this.callbacks.onExplosion();
            else this.callbacks.onClash(p.ownerId === 'player');
            this.callbacks.onShake(p.explosive ? 0.55 : 0.32);
            this.addFloater(t.x, 5.2, t.z, p.explosive ? '炸药命中! 眩晕' : '碎片命中!', '#fb923c');
          }
          this.projectiles.splice(i, 1);
          break;
        }
      }
    }
  }

  private addFloater(x: number, y: number, z: number, text: string, color: string): void {
    this.floaters.push({ id: this.nextId++, x, y, z, text, color, age: 0, maxAge: 1.05 });
    if (this.floaters.length > 22) this.floaters.shift();
  }

  private updateFloaters(dt: number): void {
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.age += dt;
      f.y += 2.6 * dt;
      if (f.age >= f.maxAge) this.floaters.splice(i, 1);
    }
  }

  private updateBolts(dt: number): void {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].age += dt;
      if (this.bolts[i].age >= 0.38) this.bolts.splice(i, 1);
    }
  }

  getTopAIScore(): number {
    return this.ais.reduce((m, a) => Math.max(m, a.score), 0);
  }

  private finishDay(): void {
    const cfg = this.dayConfig;
    const topAI = this.getTopAIScore();
    const won = this.player.score >= cfg.targetScore && this.player.score >= topAI;
    this.totalScore += this.player.score;

    if (!won) {
      this.phase = 'defeat';
      return;
    }

    // 通关奖励金币
    this.coins += 25 + cfg.day * 10;
    if (this.dayIndex >= DAYS.length - 1) {
      this.phase = 'victory';
      return;
    }

    this.rerollCost = 18 + this.dayIndex * 5;
    this.rollDraftChoices();
    this.phase = 'draft';
  }

  rollDraftChoices(): void {
    const pool = RELICS.filter((r) => (this.relics[r.id] ?? 0) < r.maxStacks);
    const picked: RelicDef[] = [];
    const copy = [...pool];
    while (picked.length < 3 && copy.length > 0) {
      // 按品质略作加权，后期更容易出史诗卡
      const weights = copy.map((r) => {
        if (r.rarity === 'epic') return 0.7 + this.dayIndex * 0.25;
        if (r.rarity === 'rare') return 1.15;
        return 1.3;
      });
      const total = weights.reduce((a, b) => a + b, 0);
      let roll = Math.random() * total;
      let idx = 0;
      for (let i = 0; i < copy.length; i++) {
        roll -= weights[i];
        if (roll <= 0) {
          idx = i;
          break;
        }
      }
      picked.push(copy.splice(idx, 1)[0]);
    }
    this.draftChoices = picked;
  }

  rerollDraft(): boolean {
    if (this.phase !== 'draft' || this.coins < this.rerollCost) return false;
    this.coins -= this.rerollCost;
    this.rerollCost += 12;
    this.rollDraftChoices();
    return true;
  }

  pickRelic(id: RelicId): void {
    if (this.phase !== 'draft') return;
    this.relics[id] = (this.relics[id] ?? 0) + 1;
    this.mods = computePlayerMods(this.relics);
    this.startNextDay();
  }
}
