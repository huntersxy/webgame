import type { TeaTable } from './scene';

interface Actions {
  ready(): boolean;
  indices: Set<number>;
  update(): void;
  play(): void;
  pass(): void;
  group(index: number): void;
  hint(): void;
}

export function gestures(canvas: HTMLCanvasElement, scene: TeaTable, actions: Actions) {
  const selected = actions.indices;
  let drag: { id: number; x: number; y: number; start: number; end: number; before: Set<number> } | null = null;
  let lastTap = -1,
    stamp = 0;
  function restore(before: Set<number>) {
    selected.clear();
    for (const i of before) selected.add(i);
  }
  const threshold = () => Math.max(22, canvas.clientHeight * 0.065);
  function sweep(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId || !actions.ready()) return;
    const { start, before } = drag;
    const dy = Math.abs(e.clientY - drag.y);
    if (dy > threshold() || dy > Math.abs(e.clientX - drag.x) + 5) return;
    const end = scene.pick(e.clientX, e.clientY);
    if (end < 0 || end === drag.end) return;
    drag.end = end;
    restore(before);
    for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
      if (before.has(start)) selected.delete(i);
      else selected.add(i);
    }
    actions.update();
  }
  canvas.onpointerdown = (e) => {
    if (!actions.ready() || drag || e.button !== 0) return;
    const start = scene.pick(e.clientX, e.clientY);
    if (start < 0) {
      selected.clear();
      actions.update();
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, start, end: -1, x: e.clientX, y: e.clientY, before: new Set(selected) };
    sweep(e);
  };
  canvas.onpointermove = sweep;
  canvas.onpointerup = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    sweep(e);
    const { y, start, end, before } = drag;
    drag = null;
    if (!actions.ready()) return;
    const dy = e.clientY - y;
    if (dy < -threshold()) {
      if (start === end && before.size) restore(before);
      actions.update();
      actions.play();
      stamp = 0;
    } else if (dy > threshold()) {
      selected.clear();
      actions.update();
      stamp = 0;
    } else if (start === end) {
      if (lastTap === start && e.timeStamp - stamp < 320) {
        actions.group(start);
        stamp = 0;
      } else {
        lastTap = start;
        stamp = e.timeStamp;
      }
    } else stamp = 0;
  };
  canvas.onlostpointercapture = () => {
    if (!drag) return;
    restore(drag.before);
    drag = null;
    actions.update();
  };
  canvas.oncontextmenu = (e) => {
    e.preventDefault();
    if (actions.ready() && !drag) actions.pass();
  };
  window.addEventListener('keydown', (e) => {
    if (!actions.ready() || drag || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target instanceof HTMLElement && e.target.matches('.ddz-poke:focus-visible')) return;
    if (e.code === 'Space' || e.key === 'Enter') {
      e.preventDefault();
      if (e.code === 'Space') actions.hint();
      else actions.play();
    }
  });
  return () => {
    drag = null;
    stamp = 0;
  };
}
