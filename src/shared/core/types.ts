/** A coordinate on the board */
export interface Pt {
  x: number;
  y: number;
}

/** Difficulty levels */
export type Difficulty = 1 | 2 | 3 | 4;

/** Game mode */
export type GameMode = 'ai' | 'pvp' | 'aivai';
