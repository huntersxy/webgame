import type { GameModule } from '../../app/game';
import { DoudizhuController } from './controller';
import view from './view.html?raw';
import './styles.css';

export default {
  view,
  subtitle: 'DOU DI ZHU · 三人场',
  mount: ({ audio, root }) => {
    // 复用大厅的收藏、对局与规则面板，横屏时收进牌桌菜单。
    root.querySelector('#ddz-settings')!.append(root.querySelector('.panel')!, root.querySelector('.favorite')!);
    return new DoudizhuController(audio);
  },
} satisfies GameModule;
