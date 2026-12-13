import '../pencil.css';
import { boardPage, type GameModule } from '../../app/game';
import { GoController } from './controller';
import view from './view.html?raw';

export default {
  view,
  subtitle: 'GO · 中国规则',
  mount({ root, ai, audio }) {
    const controller = new GoController(root.querySelector('canvas')!, ai, audio);
    window.addEventListener('resize', () => {
      if (root.classList.contains('active')) controller.redraw();
    });
    return boardPage(controller);
  },
} satisfies GameModule;
