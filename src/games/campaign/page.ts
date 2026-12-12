import { boardPage, type GameModule } from '../../app/game';
import { CampaignController } from './controller';
import view from './view.html?raw';
import './styles.css';

export default {
  view,
  subtitle: 'CAMPAIGN',
  controlsLabel: '选择关卡',
  mount: ({ root, audio }) => boardPage(new CampaignController(root.querySelector('canvas')!, audio)),
} satisfies GameModule;
