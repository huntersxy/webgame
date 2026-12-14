/* ────────────────────────────────────────────────────────────
 *  games/storm/types.ts — 风暴牧场 3D 核心类型定义
 * ──────────────────────────────────────────────────────────── */

export type DifficultyMode = 'normal' | 'hard';

export type GamePhase = 'title' | 'playing' | 'paused' | 'draft' | 'day-clear' | 'victory' | 'defeat';

export type PropKind =
  | 'hay'
  | 'pumpkin'
  | 'fence'
  | 'sheep'
  | 'tree'
  | 'cow'
  | 'tractor'
  | 'barn'
  | 'windmill'
  | 'golden_silo'
  | 'barrel'
  | 'lightning_rod';

export interface PropSpec {
  kind: PropKind;
  label: string;
  tier: number;
  radius: number;
  score: number;
  growth: number;
  coins: number;
  hazard?: 'stun' | 'explosive';
  wanders?: boolean;
}

export interface PropEntity {
  id: number;
  kind: PropKind;
  x: number;
  z: number;
  y: number;
  rotY: number;
  scale: number;
  vx: number;
  vz: number;
  capturedBy: string | null;
  orbitAngle: number;
  orbitRadius: number;
  orbitHeight: number;
  orbitTimer: number;
  consumed: boolean;
  wanderTimer: number;
  wanderAngle: number;
  golden?: boolean;
}

export interface OrbEntity {
  id: number;
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  value: number;
  coins: number;
  life: number;
}

export interface ProjectileEntity {
  id: number;
  ownerId: string;
  kind: PropKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  rot: number;
  explosive: boolean;
  life: number;
}

export interface FloatingEvent {
  id: number;
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  age: number;
  maxAge: number;
}

export interface LightningBoltEvent {
  x: number;
  z: number;
  age: number;
}

export type AIPersonality = 'forager' | 'hunter' | 'harasser' | 'boss';

export interface TornadoState {
  id: string;
  name: string;
  isPlayer: boolean;
  color: number;
  accent: number;
  personality?: AIPersonality;
  x: number;
  z: number;
  vx: number;
  vz: number;
  power: number;
  tier: number;
  score: number;
  energy: number;
  maxEnergy: number;
  dashCooldown: number;
  dashTimer: number;
  stunTimer: number;
  invulnTimer: number;
  combo: number;
  comboTimer: number;
  aiSpeedScale: number;
  aiAggression: number;
  aiDecisionTimer: number;
  aiTargetX: number;
  aiTargetZ: number;
}

export type RelicRarity = 'common' | 'rare' | 'epic';

export type RelicSynergy = 'growth' | 'combat' | 'mobility';

export type RelicId =
  | 'vacuum_vortex'
  | 'mass_siphon'
  | 'combo_frenzy'
  | 'golden_harvest'
  | 'debris_cannon'
  | 'thunder_aegis'
  | 'wind_plunder'
  | 'overdrive_dash'
  | 'jet_stream'
  | 'eye_of_storm'
  | 'static_field'
  | 'magnet_core';

export interface RelicDef {
  id: RelicId;
  name: string;
  rarity: RelicRarity;
  synergy: RelicSynergy;
  icon: string;
  maxStacks: number;
  desc: string;
}

export interface PlayerMods {
  suctionMul: number;
  growthMul: number;
  speedMul: number;
  comboDurationAdd: number;
  maxComboCap: number;
  heavyCoinBonus: number;
  debrisCannon: number;
  clashResist: number;
  clashPlunderMul: number;
  dashCooldownMul: number;
  dashCostMul: number;
  goldenBonusMul: number;
  staticInterval: number;
  magnetRange: number;
}

export interface DayAIConfig {
  name: string;
  personality: AIPersonality;
  color: number;
  accent: number;
  startPower: number;
  speedScale: number;
  aggression: number;
}

export interface DayConfig {
  day: number;
  title: string;
  subtitle: string;
  duration: number;
  targetScore: number;
  skyTop: number;
  skyHorizon: number;
  sunColor: number;
  sunIntensity: number;
  fogColor: number;
  ambientColor: number;
  propCount: number;
  goldenInterval: number;
  hazardCount: number;
  ais: DayAIConfig[];
}

export interface RunSummary {
  day: number;
  totalScore: number;
  coins: number;
  bestDay: number;
  bestScore: number;
  relics: Partial<Record<RelicId, number>>;
}
