type FetchFn = typeof fetch;

const FETCH_GUARD_INSTALLED = '__coolbotFetchVisibilityGuardInstalled__';
const FETCH_GUARD_ORIGINAL = '__coolbotFetchVisibilityGuardOriginal__';

function isPausableRequest(input: RequestInfo | URL, init?: RequestInit): boolean {
  try {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url, window.location.href);

    if (url.origin !== window.location.origin) {
      return false;
    }

    // Realtime bootstrap must never be blocked behind focus/visibility.
    if (url.pathname === '/api/ws-token') {
      return false;
    }

    return url.pathname.startsWith('/api/') || url.pathname === '/api';
  } catch {
    return false;
  }
}

function waitUntilVisible(maxWaitMs: number): Promise<void> {
  if (!document.hidden && document.hasFocus()) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let timeout: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onVisibilityChange);
      if (timeout) {
        clearTimeout(timeout);
        timeout = null;
      }
    };

    const onVisibilityChange = () => {
      if (!document.hidden && document.hasFocus()) {
        cleanup();
        resolve();
      }
    };

    timeout = setTimeout(() => {
      cleanup();
      resolve();
    }, maxWaitMs);

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onVisibilityChange);
  });
}

export function installFetchVisibilityGuard(maxWaitMs = 60000): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const globalWindow = window as typeof window & Record<string, unknown>;
  if (globalWindow[FETCH_GUARD_INSTALLED]) {
    return () => {};
  }

  const originalFetch = window.fetch.bind(window) as FetchFn;
  globalWindow[FETCH_GUARD_ORIGINAL] = originalFetch;

  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (isPausableRequest(input, init)) {
      await waitUntilVisible(maxWaitMs);
    }

    const response = await originalFetch(input as any, init);

    if (!response.ok) {
      try {
        const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
        if (url.includes('/api/')) {
          const cloned = response.clone();
          const text = await cloned.text();
          console.warn('[fetchVisibilityGuard] API request failed:', { url, status: response.status, statusText: response.statusText, body: text.slice(0, 500) });
        }
      } catch (_) {
        // ignore logging errors
      }
    }

    return response;
  }) as FetchFn;

  globalWindow[FETCH_GUARD_INSTALLED] = true;

  return () => {
    const maybeOriginal = globalWindow[FETCH_GUARD_ORIGINAL];
    if (typeof maybeOriginal === 'function') {
      window.fetch = maybeOriginal as FetchFn;
    }
    globalWindow[FETCH_GUARD_INSTALLED] = false;
    delete globalWindow[FETCH_GUARD_ORIGINAL];
  };
}
