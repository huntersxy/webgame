const paths = {
  pad: '<path d="M7.4 5.5c2 0 2.6.8 4.6.8s2.6-.8 4.6-.8c3.1 0 4.1 2.7 5 7.3.8 4.3.2 6-1.9 6-2 0-3.4-3.3-4.8-3.3H9.1c-1.4 0-2.8 3.3-4.8 3.3-2.1 0-2.7-1.7-1.9-6 .9-4.6 1.9-7.3 5-7.3Z"/><path d="M5.6 11h4.2m-2.1-2.1v4.2m7.2-.8h.1m2.7-2.8h.1"/>',
  heart:
    '<path d="M20.6 5.9c-2.5-2.5-6.3-2-8.6.9C9.7 3.9 5.9 3.4 3.4 5.9.8 8.6 1.8 13 5.1 16c2.4 2.2 5.1 4 6.9 5 1.8-1 4.5-2.8 6.9-5 3.3-3 4.3-7.4 1.7-10.1Z"/>',
  clock: '<circle cx="12" cy="12" r="9.4"/><path d="M12 6.8v5.6l3.8 2.3"/>',
  search: '<circle cx="10.4" cy="10.4" r="7.4"/><path d="m16 16 5 5"/>',
  dice: '<g transform="rotate(-13 12 12)"><rect x="3" y="3" width="18" height="18" rx="4"/><path stroke-width="3" d="M8 8h.02M16 8h.02M12 12h.02M8 16h.02M16 16h.02"/></g>',
  play: '<path fill="currentColor" d="M7 5.4a1 1 0 0 1 1.6-.9l10.5 6.6a1 1 0 0 1 0 1.8L8.6 19.5a1 1 0 0 1-1.6-.9Z"/>',
  back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  close: '<path d="m5 5 14 14M19 5 5 19"/>',
  waves: '<path d="M2 9q2.5 3 5 0t5 0 5 0 5 0M2 15q2.5 3 5 0t5 0 5 0 5 0"/>',
};

export function icon(name: keyof typeof paths): string {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}

export function setupIcons(): void {
  for (const mark of document.querySelectorAll<HTMLElement>('[data-icon]')) {
    mark.outerHTML = icon(mark.dataset.icon as keyof typeof paths);
  }
}
