import { writable } from 'svelte/store';

/** Latest ops console payload from WebSocket (`ops.context.updated` or `ops.context.get`). */
export const opsLiveContextByGuild = writable<Record<string, Record<string, unknown>>>({});
