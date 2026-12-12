import { AIBridge } from '../shared/ai/ai-bridge';
import { AudioEngine } from '../shared/ui/audio';
import { mustEl } from '../shared/ui/dom';

declare global {
  interface Window {
    /** 黑白棋调试与浏览器冒烟入口。 */
    othelloCtrl?: import('../games/othello/controller').OthelloController;
  }
}

interface GamePage {
  enter(): void;
  warmUp?(): void;
}

interface BoardController {
  redraw(): void;
  warmUp?(): void;
}

function boardPage(controller: BoardController): GamePage {
  return {
    enter() {
      controller.redraw();
      controller.warmUp?.();
    },
    warmUp: () => controller.warmUp?.(),
  };
}

function canvas(id: string): HTMLCanvasElement {
  return mustEl<HTMLCanvasElement>(id);
}

export function createGameRoutes() {
  const ai = new AIBridge();
  const audio = new AudioEngine();
  return {
    async gomoku() {
      const { GomokuController } = await import('../games/gomoku/controller');
      return boardPage(new GomokuController(canvas('gomoku-canvas'), ai, audio));
    },
    async campaign() {
      const { CampaignController } = await import('../games/campaign/controller');
      return boardPage(new CampaignController(canvas('camp-canvas'), audio));
    },
    async go() {
      const { GoController } = await import('../games/go/controller');
      return boardPage(new GoController(canvas('go-canvas'), ai, audio));
    },
    async othello() {
      const { OthelloController } = await import('../games/othello/controller');
      const controller = new OthelloController(canvas('othello-canvas'), ai, audio);
      window.othelloCtrl = controller;
      return boardPage(controller);
    },
    async xiangqi() {
      const { XiangqiController } = await import('../games/xiangqi/controller');
      return boardPage(new XiangqiController(canvas('xiangqi-canvas'), ai, audio));
    },
    async junqi() {
      const { JunqiController } = await import('../games/junqi/controller');
      return boardPage(new JunqiController(canvas('jq-canvas'), ai, audio));
    },
    async ddz() {
      const { DoudizhuController } = await import('../games/ddz/controller');
      return boardPage(new DoudizhuController(audio));
    },
    async tornado(): Promise<GamePage> {
      const { TornadoController } = await import('../games/tornado/controller');
      const controller = new TornadoController(mustEl('t-stage'), mustEl('t-status'));
      return { enter: () => controller.start() };
    },
  };
}
