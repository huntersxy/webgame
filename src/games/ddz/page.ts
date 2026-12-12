import { boardPage, type GameModule } from '../../app/game';
import { DoudizhuController } from './controller';
import view from './view.html?raw';
import './styles.css';

export default {
  view,
  subtitle: 'DOU DI ZHU · 三人场',
  mount: ({ audio }) => boardPage(new DoudizhuController(audio)),
} satisfies GameModule;
