import { setupDemonAssets } from '../shared/ui/demon';
import { Stats } from '../shared/ui/stats';
import { setupPWA } from './pwa';
import { startRouter } from './router';

setupDemonAssets();
Stats.refresh();
startRouter();
setupPWA();
