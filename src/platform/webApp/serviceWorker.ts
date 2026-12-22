import { isTauri } from '@tauri-apps/api/core';

const WORKER_URL = '/sw.js';
const SKIP_WAITING = 'skip-waiting';

let registration: Promise<void> | undefined;

export function registerServiceWorker(): Promise<void> {
  registration ??= register();
  return registration;
}

async function register(): Promise<void> {
  if (isTauri() || process.env.NODE_ENV !== 'production' || !window.isSecureContext || !('serviceWorker' in navigator)) {
    return;
  }
  const container = navigator.serviceWorker;
  const registered = await container.register(WORKER_URL);
  if (registered.waiting !== null && container.controller !== null) {
    container.addEventListener('controllerchange', () => {
      window.location.reload();
    });
    registered.waiting.postMessage(SKIP_WAITING);
  }
  checkForUpdate(registered);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkForUpdate(registered);
    }
  });
}

function checkForUpdate(registered: ServiceWorkerRegistration): void {
  // Fails whenever the phone is offline, which is normal for an offline app.
  registered.update().catch(() => undefined);
}
