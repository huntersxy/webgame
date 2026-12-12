import type { GoCandidate, GoLevel, GoMove, GoPositionPayload } from '../../games/go/types';
import type { GomokuBoard, GomokuHistoryMove, GomokuMove, GomokuPlayer } from '../../games/gomoku/types';
import type { JqBoard, JqMove, JqSide } from '../../games/junqi/types';
import type { OthBoard, OthDisc, OthMove } from '../../games/othello/types';
import type { XqBoard, XqEngineKind, XqMove, XqSide } from '../../games/xiangqi/types';
import type { Difficulty, GameMode } from '../core/types';

/** Search result returned by the AI */
export interface SearchResult<M> {
  move: M | null;
  depth: number;
  nodes: number;
  ms: number;
  eval: number;
  scores: Array<M & { v: number }>;
  pv?: M[];
  instant?: boolean;
  boosted?: boolean;
  opening?: boolean;
  book?: boolean;
  qd?: number;
  /** Which engine produced this result: rapfi WASM variant, 象棋神经网络, XQWLight, or the bundled JS engine */
  engine?: 'rapfi-multi' | 'rapfi-single' | 'xqnn' | 'xqwlight' | 'js' | 'go-nn' | 'go-heuristic' | 'egaroucid';
  /** 围棋：访问次数 */
  visits?: number;
  /** 围棋：轮走方胜率 0~1 */
  winProb?: number;
  /** 围棋：黑方视角目差 */
  scoreLead?: number;
  /** 围棋：候选点（按访问次数排序） */
  goCandidates?: GoCandidate[];
  /** 围棋：黑视角归属（+1 黑 / -1 白，长度 size*size） */
  ownership?: Float32Array;
  /** 围棋：推理后端与网络名（界面展示） */
  backend?: string;
  modelName?: string;
}

/** Worker request messages.
 *  `id` 由 AIBridge 分配并原样回带，用于把响应精确配回发起它的那次请求——
 *  否则并发请求（如「请神上身」与 AI 落子同时进行）会互相冒领结果。 */
export type WorkerRequest = (
  | {
      type: 'gomoku-search';
      board: GomokuBoard;
      player: GomokuPlayer;
      difficulty: Difficulty;
      mode: GameMode;
      historyLength: number;
      moves: GomokuHistoryMove[];
      forceJs?: boolean;
    }
  | {
      type: 'gomoku-hint';
      board: GomokuBoard;
      player: GomokuPlayer;
      mode: GameMode;
      historyLength: number;
      moves: GomokuHistoryMove[];
      forceJs?: boolean;
    }
  | {
      type: 'xq-search';
      board: XqBoard;
      side: XqSide;
      difficulty: Difficulty;
      mode: GameMode;
      historyLength: number;
      engineKind?: XqEngineKind;
    }
  | { type: 'xq-hint'; board: XqBoard; side: XqSide; mode: GameMode; historyLength: number; engineKind?: XqEngineKind }
  | { type: 'junqi-search'; board: JqBoard; side: JqSide; difficulty: Difficulty; mode: GameMode; flip: boolean; historyLength: number }
  | { type: 'junqi-hint'; board: JqBoard; side: JqSide; mode: GameMode; flip: boolean; historyLength: number }
  /** 黑白棋：board 为 64 格 Uint8Array（0 空 / 1 黑 / 2 白），side 为轮走方 */
  | {
      type: 'oth-search';
      board: OthBoard;
      side: OthDisc;
      difficulty: Difficulty;
      mode: GameMode;
      historyLength: number;
      engineKind?: 'builtin' | 'egar';
    }
  | { type: 'oth-hint'; board: OthBoard; side: OthDisc; mode: GameMode; historyLength: number; engineKind?: 'builtin' | 'egar' }
  /** 围棋：求一着（level 决定访问量/时间预算；visitsOverride/timeMsOverride 给「请神上身」满配用） */
  | {
      type: 'go-search';
      position: GoPositionPayload;
      level: GoLevel;
      forceHeuristic?: boolean;
      visitsOverride?: number;
      timeMsOverride?: number;
    }
  /** 围棋：形势判断（不搜索，只要网络的胜率/目差/归属） */
  | { type: 'go-estimate'; position: GoPositionPayload }
  /** 提前唤醒 Rapfi 引擎。dataBuffer：主线程已下完的权重包，经 getPreloadedPackage 注入 */
  | { type: 'gomoku-warmup'; dataBuffer?: ArrayBuffer }
  /** 提前唤醒象棋神经网络引擎。dataBuffer：主线程已下完的 .onnx 权重 */
  | { type: 'xq-warmup'; dataBuffer?: ArrayBuffer }
  /** 提前唤醒围棋神经网络。dataBuffer：主线程已下完的权重（gzip 流） */
  | { type: 'go-warmup'; dataBuffer?: ArrayBuffer }
  /** 提前唤醒黑白棋的 Egaroucid 引擎（资源由 Emscripten 自行 fetch） */
  | { type: 'oth-warmup' }
  | { type: 'cancel' }
) & { id?: number };

/** Worker response messages */
export type WorkerResponse =
  | { type: 'search-result'; id?: number; result: SearchResult<GomokuMove | XqMove | JqMove | GoMove | OthMove> }
  | { type: 'progress'; nodes: number }
  /** 搜索进度（围棋：已访问次数） */
  | { type: 'search-progress'; id?: number; nodes: number }
  /** 预热结果。game 用于区分是哪个项目的引擎（两个引擎各自预热）。 */
  | {
      type: 'warmup-done';
      ok: boolean;
      variant?: 'multi' | 'single';
      game?: 'gomoku' | 'xq' | 'go' | 'oth';
      error?: string;
      backend?: string;
      modelName?: string;
    }
  /** 引擎数据包下载进度（worker 侧上报，主线程预取时通常一闪而过） */
  | { type: 'load-progress'; loaded: number; total: number };
