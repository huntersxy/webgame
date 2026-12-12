import { mustEl } from '../shared/ui/dom';

async function requestPersistentStorage(): Promise<void> {
  try {
    const storage = navigator.storage;
    if (storage?.persist && !(await storage.persisted())) await storage.persist();
  } catch {}
}

function watchForUpdates(registration: ServiceWorkerRegistration): void {
  const serviceWorker = navigator.serviceWorker;
  const button = mustEl<HTMLButtonElement>('pwa-update');
  let selectedWorker: ServiceWorker | null = null;

  function syncButton(): void {
    button.hidden = !serviceWorker.controller || !registration.waiting;
  }

  function watchInstalling(): void {
    registration.installing?.addEventListener('statechange', syncButton);
    syncButton();
  }

  registration.addEventListener('updatefound', watchInstalling);
  serviceWorker.addEventListener('controllerchange', () => {
    if (selectedWorker && serviceWorker.controller === selectedWorker) location.reload();
    else syncButton();
  });
  button.addEventListener('click', () => {
    const worker = registration.waiting;
    if (!worker) return syncButton();
    selectedWorker = worker;
    button.disabled = true;
    worker.postMessage({ type: 'SKIP_WAITING' });
  });
  watchInstalling();

  function checkForUpdates(): void {
    if (!registration.active || registration.installing || registration.waiting) return;
    void registration.update().catch(() => {});
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdates();
  });
  checkForUpdates();
}

async function registerServiceWorker(): Promise<void> {
  const base = import.meta.env.BASE_URL || '/';
  try {
    const registration = await navigator.serviceWorker.register(`${base}sw.js`, {
      scope: base,
      updateViaCache: 'none',
    });
    watchForUpdates(registration);
  } catch (error) {
    console.warn('[pwa] Service Worker 注册失败：', error);
  }
}

export function setupPWA(): void {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
  void requestPersistentStorage();
  if (document.readyState === 'complete') void registerServiceWorker();
  else window.addEventListener('load', () => void registerServiceWorker(), { once: true });
}
