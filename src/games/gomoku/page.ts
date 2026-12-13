import './styles.css';
import { boardPage, type GameModule } from '../../app/game';
import { GomokuController } from './controller';
import view from './view.html?raw';

export default {
  view,
  subtitle: 'GOMOKU · 15 × 15',
  mount: ({ root, ai, audio }) => {
    const controller = new GomokuController(root.querySelector('canvas')!, ai, audio);
    const base = boardPage(controller);
    return {
      enter() {
        base.enter();
        controller.replayIntroIfEmpty();
      },
    };
  },
} satisfies GameModule;
