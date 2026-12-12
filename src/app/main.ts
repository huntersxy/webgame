import { Stats } from '../shared/ui/stats';
import { setupIcons } from './icons';
import { setupPWA } from './pwa';
import { startRouter } from './router';

setupIcons();
Stats.refresh();
startRouter();
setupPWA();
