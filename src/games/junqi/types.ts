export type { Board as JqBoard, Side as JqSide } from './rules';

/** A Junqi (陆战棋) move: board node indices */
export interface JqMove {
  from: number;
  to: number;
  /** Search value */
  v?: number;
  /** 根节点 PVS 未过线时该分值只是上界，不能与精确分值等同展示 */
  ub?: boolean;
}
