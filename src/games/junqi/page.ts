import '../pencil.css';
import { boardPage, type GameModule } from '../../app/game';
import { JunqiController } from './controller';
import view from './view.html?raw';
import './styles.css';

export default {
  view,
  subtitle: 'JUNQI · 陆战棋',
  mount: ({ root, ai, audio }) => boardPage(new JunqiController(root.querySelector('canvas')!, ai, audio)),
} satisfies GameModule;
