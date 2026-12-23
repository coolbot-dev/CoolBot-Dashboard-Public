<script lang="ts">
  /**
   * Textarea that reports cursor position to the collab room and renders other users' cursors.
   * Requires the parent to already be in a collab room (e.g. RosterCollabIndicator has called collabSubscribe).
   */
  import { onMount, onDestroy, tick } from 'svelte';
  import { getWSClient } from '$lib/client/wsClient';
  import { collabCursors, collabRemoteContent } from '$lib/stores/collaborationStore';
  import { getTextareaCaretPixelPosition } from '$lib/utils/textareaCaret';
  import { colorFromId } from '$lib/utils/collabColors';
  import { Textarea } from '$lib/components/ui/textarea';
  import { Avatar, AvatarImage, AvatarFallback } from '$lib/components/ui/avatar';
  import type { CursorEntry } from '$lib/types/collaboration';

  export type MemberProfile = { avatar_url?: string; user_name?: string };

  interface Props {
    entityType: string;
    entityId: string;
    field: string;
    apiBaseUrl: string;
    /** Current user's Discord ID - their cursor is not rendered, others are */
    currentUserId?: string | null;
    /** Optional map of userId -> profile (avatar_url, user_name) from bulk-members */
    memberProfiles?: Record<string, MemberProfile> | null;
    value?: string;
    class?: string;
    id?: string;
    placeholder?: string;
    disabled?: boolean;
    required?: boolean;
    maxlength?: number;
    rows?: number;
    [key: string]: unknown;
  }

  let {
    entityType,
    entityId,
    field,
    apiBaseUrl,
    currentUserId = null,
    memberProfiles = null,
    value = $bindable(''),
    class: className = '',
    ...restProps
  }: Props = $props();

  const CURSOR_THROTTLE_MS = 100;
  const CONTENT_DEBOUNCE_MS = 300;

  let textareaEl = $state<HTMLTextAreaElement | null>(null);
  let containerEl = $state<HTMLDivElement | null>(null);
  let cursorPositions = $state<Array<{ userId: string; entry: CursorEntry; top: number; left: number; height: number }>>([]);
  let cursorMap = $state<Map<string, CursorEntry[]>>(new Map());

  const cursorsStore = collabCursors(entityType, entityId);
  const remoteContentStore = collabRemoteContent(entityType, entityId, field);
  let lastCursorSend = 0;
  let throttleTimer: ReturnType<typeof setTimeout> | null = null;
  let contentDebounceTimer: ReturnType<typeof setTimeout> | null = null;

  function sendCursor(position: number, selectionStart: number, selectionEnd: number) {
    if (!apiBaseUrl) return;
    try {
      const ws = getWSClient(apiBaseUrl);
      if (!ws.isConnected()) return;
      ws.updateCursor(entityType, entityId, field, position, selectionStart, selectionEnd);
    } catch (_) {
      // ignore
    }
  }

  function scheduleCursorSend() {
    if (!textareaEl) return;
    const now = Date.now();
    const run = () => {
      lastCursorSend = Date.now();
      throttleTimer = null;
      sendCursor(
        textareaEl!.selectionStart,
        textareaEl!.selectionStart,
        textareaEl!.selectionEnd
      );
    };
    if (now - lastCursorSend >= CURSOR_THROTTLE_MS) {
      run();
    } else if (!throttleTimer) {
      throttleTimer = setTimeout(run, CURSOR_THROTTLE_MS - (now - lastCursorSend));
    }
  }

  function onSelect() {
    scheduleCursorSend();
  }

  function sendContent() {
    if (!apiBaseUrl) return;
    try {
      const ws = getWSClient(apiBaseUrl);
      if (ws.isConnected()) ws.updateContent(entityType, entityId, field, value);
    } catch (_) {}
  }

  function scheduleContentSend() {
    if (contentDebounceTimer) clearTimeout(contentDebounceTimer);
    contentDebounceTimer = setTimeout(() => {
      contentDebounceTimer = null;
      sendContent();
    }, CONTENT_DEBOUNCE_MS);
  }

  function onInput() {
    scheduleCursorSend();
    scheduleContentSend();
  }

  function onFocus() {
    if (!apiBaseUrl) return;
    try {
      getWSClient(apiBaseUrl).updatePresence(entityType, entityId, 'active');
    } catch (_) {}
    scheduleCursorSend();
  }

  function displayLabel(userId: string): string {
    const p = memberProfiles?.[userId];
    if (p?.user_name) return p.user_name.slice(0, 12);
    if (!userId || userId.length < 2) return '?';
    return 'U' + userId.slice(-2);
  }

  function updateCursorPositions() {
    if (!containerEl || !textareaEl) return;
    if (!cursorMap || cursorMap.size === 0) {
      cursorPositions = [];
      return;
    }
    const list: Array<{ userId: string; entry: CursorEntry; top: number; left: number; height: number }> = [];
    const text = textareaEl.value;
    for (const [userId, entries] of cursorMap) {
      if (currentUserId && userId === currentUserId) continue;
      const entry = entries.find((e: CursorEntry) => e.field === field);
      if (!entry) continue;
      const pos = getTextareaCaretPixelPosition(textareaEl, Math.min(entry.position, text.length));
      if (pos) list.push({ userId, entry, ...pos });
    }
    cursorPositions = list;
  }

  let unsubCursors: (() => void) | null = null;
  let unsubContent: (() => void) | null = null;
  onMount(() => {
    unsubCursors = cursorsStore.subscribe((map) => {
      cursorMap = map ?? new Map();
      updateCursorPositions();
    });
    unsubContent = remoteContentStore.subscribe((update) => {
      if (!update || (currentUserId && update.userId === currentUserId)) return;
      value = update.content;
    });
  });

  onDestroy(() => {
    unsubCursors?.();
    unsubContent?.();
    if (throttleTimer) clearTimeout(throttleTimer);
    if (contentDebounceTimer) clearTimeout(contentDebounceTimer);
  });

  $effect(() => {
    value;
    cursorMap;
    tick().then(updateCursorPositions);
  });
</script>

<div class="relative" bind:this={containerEl}>
  <div class="relative">
    <Textarea
      bind:ref={textareaEl}
      bind:value
      class={className}
      onselect={onSelect}
      oninput={onInput}
      onfocus={onFocus}
      {...restProps}
    />
    <!-- Other users' cursors: avatar pill + caret -->
    {#if containerEl && textareaEl}
      <div
        class="absolute inset-0 pointer-events-none overflow-visible rounded-md px-3 py-2 box-border"
      >
        {#each cursorPositions as { userId, entry, top, left, height }}
          {@const color = colorFromId(userId)}
          {@const profile = memberProfiles?.[userId]}
          <!-- Avatar + label pill above caret -->
          <div
            class="absolute flex items-center gap-1 rounded-full border-2 border-background shadow-sm transition-all duration-75 text-[10px] font-medium text-white whitespace-nowrap"
            style="top: {Math.max(0, top - 22)}px; left: {left}px; background-color: {color}; min-height: 20px; padding: 2px 6px 2px 3px;"
            title={profile?.user_name ?? 'Editing'}
          >
            {#if profile?.avatar_url}
              <Avatar class="size-4 rounded-full ring-1 ring-white/50">
                <AvatarImage src={profile.avatar_url} alt={profile.user_name} />
                <AvatarFallback class="text-[8px] bg-white/30">{displayLabel(userId)}</AvatarFallback>
              </Avatar>
            {:else}
              <span class="flex size-4 items-center justify-center rounded-full bg-white/30 text-[9px]">{displayLabel(userId)}</span>
            {/if}
          </div>
          <!-- Caret line -->
          <div
            class="absolute w-0.5 rounded-full transition-all duration-75"
            style="top: {top}px; left: {left}px; height: {height}px; background-color: {color};"
          ></div>
        {/each}
      </div>
    {/if}
  </div>
</div>
