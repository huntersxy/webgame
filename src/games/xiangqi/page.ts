import './styles.css';
import { boardPage, type GameModule } from '../../app/game';
import { XiangqiController } from './controller';
import view from './view.html?raw';

export default {
  view,
  subtitle: 'XIANGQI · 楚河汉界',
  mount: ({ root, ai, audio }) => boardPage(new XiangqiController(root.querySelector('canvas')!, ai, audio)),
} satisfies GameModule;
