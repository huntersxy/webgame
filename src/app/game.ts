import { AIBridge } from '../shared/ai/ai-bridge';
import { AudioEngine } from '../shared/ui/audio';
import { setupDemonAssets } from '../shared/ui/demon';
import { mustEl } from '../shared/ui/dom';
import { type GameId, gameIds, games } from './catalog';
import { icon } from './icons';
import { favoriteButton } from './library';

export interface GamePage {
  enter(): void;
  leave(): void;
}

interface GameContext {
  root: HTMLElement;
  ai: AIBridge;
  audio: AudioEngine;
}

export interface GameModule {
  view: string;
  subtitle: string;
  controlsLabel?: string;
  mount(context: GameContext): Pick<GamePage, 'enter'> & Partial<Pick<GamePage, 'leave'>>;
}

interface BoardController {
  redraw(): void;
  warmUp?(): void;
}

export function boardPage(controller: BoardController) {
  return {
    enter() {
      controller.redraw();
      controller.warmUp?.();
    },
  };
}

let sharedAI: AIBridge | undefined;

export function mountGame(id: GameId, game: GameModule): GamePage {
  const template = document.createElement('template');
  template.innerHTML = game.view;
  const part = (name: string) => template.content.querySelector<HTMLTemplateElement>(`template[data-part="${name}"]`)?.innerHTML ?? '';
  if (!part('stage') || !part('controls')) throw new Error(`${id} 缺少游戏舞台或操作面板`);
  const root = document.createElement('section');
  root.id = `view-${id}`;
  root.className = 'view game-page active';
  const tabs = [
    ['controls', game.controlsLabel ?? '对局操作'],
    ['details', '对局详情'],
    ['rules', '玩法说明'],
  ].filter(([name]) => part(name));
  root.innerHTML = `
    <div class="game-nav">
      <a href="#/" class="return">${icon('back')}返回大厅</a>
      ${part('actions')}
      <select aria-label="切换游戏">${gameIds.map((key) => `<option value="${key}">${games[key].title}</option>`).join('')}</select>
      ${favoriteButton(id)}
    </div>
    <div class="layout">
      <div class="board-wrap">
        <div class="board-head">
          <h1>${games[id].title} <small>${game.subtitle}</small></h1>
          ${part('status')}
        </div>
        ${part('stage')}
        <div class="stage-foot">${part('foot')}</div>
      </div>
      <aside class="panel">
        <div class="panel-nav" role="group" aria-label="游戏面板">
          ${tabs.map(([key, label]) => `<button data-panel="${key}" aria-controls="${id}-${key}">${label}</button>`).join('')}
        </div>
        ${tabs.map(([key]) => `<div class="panel-body" id="${id}-${key}">${part(key)}</div>`).join('')}
      </aside>
    </div>`;
  const select = root.querySelector('select')!;
  select.value = id;
  select.addEventListener('change', () => {
    location.hash = `#/${select.value}`;
    select.value = id;
  });
  const buttons = root.querySelectorAll<HTMLButtonElement>('[data-panel]');
  function selectPanel(panel: string): void {
    for (const button of buttons) {
      const selected = button.dataset.panel === panel;
      button.setAttribute('aria-pressed', String(selected));
      root.querySelector<HTMLElement>(`#${id}-${button.dataset.panel}`)!.hidden = !selected;
    }
  }
  for (const button of buttons) button.addEventListener('click', () => selectPanel(button.dataset.panel!));
  selectPanel('controls');
  setupDemonAssets(root);
  const audio = new AudioEngine();
  mustEl('main').append(root);
  try {
    const instance = game.mount({
      root,
      audio,
      get ai() {
        return (sharedAI ??= new AIBridge());
      },
    });
    return {
      enter() {
        root.classList.add('active');
        audio.setActive(true);
        instance.enter();
      },
      leave() {
        root.classList.remove('active');
        audio.setActive(false);
        instance.leave?.();
      },
    };
  } catch (error) {
    root.remove();
    throw error;
  }
}
