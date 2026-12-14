/* ────────────────────────────────────────────────────────────
 *  games/storm/config.ts — 超大开放地图常量、生态配置、积分里程碑与肉鸽技能
 * ──────────────────────────────────────────────────────────── */

import type { AIPersonality, DifficultyMode, PlayerMods, PropKind, PropSpec, RelicDef, RelicId } from './types';

export const ARENA_HALF = 160;
export const BASE_MAX_LIVES = 3;
export const MAX_ACTIVE_AI = 16;
export const MIN_PREY_AI = 9;
export const MAX_ORBS = 65;

export interface TierConfig {
  tier: number;
  name: string;
  minPower: number;
  radius: number;
  suction: number;
  speed: number;
  height: number;
}

export const TIERS: TierConfig[] = [
  { tier: 1, name: '微风旋涡', minPower: 0, radius: 1.5, suction: 4.8, speed: 17.5, height: 5.0 },
  { tier: 2, name: '尘卷风暴', minPower: 38, radius: 2.3, suction: 7.0, speed: 19.2, height: 7.4 },
  { tier: 3, name: '烈风龙卷', minPower: 115, radius: 3.3, suction: 9.8, speed: 20.8, height: 10.2 },
  { tier: 4, name: '超级气旋', minPower: 260, radius: 4.6, suction: 13.4, speed: 22.4, height: 13.8 },
  { tier: 5, name: '灭世飓风', minPower: 520, radius: 6.2, suction: 17.8, speed: 24.0, height: 18.0 },
];

export const PROP_SPECS: Record<PropKind, PropSpec> = {
  hay: { kind: 'hay', label: '干草垛', tier: 1, radius: 0.95, score: 14, growth: 2.8, coins: 2 },
  pumpkin: { kind: 'pumpkin', label: '金南瓜', tier: 1, radius: 0.72, score: 18, growth: 3.1, coins: 3 },
  fence: { kind: 'fence', label: '木栅栏', tier: 1, radius: 1.1, score: 15, growth: 2.9, coins: 2 },
  sheep: { kind: 'sheep', label: '绵羊', tier: 1, radius: 0.9, score: 26, growth: 4.5, coins: 4, wanders: true },
  tree: { kind: 'tree', label: '松树', tier: 2, radius: 1.35, score: 44, growth: 7.4, coins: 6 },
  cow: { kind: 'cow', label: '奶牛', tier: 2, radius: 1.25, score: 54, growth: 8.8, coins: 8, wanders: true },
  tractor: { kind: 'tractor', label: '拖拉机', tier: 3, radius: 1.85, score: 115, growth: 16.5, coins: 16 },
  barn: { kind: 'barn', label: '红谷仓', tier: 4, radius: 2.85, score: 240, growth: 28.0, coins: 32 },
  windmill: { kind: 'windmill', label: '大风车', tier: 4, radius: 2.4, score: 285, growth: 32.0, coins: 38 },
  golden_silo: { kind: 'golden_silo', label: '黄金粮仓', tier: 3, radius: 2.15, score: 340, growth: 36.0, coins: 50 },
  barrel: { kind: 'barrel', label: '炸药桶', tier: 2, radius: 0.9, score: 62, growth: 7.5, coins: 9, hazard: 'explosive' },
  lightning_rod: { kind: 'lightning_rod', label: '高压避雷塔', tier: 3, radius: 1.2, score: 145, growth: 18.0, coins: 20, hazard: 'stun' },
};

export const BUILDING_KINDS = new Set<PropKind>(['tractor', 'barn', 'windmill', 'golden_silo', 'lightning_rod']);

const SKILL_THRESHOLDS = [350, 850, 1550, 2500, 3800, 5400, 7400, 9800, 12600, 16000];

export function getSkillThreshold(skillLevel: number): number {
  if (skillLevel < SKILL_THRESHOLDS.length) {
    return SKILL_THRESHOLDS[skillLevel];
  }
  const extra = skillLevel - SKILL_THRESHOLDS.length + 1;
  return SKILL_THRESHOLDS[SKILL_THRESHOLDS.length - 1] + extra * 4200;
}

export interface AIArchetype {
  personality: AIPersonality;
  names: string[];
  color: number;
  accent: number;
  speedScale: number;
  aggression: number;
}

export const AI_ARCHETYPES: Record<AIPersonality, AIArchetype> = {
  prey: {
    personality: 'prey',
    names: ['小旋风', '微尘团', '田野风', '稻草涡', '风铃涡', '游荡旋', '轻风仔', '青草旋'],
    color: 0x38bdf8,
    accent: 0x7dd3fc,
    speedScale: 0.72,
    aggression: 0.08,
  },
  forager: {
    personality: 'forager',
    names: ['赤焰气旋', '琥珀旋风', '沙暴行者', '烈阳涡流'],
    color: 0xf97316,
    accent: 0xfdba74,
    speedScale: 0.86,
    aggression: 0.38,
  },
  hunter: {
    personality: 'hunter',
    names: ['幽影猎手', '紫电狂风', '暗夜风魔'],
    color: 0xa855f7,
    accent: 0xd8b4fe,
    speedScale: 0.94,
    aggression: 0.72,
  },
  boss: {
    personality: 'boss',
    names: ['绯红风暴王', '苍穹霸主'],
    color: 0xef4444,
    accent: 0xfca5a5,
    speedScale: 0.96,
    aggression: 0.88,
  },
};

export interface DifficultyConfig {
  id: DifficultyMode;
  label: string;
  aiSpeedMul: number;
  aiGrowthMul: number;
  preySpawnInterval: number;
  dangerScoreMul: number;
}

export const DIFFICULTIES: Record<DifficultyMode, DifficultyConfig> = {
  normal: {
    id: 'normal',
    label: '标准探索',
    aiSpeedMul: 0.92,
    aiGrowthMul: 0.82,
    preySpawnInterval: 3.4,
    dangerScoreMul: 1.0,
  },
  hard: {
    id: 'hard',
    label: '狂风猎杀',
    aiSpeedMul: 1.06,
    aiGrowthMul: 1.05,
    preySpawnInterval: 2.8,
    dangerScoreMul: 1.25,
  },
};

export const RELICS: RelicDef[] = [
  {
    id: 'vacuum_vortex',
    name: '真空吸盘',
    rarity: 'common',
    synergy: 'growth',
    icon: '🌀',
    maxStacks: 4,
    desc: '吸附半径 +22%，更轻松扫荡整排建筑与农田',
  },
  {
    id: 'mass_siphon',
    name: '质量虹吸',
    rarity: 'common',
    synergy: 'growth',
    icon: '📈',
    maxStacks: 4,
    desc: '吞噬物体与小旋风的体型成长速度 +25%',
  },
  {
    id: 'combo_frenzy',
    name: '连击狂潮',
    rarity: 'rare',
    synergy: 'growth',
    icon: '🔥',
    maxStacks: 3,
    desc: '连击持续时间 +1.6 秒，连击上限提升至 ×4.5',
  },
  {
    id: 'golden_harvest',
    name: '黄金收割',
    rarity: 'rare',
    synergy: 'growth',
    icon: '👑',
    maxStacks: 3,
    desc: '吞噬重型建筑与黄金粮仓时额外获得 +45% 积分与金币',
  },
  {
    id: 'debris_cannon',
    name: '破片风炮',
    rarity: 'epic',
    synergy: 'combat',
    icon: '💥',
    maxStacks: 3,
    desc: '按 Space / 右键冲刺时甩出旋涡杂物炮弹，轰晕并削弱前方 AI 积分',
  },
  {
    id: 'thunder_aegis',
    name: '雷霆护盾',
    rarity: 'rare',
    synergy: 'survival',
    icon: '🛡️',
    maxStacks: 3,
    desc: '遭遇高分 AI 撞击后的无敌保护时间大幅延长，免疫高压电眩晕',
  },
  {
    id: 'wind_plunder',
    name: '飓风掠夺',
    rarity: 'rare',
    synergy: 'combat',
    icon: '⚔️',
    maxStacks: 3,
    desc: '吞噬低分 AI 龙卷风获得的积分与成长额外 +45%',
  },
  {
    id: 'overdrive_dash',
    name: '超频突进',
    rarity: 'common',
    synergy: 'mobility',
    icon: '⚡',
    maxStacks: 3,
    desc: '突进冷却 -26%、消耗 -25%，追猎低分旋风与逃离霸主更灵活',
  },
  {
    id: 'jet_stream',
    name: '高空急流',
    rarity: 'common',
    synergy: 'mobility',
    icon: '💨',
    maxStacks: 4,
    desc: '基础移速 +14%，高速横跨 320m 超大牧场',
  },
  {
    id: 'eye_of_storm',
    name: '风暴之眼',
    rarity: 'epic',
    synergy: 'growth',
    icon: '👁️',
    maxStacks: 2,
    desc: '吸附范围 +16%、移速 +10%，并提升全来源积分 +20%',
  },
  {
    id: 'static_field',
    name: '静电风暴',
    rarity: 'epic',
    synergy: 'combat',
    icon: '🌩️',
    maxStacks: 3,
    desc: '每 3.8 秒自动降下连锁闪电，劈落附近高分 AI 的积分并减速',
  },
  {
    id: 'magnet_core',
    name: '磁力核心',
    rarity: 'common',
    synergy: 'survival',
    icon: '🧲',
    maxStacks: 3,
    desc: '远距离自动磁吸散落能量球，并额外回复突进能量',
  },
  {
    id: 'storm_heart',
    name: '风暴之心',
    rarity: 'epic',
    synergy: 'survival',
    icon: '❤️',
    maxStacks: 3,
    desc: '立即恢复 1 点生命值，并使生命上限 +1',
  },
];

export const RELIC_BY_ID: Record<RelicId, RelicDef> = Object.fromEntries(RELICS.map((r) => [r.id, r])) as Record<RelicId, RelicDef>;

export function computePlayerMods(relics: Partial<Record<RelicId, number>>): PlayerMods {
  const c = (id: RelicId): number => relics[id] ?? 0;
  return {
    suctionMul: 1 + c('vacuum_vortex') * 0.22 + c('eye_of_storm') * 0.16,
    growthMul: 1 + c('mass_siphon') * 0.25,
    speedMul: 1 + c('jet_stream') * 0.14 + c('eye_of_storm') * 0.1,
    comboDurationAdd: c('combo_frenzy') * 1.6,
    maxComboCap: 3.0 + c('combo_frenzy') * 0.5,
    heavyCoinBonus: c('golden_harvest') * 0.45,
    debrisCannon: c('debris_cannon'),
    clashResist: c('thunder_aegis') * 0.35,
    clashPlunderMul: 1 + c('wind_plunder') * 0.45,
    dashCooldownMul: Math.pow(0.74, c('overdrive_dash')),
    dashCostMul: Math.pow(0.75, c('overdrive_dash')),
    goldenBonusMul: 1 + c('golden_harvest') * 0.45 + c('eye_of_storm') * 0.2,
    staticInterval: c('static_field') > 0 ? Math.max(1.8, 4.4 - c('static_field') * 0.7) : 0,
    magnetRange: 9 + c('magnet_core') * 8.5,
    bonusLives: c('storm_heart'),
  };
}

export function getTierForPower(power: number): TierConfig {
  let result = TIERS[0];
  for (const t of TIERS) {
    if (power >= t.minPower) result = t;
  }
  return result;
}
