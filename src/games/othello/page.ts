import '../pencil.css';
import { boardPage, type GameModule } from '../../app/game';
import { OthelloController } from './controller';
import view from './view.html?raw';

declare global {
  interface Window {
    othelloCtrl?: OthelloController;
  }
}

export default {
  view,
  subtitle: 'OTHELLO · 8 × 8',
  mount({ root, ai, audio }) {
    const controller = new OthelloController(root.querySelector('canvas')!, ai, audio);
    window.othelloCtrl = controller;
    return boardPage(controller);
  },
} satisfies GameModule;
