import { mustEl } from '../../shared/ui/dom';
import first from './art/pair0.webp';
import second from './art/pair2.webp';
import third from './art/pair4.webp';

export const cast = ['DeepSeek', 'Gemini', 'Claude', 'GPT', 'Qwen', 'GLM'];
export const types = [
  '不要',
  '单张',
  '对子',
  '三张',
  '炸弹',
  '王炸',
  '三带一',
  '三带二',
  '顺子',
  '连对',
  '飞机',
  '飞机带单',
  '飞机带对',
  '四带二',
  '四带两对',
];

function transient(cls: string, text: string, frames: Keyframe[], duration: number) {
  const el = document.createElement('span');
  el.className = cls;
  el.textContent = text;
  mustEl('ddz-table').append(el);
  el.animate(frames, { duration, easing: 'ease-out' }).onfinish = () => el.remove();
  return el;
}

export class Actors {
  private timers = [0, 0, 0];
  private names = ['你', '', ''];
  name(seat: number) {
    return this.names[seat];
  }
  set(seat: number, id: number) {
    const el = mustEl(`ddz-actor-${seat}`);
    this.names[seat] = cast[id];
    mustEl(`ddz-poke-${seat}`).setAttribute('aria-label', `戳戳${cast[id]}`);
    this.portrait(el, id);
  }
  portrait(el: HTMLElement, id: number) {
    el.style.backgroundImage = `url(${[first, second, third][Math.floor(id / 2)]})`;
    el.style.backgroundPosition = id % 2 ? '100% 0' : '0 0';
  }
  reset() {
    for (const seat of [1, 2]) {
      clearTimeout(this.timers[seat]);
      const el = mustEl(`ddz-actor-${seat}`);
      for (const anim of el.getAnimations()) if (!(anim instanceof CSSAnimation)) anim.cancel();
      el.classList.remove('shock');
      el.style.transform = '';
    }
    for (const node of document.querySelectorAll('.ddz-say,.ddz-spark,.ddz-call')) node.remove();
  }
  say(seat: number, msg: string, duration = 1240, extra = '') {
    const table = mustEl('ddz-table');
    for (const old of table.querySelectorAll(`.ddz-say[data-seat="${seat}"]`)) old.remove();
    const el = transient(
      `ddz-say ${['me', 'r', 'l'][seat]} ${extra}`,
      msg,
      [
        { transform: 'translateY(30%) scale(.3)', opacity: 0 },
        { transform: 'scale(1.12)', opacity: 1, offset: 0.13 },
        { transform: 'scale(1)', opacity: 1, offset: 0.8 },
        { transform: 'translateY(-25%)', opacity: 0 },
      ],
      duration,
    );
    el.dataset.seat = String(seat);
    if (seat === 1 || seat === 2) {
      const sibling = table.querySelector<HTMLElement>(`.ddz-say[data-seat="${3 - seat}"]`);
      if (sibling) {
        const a = el.getBoundingClientRect();
        const b = sibling.getBoundingClientRect();
        const hit = a.left < b.right + 6 && a.right + 6 > b.left && a.top < b.bottom + 6 && a.bottom + 6 > b.top;
        if (hit) {
          el.style.top = seat === 2 ? '13%' : '26%';
        }
      }
    }
  }
  shock(seat: number, final = false) {
    const el = mustEl(`ddz-actor-${seat}`);
    clearTimeout(this.timers[seat]);
    el.classList.add('shock');
    const dir = seat === 1 ? 1 : -1;
    const slump = `translateY(13%) rotate(${dir * 8}deg)`;
    el.style.transform = slump;
    el.animate(
      [
        { transform: 'none' },
        { transform: 'scaleY(1.06) rotate(-3deg)', offset: 0.2 },
        { transform: 'rotate(5deg)', offset: 0.32 },
        { transform: slump },
      ],
      { duration: 610 },
    );
    if (!final)
      this.timers[seat] = window.setTimeout(() => {
        el.classList.remove('shock');
        el.style.transform = '';
        el.animate([{ transform: slump }, { transform: 'none' }], { duration: 380 });
      }, 1720);
  }
  act(seat: number, type: number, count: number) {
    const bomb = type === 4 || type === 5;
    const plane = type >= 10 && type <= 12;
    if (seat) {
      const actor = mustEl(`ddz-actor-${seat}`);
      const side = seat === 1 ? 1 : -1;
      actor.animate(
        type
          ? [
              { transform: 'none' },
              { transform: 'scale(.96)' },
              { transform: `translate(${-side * 4}%,4%) rotate(${-side * 4}deg) scale(1.07)` },
              { transform: 'none' },
            ]
          : [
              { transform: 'none' },
              { transform: 'rotate(-5deg)' },
              { transform: 'rotate(5deg)' },
              { transform: 'rotate(-2deg)' },
              { transform: 'none' },
            ],
        { duration: 640 },
      );
    }
    if (!type) {
      this.say(seat, ['不要', '要不起啦', '过～'][seat]);
      return;
    }
    if (count === 1 || count === 2) this.say(seat, `还剩 ${count} 张！`);
    if (bomb || plane || type >= 13) {
      for (const other of [1, 2]) if (seat !== other) this.shock(other);
    }
    if (bomb)
      mustEl('ddz-table').animate(
        [0, -1, 1, -0.6, 0.5, 0].map((x) => ({ transform: `translate(${x}%, ${x * 0.5}%)` })),
        { delay: 270, duration: 420 },
      );
    if (type < 4) return;
    const call = transient(
      'ddz-call',
      types[type],
      [
        { opacity: 0, transform: 'translate(-50%,35%) scale(2.2) rotate(-12deg)' },
        { opacity: 1, transform: 'translate(-50%,0) scale(1) rotate(-6deg)', offset: 0.25 },
        { opacity: 1, transform: 'translate(-50%,0) rotate(-6deg)', offset: 0.64 },
        { opacity: 0, transform: 'translate(-50%,-30%) scale(.8)' },
      ],
      bomb ? 1280 : 860,
    );
    if (bomb) call.classList.add('blast');
    const total = bomb ? 34 : 16;
    for (let i = 0; i < total; i++) {
      const a = (i / total) * Math.PI * 2;
      const x = plane ? 55 : Math.cos(a) * (bomb ? 42 : 24);
      const y = plane ? -22 + 18 * Math.sin(a) : Math.sin(a) * (bomb ? 38 : 13);
      const mark = plane ? '✧' : type === 5 ? '♛' : bomb ? '✹' : type >= 8 ? '✦' : '❀';
      transient(
        'ddz-spark',
        mark,
        [
          { transform: plane ? 'translate(-50cqw,12cqh)' : 'scale(.1)', opacity: 0 },
          { opacity: 1, offset: 0.32 },
          { transform: `translate(${x}cqw,${y}cqh) rotate(${plane ? -25 : i * 45}deg) scale(${plane ? 0.7 : 0.45})`, opacity: 0 },
        ],
        700 + i * 18,
      );
    }
  }
}
