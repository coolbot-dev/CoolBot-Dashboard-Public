import {
  ensureGuildResources,
  getGuildMentionStateSnapshot,
  mergeUsers
} from '$lib/stores/discordMentionStore';
import {
  applyMentionSuggestion,
  getActiveMentionTarget,
  type ActiveMentionTarget,
  type MentionSuggestion
} from '$lib/utils/mentionAutocomplete';
import {
  getInputCaretPixelPosition,
  getTextareaCaretPixelPosition
} from '$lib/utils/textareaCaret';

export interface MentionAutocompleteConfig {
  serverId: string;
}

type SupportedElement = HTMLInputElement | HTMLTextAreaElement;

const MENU_WIDTH = 320;
const MAX_USER_SUGGESTIONS = 8;
const MAX_ROLE_SUGGESTIONS = 8;
const MAX_CHANNEL_SUGGESTIONS = 10;
const SEARCH_DEBOUNCE_MS = 180;

type ActionParams = (MentionAutocompleteConfig & { suppressInLiquid?: boolean }) | null | undefined;

export function mentionAutocompleteAction(node: SupportedElement, params: ActionParams) {
  let config = normalizeConfig(params);
  let suppressInLiquid = !!params?.suppressInLiquid;
  let menu: HTMLDivElement | null = null;
  let blurTimeout: ReturnType<typeof setTimeout> | null = null;
  let searchTimeout: ReturnType<typeof setTimeout> | null = null;
  let activeTarget: ActiveMentionTarget | null = null;
  let suggestions: MentionSuggestion[] = [];
  let highlightedIndex = 0;
  let loading = false;
  let lastQuery = '';
  let latestSearchToken = 0;

  function ensureMenu() {
    if (menu || typeof document === 'undefined') {
      return;
    }

    menu = document.createElement('div');
    menu.className =
      'fixed z-[250] hidden w-80 overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-md';
    menu.dataset.mentionAutocomplete = 'true';
    document.body.appendChild(menu);
  }

  function clearBlurTimeout() {
    if (!blurTimeout) {
      return;
    }

    clearTimeout(blurTimeout);
    blurTimeout = null;
  }

  function clearSearchTimeout() {
    if (!searchTimeout) {
      return;
    }

    clearTimeout(searchTimeout);
    searchTimeout = null;
  }

  function destroyMenu() {
    clearBlurTimeout();
    clearSearchTimeout();
    if (menu) {
      menu.remove();
      menu = null;
    }
  }

  function getSnapshot() {
    return config?.serverId ? getGuildMentionStateSnapshot(config.serverId) : null;
  }

  function filterChannels(query: string): MentionSuggestion[] {
    const snapshot = getSnapshot();
    if (!snapshot) {
      return [];
    }

    const loweredQuery = query.toLowerCase();
    return Object.entries(snapshot.directory.channelsById)
      .filter(([id, name]) => snapshot.textChannelIds[id])
      .filter(([, name]) => !loweredQuery || name.toLowerCase().includes(loweredQuery))
      .slice(0, MAX_CHANNEL_SUGGESTIONS)
      .map(([id, name]) => ({
        id,
        label: `#${name}`,
        kind: 'channel'
      }));
  }

  function filterRoles(query: string): MentionSuggestion[] {
    const snapshot = getSnapshot();
    if (!snapshot) {
      return [];
    }

    const loweredQuery = query.toLowerCase();
    return Object.entries(snapshot.directory.rolesById)
      .filter(([, name]) => !loweredQuery || name.toLowerCase().includes(loweredQuery))
      .slice(0, MAX_ROLE_SUGGESTIONS)
      .map(([id, name]) => ({
        id,
        label: `@${name}`,
        kind: 'role'
      }));
  }

  function filterCachedUsers(query: string): MentionSuggestion[] {
    const snapshot = getSnapshot();
    if (!snapshot || !query) {
      return [];
    }

    const loweredQuery = query.toLowerCase();
    return Object.values(snapshot.directory.usersById)
      .filter((user) =>
        [user.displayName, user.username]
          .filter(Boolean)
          .some((value) => value.toLowerCase().includes(loweredQuery))
      )
      .slice(0, MAX_USER_SUGGESTIONS)
      .map((user) => ({
        id: user.id,
        label: `@${user.displayName}`,
        secondary: `@${user.username}`,
        avatarUrl: user.avatarUrl,
        kind: 'user'
      }));
  }

  function setSuggestions(nextSuggestions: MentionSuggestion[]) {
    suggestions = nextSuggestions;
    highlightedIndex = Math.min(highlightedIndex, Math.max(0, suggestions.length - 1));
    renderMenu();
  }

  function composeSuggestions(target: ActiveMentionTarget) {
    if (target.trigger === '#') {
      setSuggestions(filterChannels(target.query));
      return;
    }

    const users = filterCachedUsers(target.query);
    const roles = filterRoles(target.query);
    const seen = new Set<string>();
    const combined: MentionSuggestion[] = [];

    users.forEach((suggestion) => {
      const key = `${suggestion.kind}:${suggestion.id}`;
      if (seen.has(key)) {
        return;
      }
      seen.add(key);
      combined.push(suggestion);
    });

    roles.forEach((suggestion) => {
      const key = `${suggestion.kind}:${suggestion.id}`;
      if (seen.has(key)) {
        return;
      }
      seen.add(key);
      combined.push(suggestion);
    });

    setSuggestions(combined);
  }

  function scheduleUserSearch(target: ActiveMentionTarget) {
    clearSearchTimeout();
    const serverId = config?.serverId;
    if (target.trigger !== '@' || !target.query || !serverId) {
      loading = false;
      renderMenu();
      return;
    }

    const query = target.query.trim();
    if (!query) {
      loading = false;
      renderMenu();
      return;
    }

    loading = true;
    renderMenu();
    searchTimeout = setTimeout(async () => {
      const currentToken = ++latestSearchToken;
      try {
        const response = await fetch('/api/guild-member-search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serverId,
            query,
            limit: MAX_USER_SUGGESTIONS
          })
        });

        if (!response.ok) {
          return;
        }

        const payload = await response.json();
        if (currentToken !== latestSearchToken) {
          return;
        }

        const members = Array.isArray(payload?.members) ? payload.members : [];
        if (members.length > 0) {
          mergeUsers(serverId, members);
        }
      } catch {
        // Best-effort autocomplete search.
      } finally {
        if (currentToken !== latestSearchToken) {
          return;
        }
        loading = false;
        if (
          activeTarget &&
          node === document.activeElement &&
          activeTarget.trigger === '@' &&
          activeTarget.query === query
        ) {
          composeSuggestions(activeTarget);
        }
      }
    }, SEARCH_DEBOUNCE_MS);
  }

  function applySuggestion(suggestion: MentionSuggestion) {
    if (!activeTarget) {
      return;
    }

    const currentValue = node.value ?? '';
    const currentCaret = node.selectionStart ?? activeTarget.replaceEnd;
    const result = applyMentionSuggestion(currentValue, activeTarget, suggestion, currentCaret);
    node.value = result.value;
    node.dispatchEvent(new Event('input', { bubbles: true }));
    requestAnimationFrame(() => {
      node.focus();
      node.setSelectionRange(result.caret, result.caret);
      refresh();
    });
    hideMenu();
  }

  function renderEmptyState(label: string) {
    if (!menu) {
      return;
    }

    const empty = document.createElement('div');
    empty.className = 'px-3 py-2 text-sm text-muted-foreground';
    empty.textContent = label;
    menu.appendChild(empty);
  }

  function renderMenu() {
    if (!menu) {
      return;
    }

    const menuElement = menu;
    menu.innerHTML = '';
    if (!activeTarget || suggestions.length === 0 && !loading) {
      if (activeTarget) {
        renderEmptyState(activeTarget.trigger === '#' ? 'No channels found' : 'No matches found');
      }
    } else {
      if (loading && suggestions.length === 0) {
        renderEmptyState('Searching members...');
      }

      suggestions.forEach((suggestion, index) => {
        const button = document.createElement('button');
        let appliedByPointer = false;
        button.type = 'button';
        button.className =
          'flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left text-sm hover:bg-accent focus:bg-accent';
        if (index === highlightedIndex) {
          button.className += ' bg-accent';
        }
        button.dataset.mentionSuggestion = suggestion.kind;
        button.onmouseenter = () => {
          highlightedIndex = index;
          renderMenu();
        };
        const selectSuggestion = (event: Event) => {
          event.preventDefault();
          clearBlurTimeout();
          applySuggestion(suggestion);
        };
        button.onpointerdown = (event) => {
          appliedByPointer = true;
          selectSuggestion(event);
        };
        button.onclick = (event) => {
          if (appliedByPointer) {
            appliedByPointer = false;
            return;
          }
          selectSuggestion(event);
        };

        if (suggestion.kind === 'user') {
          const avatar = document.createElement('div');
          avatar.className =
            'flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-[11px] font-semibold text-muted-foreground';

          if (suggestion.avatarUrl) {
            const image = document.createElement('img');
            image.src = suggestion.avatarUrl;
            image.alt = '';
            image.className = 'h-full w-full object-cover';
            image.onerror = () => {
              image.remove();
              avatar.textContent = getSuggestionInitials(suggestion.label);
            };
            avatar.appendChild(image);
          } else {
            avatar.textContent = getSuggestionInitials(suggestion.label);
          }

          button.appendChild(avatar);
        }

        const label = document.createElement('div');
        label.className = 'min-w-0 flex-1';
        const primary = document.createElement('div');
        primary.className = 'truncate font-medium';
        primary.textContent = suggestion.label;
        label.appendChild(primary);

        if (suggestion.secondary) {
          const secondary = document.createElement('div');
          secondary.className = 'truncate text-xs text-muted-foreground';
          secondary.textContent = suggestion.secondary;
          label.appendChild(secondary);
        }

        const kind = document.createElement('span');
        kind.className = 'rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground';
        kind.textContent = suggestion.kind;

        button.appendChild(label);
        button.appendChild(kind);
        menuElement.appendChild(button);
      });
    }

    positionMenu();
  }

  function positionMenu() {
    if (!menu || !activeTarget) {
      return;
    }

    const rect = node.getBoundingClientRect();
    const caretPosition =
      node instanceof HTMLTextAreaElement
        ? getTextareaCaretPixelPosition(node, activeTarget.replaceEnd)
        : getInputCaretPixelPosition(node, activeTarget.replaceEnd);

    const caretTop = rect.top + (caretPosition?.top ?? 0);
    const caretLeft = rect.left + (caretPosition?.left ?? 0);
    const anchorTop = caretTop + (caretPosition?.height ?? rect.height) + 6;

    menu.style.display = 'block';
    menu.style.maxHeight = '280px';
    menu.style.overflowY = 'auto';

    const measuredWidth = Math.max(menu.offsetWidth, MENU_WIDTH);
    const maxLeft = Math.max(12, window.innerWidth - measuredWidth - 12);
    const left = Math.max(12, Math.min(caretLeft, maxLeft));

    let top = anchorTop;
    const measuredHeight = Math.max(menu.offsetHeight, 40);
    if (top + measuredHeight > window.innerHeight - 12) {
      top = Math.max(12, caretTop - measuredHeight - 6);
    }

    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }

  function hideMenu() {
    activeTarget = null;
    suggestions = [];
    loading = false;
    clearSearchTimeout();
    if (menu) {
      menu.style.display = 'none';
    }
  }

  function refresh() {
    if (!config?.serverId) {
      hideMenu();
      return;
    }

    if (node.selectionStart == null || node.selectionEnd == null || node.selectionStart !== node.selectionEnd) {
      hideMenu();
      return;
    }

    const target = getActiveMentionTarget(node.value ?? '', node.selectionStart, {
      suppressInLiquid
    });

    if (!target) {
      hideMenu();
      return;
    }

    ensureMenu();
    activeTarget = target;
    lastQuery = target.query;

    const resourceRequest = ensureGuildResources(config.serverId);
    if (resourceRequest) {
      void resourceRequest.then(() => {
        if (activeTarget && activeTarget.query === lastQuery && activeTarget.trigger === target.trigger) {
          composeSuggestions(activeTarget);
        }
      });
    }

    composeSuggestions(target);
    scheduleUserSearch(target);
  }

  function onInput() {
    refresh();
  }

  function onFocus() {
    if (config?.serverId) {
      void ensureGuildResources(config.serverId);
    }
    refresh();
  }

  function onClick() {
    refresh();
  }

  function onBlur() {
    clearBlurTimeout();
    blurTimeout = setTimeout(() => {
      hideMenu();
    }, 120);
  }

  function onWindowChange() {
    if (activeTarget && menu && menu.style.display !== 'none') {
      positionMenu();
    }
  }

  function onKeyDown(event: Event) {
    const keyboardEvent = event as KeyboardEvent;
    if (!activeTarget || suggestions.length === 0) {
      if (keyboardEvent.key === 'Escape') {
        hideMenu();
      }
      return;
    }

    if (keyboardEvent.key === 'ArrowDown') {
      keyboardEvent.preventDefault();
      highlightedIndex = (highlightedIndex + 1) % suggestions.length;
      renderMenu();
      return;
    }

    if (keyboardEvent.key === 'ArrowUp') {
      keyboardEvent.preventDefault();
      highlightedIndex = (highlightedIndex - 1 + suggestions.length) % suggestions.length;
      renderMenu();
      return;
    }

    if (keyboardEvent.key === 'Enter' || keyboardEvent.key === 'Tab') {
      keyboardEvent.preventDefault();
      const suggestion = suggestions[highlightedIndex];
      if (suggestion) {
        applySuggestion(suggestion);
      }
      return;
    }

    if (keyboardEvent.key === 'Escape') {
      keyboardEvent.preventDefault();
      hideMenu();
    }
  }

  ensureMenu();
  node.addEventListener('input', onInput);
  node.addEventListener('focus', onFocus);
  node.addEventListener('click', onClick);
  node.addEventListener('blur', onBlur);
  node.addEventListener('keydown', onKeyDown);
  window.addEventListener('resize', onWindowChange);
  window.addEventListener('scroll', onWindowChange, true);

  return {
    update(nextParams: ActionParams) {
      config = normalizeConfig(nextParams);
      suppressInLiquid = !!nextParams?.suppressInLiquid;
      refresh();
    },
    destroy() {
      node.removeEventListener('input', onInput);
      node.removeEventListener('focus', onFocus);
      node.removeEventListener('click', onClick);
      node.removeEventListener('blur', onBlur);
      node.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onWindowChange);
      window.removeEventListener('scroll', onWindowChange, true);
      destroyMenu();
    }
  };
}

function normalizeConfig(params: ActionParams): ActionParams {
  if (!params?.serverId) {
    return null;
  }

  return {
    ...params,
    serverId: String(params.serverId).trim()
  };
}

function getSuggestionInitials(label: string): string {
  const normalized = label.replace(/^[@#]/, '').trim();
  if (!normalized) {
    return '?';
  }

  const words = normalized.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase();
  }

  return normalized.slice(0, 2).toUpperCase();
}
