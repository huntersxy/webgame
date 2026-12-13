/* ───────────────────────────────────────────────────────────────
 *  src/games/ddz/heuristic.ts — 斗地主牌理评估与决策纠偏
 *
 *  1) 叫分逻辑（DouZero 不参与叫分）：手牌点力 + 连贯结构评估；
 *  2) 通用牌型拆解与控牌分析（analyzeHand / isUnbeatableMove）：
 *     统一适用于单牌、对子、三张、顺子、连对、飞机、炸弹等全部牌型；
 *  3) selectBestAction：结合 DouZero Q 值与手牌手数进度、敌方余牌压力、
 *     连让次数做通用搜索/效用纠偏（修复 Q 值负区坍缩时消极连让问题）；
 *  4) heuristicMove：兜底 / 休闲牌理基于拆解后残局估值进行决策。
 * ─────────────────────────────────────────────────────────────── */

import type { DdzCard, DdzState } from './game';
import { rivalOfSeq } from './game';
import {
  getLegalMoves,
  getMoveType,
  isBombMove,
  type Move,
  TYPE_3_1,
  TYPE_3_2,
  TYPE_BOMB,
  TYPE_KING_BOMB,
  TYPE_PAIR,
  TYPE_SERIAL_PAIR,
  TYPE_SERIAL_SINGLE,
  TYPE_TRIPLE,
  TYPE_SINGLE,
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
  if (counts.has(30)) score += 4;
  if (counts.has(20)) score += 3;
  if (counts.has(30) && counts.has(20)) score += 4;
  for (const [rank, n] of counts) {
    if (n === 4) score += 7;
    else if (n === 3 && rank <= 14) score += 1.2;
  }
  score += (counts.get(17) ?? 0) * 3;
  score += (counts.get(14) ?? 0) * 1;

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

/* ── 公共牌计数与手牌结构拆解 ─────────────────────────────────── */

export interface HandSummary {
  /** 最小估计出完所需手数（三张可带散单/对，连牌计 1 手） */
  turns: number;
  /** 未被三张/顺子吸收的孤立小散单张数（≤K） */
  looseSingles: number;
  /** 对子手数 */
  pairs: number;
  /** 炸弹/王炸数量 */
  bombs: number;
  /** 大牌控制数（炸弹 + 双王 + 场上无更大单牌的顶张 / 2） */
  controls: number;
}

export interface DecisionCand {
  move: Move;
  rawQ?: number;
  score: number;
}

export interface DecisionTrace {
  engine: 'douzero' | 'heuristic';
  reason: string;
  handTurns: number;
  handControls: number;
  passStreak: number;
  candidates: DecisionCand[];
  totalLegal: number;
  ms?: number;
}

function countMap(cards: number[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const c of cards) counts.set(c, (counts.get(c) ?? 0) + 1);
  return counts;
}

function cloneCounts(counts: Map<number, number>): Map<number, number> {
  return new Map(counts);
}

function consumeRanks(counts: Map<number, number>, ranks: number[], n = 1): void {
  for (const r of ranks) {
    const cur = counts.get(r) ?? 0;
    if (cur <= n) counts.delete(r);
    else counts.set(r, cur - n);
  }
}

/** 从公开快照计算场上尚未打出的外家牌计数（不含自身手牌，严格零作弊） */
export function remainingOtherCounts(state: DdzState): Map<number, number> {
  const counts = new Map<number, number>();
  for (const code of [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 17]) counts.set(code, 4);
  counts.set(20, 1);
  counts.set(30, 1);
  for (const c of state.myHand) counts.set(c, Math.max(0, (counts.get(c) ?? 0) - 1));
  for (const played of state.playedBySeat) {
    for (const c of played) counts.set(c, Math.max(0, (counts.get(c) ?? 0) - 1));
  }
  return counts;
}

export function removeMoveFromHand(hand: Move, move: Move): Move {
  if (move.length === 0) return [...hand];
  const counts = countMap(move);
  const out: Move = [];
  for (const c of hand) {
    const need = counts.get(c) ?? 0;
    if (need > 0) counts.set(c, need - 1);
    else out.push(c);
  }
  return out;
}

/** 提取长度 ≥ minLen 的连续段（每次优先抽最长的） */
function extractSerials(counts: Map<number, number>, minCount: number, minLen: number): number {
  let extracted = 0;
  for (;;) {
    let bestStart = 0;
    let bestLen = 0;
    let runStart = 0;
    let runLen = 0;
    for (let r = 3; r <= 14; r++) {
      if ((counts.get(r) ?? 0) >= minCount) {
        if (runLen === 0) runStart = r;
        runLen++;
        if (runLen > bestLen) {
          bestLen = runLen;
          bestStart = runStart;
        }
      } else {
        runLen = 0;
      }
    }
    if (bestLen < minLen) break;
    const ranks: number[] = [];
    for (let r = bestStart; r < bestStart + bestLen; r++) ranks.push(r);
    consumeRanks(counts, ranks, minCount);
    extracted++;
  }
  return extracted;
}

function extractTriplesAndPlanes(counts: Map<number, number>): { plays: number; wings: number } {
  const tripleRanks: number[] = [];
  for (let r = 3; r <= 17; r++) {
    if ((counts.get(r) ?? 0) >= 3) {
      tripleRanks.push(r);
      consumeRanks(counts, [r], 3);
    }
  }
  if (tripleRanks.length === 0) return { plays: 0, wings: 0 };

  // 连续三张（不含 2）合为一手飞机
  let planes = 0;
  let i = 0;
  while (i < tripleRanks.length) {
    let j = i;
    while (j + 1 < tripleRanks.length && tripleRanks[j + 1] <= 14 && tripleRanks[j + 1] - tripleRanks[j] === 1) {
      j++;
    }
    planes++;
    i = j + 1;
  }
  return { plays: planes, wings: tripleRanks.length };
}

function evaluatePartition(
  baseCounts: Map<number, number>,
  order: 'serial-first' | 'triple-first' | 'pair-serial-first',
): Omit<HandSummary, 'controls'> {
  const c = cloneCounts(baseCounts);
  let bombs = 0;
  if (c.has(20) && c.has(30)) {
    bombs++;
    c.delete(20);
    c.delete(30);
  }
  for (let r = 3; r <= 17; r++) {
    if ((c.get(r) ?? 0) === 4) {
      bombs++;
      c.delete(r);
    }
  }

  let serials = 0;
  let triplePlays = 0;
  let wings = 0;
  if (order === 'serial-first') {
    serials += extractSerials(c, 1, 5);
    serials += extractSerials(c, 2, 3);
    const tp = extractTriplesAndPlanes(c);
    triplePlays = tp.plays;
    wings = tp.wings;
  } else if (order === 'pair-serial-first') {
    serials += extractSerials(c, 2, 3);
    serials += extractSerials(c, 1, 5);
    const tp = extractTriplesAndPlanes(c);
    triplePlays = tp.plays;
    wings = tp.wings;
  } else {
    const tp = extractTriplesAndPlanes(c);
    triplePlays = tp.plays;
    wings = tp.wings;
    serials += extractSerials(c, 1, 5);
    serials += extractSerials(c, 2, 3);
  }

  let pairs = 0;
  const singles: number[] = [];
  for (const [r, n] of c) {
    if (n >= 2) pairs++;
    if (n % 2 === 1) singles.push(r);
  }

  // 三张先吸收最小的单牌；剩余翼位吸收小对子
  singles.sort((a, b) => a - b);
  const absorbedSingles = Math.min(wings, singles.length);
  const remWings = wings - absorbedSingles;
  const remPairs = Math.max(0, pairs - remWings);
  const remSingles = singles.slice(absorbedSingles);
  const looseSingles = remSingles.filter((r) => r <= 13).length;
  const turns = bombs + serials + triplePlays + remPairs + remSingles.length;
  return { turns, looseSingles, pairs: remPairs, bombs };
}

/** 评估手牌的最小出清手数、控制张数与炸弹数 */
export function analyzeHand(hand: Move, otherCounts: Map<number, number>): HandSummary {
  if (hand.length === 0) return { turns: 0, looseSingles: 0, pairs: 0, bombs: 0, controls: 0 };
  const base = countMap(hand);
  const parts = [
    evaluatePartition(base, 'serial-first'),
    evaluatePartition(base, 'triple-first'),
    evaluatePartition(base, 'pair-serial-first'),
  ];
  parts.sort((a, b) => a.turns - b.turns || a.looseSingles - b.looseSingles);
  const best = parts[0];

  let maxOtherSingle = 0;
  for (const [r, n] of otherCounts) {
    if (n > 0 && r > maxOtherSingle) maxOtherSingle = r;
  }

  let controls = best.bombs;
  if (base.has(30)) controls++;
  if (base.has(20) && (otherCounts.get(30) ?? 0) === 0) controls++;
  else if (base.has(20)) controls += 0.7;
  const twos = base.get(17) ?? 0;
  const jokersOut = (otherCounts.get(30) ?? 0) + (otherCounts.get(20) ?? 0);
  controls += twos * (jokersOut === 0 ? 1 : 0.75);
  if ((base.get(14) ?? 0) > 0 && maxOtherSingle <= 14) controls += 0.6;

  return { ...best, controls };
}

function hasOtherSerial(otherCounts: Map<number, number>, minCount: number, startAfter: number, len: number): boolean {
  let run = 0;
  for (let r = startAfter; r <= 14; r++) {
    if ((otherCounts.get(r) ?? 0) >= minCount) {
      run++;
      if (run >= len) return true;
    } else {
      run = 0;
    }
  }
  return false;
}

/** 仅依据公开外家余牌，判断某走法是否绝对不可能被管上（天牌） */
export function isUnbeatableMove(move: Move, otherCounts: Map<number, number>): boolean {
  if (move.length === 0) return false;
  const info = getMoveType(move);
  if (info.type === TYPE_KING_BOMB) return true;
  if ((otherCounts.get(20) ?? 0) > 0 && (otherCounts.get(30) ?? 0) > 0) return false;

  let maxOtherBomb = -1;
  for (const [r, n] of otherCounts) {
    if (n === 4 && r > maxOtherBomb) maxOtherBomb = r;
  }
  const rank = info.rank ?? 0;
  if (info.type === TYPE_BOMB) return rank > maxOtherBomb;
  if (maxOtherBomb >= 0) return false;

  const maxAtCount = (need: number): number => {
    let mx = -1;
    for (const [r, n] of otherCounts) {
      if (n >= need && r > mx) mx = r;
    }
    return mx;
  };

  switch (info.type) {
    case TYPE_SINGLE:
      return rank > maxAtCount(1);
    case TYPE_PAIR:
      return rank > maxAtCount(2);
    case TYPE_TRIPLE:
    case TYPE_3_1:
    case TYPE_3_2:
      return rank > maxAtCount(3);
    case TYPE_SERIAL_SINGLE:
      return !hasOtherSerial(otherCounts, 1, rank + 1, info.len ?? 5);
    case TYPE_SERIAL_PAIR:
      return !hasOtherSerial(otherCounts, 2, rank + 1, info.len ?? 3);
    default:
      return false;
  }
}

/** 判断残局手牌能否一手直接出完（不含非法牌） */
function canWinInOneMove(hand: Move): boolean {
  if (hand.length === 0) return false;
  const info = getMoveType(hand);
  return info.type !== 15;
}

/** 从公开 actionSeq 统计某座位近期连续“跟敌方牌选择不出”的次数 */
export function recentEnemyPassStreak(state: DdzState, seat: number): number {
  const isFarmer = seat !== state.landlordSeat;
  const teammate = isFarmer ? 3 - seat - state.landlordSeat : -1;
  const seq = state.actionSeq;
  let streak = 0;
  for (let i = seq.length - 3; i >= 0; i -= 3) {
    if (seq[i].length > 0) break;
    // 查找该次决策前需要压的牌是谁打的
    let leader = -1;
    if (i - 1 >= 0 && seq[i - 1].length > 0) leader = (seat + 2) % 3;
    else if (i - 2 >= 0 && seq[i - 2].length > 0) leader = (seat + 1) % 3;
    if (leader >= 0 && leader !== teammate && leader !== seat) streak++;
  }
  return streak;
}

function enemyContext(state: DdzState, seat: number) {
  const isFarmer = seat !== state.landlordSeat;
  const teammate = isFarmer ? 3 - seat - state.landlordSeat : -1;
  const enemySeats = isFarmer ? [state.landlordSeat] : [0, 1, 2].filter((s) => s !== seat);
  const minEnemyLeft = Math.min(...enemySeats.map((s) => state.handCounts[s]));
  const rival = rivalOfSeq(state.actionSeq);
  const rivalSeat = state.lastPid;
  const isTeammateLead = isFarmer && rival.length > 0 && rivalSeat === teammate;
  const isEnemyLead = rival.length > 0 && rivalSeat !== seat && rivalSeat !== teammate;
  const leadingEnemyLeft = isEnemyLead && rivalSeat >= 0 ? state.handCounts[rivalSeat] : minEnemyLeft;
  // 若我方选择不出，下一个轮到敌方且该敌方只剩极少手牌时的临门威胁
  const nextSeat = (seat + 1) % 3;
  const nextEnemyLeft = nextSeat !== teammate && nextSeat !== seat ? state.handCounts[nextSeat] : 99;
  return {
    isFarmer,
    teammate,
    minEnemyLeft,
    rival,
    rivalSeat,
    isTeammateLead,
    isEnemyLead,
    leadingEnemyLeft,
    nextEnemyLeft,
  };
}

/* ── 兜底 / 休闲牌理（通用残局拆解评估） ──────────────────────── */

function evaluateFollowState(
  after: HandSummary,
  before: HandSummary,
  move: Move,
  otherCounts: Map<number, number>,
  minEnemyLeft: number,
  passStreak: number,
  rivalRank: number,
): number {
  const turnDelta = before.turns - after.turns;
  const singleDelta = before.looseSingles - after.looseSingles;
  const ctrlSpent = Math.max(0, before.controls - after.controls);
  const info = getMoveType(move);
  const rank = info.rank ?? 0;
  const bomb = info.type === TYPE_BOMB || info.type === TYPE_KING_BOMB;

  let score = 0;
  // 净减手数奖励；拆散现有顺子/三张等连贯牌型按净增手数扣分
  score += turnDelta >= 1 ? 8 + (turnDelta - 1) * 5 : turnDelta * 7.5;
  score += singleDelta * 1.4;
  score += (after.controls - before.controls) * 1.5;

  // 争控收益：跟敌方出牌本身带回手主动权，且随连让次数与敌方余牌压力递增
  const pressure = passStreak * 4.5 + (minEnemyLeft <= 6 ? (7 - minEnemyLeft) * 2.4 : 0);
  const rivalHighBonus = rivalRank >= 12 ? 3.5 : rivalRank >= 10 ? 1.5 : 0;
  const contestGain = 6.5 + pressure + rivalHighBonus + (isUnbeatableMove(move, otherCounts) ? 5 : 0);

  const urgency = minEnemyLeft <= 4 ? 0.25 : minEnemyLeft <= 8 ? 0.65 : 1.0;
  if (bomb) {
    score -= minEnemyLeft <= 3 ? 2 : minEnemyLeft <= 6 ? 24 : 48;
  } else {
    const rankCost = rank >= 17 ? 5.5 + (rank - 14) * 0.65 : rank * 0.32;
    score -= ctrlSpent * 6.5 * urgency + rankCost * urgency;
  }
  return score + contestGain;
}

export function heuristicMoveWithTrace(state: DdzState, seat: number): { move: Move; trace: DecisionTrace } {
  const hand = state.myHand;
  const legal = getLegalMoves(hand, state.actionSeq);
  if (legal.length === 0) {
    return {
      move: [],
      trace: { engine: 'heuristic', reason: '无合法走法', handTurns: 0, handControls: 0, passStreak: 0, candidates: [], totalLegal: 0 },
    };
  }

  const otherCounts = remainingOtherCounts(state);
  const base = analyzeHand(hand, otherCounts);
  const ctx = enemyContext(state, seat);
  const passStreak = recentEnemyPassStreak(state, seat);

  const winNow = legal.find((m) => m.length === hand.length);
  if (winNow) {
    return {
      move: winNow,
      trace: {
        engine: 'heuristic',
        reason: '一手清完必胜',
        handTurns: base.turns,
        handControls: base.controls,
        passStreak,
        candidates: [{ move: winNow, score: 999 }],
        totalLegal: legal.length,
      },
    };
  }

  // 自由领出
  if (ctx.rival.length === 0) {
    const scored: DecisionCand[] = legal
      .filter((m) => m.length > 0)
      .map((move) => {
        const after = removeMoveFromHand(hand, move);
        const afterSum = analyzeHand(after, otherCounts);
        const info = getMoveType(move);
        const rank = info.rank ?? 0;
        const bomb = info.type === TYPE_BOMB || info.type === TYPE_KING_BOMB;

        // 天牌领打直走两步必胜
        if (isUnbeatableMove(move, otherCounts) && canWinInOneMove(after)) {
          return { move, score: 500 };
        }
        let s = -afterSum.turns * 10 - afterSum.looseSingles * 2.4 + afterSum.controls * 1.8 + move.length * 0.65;
        if (bomb) s -= 40;
        // 同手数结构下优先走小点数牌（敌方剩 1 张时例外，单张先甩大防走脱）
        if (ctx.minEnemyLeft === 1 && move.length === 1 && rank <= 14) s += rank * 0.5;
        else s -= rank * 0.38;
        return { move, score: s };
      });
    scored.sort((a, b) => b.score - a.score);
    const pick = scored[0]?.move ?? legal[0];
    return {
      move: pick,
      trace: {
        engine: 'heuristic',
        reason: '自由领出最优拆解',
        handTurns: base.turns,
        handControls: base.controls,
        passStreak,
        candidates: scored.slice(0, 6),
        totalLegal: legal.length,
      },
    };
  }

  // 跟队友：强控或临门直接让过
  if (ctx.isTeammateLead) {
    const rInfo = getMoveType(ctx.rival);
    const rRank = rInfo.rank ?? 0;
    const yieldToMate =
      state.handCounts[ctx.teammate] <= 4 ||
      ctx.rival.length >= 3 ||
      (ctx.rival.length === 2 && rRank >= 10) ||
      (ctx.rival.length === 1 && rRank >= 11);
    if (yieldToMate) {
      return {
        move: [],
        trace: {
          engine: 'heuristic',
          reason: '让牌队友控场',
          handTurns: base.turns,
          handControls: base.controls,
          passStreak,
          candidates: [{ move: [], score: 10 }],
          totalLegal: legal.length,
        },
      };
    }
    const isDownstreamTeammate = ctx.isFarmer && (seat - state.landlordSeat + 3) % 3 === 2;
    if (isDownstreamTeammate && ctx.rival.length === 1 && rRank <= 8) {
      const blockers = legal
        .filter((m) => m.length === 1 && m[0] >= 11 && m[0] <= 14)
        .map((move) => {
          const after = removeMoveFromHand(hand, move);
          const afterSum = analyzeHand(after, otherCounts);
          return { move, score: (base.turns - afterSum.turns) * 10 - (move[0] - 10) * 0.5 };
        })
        .filter((c) => c.score >= -1)
        .sort((a, b) => b.score - a.score);
      if (blockers.length > 0) {
        return {
          move: blockers[0].move,
          trace: {
            engine: 'heuristic',
            reason: '地主上家温和顶牌',
            handTurns: base.turns,
            handControls: base.controls,
            passStreak,
            candidates: blockers.slice(0, 6),
            totalLegal: legal.length,
          },
        };
      }
    }
    return {
      move: [],
      trace: {
        engine: 'heuristic',
        reason: '不压队友',
        handTurns: base.turns,
        handControls: base.controls,
        passStreak,
        candidates: [{ move: [], score: 1 }],
        totalLegal: legal.length,
      },
    };
  }

  // 跟敌方：对每手合法跟牌计算「残局拆解 + 抢控权收益」vs「Pass 基准」
  const rivalRank = getMoveType(ctx.rival).rank ?? 0;
  const passThreshold = ctx.leadingEnemyLeft <= 2 || ctx.nextEnemyLeft === 1 ? -999 : 0;
  const candidates: DecisionCand[] = legal.map((move) => {
    if (move.length === 0) return { move, score: passThreshold };
    const after = removeMoveFromHand(hand, move);
    const afterSum = analyzeHand(after, otherCounts);
    let score = evaluateFollowState(afterSum, base, move, otherCounts, ctx.minEnemyLeft, passStreak, rivalRank);
    if (ctx.leadingEnemyLeft <= 2 && isUnbeatableMove(move, otherCounts)) score += 30;
    return { move, score };
  });
  candidates.sort((a, b) => b.score - a.score);
  const chosen = candidates[0]?.move ?? [];
  return {
    move: chosen,
    trace: {
      engine: 'heuristic',
      reason: chosen.length === 0 ? '保留结构让过' : ctx.leadingEnemyLeft <= 2 ? '敌方临门拦截' : '通用牌理跟牌',
      handTurns: base.turns,
      handControls: base.controls,
      passStreak,
      candidates: candidates.slice(0, 6),
      totalLegal: legal.length,
    },
  };
}

export function heuristicMove(state: DdzState, seat: number): Move {
  return heuristicMoveWithTrace(state, seat).move;
}

/* ── DouZero Q 值通用搜索与坍缩防呆纠偏 ───────────────────────── */

export function selectBestActionWithTrace(
  state: DdzState,
  seat: number,
  legalActions: Move[],
  qValues: Float32Array | number[],
): { move: Move; trace: DecisionTrace } {
  if (legalActions.length === 0) {
    return {
      move: [],
      trace: { engine: 'douzero', reason: '无合法走法', handTurns: 0, handControls: 0, passStreak: 0, candidates: [], totalLegal: 0 },
    };
  }

  const myHand = state.myHand;
  const otherCounts = remainingOtherCounts(state);
  const base = analyzeHand(myHand, otherCounts);
  const ctx = enemyContext(state, seat);
  const passStreak = recentEnemyPassStreak(state, seat);

  let bestRawIdx = 0;
  let bestRawQ = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < legalActions.length; i++) {
    if (qValues[i] > bestRawQ) {
      bestRawQ = qValues[i];
      bestRawIdx = i;
    }
  }

  const makeCands = (adjScores: number[]): DecisionCand[] =>
    legalActions
      .map((move, i) => ({ move, rawQ: qValues[i], score: adjScores[i] }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

  // 1. 任何时候能一手清完，直接出（不吃 Q 值噪声影响）
  const winIdx = legalActions.findIndex((m) => m.length === myHand.length);
  if (winIdx >= 0) {
    return {
      move: legalActions[winIdx],
      trace: {
        engine: 'douzero',
        reason: '一手清完必胜',
        handTurns: base.turns,
        handControls: base.controls,
        passStreak,
        candidates: makeCands(Array.from(qValues, (v, i) => (i === winIdx ? 1 : v))),
        totalLegal: legalActions.length,
      },
    };
  }

  // 2. 自由领出：若存在「天牌 + 剩余一手出完」，直接必胜连走
  if (ctx.rival.length === 0) {
    for (let i = 0; i < legalActions.length; i++) {
      const m = legalActions[i];
      if (isUnbeatableMove(m, otherCounts) && canWinInOneMove(removeMoveFromHand(myHand, m))) {
        return {
          move: m,
          trace: {
            engine: 'douzero',
            reason: '天牌连走必胜',
            handTurns: base.turns,
            handControls: base.controls,
            passStreak,
            candidates: makeCands(Array.from(qValues, (v, idx) => (idx === i ? 1 : v))),
            totalLegal: legalActions.length,
          },
        };
      }
    }
  }

  // 3. 农民配合：队友已控大牌或只剩 ≤4 张，避免以微小 Q 差拿 2/王/炸弹顶队友
  const bestRaw = legalActions[bestRawIdx];
  const passIdx = legalActions.findIndex((m) => m.length === 0);
  if (ctx.isTeammateLead && passIdx >= 0 && bestRaw.length > 0) {
    const rivalInfo = getMoveType(ctx.rival);
    const strongTeammateLead =
      state.handCounts[ctx.teammate] <= 4 ||
      ctx.rival.length >= 3 ||
      (ctx.rival.length === 2 && (rivalInfo.rank ?? 0) >= 10) ||
      (ctx.rival.length === 1 && (rivalInfo.rank ?? 0) >= 12);
    if (strongTeammateLead && (bestRaw[0] >= 17 || isBombMove(bestRaw)) && qValues[passIdx] >= bestRawQ - 0.12) {
      return {
        move: legalActions[passIdx],
        trace: {
          engine: 'douzero',
          reason: '让牌队友控场',
          handTurns: base.turns,
          handControls: base.controls,
          passStreak,
          candidates: makeCands(Array.from(qValues)),
          totalLegal: legalActions.length,
        },
      };
    }
  }

  // 4. 跟敌方牌：通用防止「负区间 Q 值坍缩」+「连续让牌失控」（对单/对/顺/三等全部牌型统一生效）
  const adjScores = Array.from(qValues);
  let reason = 'DouZero argmax';

  if (ctx.isEnemyLead && passIdx >= 0 && legalActions.length > 1) {
    const passRawQ = qValues[passIdx];

    // 4a. 敌方控牌且即将走完（1~2 张）而 Pass 处于不利/坍缩区，强制顶出最佳非 Pass 走法争控权
    if ((ctx.leadingEnemyLeft <= 2 || ctx.nextEnemyLeft === 1) && passRawQ < -0.15) {
      let bestBeatIdx = -1;
      let bestBeatScore = Number.NEGATIVE_INFINITY;
      for (let i = 0; i < legalActions.length; i++) {
        const m = legalActions[i];
        if (m.length === 0) continue;
        let sc = qValues[i];
        if (isUnbeatableMove(m, otherCounts)) sc += 0.25;
        if (sc > bestBeatScore) {
          bestBeatScore = sc;
          bestBeatIdx = i;
        }
      }
      if (bestBeatIdx >= 0) {
        adjScores[passIdx] -= 1.0;
        return {
          move: legalActions[bestBeatIdx],
          trace: {
            engine: 'douzero',
            reason: '敌方临门防走脱',
            handTurns: base.turns,
            handControls: base.controls,
            passStreak,
            candidates: makeCands(adjScores),
            totalLegal: legalActions.length,
          },
        };
      }
    }

    // 4b. 通用手牌进度与连让压力修正：
    //     DouZero 在 Q < -0.35（负值平台）精度下降；结合手数缩减(turnDelta)与连让次数(passStreak)消除消极连让
    const satFactor = passRawQ < -0.3 ? Math.min(1, (-0.3 - passRawQ) / 0.55) : 0;
    const passPenalty = passStreak * 0.045 + (ctx.minEnemyLeft <= 5 ? (6 - ctx.minEnemyLeft) * 0.03 : 0) + satFactor * 0.11;
    adjScores[passIdx] = passRawQ - passPenalty;

    for (let i = 0; i < legalActions.length; i++) {
      if (i === passIdx) continue;
      const m = legalActions[i];
      if (isBombMove(m)) {
        // 炸弹在敌方仍多牌时不盲目加成，避免乱炸翻倍
        adjScores[i] += ctx.minEnemyLeft <= 3 ? 0.03 : -0.06;
        continue;
      }
      const after = removeMoveFromHand(myHand, m);
      const afterSum = analyzeHand(after, otherCounts);
      const turnDelta = base.turns - afterSum.turns;
      const singleDelta = base.looseSingles - afterSum.looseSingles;
      const ctrlSpent = Math.max(0, base.controls - afterSum.controls);

      let delta = 0;
      if (turnDelta >= 1) delta += 0.035 * turnDelta + 0.012 * Math.max(0, singleDelta);
      else if (turnDelta < 0) delta += 0.04 * turnDelta;
      if (isUnbeatableMove(m, otherCounts) && afterSum.turns <= 2) delta += 0.06;
      if (ctrlSpent > 0 && ctx.minEnemyLeft > 5 && satFactor < 0.5) delta -= 0.03 * ctrlSpent;

      adjScores[i] = qValues[i] + delta;
    }

    let bestAdjIdx = 0;
    for (let i = 1; i < adjScores.length; i++) {
      if (adjScores[i] > adjScores[bestAdjIdx]) bestAdjIdx = i;
    }
    if (bestAdjIdx !== bestRawIdx) {
      reason = bestRawQ < -0.3 ? '防Q坍缩与连让纠偏' : '牌型进度与控权纠偏';
    }
    return {
      move: legalActions[bestAdjIdx],
      trace: {
        engine: 'douzero',
        reason,
        handTurns: base.turns,
        handControls: base.controls,
        passStreak,
        candidates: makeCands(adjScores),
        totalLegal: legalActions.length,
      },
    };
  }

  return {
    move: bestRaw,
    trace: {
      engine: 'douzero',
      reason,
      handTurns: base.turns,
      handControls: base.controls,
      passStreak,
      candidates: makeCands(adjScores),
      totalLegal: legalActions.length,
    },
  };
}

export function selectBestAction(state: DdzState, seat: number, legalActions: Move[], qValues: Float32Array | number[]): Move {
  return selectBestActionWithTrace(state, seat, legalActions, qValues).move;
}
