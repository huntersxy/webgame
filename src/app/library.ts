import { mustEl } from '../shared/ui/dom';
import { type GameId, gameIds, games, isGame } from './catalog';
import { icon } from './icons';

const sections = {
  home: { label: '游戏库', mark: 'pad' },
  favorites: { label: '我的收藏', mark: 'heart' },
  recent: { label: '最近玩过', mark: 'clock' },
} as const;
export type Section = keyof typeof sections;

function readList(key: string): GameId[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(data) ? Array.from(new Set(data.filter(isGame))) : [];
  } catch {
    return [];
  }
}

function saveList(key: string, items: GameId[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    console.warn('无法保存游戏列表，本次更改仅在当前页面生效');
  }
}

const favorites = new Set(readList('pond-favorites'));
let recent = readList('pond-recent');

export function rememberGame(id: GameId): void {
  recent = [id, ...recent.filter((item) => item !== id)];
  saveList('pond-recent', recent);
}

export function favoriteButton(id: GameId): string {
  return `<button class="favorite" data-favorite="${id}" aria-label="收藏${games[id].title}" aria-pressed="${favorites.has(id)}">${icon('heart')}</button>`;
}

function card(id: GameId, index: number): string {
  const { title, cover, description } = games[id];
  return `<article class="game-card" style="--index:${index}">
    <a href="#/${id}" aria-label="开始${title}" class="shine">
      <img src="${cover}" alt="" width="620" height="306">
      <div class="caption"><div><h3>${title}</h3><p>${description}</p></div>
        <span class="play">${icon('play')}</span>
      </div>
    </a>
    ${favoriteButton(id)}
  </article>`;
}

export function setupLibrary() {
  const home = mustEl('view-home');
  const grid = mustEl('games');
  const filters = mustEl('filters');
  const query = mustEl<HTMLInputElement>('query');
  const search = mustEl<HTMLFormElement>('search');
  const records = mustEl<HTMLDialogElement>('records');
  const categories = ['全部', ...new Set(gameIds.map((id) => games[id].category))];
  let current: Section = 'home';
  let category = categories[0];
  let renderedGames: string | undefined;

  function render(): void {
    const term = query.value.trim().toLowerCase();
    const items = current === 'recent' ? recent : current === 'favorites' ? [...favorites].reverse() : gameIds;
    const result = items.filter((id) => {
      const game = games[id];
      const matches = `${game.title} ${id} ${game.category} ${game.description}`.toLowerCase().includes(term);
      return matches && (category === categories[0] || category === game.category);
    });
    const section = sections[current];
    const heading = term ? '搜索结果' : section.label;
    mustEl('library-title').innerHTML = `${icon(term ? 'search' : section.mark)}${heading}`;
    mustEl('welcome').hidden = current !== 'home' || !!term;
    for (const button of filters.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.textContent === category));
    }
    const visibleGames = result.join(',');
    if (renderedGames !== visibleGames) {
      grid.innerHTML = result.map(card).join('');
      renderedGames = visibleGames;
    }
    mustEl('empty').hidden = result.length > 0;
    mustEl('empty-message').textContent =
      term || category !== categories[0]
        ? '没有匹配的游戏，换个关键词或分类试试吧。'
        : current === 'favorites'
          ? '点一下游戏封面上的爱心，就能在这里找到它。'
          : '还没玩过游戏，去大厅挑一款吧。';
  }

  filters.innerHTML = categories.map((name) => `<button>${name}</button>`).join('');
  filters.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest('button');
    if (!button) return;
    category = button.textContent;
    render();
  });
  document.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const button = target.closest<HTMLButtonElement>('[data-favorite]');
    const id = button?.dataset.favorite;
    if (button && id && isGame(id)) {
      if (!favorites.delete(id)) favorites.add(id);
      saveList('pond-favorites', [...favorites]);
      for (const control of document.querySelectorAll(`[data-favorite="${id}"]`)) {
        control.setAttribute('aria-pressed', String(favorites.has(id)));
      }
      if (current === 'favorites' && home.classList.contains('active')) render();
    }
    if (target.closest('a[href="#/"]')) {
      category = categories[0];
      query.value = '';
      if (current === 'home') render();
    }
    if (!search.contains(target) && !query.value) search.classList.remove('expanded');
  });
  function runSearch(): void {
    if (home.classList.contains('active')) render();
    else location.hash = '#/';
  }
  query.addEventListener('input', runSearch);
  query.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    query.value = '';
    search.classList.remove('expanded');
    if (home.classList.contains('active')) render();
  });
  search.addEventListener('submit', (event) => {
    event.preventDefault();
    search.classList.add('expanded');
    query.focus();
    if (query.value) runSearch();
  });
  mustEl('profile').addEventListener('click', () => records.showModal());
  mustEl('random').addEventListener('click', () => {
    location.hash = `#/${gameIds[Math.floor(Math.random() * gameIds.length)]}`;
  });

  return (section: Section) => {
    if (current !== section) category = categories[0];
    if (home.classList.contains('active')) {
      query.value = '';
      search.classList.remove('expanded');
    }
    current = section;
    home.classList.add('active');
    render();
  };
}
