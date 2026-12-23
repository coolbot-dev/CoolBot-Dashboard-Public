/**
 * Store for live log lines received via WebSocket (log.snapshot + log.entry).
 * Dashboard keeps all received lines; optional cap for memory safety.
 */

import { writable } from 'svelte/store';

export interface LiveLogEntry {
  level: string;
  message: string;
  ts: number;
  thread: string;
}

const MAX_LINES = 10_000;

function createLiveLogStore() {
  const { subscribe, set, update } = writable<LiveLogEntry[]>([]);

  return {
    subscribe,

    setLines(entries: LiveLogEntry[]) {
      const normalized = (entries ?? []).map((e) => ({
        level: String(e?.level ?? ''),
        message: String(e?.message ?? ''),
        ts: Number(e?.ts) || 0,
        thread: String(e?.thread ?? '')
      }));
      set(normalized);
    },

    /** Append multiple lines (e.g. for chunked snapshot). Trims to MAX_LINES. */
    appendLines(entries: LiveLogEntry[]) {
      if (!entries?.length) return;
      update((lines) => {
        const normalized = (entries ?? []).map((e) => ({
          level: String(e?.level ?? ''),
          message: String(e?.message ?? ''),
          ts: Number(e?.ts) || 0,
          thread: String(e?.thread ?? '')
        }));
        const next = [...lines, ...normalized];
        if (next.length > MAX_LINES) return next.slice(-MAX_LINES);
        return next;
      });
    },

    appendLine(entry: LiveLogEntry) {
      update((lines) => {
        const next = [
          ...lines,
          {
            level: String(entry?.level ?? ''),
            message: String(entry?.message ?? ''),
            ts: Number(entry?.ts) || 0,
            thread: String(entry?.thread ?? '')
          }
        ];
        if (next.length > MAX_LINES) {
          return next.slice(-MAX_LINES);
        }
        return next;
      });
    },

    clear() {
      set([]);
    }
  };
}

export const liveLogStore = createLiveLogStore();
