import extra0 from './art/extra0.webp';
import extra1 from './art/extra1.webp';
import extra2 from './art/extra2.webp';
import extra3 from './art/extra3.webp';
import extra4 from './art/extra4.webp';
import extra5 from './art/extra5.webp';

export type MotionStyle = 'rest' | 'peek' | 'tease' | 'nap' | 'snack' | 'sip';
export type PoseKey =
  | 'c_bid1'
  | 'c_bid2'
  | 'c_bid3'
  | 'c_left1'
  | 'c_left2'
  | 'c_nobid'
  | 'c_pass'
  | 'm_capp'
  | 'm_capp_pour'
  | 'm_cgbet'
  | 'm_eatpoke'
  | 'm_servepoke'
  | 'o_peek'
  | 'o_sip'
  | 'o_snack'
  | 'o_tease'
  | 'o_think'
  | 'o_toy'
  | 'q_tease'
  | 'r_0_0'
  | 'r_0_1'
  | 'r_0_2'
  | 'r_0_3'
  | 'r_0_4'
  | 'r_1_0'
  | 'r_1_1'
  | 'r_1_2'
  | 'r_1_3'
  | 'r_1_4'
  | 'r_2_0'
  | 'r_2_1'
  | 'r_2_2'
  | 'r_2_3'
  | 'r_2_4'
  | 'r_3_0'
  | 'r_3_1'
  | 'r_3_2'
  | 'r_3_3'
  | 'r_3_4'
  | 'r_4_0'
  | 'r_4_1'
  | 'r_4_2'
  | 'r_4_3'
  | 'r_4_4'
  | 'r_5_0'
  | 'r_5_1'
  | 'r_5_2'
  | 'r_5_3'
  | 'r_5_4'
  | 's0'
  | 's1'
  | 's2'
  | 's3'
  | 's4'
  | 't_again'
  | 't_again2'
  | 't_back'
  | 't_back2'
  | 't_hand'
  | 't_hand2'
  | 't_hand3'
  | 't_hand4'
  | 't_head'
  | 't_head2'
  | 't_head3'
  | 't_head4'
  | 't_wake'
  | 't_wake2'
  | 'x_bomb'
  | 'x_close'
  | 'x_cup'
  | 'x_escape'
  | 'x_loss'
  | 'x_nap'
  | 'x_pass'
  | 'x_urge'
  | 'x_win';

const extraSheets = [extra0, extra1, extra2, extra3, extra4, extra5];
const bespokeSheets = import.meta.glob<string>('./art/poses/c*_s*.webp', { eager: true, import: 'default' });

export function sheetUrl(id: number, sheet: number): string {
  if (!sheet) return extraSheets[id];
  return bespokeSheets[`./art/poses/c${id}_s${sheet}.webp`];
}

export function poseSlot(id: number, pose: PoseKey): readonly [url: string, cell: number] {
  const slot = poseSlots[id]?.[pose] ?? [0, 0];
  return [sheetUrl(id, slot[0]), slot[1]];
}

export function castSheetUrls(id: number): string[] {
  return [0, 1, 2, 3, 4, 5, 6, 7].map((s) => sheetUrl(id, s)).filter(Boolean);
}

type Slot = readonly [sheet: number, cell: number];
export const poseSlots: Partial<Record<PoseKey, Slot>>[] = [
  {
    c_bid1: [6, 7],
    c_bid2: [6, 8],
    c_bid3: [0, 2],
    c_left1: [6, 5],
    c_left2: [6, 4],
    c_nobid: [6, 6],
    c_pass: [6, 3],
    m_capp: [6, 0],
    m_capp_pour: [6, 1],
    m_cgbet: [6, 2],
    m_eatpoke: [5, 7],
    m_servepoke: [5, 8],
    o_peek: [0, 0],
    o_sip: [0, 5],
    o_snack: [0, 4],
    o_tease: [0, 1],
    o_think: [0, 7],
    o_toy: [0, 8],
    q_tease: [5, 6],
    r_1_0: [1, 5],
    r_1_1: [1, 6],
    r_1_2: [1, 7],
    r_1_3: [1, 8],
    r_1_4: [2, 0],
    r_2_0: [2, 1],
    r_2_1: [2, 2],
    r_2_2: [2, 3],
    r_2_3: [2, 4],
    r_2_4: [2, 5],
    r_3_0: [2, 6],
    r_3_1: [2, 7],
    r_3_2: [2, 8],
    r_3_3: [3, 0],
    r_3_4: [3, 1],
    r_4_0: [3, 2],
    r_4_1: [3, 3],
    r_4_2: [3, 4],
    r_4_3: [3, 5],
    r_4_4: [3, 6],
    r_5_0: [3, 7],
    r_5_1: [3, 8],
    r_5_2: [4, 0],
    r_5_3: [4, 1],
    r_5_4: [4, 2],
    s0: [1, 0],
    s1: [1, 1],
    s2: [1, 2],
    s3: [1, 3],
    s4: [1, 4],
    t_again: [4, 5],
    t_again2: [7, 6],
    t_back: [4, 6],
    t_back2: [7, 7],
    t_hand: [4, 4],
    t_hand2: [7, 3],
    t_hand3: [7, 4],
    t_hand4: [7, 5],
    t_head: [4, 3],
    t_head2: [7, 0],
    t_head3: [7, 1],
    t_head4: [7, 2],
    t_wake: [4, 7],
    t_wake2: [7, 8],
    x_bomb: [0, 6],
    x_close: [5, 0],
    x_cup: [5, 3],
    x_escape: [5, 1],
    x_loss: [5, 5],
    x_nap: [0, 3],
    x_pass: [4, 8],
    x_urge: [5, 2],
    x_win: [5, 4],
  },
  {
    c_bid1: [6, 7],
    c_bid2: [6, 8],
    c_bid3: [0, 2],
    c_left1: [6, 5],
    c_left2: [6, 4],
    c_nobid: [6, 6],
    c_pass: [6, 3],
    m_capp: [6, 0],
    m_capp_pour: [6, 1],
    m_cgbet: [6, 2],
    m_eatpoke: [5, 7],
    m_servepoke: [5, 8],
    o_peek: [0, 0],
    o_sip: [0, 5],
    o_snack: [0, 4],
    o_tease: [0, 1],
    o_think: [0, 7],
    o_toy: [5, 5],
    q_tease: [5, 6],
    r_0_0: [1, 5],
    r_0_1: [1, 6],
    r_0_2: [1, 7],
    r_0_3: [1, 8],
    r_0_4: [0, 6],
    r_2_0: [2, 0],
    r_2_1: [2, 1],
    r_2_2: [2, 2],
    r_2_3: [2, 3],
    r_2_4: [2, 4],
    r_3_0: [2, 5],
    r_3_1: [2, 6],
    r_3_2: [2, 7],
    r_3_3: [2, 8],
    r_3_4: [3, 0],
    r_4_0: [3, 1],
    r_4_1: [3, 2],
    r_4_2: [3, 3],
    r_4_3: [3, 4],
    r_4_4: [3, 5],
    r_5_0: [3, 6],
    r_5_1: [3, 7],
    r_5_2: [3, 8],
    r_5_3: [4, 0],
    r_5_4: [4, 1],
    s0: [1, 0],
    s1: [1, 1],
    s2: [1, 2],
    s3: [1, 3],
    s4: [1, 4],
    t_again: [4, 4],
    t_again2: [7, 6],
    t_back: [4, 5],
    t_back2: [7, 7],
    t_hand: [4, 3],
    t_hand2: [7, 3],
    t_hand3: [7, 4],
    t_hand4: [7, 5],
    t_head: [4, 2],
    t_head2: [7, 0],
    t_head3: [7, 1],
    t_head4: [7, 2],
    t_wake: [4, 6],
    t_wake2: [7, 8],
    x_bomb: [4, 8],
    x_close: [5, 0],
    x_cup: [5, 3],
    x_escape: [5, 1],
    x_loss: [5, 4],
    x_nap: [0, 3],
    x_pass: [4, 7],
    x_urge: [5, 2],
    x_win: [0, 8],
  },
  {
    c_bid1: [6, 7],
    c_bid2: [6, 8],
    c_bid3: [0, 2],
    c_left1: [6, 5],
    c_left2: [6, 4],
    c_nobid: [6, 6],
    c_pass: [6, 3],
    m_capp: [6, 0],
    m_capp_pour: [6, 1],
    m_cgbet: [6, 2],
    m_eatpoke: [5, 7],
    m_servepoke: [5, 8],
    o_peek: [0, 0],
    o_sip: [0, 5],
    o_snack: [0, 4],
    o_tease: [0, 1],
    o_think: [0, 7],
    o_toy: [5, 5],
    q_tease: [5, 6],
    r_0_0: [1, 4],
    r_0_1: [1, 5],
    r_0_2: [1, 6],
    r_0_3: [1, 7],
    r_0_4: [1, 8],
    r_1_0: [2, 0],
    r_1_1: [2, 1],
    r_1_2: [2, 2],
    r_1_3: [2, 3],
    r_1_4: [2, 4],
    r_3_0: [2, 5],
    r_3_1: [2, 6],
    r_3_2: [2, 7],
    r_3_3: [2, 8],
    r_3_4: [3, 0],
    r_4_0: [3, 1],
    r_4_1: [3, 2],
    r_4_2: [3, 3],
    r_4_3: [3, 4],
    r_4_4: [3, 5],
    r_5_0: [3, 6],
    r_5_1: [3, 7],
    r_5_2: [3, 8],
    r_5_3: [4, 0],
    r_5_4: [4, 1],
    s0: [1, 0],
    s1: [1, 1],
    s2: [1, 2],
    s3: [0, 6],
    s4: [1, 3],
    t_again: [4, 4],
    t_again2: [7, 6],
    t_back: [4, 5],
    t_back2: [7, 7],
    t_hand: [4, 3],
    t_hand2: [7, 3],
    t_hand3: [7, 4],
    t_hand4: [7, 5],
    t_head: [4, 2],
    t_head2: [7, 0],
    t_head3: [7, 1],
    t_head4: [7, 2],
    t_wake: [4, 6],
    t_wake2: [7, 8],
    x_bomb: [4, 8],
    x_close: [5, 0],
    x_cup: [5, 3],
    x_escape: [5, 1],
    x_loss: [5, 4],
    x_nap: [0, 3],
    x_pass: [4, 7],
    x_urge: [5, 2],
    x_win: [0, 8],
  },
  {
    c_bid1: [6, 7],
    c_bid2: [6, 8],
    c_bid3: [0, 2],
    c_left1: [6, 5],
    c_left2: [6, 4],
    c_nobid: [6, 6],
    c_pass: [6, 3],
    m_capp: [6, 0],
    m_capp_pour: [6, 1],
    m_cgbet: [6, 2],
    m_eatpoke: [5, 7],
    m_servepoke: [5, 8],
    o_peek: [0, 0],
    o_sip: [0, 5],
    o_snack: [0, 4],
    o_tease: [0, 1],
    o_think: [0, 7],
    o_toy: [5, 5],
    q_tease: [5, 6],
    r_0_0: [1, 5],
    r_0_1: [1, 6],
    r_0_2: [1, 7],
    r_0_3: [1, 8],
    r_0_4: [2, 0],
    r_1_0: [2, 1],
    r_1_1: [2, 2],
    r_1_2: [2, 3],
    r_1_3: [2, 4],
    r_1_4: [2, 5],
    r_2_0: [2, 6],
    r_2_1: [2, 7],
    r_2_2: [2, 8],
    r_2_3: [3, 0],
    r_2_4: [3, 1],
    r_4_0: [3, 2],
    r_4_1: [3, 3],
    r_4_2: [3, 4],
    r_4_3: [3, 5],
    r_4_4: [3, 6],
    r_5_0: [3, 7],
    r_5_1: [3, 8],
    r_5_2: [4, 0],
    r_5_3: [4, 1],
    r_5_4: [4, 2],
    s0: [1, 0],
    s1: [1, 1],
    s2: [1, 2],
    s3: [1, 3],
    s4: [1, 4],
    t_again: [4, 5],
    t_again2: [7, 6],
    t_back: [4, 6],
    t_back2: [7, 7],
    t_hand: [4, 4],
    t_hand2: [7, 3],
    t_hand3: [7, 4],
    t_hand4: [7, 5],
    t_head: [4, 3],
    t_head2: [7, 0],
    t_head3: [7, 1],
    t_head4: [7, 2],
    t_wake: [4, 7],
    t_wake2: [7, 8],
    x_bomb: [0, 6],
    x_close: [5, 0],
    x_cup: [5, 3],
    x_escape: [5, 1],
    x_loss: [5, 4],
    x_nap: [0, 3],
    x_pass: [4, 8],
    x_urge: [5, 2],
    x_win: [0, 8],
  },
  {
    c_bid1: [6, 7],
    c_bid2: [6, 8],
    c_bid3: [0, 2],
    c_left1: [6, 5],
    c_left2: [6, 4],
    c_nobid: [6, 6],
    c_pass: [6, 3],
    m_capp: [6, 0],
    m_capp_pour: [6, 1],
    m_cgbet: [6, 2],
    m_eatpoke: [5, 7],
    m_servepoke: [5, 8],
    o_peek: [0, 1],
    o_sip: [0, 5],
    o_snack: [0, 4],
    o_tease: [0, 0],
    o_think: [0, 7],
    o_toy: [5, 5],
    q_tease: [5, 6],
    r_0_0: [1, 5],
    r_0_1: [1, 6],
    r_0_2: [0, 6],
    r_0_3: [1, 7],
    r_0_4: [1, 8],
    r_1_0: [2, 0],
    r_1_1: [2, 1],
    r_1_2: [2, 2],
    r_1_3: [2, 3],
    r_1_4: [2, 4],
    r_2_0: [2, 5],
    r_2_1: [2, 6],
    r_2_2: [2, 7],
    r_2_3: [2, 8],
    r_2_4: [3, 0],
    r_3_0: [3, 1],
    r_3_1: [3, 2],
    r_3_2: [3, 3],
    r_3_3: [3, 4],
    r_3_4: [3, 5],
    r_5_0: [3, 6],
    r_5_1: [3, 7],
    r_5_2: [3, 8],
    r_5_3: [4, 0],
    r_5_4: [4, 1],
    s0: [1, 0],
    s1: [1, 1],
    s2: [1, 2],
    s3: [1, 3],
    s4: [1, 4],
    t_again: [4, 4],
    t_again2: [7, 6],
    t_back: [4, 5],
    t_back2: [7, 7],
    t_hand: [4, 3],
    t_hand2: [7, 3],
    t_hand3: [7, 4],
    t_hand4: [7, 5],
    t_head: [4, 2],
    t_head2: [7, 0],
    t_head3: [7, 1],
    t_head4: [7, 2],
    t_wake: [4, 6],
    t_wake2: [7, 8],
    x_bomb: [4, 8],
    x_close: [5, 0],
    x_cup: [5, 3],
    x_escape: [5, 1],
    x_loss: [5, 4],
    x_nap: [0, 3],
    x_pass: [4, 7],
    x_urge: [5, 2],
    x_win: [0, 8],
  },
  {
    c_bid1: [6, 7],
    c_bid2: [6, 8],
    c_bid3: [0, 2],
    c_left1: [6, 5],
    c_left2: [6, 4],
    c_nobid: [6, 6],
    c_pass: [6, 3],
    m_capp: [6, 0],
    m_capp_pour: [6, 1],
    m_cgbet: [6, 2],
    m_eatpoke: [5, 7],
    m_servepoke: [5, 8],
    o_peek: [0, 0],
    o_sip: [0, 5],
    o_snack: [0, 4],
    o_tease: [0, 1],
    o_think: [0, 7],
    o_toy: [5, 5],
    q_tease: [5, 6],
    r_0_0: [1, 5],
    r_0_1: [1, 6],
    r_0_2: [1, 7],
    r_0_3: [1, 8],
    r_0_4: [2, 0],
    r_1_0: [2, 1],
    r_1_1: [2, 2],
    r_1_2: [2, 3],
    r_1_3: [2, 4],
    r_1_4: [2, 5],
    r_2_0: [2, 6],
    r_2_1: [2, 7],
    r_2_2: [0, 6],
    r_2_3: [2, 8],
    r_2_4: [3, 0],
    r_3_0: [3, 1],
    r_3_1: [3, 2],
    r_3_2: [3, 3],
    r_3_3: [3, 4],
    r_3_4: [3, 5],
    r_4_0: [3, 6],
    r_4_1: [3, 7],
    r_4_2: [3, 8],
    r_4_3: [4, 0],
    r_4_4: [4, 1],
    s0: [1, 0],
    s1: [1, 1],
    s2: [1, 2],
    s3: [1, 3],
    s4: [1, 4],
    t_again: [4, 4],
    t_again2: [7, 6],
    t_back: [4, 5],
    t_back2: [7, 7],
    t_hand: [4, 3],
    t_hand2: [7, 3],
    t_hand3: [7, 4],
    t_hand4: [7, 5],
    t_head: [4, 2],
    t_head2: [7, 0],
    t_head3: [7, 1],
    t_head4: [7, 2],
    t_wake: [4, 6],
    t_wake2: [7, 8],
    x_bomb: [4, 8],
    x_close: [5, 0],
    x_cup: [5, 3],
    x_escape: [5, 1],
    x_loss: [5, 4],
    x_nap: [0, 3],
    x_pass: [4, 7],
    x_urge: [5, 2],
    x_win: [0, 8],
  },
];
