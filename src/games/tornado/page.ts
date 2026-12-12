import type { GameModule } from '../../app/game';
import { beginSession } from '../../app/pwa';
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
    let release: () => void;
    return {
      enter() {
        release = beginSession();
        controller.start();
      },
      leave() {
        release();
        controller.pause();
      },
    };
  },
} satisfies GameModule;
