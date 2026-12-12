/* ────────────────────────────────────────────────────────────
 *  ui/dom.ts — DOM 元素取用
 * ──────────────────────────────────────────────────────────── */

export function mustEl<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`缺少 DOM 元素 #${id}`);
  return el as T;
}
