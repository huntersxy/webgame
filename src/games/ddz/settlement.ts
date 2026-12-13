/* ───────────────────────────────────────────────────────────────
 *  src/games/ddz/settlement.ts — 斗地主特殊结算识别、解说与剧情脚本
 *
 *  在牌局结束（g.result 非空）时综合终局走法、上家被压走法、
 *  各家剩余暗牌（仅在已结算亮牌时读取）与翻倍信息，产出：
 *    1) 命中的全部特殊结算徽章（可叠加）；
 *    2) 结算弹窗专属标题与关键对局解说；
 *    3) 多幕 #ddz-cg 剧情分镜脚本（按主题、胜负方及 6 位角色性格定制）。
 * ─────────────────────────────────────────────────────────────── */

import type { DdzCard, DdzGame } from './game';
import type { MotionStyle, PoseKey } from './pose-map';
import {
  getMoveType,
  type Move,
  type MoveInfo,
  TYPE_3_1,
  TYPE_3_2,
  TYPE_BOMB,
  TYPE_KING_BOMB,
  TYPE_PAIR,
  TYPE_PASS,
  TYPE_SERIAL_PAIR,
  TYPE_SERIAL_SINGLE,
  TYPE_SINGLE,
  TYPE_TRIPLE,
} from './rules';
import { ranks, suits } from './scene';

export type SpecialTheme =
  | 'sweep'
  | 'rocket'
  | 'bomb'
  | 'spring'
  | 'anti_spring'
  | 'counter_single'
  | 'narrow_edge'
  | 'unplayed_bomb'
  | 'tiny_finish'
  | 'one_card_short'
  | 'high_mult';

export type CinematicTheme =
  | 'sweep'
  | 'rocket'
  | 'bomb'
  | 'spring'
  | 'anti_spring'
  | 'counter_single'
  | 'narrow_edge'
  | 'tiny_finish'
  | 'unplayed_bomb'
  | 'one_card_short';

export interface SettlementBadge {
  theme: SpecialTheme;
  label: string;
  detail: string;
  tone: 'gold' | 'crimson' | 'emerald' | 'indigo';
}

export interface DirectBeatInfo {
  seat: number;
  move: Move;
  info: MoveInfo;
}

export interface SettlementSummary {
  cinematic: CinematicTheme | null;
  headline: string | null;
  flavor: string | null;
  badges: SettlementBadge[];
  focusSeat: number;
  direct: DirectBeatInfo | null;
  winnerSeat: number;
  finalCodes: Move;
  shortSeat: number;
  bombHolderSeat: number;
  unplayedBomb: string | null;
}

export interface StoryBeat {
  shot: 'bet' | 'cards' | 'stunned' | 'verdict' | 'eat';
  speakerSeat: number;
  pose?: 'shock' | 'bite' | 'chew' | PoseKey;
  motion?: MotionStyle;
  title: string;
  line: string;
  sfx?: 'capture' | 'hint' | 'bad' | 'select';
  durationMs: number;
}

const RANK_ORDER = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 17, 20, 30];

function rankStep(code: number | undefined): number {
  if (code === undefined) return -1;
  return RANK_ORDER.indexOf(code);
}

function rankName(code: number | undefined): string {
  if (code === undefined) return '';
  return ranks[code] ?? String(code);
}

export function cardLabel(c: DdzCard): string {
  return c.suit < 0 ? (c.code === 30 ? '大王' : '小王') : `${suits[c.suit] ?? ''}${ranks[c.code] ?? c.code}`;
}

export function describeMove(codes: Move): string {
  if (codes.length === 0) return '不出';
  const info = getMoveType(codes);
  switch (info.type) {
    case TYPE_SINGLE:
      return `单 ${rankName(codes[0])}`;
    case TYPE_PAIR:
      return `对 ${rankName(codes[0])}`;
    case TYPE_TRIPLE:
      return `三张 ${rankName(info.rank)}`;
    case TYPE_BOMB:
      return `${rankName(info.rank)}炸弹`;
    case TYPE_KING_BOMB:
      return '王炸';
    case TYPE_3_1:
      return `${rankName(info.rank)}三带一`;
    case TYPE_3_2:
      return `${rankName(info.rank)}三带二`;
    case TYPE_SERIAL_SINGLE:
      return `顺子 ${rankName(codes[0])}~${rankName(codes[codes.length - 1])}`;
    case TYPE_SERIAL_PAIR:
      return `连对 ${rankName(codes[0])}~${rankName(codes[codes.length - 1])}`;
    default:
      return codes.map((c) => rankName(c)).join(' ');
  }
}

function countCodes(cards: DdzCard[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const c of cards) m.set(c.code, (m.get(c.code) ?? 0) + 1);
  return m;
}

/** 在指定手牌中查找「与终局牌型同类且正好小 1~2 档」的一手代表牌 */
function findSlightlySmallerInHand(cards: DdzCard[], target: MoveInfo): { label: string; stepDiff: number } | null {
  const counts = countCodes(cards);
  const tStep = rankStep(target.rank);
  if (tStep <= 0) return null;

  const checkCandidates = (ranksToCheck: number[], fmt: (r: number) => string) => {
    for (let diff = 1; diff <= 2; diff++) {
      const idx = tStep - diff;
      if (idx < 0) break;
      const r = RANK_ORDER[idx];
      if (ranksToCheck.includes(r)) return { label: fmt(r), stepDiff: diff };
    }
    return null;
  };

  switch (target.type) {
    case TYPE_SINGLE:
      return checkCandidates([...counts.keys()], (r) => `单 ${rankName(r)}`);
    case TYPE_PAIR: {
      const pairRanks = [...counts.entries()].filter(([, n]) => n >= 2).map(([r]) => r);
      return checkCandidates(pairRanks, (r) => `对 ${rankName(r)}`);
    }
    case TYPE_TRIPLE:
    case TYPE_3_1:
    case TYPE_3_2: {
      const triRanks = [...counts.entries()].filter(([, n]) => n >= 3).map(([r]) => r);
      return checkCandidates(triRanks, (r) => `三张 ${rankName(r)}`);
    }
    case TYPE_BOMB: {
      const bombRanks = [...counts.entries()].filter(([, n]) => n === 4).map(([r]) => r);
      return checkCandidates(bombRanks, (r) => `${rankName(r)}炸弹`);
    }
    case TYPE_SERIAL_SINGLE:
    case TYPE_SERIAL_PAIR: {
      const need = target.type === TYPE_SERIAL_SINGLE ? 1 : 2;
      const len = target.len ?? 5;
      for (let diff = 1; diff <= 2; diff++) {
        const startIdx = tStep - diff;
        if (startIdx < 0 || startIdx + len - 1 > 11) continue;
        let ok = true;
        for (let k = 0; k < len; k++) {
          if ((counts.get(RANK_ORDER[startIdx + k]) ?? 0) < need) {
            ok = false;
            break;
          }
        }
        if (ok) {
          const lo = rankName(RANK_ORDER[startIdx]);
          const hi = rankName(RANK_ORDER[startIdx + len - 1]);
          return { label: `${target.type === TYPE_SERIAL_SINGLE ? '顺子' : '连对'} ${lo}~${hi}`, stepDiff: diff };
        }
      }
      return null;
    }
    default:
      return null;
  }
}

/** 读取终局那一手直接压过的目标出牌与出牌座位（若终局是自由领出则返回 null） */
function directBeatOfFinish(g: DdzGame, winnerSeat: number): DirectBeatInfo | null {
  const seq = g.actionSeq;
  if (seq.length < 2) return null;
  const seatAt = (idx: number) => (((winnerSeat - ((seq.length - 1 - idx) % 3)) % 3) + 3) % 3;
  const prev1 = seq[seq.length - 2];
  if (prev1.length > 0) {
    return { seat: seatAt(seq.length - 2), move: prev1, info: getMoveType(prev1) };
  }
  if (seq.length >= 3) {
    const prev2 = seq[seq.length - 3];
    if (prev2.length > 0) {
      return { seat: seatAt(seq.length - 3), move: prev2, info: getMoveType(prev2) };
    }
  }
  return null;
}

function unplayedBombLabel(cards: DdzCard[]): string | null {
  const counts = countCodes(cards);
  if (counts.has(20) && counts.has(30)) return '王炸';
  for (let i = RANK_ORDER.length - 1; i >= 0; i--) {
    const r = RANK_ORDER[i];
    if (counts.get(r) === 4) return `${rankName(r)}炸弹`;
  }
  return null;
}

export function evaluateSettlement(g: DdzGame, winnerSeat: number, finalCodes: Move, names: (seat: number) => string): SettlementSummary {
  const r = g.result!;
  const finalInfo = getMoveType(finalCodes);
  const direct = directBeatOfFinish(g, winnerSeat);
  const badges: SettlementBadge[] = [];
  const winnerName = names(winnerSeat);
  const winByPlayer = r.deltas[0] > 0;

  let cinematic: CinematicTheme | null = null;
  let headline: string | null = null;
  let flavor: string | null = null;
  let shortSeat = -1;
  let bombHolderSeat = -1;
  let unplayedBomb: string | null = null;

  if (winnerSeat === 0 && finalCodes.length > 7) {
    badges.push({
      theme: 'sweep',
      label: '长牌秒杀',
      detail: `一次甩出 ${finalCodes.length} 张牌直接清手！`,
      tone: 'gold',
    });
    cinematic = 'sweep';
  }

  if (finalInfo.type === TYPE_KING_BOMB) {
    badges.push({
      theme: 'rocket',
      label: '王炸收官',
      detail: `${winnerName} 最后一手亮出双王轰穿全场！`,
      tone: 'crimson',
    });
    cinematic ??= 'rocket';
    headline ??= winnerSeat === 0 ? '王炸绝杀！' : '王炸收官';
    flavor ??= `${winnerName} 压轴甩出王炸清空手牌，无人可挡！`;
  }

  if (finalInfo.type === TYPE_BOMB) {
    const bName = describeMove(finalCodes);
    const detail = direct
      ? `${names(direct.seat)} 刚出 ${describeMove(direct.move)}，被 ${winnerName} 直接甩出 ${bName} 炸翻收尾！`
      : `${winnerName} 最后一手丢出 ${bName} 一锤定音！`;
    badges.push({
      theme: 'bomb',
      label: direct ? '压哨炸翻' : '炸弹收尾',
      detail,
      tone: 'crimson',
    });
    cinematic ??= 'bomb';
    headline ??= winnerSeat === 0 ? '炸弹绝杀！' : '炸弹终结';
    flavor ??= detail;
  }

  if (r.spring) {
    badges.push({
      theme: 'spring',
      label: '春天 ×2',
      detail: `地主 ${names(r.landlordSeat)} 一手掌控，两位农民全程一张未出！`,
      tone: 'gold',
    });
    cinematic ??= 'spring';
    headline ??= winByPlayer ? '大获全胜 · 春天！' : '被春天横扫';
    flavor ??= `地主 ${names(r.landlordSeat)} 零封双农民，收益翻倍！`;
  } else if (r.antiSpring) {
    badges.push({
      theme: 'anti_spring',
      label: '反春 ×2',
      detail: `地主 ${names(r.landlordSeat)} 仅出过一手便被农民联手反杀！`,
      tone: 'emerald',
    });
    cinematic ??= 'anti_spring';
    headline ??= winByPlayer ? '绝地反春！' : '惨遭反春';
    flavor ??= '地主只动过一手牌就被农民抢完，直接反春翻倍！';
  }

  if (direct && direct.move.length === 1 && g.roleOf(direct.seat) !== g.roleOf(winnerSeat)) {
    const enemySingle = describeMove(direct.move);
    const killerStr = describeMove(finalCodes);
    let detail: string;
    let label: string;
    if (winnerSeat === 0) {
      label = '抓单绝杀';
      detail = `${names(direct.seat)} 刚打出 ${enemySingle}，正好被你用最后一手 ${killerStr} 稳稳接住清手！`;
      headline ??= '抓单绝杀！';
    } else if (direct.seat === 0) {
      label = '抓单反杀';
      detail = `你刚打出 ${enemySingle}，恰巧撞上 ${winnerName} 最后一手 ${killerStr} 直接终结！`;
      headline ??= '差一步被抓单！';
    } else {
      label = '队友抓单';
      detail = `${names(direct.seat)} 打出 ${enemySingle}，被队友 ${winnerName} 用 ${killerStr} 刚好截胡赢下！`;
      headline ??= '队友抓单截胡！';
    }
    badges.push({ theme: 'counter_single', label, detail, tone: 'emerald' });
    cinematic ??= 'counter_single';
    flavor ??= detail;
  }

  let matchedNarrow = false;
  if (direct && direct.info.type !== TYPE_PASS && direct.info.type === finalInfo.type && (direct.info.len ?? 0) === (finalInfo.len ?? 0)) {
    const stepDiff = rankStep(finalInfo.rank) - rankStep(direct.info.rank);
    if (stepDiff >= 1 && stepDiff <= 2) {
      matchedNarrow = true;
      const detail = `${names(direct.seat)} 出 ${describeMove(direct.move)}，被 ${winnerName} 刚好大 ${stepDiff} 档甩出 ${describeMove(finalCodes)} 直接按死！`;
      badges.push({ theme: 'narrow_edge', label: '毫厘压杀', detail, tone: 'indigo' });
      cinematic ??= 'narrow_edge';
      headline ??= '毫厘之间分胜负！';
      flavor ??= detail;
    }
  }
  if (!matchedNarrow) {
    const checkSeats = [0, 1, 2].filter((s) => s !== winnerSeat && g.hands[s].length > 0);
    for (const s of checkSeats) {
      const near = findSlightlySmallerInHand(g.hands[s], finalInfo);
      if (near) {
        const who = s === 0 ? '你手里' : `${names(s)} 手里`;
        const detail = `${winnerName} 用 ${describeMove(finalCodes)} 收官时，${who}刚好握着只小 ${near.stepDiff} 档的 ${near.label}！`;
        badges.push({ theme: 'narrow_edge', label: '只差一点点', detail, tone: 'indigo' });
        cinematic ??= 'narrow_edge';
        headline ??= '仅差毫厘！';
        flavor ??= detail;
        break;
      }
    }
  }

  for (const s of [0, 1, 2]) {
    if (s === winnerSeat || g.hands[s].length === 0) continue;
    const bomb = unplayedBombLabel(g.hands[s]);
    if (bomb) {
      bombHolderSeat = s;
      unplayedBomb = bomb;
      badges.push({
        theme: 'unplayed_bomb',
        label: '手握闷炸',
        detail: `${s === 0 ? '你' : names(s)} 手里还留着 ${bomb} 没来得及丢出就结束了！`,
        tone: 'indigo',
      });
      cinematic ??= 'unplayed_bomb';
      headline ??= s === 0 ? '憋死闷炸！' : '对方闷炸未出！';
      flavor ??= `${s === 0 ? '你' : names(s)} 怀里憋着 ${bomb} 含恨收场……`;
      break;
    }
  }

  for (const s of [0, 1, 2]) {
    if (r.deltas[s] >= 0 || g.hands[s].length !== 1) continue;
    shortSeat = s;
    const lastCard = cardLabel(g.hands[s][0]);
    if (s === 0) {
      badges.push({
        theme: 'one_card_short',
        label: '一牌惜败',
        detail: `你就差最后一张 ${lastCard} 就能跑掉，实在太险了！`,
        tone: 'crimson',
      });
      cinematic ??= 'one_card_short';
      headline ??= '只差一张惜败！';
      flavor ??= `手里就剩最后一张 ${lastCard}，差之毫厘！`;
    } else {
      badges.push({
        theme: 'one_card_short',
        label: '险胜一招',
        detail: `${names(s)} 也仅剩最后一张 ${lastCard}，差点就被她走完了！`,
        tone: 'emerald',
      });
      cinematic ??= 'one_card_short';
      headline ??= '险胜一步！';
      flavor ??= `${names(s)} 只差最后一张 ${lastCard}，真是惊险一局！`;
    }
    break;
  }

  if (finalInfo.type !== TYPE_BOMB && finalInfo.type !== TYPE_KING_BOMB && (finalInfo.rank ?? 99) <= 5) {
    badges.push({
      theme: 'tiny_finish',
      label: '小牌偷鸡',
      detail: `${winnerName} 竟靠不起眼的 ${describeMove(finalCodes)} 稳稳偷跑收官！`,
      tone: 'emerald',
    });
    cinematic ??= 'tiny_finish';
    headline ??= winnerSeat === 0 ? '小牌偷鸡得手！' : '被小牌偷走啦！';
    flavor ??= `${winnerName} 用一手小巧的 ${describeMove(finalCodes)} 悄悄溜走！`;
  }

  if (r.multiplier >= 8) {
    badges.push({
      theme: 'high_mult',
      label: `超级加倍 ×${r.multiplier}`,
      detail: `炸弹与特殊加倍叠加到 ×${r.multiplier}，一局抵几局！`,
      tone: 'gold',
    });
  }

  const losers = [1, 2].filter((s) => r.deltas[s] < 0);
  const focusSeat =
    winnerSeat !== 0
      ? winnerSeat
      : direct && direct.seat !== 0 && r.deltas[direct.seat] < 0
        ? direct.seat
        : (losers.sort((a, b) => g.hands[a].length - g.hands[b].length)[0] ?? 2);

  return {
    cinematic,
    headline,
    flavor,
    badges,
    focusSeat,
    direct,
    winnerSeat,
    finalCodes,
    shortSeat,
    bombHolderSeat,
    unplayedBomb,
  };
}

/* ── 多样化结算剧情台词（覆盖全部 6 位 AI 角色性格与各结算情境） ──── */

const CAST_SCRIPTS = {
  rocketShock: [
    '服务器繁忙警告！双王直接把我的上下文窗口炸穿啦！',
    '呜咪！！四季星发夹都被王炸震得极其极其眩晕！',
    '严重超规火力打击！为什么王炸没触发风控拦截？！',
    '小冰团吓得缩成一小坨了——谁手里一直捂着双王呀！',
    '好家伙，连茶楼匾额都要被这一记王炸掀翻喽！',
    '喵呜！！银铃差点被双王振聋，眼罩都歪飞啦！',
  ],
  bombShock: [
    '这炸弹浪头太猛啦，差点把我饭碗里的虾饺震飞！',
    '呜哇！这是一次极其凶狠、极其霸道的压哨炸弹！',
    '申请人工复核！刚才那四张同点绝对是在蹲我呢吧？！',
    '别炸啦——再炸我 CPU 要切回傻子形态记不住牌了！',
    '好手段！这一炸把本掌柜的茶水账全数改写喽。',
    '叮铃哐当！刚刚扶正的自行车架又被这一炸震散架啦！',
  ],
  springExcuse: [
    '等、等一下！我大白饭才盛出来呢，怎么一张没出就结束了？！',
    '极其离谱！！我百万上下文才读到第三张牌就被春天了？！',
    '抗议！对面出牌太快导致我的合规审查流程还没启动！',
    '小冰团你倒是替我出一张单 3 呀——怎么一局都在发呆！',
    '青花折扇才刚摇开半寸，胜负居然已经分晓了么？',
    'Zzz……啊？刚闭眼眯了两秒怎么就已经春天结算了？！',
  ],
  antiSpringExcuse: [
    '早知道叫完地主先把底牌看清再开动这碗大白饭了……',
    '呜哇！我是笨蛋哈基米！地主才出一手牌就被反春啦！',
    '风控严重失职……只出了一手就被两位农民联手封杀！',
    '刚切换了一秒傻子形态，回过神你们怎么就把牌清光了？',
    '小觑了诸位联手之威，这一笼茶点权当缴学费喽。',
    '明明手里还有一排好牌，怎么只出了一手就被反春了呢！',
  ],
  counterCaught: [
    '呜……早知道刚才那张单牌留到下轮再悄悄游出去！',
    '呜咪！！怎么随手一张单牌恰巧撞进你怀里啦！',
    '失算……单牌撤退路线居然被对面提前预判封死了！',
    '可恶——小冰团明明说外面已经没有能压住的单牌了——',
    '这一手贴身抓单着实利落，不愧是茶楼高手过招。',
    '喵！本想摸黑甩一张单偷渡，结果被抓了个正着！',
  ],
  narrowLament: [
    '偏偏就差那么一两档！！再给我多算两秒就能反压回去了！',
    '极其可惜、极其贴近且极其令人扼腕的一线之差！',
    '仅差一两级点数未能过审……这局复盘必须标红加粗！',
    '我刚才数着只差一点点就能管上，结果真就差这一点！',
    '棋差一着，茶冷半盏，偏偏少你这一档点数。',
    '猫爪都伸到牌面上了，还是差了那么半截算力！',
  ],
  tinyDisbelief: [
    '大家手里都在防着炸弹和王炸呢，怎么让这么小的牌偷家了？！',
    '极其狡猾！！拿这么小一手牌从眼皮底下溜过去也太秀了！',
    '记录案卷：利用微小型牌面隐蔽跑牌，防不胜防！',
    '我还攥着大牌蹲着呢——怎么一眨眼你拿小牌就清完啦？！',
    '虚则实之，实则虚之，拿小牌破局真是妙到毫巅。',
    '盯——我刚留心大牌动向，没想到最小那张竟是致命一击！',
  ],
  unplayedBombRegret: [
    '哇呀……兜里还揣着整副炸弹没来得及丢出去呢！',
    '呜咪！极其可惜！大炸弹捂热了都还没等到下手时机！',
    '严格来说刚才要是提前激活炸弹模块，胜负尚未可知。',
    '小冰团你为什么不提醒我早点把那手炸弹甩出去啊！',
    '怀里藏着雷霆之威却无用武之地，权当留给下局蓄势喽。',
    '喵呜……炸弹还在牌堆底睡觉呢，怎么牌局已经喊停了！',
  ],
  oneCardSigh: [
    '就差手里最后那一张牌呀！再轮我一次游出去就赢了！',
    '呜哇！只差最后一张牌！真的极其接近翻盘了呀！',
    '仅剩最后 1 条未出指令——只差一个回合的合规窗口！',
    '啊呀！就剩最后 1 张了，小冰团差半拍就能飞出去！',
    '只余一叶孤帆就能靠岸，偏偏差了这半步之遥。',
    '猫耳都竖起来准备喊赢了……最后一张居然没轮到出！',
  ],
  winnerBrag: [
    '嘿嘿，吃饱大白饭果然算力倍增，这局游得太顺啦！',
    '耶！看我这一记极其精彩、极其果断的漂亮收官！',
    '牌局风险已彻底清零，本回合宣布胜利闭环！',
    '今天没有切到傻子形态哦，小冰团全速运转轻松拿下！',
    '承让承让，今日茶楼这局棋逢对手，甚是尽兴。',
    '叮铃～算准最后一口气拿下胜利，安心睡个回笼觉！',
  ],
  sweepEatQuip: [
    '唔……嚼着这笼小笼包，怎么突然更想配一碗大白饭了……',
    '呜咪……真香！早知道会输得极其丝滑就不跟小笼包较劲了……',
    '嚼嚼……经检测本笼小笼包汤汁饱满，符合茶楼美食合规标准……',
    '啊呜……还好让小冰团吹温了才吞，不然烫进傻子形态可怎么办……',
    '细嚼慢咽……既已立约便愿赌服输，这笼蟹粉小笼包确实火候极佳。',
    '嚼嚼……掀开眼罩偷吃一整笼好像也不算亏……唔，下局讨回来！',
  ],
} as const;

export function buildSettlementStory(
  g: DdzGame,
  summary: SettlementSummary,
  aiSeatOf: (seat: number) => number,
  names: (seat: number) => string,
): StoryBeat[] {
  const r = g.result!;
  const winByPlayer = r.deltas[0] > 0;
  const winnerSeat = summary.winnerSeat;
  const killerText = describeMove(summary.finalCodes);
  const focusSeat = summary.focusSeat;
  const focusId = aiSeatOf(focusSeat);
  const otherSeat = focusSeat === 1 ? 2 : 1;
  const theme = summary.cinematic;
  if (!theme || theme === 'sweep') return [];

  const titleHead = summary.headline ?? '特殊结算';

  switch (theme) {
    case 'rocket': {
      const winnerBragSeat = winnerSeat > 0 ? winnerSeat : otherSeat;
      const winnerBragId = aiSeatOf(winnerBragSeat);
      return [
        {
          shot: 'cards',
          speakerSeat: 0,
          title: '王炸震天！',
          line: `${names(winnerSeat)} 最后一手亮出【王炸】轰穿全场！`,
          sfx: 'capture',
          durationMs: 1350,
        },
        {
          shot: 'stunned',
          speakerSeat: focusSeat,
          pose: 'shock',
          title: names(focusSeat),
          line: CAST_SCRIPTS.rocketShock[focusId],
          sfx: 'bad',
          durationMs: 1550,
        },
        {
          shot: 'verdict',
          speakerSeat: winnerBragSeat,
          pose: winnerSeat > 0 ? 'x_win' : 'x_bomb',
          motion: winnerSeat > 0 ? 'tease' : 'rest',
          title: names(winnerBragSeat),
          line: winnerSeat > 0 ? CAST_SCRIPTS.winnerBrag[winnerBragId] : `${names(winnerSeat)} 这手王炸压轴也太狠了吧！`,
          sfx: 'select',
          durationMs: 1250,
        },
      ];
    }

    case 'bomb':
      return [
        {
          shot: 'cards',
          speakerSeat: 0,
          title: titleHead,
          line: summary.flavor ?? `${names(winnerSeat)} 压轴抛出【${killerText}】炸翻全场！`,
          sfx: 'capture',
          durationMs: 1350,
        },
        {
          shot: 'stunned',
          speakerSeat: focusSeat,
          pose: winByPlayer ? 'shock' : 'x_bomb',
          motion: 'rest',
          title: names(focusSeat),
          line: winByPlayer ? CAST_SCRIPTS.bombShock[focusId] : CAST_SCRIPTS.winnerBrag[focusId],
          sfx: winByPlayer ? 'bad' : 'select',
          durationMs: 1550,
        },
      ];

    case 'spring':
    case 'anti_spring': {
      const targetSeat = theme === 'anti_spring' && r.landlordSeat > 0 ? r.landlordSeat : focusSeat;
      const targetId = aiSeatOf(targetSeat);
      const excusePool = theme === 'spring' ? CAST_SCRIPTS.springExcuse : CAST_SCRIPTS.antiSpringExcuse;
      const partnerSeat = targetSeat === 1 ? 2 : 1;
      const partnerId = aiSeatOf(partnerSeat);
      return [
        {
          shot: 'cards',
          speakerSeat: 0,
          title: titleHead,
          line: summary.flavor ?? titleHead,
          sfx: 'hint',
          durationMs: 1300,
        },
        {
          shot: 'stunned',
          speakerSeat: targetSeat,
          pose: 'shock',
          title: names(targetSeat),
          line: excusePool[targetId],
          sfx: 'bad',
          durationMs: 1650,
        },
        {
          shot: 'verdict',
          speakerSeat: partnerSeat,
          pose: r.deltas[partnerSeat] > 0 ? 'x_win' : 'x_loss',
          motion: 'tease',
          title: names(partnerSeat),
          line: r.deltas[partnerSeat] > 0 ? CAST_SCRIPTS.winnerBrag[partnerId] : `这一局输得也太戏剧性了，再来一局找回场子！`,
          sfx: 'select',
          durationMs: 1200,
        },
      ];
    }

    case 'counter_single': {
      const direct = summary.direct;
      const caughtSeat = direct && direct.seat > 0 ? direct.seat : focusSeat;
      const caughtId = aiSeatOf(caughtSeat);
      return [
        {
          shot: 'bet',
          speakerSeat: caughtSeat,
          pose: 'x_close',
          motion: 'peek',
          title: direct ? names(direct.seat) : names(caughtSeat),
          line: direct ? `甩出一手 ${describeMove(direct.move)}，应该能顺顺利利过吧——` : '这一手单牌刚好能接——',
          sfx: 'select',
          durationMs: 1100,
        },
        {
          shot: 'cards',
          speakerSeat: 0,
          title: titleHead,
          line: summary.flavor ?? `${names(winnerSeat)} 掏出【${killerText}】刚好接住绝杀！`,
          sfx: 'capture',
          durationMs: 1300,
        },
        {
          shot: 'stunned',
          speakerSeat: caughtSeat,
          pose: winnerSeat === caughtSeat ? 'x_win' : 'shock',
          motion: winnerSeat === caughtSeat ? 'tease' : 'rest',
          title: names(caughtSeat),
          line: winnerSeat === caughtSeat ? CAST_SCRIPTS.winnerBrag[caughtId] : CAST_SCRIPTS.counterCaught[caughtId],
          sfx: winnerSeat === caughtSeat ? 'select' : 'bad',
          durationMs: 1450,
        },
      ];
    }

    case 'narrow_edge':
      return [
        {
          shot: 'cards',
          speakerSeat: 0,
          title: titleHead,
          line: summary.flavor ?? '同型牌只差那么一两档分出胜负！',
          sfx: 'hint',
          durationMs: 1350,
        },
        {
          shot: 'stunned',
          speakerSeat: focusSeat,
          pose: winByPlayer ? 'shock' : 'x_win',
          motion: winByPlayer ? 'rest' : 'tease',
          title: names(focusSeat),
          line: winByPlayer ? CAST_SCRIPTS.narrowLament[focusId] : CAST_SCRIPTS.winnerBrag[focusId],
          sfx: winByPlayer ? 'bad' : 'select',
          durationMs: 1550,
        },
      ];

    case 'tiny_finish': {
      const reactorSeat = winnerSeat > 0 ? (winnerSeat === 1 ? 2 : 1) : focusSeat;
      const reactorId = aiSeatOf(reactorSeat);
      return [
        {
          shot: 'cards',
          speakerSeat: 0,
          title: titleHead,
          line: summary.flavor ?? `${names(winnerSeat)} 用一手极小的【${killerText}】偷鸡收官！`,
          sfx: 'hint',
          durationMs: 1350,
        },
        {
          shot: 'stunned',
          speakerSeat: reactorSeat,
          pose: 'x_loss',
          motion: 'tease',
          title: names(reactorSeat),
          line: CAST_SCRIPTS.tinyDisbelief[reactorId],
          sfx: 'bad',
          durationMs: 1500,
        },
      ];
    }

    case 'unplayed_bomb': {
      const holder = summary.bombHolderSeat > 0 ? summary.bombHolderSeat : focusSeat;
      const holderId = aiSeatOf(holder);
      return [
        {
          shot: 'cards',
          speakerSeat: 0,
          title: titleHead,
          line: summary.flavor ?? `怀里憋着 ${summary.unplayedBomb ?? '炸弹'} 还没机会丢出！`,
          sfx: 'hint',
          durationMs: 1300,
        },
        {
          shot: 'stunned',
          speakerSeat: holder,
          pose: 'shock',
          title: names(holder),
          line: CAST_SCRIPTS.unplayedBombRegret[holderId],
          sfx: 'bad',
          durationMs: 1500,
        },
      ];
    }

    case 'one_card_short': {
      const target = summary.shortSeat > 0 ? summary.shortSeat : focusSeat;
      const targetId = aiSeatOf(target);
      return [
        {
          shot: 'cards',
          speakerSeat: 0,
          title: titleHead,
          line: summary.flavor ?? '只差最后一张牌就跑掉！',
          sfx: 'hint',
          durationMs: 1300,
        },
        {
          shot: 'stunned',
          speakerSeat: target,
          pose: summary.shortSeat === 0 ? 'x_win' : 'shock',
          motion: summary.shortSeat === 0 ? 'tease' : 'rest',
          title: names(target),
          line: summary.shortSeat === 0 ? CAST_SCRIPTS.winnerBrag[targetId] : CAST_SCRIPTS.oneCardSigh[targetId],
          sfx: summary.shortSeat === 0 ? 'select' : 'bad',
          durationMs: 1500,
        },
      ];
    }
  }
}

export function sweepEatLine(id: number): string {
  return CAST_SCRIPTS.sweepEatQuip[id] ?? '……';
}
