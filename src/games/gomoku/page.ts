import { boardPage, type GameModule } from '../../app/game';
import { GomokuController } from './controller';
import view from './view.html?raw';

export default {
  view,
  subtitle: 'GOMOKU · 15 × 15',
  mount: ({ root, ai, audio }) => boardPage(new GomokuController(root.querySelector('canvas')!, ai, audio)),
} satisfies GameModule;
