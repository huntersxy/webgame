import type { GameModule } from '../../app/game';
import { StormController } from './controller';
import view from './view.html?raw';
import './styles.css';

export default {
  view,
  subtitle: 'STORM RANCH 3D · 肉鸽对抗',
  controlsLabel: '风暴控制',
  mount({ root }) {
    const controller = new StormController(root);
    return {
      enter() {
        controller.enter();
      },
      leave() {
        controller.leave();
      },
    };
  },
} satisfies GameModule;
