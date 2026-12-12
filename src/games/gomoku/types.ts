import type { Pt } from '../../shared/core/types';

/** Player color for Gomoku: 1 = Black, 2 = White */
export type GomokuPlayer = 1 | 2;
/** 15×15 board cell: 0 empty, 1 black, 2 white */
export type GomokuCell = 0 | 1 | 2;
export type GomokuBoard = GomokuCell[][];

/** A Gomoku move */
export interface GomokuMove extends Pt {
  /** Heuristic score for ordering */
  s?: number;
  /** Search value */
  v?: number;
}

/** 按真实落子顺序记录的一手。Rapfi 引擎要求按行棋序重摆棋盘（见 rapfi.ts），
 *  只传 2D 棋盘无法还原顺序。 */
export interface GomokuHistoryMove extends Pt {
  c: GomokuPlayer;
}
