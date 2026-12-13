/* ───────────────────────────────────────────────────────────────
 *  src/games/ddz/heuristic.ts — 兜底 AI（叫分 + 出牌）
 *
 *  DouZero 模型下载/初始化完成前，AI 用这套轻量启发式顶班；
 *  加载完成后所有走法改由 DouZero 决定，此文件仅保留叫分逻辑
 *  （DouZero 不参与叫分）。策略参考「手牌强度叫分表」与
 *  「管最小 + 不拆牌」的常见残局常识，够玩但不强。
 * ─────────────────────────────────────────────────────────────── */

import type { DdzCard, DdzState } from './game';
import {
  getLegalMoves,
  getMoveType,
  isBombMove,
  type Move,
  type MoveInfo,
  TYPE_3_1,
  TYPE_3_2,
  TYPE_4_2,
  TYPE_4_22,
  TYPE_BOMB,
  TYPE_KING_BOMB,
  TYPE_PAIR,
  TYPE_SERIAL_3_1,
  TYPE_SERIAL_3_2,
  TYPE_SERIAL_PAIR,
  TYPE_SERIAL_SINGLE,
  TYPE_SERIAL_TRIPLE,
  TYPE_SINGLE,
  TYPE_TRIPLE,
} from './rules';

/* ── 叫分 ─────────────────────────────────────────────────────── */

/**
 * 综合评估手牌强度：大牌点力 + 连贯牌型加成 - 孤立小散牌扣分。
 * ≥18 → 3 分；≥13 → 2 分；≥8 → 1 分；否则不叫。
 */
export function bidScore(cards: DdzCard[]): number {
  const counts = new Map<number, number>();
  for (const c of cards) counts.set(c.code, (counts.get(c.code) ?? 0) + 1);

  let score = 0;
  if (counts.has(30)) score += 4; // 大王
  if (counts.has(20)) score += 3; // 小王
  if (counts.has(30) && counts.has(20)) score += 4; // 王炸
  for (const [rank, n] of counts) {
    if (n === 4)
      score += 7; // 炸弹
    else if (n === 3 && rank <= 14) score += 1.2; // 三张成套加分
  }
  score += (counts.get(17) ?? 0) * 3; // 2
  score += (counts.get(14) ?? 0) * 1; // A

  // 孤立低张单牌（3..8 未组成对/顺）扣分，避免零碎烂牌硬抢地主
  for (let r = 3; r <= 8; r++) {
    if (counts.get(r) !== 1) continue;
    let streak = 1;
    for (let x = r - 1; x >= 3 && counts.has(x); x--) streak++;
    for (let x = r + 1; x <= 14 && counts.has(x); x++) streak++;
    if (streak < 5) score -= 0.6;
  }

  if (score >= 18) return 3;
  if (score >= 13) return 2;
  if (score >= 8) return 1;
  return 0;
}

/**
 * AI 叫分：基于真实牌力决定，边缘一手小概率放弃加叫，让地主归属更随机自然。
 */
export function aiBid(cards: DdzCard[], highestBid: number, rng: () => number = Math.random): number {
  const value = bidScore(cards);
  if (value <= highestBid) return 0;
  if (value === 1 && highestBid === 0 && rng() < 0.14) return 0;
  if (value === 2 && highestBid === 1 && rng() < 0.18) return 0;
  return value;
}

/* ── 牌型结构与代价评估 ───────────────────────────────────────── */

interface Scored {
  move: Move;
  info: MoveInfo;
  cost: number;
}

function countMap(cards: number[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const c of cards) counts.set(c, (counts.get(c) ?? 0) + 1);
  return counts;
}

/** 检测某单张点数是否属于至少 5 连的顺子骨架 */
function inStraight(counts: Map<number, number>, rank: number): boolean {
  if (rank > 14) return false;
  let len = 1;
  for (let r = rank - 1; r >= 3 && counts.has(r); r--) len++;
  for (let r = rank + 1; r <= 14 && counts.has(r); r++) len++;
  return len >= 5;
}

/** 评估「出这一手对剩余牌型结构与大牌的损耗」 */
function handMoveCost(hand: Move, move: Move, info: MoveInfo): number {
  const counts = countMap(hand);
  const used = countMap(move);
  const rank = info.rank ?? 0;

  if (info.type === TYPE_BOMB) return 1000 + rank;
  if (info.type === TYPE_KING_BOMB) return 1100;

  // 结构破坏惩罚：不拆炸弹、不拆王炸、尽量不拆三张与对子
  let breakPenalty = 0;
  let wingWaste = 0;
  for (const [r, u] of used) {
    const have = counts.get(r) ?? u;
    if (have === 4 && u < 4) breakPenalty += 500;
    else if (have === 3 && u < 3) breakPenalty += 28;
    else if (have === 2 && u === 1) breakPenalty += 14;
    if ((r === 20 || r === 30) && move.length === 1 && counts.has(20) && counts.has(30)) {
      breakPenalty += 65;
    }
    if (info.type === TYPE_SINGLE && have === 1 && inStraight(counts, r)) {
      breakPenalty += 10;
    }
    // 识别带牌（三带一/二、四带二、飞机带翅膀）中的副牌损耗，避免拿 2 或王当翅膀
    const isWing =
      (info.type === TYPE_3_1 ||
        info.type === TYPE_3_2 ||
        info.type === TYPE_4_2 ||
        info.type === TYPE_4_22 ||
        info.type === TYPE_SERIAL_3_1 ||
        info.type === TYPE_SERIAL_3_2) &&
      ((u < 3 && r !== rank) || (info.type === TYPE_4_2 && u < 4) || (info.type === TYPE_4_22 && u < 4));
    if (isWing) {
      if (r >= 20) wingWaste += 90;
      else if (r === 17) wingWaste += 45;
      else if (r === 14) wingWaste += 16;
      else if (r === 13) wingWaste += 9;
      else wingWaste += r * 0.4;
    }
  }

  let base: number;
  switch (info.type) {
    case TYPE_SINGLE:
      base = rank >= 17 ? rank * 2.1 : rank;
      break;
    case TYPE_PAIR:
      base = rank >= 17 ? rank * 2.4 : rank * 1.15;
      break;
    case TYPE_TRIPLE:
    case TYPE_3_1:
      base = rank * 1.3;
      break;
    case TYPE_3_2:
      base = rank * 1.35;
      break;
    case TYPE_SERIAL_SINGLE:
    case TYPE_SERIAL_PAIR:
    case TYPE_SERIAL_TRIPLE:
    case TYPE_SERIAL_3_1:
    case TYPE_SERIAL_3_2:
      base = rank * 0.7 - move.length * 1.4;
      break;
    case TYPE_4_2:
    case TYPE_4_22:
      base = 220 + rank;
      break;
    default:
      base = rank;
  }

  return base + breakPenalty + wingWaste;
}

/**
 * 兜底 / 休闲牌理出牌：
 * - 区分队友与敌人，不乱顶队友大牌或拿 2 压队友；
 * - 保留炸弹、三张、对子与顺子骨架，不用 2/王当带牌；
 * - 非紧急局面不拿 2/王硬吃小单牌。
 */
export function heuristicMove(state: DdzState, seat: number): Move {
  const hand = state.hands[seat];
  const legal = getLegalMoves(hand, state.actionSeq);
  if (legal.length === 0) return [];

  const scored: Scored[] = legal
    .filter((m) => m.length > 0)
    .map((m) => {
      const info = getMoveType(m);
      return { move: m, info, cost: handMoveCost(hand, m, info) };
    });

  // 任何时候能一手清完，直接出（不含拆不出）
  const winNow = scored.find((s) => s.move.length === hand.length);
  if (winNow) return winNow.move;

  const isFarmer = seat !== state.landlordSeat;
  const teammate = isFarmer ? 3 - seat - state.landlordSeat : -1;
  const isDownstreamTeammate = isFarmer && (seat - state.landlordSeat + 3) % 3 === 2; // 地主上家（负责顶牌）
  const enemyMinLeft = isFarmer
    ? state.hands[state.landlordSeat].length
    : Math.min(...[0, 1, 2].filter((s) => s !== seat).map((s) => state.hands[s].length));

  const rival = rivalMove(state);
  if (rival.length === 0) {
    const nonBomb = scored.filter((s) => s.info.type !== TYPE_BOMB && s.info.type !== TYPE_KING_BOMB);
    if (nonBomb.length === 0) return [Math.min(...hand)];

    // 对手只剩 1 张时领单张尽量走较大非 2 牌，其余情况优先出损耗最低的组合
    nonBomb.sort((a, b) => {
      const aClean = a.cost < 40 ? 0 : 1;
      const bClean = b.cost < 40 ? 0 : 1;
      if (aClean !== bClean) return aClean - bClean;
      if (enemyMinLeft === 1 && a.move.length === 1 && b.move.length === 1) {
        const ra = a.info.rank ?? 0;
        const rb = b.info.rank ?? 0;
        if (ra <= 14 && rb <= 14) return rb - ra;
      }
      return a.cost - a.move.length * 1.1 - (b.cost - b.move.length * 1.1);
    });
    return nonBomb[0].move;
  }

  // 跟牌阶段：判断当前控牌方是否为队友
  const rivalSeat = state.lastPid;
  const isTeammateLead = isFarmer && rivalSeat === teammate;
  const rivalInfo = getMoveType(rival);
  const rivalRank = rivalInfo.rank ?? 0;

  if (isTeammateLead) {
    // 队友剩 ≤4 张、出了中大牌（单 ≥J / 对 ≥10）或出了多张牌型，直接让过
    if (
      state.hands[teammate].length <= 4 ||
      rival.length >= 3 ||
      (rival.length === 2 && rivalRank >= 10) ||
      (rival.length === 1 && rivalRank >= 11)
    ) {
      return [];
    }
    // 仅地主上家可在队友出小单张（≤8）时拿不拆牌的 J..A 温和顶牌
    if (isDownstreamTeammate && rival.length === 1 && rivalRank <= 8) {
      const blockers = scored.filter((s) => s.move.length === 1 && (s.info.rank ?? 0) >= 11 && (s.info.rank ?? 0) <= 14 && s.cost < 24);
      if (blockers.length > 0) {
        blockers.sort((a, b) => a.cost - b.cost);
        return blockers[0].move;
      }
    }
    return [];
  }

  // 压敌人：按结构损耗最小排序
  const beats = scored.filter((s) => s.info.type !== TYPE_BOMB && s.info.type !== TYPE_KING_BOMB);
  if (beats.length > 0) {
    beats.sort((a, b) => a.cost - b.cost);
    const pick = beats[0];
    const pickRank = pick.info.rank ?? 0;
    const urgent = enemyMinLeft <= 4 || (rivalSeat >= 0 && state.hands[rivalSeat].length <= 4);

    // 敌人打小单张（≤9）且还剩很多牌时，绝不轻易扔 2 或王
    if (!urgent && rival.length === 1 && rivalRank <= 9 && pickRank >= 17 && hand.length > 5) {
      return [];
    }
    // 拆三张/炸弹的大损耗跟牌仅在紧急或对手出大牌（≥Q）时才考虑
    if (urgent || pick.cost < 55 || rivalRank >= 12) return pick.move;
    return [];
  }

  // 只剩炸弹/王炸：敌人快走完（≤3 张）才炸
  const bomb = scored.find((s) => s.info.type === TYPE_BOMB || s.info.type === TYPE_KING_BOMB);
  if (bomb && enemyMinLeft <= 3) return bomb.move;
  return [];
}

/**
 * 对 DouZero 神经网络输出的 Q 值做轻度战术纠偏：
 * 1) 队友控大牌或即将走完时，不以微小 Q 差拿 2/王/炸弹反压队友；
 * 2) 中前期面对小单张（≤9），若非 2 牌（≤A）Q 值接近（差值 ≤0.12），不无谓交出 2 或王。
 */
export function selectBestAction(state: DdzState, seat: number, legalActions: Move[], qValues: Float32Array | number[]): Move {
  let bestIdx = 0;
  let bestQ = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < legalActions.length; i++) {
    if (qValues[i] > bestQ) {
      bestQ = qValues[i];
      bestIdx = i;
    }
  }
  const best = legalActions[bestIdx];
  const myHand = state.hands[seat];
  if (!best || best.length === 0 || best.length === myHand.length) return best;

  const isFarmer = seat !== state.landlordSeat;
  const teammate = isFarmer ? 3 - seat - state.landlordSeat : -1;
  const minEnemyLeft = isFarmer
    ? state.hands[state.landlordSeat].length
    : Math.min(...[0, 1, 2].filter((s) => s !== seat).map((s) => state.hands[s].length));
  const rival = rivalMove(state);

  if (isFarmer && state.lastPid === teammate && rival.length > 0) {
    const rivalInfo = getMoveType(rival);
    const passIdx = legalActions.findIndex((m) => m.length === 0);
    const strongTeammateLead =
      state.hands[teammate].length <= 4 ||
      rival.length >= 3 ||
      (rival.length === 2 && (rivalInfo.rank ?? 0) >= 10) ||
      (rival.length === 1 && (rivalInfo.rank ?? 0) >= 12);
    if (passIdx >= 0 && strongTeammateLead && (best[0] >= 17 || isBombMove(best)) && qValues[passIdx] >= bestQ - 0.16) {
      return legalActions[passIdx];
    }
  }

  if (rival.length === 1 && rival[0] <= 9 && myHand.length > 5 && minEnemyLeft > 5 && best.length === 1 && best[0] >= 17) {
    const counts = countMap(myHand);
    let altIdx = -1;
    let altQ = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < legalActions.length; i++) {
      const m = legalActions[i];
      if (m.length !== 1 || m[0] > 14) continue;
      if ((counts.get(m[0]) ?? 0) >= 3) continue;
      if (qValues[i] >= bestQ - 0.12 && qValues[i] > altQ) {
        altQ = qValues[i];
        altIdx = i;
      }
    }
    if (altIdx >= 0) return legalActions[altIdx];
  }

  return best;
}

function rivalMove(state: DdzState): Move {
  if (state.actionSeq.length === 0) return [];
  const last = state.actionSeq[state.actionSeq.length - 1];
  return last.length === 0 ? (state.actionSeq[state.actionSeq.length - 2] ?? []) : last;
}
