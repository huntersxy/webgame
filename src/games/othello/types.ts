import type { Pt } from '../../shared/core/types';

/** Othello (黑白棋) disc colour: 1 = black, 2 = white */
export type OthDisc = 1 | 2;
/** Othello board as a flat 64-cell array, index = y*8+x; 0 empty, 1 black, 2 white */
export type OthBoard = Uint8Array;

/** 黑白棋一手棋。pass = true 表示该方无合法点、被迫停一手（x/y 无意义）。 */
export interface OthMove extends Pt {
  /** 该手翻掉的棋子数（界面播报用） */
  f?: number;
  /** Heuristic score for ordering */
  s?: number;
  /** Search value（搜索分值，界面评估栏用） */
  v?: number;
  /** 停一手（pass） */
  pass?: boolean;
}
