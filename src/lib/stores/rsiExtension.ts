import { writable } from 'svelte/store';

/** null = checking, true = CoolBot RSI extension responded, false = no response (not installed) */
export const rsiExtensionInstalled = writable<boolean | null>(null);

const EXTENSION_CHECK_TIMEOUT_MS = 4000;

/**
 * Re-run extension detection: set to "checking" and listen for READY/PONG/LAST_RUN, then timeout to false.
 * Call this when the user wants to retry (e.g. after installing the extension or if detection was unreliable).
 */
export function checkRsiExtension(): void {
  if (typeof window === 'undefined') return;
  rsiExtensionInstalled.set(null);

  const markInstalled = () => {
    window.removeEventListener('message', handler);
    rsiExtensionInstalled.set(true);
  };

  const handler = (event: MessageEvent) => {
    const t = event.data?.type;
    if (t === 'COOLBOT_RSI_EXTENSION_READY' || t === 'COOLBOT_RSI_PONG' || t === 'COOLBOT_RSI_LAST_RUN') {
      markInstalled();
    }
  };

  window.addEventListener('message', handler);
  window.postMessage({ type: 'COOLBOT_RSI_GET_LAST_RUN' }, '*');
  window.postMessage({ type: 'COOLBOT_RSI_PING' }, '*');

  setTimeout(() => {
    window.removeEventListener('message', handler);
    rsiExtensionInstalled.update((v) => (v === null ? false : v));
  }, EXTENSION_CHECK_TIMEOUT_MS);
}
