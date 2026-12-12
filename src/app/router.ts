import { mustEl } from '../shared/ui/dom';
import { type GameId, games, isGame } from './catalog';
import { type GamePage, mountGame } from './game';
import { rememberGame, type Section, setupLibrary } from './library';

function route(): GameId | Section {
  const name = location.hash.replace(/^#\/?/, '');
  return isGame(name) || name === 'favorites' || name === 'recent' ? name : 'home';
}

export function startRouter(): void {
  const showLibrary = setupLibrary();
  const pages = new Map<GameId, GamePage>();
  const loading = mustEl('loading');
  const retry = mustEl('retry');
  const title = document.title;
  const tabs = document.querySelectorAll<HTMLElement>('[data-tab]');
  let active: GamePage | undefined;
  let revision = 0;

  async function navigate(): Promise<void> {
    const request = ++revision;
    const name = route();
    active?.leave();
    active = undefined;
    loading.hidden = true;
    for (const tab of tabs) {
      if (tab.dataset.tab === name) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    }
    window.scrollTo(0, 0);
    if (!isGame(name)) {
      document.title = title;
      showLibrary(name);
      return;
    }
    mustEl<HTMLInputElement>('query').value = '';
    mustEl('search').classList.remove('expanded');
    mustEl('view-home').classList.remove('active');
    const game = games[name];
    document.title = `${game.title} — ${title.split(' — ')[0]}`;
    try {
      let page = pages.get(name);
      if (!page) {
        retry.hidden = true;
        loading.hidden = false;
        mustEl('load-message').textContent = `正在载入${game.title}…`;
        const module = await game.load();
        if (request !== revision || route() !== name) return;
        page = mountGame(name, module.default);
        pages.set(name, page);
      }
      loading.hidden = true;
      active = page;
      page.enter();
      rememberGame(name);
    } catch (error) {
      if (request !== revision || route() !== name) return;
      active?.leave();
      loading.hidden = false;
      retry.hidden = false;
      mustEl('load-message').textContent = `${game.title}载入失败，请检查网络后再试。`;
      console.error(`[router] ${name}`, error);
    }
  }

  retry.addEventListener('click', navigate);
  window.addEventListener('hashchange', navigate);
  void navigate();
}
