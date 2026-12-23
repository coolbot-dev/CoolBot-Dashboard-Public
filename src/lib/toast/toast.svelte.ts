import { browser } from '$app/environment';

export type ToastType = 'info' | 'success' | 'warning' | 'error' | 'loading';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  id?: string;
  description?: string;
  /** ms. 0 = sticky. Omit to use the default for the type. */
  duration?: number;
  action?: ToastAction;
}

export interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
  description?: string;
  duration: number;
  action?: ToastAction;
  count: number;
  pinned: boolean;
  paused: boolean;
  /** Incremented whenever the timer restarts so the progress bar re-animates. */
  epoch: number;
}

const DEFAULT_DURATION: Record<ToastType, number> = {
  success: 4000,
  info: 5000,
  warning: 7000,
  error: 10000,
  loading: 0
};
const MAX_VISIBLE = 5;
const KEEP_KEY = 'toast:keep-until-dismissed';

interface TimerState {
  handle: ReturnType<typeof setTimeout> | null;
  remaining: number;
  startedAt: number;
}

let seq = 0;

class ToastManager {
  items = $state<ToastItem[]>([]);
  keepUntilDismissed = $state(false);
  #timers = new Map<string, TimerState>();

  constructor() {
    if (!browser) return;
    try {
      this.keepUntilDismissed = localStorage.getItem(KEEP_KEY) === '1';
    } catch {
      // storage unavailable: keep default
    }
  }

  show(type: ToastType, message: string, opts: ToastOptions = {}): string {
    if (!browser) return '';
    const duration = opts.duration ?? DEFAULT_DURATION[type];

    if (!opts.id && type !== 'loading') {
      const dupe = this.items.find((t) => t.type === type && t.message === message);
      if (dupe) {
        dupe.count += 1;
        this.#arm(dupe);
        return dupe.id;
      }
    }

    const id = opts.id ?? `toast-${++seq}`;
    const existing = this.items.find((t) => t.id === id);
    if (existing) {
      existing.type = type;
      existing.message = message;
      existing.description = opts.description;
      existing.action = opts.action;
      existing.duration = duration;
      existing.count = 1;
      this.#arm(existing);
      return id;
    }

    this.items.push({
      id,
      type,
      message,
      description: opts.description,
      duration,
      action: opts.action,
      count: 1,
      pinned: false,
      paused: false,
      epoch: 0
    });
    while (this.items.length > MAX_VISIBLE) this.dismiss(this.items[0].id);
    const created = this.items.find((t) => t.id === id);
    if (created) this.#arm(created);
    return id;
  }

  dismiss(id: string): void {
    this.#clear(id);
    this.items = this.items.filter((t) => t.id !== id);
  }

  dismissAll(): void {
    for (const t of this.items) this.#clear(t.id);
    this.items = [];
  }

  pause(id: string): void {
    const timer = this.#timers.get(id);
    const item = this.items.find((t) => t.id === id);
    if (item) item.paused = true;
    if (!timer?.handle) return;
    clearTimeout(timer.handle);
    timer.handle = null;
    timer.remaining -= Date.now() - timer.startedAt;
  }

  resume(id: string): void {
    const item = this.items.find((t) => t.id === id);
    if (item) item.paused = false;
    const timer = this.#timers.get(id);
    if (!timer || timer.handle || timer.remaining <= 0) return;
    timer.startedAt = Date.now();
    timer.handle = setTimeout(() => this.dismiss(id), timer.remaining);
  }

  togglePin(id: string): void {
    const item = this.items.find((t) => t.id === id);
    if (!item) return;
    item.pinned = !item.pinned;
    this.#arm(item);
  }

  setKeepUntilDismissed(value: boolean): void {
    this.keepUntilDismissed = value;
    try {
      localStorage.setItem(KEEP_KEY, value ? '1' : '0');
    } catch {
      // ignore
    }
    for (const t of this.items) this.#arm(t);
  }

  /** Effective auto-dismiss time in ms (0 = sticky). Used by the progress bar. */
  effectiveDuration(item: ToastItem): number {
    if (item.pinned || this.keepUntilDismissed) return 0;
    return item.duration;
  }

  #clear(id: string): void {
    const timer = this.#timers.get(id);
    if (timer?.handle) clearTimeout(timer.handle);
    this.#timers.delete(id);
  }

  #arm(item: ToastItem): void {
    this.#clear(item.id);
    item.epoch += 1;
    item.paused = false;
    const ms = this.effectiveDuration(item);
    if (ms <= 0) return;
    this.#timers.set(item.id, {
      remaining: ms,
      startedAt: Date.now(),
      handle: setTimeout(() => this.dismiss(item.id), ms)
    });
  }
}

export const toastManager = new ToastManager();

type PromiseMessages<T> = {
  loading: string;
  success: string | ((value: T) => string);
  error: string | ((err: unknown) => string);
};

export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export const toast = {
  info: (m: string, o?: ToastOptions) => toastManager.show('info', m, o),
  success: (m: string, o?: ToastOptions) => toastManager.show('success', m, o),
  warning: (m: string, o?: ToastOptions) => toastManager.show('warning', m, o),
  error: (m: string, o?: ToastOptions) => toastManager.show('error', m, o),
  loading: (m: string, o?: ToastOptions) => toastManager.show('loading', m, { duration: 0, ...o }),
  /** Convenience for catch blocks: toast.fail(e, 'Failed to save') */
  fail: (err: unknown, fallback: string, o?: ToastOptions) =>
    toastManager.show('error', errorMessage(err, fallback), o),
  promise<T>(p: Promise<T>, msgs: PromiseMessages<T>): Promise<T> {
    const id = toastManager.show('loading', msgs.loading, { duration: 0 });
    p.then(
      (v) =>
        toastManager.show(
          'success',
          typeof msgs.success === 'function' ? msgs.success(v) : msgs.success,
          { id }
        ),
      (e) =>
        toastManager.show('error', typeof msgs.error === 'function' ? msgs.error(e) : msgs.error, {
          id
        })
    );
    return p;
  },
  dismiss: (id: string) => toastManager.dismiss(id),
  dismissAll: () => toastManager.dismissAll()
};
