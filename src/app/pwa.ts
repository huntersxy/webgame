import { mustEl } from '../shared/ui/dom';

const CHUNK_RELOAD_KEY = 'pwa-chunk-reload';

async function requestPersistentStorage(): Promise<void> {
  try {
    const storage = navigator.storage;
    if (storage?.persist && !(await storage.persisted())) await storage.persist();
  } catch {}
}

async function clearDevServiceWorkers(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  const regs = await navigator.serviceWorker.getRegistrations().catch(() => [] as ServiceWorkerRegistration[]);
  if (!regs.length && !hadController) return;
  await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
  if ('caches' in window) {
    const names = await caches.keys().catch(() => [] as string[]);
    await Promise.all(names.map((n) => caches.delete(n).catch(() => false)));
  }
  if (hadController) location.reload();
}

function reloadOnceForUpdate(): void {
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0);
    if (Date.now() - last < 15_000) return;
    sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
  } catch {}
  location.reload();
}

function watchForUpdates(registration: ServiceWorkerRegistration, initialController: boolean): void {
  const serviceWorker = navigator.serviceWorker;
  const button = mustEl<HTMLButtonElement>('pwa-update');
  let hadController = initialController;
  let selectedWorker: ServiceWorker | null = null;
  let reloading = false;
  let lastCheck = 0;

  function syncButton(): void {
    button.hidden = !serviceWorker.controller || !registration.waiting;
  }

  function promoteWaiting(): void {
    const waiting = registration.waiting;
    if (!waiting) return;
    if (hadController) {
      selectedWorker = waiting;
      waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    syncButton();
  }

  function watchWorker(worker: ServiceWorker | null): void {
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') promoteWaiting();
      else syncButton();
    });
  }

  registration.addEventListener('updatefound', () => {
    watchWorker(registration.installing);
    syncButton();
  });
  serviceWorker.addEventListener('controllerchange', () => {
    // 仅在旧版本已被新 SW 接管时自动刷新，首次访问安装 SW 不重载页面。
    if ((hadController || selectedWorker) && !reloading) {
      reloading = true;
      location.reload();
    } else {
      hadController = true;
      syncButton();
    }
  });
  button.addEventListener('click', () => {
    const worker = registration.waiting;
    if (!worker) return syncButton();
    selectedWorker = worker;
    button.disabled = true;
    worker.postMessage({ type: 'SKIP_WAITING' });
  });
  watchWorker(registration.installing);
  promoteWaiting();
  syncButton();

  function checkForUpdates(force = false): void {
    const now = Date.now();
    if (!force && now - lastCheck < 30_000) return;
    if (!registration.active || registration.installing || registration.waiting) return;
    lastCheck = now;
    void registration.update().catch(() => {});
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdates();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) checkForUpdates(true);
  });
  window.addEventListener('hashchange', () => checkForUpdates());
  window.addEventListener('vite:preloadError', () => {
    checkForUpdates(true);
    reloadOnceForUpdate();
  });
  checkForUpdates(true);
}

async function registerServiceWorker(): Promise<void> {
  const base = import.meta.env.BASE_URL || '/';
  const hadController = !!navigator.serviceWorker.controller;
  try {
    const registration = await navigator.serviceWorker.register(`${base}sw.js`, {
      scope: base,
      updateViaCache: 'none',
    });
    watchForUpdates(registration, hadController);
  } catch (error) {
    console.warn('[pwa] Service Worker 注册失败：', error);
  }
}

export function setupPWA(): void {
  if (import.meta.env.DEV) {
    void clearDevServiceWorkers();
    return;
  }
  if (!('serviceWorker' in navigator)) return;
  void requestPersistentStorage();
  if (document.readyState === 'complete') void registerServiceWorker();
  else window.addEventListener('load', () => void registerServiceWorker(), { once: true });
}
