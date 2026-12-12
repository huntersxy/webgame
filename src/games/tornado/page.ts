import type { GameModule } from '../../app/game';
import { mustEl } from '../../shared/ui/dom';
import { TornadoController } from './controller';
import view from './view.html?raw';
import './styles.css';

export default {
  view,
  subtitle: 'TORNADO RANCH',
  controlsLabel: '游戏操作',
  mount() {
    const controller = new TornadoController(mustEl('t-stage'), mustEl('t-status'));
    return {
      enter() {
        controller.start();
      },
      leave() {
        controller.pause();
      },
    };
  },
} satisfies GameModule;
