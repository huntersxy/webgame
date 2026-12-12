/* ────────────────────────────────────────────────────────────
 *  gomoku/rules.ts — Board logic, win detection, move generation
 * ──────────────────────────────────────────────────────────── */

import type { GomokuBoard, GomokuPlayer } from './types';
import type { Pt } from '../../shared/core/types';

export const BOARD_SIZE = 15;
export const WIN_LENGTH = 5;

/** Four line directions: horizontal, vertical, diagonal ↘, diagonal ↗ */
export const DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

export function createBoard(): GomokuBoard {
  return Array.from({ length: BOARD_SIZE }, () =>
    new Array<GomokuBoard[number][number]>(BOARD_SIZE).fill(0),
  );
}

export function cloneBoard(b: GomokuBoard): GomokuBoard {
  return b.map((row) => [...row]) as GomokuBoard;
}

export function other(player: GomokuPlayer): GomokuPlayer {
  return player === 1 ? 2 : 1;
}

export function inBounds(x: number, y: number): boolean {
  return x >= 0 && x < BOARD_SIZE && y >= 0 && y < BOARD_SIZE;
}

export function isBoardFull(b: GomokuBoard): boolean {
  for (const row of b) {
    for (const v of row) {
      if (v === 0) return false;
    }
  }
  return true;
}

/**
 * Check if placing at (x, y) creates a winning line.
 * Returns the winning line points or null.
 */
export function checkWin(b: GomokuBoard, x: number, y: number): Pt[] | null {
  const color = b[y][x];
  if (color === 0) return null;

  for (const [dx, dy] of DIRS) {
    const line: Pt[] = [{ x, y }];

    // Extend forward
    for (let k = 1; k < WIN_LENGTH; k++) {
      const nx = x + dx * k;
      const ny = y + dy * k;
      if (!inBounds(nx, ny) || b[ny][nx] !== color) break;
      line.push({ x: nx, y: ny });
    }

    // Extend backward
    for (let k = 1; k < WIN_LENGTH; k++) {
      const nx = x - dx * k;
      const ny = y - dy * k;
      if (!inBounds(nx, ny) || b[ny][nx] !== color) break;
      line.unshift({ x: nx, y: ny });
    }

    if (line.length >= WIN_LENGTH) {
      return line.slice(0, WIN_LENGTH);
    }
  }
  return null;
}

/** Score for a window of `own` stones and `empty` empty cells */
export function windowScore(own: number, empty: number): number {
  if (own === 5) return 1_000_000;
  if (own === 4) return empty === 1 ? 120_000 : 0;
  if (own === 3) return empty === 2 ? 12_000 : empty === 1 ? 800 : 0;
  if (own === 2) return empty === 3 ? 800 : empty === 2 ? 120 : 0;
  if (own === 1) return empty === 4 ? 15 : 0;
  return 0;
}
