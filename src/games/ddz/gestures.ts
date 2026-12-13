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
  let drag: {
    id: number;
    x: number;
    y: number;
    rawX: number;
    rawY: number;
    start: number;
    end: number;
    before: Set<number>;
    mode: 'pending' | 'select' | 'carry';
  } | null = null;
  let lastTap = -1,
    stamp = 0;
  const pt = (e: PointerEvent) =>
    canvas.closest('#ddz-table')?.classList.contains('rotated') ? { x: e.clientY, y: -e.clientX } : { x: e.clientX, y: e.clientY };
  function restore(before: Set<number>) {
    selected.clear();
    for (const i of before) selected.add(i);
  }
  const threshold = () => Math.max(22, canvas.clientHeight * 0.065);
  function sweep(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId || !actions.ready()) return;
    const { start, before } = drag;
    const p = pt(e);
    const dx = Math.abs(p.x - drag.x),
      up = drag.y - p.y;
    if (drag.mode === 'pending') {
      if (up > 8 && up > dx * 0.8) {
        drag.mode = 'carry';
        scene.beginCarry(start, drag.rawX, drag.rawY);
      } else if (dx > 9 && dx > Math.abs(up)) drag.mode = 'select';
      else return;
    }
    if (drag.mode === 'carry') {
      scene.moveCarry(e.clientX, e.clientY);
      return;
    }
    if (Math.abs(up) > threshold() || Math.abs(up) > dx + 5) return;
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
    const p = pt(e);
    drag = {
      id: e.pointerId,
      start,
      end: -1,
      x: p.x,
      y: p.y,
      rawX: e.clientX,
      rawY: e.clientY,
      before: new Set(selected),
      mode: selected.has(start) ? 'pending' : 'select',
    };
    sweep(e);
  };
  canvas.onpointermove = sweep;
  canvas.onpointerup = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    sweep(e);
    const { y, start, end, mode } = drag;
    drag = null;
    if (!actions.ready()) {
      scene.endCarry();
      return;
    }
    const dy = pt(e).y - y;
    if (mode === 'carry') {
      if (scene.dropReady()) actions.play();
      scene.endCarry();
      stamp = 0;
    } else if (dy > threshold()) {
      selected.clear();
      actions.update();
      stamp = 0;
    } else if (Math.abs(dy) > threshold() || (mode === 'select' && start !== end)) {
      stamp = 0;
    } else {
      if (lastTap === start && e.timeStamp - stamp < 320) {
        actions.group(start);
        stamp = 0;
      } else {
        if (mode === 'pending') {
          selected.delete(start);
          actions.update();
        }
        lastTap = start;
        stamp = e.timeStamp;
      }
    }
  };
  const cancel = () => {
    if (!drag) return;
    scene.endCarry();
    restore(drag.before);
    drag = null;
    actions.update();
  };
  canvas.onlostpointercapture = cancel;
  canvas.onpointercancel = cancel;
  window.addEventListener('blur', cancel);
  canvas.oncontextmenu = (e) => {
    e.preventDefault();
    if (actions.ready() && !drag) actions.pass();
  };
  window.addEventListener('keydown', (e) => {
    if (drag && e.key === 'Escape') {
      cancel();
      return;
    }
    if (!actions.ready() || drag || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target instanceof HTMLElement && e.target.matches('.ddz-poke:focus-visible')) return;
    if (e.code === 'Space' || e.key === 'Enter') {
      e.preventDefault();
      if (e.code === 'Space') actions.hint();
      else actions.play();
    }
  });
  return () => {
    scene.endCarry();
    drag = null;
    stamp = 0;
  };
}
