/** Xiangqi side: 'r' = Red, 'b' = Black */
export type XqSide = 'r' | 'b';
/** A piece is an uppercase (Red) or lowercase (Black) letter, or null */
export type XqPiece = string | null;
export type XqBoard = XqPiece[][];

/** A Xiangqi move */
export interface XqMove {
  fx: number;
  fy: number;
  tx: number;
  ty: number;
  cap: XqPiece;
  piece: XqPiece;
  /** Ordering score (internal, not serialized) */
  ord?: number;
}

/** 象棋引擎选择：'nn' = 神经网络（默认），'classic' = XQWLight 小巫师 */
export type XqEngineKind = 'nn' | 'classic';
