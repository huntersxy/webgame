import { mustEl } from '../shared/ui/dom';
import { beginSession } from './pwa';
import { createGameRoutes } from './routes';

export function startRouter(): void {
  const routes = createGameRoutes();
  type GameRoute = keyof typeof routes;
  type View = 'home' | GameRoute;

  const views = ['home', ...Object.keys(routes)].map((name) => mustEl(`view-${name}`));
  const tabs = document.querySelectorAll<HTMLElement>('.tab');
  const pages = new Map<GameRoute, ReturnType<(typeof routes)[GameRoute]>>();
  let releaseTornadoSession: (() => void) | undefined;

  function isGameRoute(name: string): name is GameRoute {
    return Object.hasOwn(routes, name);
  }

  function currentView(): View {
    const name = location.hash.replace(/^#\/?/, '');
    return isGameRoute(name) ? name : 'home';
  }

  function load(name: GameRoute) {
    const existing = pages.get(name);
    if (existing) return existing;
    const page = routes[name]().catch((error: unknown) => {
      // 加载失败时清掉缓存，下次进入可重试。
      pages.delete(name);
      throw error;
    });
    pages.set(name, page);
    return page;
  }

  async function activate(name: GameRoute): Promise<void> {
    try {
      const page = await load(name);
      // 控制器导入期间用户可能已经切走。
      if (currentView() === name) page.enter();
    } catch (error) {
      console.error(`[router] 「${name}」页面初始化失败`, error);
    }
  }

  function applyView(name: View): void {
    for (const tab of tabs) {
      tab.classList.toggle('active', tab.dataset.tab === name || (name === 'campaign' && tab.dataset.tab === 'gomoku'));
    }
    for (const view of views) view.classList.toggle('active', view.id === `view-${name}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (name !== 'home') void activate(name);

    // 玩家留在龙卷风页时延后 PWA 更新，给 Flash 存档留出时间。
    if (name === 'tornado') {
      releaseTornadoSession ??= beginSession();
    } else if (releaseTornadoSession) {
      releaseTornadoSession();
      releaseTornadoSession = undefined;
    }
  }

  function navigate(name: string | undefined): void {
    if (name !== 'home' && (name === undefined || !isGameRoute(name))) return;
    const hash = `#/${name}`;
    if (location.hash === hash) applyView(name);
    else location.hash = hash;
  }

  for (const tab of tabs) tab.addEventListener('click', () => navigate(tab.dataset.tab));
  for (const link of document.querySelectorAll<HTMLElement>('[data-goto]')) {
    link.addEventListener('click', () => navigate(link.dataset.goto));
  }

  if (currentView() === 'home') {
    setTimeout(() => {
      const { connection } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
      if (connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType ?? '')) return;
      void load('gomoku')
        .then((page) => page.warmUp?.())
        .catch((error: unknown) => console.error('[prefetch] 五子棋引擎预取失败', error));
    }, 1200);
  }

  window.addEventListener('hashchange', () => applyView(currentView()));
  window.addEventListener('load', () => applyView(currentView()));
  try {
    applyView(currentView());
  } catch (error) {
    console.error('[router] 首次应用路由失败，回退首页', error);
    applyView('home');
  }
}
