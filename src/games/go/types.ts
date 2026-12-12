import type { GoColor } from './rules';

export type { GoColor } from './rules';

/** 围棋一手棋：i = 棋盘索引（y*size+x），-1 = 虚手 */
export interface GoMove {
  i: number;
  /** 搜索值（访问次数），界面排序用 */
  v?: number;
}

/** 围棋候选点（界面「候选点显示」与思考日志用） */
export interface GoCandidate {
  /** 棋盘索引，size*size 表示虚手 */
  move: number;
  visits: number;
  /** 该手之后轮走方的胜率 0~1 */
  winProb: number;
  /** 黑方视角目差 */
  scoreLead: number;
  prior: number;
}

/** 围棋 AI 难度档 */
export type GoLevel = 1 | 2 | 3 | 4;

/**
 * 围棋局面负载（主线程 → Worker，必须可结构化克隆）。
 * stones 用 Uint8Array（0 空 / 1 黑 / 2 白），长度 size*size。
 */
export interface GoPositionPayload {
  size: number;
  stones: Uint8Array;
  /** 劫禁着点，-1 无 */
  koPoint: number;
  toMove: GoColor;
  komi: number;
  /** 最近若干手（时间顺序，最后一项是最近一手；move = -1 为虚手） */
  moveHistory: Array<{ move: number; color: GoColor }>;
  /** 上一手 / 上上手局面（供网络输入的历史与征子平面） */
  prevStones?: Uint8Array | null;
  prevKoPoint?: number;
  prevPrevStones?: Uint8Array | null;
  prevPrevKoPoint?: number;
}
