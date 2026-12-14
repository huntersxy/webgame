import campaign from './art/campaign.webp';
import ddz from './art/ddz.webp';
import go from './art/go.webp';
import gomoku from './art/gomoku.webp';
import junqi from './art/junqi.webp';
import othello from './art/othello.webp';
import storm from './art/storm.svg';
import tornado from './art/tornado.webp';
import xiangqi from './art/xiangqi.webp';
import type { GameModule } from './game';

interface Listing {
  title: string;
  category: string;
  description: string;
  cover: string;
  load: () => Promise<{ default: GameModule }>;
}

export const games = {
  gomoku: {
    title: '五子棋',
    category: '棋类对弈',
    description: '五子连珠，抢占先机',
    cover: gomoku,
    load: () => import('../games/gomoku/page'),
  },
  xiangqi: {
    title: '中国象棋',
    category: '棋类对弈',
    description: '楚河汉界，排兵布阵',
    cover: xiangqi,
    load: () => import('../games/xiangqi/page'),
  },
  othello: {
    title: '黑白棋',
    category: '棋类对弈',
    description: '落子翻转，逆转棋局',
    cover: othello,
    load: () => import('../games/othello/page'),
  },
  ddz: { title: '斗地主', category: '纸牌游戏', description: '茶楼三人场，横屏开局', cover: ddz, load: () => import('../games/ddz/page') },
  go: { title: '围棋', category: '棋类对弈', description: '方寸之间，围地争先', cover: go, load: () => import('../games/go/page') },
  junqi: {
    title: '军棋',
    category: '棋类对弈',
    description: '明棋暗战，巧夺军旗',
    cover: junqi,
    load: () => import('../games/junqi/page'),
  },
  tornado: {
    title: '龙卷风牧场',
    category: '休闲闯关',
    description: '卷起农场，席卷世界',
    cover: tornado,
    load: () => import('../games/tornado/page'),
  },
  storm: {
    title: '风暴牧场 3D',
    category: '休闲闯关',
    description: '3D 龙卷风肉鸽远征，与 AI 争锋',
    cover: storm,
    load: () => import('../games/storm/page'),
  },
  campaign: {
    title: '五子棋战役',
    category: '休闲闯关',
    description: '挑战守关者，突破防线',
    cover: campaign,
    load: () => import('../games/campaign/page'),
  },
} satisfies Record<string, Listing>;

export type GameId = keyof typeof games;
export const gameIds = Object.keys(games) as GameId[];

export function isGame(name: string): name is GameId {
  return Object.hasOwn(games, name);
}
